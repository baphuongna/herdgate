// herdgate-teams step 2, part (a): the team commands (team-cli.mjs) and the controller's team paths —
// a Lead started by the owner, Peers created by a Lead, the Bus delivering at turn boundaries through
// the Pi driver and routing a finished turn by its label, and control on a Peer. Driven in-process
// against an in-memory Herdr (no real pane, no real Pi), with the caller's identity injected as the
// actor that `callerOf` + `actorOf` would produce.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test, { type TestContext } from "node:test";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";
import { getApproval, getMember, getMessage, getTurn, putMember, type Message } from "../plugin/agents/server/tables.mjs";
import { DEFAULTS, loadTeams, OWNER, saveTeams } from "../plugin/agents/server/teams-config.mjs";
import { actorOf, type Actor } from "../plugin/agents/server/team.mjs";
import { teamCommand, teamStart } from "../plugin/agents/server/team-cli.mjs";
import { sessionDir } from "../plugin/agents/server/transcript.mjs";
import { createCharter } from "../plugin/agents/server/charter.mjs";
import { runOnce } from "../plugin/agents/server/runner.mjs";
import { charterOfTeam, getTask, putTask, updateTask } from "../plugin/agents/server/tables.mjs";
import { HerdrError } from "../plugin/agents/server/herdr.mjs";

const charterOf = (scope: string, extra = "") => `---\ngoal: the workstream's goal\nscope: [${scope}]\nout_of_scope: everything else\ndone_when: [it works]\ntest: unit\n${extra}---\nNotes of the owner.\n`;

type Json = Record<string, any>;
const controlModule = "../plugin/agents/server/control.mjs";
const { controller } = await import(controlModule) as unknown as { controller: (herdr: unknown, store: unknown, dirs: unknown, selection: unknown, options?: unknown) => Json };

const AREA = { x: 0, y: 0, width: 118, height: 43 };

/** A Herdr session in memory: the commands the controller uses, with the fixture's semantics. */
function fakeHerdr(cwd: string) {
  const s: Json = {
    workspaces: [{ workspace_id: "w1" }], seq: 1, agents: [],
    panes: [{ pane_id: "w1:p1", terminal_id: "term_owner", workspace_id: "w1", tab_id: "w1:t1", cwd, rect: { ...AREA } }],
  };
  const calls: string[][] = [];
  const fail = (code: string) => Object.assign(new Error(code), { apiCode: code });
  const herdr = {
    key: "fake", s, calls,
    async snapshot() { return structuredClone({ workspaces: s.workspaces, panes: s.panes, agents: s.agents }); },
    async text(args: string[]) { calls.push(args); return ""; },
    async json(args: string[]) {
      calls.push(args);
      const [group, op, target] = args;
      const option = (key: string) => args[args.indexOf(key) + 1];
      if (group === "tab" && op === "create") {
        const id = ++s.seq;
        const ws = option("--workspace");
        const pane = { pane_id: `${ws}:p${id}`, terminal_id: `term_${id}`, workspace_id: ws, tab_id: `${ws}:t${id}`, cwd: option("--cwd"), rect: { ...AREA }, agent_status: "unknown", focused: false };
        s.panes.push(pane);
        return { tab: { workspace_id: ws, tab_id: pane.tab_id }, root_pane: pane };
      }
      if (group === "pane" && op === "layout") {
        const parent = s.panes.find((p: Json) => p.pane_id === option("--pane"));
        if (!parent) throw fail("pane_not_found");
        return { layout: { workspace_id: parent.workspace_id, tab_id: parent.tab_id, zoomed: false, area: { ...AREA }, focused_pane_id: parent.pane_id, panes: s.panes.filter((p: Json) => p.tab_id === parent.tab_id) } };
      }
      if (group === "pane" && op === "split") {
        const id = ++s.seq;
        const parent = s.panes.find((p: Json) => p.pane_id === option("--pane"));
        const rect = { ...parent.rect };
        const axis = option("--direction") === "right" ? "width" : "height";
        const coord = axis === "width" ? "x" : "y";
        const first = Math.round(rect[axis] * Number(option("--ratio") ?? 0.5));
        parent.rect[axis] = first; rect[axis] -= first; rect[coord] += first;
        const pane = { pane_id: `${parent.workspace_id}:p${id}`, terminal_id: `term_${id}`, workspace_id: parent.workspace_id, tab_id: parent.tab_id, cwd: option("--cwd"), rect, agent_status: "unknown" };
        s.panes.push(pane);
        return { pane };
      }
      if (group === "pane" && op === "process-info") {
        const pane = s.panes.find((p: Json) => p.pane_id === option("--pane"));
        if (!pane) throw fail("pane_not_found");
        return { process_info: { pane_id: pane.pane_id, shell_pid: 101, foreground_process_group_id: 101, foreground_processes: [{ pid: 101 }] } };
      }
      if (group === "worktree" && op === "create") {
        // A real linked worktree (git worktree add -b), outside the repository's own tree.
        const id = ++s.seq;
        const source = option("--cwd");
        const branch = option("--branch");
        // Herdr's own rule (app/api/worktrees.rs): a new worktree starts from the repo's main checkout, never a linked one.
        const dirs = spawnSync("git", ["-C", source, "rev-parse", "--path-format=absolute", "--git-dir", "--git-common-dir"], { encoding: "utf8", env: gitEnv() }).stdout.trim().split("\n");
        if (dirs[0] !== dirs[1]) throw fail("linked_worktree_source");
        // A refusal Herdr names (as linked_worktree_source was on real panes): a launch that certainly failed.
        if (/\/t\/boom/.test(branch)) throw new HerdrError(args, { stderr: JSON.stringify({ error: { code: "linked_worktree_source" } }) });
        const path = join(s.worktrees ?? cwd, `wt-${id}`);
        const made = spawnSync("git", ["-C", source, "worktree", "add", "-q", "-b", branch, path, option("--base")], { encoding: "utf8", env: gitEnv() });
        if (made.status !== 0) throw fail("worktree_failed");
        const repoKey = spawnSync("git", ["-C", path, "rev-parse", "--path-format=absolute", "--git-common-dir"], { encoding: "utf8", env: gitEnv() }).stdout.trim();
        const ws = `w${id + 100}`;
        const workspace = { workspace_id: ws, label: branch, worktree: { repo_key: repoKey, checkout_path: path, is_linked_worktree: true } };
        const pane = { pane_id: `${ws}:p${id}`, terminal_id: `term_${id}`, workspace_id: ws, tab_id: `${ws}:t1`, cwd: path, rect: { ...AREA }, agent_status: "unknown", focused: false };
        s.workspaces.push(workspace);
        s.panes.push(pane);
        return { already_open: false, workspace, tab: { workspace_id: ws, tab_id: pane.tab_id }, root_pane: pane, worktree: { path, branch, is_linked_worktree: true } };
      }
      if (group === "worktree" && op === "open") {
        // An existing linked worktree (a relaunched Lead's): opened in a new workspace, its branch as checked out.
        const id = ++s.seq;
        const path = option("--path");
        const from = spawnSync("git", ["-C", option("--cwd"), "rev-parse", "--path-format=absolute", "--git-dir", "--git-common-dir"], { encoding: "utf8", env: gitEnv() }).stdout.trim().split("\n");
        if (from[0] !== from[1]) throw fail("linked_worktree_source");
        const branch = spawnSync("git", ["-C", path, "symbolic-ref", "--short", "HEAD"], { encoding: "utf8", env: gitEnv() }).stdout.trim();
        const repoKey = spawnSync("git", ["-C", path, "rev-parse", "--path-format=absolute", "--git-common-dir"], { encoding: "utf8", env: gitEnv() }).stdout.trim();
        if (!branch) throw fail("worktree_failed");
        const ws = `w${id + 100}`;
        const workspace = { workspace_id: ws, label: branch, worktree: { repo_key: repoKey, checkout_path: path, is_linked_worktree: true } };
        const pane = { pane_id: `${ws}:p${id}`, terminal_id: `term_${id}`, workspace_id: ws, tab_id: `${ws}:t1`, cwd: path, rect: { ...AREA }, agent_status: "unknown", focused: false };
        s.workspaces.push(workspace);
        s.panes.push(pane);
        return { already_open: false, workspace, tab: { workspace_id: ws, tab_id: pane.tab_id }, root_pane: pane, worktree: { path, branch, is_linked_worktree: true } };
      }
      if (group === "pane" && op === "rename") return { type: "ok" };
      if (group === "pane" && op === "close") {
        s.panes = s.panes.filter((p: Json) => p.pane_id !== target);
        s.agents = s.agents.filter((a: Json) => a.pane_id !== target);
        return { type: "ok" };
      }
      if (group === "agent" && op === "start") {
        const pane = s.panes.find((p: Json) => p.pane_id === option("--pane"));
        // As Herdr 0.9.5 reports them: a Pi member has --session-dir/--session-id and a session report; Claude
        // ([CHƯA KIỂM], 05 §5 S1) and Codex (observed) have none; agy's SessionStart hook reports its conversation.
        const kind = option("--kind");
        const pi = !kind || kind === "pi";
        const session = pi ? join(option("--session-dir"), `fixture_${option("--session-id")}.jsonl`) : null;
        const agent = { ...pane, name: target, agent: kind ?? "pi", agent_status: "idle", interactive_ready: true, state_change_seq: 1,
          ...(pi ? { agent_session: { source: "herdr:pi", agent: "pi", kind: "path", value: session } } : {}),
          ...(kind === "agy" ? { agent_session: { source: "herdr:antigravity_cli", agent: "agy", kind: "id", value: `conv-${target}` } } : {}) };
        s.agents.push(agent);
        return { agent };
      }
      if (group === "agent") {
        const agent = s.agents.find((a: Json) => a.name === target);
        if (!agent) throw fail("agent_not_running");
        // A session's own quit command (Pi /quit, Claude /exit) ends it: Herdr no longer shows an agent in the pane.
        if (op === "prompt" && (args[3] === "/quit" || args[3] === "/exit")) { s.agents = s.agents.filter((a: Json) => a !== agent); return { agent: structuredClone(agent) }; }
        if (op === "prompt") { agent.agent_status = "working"; agent.state_change_seq++; delete agent.completion_seq; }
        return { agent: structuredClone(agent) };
      }
      throw fail("fixture_unexpected_command");
    },
  };
  return herdr;
}

const gitEnv = () => Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/.test(key))) as Record<string, string>;
const ID = ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false"];
function git(cwd: string, ...args: string[]) {
  const r = spawnSync("git", [...ID, ...args], { cwd, encoding: "utf8", env: gitEnv() });
  return { code: r.status, out: r.stdout.trim(), err: r.stderr };
}
function okGit(cwd: string, ...args: string[]) {
  const r = git(cwd, ...args);
  assert.equal(r.code, 0, `git ${args.join(" ")}: ${r.err}`);
  return r.out;
}
function commitIn(cwd: string, path: string, text: string) {
  mkdirSync(join(cwd, path, ".."), { recursive: true });
  writeFileSync(join(cwd, path), text);
  okGit(cwd, "add", "--", path);
  okGit(cwd, "commit", "-qm", `edit ${path}`);
  return okGit(cwd, "rev-parse", "HEAD");
}

function world(t: TestContext, { enabled = true, config = {} as Json, repo = false } = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "hg-team-cli-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const state = join(dir, "state");
  mkdirSync(state, { recursive: true });
  mkdirSync(join(dir, "config"));
  const store = new Store(databasePath(state));
  t.after(() => { try { store.close(); } catch { /* closed */ } });
  if (enabled) saveTeams(store.db, state, { ...DEFAULTS, test_commands: { unit: "true" }, ...config, enabled: true });
  // Part (b): a Lead starts from its workstream's charter; these tests' Leads (auth, a) have one each.
  if (enabled) for (const [team, scope] of [["auth", "src/**"], ["a", "lib/**"]]) createCharter(store.db, { team, text: charterOf(scope), config: loadTeams(store.db, state).config, by: OWNER });
  // With `repo`, the owner's pane is in the main checkout of a real repository on main.
  const main = join(dir, "repo");
  if (repo) {
    mkdirSync(join(main, "src"), { recursive: true });
    okGit(main, "init", "-q", "-b", "main");
    writeFileSync(join(main, "README"), "hello\n");
    writeFileSync(join(main, "src", "a.txt"), "a\n");
    okGit(main, "add", "-A");
    okGit(main, "commit", "-qm", "init");
  }
  const herdr = fakeHerdr(repo ? main : dir);
  herdr.s.worktrees = dir;
  const dirs = { state, config: join(dir, "config") };
  const owner: Actor = { kind: "owner", id: OWNER };
  // The system runner, inline: a gate raised by a CANDIDATE runs before the pass returns.
  const runner = () => runOnce(store.db, { state, holder: "test-runner" });
  const ownerControl = controller(herdr, store, dirs, { pane: "w1:p1", workspace: "w1", terminal: "term_owner", tab: "w1:t1" }, { scope: "term_owner", runner });
  /** The controller as the CLI builds it in `worker`'s own pane. */
  const controlIn = (workerId: string) => {
    const w = store.get(workerId).worker;
    return controller(herdr, store, dirs, { pane: w.paneId, workspace: w.workspaceId, terminal: w.terminalId, tab: w.tabId }, { scope: w.terminalId, runner });
  };
  const run = (actor: Actor, command: string, positionals: string[], options: Json = {}, extra: Json = {}) =>
    teamCommand(command, positionals, options, { db: store.db, state, actor, control: extra.control ?? ownerControl, waitMs: 0, ...extra });
  const actor = (id: string) => actorOf(store.db, { kind: "member", member: id, role: "x", via: "pid", legacyLead: false, chain: [] });
  const prompts = (name: string) => herdr.calls.filter(c => c[0] === "agent" && c[1] === "prompt" && c[2] === name).map(c => c[3]);
  /** The member's Pi answers its latest prompt with `reply`, and Herdr reports it idle. */
  const answer = (workerId: string, reply: string, usage: Json | null = null, error: string | null = null) => {
    const w = store.get(workerId).worker;
    const prompt = prompts(w.name).at(-1)!;
    const file = join(sessionDir(state, w.id), `fixture_${w.id}.jsonl`);
    const rows = existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").map(line => JSON.parse(line)) : [{ type: "session", version: 3, id: w.id }];
    const n = rows.length;
    const leaf = rows.at(-1).id ?? null;
    rows.push({ type: "message", id: `u${n}`, parentId: n > 1 ? leaf : null, message: { role: "user", content: prompt } });
    rows.push({ type: "message", id: `a${n}`, parentId: `u${n}`, message: error
      ? { role: "assistant", stopReason: "error", errorMessage: error, content: [] }
      : { role: "assistant", stopReason: "stop", ...(usage ? { provider: "fixture", model: "m", usage } : {}), content: [{ type: "text", text: reply }] } });
    writeFileSync(file, rows.map(row => JSON.stringify(row)).join("\n") + "\n");
    const agent = herdr.s.agents.find((a: Json) => a.name === w.name);
    Object.assign(agent, { agent_status: "idle", state_change_seq: agent.state_change_seq + 1, completion_seq: agent.state_change_seq + 1 });
  };
  return { dir, main, state, store, db: store.db, herdr, dirs, owner, ownerControl, controlIn, run, actor, prompts, answer };
}

