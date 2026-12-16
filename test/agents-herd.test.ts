// `/herd`, the approvals channel and the owner's code (herdgate-teams step 3, 02 §3), the Claude
// hooks, and the herdgate MCP server. Identity is a fake process table recorded in the registry, the
// same way identity.mjs reads /proc: nothing here trusts an argument or the environment for who calls.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import test, { type TestContext } from "node:test";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";
import { CONFIRM_FAILURES_MAX, getApproval, issueCode, putMember, recordProcess } from "../plugin/agents/server/tables.mjs";
import { DEFAULTS, loadTeams, OWNER, saveTeams } from "../plugin/agents/server/teams-config.mjs";
import { actorOf, type Actor } from "../plugin/agents/server/team.mjs";
import { confirmByCode, teamCommand } from "../plugin/agents/server/team-cli.mjs";
import { herdCommand, isHerd, words } from "../plugin/agents/server/herd.mjs";
import { openTeamContext, ownerCommand } from "../plugin/agents/server/team-context.mjs";
import { promptHook, pretoolHook } from "../plugin/agents/server/claude-hook.mjs";
import { callTool, invalid, READ_TOOLS, serve, TOOLS } from "../plugin/agents/server/herdgate-mcp.mjs";
import { TOOLS_CARD } from "../plugin/agents/server/control.mjs";
import { contextFile } from "../plugin/agents/server/claude-member.mjs";

type Json = Record<string, any>;

// init ← herdr ← pane shell ← claude (the Lead) ← sh ← node (hook / MCP server); the owner's shell beside it.
const PROCS: Record<number, [number, string]> = { 1: [0, "systemd"], 10: [1, "herdr"], 20: [10, "bash"], 30: [20, "claude"], 40: [30, "sh"], 50: [40, "node"],
  21: [10, "zsh"], 51: [21, "node"] };
const readStat = (pid: number) => PROCS[pid] ? { pid, ppid: PROCS[pid][0], comm: PROCS[pid][1], start: `s${pid}` } : null;
const LEAD = 50, OWNER_PID = 51;

function world(t: TestContext, { enabled = true } = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "hg-herd-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const state = join(dir, "state");
  mkdirSync(state, { recursive: true });
  const store = new Store(databasePath(state));
  t.after(() => { try { store.close(); } catch { /* closed */ } });
  saveTeams(store.db, state, { ...DEFAULTS, test_commands: { unit: "true" }, enabled });
  putMember(store.db, { member: "l1", role: "lead", team: "auth", name: "auth" });
  recordProcess(store.db, { member: "l1", role: "lead", pid: 30, startTime: "s30", shellPid: 20, shellStart: "s20" });
  const open = async (pid: number) => { const ctx = await openTeamContext({ state, pid, env: {}, readStat }); t.after(() => ctx.close()); return ctx; };
  const owner: Actor = { kind: "owner", id: OWNER };
  const lead = actorOf(store.db, { kind: "member", member: "l1", role: "lead", via: "pid", legacyLead: false, chain: [] });
  const run = (actor: Actor, command: string, positionals: string[], options: Json = {}, extra: Json = {}) =>
    teamCommand(command, positionals, options, { db: store.db, state, actor, control: null, waitMs: 0, ...extra });
  return { dir, state, store, db: store.db, open, owner, lead, run };
}

test("identity for /herd, the hooks and MCP is the process ancestry", async t => {
  const w = world(t);
  assert.equal((await w.open(LEAD)).actor.kind, "lead");
  assert.equal((await w.open(LEAD)).actor.id, "l1");
  assert.equal((await w.open(OWNER_PID)).actor.kind, "owner");
});

test("/herd words: quotes group, a backslash escapes in double quotes, an open quote is refused", () => {
  assert.deepEqual(words(` ask owner "is it \\"done\\"?"  'a b' c`), ["ask", "owner", "is it \"done\"?", "a b", "c"]);
  assert.throws(() => words(`ask "x`), /Unclosed quote/);
  assert.equal(isHerd("/herd team"), true);
  assert.equal(isHerd("  /herd"), true);
  assert.equal(isHerd("/herdsman"), false);
  assert.equal(isHerd("please /herd team"), false);
});

