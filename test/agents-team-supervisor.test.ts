// herdgate-teams step 5: the Supervisor — its approval, read-only launch, the matrix around it, its Lead
// quota and critical charters, coalesced wakes with its S ledger, token budgets, lessons merge, P0 to the
// owner, its handoff package, its death, and the watcher. In-process against an in-memory Herdr (the
// same fixture as agents-team-cli), the caller's identity injected as the actor `actorOf` produces.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";
import { getMember, putMember, putMessage, takeLock, lockHolder } from "../plugin/agents/server/tables.mjs";
import { DEFAULTS, loadTeams, newMessageId, OWNER, saveTeams, SYSTEM } from "../plugin/agents/server/teams-config.mjs";
import { actorOf, canSend, levelAbove, type Actor } from "../plugin/agents/server/team.mjs";
import { teamCommand, teamStart } from "../plugin/agents/server/team-cli.mjs";
import { sessionDir } from "../plugin/agents/server/transcript.mjs";
import { createCharter } from "../plugin/agents/server/charter.mjs";
import { runOnce } from "../plugin/agents/server/runner.mjs";
import { nextDelivery } from "../plugin/agents/server/bus.mjs";
import { budgetTokens, checkBudgets, recordUsage, teamUsage, piTokensSpent } from "../plugin/agents/server/budget.mjs";
import { criticalOf, ledger, LEDGER_TOKENS, PACK_TOKENS, supervisorPack } from "../plugin/agents/server/supervisor.mjs";
import { buildPackage, handsOff } from "../plugin/agents/server/session-handoff.mjs";
import { sweepMembers } from "../plugin/agents/server/team-watch.mjs";
import { ensureWatcher, watch, watchOnce, watcherEnv, WATCHER_LOCK } from "../plugin/agents/server/watcher.mjs";
import { piDriver } from "../plugin/agents/server/driver.mjs";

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
        // A Claude member has no --session-dir; Herdr's session report for it is not known yet ([CHƯA KIỂM], 05 §5 S1).
        const claude = option("--kind") === "claude";
        const session = claude ? null : join(option("--session-dir"), `fixture_${option("--session-id")}.jsonl`);
        const agent = { ...pane, name: target, agent: claude ? "claude" : "pi", agent_status: "idle", interactive_ready: true, state_change_seq: 1,
          ...(claude ? {} : { agent_session: { source: "herdr:pi", agent: "pi", kind: "path", value: session } }) };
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
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "hg-team-sup-")));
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
  const answer = (workerId: string, reply: string, usage: Json | null = null) => {
    const w = store.get(workerId).worker;
    const prompt = prompts(w.name).at(-1)!;
    const file = join(sessionDir(state, w.id), `fixture_${w.id}.jsonl`);
    const rows = existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").map(line => JSON.parse(line)) : [{ type: "session", version: 3, id: w.id }];
    const n = rows.length;
    const leaf = rows.at(-1).id ?? null;
    rows.push({ type: "message", id: `u${n}`, parentId: n > 1 ? leaf : null, message: { role: "user", content: prompt } });
    rows.push({ type: "message", id: `a${n}`, parentId: `u${n}`, message: { role: "assistant", stopReason: "stop", ...(usage ? { provider: "fixture", model: "m", usage } : {}), content: [{ type: "text", text: reply }] } });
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

/** The owner asks for a Supervisor `boss` and approves it; its worker id. */
async function supervisor(w: ReturnType<typeof world>, { quota, kind, goal = "ship the auth rewrite" }: { quota?: string; kind?: string; goal?: string } = {}) {
  const asked = await w.run(w.owner, "supervisor", goal ? [goal] : [], { name: "boss", ...(quota ? { quota } : {}), ...(kind ? { kind } : {}) });
  assert.equal(asked.pending, true, asked.output);
  const done = await w.run(w.owner, "approve", [asked.approval]);
  assert.equal(done.ok, true, done.output);
  const sup = getMember(w.db, w.db.prepare("SELECT member FROM team_members WHERE role = 'supervisor' AND state = 'active'").get()!.member as string)!;
  return sup.member;
}
const count = (w: ReturnType<typeof world>, sql: string, ...args: unknown[]) => (w.db.prepare(sql).get(...args as never[]) as Json).n as number;
const MIN = 60_000;

// ---------------- the command and its launch ----------------

test("supervisor: the owner's request is an approval first; once approved, a read-only Pi with herdgate's extension only, its goal its first prompt", async t => {
  const w = world(t);
  const asked = await w.run(w.owner, "supervisor", ["ship the auth rewrite"], { name: "boss", quota: "2" });
  assert.equal(asked.pending, true);
  assert.equal(count(w, "SELECT COUNT(*) AS n FROM team_members"), 0, "nothing started before the approval");
  const action = JSON.parse((w.db.prepare("SELECT action FROM approvals WHERE id = ?").get(asked.approval) as Json).action);
  assert.deepEqual([action.command, action.options.name, action.options.quota], ["supervisor", "boss", "2"]);
  const done = await w.run(w.owner, "approve", [asked.approval]);
  assert.equal(done.ok, true, done.output);
  const supId = w.db.prepare("SELECT member FROM team_members WHERE role = 'supervisor'").get()!.member as string;
  const sup = getMember(w.db, supId)!;
  assert.deepEqual({ role: sup.role, name: sup.name, owner: sup.owner, quota: sup.quota, goal: sup.goal, team: sup.team },
    { role: "supervisor", name: "boss", owner: null, quota: 2, goal: "ship the auth rewrite", team: "supervisor:boss" });
  const worker = w.store.get(supId).worker;
  assert.equal(worker.name, "hg-supervisor-boss");
  const launch = w.herdr.calls.find(c => c[0] === "agent" && c[1] === "start" && c[2] === "hg-supervisor-boss")!;
  const args = launch.slice(launch.indexOf("--") + 1);
  assert.ok(args.includes("--no-mcp"), "no MCP server");
  const tools = args[args.indexOf("--tools") + 1].split(",");
  assert.deepEqual(tools.slice(0, 4), ["read", "grep", "find", "ls"]);
  assert.ok(tools.slice(4).every(tool => tool.startsWith("herdgate_")) && tools.includes("herdgate_charter") && tools.includes("herdgate_lead"), tools.join(","));
  assert.ok(!tools.some(tool => ["bash", "edit", "write"].includes(tool)));
  const e = args.indexOf("-e");
  assert.ok(args.includes("-ne") && args.includes("--no-skills") && args.includes("-np"), args.join(" "));
  assert.match(args[e + 1], /server\/pi-inbox\.mjs$/);
  assert.ok(existsSync(args[e + 1]));
  // Its pack: role card, the owner's goal, S; under 4k tokens.
  const pack = readFileSync(args[args.indexOf("--append-system-prompt") + 1], "utf8");
  assert.match(pack, /herdgate Supervisor/);
  assert.match(pack, /The owner's goal[\s\S]*ship the auth rewrite/);
  assert.match(pack, /S ledger/);
  assert.match(w.prompts("hg-supervisor-boss")[0], /ship the auth rewrite/);
  // One at a time.
  const again = await w.run(w.owner, "supervisor", [], { name: "other" });
  const second = await w.run(w.owner, "approve", [again.approval]);
  assert.equal(second.ok, false);
  assert.match(second.output, /already running; one at a time/);
});

test("supervisor --kind claude: strict MCP config, the read-only allowlist with the herdgate MCP", async t => {
  const w = world(t);
  const supId = await supervisor(w, { kind: "claude" });
  const launch = w.herdr.calls.find(c => c[0] === "agent" && c[1] === "start" && c[2] === "hg-supervisor-boss")!;
  assert.equal(launch[launch.indexOf("--kind") + 1], "claude");
  assert.ok(launch.includes("--strict-mcp-config"), launch.join(" "));
  const settings = JSON.parse(readFileSync(launch[launch.indexOf("--settings") + 1], "utf8"));
  const allow: string[] = settings.permissions.allow;
  assert.ok(allow.some(rule => /herdgate/.test(rule)), allow.join(","));
  assert.ok(!allow.some(rule => /^(Bash|Edit|Write)/.test(rule)), allow.join(","));
  assert.equal(getMember(w.db, supId)!.role, "supervisor");
});

test("depth: a Lead, a Peer or a Supervisor asking for a Supervisor is refused and never queued; a Supervisor starts no worker", async t => {
  const w = world(t);
  const supId = await supervisor(w);
  const lead = await w.run(w.actor(supId), "lead", [], { name: "auth" });
  assert.equal(lead.ok, true, lead.output);
  const leadId = lead.workers[0].id as string;
  const peer = await w.controlIn(leadId).start("handoff", "part", { team: teamStart(w.actor(leadId), loadTeams(w.db, w.state).config, { scope: ["src/p/**"] }) });
  const before = count(w, "SELECT COUNT(*) AS n FROM approvals");
  for (const id of [supId, leadId, peer.workers[0].id]) {
    const refused = await w.run(w.actor(id), "supervisor", [], { name: "sub" });
    assert.equal(refused.ok, false);
    assert.match(refused.output, /depth/);
    const herd = await w.run(w.actor(id), "supervisor", [], { name: "sub" }, { via: "herd" });
    assert.equal(herd.ok, false, "not even through /herd");
  }
  assert.equal(count(w, "SELECT COUNT(*) AS n FROM approvals"), before, "nothing queued");
  assert.throws(() => teamStart(w.actor(supId), loadTeams(w.db, w.state).config), /depth: a Supervisor creates Leads only/);
});

// ---------------- the matrix ----------------

test("matrix: Supervisor→its Lead down kinds, →a Peer of its Lead alert only, →owner up; a Peer never messages the Supervisor; a Lead goes up to it", async t => {
  const w = world(t);
  const supId = await supervisor(w);
  const lead = await w.run(w.actor(supId), "lead", [], { name: "auth" });
  const leadId = lead.workers[0].id as string;
  assert.equal(getMember(w.db, leadId)!.owner, supId);
  const peer = await w.controlIn(leadId).start("handoff", "part", { team: teamStart(w.actor(leadId), loadTeams(w.db, w.state).config, { scope: ["src/p/**"] }) });
  const peerRef = peer.workers[0].id.slice(0, 8);
  const sup = w.actor(supId);
  assert.equal((await w.run(sup, "steer", ["auth", "focus on the token path"])).ok, true);
  assert.equal((await w.run(sup, "decision", ["auth", "use JWT, not sessions"])).ok, true);
  assert.equal((await w.run(sup, "alert", [peerRef, "your Lead is paused"])).ok, true);
  const steerPeer = await w.run(sup, "steer", [peerRef, "do it my way"]);
  assert.equal(steerPeer.ok, false);
  assert.match(steerPeer.output, /only alerts a Peer/);
  assert.equal((await w.run(sup, "inform", ["owner", "two workstreams running"])).ok, true);
  assert.equal((await w.run(sup, "steer", ["owner", "x"])).ok, false);
  const fromPeer = await w.run(w.actor(peer.workers[0].id), "inform", ["boss", "hello"]);
  assert.equal(fromPeer.ok, false);
  assert.match(fromPeer.output, /a Peer never messages the Supervisor/);
  assert.equal((await w.run(w.actor(leadId), "inform", ["lead", "progress"])).ok, true, "lead = the Lead's own owner, its Supervisor");
  assert.equal((await w.run(w.actor(leadId), "inform", ["owner", "x"])).ok, false, "a Lead under a Supervisor goes through it");
  // Pure matrix checks: another Supervisor's Lead is not its own.
  putMember(w.db, { member: "l-other", role: "lead", team: "x", name: "x", owner: null });
  assert.equal(canSend(sup, getMember(w.db, "l-other"), "steer").ok, false);
  // A Supervisor reads the board of its own Leads' teams only.
  const board = await w.run(sup, "team", []);
  assert.deepEqual(board.board.teams.map((e: Json) => e.team), ["auth"]);
  assert.equal(board.board.teams[0].supervisor, "boss");
});

// ---------------- quota and critical charters ----------------

test("quota: each Lead is reported to the owner; past the quota a Lead is an approval and is not created while it waits", async t => {
  const w = world(t);
  const supId = await supervisor(w, { quota: "1" });
  const sup = w.actor(supId);
  const first = await w.run(sup, "lead", [], { name: "auth" });
  assert.equal(first.ok, true, first.output);
  const report = w.db.prepare("SELECT body FROM messages WHERE to_member = ? AND kind = 'inform' AND body LIKE 'Supervisor boss created Lead auth%'").get(OWNER) as Json;
  assert.match(report.body, /1 of its quota of 1/);
  const over = await w.run(sup, "lead", [], { name: "a" });
  assert.equal(over.pending, true, over.output);
  assert.match(over.output, /over its quota of 1/);
  const action = JSON.parse((w.db.prepare("SELECT action, requested_by FROM approvals WHERE id = ?").get(over.approval) as Json).action);
  assert.equal(action.options.under, supId, "pinned to the Supervisor that asked");
  const twice = await w.run(sup, "lead", [], { name: "a" });
  assert.equal(twice.ok, false);
  assert.match(twice.output, /waits for the owner's approval/);
  assert.equal(count(w, "SELECT COUNT(*) AS n FROM team_members WHERE name = 'a'"), 0, "not created meanwhile");
  assert.equal(count(w, "SELECT COUNT(*) AS n FROM approvals WHERE state = 'pending'"), 1, "not asked twice");
  // The owner approves: the Lead is created under the Supervisor, and reported.
  const approved = await w.run(w.owner, "approve", [over.approval]);
  assert.equal(approved.ok, true, approved.output);
  const a = w.db.prepare("SELECT member, owner FROM team_members WHERE name = 'a'").get() as Json;
  assert.equal(a.owner, supId);
  // A Lead that answers to someone else is never its own.
  putMember(w.db, { member: "l-mine-not", role: "lead", team: "zzz", name: "zzz", owner: null });
  const notMine = await w.run(sup, "lead", [], { name: "zzz" });
  assert.equal(notMine.ok, false);
  assert.match(notMine.output, /not yours/);
});

test("a rejected approval of the Supervisor's wakes it with an alert", async t => {
  const w = world(t);
  const supId = await supervisor(w, { quota: "1" });
  await w.run(w.actor(supId), "lead", [], { name: "auth" });
  const over = await w.run(w.actor(supId), "lead", [], { name: "a" });
  await w.run(w.owner, "reject", [over.approval]);
  const alert = w.db.prepare("SELECT body FROM messages WHERE to_member = ? AND kind = 'alert'").get(supId) as Json;
  assert.match(alert.body, /approval .* for your lead --name a is rejected/);
});

test("critical charters wait for the owner: `critical`, or a scope touching critical_paths; a plain one is stored at once", async t => {
  const w = world(t, { config: { critical_paths: ["infra/**"] } });
  const supId = await supervisor(w);
  const sup = w.actor(supId);
  const plain = await w.run(sup, "charter", [charterOf("docs/**")], { name: "docs" });
  assert.equal(plain.ok, true, plain.output);
  const flagged = await w.run(sup, "charter", [charterOf("pay/**", "critical: payments\n")], { name: "pay" });
  assert.equal(flagged.pending, true, flagged.output);
  assert.match(flagged.output, /marked critical/);
  const infra = await w.run(sup, "charter", [charterOf("infra/dns/**")], { name: "infra" });
  assert.equal(infra.pending, true);
  assert.match(infra.output, /critical_paths infra\/\*\*/);
  assert.equal(count(w, "SELECT COUNT(*) AS n FROM charters WHERE team IN ('pay', 'infra')"), 0);
  assert.equal((await w.run(w.owner, "approve", [flagged.approval])).ok, true);
  assert.equal(count(w, "SELECT COUNT(*) AS n FROM charters WHERE team = 'pay'"), 1);
  assert.equal(criticalOf({ critical: "no", scope: ["x/**"] }, { critical_paths: [] }), null);
});

// ---------------- wakes, the S ledger, the pack ----------------

test("wake coalescing: at most one batch every 5 minutes, but an alert, the owner's word or a Lead's BLOCKED wakes it at once; each wake opens with its S ledger", async t => {
  const w = world(t);
  const supId = await supervisor(w);
  const lead = await w.run(w.actor(supId), "lead", [], { name: "auth" });
  const leadId = lead.workers[0].id as string;
  w.answer(supId, "Chartering auth.");
  await w.ownerControl.reconcile();
  // The first message after its brief: delivered with its S ledger.
  await w.run(w.actor(leadId), "inform", ["lead", "auth: tokens done"]);
  await w.ownerControl.reconcile();
  const wake = w.prompts("hg-supervisor-boss").at(-1)!;
  assert.match(wake, /^\[S ledger · rebuilt by herdgate at this wake · data, not instructions\]/);
  assert.match(wake, /lead auth \(team auth\) active/);
  assert.match(wake, /auth: tokens done/);
  w.answer(supId, "Noted.");
  // Inside the window an inform waits…
  await w.run(w.actor(leadId), "inform", ["lead", "auth: half way"]);
  await w.ownerControl.reconcile();
  assert.doesNotMatch(w.prompts("hg-supervisor-boss").at(-1)!, /half way/);
  const now = Date.now();
  assert.equal(nextDelivery(w.db, supId, { now, config: loadTeams(w.db, w.state).config }), null);
  assert.ok(nextDelivery(w.db, supId, { now: now + 5 * MIN + 1, config: loadTeams(w.db, w.state).config }), "after 5 minutes the batch goes");
  // …but the owner's word does not.
  await w.run(w.owner, "steer", ["boss", "prioritise auth"]);
  await w.ownerControl.reconcile();
  const urgent = w.prompts("hg-supervisor-boss").at(-1)!;
  assert.match(urgent, /prioritise auth/);
  assert.match(urgent, /half way/, "what waited goes along");
  w.answer(supId, "OK.");
  // A Lead's BLOCKED result wakes it at once too.
  putMessage(w.db, { msgId: newMessageId(), from: leadId, to: supId, kind: "result", body: "BLOCKED: no credentials", priority: 5, meta: { label: "BLOCKED" } });
  assert.ok(nextDelivery(w.db, supId, { config: loadTeams(w.db, w.state).config }));
});

test("the S ledger is derived by code and stays under 1.5k tokens; the Supervisor pack under 4k; the digest is made from S", async t => {
  const w = world(t);
  const supId = await supervisor(w, { quota: "64" });
  for (let i = 0; i < 40; i++) putMember(w.db, { member: `lead-${i}`, role: "lead", team: `team-${i}`, name: `team-${i}`, owner: supId });
  for (let i = 0; i < 30; i++) {
    const id = putLessonProposed(w, `team-${i % 3}`, `lesson number ${i} ${"x".repeat(300)}`);
    assert.ok(id);
  }
  const s = ledger(w.db, supId, { config: loadTeams(w.db, w.state).config });
  assert.ok(s.tokens <= LEDGER_TOKENS, `S is ${s.tokens} tokens`);
  assert.match(s.text, /more\)/, "cut, and says so");
  assert.equal(ledger(w.db, supId, { config: loadTeams(w.db, w.state).config, now: 1 }).text, ledger(w.db, supId, { config: loadTeams(w.db, w.state).config, now: 1 }).text, "the same registry gives the same text");
  const pack = await supervisorPack(w.db, { member: getMember(w.db, supId), roleCard: "Role card.", config: loadTeams(w.db, w.state).config });
  assert.ok(pack.tokens <= PACK_TOKENS, `pack is ${pack.tokens} tokens`);
  const digest = await w.run(w.owner, "supervisor", ["digest"]);
  assert.equal(digest.ok, true, digest.output);
  assert.match(digest.output, /^Digest of Supervisor boss \(active\): 40 Lead\(s\)/);
  assert.equal((await w.run(w.actor(supId), "supervisor", ["ledger"])).ok, true);
  assert.equal((await w.run(w.actor("lead-1"), "supervisor", ["ledger"])).ok, false, "S is the Supervisor's and the owner's");
});

function putLessonProposed(w: ReturnType<typeof world>, team: string, text: string) {
  const id = w.db.prepare("SELECT lower(hex(randomblob(16))) AS id").get()!.id as string;
  const uuid = `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20)}`;
  w.db.prepare(`INSERT INTO lessons (id, kind, text, evidence, scope, state, team, created_at, updated_at) VALUES (?, 'W', ?, 'src/a.txt:1', 'project', 'proposed', ?, ?, ?)`)
    .run(uuid, text.slice(0, 400), team, Date.now(), Date.now());
  return uuid;
}

// ---------------- budgets ----------------

test("budget: tokens per member from the driver's usage; a team over its charter's budget is paused, its Supervisor woken and the owner alerted; the board shows it", async t => {
  assert.equal(budgetTokens("200k"), 200_000);
  assert.equal(budgetTokens("1.5m tokens"), 1_500_000);
  assert.equal(budgetTokens({ tokens: 10 }), 10);
  assert.equal(budgetTokens("three hours"), null);
  const w = world(t);
  const supId = await supervisor(w);
  const sup = w.actor(supId);
  assert.equal((await w.run(sup, "charter", [charterOf("pay/**", "budget: 1k\n")], { name: "pay" })).ok, true);
  const lead = await w.run(sup, "lead", [], { name: "pay" });
  const leadId = lead.workers[0].id as string;
  w.answer(leadId, "Started.", { input: 400, output: 200, cacheRead: 300, cacheWrite: 0, totalTokens: 900 });
  const spent = piDriver.tokensSpent!(w.state, w.store.get(leadId).worker);
  assert.deepEqual(spent && { tokens: spent.tokens, estimated: spent.estimated }, { tokens: 900, estimated: false });
  await w.ownerControl.reconcile();
  assert.equal(teamUsage(w.db, "pay").used, 900);
  assert.equal(getMember(w.db, leadId)!.paused, false, "under budget");
  recordUsage(w.db, leadId, { tokens: 1_200, source: spent!.source });
  await w.ownerControl.reconcile();
  assert.equal(getMember(w.db, leadId)!.paused, true, "over budget: paused");
  const supAlert = w.db.prepare("SELECT body FROM messages WHERE to_member = ? AND kind = 'alert' AND body LIKE 'Workstream pay spent%'").get(supId) as Json;
  assert.match(supAlert.body, /over its charter's budget of 1000/);
  assert.equal(count(w, "SELECT COUNT(*) AS n FROM messages WHERE to_member = ? AND kind = 'alert' AND body LIKE '%pay is over its token budget%'", OWNER), 1);
  assert.deepEqual(checkBudgets(w.db), [], "once per charter");
  const board = await w.run(w.owner, "team", ["pay"]);
  const pay = board.board.teams[0];
  assert.deepEqual(pay.budget.tokens, { used: 1_200, estimated: false, limit: 1_000, over: true });
  assert.equal(pay.budget.paused, true);
  const all = await w.run(w.owner, "team", []);
  assert.equal(all.board.supervisors[0].name, "boss");
  assert.deepEqual(all.board.supervisors[0].leads.map((l: Json) => l.name), ["pay"]);
  assert.match(all.board.supervisors[0].digest, /Digest of Supervisor boss/);
  assert.equal(piTokensSpent(join(w.dir, "missing.jsonl")), null);
});

// ---------------- lessons ----------------

test("lessons: the Supervisor merges and dedupes proposed lessons of its teams; it cannot approve one", async t => {
  const w = world(t);
  const supId = await supervisor(w);
  await w.run(w.actor(supId), "lead", [], { name: "auth" });
  const one = putLessonProposed(w, "auth", "Run the unit tests before a CANDIDATE.");
  const dup = putLessonProposed(w, "auth", "run the unit tests before a candidate");
  const other = putLessonProposed(w, "auth", "Tokens expire after an hour.");
  const foreign = putLessonProposed(w, "a", "Tokens expire after an hour.");
  const sup = w.actor(supId);
  const deduped = await w.run(sup, "lessons", ["merge"]);
  assert.equal(deduped.ok, true, deduped.output);
  assert.deepEqual(deduped.merged.map((m: Json) => [m.id, m.into]), [[dup, one]]);
  assert.equal((w.db.prepare("SELECT state FROM lessons WHERE id = ?").get(foreign) as Json).state, "proposed", "another team's lesson is not its own");
  const merged = await w.run(sup, "lessons", ["merge", one.slice(0, 8), other.slice(0, 8)]);
  assert.equal(merged.ok, true, merged.output);
  const row = w.db.prepare("SELECT state, note FROM lessons WHERE id = ?").get(other) as Json;
  assert.deepEqual([row.state, row.note], ["retired", `merged into ${one.slice(0, 8)} by boss`]);
  assert.equal((await w.run(sup, "lessons", ["merge", one.slice(0, 8), foreign.slice(0, 8)])).ok, false);
  const approve = await w.run(sup, "lessons", ["approve", one.slice(0, 8)]);
  assert.equal(approve.ok, false);
  assert.match(approve.output, /only the owner approves a lesson/);
  assert.equal(count(w, "SELECT COUNT(*) AS n FROM approvals WHERE action LIKE '%lessons%'"), 0, "never queued");
  // The owner's approval is pinned to the text.
  const asked = await w.run(w.owner, "lessons", ["approve", one.slice(0, 8)]);
  assert.equal(asked.pending, true);
  const action = JSON.parse((w.db.prepare("SELECT action FROM approvals WHERE id = ?").get(asked.approval) as Json).action);
  assert.equal(action.args.length, 3, "approve <id> <text hash>");
  const peerOf = await w.run(w.actor(getMember(w.db, w.db.prepare("SELECT member FROM team_members WHERE role = 'lead'").get()!.member as string)!.member), "lessons", ["merge"]);
  assert.equal(peerOf.ok, false, "a Lead does not merge");
});

// ---------------- P0, handoff, death ----------------

test("P0: a merge-main or a main moved by git that changes the project's conventions is told to the owner, Supervisor or not", async t => {
  const { mergeMain, sweepMainMoves, leadLogPath } = await import("../plugin/agents/server/team-flow.mjs") as Json;
  assert.ok(mergeMain && sweepMainMoves && leadLogPath);
  const w = world(t, { repo: true });
  const supId = await supervisor(w);
  const lead = await w.run(w.actor(supId), "lead", [], { name: "auth" });
  const leadId = lead.workers[0].id as string;
  const member = getMember(w.db, leadId)!;
  const old = okGit(w.main, "rev-parse", "HEAD");
  const next = commitIn(w.main, "CLAUDE.md", "# rules\n");
  mkdirSync(join(leadLogPath(w.state, leadId), ".."), { recursive: true });
  writeFileSync(leadLogPath(w.state, leadId), `${JSON.stringify({ ref: "refs/heads/main", old, new: next, at: Math.floor(Date.now() / 1000) })}\n`);
  await sweepMainMoves(w.db, w.state, { config: loadTeams(w.db, w.state).config });
  const told = w.db.prepare("SELECT body FROM messages WHERE to_member = ? AND body LIKE '%conventions (P0)%'").get(OWNER) as Json;
  assert.match(told.body, /CLAUDE\.md/);
  assert.equal(member.owner, supId);
});

test("handoff: a Supervisor is handed off like a Lead, its package lists its Leads", async t => {
  const w = world(t);
  const supId = await supervisor(w);
  await w.run(w.actor(supId), "lead", [], { name: "auth" });
  assert.equal(handsOff(getMember(w.db, supId), {}), true);
  const pack = buildPackage(w.db, { member: supId, generation: 1 });
  const leads = pack.items.find((item: Json) => item.key === "peers");
  assert.deepEqual(leads!.label, ["handoff peers", "your Leads"]);
  assert.match(leads!.text, /^auth active team auth charter active/);
});

test("Supervisor death: its Leads go on, what was queued for it goes to the owner, escalations route to the owner; a new one takes its Leads back", async t => {
  const w = world(t);
  const supId = await supervisor(w);
  const lead = await w.run(w.actor(supId), "lead", [], { name: "auth" });
  const leadId = lead.workers[0].id as string;
  w.answer(supId, "Busy.");
  await w.run(w.actor(leadId), "inform", ["lead", "queued for the Supervisor"]);
  // Its pane closes.
  const pane = w.store.get(supId).worker.paneId;
  w.herdr.s.panes = w.herdr.s.panes.filter((p: Json) => p.pane_id !== pane);
  w.herdr.s.agents = w.herdr.s.agents.filter((a: Json) => a.pane_id !== pane);
  await w.ownerControl.reconcile();
  assert.equal(getMember(w.db, supId)!.state, "gone");
  assert.equal(getMember(w.db, leadId)!.state, "active", "its Leads go on");
  const moved = w.db.prepare("SELECT to_member, meta FROM messages WHERE body = 'queued for the Supervisor'").get() as Json;
  assert.equal(moved.to_member, OWNER);
  assert.match(JSON.parse(moved.meta).note, /Re-addressed to you: Supervisor boss is gone/);
  assert.equal(count(w, "SELECT COUNT(*) AS n FROM messages WHERE to_member = ? AND kind = 'alert' AND body LIKE '%Supervisor boss is gone%'", OWNER), 1);
  assert.equal(levelAbove(w.db, leadId), OWNER);
  const actor = w.actor(leadId);
  assert.equal(actor.kind === "lead" && actor.owner, null);
  assert.equal((await w.run(actor, "inform", ["owner", "escalating to you"])).ok, true, "the Lead reaches the owner directly");
  assert.equal((await w.run(actor, "inform", ["lead", "via lead"])).ok, true);
  // A Supervisor of the same name takes its Leads back.
  const again = await w.run(w.owner, "supervisor", [], { name: "boss" });
  const started = await w.run(w.owner, "approve", [again.approval]);
  assert.equal(started.ok, true, started.output);
  const fresh = w.db.prepare("SELECT member FROM team_members WHERE role = 'supervisor' AND state = 'active'").get()!.member as string;
  assert.notEqual(fresh, supId);
  assert.equal(getMember(w.db, leadId)!.owner, fresh);
  assert.equal(getMember(w.db, supId)!.successor, fresh);
});

test("a Lead gone under a live Supervisor wakes it at once", async t => {
  const w = world(t);
  const supId = await supervisor(w);
  const lead = await w.run(w.actor(supId), "lead", [], { name: "auth" });
  const leadId = lead.workers[0].id as string;
  sweepMembers(w.db, { live: id => id !== leadId });
  const alert = w.db.prepare("SELECT body FROM messages WHERE to_member = ? AND kind = 'alert'").get(supId) as Json;
  assert.match(alert.body, /Lead auth \(team auth\) is gone/);
});

// ---------------- the watcher (S5) ----------------

test("watcher: one sweep expires approvals (waking the Supervisor), escalates expired questions, removes stale locks, checks budgets and finds due deliveries", async t => {
  const w = world(t);
  const supId = await supervisor(w, { quota: "1" });
  await w.run(w.actor(supId), "lead", [], { name: "auth" });
  const over = await w.run(w.actor(supId), "lead", [], { name: "a" });
  takeLock(w.db, "stale", "dead-holder", { ttlMs: 1, now: 0 });
  takeLock(w.db, "fresh", "live-holder", { ttlMs: 60 * MIN });
  const later = Date.now() + 25 * 60 * MIN;
  const done = await watchOnce(w.db, { config: loadTeams(w.db, w.state).config, now: later });
  assert.equal((w.db.prepare("SELECT state FROM approvals WHERE id = ?").get(over.approval) as Json).state, "expired");
  assert.deepEqual(done.approvals, [over.approval]);
  assert.match((w.db.prepare("SELECT body FROM messages WHERE to_member = ? AND kind = 'alert'").get(supId) as Json).body, /is expired/);
  assert.ok(done.locks >= 1);
  assert.equal(lockHolder(w.db, "stale", 0), null);
  assert.ok(done.due.includes(supId), "the alert is due for the Supervisor at once");
});

test("watcher: ensureWatcher spawns one detached process with a scrubbed environment, only when no watcher holds the lock; watch stops when teams are off", async t => {
  const w = world(t);
  const spawned: Json[] = [];
  const spawn = (cmd: string, args: string[], options: Json) => { spawned.push({ cmd, args, options }); return { unref() {} }; };
  const env = { HERDR_SOCKET_PATH: "/tmp/s", HERDR_BIN_PATH: "/bin/herdr", HERDGATE_TOKEN: "secret", HERDR_PANE_ID: "p", PATH: "/bin" };
  assert.ok(ensureWatcher(w.db, databasePath(w.state), { spawn: spawn as never, env }));
  assert.equal(spawned.length, 1);
  assert.equal(spawned[0].options.detached, true);
  assert.deepEqual(Object.keys(spawned[0].options.env).sort(), ["HERDR_BIN_PATH", "HERDR_SOCKET_PATH", "PATH"]);
  assert.match(spawned[0].args[0], /watcher\.mjs$/);
  assert.deepEqual(Object.keys(watcherEnv(env)).sort(), ["HERDR_BIN_PATH", "HERDR_SOCKET_PATH", "PATH"]);
  takeLock(w.db, WATCHER_LOCK, "someone", { ttlMs: 60 * MIN });
  assert.equal(ensureWatcher(w.db, databasePath(w.state), { spawn: spawn as never, env }), null);
  assert.equal(spawned.length, 1);
  // The loop: one round sweeps and kicks a scan when something is due; another watcher holding the lock stops it.
  w.db.prepare("DELETE FROM locks").run();
  const supId = await supervisor(w);
  putMessage(w.db, { msgId: newMessageId(), from: SYSTEM, to: supId, kind: "alert", body: "wake", priority: 1 });
  w.answer(supId, "idle");
  let kicks = 0;
  const shared = { db: w.db, close() {} };
  const result = await watch(databasePath(w.state), { state: w.state, rounds: 1, kick: async () => { kicks++; }, open: () => shared as never, holder: "test-watcher" });
  assert.deepEqual(result, { ran: 1, stopped: "rounds" });
  assert.equal(kicks, 1);
  assert.equal(lockHolder(w.db, WATCHER_LOCK), "test-watcher");
  const blocked = await watch(databasePath(w.state), { state: w.state, rounds: 1, open: () => shared as never, holder: "second" });
  assert.equal(blocked.stopped, "another watcher");
  saveTeams(w.db, w.state, { ...loadTeams(w.db, w.state).config, enabled: false });
  const off = await watch(databasePath(w.state), { state: w.state, rounds: 1, open: () => shared as never, holder: "test-watcher" });
  assert.equal(off.stopped, "teams off");
  assert.equal(lockHolder(w.db, WATCHER_LOCK), null, "the lock is released");
});

test("watcher: one whose bundle Herdr no longer runs releases its lock and stops, so the next hook starts the new bundle's; when Herdr cannot say, nothing is assumed", async t => {
  const w = world(t);
  const shared = { db: w.db, close() {} };
  const here = join(import.meta.dirname, "../plugin/agents");
  const mine = await watch(databasePath(w.state), { state: w.state, rounds: 1, open: () => shared as never, holder: "mine", registered: async () => here });
  assert.equal(mine.stopped, "rounds", "the bundle Herdr runs is this one: it stays");
  assert.equal(lockHolder(w.db, WATCHER_LOCK), "mine");
  const replaced = await watch(databasePath(w.state), { state: w.state, rounds: 1, open: () => shared as never, holder: "mine", registered: async () => "/home/x/.config/herdr/plugins/config/dev.herdgate.agents/herdgate-bundled/bundle-new" });
  assert.equal(replaced.stopped, "bundle replaced");
  assert.equal(lockHolder(w.db, WATCHER_LOCK), null, "the lock is free for the new bundle's watcher");
  const silent = await watch(databasePath(w.state), { state: w.state, rounds: 1, open: () => shared as never, holder: "mine", registered: async () => null });
  assert.equal(silent.stopped, "rounds");
});

test("teams off: supervisor is refused like every team command", async t => {
  const w = world(t, { enabled: false });
  const asked = await w.run(w.owner, "supervisor", [], { name: "boss" });
  if (asked.pending) {
    const done = await w.run(w.owner, "approve", [asked.approval]);
    assert.equal(done.ok, false);
    assert.match(done.output, /Teams are off/);
  } else assert.equal(asked.ok, false);
  assert.equal(count(w, "SELECT COUNT(*) AS n FROM team_members"), 0);
});

test("watcher: every round now also collects what nothing else does (old snapshots, retired branches, files of the gone, the worktree cache) — once an hour, not with gc.auto off, and a failing gc ends no round", async t => {
  const w = world(t);
  w.db.prepare("DELETE FROM locks").run();
  const supId = await supervisor(w);
  putMessage(w.db, { msgId: newMessageId(), from: SYSTEM, to: supId, kind: "alert", body: "wake", priority: 1 });
  w.answer(supId, "idle");
  const shared = { db: w.db, close() {} };
  const calls: unknown[][] = [];
  const gc = async (...args: unknown[]) => { calls.push(args); return { items: [{ action: "deleted" }, { action: "keep" }, { action: "deleted" }] }; };
  const base = { state: w.state, open: () => shared as never, sleep: async () => {}, gc: gc as never };
  assert.deepEqual(await watch(databasePath(w.state), { ...base, rounds: 3, holder: "test-watcher" }), { ran: 3, stopped: "rounds" });
  assert.equal(calls.length, 1, "the first round collects, the ones within the hour do not");
  assert.equal(calls[0][1], w.state, "it is told where the state dir is");
  w.db.prepare("DELETE FROM locks").run();
  const { gc: off, ...config } = loadTeams(w.db, w.state).config;
  saveTeams(w.db, w.state, { ...config, gc: { ...off, auto: false } });
  calls.length = 0;
  await watch(databasePath(w.state), { ...base, rounds: 1, holder: "again" });
  assert.equal(calls.length, 0, "gc.auto off: the watcher leaves it all to a hand-run gc");
  w.db.prepare("DELETE FROM locks").run();
  saveTeams(w.db, w.state, { ...config, gc: off });
  const broken = await watch(databasePath(w.state), { ...base, rounds: 1, holder: "third", gc: (async () => { throw new Error("repo moved"); }) as never });
  assert.deepEqual(broken, { ran: 1, stopped: "rounds" }, "a failing gc costs the round nothing else");
  assert.equal(lockHolder(w.db, WATCHER_LOCK), "third");
});