/** A Lead `auth` started by the owner, and `count` handoff Peers it started. */
async function team(w: ReturnType<typeof world>, count = 1, options: Json = {}) {
  const lead = await w.run(w.owner, "lead", [], { name: "auth" });
  assert.equal(lead.ok, true, lead.output);
  const leadId = lead.workers[0].id as string;
  const peers: string[] = [];
  for (let i = 0; i < count; i++) {
    const config = loadTeams(w.db, w.state).config;
    const started = await w.controlIn(leadId).start("handoff", `implement part ${i}`, { team: teamStart(w.actor(leadId), config, { scope: options.scope ?? [`src/part${i}/**`] }) });
    assert.equal(started.ok, true, JSON.stringify(started));
    peers.push(started.workers[0].id);
  }
  return { leadId, peers };
}

// ---------------- config and approvals (02 §10, §3) ----------------

test("with teams off every Bus command refuses and nothing is written; config and approvals still work", async t => {
  const w = world(t, { enabled: false });
  const refused = await w.run(w.owner, "steer", ["lead", "x"]);
  assert.equal(refused.ok, false);
  assert.match(refused.output, /Teams are off/);
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM messages").get()!.n, 0);
  const got = await w.run(w.owner, "config", ["get", "enabled"]);
  assert.equal(got.value, false);
  assert.equal(got.source, "default");
});

test("config set is privileged: an approvals row first, the change only once the owner approves it", async t => {
  const w = world(t, { enabled: false });
  const pending = await w.run(w.owner, "config", ["set", "enabled", "true"]);
  assert.equal(pending.pending, true);
  assert.match(pending.output, /approve [0-9a-f-]{36}/);
  assert.equal(loadTeams(w.db, w.state).config.enabled, false, "nothing changed yet");
  assert.equal((await w.run(w.owner, "approvals", [])).approvals.length, 1);
  const done = await w.run(w.owner, "approve", [pending.approval]);
  assert.equal(done.ok, true, done.output);
  assert.equal(loadTeams(w.db, w.state).config.enabled, true);
  assert.equal(loadTeams(w.db, w.state).source, "approved");
  const row = w.db.prepare("SELECT state, decided_by FROM approvals WHERE id = ?").get(pending.approval) as Json;
  assert.deepEqual({ ...row }, { state: "executed", decided_by: "owner" });
  // An invalid value is refused before any approval is queued.
  const invalid = await w.run(w.owner, "config", ["set", "guard.max_hop", "-2"]);
  assert.equal(invalid.ok, false);
  assert.match(invalid.output, /guard.max_hop/);
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM approvals").get()!.n, 1, "nothing new queued");
});

test("a start whose --model or --thinking is malformed is refused before the owner is asked (found on a real pane: lead --model haiku)", async t => {
  const w = world(t);
  const unknown: Actor = { kind: "unknown", reason: "unrecorded_agent" };
  const queued = "SELECT COUNT(*) AS n FROM approvals";
  const bare = await w.run(unknown, "lead", ["do the thing"], { name: "t", kind: "claude", model: "haiku", thinking: "low" });
  assert.equal(bare.ok, false);
  assert.match(bare.output, /provider\/model-id/);
  const level = await w.run(unknown, "lead", ["do the thing"], { name: "t", model: "anthropic/haiku", thinking: "ultra" });
  assert.equal(level.ok, false);
  assert.match(level.output, /thinking level/);
  const boss = await w.run(unknown, "supervisor", ["keep the leads honest"], { name: "s", model: "haiku" });
  assert.equal(boss.ok, false);
  assert.match(boss.output, /provider\/model-id/);
  // Codex and agy take a bare name, or their own provider's prefix; never another provider's.
  const foreign = await w.run(unknown, "lead", ["do the thing"], { name: "t", kind: "codex", model: "anthropic/haiku" });
  assert.equal(foreign.ok, false);
  assert.match(foreign.output, /provider\/model-id/);
  assert.equal(w.db.prepare(queued).get()!.n, 0, "the owner was asked about none of them");
  // A well-formed start still waits for the owner.
  const fine = await w.run(unknown, "lead", ["do the thing"], { name: "t", kind: "claude", model: "anthropic/haiku", thinking: "low" });
  assert.equal(fine.pending, true);
  assert.equal(w.db.prepare(queued).get()!.n, 1, "and only about that one");
});

test("from an agent pane a command waits for the owner; a member cannot confirm, a rejected one never runs", async t => {
  const w = world(t);
  const unknown: Actor = { kind: "unknown", reason: "unrecorded_agent" };
  const pending = await w.run(unknown, "config", ["set", "guard.max_hop", "5"]);
  assert.equal(pending.pending, true);
  putMember(w.db, { member: "l1", role: "lead", team: "t", name: "t" });
  assert.equal((await w.run(w.actor("l1"), "approve", [pending.approval])).ok, false, "only the owner confirms");
  assert.equal((await w.run(unknown, "approve", [pending.approval])).ok, false);
  assert.equal((await w.run(w.actor("l1"), "config", ["set", "guard.max_hop", "5"])).ok, false, "a member is refused outright");
  const rejected = await w.run(w.owner, "reject", [pending.approval]);
  assert.match(rejected.output, /rejected/);
  assert.equal(loadTeams(w.db, w.state).config.guard.max_hop, 3);
  assert.equal((await w.run(w.owner, "approve", [pending.approval])).ok, false, "a decided approval is not approved again");
});

// ---------------- Leads and Peers (03 §2) ----------------

test("the owner starts a Lead at once: its own pane, a long-lived Pi with write tools, a team row, no prompt without a brief", async t => {
  const w = world(t);
  const started = await w.run(w.owner, "lead", [], { name: "auth" });
  assert.equal(started.ok, true, started.output);
  const lead = w.store.get(started.workers[0].id).worker;
  assert.equal(lead.role, "lead");
  assert.equal(lead.name, "hg-lead-auth");
  assert.equal(lead.keep, true, "never retired automatically");
  assert.notEqual(lead.tabId, "w1:t1");
  const launch = w.herdr.calls.find(c => c[0] === "agent" && c[1] === "start")!;
  assert.ok(!launch.includes("--no-mcp"), "a Lead is not a read-only role");
  assert.deepEqual(w.prompts("hg-lead-auth"), []);
  const member = getMember(w.db, lead.id)!;
  assert.deepEqual({ role: member.role, team: member.team, owner: member.owner }, { role: "lead", team: "auth", owner: null });
  await assert.rejects(() => w.run(w.owner, "lead", [], { name: "auth" }), /already has a live Lead/);
});

test("depth is always refused: a Lead never makes a Lead, a Peer makes nobody; an agent pane's lead waits for the owner", async t => {
  const w = world(t);
  const { leadId, peers } = await team(w);
  const byLead = await w.run(w.actor(leadId), "lead", [], { name: "sub" });
  assert.equal(byLead.ok, false);
  assert.match(byLead.output, /depth/);
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM approvals").get()!.n, 0, "never queued for approval");
  assert.throws(() => teamStart(w.actor(peers[0]), loadTeams(w.db, w.state).config), /depth/);
  const fromPane = await w.run({ kind: "legacy", id: "legacy:s", legacyLead: true }, "lead", [], { name: "x" });
  assert.equal(fromPane.pending, true);
});

test("a Lead's start makes Peers of its team: their row, scope, no parent-conversation route, the team note in the prompt", async t => {
  const w = world(t);
  const { leadId, peers } = await team(w, 1, { scope: ["src/api/**"] });
  const peer = w.store.get(peers[0]).worker;
  const member = getMember(w.db, peers[0])!;
  assert.deepEqual({ role: member.role, team: member.team, owner: member.owner, scope: member.scope }, { role: "peer", team: "auth", owner: leadId, scope: ["src/api/**"] });
  assert.equal(peer.parent.terminalId, w.store.get(leadId).worker.terminalId, "the Lead's own pane is the parent");
  assert.equal(peer.request.delivery, undefined, "results go over the Bus, never to a conversation");
  assert.match(w.prompts(peer.name)[0], /Team routing: your reply is routed by its first-line label/);
});

test("the per-Lead Peer cap and the machine cap come from teams.json", async t => {
  const w = world(t, { config: { quotas: { peers_per_lead: 1, machine_panes: 12 } } });
  const { leadId } = await team(w, 1);
  const config = loadTeams(w.db, w.state).config;
  await assert.rejects(() => w.controlIn(leadId).start("advisor", "more", { team: teamStart(w.actor(leadId), config) }), /Worker pane limit: 1\/1/);
  const tight = world(t, { config: { quotas: { peers_per_lead: 6, machine_panes: 1 } } });
  const lead = await tight.run(tight.owner, "lead", [], { name: "a" });
  assert.equal(lead.ok, true);
  await assert.rejects(() => tight.controlIn(lead.workers[0].id).start("advisor", "x", { team: teamStart(tight.actor(lead.workers[0].id), loadTeams(tight.db, tight.state).config) }), /for this Herdr: 1\/1/);
});

// ---------------- the Bus through the driver (03 §3) ----------------

test("a steer waits for the turn boundary, goes as a Pi prompt with its envelope (a leading / neutralised), and the reply routes to the Lead by its label", async t => {
  const w = world(t);
  const { leadId, peers } = await team(w);
  const peerName = w.store.get(peers[0]).worker.name;
  const leadName = w.store.get(leadId).worker.name;
  const steer = await w.run(w.actor(leadId), "steer", [peers[0].slice(0, 8), "/compact now; then use 410"]);
  assert.equal(steer.ok, true, steer.output);
  const msgId = steer.message.msgId;
  // The Peer is still working on its brief: nothing is delivered.
  await w.ownerControl.reconcile();
  assert.equal(w.prompts(peerName).length, 1);
  assert.equal(getMessage(w.db, msgId)!.state, "queued");
  // Its turn ends (FINDINGS): that result is routed to the Lead; the steer goes at this boundary.
  w.answer(peers[0], "FINDINGS: part 0 read");
  await w.ownerControl.reconcile();
  const prompt = w.prompts(peerName).at(-1)!;
  assert.match(prompt, new RegExp(`^\\[herdgate msg ${msgId} · from auth \\(lead, team auth\\)`));
  assert.ok(!/^\s*\//m.test(prompt), "no line of the prompt starts with a slash");
  assert.equal(getMessage(w.db, msgId)!.state, "sent");
  const firstResult = w.db.prepare("SELECT msg_id FROM messages WHERE kind = 'result' AND from_member = ?").all(peers[0]) as Json[];
  assert.equal(firstResult.length, 1);
  // The steer's turn: proven by its transcript, its CANDIDATE routed to the Lead with the steer as cause.
  w.answer(peers[0], "CANDIDATE: commit abc123");
  await w.ownerControl.reconcile();
  assert.equal(getMessage(w.db, msgId)!.state, "proven");
  const turn = getTurn(w.db, w.store.get(peers[0]).worker.request.id)!;
  assert.equal(turn.cause, "steer");
  assert.deepEqual(turn.causeMsgs, [msgId]);
  const results = (w.db.prepare("SELECT msg_id FROM messages WHERE kind = 'result' AND from_member = ? ORDER BY created_at").all(peers[0]) as Json[]).map(r => getMessage(w.db, r.msg_id)!);
  assert.equal(results.length, 2);
  const candidate = results.find((m: Message) => m.meta.label === "CANDIDATE")!;
  assert.equal(candidate.to, leadId);
  assert.equal(candidate.hop, 1, "caused by the hop-0 steer");
  // The first result reached the idle Lead at once; the CANDIDATE waits for the Lead's own boundary.
  assert.match(w.prompts(leadName)[0], /label FINDINGS[^\n]*\]\n[^\n]*\nFINDINGS: part 0 read/);
  assert.equal(w.prompts(leadName).length, 1);
  w.answer(leadId, "FINDINGS: noted");
  await w.ownerControl.reconcile();
  assert.match(w.prompts(leadName).at(-1)!, new RegExp(`^\\[herdgate msg ${candidate.msgId} .* label CANDIDATE`));
  assert.ok(!w.prompts(leadName).at(-1)!.startsWith("You are"), "the role instructions only on the first turn");
});