test("/herd: a read runs at once in the pane's name; anything else becomes an approval, even from a Lead", async t => {
  const w = world(t);
  const ctx = await w.open(LEAD);
  const board = await herdCommand("/herd team", ctx);
  assert.equal(board.ok, true);
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM approvals").get()!.n, 0);
  const note = await herdCommand(`/herd note "remember the cache"`, ctx);
  assert.equal(note.ok, true);
  assert.match(note.output, /Needs the owner's confirmation \(typed with \/herd/);
  assert.match(note.output, /\/herd confirm <code>/);
  const row = getApproval(w.db, note.approval)!;
  assert.equal(row.requestedBy, "herd:l1");
  assert.deepEqual(row.action, { command: "note", args: ["remember the cache"], options: {} });
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM notes").get()?.n ?? 0, 0, "nothing ran");
  // A confirmation is never taken from a pane, and no code is ever printed there.
  assert.match((await herdCommand(`/herd approve ${note.approval}`, ctx)).output, /^Refused/);
  assert.match((await herdCommand(`/herd approvals code ${note.approval}`, ctx)).output, /^Refused/);
  assert.match((await herdCommand(`/herd verdict x accept`, ctx)).output, /not a team command/);
  assert.match((await herdCommand(`/herd`, ctx)).output, /\/herd confirm <code>/);
});

test("the owner's code: issued only to the owner, bound to one action, used once; /herd confirm runs the pinned action", async t => {
  const w = world(t);
  const lead = await w.open(LEAD);
  const pending = await herdCommand(`/herd config set quotas.peers_per_lead 3`, lead);
  assert.ok(pending.approval);
  // An agent asks for the code: refused, nothing stored.
  assert.equal((await w.run(w.lead, "approvals", ["code", pending.approval])).ok, false);
  assert.equal(getApproval(w.db, pending.approval)!.codeHash, null);
  const issued = await w.run(w.owner, "approvals", ["code", pending.approval.slice(0, 8)]);
  assert.equal(issued.ok, true);
  assert.match(issued.code, /^[A-HJ-NP-Z2-9]{6}$/);
  // The listing herdview reads never carries the code.
  const listed = await w.run(w.owner, "approvals", [], { json: true });
  assert.equal(listed.view.version, 1);
  assert.equal(listed.view.approvals[0].codeActive, true);
  assert.ok(!JSON.stringify(listed.view).includes(issued.code));
  assert.ok(!("codeHash" in listed.view.approvals[0]) || listed.view.approvals[0].codeHash === undefined);
  const done = await herdCommand(`/herd confirm ${issued.code.toLowerCase()}`, lead);
  assert.equal(done.ok, true, done.output);
  assert.ok(!done.output.includes(issued.code));
  const row = getApproval(w.db, pending.approval)!;
  assert.equal(row.state, "executed");
  assert.equal(row.decidedVia, "code");
  assert.equal(row.decidedBy, OWNER);
  assert.equal(loadTeams(w.db, w.state).config.quotas.peers_per_lead, 3);
  assert.equal((await herdCommand(`/herd confirm ${issued.code}`, lead)).ok, false, "a code is used once");
  const all = await w.run(w.owner, "approvals", [], { all: true });
  assert.equal(all.view.approvals[0].state, "executed");
  assert.equal(all.view.approvals[0].result.ok, true);
});

test("a code confirms only the action it was issued for, expires, and wrong codes lock the channel for the hour", async t => {
  const w = world(t);
  const lead = await w.open(LEAD);
  const a = await herdCommand(`/herd note "a"`, lead);
  const b = await herdCommand(`/herd note "b"`, lead);
  const now = Date.now();
  const code = issueCode(w.db, a.approval, { now }).code;
  // Changing the pinned action under the code: the hash no longer matches, the code confirms nothing.
  w.db.prepare("UPDATE approvals SET action_hash = 'x' WHERE id = ?").run(a.approval);
  assert.equal((await confirmByCode(code, { db: w.db, state: w.state, actor: lead.actor, now })).ok, false);
  assert.equal(getApproval(w.db, b.approval)!.state, "pending");
  const short = issueCode(w.db, b.approval, { now, ttlMs: 1000 }).code;
  assert.equal((await confirmByCode(short, { db: w.db, state: w.state, actor: lead.actor, now: now + 2000 })).ok, false, "expired");
  for (let i = 0; i < CONFIRM_FAILURES_MAX; i++) await confirmByCode("ZZZZZZ", { db: w.db, state: w.state, actor: lead.actor, now });
  const fresh = issueCode(w.db, b.approval, { now }).code;
  const locked = await confirmByCode(fresh, { db: w.db, state: w.state, actor: lead.actor, now });
  assert.match(locked.output, /too many wrong codes/);
  assert.equal(getApproval(w.db, b.approval)!.state, "pending");
  assert.equal((await confirmByCode(fresh, { db: w.db, state: w.state, actor: lead.actor, now: now + 3_700_000 })).ok, false, "the code's own life ended first");
});

test("approvals expire after 24 h and show as expired; approve and reject resolve an 8-character prefix", async t => {
  const w = world(t);
  const lead = await w.open(LEAD);
  const a = await herdCommand(`/herd note "a"`, lead);
  const later = Date.now() + 25 * 3_600_000;
  assert.equal((await w.run(w.owner, "approvals", [], {}, { now: later })).approvals.length, 0);
  assert.equal(getApproval(w.db, a.approval)!.state, "expired");
  const b = await herdCommand(`/herd note "b"`, lead);
  const rejected = await w.run(w.owner, "reject", [b.approval.slice(0, 8)]);
  assert.equal(rejected.state, "rejected");
  assert.equal(getApproval(w.db, b.approval)!.decidedVia, "cli");
});

test("lesson text pinning and config validation hold through /herd", async t => {
  const w = world(t);
  const lead = await w.open(LEAD);
  const bad = await herdCommand(`/herd config set no.such.key 1`, lead);
  assert.equal(bad.ok, false);
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM approvals").get()!.n, 0, "an invalid change is not queued");
});

test("the owner's channel: approvals --json, a code, approve with via herdview; an agent's ancestry is refused", async t => {
  const w = world(t);
  const lead = await w.open(LEAD);
  const pending = await herdCommand(`/herd config set quotas.peers_per_lead 2`, lead);
  const view = await ownerCommand("approvals", ["--json"], { state: w.state, pid: OWNER_PID, env: {}, readStat });
  assert.equal(view.version, 1);
  assert.equal(view.approvals[0].id, pending.approval);
  assert.equal(view.approvals[0].requestedBy, "herd:l1");
  const refused = await ownerCommand("approve", [pending.approval], { state: w.state, pid: LEAD, env: {}, readStat });
  assert.equal(refused.ok, false);
  const code = await ownerCommand("approvals", ["code", pending.approval, "--json"], { state: w.state, pid: LEAD, env: {}, readStat });
  assert.equal(code.ok, false, "an agent never gets a code");
  const ok = await ownerCommand("approve", [pending.approval], { state: w.state, pid: OWNER_PID, env: {}, readStat });
  assert.equal(ok.ok, true, ok.output);
  assert.equal(getApproval(w.db, pending.approval)!.decidedVia, "herdview");
  const board = await ownerCommand("team", ["--json"], { state: w.state, pid: OWNER_PID, env: {}, readStat });
  assert.equal(board.version, 1);
});

test("the Claude prompt hook blocks /herd with its output and lets every other prompt through", async t => {
  const w = world(t);
  const open = async () => w.open(LEAD);
  assert.equal(await promptHook({ prompt: "fix the bug" }, open), null);
  const blocked = await promptHook({ prompt: "/herd note hello" }, open);
  assert.equal(blocked?.decision, "block");
  assert.match(blocked!.reason, /Needs the owner's confirmation/);
});

test("the Claude pre-tool hook keeps the context window and snapshots before destructive git, never blocking", async t => {
  const w = world(t);
  const open = async () => w.open(LEAD);
  const taken: string[] = [];
  const snapshot = async (_cwd: string, member: string) => { taken.push(member); };
  assert.equal(await pretoolHook({ tool_name: "Bash", tool_input: { command: "ls" }, context_window: { context_window_size: 1_000_000 }, model: "m" }, open, { snapshot }), undefined);
  assert.equal(JSON.parse(readFileSync(contextFile(w.state, "l1"), "utf8")).window, 1_000_000);
  assert.deepEqual(taken, []);
  await pretoolHook({ tool_name: "Bash", tool_input: { command: "git reset --hard HEAD~1" }, cwd: w.dir }, open, { snapshot });
  assert.deepEqual(taken, ["l1"]);
  // The owner's own process is no member: nothing is taken.
  await pretoolHook({ tool_name: "Bash", tool_input: { command: "git reset --hard" } }, async () => w.open(OWNER_PID), { snapshot });
  assert.deepEqual(taken, ["l1"]);
});

test("MCP tools map onto team commands; no tool takes an identity, unknown arguments are refused", async t => {
  const w = world(t);
  for (const [name, tool] of Object.entries(TOOLS)) {
    for (const key of Object.keys(tool.inputSchema.properties)) assert.ok(!/^(from|as|member_id|actor|identity|caller)$/.test(key), `${name}.${key}`);
    assert.equal(tool.inputSchema.additionalProperties, false);
  }
  assert.ok(READ_TOOLS.includes("herdgate_team") && !READ_TOOLS.includes("herdgate_ask"));
  assert.match(invalid(TOOLS.herdgate_ask, { to: "owner", question: "q", from: "owner" })!, /unknown argument from/);
  assert.match(invalid(TOOLS.herdgate_ask, { to: "owner" })!, /missing question/);
  assert.match(invalid(TOOLS.herdgate_control, { to: "x", action: "nuke" })!, /one of/);
  const ctx = await w.open(LEAD);
  const note = await callTool("herdgate_note", { text: "the cache key is per tenant" }, ctx);
  assert.equal(note.ok, true, note.text);
  const asked = await callTool("herdgate_ask", { to: "owner", question: "ship it?", no_wait: true }, { ...ctx, waitMs: 0 });
  assert.equal(asked.ok, true, asked.text);
  assert.equal((await callTool("herdgate_nope", {}, ctx)).ok, false);
});

test("herdgate_handoff: a Lead starts a Peer on a task through the tool, with its scope, model and thinking; no one else does", async t => {
  // Found on real panes (2026-12-16): a Claude Lead had no herdgate on PATH and no tool to start a Peer,
  // so it did the whole charter itself.
  const w = world(t);
  const starts: Json[] = [];
  const control = { start: async (mode: string, brief: string, options: Json) => { starts.push({ mode, brief, options }); return { ok: true, workers: [{ id: "peer-0001-aaaa", status: "running" }] }; } };
  const ctx = { ...(await w.open(LEAD)), control };
  const started = await callTool("herdgate_handoff", { task: "adr-1", scope: ["docs/adr/0001-*.md"], brief: "write ADR 1", kind: "claude", model: "anthropic/claude-haiku-5-5", thinking: "low" }, ctx);
  assert.equal(started.ok, true, started.text);
  assert.match(started.text, /peer-000/);
  assert.equal(starts.length, 1);
  const [{ mode, brief, options }] = starts;
  assert.equal(mode, "handoff");
  assert.equal(brief, "write ADR 1");
  assert.deepEqual([options.team.task, options.team.scope, options.team.lead.id, options.kind, options.model, options.thinking], ["adr-1", ["docs/adr/0001-*.md"], "l1", "claude", "anthropic/claude-haiku-5-5", "low"]);
  // The owner's process is no Lead: refused, nothing started.
  const owner = await callTool("herdgate_handoff", { task: "x", scope: ["a/**"], brief: "b" }, { ...(await w.open(OWNER_PID)), control });
  assert.equal(owner.ok, false);
  assert.equal(starts.length, 1);
  assert.match(invalid(TOOLS.herdgate_handoff, { task: "x", brief: "b" })!, /missing scope/);
  // The Supervisor's herdgate_lead carries the model it chose for the Lead.
  assert.deepEqual(TOOLS.herdgate_lead.run({ name: "w", model: "m", thinking: "high" })[2], { name: "w", model: "m", thinking: "high" });
  // Every tool the members' card names exists: a card naming a missing tool is how the Lead got stuck.
  for (const name of TOOLS_CARD.match(/herdgate_[a-z_]+/g)!.filter(n => n !== "herdgate_")) assert.ok(Object.hasOwn(TOOLS, name), name);
});

test("the MCP server speaks JSON-RPC over stdio: initialize, tools/list, tools/call, errors", async t => {
  const w = world(t, { enabled: false });
  const input = new PassThrough();
  const output = new PassThrough();
  const replies: Json[] = [];
  output.on("data", chunk => { for (const line of String(chunk).split("\n").filter(Boolean)) replies.push(JSON.parse(line)); });
  const served = serve({ input, output, open: () => w.open(LEAD) });
  const send = (message: Json) => input.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  send({ id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "0" } } });
  send({ method: "notifications/initialized" });
  send({ id: 2, method: "tools/list" });
  send({ id: 3, method: "tools/call", params: { name: "herdgate_team", arguments: {} } });
  send({ id: 4, method: "nope" });
  input.write("not json\n");
  input.end();
  await served;
  const by = (id: unknown) => replies.find(r => r.id === id)!;
  assert.equal(by(1).result.serverInfo.name, "herdgate");
  assert.equal(by(1).result.protocolVersion, "2025-06-18");
  assert.equal(by(2).result.tools.length, Object.keys(TOOLS).length);
  assert.equal(by(3).result.isError, true);
  assert.match(by(3).result.content[0].text, /Teams are off/);
  assert.equal(by(4).error.code, -32601);
  assert.equal(by(null).error.code, -32700);
  assert.equal(replies.length, 5, "a notification gets no reply");
});