test("the Lead's own results go to the owner, who reads them with messages (that read is their proof)", async t => {
  const w = world(t);
  const { leadId } = await team(w, 0);
  const asked = await w.run(w.owner, "steer", [leadId.slice(0, 8), "summarise the plan"]);
  assert.equal(asked.ok, true, asked.output);
  await w.ownerControl.reconcile();
  assert.match(w.prompts("hg-lead-auth")[0], /You are a herdgate team Lead/, "the first turn carries the Lead's instructions");
  assert.match(w.prompts("hg-lead-auth")[0], /Charter of your workstream:\n[^]*Goal: the workstream's goal[^]*Test: unit/, "and its charter");
  w.answer(leadId, "FINDINGS: plan is X");
  await w.ownerControl.reconcile();
  const inbox = await w.run(w.owner, "messages", []);
  assert.equal(inbox.messages.length, 1);
  assert.equal(inbox.messages[0].meta.label, "FINDINGS");
  assert.equal(getMessage(w.db, inbox.messages[0].msgId)!.state, "proven");
});

test("Peer→owner is refused, cross-team is refused, a Peer cannot steer its Lead", async t => {
  const w = world(t);
  const { leadId, peers } = await team(w, 1);
  assert.match((await w.run(w.actor(peers[0]), "ask", ["owner", "may I?"])).output, /Refused/);
  assert.match((await w.run(w.actor(peers[0]), "steer", ["lead", "do X"])).output, /Refused/);
  putMember(w.db, { member: "99990000-other", role: "peer", team: "billing", owner: "88880000-lead", name: "money" });
  assert.match((await w.run(w.actor(peers[0]), "inform", ["money", "fyi"])).output, /Refused/);
  assert.equal((await w.run(w.actor(peers[0]), "inform", ["lead", "fyi"])).ok, true);
  void leadId;
});

test("ask: the question is delivered to the idle Lead while the asker waits; the Lead's answer turn returns as the answer, never as a routed result", async t => {
  const w = world(t);
  const { leadId, peers } = await team(w, 1);
  const peer = w.actor(peers[0]);
  let clock = 0;
  let answered = false;
  const result = await w.run(peer, "ask", ["lead", "404 or 410?"], {}, {
    waitMs: 10_000, pollMs: 1_000, clock: () => clock,
    sleep: async (ms: number) => {
      clock += ms;
      // The Lead's Pi has the question by now; it replies, and the next event settles that turn.
      if (!answered && w.prompts("hg-lead-auth").length) { answered = true; w.answer(leadId, "FINDINGS: 410"); await w.ownerControl.reconcile(); }
    },
  });
  assert.equal(result.answered, true, result.output);
  assert.match(result.output, /FINDINGS: 410/);
  assert.equal(getMessage(w.db, result.question)!.state, "answered");
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM messages WHERE kind = 'result' AND from_member = ?").get(leadId)!.n, 0, "the owner is not woken");
});

test("ask with nobody answering returns pending, and a later answer arrives as the asker's own turn", async t => {
  const w = world(t);
  const { leadId, peers } = await team(w, 1);
  const pending = await w.run(w.actor(peers[0]), "ask", ["lead", "which port?"], { "no-wait": true });
  assert.match(pending.output, /^pending [0-9a-f]{12}/);
  const qid = pending.pending as string;
  const late = await w.run(w.actor(leadId), "answer", [qid, "8080"]);
  assert.equal(late.ok, true, late.output);
  assert.equal(late.answer.to, peers[0]);
  // A stranger cannot answer it; the owner could.
  putMember(w.db, { member: "77770000-x", role: "peer", team: "auth", owner: leadId, name: "x" });
  assert.equal((await w.run(w.actor("77770000-x"), "answer", [qid, "9090"])).ok, false);
});

test("control: pause holds delivery, interrupt sends the driver's key and leaves sent messages unproven, stop closes the pane but keeps the checkout; a Peer cannot control", async t => {
  const w = world(t);
  const { leadId, peers } = await team(w, 1);
  const lead = w.actor(leadId);
  const ref = peers[0].slice(0, 8);
  assert.equal((await w.run(w.actor(peers[0]), "control", ["lead", "pause"])).ok, false);
  assert.equal((await w.run(lead, "control", [ref, "pause"])).ok, true);
  assert.equal(getMember(w.db, peers[0])!.paused, true);
  await w.run(lead, "inform", [ref, "context"]);
  w.answer(peers[0], "FINDINGS: done");
  await w.ownerControl.reconcile();
  assert.equal(w.prompts(w.store.get(peers[0]).worker.name).length, 1, "paused: nothing delivered");
  await w.run(lead, "control", [ref, "resume"]);
  await w.ownerControl.reconcile();
  const name = w.store.get(peers[0]).worker.name;
  assert.equal(w.prompts(name).length, 2);
  const sentId = (w.db.prepare("SELECT msg_id FROM messages WHERE to_member = ? AND kind = 'inform'").get(peers[0]) as Json).msg_id;
  const interrupted = await w.run(lead, "control", [ref, "interrupt", "stop and use 410"]);
  assert.equal(interrupted.ok, true, interrupted.output);
  assert.ok(w.herdr.calls.some(c => c[0] === "agent" && c[1] === "send-keys" && c[2] === name && c[3] === "esc"));
  assert.equal(getMessage(w.db, sentId)!.state, "delivered_unproven");
  assert.equal(interrupted.steer.kind, "steer");
  const stopped = await w.run(lead, "control", [ref, "stop"]);
  assert.equal(stopped.ok, true, stopped.output);
  assert.equal(w.store.get(peers[0]).worker.status, "closed");
  const controls = w.db.prepare("SELECT state FROM messages WHERE kind = 'control'").all() as Json[];
  assert.ok(controls.every(row => row.state === "proven"), "control is executed at once and recorded");
});

test("decision records a team decision; resolve unfreezes a REOPEN_REQUEST turn of one's own Peer only", async t => {
  const w = world(t);
  const { leadId, peers } = await team(w, 1);
  const lead = w.actor(leadId);
  const decided = await w.run(lead, "decision", [peers[0].slice(0, 8), "use 410 everywhere"]);
  assert.equal(decided.ok, true, decided.output);
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM team_decisions WHERE team = 'auth'").get()!.n, 1);
  w.answer(peers[0], "REOPEN_REQUEST: the contract is wrong");
  await w.ownerControl.reconcile();
  const reopen = (w.db.prepare("SELECT msg_id FROM messages WHERE kind = 'result' AND from_member = ?").all(peers[0]) as Json[]).map(r => getMessage(w.db, r.msg_id)!)
    .find((m: Message) => m.meta.label === "REOPEN_REQUEST")!;
  const turnId = reopen.meta.turn as string;
  assert.equal((getTurn(w.db, turnId)!.gate as Json).frozen, true);
  putMember(w.db, { member: "66660000-o", role: "lead", team: "other", name: "other" });
  assert.equal((await w.run(w.actor("66660000-o"), "resolve", [turnId])).ok, false);
  const resolved = await w.run(lead, "resolve", [turnId, "keep the contract; adapt"]);
  assert.equal(resolved.ok, true, resolved.output);
  assert.equal((getTurn(w.db, turnId)!.gate as Json).frozen, false);
});

test("teams off: a start from any caller is the legacy start, unchanged", async t => {
  const w = world(t, { enabled: false });
  putMember(w.db, { member: "l1", role: "lead", team: "t", name: "t" });
  assert.equal(teamStart(w.actor("l1"), loadTeams(w.db, w.state).config), null);
  const started = await w.ownerControl.start("advisor", "look");
  assert.equal(started.ok, true, JSON.stringify(started.workers));
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM team_members").get()!.n, 1);
  assert.equal(w.store.get(started.workers[0].id).worker.keep, undefined);
});

// ---------------- part (b): a team in git (03 §4, 02 §7) ----------------

test("charter: the owner stores it (refused when incomplete); a Lead or Peer cannot; a Lead without a charter does not start", async t => {
  const w = world(t);
  const refused = await w.run(w.owner, "charter", ["---\ngoal: g\nscope: [x/**]\n---\n"], { name: "pay" });
  assert.match(refused.output ?? "", /missing out_of_scope, done_when, test/);
  const made = await w.run(w.owner, "charter", [charterOf("pay/**")], { name: "pay" });
  assert.equal(made.ok, true, made.output);
  assert.match(made.output, /^charter hc-pay-[0-9a-f]{8} for pay/);
  const { leadId } = await team(w, 0);
  assert.match((await w.run(w.actor(leadId), "charter", [charterOf("q/**")], { name: "q" })).output, /depth: a Lead or Peer cannot charter a workstream/);
  await assert.rejects(() => w.run(w.owner, "lead", [], { name: "nocharter" }), /No charter for nocharter/);
  await assert.rejects(() => w.run(w.owner, "lead", [], { name: "pay", charter: "hc-pay-00000000" }), /The charter of pay is hc-pay-/);
});

test("approvals: auto — a privileged command from an agent pane is pinned, recorded, and run at once by policy (decided_via auto); the default still waits; /herd still waits", async t => {
  const w = world(t);
  const pane = { kind: "unknown", reason: "unrecorded_agent" } as unknown as Actor;
  const waiting = await w.run(pane, "charter", [charterOf("auto/**")], { name: "auto" });
  assert.equal(waiting.pending, true, "the owner's default: nothing ran");
  saveTeams(w.db, w.state, { ...loadTeams(w.db, w.state).config, approvals: "auto" });
  const ran = await w.run(pane, "charter", [charterOf("auto2/**")], { name: "auto2" });
  assert.equal(ran.ok, true, ran.output);
  assert.equal(ran.state, "executed");
  assert.match(ran.output, /^\(approvals: auto\) [0-9a-f-]{36} approved: charter hc-auto2-/);
  const row = getApproval(w.db, ran.approval);
  assert.equal(row?.decidedVia, "auto", "the row says the policy decided, not a person");
  assert.equal(row?.requestedBy, "unknown:unrecorded_agent", "and who asked");
  assert.ok(charterOfTeam(w.db, "auto2"), "it ran: the charter is stored");
  assert.equal(charterOfTeam(w.db, "auto") ?? null, null, "the earlier request still waits");
  const typed = await w.run(pane, "charter", [charterOf("h/**")], { name: "h" }, { via: "herd" });
  assert.equal(typed.pending, true, "/herd is not auto: its relaxed depth relies on the owner running the action");
  assert.equal((await w.run(pane, "config", ["set", "approvals", "sometimes"])).ok, false, "only owner or auto");
});

test("a Lead in a repository: its own worktree on team/<lead>/work, int from main checked out nowhere, the main checkout untouched", async t => {
  const w = world(t, { repo: true });
  const started = await w.run(w.owner, "lead", [], { name: "auth" });
  assert.equal(started.ok, true, started.output);
  const lead = w.store.get(started.workers[0].id).worker;
  assert.equal(lead.worktree.branch, "team/auth/work");
  assert.equal(okGit(lead.worktree.path, "symbolic-ref", "--short", "HEAD"), "team/auth/work");
  assert.equal(okGit(w.main, "rev-parse", "team/auth/int"), okGit(w.main, "rev-parse", "main"));
  assert.equal(okGit(w.main, "symbolic-ref", "--short", "HEAD"), "main");
  assert.equal(okGit(w.main, "status", "--porcelain"), "");
  assert.match(readFileSync(join(w.main, ".git", "info", "exclude"), "utf8"), /^\.herdgate\/$/m);
  const member = getMember(w.db, lead.id)!;
  assert.deepEqual([member.repo, member.branch], [w.main, "team/auth/work"]);
  const refs = (w.db.prepare("SELECT ref FROM artifacts WHERE kind = 'branch' AND member = ?").all(lead.id) as Json[]).map(r => r.ref).sort();
  assert.deepEqual(refs, [`${w.main}#refs/heads/team/auth/int`, `${w.main}#refs/heads/team/auth/work`]);
});

/** A Lead `auth` in a repository, and a helper to start its Peers' tasks. */
async function gitTeam(t: TestContext, config: Json = {}) {
  const w = world(t, { repo: true, config: { test_commands: { unit: "test -f README && ! grep -rq broken src" }, ...config } });
  const lead = await w.run(w.owner, "lead", [], { name: "auth" });
  assert.equal(lead.ok, true, lead.output);
  const leadId = lead.workers[0].id as string;
  const task = (name: string, scope: string[], extra: Json = {}) => w.controlIn(leadId).start("handoff", extra.brief ?? `do ${name}`,
    { team: teamStart(w.actor(leadId), loadTeams(w.db, w.state).config, { scope, task: name, ...extra }) });
  return { w, leadId, task };
}

test("a Peer's task: branch team/<lead>/t/<task> from int, hooks bound to its worktree, a brief built by code; scope and --after checked", async t => {
  const { w, leadId, task } = await gitTeam(t);
  const started = await task("t-1", ["src/x/**"], { contracts: ["src/a.txt"] });
  assert.equal(started.ok, true, JSON.stringify(started));
  const peer = w.store.get(started.workers[0].id).worker;
  assert.equal(peer.worktree.branch, "team/auth/t/t-1");
  assert.equal(okGit(peer.worktree.path, "rev-parse", "HEAD"), okGit(w.main, "rev-parse", "team/auth/int"));
  assert.equal(okGit(peer.worktree.path, "config", "--worktree", "--get", "core.hooksPath"), join(w.state, "git-hooks", "peer"));
  assert.match(git(peer.worktree.path, "branch", "sneaky").err, /herdgate: refused/);
  assert.equal(git(w.main, "branch", "owner-ok").code, 0, "the main checkout keeps its own rules");
  const brief = w.prompts(peer.name)[0];
  for (const part of ["Task t-1 (team auth)", "src/x/**", "Contracts (read, never change):", "src/a.txt", "Test: unit", "do t-1"]) assert.ok(brief.includes(part), part);
  const row = getTask(w.db, leadId, "t-1")!;
  assert.deepEqual([row.state, row.member, row.branch], ["running", peer.id, "team/auth/t/t-1"]);
  await assert.rejects(() => task("t-2", ["src/**"]), /overlaps task t-1/);
  await assert.rejects(() => task("t-2", ["lib/**"]), /not inside the charter's scope/);
  await assert.rejects(() => task("t-1", ["src/y/**"]), /Task t-1 already exists/);
  await assert.rejects(() => task("t-2", []), /--scope/);
  await assert.rejects(() => task("t-2", ["src/y/**"], { test: "e2e" }), /not a name in teams.json test_commands/);
  await assert.rejects(() => task("t-2", ["src/y/**"], { after: ["t-9"] }), /names no task of yours: t-9/);
  const waiting = await task("t-2", ["src/y/**"], { after: ["t-1"] });
  assert.deepEqual([waiting.ok, waiting.waiting, waiting.workers.length], [true, true, 0]);
  assert.equal(getTask(w.db, leadId, "t-2")!.state, "waiting");
});

// ---------------- brief inputs and the task's own test (03 §4.2–§4.3) ----------------

test("a Lead is told about --test and --inputs: in its first prompt's instructions and in its memory pack's role card", async t => {
  const w = world(t);
  const lead = await w.run(w.owner, "lead", ["Drive the auth workstream"], { name: "auth" });
  assert.equal(lead.ok, true, lead.output);
  const leadId = lead.workers[0].id as string;
  const name = w.store.get(leadId).worker.name;
  const prompt = w.prompts(name)[0];
  assert.match(prompt, /handoff --task <name> --scope <glob> \[--contracts <path>\] \[--inputs <path>\] \[--after <task>\] \[--test <name>\]/);
  assert.match(prompt, /--test is a name from teams\.json test_commands, else the charter's/);
  const start = w.herdr.calls.find(c => c[0] === "agent" && c[1] === "start" && c[2] === name)!;
  const pack = readFileSync(start[start.indexOf("--append-system-prompt") + 1], "utf8");
  assert.match(pack, /\[--inputs <path>\] \[--test <name>\]/);
  assert.match(pack, /name what to read first with --inputs/);
});

test("--inputs: code lists them in the Peer's brief between Contracts and Test, the Lead's text last; they are stored on the task; a path not on int, a glob, .. or an absolute path is refused with nothing written", async t => {
  const { w, leadId, task } = await gitTeam(t);
  const started = await task("t-1", ["src/x/**"], { inputs: ["src/a.txt", "README", "./src/", "src"], test: "unit" });
  assert.equal(started.ok, true, JSON.stringify(started));
  const brief = w.prompts(w.store.get(started.workers[0].id as string).worker.name)[0];
  const at = (text: string) => brief.indexOf(text);
  const header = "Inputs (read these first, before exploring; the brief may name more):";
  assert.ok(at(header) > at("Contracts (read, never change):") && at(header) < at("Test: unit,"), `between Contracts and Test:\n${brief}`);
  for (const line of ["  - src/a.txt", "  - README", "  - src"]) assert.ok(brief.includes(`\n${line}\n`), `lists ${line}:\n${brief}`);
  assert.ok(brief.trimEnd().endsWith("do t-1"), `the Lead's text is last:\n${brief}`);
  // `./src/` and `src` are one input; a folder is as good as a file.
  assert.deepEqual(getTask(w.db, leadId, "t-1")!.inputs, ["src/a.txt", "README", "src"]);
  const cases: [string[], RegExp][] = [
    [["src/missing.txt"], /--inputs names nothing on team\/auth\/int: src\/missing\.txt/],
    [["src/**"], /repo-relative paths/],
    [["../elsewhere/a.txt"], /repo-relative paths/],
    [["/etc/passwd"], /repo-relative paths/],
    [[""], /repo-relative paths/],
  ];
  for (const [inputs, reason] of cases) {
    await assert.rejects(() => task("t-2", ["src/y/**"], { inputs }), reason);
    assert.equal(getTask(w.db, leadId, "t-2") ?? null, null, `nothing written for ${JSON.stringify(inputs)}`);
  }
  // Without --inputs the brief carries no Inputs block at all.
  const plain = await task("t-3", ["src/z/**"]);
  assert.equal(w.prompts(w.store.get(plain.workers[0].id as string).worker.name)[0].includes("Inputs ("), false);
});

test("--inputs survive a task held by --after: duplicates collapse, and the brief it is released with lists them", async t => {
  const { w, leadId, task } = await gitTeam(t);
  const first = await task("t-1", ["src/x/**"]);
  const peerId = first.workers[0].id as string;
  const peer = w.store.get(peerId).worker;
  const held = await task("t-2", ["src/y/**"], { after: ["t-1"], inputs: ["README", "README", "src/a.txt"], brief: "build on t-1" });
  assert.equal(held.waiting, true);
  assert.deepEqual(getTask(w.db, leadId, "t-2")!.inputs, ["README", "src/a.txt"]);
  // t-1 passes the gate and is accepted; t-2 is released and starts.
  commitIn(peer.worktree.path, "src/x/f.txt", "x\n");
  w.answer(peerId, "CANDIDATE: commit on my branch");
  await w.ownerControl.reconcile();
  assert.equal(getTask(w.db, leadId, "t-1")!.state, "passed");
  const accepted = await w.run(w.actor(leadId), "verdict", [peerId.slice(0, 8), "accept"]);
  assert.equal(accepted.ok, true, accepted.output);
  assert.deepEqual(accepted.released.map((r: Json) => [r.task, r.ok]), [["t-2", true]]);
  const second = w.store.get(getTask(w.db, leadId, "t-2")!.member!).worker;
  const brief = w.prompts(second.name)[0];
  assert.match(brief, /Inputs \(read these first, before exploring; the brief may name more\):\n  - README\n  - src\/a\.txt\n/);
  assert.ok(brief.trimEnd().endsWith("build on t-1"));
});

test("tasks --usage is the owner's measurement: each task's inputs and its Peer's turns and tokens so far; without the flag the row is as before", async t => {
  const { w, leadId, task } = await gitTeam(t);
  const started = await task("t-1", ["src/x/**"], { inputs: ["src/a.txt", "README"] });
  const peerId = started.workers[0].id as string;
  await task("t-2", ["src/y/**"], { after: ["t-1"] });
  const plain = (await w.run(w.actor(leadId), "tasks", [])).output as string;
  assert.match(plain, /^t-1 running /m);
  assert.ok(!/inputs:|turns/.test(plain), plain);
  const before = (await w.run(w.actor(leadId), "tasks", [], { usage: true })).output as string;
  assert.match(before, /^t-1 running .* inputs: src\/a\.txt, README · turns \d+ · tokens 0$/m);
  assert.match(before, /^t-2 waiting[^\n]* scope src\/y\/\*\* after t-1$/m, `a task without a Peer appends nothing:\n${before}`);
  w.answer(peerId, "FINDINGS: read both", { totalTokens: 120 });
  await w.ownerControl.reconcile();
  const after = (await w.run(w.actor(leadId), "tasks", [], { usage: true })).output as string;
  assert.match(after, /^t-1 running .* inputs: src\/a\.txt, README · turns \d+ · tokens 120$/m);
});

test("a brief over the pack's 2k-token section is refused by name before anything is written (04 §2), never cut; one just under starts, a held one too", async t => {
  const { w, leadId, task } = await gitTeam(t);
  const big = "x".repeat(8_100); // ~2,025 tokens before the lines code adds
  await assert.rejects(() => task("t-1", ["src/x/**"], { brief: big }), /Brief is about \d+ tokens; a Peer's pack allots 2000 for its task \(04 §2\)\. Shorten it, or name the detail as a file the Peer reads first with --inputs/);
  assert.equal(getTask(w.db, leadId, "t-1") ?? null, null, "nothing written");
  const fine = await task("t-1", ["src/x/**"], { brief: "y".repeat(7_000) }); // ~1,750 tokens plus code's lines
  assert.equal(fine.ok, true, JSON.stringify(fine));
  await assert.rejects(() => task("t-2", ["src/y/**"], { after: ["t-1"], brief: big }), /Brief is about \d+ tokens/);
  assert.equal(getTask(w.db, leadId, "t-2") ?? null, null, "a held task is refused the same, before its row");
});

test("a registry made before --inputs existed gains the column on open: old tasks read as no inputs, new ones round-trip", t => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "hg-team-inputs-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const old = join(dir, "old");
  mkdirSync(old);
  const raw = new DatabaseSync(databasePath(old));
  // team_tasks as step 2 made it (herdgate-teams 03 §4.2): no inputs column, rows already there.
  raw.exec(`CREATE TABLE team_tasks (
    lead TEXT NOT NULL, task TEXT NOT NULL, member TEXT, state TEXT NOT NULL, scope TEXT NOT NULL DEFAULT '[]',
    contracts TEXT NOT NULL DEFAULT '[]', test TEXT, after TEXT NOT NULL DEFAULT '[]', brief TEXT, start TEXT, branch TEXT,
    gate TEXT, gate_fails INTEGER NOT NULL DEFAULT 0, merged TEXT, note TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
    PRIMARY KEY (lead, task));
    INSERT INTO team_tasks (lead, task, state, scope, brief, created_at, updated_at) VALUES ('l1', 't-1', 'accepted', '["src/**"]', 'old brief', 1, 1);`);
  raw.close();
  const store = new Store(databasePath(old));
  t.after(() => { try { store.close(); } catch { /* closed */ } });
  assert.deepEqual(getTask(store.db, "l1", "t-1")!.inputs, []);
  putTask(store.db, { lead: "l1", task: "t-2", state: "waiting", scope: ["src/**"], inputs: ["docs/adr"], after: ["t-1"] });
  assert.deepEqual(getTask(store.db, "l1", "t-2")!.inputs, ["docs/adr"]);
});

test("a member whose provider refuses it for good is not left as done: a new Peer is released like one that never launched, the Lead and the owner are told", async t => {
  const { w, leadId, task } = await gitTeam(t);
  const started = await task("t-1", ["src/x/**"]);
  const peerId = started.workers[0].id as string;
  // Seen on a real pane: the provider refused the very first prompt (an organisation's block); nothing the Peer could fix.
  const refused = "Your organization has disabled Claude subscription access for Claude Code · Use an Anthropic API key instead, or ask your admin to enable access";
  w.answer(peerId, "", null, refused);
  await w.ownerControl.reconcile();
  const row = getTask(w.db, leadId, "t-1")!;
  assert.equal(row.state, "closed", "nothing works on the task");
  assert.match(row.note ?? "", /provider_error: auth: credential or access refused/);
  assert.equal(getMember(w.db, peerId)?.state, "retired", "its Peer is not an active member");
  const told = (w.db.prepare("SELECT msg_id FROM messages WHERE to_member = ? ORDER BY created_at").all(leadId) as Json[]).map(r => getMessage(w.db, r.msg_id)!);
  assert.match(String(told.filter(m => m.kind === "alert").at(-1)!.body), /Peer .*\(task t-1\) cannot run: auth: credential or access refused[\s\S]*task is closed/);
  // The routed turn itself names the class, not only "provider_error".
  assert.equal(String(told.filter(m => m.kind === "result").at(-1)!.body), "(no reply: the turn ended provider_error: auth: credential or access refused)");
  // A transient class is not "for good": a rate-limited Peer keeps its task.
  const again = await task("t-2", ["src/y/**"]);
  const second = again.workers[0].id as string;
  w.answer(second, "", null, "429 Too Many Requests");
  await w.ownerControl.reconcile();
  assert.equal(getTask(w.db, leadId, "t-2")!.state, "running");
  assert.equal(getMember(w.db, second)?.state, "active");
});

test("a Lead whose first prompt the provider refuses for good is told to the owner, once, with the class", async t => {
  const { w, leadId } = await gitTeam(t);
  assert.equal((await w.run(w.owner, "steer", [leadId.slice(0, 8), "carry out your charter"])).ok, true);
  await w.ownerControl.reconcile();
  assert.ok(w.prompts("hg-lead-auth").length >= 1, "the Lead was prompted");
  w.answer(leadId, "", null, "401 Incorrect API key provided");
  await w.ownerControl.reconcile();
  const alerts = (w.db.prepare("SELECT msg_id FROM messages WHERE to_member = 'owner' AND kind = 'alert'").all() as Json[]).map(r => getMessage(w.db, r.msg_id)!);
  const mine = alerts.filter(m => /Lead auth .*cannot run/.test(String(m.body)));
  assert.equal(mine.length, 1, JSON.stringify(alerts.map(m => m.body)));
  assert.match(String(mine[0].body), /auth( \(\d+\))?: credential or access refused/);
  await w.ownerControl.reconcile();
  const after = (w.db.prepare("SELECT COUNT(*) AS n FROM messages WHERE to_member = 'owner' AND kind = 'alert'").get() as Json).n;
  assert.equal(after, alerts.length, "the same refusal is not raised twice");
});

test("a Peer that never launched gives its task's scope back: the task closes, the Peer retires, and reconcile cleans up one left active", async t => {
  const { w, leadId, task } = await gitTeam(t);
  const failed = await task("boom", ["src/x/**"]);
  assert.equal(failed.ok, false);
  const failedId = failed.workers[0].id as string;
  const row = getTask(w.db, leadId, "boom")!;
  assert.equal(row.state, "closed");
  assert.match(row.note ?? "", /launch_failed/);
  assert.equal(getMember(w.db, failedId)?.state, "retired", "a Peer that never launched is not an active member");
  // Before this fix such a task stayed running and its Peer stayed active (found on real panes): reconcile releases both.
  updateTask(w.db, leadId, "boom", { state: "running", note: null });
  w.db.prepare("UPDATE team_members SET state = 'active', retired_at = NULL WHERE member = ?").run(failedId);
  await w.ownerControl.reconcile();
  assert.equal(getTask(w.db, leadId, "boom")!.state, "closed");
  assert.equal(getMember(w.db, failedId)?.state, "retired");
  const next = await task("t-1", ["src/x/**"]);
  assert.equal(next.ok, true, JSON.stringify(next));
});

test("CANDIDATE → gate (system runner) → the Lead hears it passed → verdict accept merges into int, retires the Peer, starts the task waiting on it", async t => {
  const { w, leadId, task } = await gitTeam(t);
  const first = await task("t-1", ["src/x/**"]);
  const peerId = first.workers[0].id as string;
  const peer = w.store.get(peerId).worker;
  await task("t-2", ["src/y/**"], { after: ["t-1"], brief: "build on t-1" });
  // A failing CANDIDATE: no commit. The gate steers the reason back to the Peer.
  w.answer(peerId, "CANDIDATE: done");
  await w.ownerControl.reconcile();
  assert.match(getTask(w.db, leadId, "t-1")!.gate.reasons[0], /commits: team\/auth\/t\/t-1 has no commit/);
  await w.ownerControl.reconcile();
  assert.match(w.prompts(peer.name).at(-1)!, /The gate refused your CANDIDATE for task t-1 \(1\/3 in a row\)/);
  // Committed: the next CANDIDATE passes.
  const head = commitIn(peer.worktree.path, "src/x/f.txt", "x\n");
  w.answer(peerId, "CANDIDATE: commit on my branch");
  await w.ownerControl.reconcile();
  assert.equal(getTask(w.db, leadId, "t-1")!.state, "passed");
  const inform = (w.db.prepare("SELECT msg_id FROM messages WHERE to_member = ? AND from_member = 'system' AND kind = 'inform'").all(leadId) as Json[]).map(r => getMessage(w.db, r.msg_id)!);
  assert.match(String(inform.at(-1)!.body), /Task t-1 .* passed the gate/);
  // A Peer, or another Lead, cannot accept it.
  assert.match((await w.run(w.actor(peerId), "verdict", [peerId.slice(0, 8), "accept"])).output, /only the member's own Lead/);
  const accepted = await w.run(w.actor(leadId), "verdict", [peerId.slice(0, 8), "accept"]);
  assert.equal(accepted.ok, true, accepted.output);
  assert.equal(okGit(w.main, "rev-parse", "team/auth/int"), head, "fast-forwarded by code");
  assert.equal(okGit(w.main, "symbolic-ref", "--short", "HEAD"), "main");
  assert.equal(getTask(w.db, leadId, "t-1")!.state, "accepted");
  assert.equal(getMember(w.db, peerId)!.state, "retired");
  assert.equal(w.store.get(peerId).worker.status, "closed");
  assert.equal(existsSync(peer.worktree.path), false, "its checkout is gone, after a snapshot");
  assert.ok(okGit(w.main, "for-each-ref", `refs/herdgate/snap/${peerId}/`), "the snapshot stays");
  // t-2 started from the new int.
  assert.deepEqual(accepted.released.map((r: Json) => [r.task, r.ok]), [["t-2", true]]);
  const second = getTask(w.db, leadId, "t-2")!;
  assert.equal(second.state, "running");
  const next = w.store.get(second.member!).worker;
  assert.equal(okGit(next.worktree.path, "rev-parse", "HEAD"), head);
  assert.match(w.prompts(next.name)[0], /Started after: t-1[^]*build on t-1/);
  // Reject keeps the work in a snapshot and retires; a reason is required.
  assert.match((await w.run(w.actor(leadId), "verdict", [second.member!.slice(0, 8), "reject"])).output, /Give the reason/);
  commitIn(next.worktree.path, "src/y/g.txt", "y\n");
  const rejected = await w.run(w.actor(leadId), "verdict", [second.member!.slice(0, 8), "reject"], { reason: "wrong approach" });
  assert.equal(rejected.ok, true, rejected.output);
  assert.deepEqual([getTask(w.db, leadId, "t-2")!.state, getTask(w.db, leadId, "t-2")!.note], ["rejected", "rejected: wrong approach"]);
  assert.ok(okGit(w.main, "rev-parse", "team/auth/t/t-2"), "a rejected branch stays until gc");
});

test("accept before the gate is refused; --override merges, is logged and reported to the owner", async t => {
  const { w, leadId, task } = await gitTeam(t);
  const started = await task("t-1", ["src/x/**"]);
  const peerId = started.workers[0].id as string;
  commitIn(w.store.get(peerId).worker.worktree.path, "src/x/f.txt", "broken\n");
  const early = await w.run(w.actor(leadId), "verdict", [peerId.slice(0, 8), "accept"]);
  assert.match(early.output, /accept refused: task t-1 has not passed the gate/);
  const forced = await w.run(w.actor(leadId), "verdict", [peerId.slice(0, 8), "accept"], { override: "flaky test, checked by hand" });
  assert.equal(forced.ok, true, forced.output);
  assert.equal(getTask(w.db, leadId, "t-1")!.state, "accepted");
  const alerts = (w.db.prepare("SELECT msg_id FROM messages WHERE to_member = 'owner' AND kind = 'alert'").all() as Json[]).map(r => getMessage(w.db, r.msg_id)!);
  assert.match(String(alerts.at(-1)!.body), /accepted task t-1 over its gate: flaky test, checked by hand/);
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM events WHERE kind = 'override'").get()!.n, 1);
});

test("an accept refused while the gate still runs is not answered with that refusal once the gate has passed (found on real panes)", async t => {
  const { w, leadId, task } = await gitTeam(t);
  const started = await task("t-1", ["src/x/**"]);
  const peerId = started.workers[0].id as string;
  const peer = w.store.get(peerId).worker;
  const head = commitIn(peer.worktree.path, "src/x/f.txt", "x\n");
  // The Lead accepts as soon as the branch has its commit, before the gate has run on it.
  assert.match((await w.run(w.actor(leadId), "verdict", [peerId.slice(0, 8), "accept"])).output, /accept refused: task t-1 has not passed the gate/);
  w.answer(peerId, "CANDIDATE: commit on my branch");
  await w.ownerControl.reconcile();
  assert.equal(getTask(w.db, leadId, "t-1")!.state, "passed");
  // Same branch, same int: before the fix this accept was answered with the recorded refusal, for good.
  const accepted = await w.run(w.actor(leadId), "verdict", [peerId.slice(0, 8), "accept"]);
  assert.equal(accepted.ok, true, accepted.output);
  assert.equal(okGit(w.main, "rev-parse", "team/auth/int"), head);
  assert.equal(getTask(w.db, leadId, "t-1")!.state, "accepted");
  assert.equal(getMember(w.db, peerId)!.state, "retired");
});

test("an accept of a branch that moved after it passed the gate says that, steers the Peer, and does not invite an override", async t => {
  const { w, leadId, task } = await gitTeam(t);
  const started = await task("t-1", ["src/x/**"]);
  const peerId = started.workers[0].id as string;
  const peer = w.store.get(peerId).worker;
  const passed = commitIn(peer.worktree.path, "src/x/f.txt", "x\n");
  w.answer(peerId, "CANDIDATE: commit on my branch");
  await w.ownerControl.reconcile();
  assert.equal(getTask(w.db, leadId, "t-1")!.state, "passed");
  // The Peer commits once more after its CANDIDATE passed.
  const moved = commitIn(peer.worktree.path, "src/x/g.txt", "g\n");
  const refused = await w.run(w.actor(leadId), "verdict", [peerId.slice(0, 8), "accept"]);
  assert.equal(refused.ok, false);
  // The truth, and nothing that reads like the gate failed or like a way around it.
  assert.match(refused.output, new RegExp(`accept refused: team/auth/t/t-1 moved since it passed the gate \\(${passed.slice(0, 12)} → ${moved.slice(0, 12)}\\)`));
  assert.doesNotMatch(refused.output, /has not passed the gate|--override/);
  assert.equal(getTask(w.db, leadId, "t-1")!.state, "running");
  const steers = (w.db.prepare("SELECT msg_id FROM messages WHERE to_member = ? AND kind = 'steer' ORDER BY created_at").all(peerId) as Json[]).map(r => getMessage(w.db, r.msg_id)!);
  assert.match(String(steers.at(-1)!.body), new RegExp(`moved after your CANDIDATE for task t-1 passed the gate \\(${passed.slice(0, 12)} → ${moved.slice(0, 12)}\\)[\\s\\S]*CANDIDATE again`));
  assert.equal(getMember(w.db, peerId)!.state, "active", "nothing merged, the Peer keeps its task");
  // The steer reaches the Peer's pane as its next prompt; it delivers again; the gate runs on the moved head.
  await w.ownerControl.reconcile();
  assert.match(String(w.prompts(peer.name).at(-1)), /moved after your CANDIDATE for task t-1 passed the gate/);
  w.answer(peerId, "CANDIDATE: the late commit too");
  await w.ownerControl.reconcile();
  assert.equal(getTask(w.db, leadId, "t-1")!.state, "passed");
  const accepted = await w.run(w.actor(leadId), "verdict", [peerId.slice(0, 8), "accept"]);
  assert.equal(accepted.ok, true, accepted.output);
  assert.equal(okGit(w.main, "rev-parse", "team/auth/int"), moved);
});

test("integrate, the workstream verdict and merge-main: refused before acceptance, then held for the owner while main is checked out", async t => {
  const { w, leadId } = await gitTeam(t);
  const leadPath = w.store.get(leadId).worker.worktree.path;
  commitIn(leadPath, "src/lead.txt", "lead\n");
  const integrated = await w.run(w.actor(leadId), "integrate", []);
  assert.equal(integrated.ok, true, integrated.output);
  assert.equal(okGit(w.main, "rev-parse", "team/auth/int"), okGit(w.main, "rev-parse", "team/auth/work"));
  assert.match((await w.run(w.actor(leadId), "merge-main", [], { evidence: ["src/lead.txt"] })).output, /waits for the owner to accept workstream auth/);
  const gate = await w.run(w.owner, "verdict", ["auth", "accept"]);
  assert.match(gate.output, /done_when: name the evidence/);
  const accepted = await w.run(w.owner, "verdict", ["auth", "accept"], { evidence: ["src/lead.txt"] });
  assert.equal(accepted.ok, true, accepted.output);
  assert.equal(charterOfTeam(w.db, "auth")!.state, "accepted");
  const before = okGit(w.main, "rev-parse", "main");
  const merged = await w.run(w.actor(leadId), "merge-main", [], { evidence: ["src/lead.txt"] });
  assert.equal(merged.ok, true, merged.output);
  assert.match(merged.output, /waits for the owner/);
  assert.equal(okGit(w.main, "rev-parse", "main"), before, "the production checkout's branch did not move");
  assert.equal(existsSync(join(w.main, "src", "lead.txt")), false);
  const told = (w.db.prepare("SELECT msg_id FROM messages WHERE to_member = 'owner' ORDER BY created_at").all() as Json[]).map(r => getMessage(w.db, r.msg_id)!).at(-1)!;
  assert.match(String(told.body), /merge --ff-only/);
});

test("a Peer that edits files while answering a question, or outside its scope, is reported to its Lead; the edits stay", async t => {
  const { w, leadId, task } = await gitTeam(t);
  const started = await task("t-1", ["src/x/**"]);
  const peerId = started.workers[0].id as string;
  const path = w.store.get(peerId).worker.worktree.path;
  w.answer(peerId, "FINDINGS: read");
  await w.ownerControl.reconcile();
  const asked = await w.run(w.actor(leadId), "ask", [peerId.slice(0, 8), "which file?"], { "no-wait": true });
  assert.equal(asked.ok, true, asked.output);
  await w.ownerControl.reconcile();
  assert.match(w.prompts(w.store.get(peerId).worker.name).at(-1)!, /which file\?/);
  writeFileSync(join(path, "README"), "changed while answering\n");
  w.answer(peerId, "FINDINGS: src/x/f.txt");
  await w.ownerControl.reconcile();
  const alerts = (w.db.prepare("SELECT msg_id FROM messages WHERE to_member = ? AND kind = 'alert'").all(leadId) as Json[]).map(r => String(getMessage(w.db, r.msg_id)!.body));
  assert.ok(alerts.some(body => /changed files while answering a question .*README/.test(body)), alerts.join("\n"));
  assert.ok(alerts.some(body => /outside its scope src\/x\/\*\*: README/.test(body)), alerts.join("\n"));
  assert.equal(readFileSync(join(path, "README"), "utf8"), "changed while answering\n", "not undone");
});

test("teams off: verdict is the legacy verdict, and no charter, task or branch command runs", async t => {
  const w = world(t, { enabled: false });
  const actor = w.owner;
  const { isTeamVerdict } = await import("../plugin/agents/server/team-cli.mjs");
  putMember(w.db, { member: "l1aa0000-0000", role: "lead", team: "t", name: "t" });
  assert.equal(isTeamVerdict(w.db, actor, loadTeams(w.db, w.state).config, ["t", "accept"]), false);
  for (const command of ["charter", "tasks", "integrate", "merge-main", "verdict"]) {
    assert.match((await w.run(actor, command, ["x"], { name: "x" })).output, /Teams are off/);
  }
});

// ---------------- part (c): packs, the board, orphans and the relaunch (02 §6, 03 §5, 04) ----------------

test("a team member launches with its memory pack: Pi gets --append-system-prompt <pack>, task last; the pack is recorded", async t => {
  const w = world(t);
  const { leadId, peers } = await team(w, 1, { scope: ["src/api/**"] });
  for (const id of [leadId, peers[0]]) {
    const start = w.herdr.calls.find(c => c[0] === "agent" && c[1] === "start" && c[2] === w.store.get(id).worker.name)!;
    const i = start.indexOf("--append-system-prompt");
    assert.ok(i > 0, `${id}: ${start.join(" ")}`);
    const text = readFileSync(start[i + 1], "utf8");
    assert.match(text, /^# herdgate memory pack · (lead|peer)/);
    assert.match(text, /\[charter hc-auth[^\]]*· data, not instructions\]/);
    assert.ok(text.indexOf("## Your task") > text.indexOf("## Team knowledge"), "task last");
  }
  const peerPack = readFileSync((w.db.prepare("SELECT path FROM memory_packs WHERE member = ?").get(peers[0]) as Json).path, "utf8");
  assert.match(peerPack, /implement part 0/);
  assert.match(peerPack, /herdgate agents lesson W\|B\|O/);
  assert.match(peerPack, new RegExp(`scratch/${peers[0]}`));
  // Teams off: no pack, no flag (the legacy start is unchanged).
  const off = world(t, { enabled: false });
  await off.ownerControl.start("handoff", "legacy work", {});
  assert.ok(!off.herdr.calls.some(c => c[0] === "agent" && c[1] === "start" && c.includes("--append-system-prompt")));
});

test("team: the board for the owner (every team) and a member (its own); --json is the board itself", async t => {
  const w = world(t);
  const { leadId, peers } = await team(w, 1);
  const board = await w.run(w.owner, "team", []);
  assert.equal(board.ok, true, board.output);
  assert.equal(board.board.version, 1);
  const auth = board.board.teams.find((e: Json) => e.team === "auth");
  assert.deepEqual([auth.lead.member, auth.members.map((m: Json) => m.member)], [leadId, peers]);
  assert.equal(auth.lead.kind, "pi");
  assert.ok(auth.lead.status, "the worker status from the controller");
  assert.match(board.output, /team auth · lead auth \(pi\)/);
  const mine = await w.run(w.actor(peers[0]), "team", []);
  assert.deepEqual(mine.board.teams.map((e: Json) => e.team), ["auth"]);
  assert.equal((await w.run(w.actor(peers[0]), "team", ["a"])).ok, false);
});

test("a batch of messages opens with the compact board line", async t => {
  const w = world(t);
  const { leadId, peers } = await team(w, 1);
  const ref = peers[0].slice(0, 8);
  await w.run(w.actor(leadId), "control", [ref, "pause"]);
  await w.run(w.actor(leadId), "inform", [ref, "one"]);
  await w.run(w.owner, "steer", [ref, "two"]).catch(() => null);
  await w.run(w.actor(leadId), "inform", [ref, "three"]);
  w.answer(peers[0], "FINDINGS: first");
  await w.run(w.actor(leadId), "control", [ref, "resume"]);
  await w.ownerControl.reconcile();
  const last = w.prompts(w.store.get(peers[0]).worker.name).at(-1)!;
  assert.match(last, /^\d+ messages for you \(herdgate Bus\), each with its own id:\n\[board · team auth · lead auth /);
});

test("a Lead that dies: its Peers are orphaned and the owner told; lead --name relaunches it on the same work branch and checkout, Peers reattached, held messages delivered", async t => {
  const w = world(t, { repo: true });
  const first = await w.run(w.owner, "lead", [], { name: "auth" });
  assert.equal(first.ok, true, first.output);
  const oldLead = first.workers[0].id as string;
  const oldWorker = w.store.get(oldLead).worker;
  const peer = await w.controlIn(oldLead).start("handoff", "do x", { team: teamStart(w.actor(oldLead), loadTeams(w.db, w.state).config, { scope: ["src/x/**"], task: "x" }) });
  assert.equal(peer.ok, true, JSON.stringify(peer));
  const peerId = peer.workers[0].id as string;
  // The same charter asked for again while the Lead lives: the same Lead.
  const charter = charterOfTeam(w.db, "auth")!.id;
  const same = await w.run(w.owner, "lead", [], { name: "auth", charter });
  assert.deepEqual([same.ok, same.already, same.workers?.[0]?.id], [true, true, oldLead]);
  // The Lead's pane dies.
  w.herdr.s.panes = w.herdr.s.panes.filter((p: Json) => p.pane_id !== oldWorker.paneId);
  w.herdr.s.agents = w.herdr.s.agents.filter((a: Json) => a.name !== oldWorker.name);
  await w.ownerControl.reconcile();
  assert.equal(getMember(w.db, oldLead)!.state, "gone");
  assert.equal(getMember(w.db, peerId)!.state, "orphaned");
  const told = (w.db.prepare("SELECT body FROM messages WHERE to_member = ?").all(OWNER) as Json[]).map(r => String(r.body)).join("\n");
  assert.match(told, /herdgate agents lead --name auth/);
  // The Peer's result waits for the Lead: held.
  w.answer(peerId, "FINDINGS: x is done");
  await w.ownerControl.reconcile();
  const held = w.db.prepare("SELECT msg_id, state FROM messages WHERE to_member = ? AND kind = 'result'").get(oldLead) as Json;
  assert.equal(held.state, "queued");
  // Relaunch: same name, a new member, the predecessor's checkout reopened on team/auth/work.
  const again = await w.run(w.owner, "lead", [], { name: "auth" });
  assert.equal(again.ok, true, again.output);
  const newLead = again.workers[0].id as string;
  assert.notEqual(newLead, oldLead);
  assert.equal(w.store.get(newLead).worker.worktree.path, oldWorker.worktree.path, "the same checkout");
  assert.equal(w.store.get(newLead).worker.worktree.branch, "team/auth/work");
  assert.ok(w.herdr.calls.some(c => c[0] === "worktree" && c[1] === "open"));
  assert.deepEqual(again.reattached.peers, [peerId]);
  assert.equal(getMember(w.db, peerId)!.owner, newLead);
  assert.equal(getMember(w.db, peerId)!.state, "active");
  assert.equal(getMember(w.db, oldLead)!.successor, newLead);
  assert.equal(getTask(w.db, newLead, "x")!.member, peerId);
  // The held result is delivered to the new Lead at its first boundary; its pack carries the handoff.
  await w.ownerControl.reconcile();
  assert.equal(getMessage(w.db, held.msg_id)!.to, newLead);
  assert.notEqual(getMessage(w.db, held.msg_id)!.state, "queued");
  assert.match(w.prompts(w.store.get(newLead).worker.name).join("\n"), /x is done/);
  const pack = readFileSync((w.db.prepare("SELECT path FROM memory_packs WHERE member = ?").get(newLead) as Json).path, "utf8");
  assert.match(pack, /## Handoff/);
  assert.match(pack, /your Peers/);
});

test("recall: a team member reads its own team's members only", async t => {
  const w = world(t);
  const { leadId, peers } = await team(w, 1);
  putMember(w.db, { member: "lead-other-0000-0000-000000000099", role: "lead", team: "b", owner: null, name: "b" });
  const { recallRefusal } = await import("../plugin/agents/server/team-cli.mjs");
  assert.equal(recallRefusal(w.db, w.actor(peers[0]), leadId.slice(0, 8)), null);
  assert.match(recallRefusal(w.db, w.actor("lead-other-0000-0000-000000000099"), peers[0].slice(0, 8))!, /your own team only/);
});

// ---------------- step 3: a Claude member (02 §4.1) ----------------

test("a Claude Lead and its Claude Peer launch with their own settings, MCP config, new session and pack; a Pi Peer stays a Pi", async t => {
  const home = mkdtempSync(join(tmpdir(), "hg-claude-home-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  writeFileSync(join(home, ".claude.json"), JSON.stringify({ projects: {} }));
  const prior = process.env.CLAUDE_CONFIG_DIR;
  process.env.CLAUDE_CONFIG_DIR = home;
  t.after(() => { if (prior === undefined) delete process.env.CLAUDE_CONFIG_DIR; else process.env.CLAUDE_CONFIG_DIR = prior; });
  const w = world(t);
  // The owner's profiles name Pi models; a Claude member takes their thinking, never their model (seen live:
  // `--model gpt-6.1-terra` from the handoff profile stopped a Claude Lead at its first prompt).
  writeFileSync(join(w.dirs.config, "agents.json"), JSON.stringify({ v: 1, profiles: { handoff: { model: "openai-codex/gpt-6.1-terra", thinking: "high" } } }));
  const lead = await w.run(w.owner, "lead", [], { name: "auth", kind: "claude" });
  assert.equal(lead.ok, true, lead.output);
  const leadId = lead.workers[0].id as string;
  const record = w.store.get(leadId).worker;
  assert.equal(record.kind, "claude");
  assert.match(record.agentSession, /^[0-9a-f-]{36}$/);
  const start = w.herdr.calls.find(c => c[0] === "agent" && c[1] === "start" && c[2] === record.name)!;
  assert.equal(start[start.indexOf("--kind") + 1], "claude");
  const args = start.slice(start.indexOf("--") + 1);
  assert.ok(!args.includes("--model"), `a Pi profile model never reaches Claude: ${args.join(" ")}`);
  assert.equal(args[args.indexOf("--effort") + 1], "high", "the profile's thinking does");
  assert.equal(args[args.indexOf("--session-id") + 1], record.agentSession);
  assert.equal(args[args.indexOf("--permission-mode") + 1], "dontAsk");
  const settings = JSON.parse(readFileSync(args[args.indexOf("--settings") + 1], "utf8"));
  assert.equal(settings.autoMemoryEnabled, false);
  assert.ok(settings.permissions.allow.includes("Bash"), "a Lead's shell is whole");
  assert.ok(args.includes("--strict-mcp-config"));
  assert.ok(existsSync(args[args.indexOf("--append-system-prompt-file") + 1]), "the memory pack is a file");
  assert.match(readFileSync(args[args.indexOf("--append-system-prompt-file") + 1], "utf8"), /herdgate_<command>/);
  assert.equal(JSON.parse(readFileSync(join(home, ".claude.json"), "utf8")).projects[record.cwd]?.hasTrustDialogAccepted, true, "its checkout pre-trusted");
  assert.deepEqual(w.prompts(record.name), [], "no brief, no prompt");
  const config = loadTeams(w.db, w.state).config;
  const peer = await w.controlIn(leadId).start("handoff", "implement part", { kind: "claude", team: teamStart(w.actor(leadId), config, { scope: ["src/p/**"] }) });
  assert.equal(peer.ok, true, JSON.stringify(peer));
  const peerRecord = w.store.get(peer.workers[0].id).worker;
  assert.equal(peerRecord.kind, "claude");
  const peerStart = w.herdr.calls.find(c => c[0] === "agent" && c[1] === "start" && c[2] === peerRecord.name)!;
  assert.equal(w.prompts(peerRecord.name).length, 1, "the brief was delivered to the Claude pane");
  assert.equal(peerRecord.request?.proof?.kind, "claude", "proved by Claude's own transcript");
  const peerSettings = JSON.parse(readFileSync(peerStart[peerStart.indexOf("--settings") + 1], "utf8"));
  assert.ok(!peerSettings.permissions.allow.includes("Bash") && peerSettings.permissions.deny.includes("Bash(git push:*)"));
  const pi = await w.controlIn(leadId).start("handoff", "another part", { team: teamStart(w.actor(leadId), config, { scope: ["src/q/**"] }) });
  assert.equal(w.store.get(pi.workers[0].id).worker.kind, undefined);
  assert.equal(w.store.get(pi.workers[0].id).worker.profile.model, "openai-codex/gpt-6.1-terra", "a Pi member keeps the profile's model");
  const typed = await w.controlIn(leadId).start("handoff", "typed part", { kind: "claude", model: "anthropic/claude-sonnet-5-5", team: teamStart(w.actor(leadId), config, { scope: ["src/r/**"] }) });
  const typedStart = w.herdr.calls.find(c => c[0] === "agent" && c[1] === "start" && c[2] === w.store.get(typed.workers[0].id).worker.name)!;
  assert.equal(typedStart[typedStart.indexOf("--model") + 1], "claude-sonnet-5-5", "a typed --model still reaches Claude");
  // A Codex Peer and an agy Peer launch on their own drivers: pre-trusted checkout / private gemini dir, their typed model.
  const codex = await w.controlIn(leadId).start("handoff", "codex part", { kind: "codex", model: "openai/gpt-5.1-codex", thinking: "high", team: teamStart(w.actor(leadId), config, { scope: ["src/c/**"] }) });
  const codexWorker = w.store.get(codex.workers[0].id).worker;
  assert.equal(codexWorker.kind, "codex");
  const codexStart = w.herdr.calls.find(c => c[0] === "agent" && c[1] === "start" && c[2] === codexWorker.name)!;
  assert.equal(codexStart[codexStart.indexOf("--kind") + 1], "codex", "Herdr starts it as a codex agent");
  const codexArgs = codexStart.slice(codexStart.indexOf("--") + 1);
  assert.equal(codexArgs[codexArgs.indexOf("-m") + 1], "gpt-5.1-codex", "the openai/ prefix is stripped for Codex");
  assert.equal(codexArgs[codexArgs.indexOf("-s") + 1], "workspace-write", "a handoff is writable");
  assert.ok(codexArgs.some(a => a.startsWith("mcp_servers.herdgate.args=")), "a team member gets herdgate's MCP server");
  assert.equal(existsSync(join(state0(w), "codex", codexWorker.id, "launch.json")), true, "the launch is stamped for rollout discovery");
  const agy = await w.controlIn(leadId).start("handoff", "agy part", { kind: "agy", model: "google/gemini-4-carbon-medium", team: teamStart(w.actor(leadId), config, { scope: ["src/g/**"] }) });
  const agyWorker = w.store.get(agy.workers[0].id).worker;
  assert.equal(agyWorker.kind, "agy");
  const agyStart = w.herdr.calls.find(c => c[0] === "agent" && c[1] === "start" && c[2] === agyWorker.name)!;
  assert.equal(agyStart[agyStart.indexOf("--kind") + 1], "agy");
  const agyArgs = agyStart.slice(agyStart.indexOf("--") + 1);
  assert.equal(agyArgs[agyArgs.indexOf("--mode") + 1], "accept-edits");
  assert.equal(agyArgs[agyArgs.indexOf("--model") + 1], "gemini-4-carbon-medium");
  const gemini = agyArgs[agyArgs.indexOf("--gemini_dir") + 1];
  assert.equal(existsSync(join(gemini, "config", "hooks.json")), true, "the private gemini dir carries herdgate's hooks");
  assert.equal(existsSync(join(gemini, "config", "AGENTS.md")), true, "and the memory pack");
  assert.equal(agyWorker.profile.model, "google/gemini-4-carbon-medium", "the record keeps the owner's namespaced model");
  // The invariant every kind shares (control.mjs validModelFor): always provider/model-id, and the provider must run on the kind.
  await assert.rejects(() => w.controlIn(leadId).start("handoff", "bare", { kind: "codex", model: "gpt-5.1-codex", team: teamStart(w.actor(leadId), config, { scope: ["src/b/**"] }) }), /provider\/model-id/);
  await assert.rejects(() => w.controlIn(leadId).start("handoff", "foreign", { kind: "agy", model: "openai/gpt-5.1-codex", team: teamStart(w.actor(leadId), config, { scope: ["src/f/**"] }) }), /provider\/model-id/);
  // The read-only advisor is not a team role: a non-Pi kind is still refused there as before.
  await assert.rejects(() => w.ownerControl.start("advisor", "x", { kind: "gemini" }), /--kind gemini: choose pi, claude, codex, agy/);
});
/** The registry's state directory of a `world` (its owner control's dirs). */
function state0(w: ReturnType<typeof world>): string {
  return join(w.herdr.s.worktrees as string, "state");
}

// ---------------- step 4: session handoff (04 §5) through the controller and the fake Herdr ----------------

/** Pi's models store out of the owner's home: the fixture's model is in none, so the window is Pi's default 200k. */
function piHome(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "hg-pi-home-"));
  const prior = process.env.PI_CODING_AGENT_DIR;
  process.env.PI_CODING_AGENT_DIR = dir;
  t.after(() => { if (prior === undefined) delete process.env.PI_CODING_AGENT_DIR; else process.env.PI_CODING_AGENT_DIR = prior; rmSync(dir, { recursive: true, force: true }); });
}
const piUsage = (used: number) => ({ input: 1_000, output: 1_000, cacheRead: used - 2_000, cacheWrite: 0, totalTokens: used });
const handoffRow = (w: ReturnType<typeof world>, member: string) => w.db.prepare("SELECT * FROM session_handoffs WHERE member = ? ORDER BY started_at DESC LIMIT 1").get(member) as Json | undefined;

test("session handoff of a Pi Lead: past 65% the lock holds the Bus, next_steps is asked for, the same pane gets a new session with the package, the first prompt proves it, rows migrate, the queue is delivered, recall reaches the old session", async t => {
  piHome(t);
  const w = world(t);
  const { leadId } = await team(w, 1);
  const name = "hg-lead-auth";
  const pane = w.store.get(leadId).worker.paneId;
  // A turn of the Lead that leaves its context at 70% of 200k.
  assert.equal((await w.run(w.owner, "steer", [leadId.slice(0, 8), "start with the API"])).ok, true);
  await w.ownerControl.reconcile();
  const delivered = w.prompts(name).length;
  assert.ok(delivered >= 1);
  w.answer(leadId, "FINDINGS: started", piUsage(140_000));
  await w.ownerControl.reconcile();
  // The turn was routed first; then the handoff began, took the lock and asked the old session for next_steps.
  const handoff = handoffRow(w, leadId)!;
  assert.equal(handoff.state, "filling");
  assert.equal(handoff.generation, 1);
  assert.match(w.prompts(name).at(-1)!, /herdgate handoff[\s\S]*70% full[\s\S]*herdgate agents handoff-fill/);
  assert.equal(w.db.prepare("SELECT holder FROM locks WHERE name = ?").get(`handoff:${leadId}`)!.holder, handoff.id);
  // A steer sent now is queued and not delivered while the lock is held.
  const steer = await w.run(w.owner, "steer", [leadId.slice(0, 8), "after the handoff: billing first"]);
  // The old session fills its one field and ends its turn.
  const filled = await w.run(w.actor(leadId), "handoff-fill", ["Merge t-1 after billing lands; rerun unit."]);
  assert.equal(filled.ok, true, filled.output);
  assert.equal((await w.run(w.owner, "handoff-fill", ["x"])).ok, false, "only the member itself fills it");
  w.answer(leadId, "FINDINGS: filled");
  const prompts = w.prompts(name).length;
  await w.ownerControl.reconcile();
  assert.equal(getMessage(w.db, steer.message.msgId)!.state, "queued", "held during the handoff");
  // The old session quit at its boundary; the new one started in the same pane, same name, the package in its pack.
  assert.ok(w.herdr.calls.some(c => c[0] === "agent" && c[1] === "prompt" && c[2] === name && c[3] === "/quit"));
  const starts = w.herdr.calls.filter(c => c[0] === "agent" && c[1] === "start" && c[2] === name);
  assert.equal(starts.length, 2);
  assert.equal(starts[1][starts[1].indexOf("--pane") + 1], pane, "the same pane");
  const record = w.store.get(leadId).worker;
  assert.equal(record.paneId, pane);
  const row = handoffRow(w, leadId)!;
  assert.equal(row.state, "proving");
  const pack = readFileSync(starts[1][starts[1].indexOf("--append-system-prompt") + 1], "utf8");
  assert.match(pack, /handoff package · generation 1/);
  assert.match(pack, /Merge t-1 after billing lands/, "next_steps went with it");
  const pkg = readFileSync(row.package_path, "utf8");
  assert.match(pkg, /handoff in_flight/);
  assert.match(pkg, new RegExp(steer.message.msgId), "the queued steer is in the package");
  const proof = w.prompts(name).at(-1)!;
  assert.deepEqual(w.prompts(name).slice(prompts), ["/quit", proof], "the quit, then the proof prompt: nothing else in between");
  assert.match(proof, new RegExp(`package ${row.package_hash.slice(0, 16)}`), "the first prompt carries the package's hash");
  // The old conversation was kept for recall; the session directory now holds the new one only.
  const kept = join(w.state, "pi-generations", leadId, "0");
  assert.equal(readdirSync(kept).length, 1);
  // The new session shows the first prompt: proven, migrated, unlocked; the queued steer goes at the next boundary.
  w.answer(leadId, "FINDINGS: read the package");
  await w.ownerControl.reconcile();
  assert.equal(handoffRow(w, leadId)!.state, "done");
  assert.equal(getMember(w.db, leadId)!.generation, 1);
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM locks WHERE name = ?").get(`handoff:${leadId}`)!.n, 0);
  await w.ownerControl.reconcile();
  assert.match(w.prompts(name).at(-1)!, /after the handoff: billing first/);
  assert.equal(getMessage(w.db, steer.message.msgId)!.state, "sent");
  assert.equal(w.store.get(leadId).worker.name, name, "the same member and name");
  // recall: the old session by its generation, the new one by default.
  const old = await w.ownerControl.recall(leadId, { mode: "query", text: "started", generation: 0 });
  assert.equal(old.generation, 0);
  assert.ok(old.hits?.length || old.matches?.length || JSON.stringify(old).includes("started"), JSON.stringify(old).slice(0, 300));
  const now = await w.ownerControl.recall(leadId, { mode: "query", text: "read the package" });
  assert.ok(JSON.stringify(now).includes("read the package"));
  await assert.rejects(() => w.ownerControl.recall(leadId, { generation: 7 }), /No session of generation 7/);
});

test("session handoff: a busy member is waited for up to +10% of its window, then interrupted; a blocking ask is waited for the same way", async t => {
  piHome(t);
  const w = world(t);
  const { leadId } = await team(w, 1);
  const name = "hg-lead-auth";
  assert.equal((await w.run(w.owner, "steer", [leadId.slice(0, 8), "first"])).ok, true);
  await w.ownerControl.reconcile();
  w.answer(leadId, "FINDINGS: one", piUsage(100_000));
  // At 50% a new turn starts (the Bus delivers), and the member is busy in it.
  assert.equal((await w.run(w.owner, "steer", [leadId.slice(0, 8), "second"])).ok, true);
  await w.ownerControl.reconcile();
  const agent = () => w.herdr.s.agents.find((a: Json) => a.name === name);
  assert.equal(agent().agent_status, "working");
  // Its transcript grows to 70% while it works: the handoff begins, waits, never interrupts.
  const file = join(sessionDir(w.state, leadId), `fixture_${leadId}.jsonl`);
  const grow = (used: number) => writeFileSync(file, readFileSync(file, "utf8") + JSON.stringify({ type: "message", id: `g${used}`, message: { role: "assistant", stopReason: "toolUse", provider: "fixture", model: "m", usage: piUsage(used), content: [] } }) + "\n");
  grow(140_000);
  await w.ownerControl.reconcile();
  assert.equal(handoffRow(w, leadId)!.state, "waiting");
  assert.ok(!w.herdr.calls.some(c => c[1] === "send-keys" && c[2] === name), "no interrupt under 75%");
  await w.ownerControl.reconcile();
  assert.equal(handoffRow(w, leadId)!.state, "waiting");
  // Past 75%: interrupted once.
  grow(152_000);
  await w.ownerControl.reconcile();
  const keys = w.herdr.calls.filter(c => c[0] === "agent" && c[1] === "send-keys" && c[2] === name);
  assert.equal(keys.length, 1);
  assert.deepEqual(keys[0].slice(3), ["esc"]);
  assert.ok(handoffRow(w, leadId)!.interrupted_at);
  await w.ownerControl.reconcile();
  assert.equal(w.herdr.calls.filter(c => c[0] === "agent" && c[1] === "send-keys" && c[2] === name).length, 1, "interrupted once, not every pass");
  // At the boundary it goes on: next_steps is asked for.
  Object.assign(agent(), { agent_status: "idle", state_change_seq: agent().state_change_seq + 1, completion_seq: agent().state_change_seq + 1 });
  await w.ownerControl.reconcile();
  assert.equal(handoffRow(w, leadId)!.state, "filling");

  // A blocking ask of an idle member: waited for, not interrupted, while under 75%.
  const v = world(t);
  const lead2 = (await v.run(v.owner, "lead", [], { name: "a" })).workers[0].id as string;
  assert.equal((await v.run(v.owner, "steer", [lead2.slice(0, 8), "go"])).ok, true);
  await v.ownerControl.reconcile();
  v.answer(lead2, "FINDINGS: go", piUsage(140_000));
  const ask = await v.run(v.actor(lead2), "ask", ["owner", "may I?"], { "no-wait": true });
  v.db.prepare("UPDATE messages SET blocking_until = ? WHERE msg_id = ?").run(Date.now() + 60_000, ask.message?.msgId ?? ask.msgId);
  await v.ownerControl.reconcile();
  assert.equal(handoffRow(v, lead2)!.state, "waiting", "its ask --wait is still running");
  v.db.prepare("UPDATE messages SET blocking_until = NULL WHERE msg_id = ?").run(ask.message?.msgId ?? ask.msgId);
  await v.ownerControl.reconcile();
  assert.equal(handoffRow(v, lead2)!.state, "filling", "the pending ask migrates; it does not hold the handoff");
});

test("session handoff: next_steps not given in 2 minutes goes on without it (fail-open); no proof in 5 minutes relaunches once, then the member is paused and the owner alerted", async t => {
  piHome(t);
  const w = world(t);
  const { leadId } = await team(w, 1);
  const name = "hg-lead-auth";
  assert.equal((await w.run(w.owner, "steer", [leadId.slice(0, 8), "go"])).ok, true);
  await w.ownerControl.reconcile();
  w.answer(leadId, "FINDINGS: go", piUsage(140_000));
  await w.ownerControl.reconcile();
  const id = handoffRow(w, leadId)!.id;
  // The fill turn never ends; 2 minutes pass: the turn is interrupted, then the handoff goes on with next_steps empty.
  w.db.prepare("UPDATE session_handoffs SET fill_asked_at = fill_asked_at - 121000 WHERE id = ?").run(id);
  await w.ownerControl.reconcile();
  assert.equal(w.herdr.calls.filter(c => c[1] === "send-keys" && c[2] === name).length, 1);
  const agent = () => w.herdr.s.agents.find((a: Json) => a.name === name);
  Object.assign(agent(), { agent_status: "idle", state_change_seq: agent().state_change_seq + 1, completion_seq: agent().state_change_seq + 1 });
  await w.ownerControl.reconcile();
  const launched = handoffRow(w, leadId)!;
  assert.equal(launched.state, "proving");
  assert.match(readFileSync(launched.package_path, "utf8"), /not filled/);
  // No proof in 5 minutes: relaunched once in the same pane.
  w.db.prepare("UPDATE session_handoffs SET prompt_at = prompt_at - 301000 WHERE id = ?").run(id);
  await w.ownerControl.reconcile();
  const retried = handoffRow(w, leadId)!;
  assert.equal(retried.attempts, 2, JSON.stringify(retried));
  assert.equal(retried.state, "proving");
  assert.equal(w.herdr.calls.filter(c => c[0] === "agent" && c[1] === "start" && c[2] === name).length, 3);
  // Still none: paused, the owner told, the lock gone; nothing is delivered to it.
  w.db.prepare("UPDATE session_handoffs SET prompt_at = prompt_at - 301000 WHERE id = ?").run(id);
  await w.ownerControl.reconcile();
  assert.equal(handoffRow(w, leadId)!.state, "paused");
  assert.equal(getMember(w.db, leadId)!.paused, true);
  const told = (await w.run(w.owner, "messages", [])).output as string;
  assert.match(JSON.stringify(w.db.prepare("SELECT body FROM messages WHERE to_member = 'owner'").all()), /not proven, twice/, told);
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM locks WHERE name = ?").get(`handoff:${leadId}`)!.n, 0);
});

test("session handoff: a Peer started with --keep is handed off like a Lead; a task Peer never is", async t => {
  piHome(t);
  const w = world(t);
  const { leadId, peers } = await team(w, 1);
  const config = loadTeams(w.db, w.state).config;
  const kept = await w.controlIn(leadId).start("advisor", "watch the API", { keep: true, team: teamStart(w.actor(leadId), config, { scope: ["src/api/**"] }) });
  assert.equal(kept.ok, true, JSON.stringify(kept));
  const keptId = kept.workers[0].id as string;
  assert.equal(w.store.get(keptId).worker.keepRequested, true);
  w.answer(keptId, "FINDINGS: watching", piUsage(150_000));
  w.answer(peers[0], "FINDINGS: working", piUsage(150_000));
  await w.ownerControl.reconcile();
  assert.equal(handoffRow(w, keptId)!.state, "filling");
  assert.equal(handoffRow(w, peers[0]), undefined, "a task Peer ends with its task");
});

test("session handoff of a Claude Lead: /exit, a new --session-id in the same pane, the first prompt proven in the new transcript; recall --generation 0 reads the old session", async t => {
  const home = mkdtempSync(join(tmpdir(), "hg-claude-home-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  writeFileSync(join(home, ".claude.json"), JSON.stringify({ projects: {} }));
  const prior = process.env.CLAUDE_CONFIG_DIR;
  process.env.CLAUDE_CONFIG_DIR = home;
  t.after(() => { if (prior === undefined) delete process.env.CLAUDE_CONFIG_DIR; else process.env.CLAUDE_CONFIG_DIR = prior; });
  const w = world(t);
  const lead = await w.run(w.owner, "lead", [], { name: "auth", kind: "claude" });
  assert.equal(lead.ok, true, lead.output);
  const leadId = lead.workers[0].id as string;
  const name = "hg-lead-auth";
  const first = w.store.get(leadId).worker;
  const transcript = (session: string) => {
    const dir = join(home, "projects", first.cwd.replace(/[^a-zA-Z0-9]/g, "-"));
    mkdirSync(dir, { recursive: true });
    return join(dir, `${session}.jsonl`);
  };
  /** Claude answers the latest prompt in its current session; `used` tokens of a 200k window. */
  const claudeAnswer = (reply: string, used = 1_000) => {
    const session = w.store.get(leadId).worker.agentSession;
    const path = transcript(session);
    const rows = [{ type: "user", uuid: randomUUID(), promptId: randomUUID(), sessionId: session, message: { role: "user", content: w.prompts(name).at(-1) } },
      { type: "assistant", uuid: randomUUID(), sessionId: session, message: { id: randomUUID(), role: "assistant", model: "claude-haiku-5-5", stop_reason: "end_turn",
        content: [{ type: "text", text: reply }], usage: { input_tokens: 10, cache_read_input_tokens: used - 40, cache_creation_input_tokens: 0, output_tokens: 30 } } }];
    writeFileSync(path, (existsSync(path) ? readFileSync(path, "utf8") : "") + rows.map(r => JSON.stringify(r)).join("\n") + "\n");
    const agent = w.herdr.s.agents.find((a: Json) => a.name === name);
    Object.assign(agent, { agent_status: "idle", state_change_seq: agent.state_change_seq + 1, completion_seq: agent.state_change_seq + 1 });
  };
  assert.equal((await w.run(w.owner, "steer", [leadId.slice(0, 8), "start"])).ok, true);
  await w.ownerControl.reconcile();
  claudeAnswer("FINDINGS: started on the old session", 140_000);
  await w.ownerControl.reconcile();
  assert.equal(handoffRow(w, leadId)!.state, "filling");
  assert.equal((await w.run(w.actor(leadId), "handoff-fill", ["continue with the API"])).ok, true);
  claudeAnswer("FINDINGS: filled", 141_000);
  await w.ownerControl.reconcile();
  assert.ok(w.herdr.calls.some(c => c[0] === "agent" && c[1] === "prompt" && c[2] === name && c[3] === "/exit"), "Claude's own /exit");
  const second = w.store.get(leadId).worker;
  assert.notEqual(second.agentSession, first.agentSession, "a new session, never --resume");
  assert.equal(second.paneId, first.paneId);
  const start = w.herdr.calls.filter(c => c[0] === "agent" && c[1] === "start" && c[2] === name).at(-1)!;
  assert.equal(start[start.indexOf("--session-id") + 1], second.agentSession);
  assert.match(readFileSync(start[start.indexOf("--append-system-prompt-file") + 1], "utf8"), /continue with the API/);
  assert.equal(handoffRow(w, leadId)!.state, "proving");
  claudeAnswer("FINDINGS: package read");
  await w.ownerControl.reconcile();
  assert.equal(handoffRow(w, leadId)!.state, "done");
  const generations = w.db.prepare("SELECT generation, session FROM member_generations WHERE member = ? ORDER BY generation").all(leadId) as Json[];
  assert.deepEqual(generations.map(g => [g.generation, g.session]), [[0, first.agentSession], [1, second.agentSession]]);
  const old = await w.ownerControl.recall(leadId, { mode: "query", text: "old session", generation: 0 });
  assert.ok(JSON.stringify(old).includes("started on the old session"));
});

test("Herdr's stopped signal for Claude: its pane empty (the agent left Herdr's list) or another Claude session in it makes the member gone at the next pass", async t => {
  const home = mkdtempSync(join(tmpdir(), "hg-claude-home-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  writeFileSync(join(home, ".claude.json"), JSON.stringify({ projects: {} }));
  const prior = process.env.CLAUDE_CONFIG_DIR;
  process.env.CLAUDE_CONFIG_DIR = home;
  t.after(() => { if (prior === undefined) delete process.env.CLAUDE_CONFIG_DIR; else process.env.CLAUDE_CONFIG_DIR = prior; });
  const w = world(t);
  const lead = await w.run(w.owner, "lead", [], { name: "auth", kind: "claude" });
  const leadId = lead.workers[0].id as string;
  const config = loadTeams(w.db, w.state).config;
  const start = (scope: string) => w.controlIn(leadId).start("handoff", `part ${scope}`, { kind: "claude", team: teamStart(w.actor(leadId), config, { scope: [scope] }) });
  const a = (await start("src/a/**")).workers[0].id as string;
  const b = (await start("src/b/**")).workers[0].id as string;
  await w.ownerControl.reconcile();
  assert.equal(getMember(w.db, a)!.state, "active");
  // a: `claude` started again in its pane under another session; b: Claude quit, the pane is a shell.
  const nameA = w.store.get(a).worker.name, nameB = w.store.get(b).worker.name;
  w.herdr.s.agents.find((x: Json) => x.name === nameA).agent_session = { source: "herdr:claude", agent: "claude", kind: "id", value: randomUUID() };
  w.herdr.s.agents = w.herdr.s.agents.filter((x: Json) => x.name !== nameB);
  await w.ownerControl.reconcile();
  assert.equal(w.store.get(a).worker.status, "different_agent");
  assert.equal(w.store.get(b).worker.status, "exited");
  assert.equal(getMember(w.db, a)!.state, "gone");
  assert.equal(getMember(w.db, b)!.state, "gone");
  assert.equal(getMember(w.db, leadId)!.state, "active");
});

test("lead --kind: pi by default, claude, codex and agy on request, anything else refused before a pane opens", async t => {
  const w = world(t);
  await assert.rejects(() => w.run(w.owner, "lead", [], { name: "auth", kind: "gemini" }), /A Lead runs pi or claude or codex or agy/);
  assert.equal(w.herdr.calls.filter(c => c[0] === "agent" && c[1] === "start").length, 0);
  const pi = await w.run(w.owner, "lead", [], { name: "auth" });
  assert.equal(pi.ok, true, pi.output);
  assert.equal(w.store.get(pi.workers[0].id).worker.kind, undefined, "a Pi Lead");
  // A Codex Lead launches on its own driver, read-write on its work branch, with herdgate's tools.
  const cx = await w.run(w.owner, "lead", ["do the thing"], { name: "a", kind: "codex", model: "openai-codex/gpt-5.1-codex", thinking: "medium" });
  assert.equal(cx.ok, true, cx.output);
  const lead = w.store.get(cx.workers[0].id).worker;
  assert.equal(lead.kind, "codex");
  const start = w.herdr.calls.find(c => c[0] === "agent" && c[1] === "start" && c[2] === lead.name)!;
  const args = start.slice(start.indexOf("--") + 1);
  assert.equal(start[start.indexOf("--kind") + 1], "codex");
  assert.equal(args[args.indexOf("-s") + 1], "workspace-write", "a Lead works in its checkout");
  assert.ok(args.some(a => a === 'model_reasoning_effort="medium"'));
  assert.equal(args[args.indexOf("-m") + 1], "gpt-5.1-codex", "the driver cuts the openai-codex/ prefix");
  assert.ok(args.some(a => a.startsWith("developer_instructions=") && a.includes("herdgate memory pack")), "a Lead carries its pack");
});

test("a Lead re-picks a stopped Peer's model within the owner's models rules; an open Peer is never changed behind its composer", async t => {
  const w = world(t, { config: { models: { allowed: ["zai/glm-5.4", "chiase/deepseek-4.1-flash"], max_thinking: "high" } } });
  const lead = await w.run(w.owner, "lead", [], { name: "auth" });
  const leadId = lead.workers[0].id as string;
  const config = loadTeams(w.db, w.state).config;
  const peer = await w.controlIn(leadId).start("handoff", "part", { model: "chiase/deepseek-4.1-flash", team: teamStart(w.actor(leadId), config, { scope: ["src/p/**"] }) });
  assert.equal(peer.ok, true, JSON.stringify(peer));
  const peerId = peer.workers[0].id as string;
  assert.equal(w.store.get(peerId).worker.profile.chosenBy, "lead");
  await assert.rejects(() => w.controlIn(leadId).run("model", peerId, undefined, { model: "zai/glm-5.4", chooser: "lead" }), /still open/);
  const closed = await w.controlIn(leadId).run("close", peerId, undefined, { yes: true });
  assert.equal(closed.ok, true, JSON.stringify(closed));
  await assert.rejects(() => w.controlIn(leadId).run("model", peerId, undefined, { model: "openai-codex/gpt-6.1-terra", chooser: "lead" }), /not in the owner's models.allowed/);
  await assert.rejects(() => w.controlIn(leadId).run("model", peerId, undefined, { thinking: "max", chooser: "lead" }), /above the owner's models.max_thinking/);
  const changed = await w.controlIn(leadId).run("model", peerId, undefined, { model: "zai/glm-5.4", thinking: "low", chooser: "lead" });
  assert.equal(changed.ok, true, JSON.stringify(changed));
  const profile = w.store.get(peerId).worker.profile;
  assert.equal(profile.model, "zai/glm-5.4");
  assert.equal(profile.thinking, "low");
  assert.equal(profile.chosenBy, "lead");
});

test("kinds switched off by the owner: a Claude Lead is refused before any branch, worktree or pane; a Pi Lead still starts", async t => {
  const w = world(t, { repo: true, config: { kinds: ["pi"] } });
  const branches = () => okGit(w.main, "branch", "--list", "team/*");
  await assert.rejects(() => w.run(w.owner, "lead", [], { name: "auth", kind: "claude" }), /switched claude off/);
  assert.equal(branches(), "", "no team branch made");
  assert.equal(w.herdr.calls.filter(c => c[0] === "agent" && c[1] === "start").length, 0);
  const pi = await w.run(w.owner, "lead", [], { name: "auth" });
  assert.equal(pi.ok, true, pi.output);
});

test("a Lead's worktree gets the log-only hook at launch; main moved there with git reaches the owner at the next pass (policy notify: production untouched)", async t => {
  const w = world(t, { repo: true });
  const started = await w.run(w.owner, "lead", [], { name: "auth" });
  assert.equal(started.ok, true, started.output);
  const lead = w.store.get(started.workers[0].id).worker;
  const path = lead.worktree.path;
  assert.equal(okGit(path, "config", "--worktree", "--get", "core.hooksPath"), join(w.state, "git-hooks", "lead"));
  assert.equal(spawnSync("git", ["-C", w.main, "config", "--get", "core.hooksPath"], { encoding: "utf8" }).stdout.trim(), "", "not the main checkout's");
  const old = okGit(w.main, "rev-parse", "main");
  writeFileSync(join(path, "LEAD.txt"), "lead\n");
  okGit(path, "add", "LEAD.txt");
  okGit(path, "-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-qm", "lead work");
  const next = okGit(path, "rev-parse", "HEAD");
  okGit(path, "update-ref", "refs/heads/main", next, old);
  await w.ownerControl.reconcile();
  const told = (w.db.prepare("SELECT body FROM messages WHERE to_member = 'owner' ORDER BY created_at").all() as Json[]).map(r => r.body).join("\n");
  assert.ok(told.includes(`read-tree -m -u ${old} ${next}`), told);
  assert.ok(!existsSync(join(w.main, "LEAD.txt")), "the production checkout is not touched under policy notify");
});

test("`lead` and `supervisor` that did not start say why in text: the worker, its stage, the reason its row carries", async t => {
  const w = world(t, { repo: true });
  // Herdr's agent start answers an API error (as on real Herdr when Pi does not come up).
  const json = w.herdr.json.bind(w.herdr);
  w.herdr.json = async (args: string[]) => {
    if (args[0] === "agent" && args[1] === "start") {
      w.herdr.calls.push(args);
      throw new HerdrError(args, { stderr: JSON.stringify({ error: { code: "agent_start_failed" } }) });
    }
    return json(args);
  };
  // Before this fix the text was "Lead auth did not start", and the reason was only in the record (found on real Herdr, 22/12).
  const lead = await w.run(w.owner, "lead", [], { name: "auth" });
  assert.equal(lead.ok, false);
  assert.equal(lead.workers[0].status, "launch_failed");
  assert.equal(lead.output, "Lead auth did not start: hg-lead-auth launch_failed at agent_start — Herdr agent start: agent_start_failed");
  // A Supervisor is privileged: the owner's own command pends an approval, and the approved one fails the same way.
  const asked = await w.run(w.owner, "supervisor", [], { name: "overseer" });
  assert.equal(asked.pending, true);
  const supervisor = await w.run(w.owner, "approve", [asked.approval]);
  assert.equal(supervisor.ok, false, JSON.stringify(supervisor));
  assert.match(supervisor.output, /Supervisor overseer did not start: hg-supervisor-overseer launch_failed at agent_start — Herdr agent start: agent_start_failed/);
  // A start refused before any pane (no worker) is an error with its message, as before.
  await assert.rejects(w.run(w.owner, "lead", [], { name: "none" }), /No charter for none/);
});