test("the MCP server runs as its own process from the member's config", async t => {
  const w = world(t, { enabled: false });
  const child = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", join(import.meta.dirname, "../plugin/agents/server/herdgate-mcp.mjs"), "--state", w.state], { stdio: ["pipe", "pipe", "pipe"] });
  t.after(() => child.kill());
  let out = "";
  child.stdout.on("data", chunk => { out += chunk; });
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } })}\n`);
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" })}\n`);
  child.stdin.end();
  await new Promise(resolve => child.on("close", resolve));
  const lines = out.trim().split("\n").map(line => JSON.parse(line));
  assert.equal(lines[0].result.serverInfo.name, "herdgate");
  assert.ok(lines[1].result.tools.some((tool: Json) => tool.name === "herdgate_ask"));
});

test("Pi registers /herd; without a herdgate session it says so in Pi's UI and sends nothing", async () => {
  const { default: inbox } = await import("../plugin/agents/server/pi-inbox.mjs");
  const commands = new Map<string, Json>();
  const fakePi = { on() {}, registerCommand(name: string, options: Json) { commands.set(name, options); }, registerTool() { throw new Error("tools wait for a member's session"); } };
  inbox(fakePi as never, { env: {} as never });
  assert.ok(commands.has("herd"));
  const said: string[] = [];
  await commands.get("herd")!.handler("team", { ui: { notify: (text: string) => said.push(text) } });
  assert.match(said[0], /no herdgate session/);
});

test("the MCP server, run as its own entry the way a Claude member runs it, answers a tool call inside a Herdr session", async t => {
  // Found on real panes (2026-12-16): every herdgate_* call of a Claude member hung. The entry awaited main() at its
  // top level, and the first call imports control.mjs, which imports this very module back: never done evaluating.
  const w = world(t);
  const config = join(w.dir, "config");
  mkdirSync(config, { recursive: true });
  const child = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", join(import.meta.dirname, "../plugin/agents/server/herdgate-mcp.mjs"), "--state", w.state], {
    env: { PATH: process.env.PATH, HOME: process.env.HOME, HERDR_ENV: "1", HERDR_PLUGIN_ID: "dev.herdgate.agents", HERDR_PLUGIN_CONFIG_DIR: config, HERDR_PLUGIN_STATE_DIR: w.state,
      HERDR_SOCKET_PATH: join(w.dir, "no-herdr.sock") },
    stdio: ["pipe", "pipe", "pipe"] });
  t.after(() => child.kill());
  let out = "";
  child.stdout.on("data", chunk => { out += chunk; });
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "herdgate_team", arguments: {} } })}\n`);
  const deadline = Date.now() + 10_000;
  while (!out.includes('"id":7') && Date.now() < deadline) await new Promise(r => setTimeout(r, 50));
  assert.match(out, /"id":7/, "the call was answered");
});
