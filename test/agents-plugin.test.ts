import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import test, { type TestContext } from "node:test";
import { renderStatus } from "../plugin/agents/server/panel.mjs";
import inbox, { type InboxEventHandler } from "../plugin/agents/server/pi-inbox.mjs";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";
import { beforePrompt, outcome, sessionDir } from "../plugin/agents/server/transcript.mjs";

const root = join(import.meta.dirname, "..");
const entry = join(root, "plugin", "agents", "server", "index.mjs");
const testController = join(root, "test", "fixtures", "agents-controller.mjs");
const internalCommands = new Set(["start", "send", "focus", "interrupt", "keys", "close", "restore"]);
const cli = join(root, "bin", "herdgate.mjs");
const skip = process.platform === "win32" && "CLI fixture uses a POSIX executable shim";

interface Rect { x: number; y: number; width: number; height: number }
interface Pane { pane_id: string; terminal_id: string; workspace_id: string; tab_id: string; cwd: string; rect: Rect; focused?: boolean }
interface Agent extends Pane { name: string; agent: string; agent_status: string; interactive_ready?: boolean; state_change_seq: number; completion_seq?: number; agent_session?: { kind: string; value: string; agent: string; source: string } }
interface Snapshot { workspaces: { workspace_id: string; label?: string; worktree?: { checkout_path: string; is_linked_worktree: boolean; repo_key: string } }[]; panes: Pane[]; agents: Agent[]; seq: number; area?: Rect; zoomed?: boolean; zoomedTab?: string; failLaunch?: "idle" | "busy"; holdLaunch?: boolean; failSnapshot?: boolean; failClose?: boolean; failPrompt?: "timeout" | "agent_blocked"; holdPrompt?: boolean }
interface Delivery { phase: string; outcome?: string; waiting?: "parent_session" | "parent_gone"; reply?: string; truncated?: boolean; acceptedAt?: number }
interface AutoRetire { dueAt?: number; waiting?: string; skipped?: string; stopped?: string }
interface Worktree { path: string; branch: string; base: string; commit: string; repoKey: string }
interface Worker { id: string; workflowId: string; name: string; role: string; paneId: string; tabId: string; terminalId: string; status: string; cwd: string; parent: { paneId: string; tabId: string; workspaceId?: string }; spaceId?: string; branch?: string; worktree?: Worktree; cleanup?: string; keep?: boolean; request: { id: string; phase: string; reportPath?: string; interruptRequested?: boolean; retirement?: { phase: string; by?: string; reason?: string; at?: number }; delivery?: Delivery; autoRetire?: AutoRetire } | null }

function activeRequest(worker: Worker) {
  assert.ok(worker.request, `worker ${worker.id} must have a request`);
  return worker.request;
}

function fixture(t: TestContext) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "hg-agents-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const state = join(dir, "state");
  const config = join(dir, "config");
  const server = join(dir, "server.json");
  const log = join(dir, "calls.jsonl");
  const bin = join(dir, "herdr");
  const brief = join(dir, "brief.md");
  const parent = { pane_id: "w1:p1", terminal_id: "term_parent", workspace_id: "w1", tab_id: "w1:t1", cwd: dir,
    rect: { x: 0, y: 0, width: 118, height: 43 } };
  const snapshot: Snapshot = { workspaces: [{ workspace_id: "w1" }, { workspace_id: "w2" }], panes: [parent], agents: [], seq: 1 };
  mkdirSync(state);
  mkdirSync(config);
  writeFileSync(server, JSON.stringify(snapshot));
  writeFileSync(brief, "Xem thiết kế\nDòng hai của brief.\n");
  writeFileSync(bin, `#!/usr/bin/env node
const { appendFileSync, readFileSync, writeFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');
const git = (cwd, ...args) => execFileSync('git', args, {cwd, encoding:'utf8', stdio:['ignore','pipe','pipe']}).trim();
const args = process.argv.slice(2);
const [group, op, target] = args;
const option = key => args[args.indexOf(key) + 1];
const path = process.env.HG_TEST_SNAPSHOT;
appendFileSync(process.env.HG_TEST_CALLS, JSON.stringify(args) + '\\n');
const s = JSON.parse(readFileSync(path,'utf8'));
const save = () => writeFileSync(path, JSON.stringify(s));
const send = result => console.log(JSON.stringify({result}));
const error = code => { console.error(JSON.stringify({error:{code,message:args.join(' ')}})); process.exit(1); };
if (group === 'api' && op === 'snapshot') {
  if (s.failSnapshot) error('server_not_running');
  send({snapshot:s});
} else if (group === 'plugin' && op === 'list') {
  send({plugins:[{plugin_id:'dev.herdgate.agents',enabled:process.env.HG_TEST_DISABLED !== '1',plugin_root:process.env.HG_TEST_PLUGIN_ROOT, actions:[{id:'prepare'},{id:'inbox-scan'}]}]});
} else if (group === 'plugin' && op === 'config-dir') {
  console.log(process.env.HG_TEST_CONFIG);
} else if (group === 'plugin' && op === 'action' && target === 'invoke' && args[3] === 'dev.herdgate.agents.prepare') {
  const { createHash } = require('node:crypto');
  const key = createHash('sha256').update(process.env.HERDR_SOCKET_PATH).digest('hex');
  writeFileSync(join(process.env.HG_TEST_CONFIG, 'session-' + key + '.json'), JSON.stringify({v:1, state:process.env.HG_TEST_STATE}));
  send({log:{log_id:'fixture-prepare'}});
} else if (group === 'plugin' && op === 'action' && target === 'invoke' && args[3] === 'dev.herdgate.agents.inbox-scan') {
  send({log:{log_id:'fixture-inbox-scan'}});
} else if (group === 'plugin' && op === 'pane') {
  send({type:'ok'});
} else if (group === 'tab' && op === 'create') {
  const id = ++s.seq;
  const ws = option('--workspace');
  const tab = { workspace_id:ws, tab_id:ws + ':t' + id, label:option('--label'), focused:false };
  const pane = { pane_id:ws + ':p' + id, terminal_id:'term_' + id, workspace_id:ws, tab_id:tab.tab_id, cwd:option('--cwd'),
    rect:s.area ?? {x:0,y:0,width:118,height:43}, agent_status:'unknown', focused:false };
  s.panes.push(pane); save();
  send({tab,root_pane:pane});
} else if (group === 'pane' && op === 'layout') {
  const parent = s.panes.find(p => p.pane_id === option('--pane'));
  if (!parent) error('pane_not_found');
  send({layout:{workspace_id:parent.workspace_id,tab_id:parent.tab_id,zoomed:(!!s.zoomed && parent.tab_id === 'w1:t1') || s.zoomedTab === parent.tab_id,
    area:s.area ?? {x:0,y:0,width:118,height:43}, focused_pane_id:parent.pane_id,panes:s.panes.filter(p => p.tab_id === parent.tab_id)}});
} else if (group === 'pane' && op === 'process-info') {
  const pane = s.panes.find(p => p.pane_id === option('--pane'));
  if (!pane) error('pane_not_found');
  send({process_info:{pane_id:pane.pane_id,shell_pid:101,foreground_process_group_id:s.failLaunch === 'busy' ? 102 : 101,
    foreground_processes:[{pid:s.failLaunch === 'busy' ? 102 : 101}]}});
} else if (group === 'pane' && op === 'split') {
  const id = ++s.seq;
  const parent = s.panes.find(p => p.pane_id === option('--pane'));
  if (!parent) error('pane_not_found');
  const rect = { ...parent.rect };
  const axis = option('--direction') === 'right' ? 'width' : 'height';
  const coord = axis === 'width' ? 'x' : 'y';
  const first = Math.round(rect[axis] * (args.includes('--ratio') ? Number(option('--ratio')) : 0.5));
  parent.rect[axis] = first; rect[axis] -= first; rect[coord] += first;
  const ws = parent.workspace_id;
  const pane = {pane_id:ws + ':p' + id, terminal_id:'term_' + id, workspace_id:ws, tab_id:parent.tab_id, cwd:option('--cwd'), rect, agent_status:'unknown'};
  s.panes.push(pane); save();
  send({pane});
} else if ((group === 'workspace' && op === 'create') || (group === 'worktree' && ['create','open'].includes(op))) {
  const id = ++s.seq;
  const source = option('--cwd');
  let cwd = source;
  let worktree;
  let provenance;
  if (group === 'worktree') {
    try {
      cwd = op === 'open' ? option('--path') : join(source, 'checkout-' + id);
      if (op === 'create') {
        const branch = option('--branch');
        const local = git(source, 'branch', '--list', branch);
        git(source, 'worktree', 'add', ...(local ? [cwd,branch] : ['-b',branch,cwd,option('--base')]));
      }
      const repo_key = git(cwd, 'rev-parse', '--path-format=absolute', '--git-common-dir');
      const branch = git(cwd, 'symbolic-ref', '--short', 'HEAD');
      provenance = { repo_key, checkout_path:cwd, is_linked_worktree:true };
      worktree = { path:cwd, branch, is_linked_worktree:true };
    } catch { error('worktree_failed'); }
  }
  const existing = worktree && s.workspaces.find(w => w.worktree?.checkout_path === cwd);
  if (existing) {
    const pane = s.panes.find(p => p.workspace_id === existing.workspace_id);
    send({already_open:true, workspace:existing, tab:{workspace_id:pane.workspace_id, tab_id:pane.tab_id}, root_pane:pane, worktree});
  } else {
    const ws = 'w' + (id + 2);
    const workspace = { workspace_id:ws, label:op === 'create' && group === 'workspace' ? option('--label') : worktree.branch, worktree:provenance };
    const tab = { workspace_id:ws, tab_id:ws + ':t1', focused:false };
    const pane = { pane_id:ws + ':p' + id, terminal_id:'term_' + id, workspace_id:ws, tab_id:tab.tab_id, cwd,
      rect:s.area ?? {x:0,y:0,width:118,height:43}, agent_status:'unknown', focused:false };
    s.workspaces.push(workspace);
    s.panes.push(pane); save();
    send({already_open:false, workspace, tab, root_pane:pane, worktree});
  }
} else if (group === 'pane' && op === 'rename') {
  send({type:'ok'});
} else if (group === 'agent' && op === 'start') {
  const pane = s.panes.find(p => p.pane_id === option('--pane'));
  if (!pane) error('pane_not_found');
  if (s.failLaunch) error('timeout');
  const session = args.includes('--session') ? option('--session') : join(option('--session-dir'), 'time_' + option('--session-id') + '.jsonl');
  const agent = {...pane,name:target,agent:'pi',agent_status:'idle',interactive_ready:true,state_change_seq:1,
    agent_session:{source:'herdr:pi',agent:'pi',kind:'path',value:session}};
  s.agents.push(agent); save();
  if (s.holdLaunch) setTimeout(() => send({agent}), 2200);
  else send({agent});
} else if (group === 'agent') {
  const a = s.agents.find(a => a.name === target || a.pane_id === target);
  if (!a) error('agent_not_running');
  if (op === 'prompt') {
    if (s.failPrompt) error(s.failPrompt);
    a.agent_status = 'working'; a.state_change_seq++; delete a.completion_seq;
    save();
    setTimeout(() => send({agent:a}), s.holdPrompt ? 900 : 0);
  } else if (op === 'read') {
    console.log('fixture terminal text');
  } else send({agent:a});
} else if (group === 'pane' && op === 'close') {
  const workspace = s.panes.find(p => p.pane_id === target)?.workspace_id;
  s.panes = s.panes.filter(p => p.pane_id !== target);
  s.agents = s.agents.filter(a => a.pane_id !== target);
  // Like Herdr: a workspace closes with its last tab.
  if (workspace && !s.panes.some(p => p.workspace_id === workspace)) s.workspaces = s.workspaces.filter(w => w.workspace_id !== workspace);
  save();
  if (s.failClose) error('pane_close_transport_failed');
  send({type:'ok'});
} else error('fixture_unexpected_command');
`, { mode: 0o700 });
  const env = {
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_"))),
    GIT_CONFIG_GLOBAL: join(dir, "git-config"), GIT_CONFIG_NOSYSTEM: "1",
    HERDR_ENV: "1", HERDR_PLUGIN_ID: "dev.herdgate.agents", HERDR_BIN_PATH: bin,
    HERDR_SOCKET_PATH: join(dir, "herdr.sock"), HERDR_PANE_ID: parent.pane_id, HERDR_WORKSPACE_ID: "w1", HERDR_TAB_ID: "w1:t1",
    HERDR_PLUGIN_CONTEXT_JSON: undefined, HERDR_PLUGIN_CONFIG_DIR: config, HERDR_PLUGIN_STATE_DIR: state,
    PI_SESSION_FILE: undefined, PI_SESSION_ID: undefined, PI_CODING_AGENT: undefined, HERDGATE_AGENTS_INBOX: undefined,
    HG_TEST_SNAPSHOT: server, HG_TEST_CALLS: log, HG_TEST_CONFIG: config, HG_TEST_STATE: state,
    HG_TEST_PLUGIN_ROOT: join(root, "plugin", "agents"),
  };
  const calls = () => existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").map(line => JSON.parse(line) as string[]) : [];
  const argv = (args: string[], extra: NodeJS.ProcessEnv = {}, file = internalCommands.has(args[0] ?? "") ? testController : entry) =>
    ({ cwd: dir, env: { ...env, ...extra } }) as const;
  const invoke = (args: string[], extra: NodeJS.ProcessEnv = {}, file?: string) => {
    const r = spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", file ?? (internalCommands.has(args[0] ?? "") ? testController : entry), ...args], { ...argv(args, extra), encoding: "utf8", timeout: 12_000 });
    assert.ifError(r.error);
    return r;
  };
  // Runs a hook concurrently with the test, the way Herdr starts it on a background thread.
  const launch = (args: string[], extra: NodeJS.ProcessEnv = {}) =>
    spawn(process.execPath, ["--disable-warning=ExperimentalWarning", entry, ...args], { ...argv(args, extra), stdio: "ignore" });
  function json(args: string[], extra?: NodeJS.ProcessEnv, file?: string) {
    const r = invoke(args, extra, file);
    assert.equal(r.status, 0, r.stderr || r.stdout);
    return JSON.parse(r.stdout);
  }
  const update = (change: (state: Snapshot) => void) => {
    const s = JSON.parse(readFileSync(server, "utf8")) as Snapshot;
    change(s);
    writeFileSync(server, JSON.stringify(s));
  };
  const start = (mode: string, ...args: string[]) => json(["start", mode, "--brief-file", brief, ...args]).workers as Worker[];
  const status = (id?: string) => (json(["status", ...(id ? [id] : [])]).workers as Worker[]);
  const snapshotNow = () => JSON.parse(readFileSync(server, "utf8")) as Snapshot;
  const git = (...args: string[]) => {
    const r = spawnSync("git", ["-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid", ...args],
      { cwd: dir, env, encoding: "utf8", timeout: 4_000 });
    assert.ifError(r.error);
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  const repo = () => {
    git("init", "-q", "--initial-branch=main", "--template=");
    writeFileSync(join(dir, "README.md"), "tracked");
    git("add", "README.md");
    git("commit", "-qm", "base");
    return git("rev-parse", "HEAD");
  };
  return { dir, state, env, config, brief, calls, invoke, launch, json, update, start, status, snapshotNow, git, repo };
}

// The saved Pi conversation Herdr was told to start for this worker.
function sessionFile(f: ReturnType<typeof fixture>, w: Worker) {
  const launch = f.calls().find(c => c[1] === "start" && c.includes(w.id))!;
  return join(launch[launch.indexOf("--session-dir") + 1], `fixture_${w.id}.jsonl`);
}

const jsonl = (rows: object[]) => rows.map(row => JSON.stringify(row)).join("\n") + "\n";
const promptRow = (id: string, prompt: string) => ({ type: "message", id: `u-${id}`, parentId: null, message: { role: "user", content: prompt } });
const replyRow = (id: string, text: string) => ({ type: "message", id: `a-${id}`, parentId: `u-${id}`, message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text }] } });

// Open the same per-socket registry the hooks and the Pi inbox use.
function registry(f: ReturnType<typeof fixture>, t: TestContext) {
  const key = createHash("sha256").update(f.env.HERDR_SOCKET_PATH!).digest("hex");
  const store = new Store(databasePath(join(f.state, "sessions", key)));
  t.after(() => store.close());
  return store;
}

test("advisor starts one Pi beside the initiating pane and sees its native working state without a receipt", { skip }, t => {
  const f = fixture(t);
  const workers = f.start("advisor");
  assert.equal(workers.length, 1);
  const [worker] = workers;
  assert.equal(worker.role, "advisor");
  assert.ok(f.calls().some(args => args.slice(0, 6).join(" ") === "pane split --pane w1:p1 --direction right"));
  assert.equal(worker.status, "working");
  assert.equal(activeRequest(worker).phase, "working");
  assert.notEqual(worker.id, activeRequest(worker).id);
  const launch = f.calls().find(args => args[0] === "agent" && args[1] === "start");
  assert.ok(launch?.includes("read,grep,find,ls"));
  const prompts = f.calls().filter(args => args[0] === "agent" && args[1] === "prompt");
  assert.equal(prompts.length, 1);
  assert.equal(prompts[0][2], worker.name);
  assert.match(prompts[0].at(-1)!, /Xem thiết kế\nDòng hai của brief\./);
  assert.doesNotMatch(prompts[0].at(-1)!, /herdr-request|herdgate-arm|SUMMARY/);
  assert.ok(!f.calls().some(args => args[0] === "pane" && args[1] === "run"));
});

test("a new Committee divides the existing worker region without cutting the caller again", { skip }, t => {
  const f = fixture(t);
  const [first] = f.start("advisor");
  const before = f.snapshotNow().panes[0].rect;
  const group = f.start("committee");
  const after = f.snapshotNow();
  assert.deepEqual(after.panes[0].rect, before);
  assert.equal(group.length, 2);
  assert.ok(after.panes.every(pane => pane.rect.width >= 40 && pane.rect.height >= 10));
  const splits = f.calls().filter(args => args[0] === "pane" && args[1] === "split");
  assert.equal(splits[1][3], first.paneId, "subdivide the owned region");
  assert.equal(splits[2][3], group.find(worker => worker.role === "rca")?.paneId, "keep Committee members together");
  f.start("handoff");
  const full = f.snapshotNow().panes;
  assert.deepEqual(full[0].rect, before);
  const [overflow] = f.start("advisor");
  assert.notEqual(overflow.tabId, "w1:t1");
  assert.deepEqual(f.snapshotNow().panes.filter(p => p.tab_id === "w1:t1"), full, "a full worker region must not fall back to the caller");
});

test("a cramped or zoomed tab rejects the whole workflow without a split or a worker record", { skip }, t => {
  const f = fixture(t);
  const args = ["start", "committee", "--brief-file", f.brief];
  f.update(s => { s.panes[0].rect = s.area = { x: 0, y: 0, width: 66, height: 19 }; });
  assert.match(f.invoke(args).stderr, /No room for 2 subagent pane/);
  f.update(s => { s.panes[0].rect.width = 200; s.zoomed = true; });
  assert.match(f.invoke(args).stderr, /Unzoom the calling Herdr tab/);
  assert.equal(f.snapshotNow().zoomed, true);
  assert.deepEqual(f.status(), []);
  assert.ok(!f.calls().some(c => ["create", "split", "start", "prompt", "zoom", "close"].includes(c[1])));
});

test("a crowded caller uses one native overflow tab for a whole Committee, then reuses it without touching unrelated tabs", { skip }, t => {
  const f = fixture(t);
  f.update(s => {
    s.panes[0].rect.width = 30;
    // This unrelated tab has ample room but is not owned by the plugin.
    s.panes.push({ ...s.panes[0], pane_id: "w1:pZ", terminal_id: "user_shell", tab_id: "w1:tZ", rect: { x: 0, y: 0, width: 118, height: 43 } });
  });
  const untouched = f.snapshotNow().panes;
  const ordinary = { HERDR_PLUGIN_ID: undefined, HERDR_PLUGIN_CONFIG_DIR: undefined, HERDR_PLUGIN_STATE_DIR: undefined };
  const start = (mode: string) => f.json(["agents", "start", mode, "--brief-file", f.brief], ordinary, cli).workers as Worker[];
  const [rca, critic] = start("committee");
  assert.notEqual(rca.tabId, "w1:t1");
  assert.notEqual(rca.tabId, "w1:tZ");
  assert.equal(critic.tabId, rca.tabId);
  assert.deepEqual([rca.parent, critic.parent].map(p => [p.paneId, p.tabId]), [["w1:p1", "w1:t1"], ["w1:p1", "w1:t1"]]);
  assert.equal(f.snapshotNow().panes.filter(p => p.tab_id === rca.tabId).length, 2, "use the new tab's root, not an extra shell");
  const [third] = start("advisor");
  assert.equal(third.tabId, rca.tabId, "a later CLI process reuses the tracked overflow tab");
  assert.deepEqual(f.snapshotNow().panes.filter(p => untouched.some(base => base.pane_id === p.pane_id)), untouched);
  const creates = f.calls().filter(c => c[0] === "tab" && c[1] === "create");
  assert.equal(creates.length, 1);
  assert.ok(creates[0].includes("--workspace") && creates[0].includes("w1") && creates[0].includes("--no-focus"));
});

test("overflow protects the caller after a resize makes all its existing worker panes too small", { skip }, t => {
  const f = fixture(t);
  const [worker] = f.start("advisor");
  f.update(s => {
    s.area = { x: 0, y: 0, width: 98, height: 43 };
    s.panes[0].rect.width = 59;
    const old = s.panes.find(p => p.pane_id === worker.paneId)!;
    Object.assign(old.rect, { x: 59, width: 39 });
  });
  const origin = f.snapshotNow().panes;
  const [next] = f.start("advisor");
  assert.notEqual(next.tabId, worker.tabId);
  assert.deepEqual(f.snapshotNow().panes.filter(p => p.tab_id === worker.tabId), origin);
});

test("an exited worker with a retained terminal reserves its region without another parent split", { skip }, t => {
  const f = fixture(t);
  const [first] = f.start("advisor");
  f.update(s => { s.agents = []; }); // Pi exited, but its terminal is still open as a shell.
  const origin = f.snapshotNow().panes;
  const [second] = f.start("advisor");
  assert.notEqual(second.tabId, first.tabId);
  assert.deepEqual(f.snapshotNow().panes.filter(p => p.tab_id === first.tabId), origin);
});

test("overflow skips zoomed or mixed-use tabs instead of taking them over", { skip }, t => {
  const f = fixture(t);
  f.update(s => { s.panes[0].rect.width = 30; });
  const [first] = f.start("advisor");
  f.update(s => { s.zoomedTab = first.tabId; });
  const [second] = f.start("advisor");
  assert.notEqual(second.tabId, first.tabId);
  f.update(s => {
    const pane = s.panes.find(p => p.pane_id === second.paneId)!;
    s.panes.push({ ...pane, pane_id: "w1:pY", terminal_id: "unmanaged_in_overflow" });
  });
  const untouched = f.snapshotNow().panes;
  const [third] = f.start("advisor");
  assert.ok(![first.tabId, second.tabId].includes(third.tabId));
  assert.equal(f.snapshotNow().zoomedTab, first.tabId);
  assert.deepEqual(f.snapshotNow().panes.filter(p => p.tab_id !== third.tabId), untouched);
});

test("a failed overflow launch closes only its verified idle root and does not try another tab", { skip }, t => {
  const f = fixture(t);
  f.update(s => { s.panes[0].rect.width = 30; s.failLaunch = "idle"; });
  const baseline = f.snapshotNow().panes;
  const result = f.invoke(["start", "committee", "--brief-file", f.brief]);
  assert.equal(result.status, 1);
  const data = JSON.parse(result.stdout);
  assert.equal(data.ok, false);
  assert.equal(data.workers[0].cleanup, "closed_empty_pane");
  assert.deepEqual(f.snapshotNow().panes, baseline);
  const calls = f.calls();
  assert.equal(calls.filter(c => c[0] === "tab" && c[1] === "create").length, 1);
  assert.deepEqual(calls.filter(c => c[0] === "pane" && c[1] === "close"), [["pane", "close", data.workers[0].paneId]]);
  assert.ok(!calls.some(c => c[1] === "split" || c[1] === "prompt"));
});

test("a failed agent startup cleans up its own idle shell, but leaves any busy terminal alone", { skip }, t => {
  const args = (brief: string) => ["start", "advisor", "--brief-file", brief];
  for (const failLaunch of ["idle", "busy"] as const) {
    const f = fixture(t);
    f.update(s => { s.failLaunch = failLaunch; });
    const result = f.invoke(args(f.brief));
    assert.equal(result.status, 1);
    const { workers: [worker] } = JSON.parse(result.stdout);
    assert.equal(worker.status, "launch_failed");
    assert.equal(worker.error, "timeout");
    assert.equal(worker.errorStage, "agent_start");
    const closed = f.calls().filter(c => c[0] === "pane" && c[1] === "close");
    if (failLaunch === "idle") {
      assert.deepEqual(closed, [["pane", "close", worker.paneId]]);
      assert.deepEqual(f.snapshotNow().panes.map(p => p.pane_id), ["w1:p1"]);
      assert.equal(worker.cleanup, "closed_empty_pane");
    } else {
      assert.deepEqual(closed, []);
      assert.ok(f.snapshotNow().panes.some(p => p.pane_id === worker.paneId));
      assert.equal(worker.cleanup, "pane_retained");
    }
    assert.ok(!f.calls().some(c => c[1] === "prompt"));
  }
});

test("two controllers cannot reserve the same Herdr tab layout at once", { skip, timeout: 12_000 }, async t => {
  const f = fixture(t);
  f.update(s => { s.holdLaunch = true; });
  const first = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", testController, "start", "advisor", "--brief-file", f.brief],
    { cwd: f.dir, env: f.env, stdio: "ignore" });
  const exited = once(first, "exit");
  t.after(() => { if (first.exitCode === null && first.signalCode === null) first.kill(); });
  const launched = () => f.calls().some(c => c[0] === "agent" && c[1] === "start");
  const deadline = performance.now() + 4500;
  while (!launched() && performance.now() < deadline) await delay(20);
  assert.ok(launched());
  const second = f.invoke(["start", "advisor", "--brief-file", f.brief]);
  assert.equal(second.status, 1);
  assert.match(second.stderr, /already being placed in this Herdr tab/);
  assert.deepEqual(await exited, [0, null]);
  assert.equal(f.calls().filter(c => c[0] === "pane" && c[1] === "split").length, 1);
});

test("closed dashboard: a Herdr event reconciles and persists status; stale event text is not authoritative", { skip }, t => {
  const f = fixture(t);
  const [worker] = f.start("advisor");
  const before = f.calls().length;
  const emit = (pane: string) => f.invoke(["event"], {
    HERDR_PLUGIN_EVENT: "pane.agent_status_changed",
    HERDR_PLUGIN_EVENT_JSON: JSON.stringify({ event: "pane.agent_status_changed", data: { pane_id: pane, agent_status: "working" } }),
  });
  assert.equal(emit("w1:p1").status, 0);
  assert.equal(f.calls().length, before, "foreign pane events do not query or control Herdr");
  f.update(s => Object.assign(s.agents[0], { agent_status: "blocked", state_change_seq: 3 }));
  assert.equal(emit(worker.paneId).status, 0);
  assert.equal(activeRequest(f.status(worker.id)[0]).phase, "blocked");
  f.update(s => Object.assign(s.agents[0], { agent_status: "done", state_change_seq: 4, completion_seq: 4 }));
  assert.equal(emit(worker.paneId).status, 0);
  f.update(s => { s.failSnapshot = true; });
  const offline = f.json(["status", worker.id]);
  assert.equal(offline.online, false);
  assert.equal(offline.workers[0].stale, true);
  assert.equal(offline.workers[0].status, "done");
  assert.equal(offline.workers[0].request.phase, "settled");
  assert.equal(f.calls().filter(args => args[1] === "prompt").length, 1, "events do not inject a prompt into any pane");
});

test("startup reconciles previously managed workers without launching or replaying them", { skip }, t => {
  const f = fixture(t);
  const [worker] = f.start("advisor");
  f.update(s => { s.panes = s.panes.filter(p => p.pane_id !== worker.paneId); s.agents = []; });
  assert.equal(f.invoke(["startup"], { HERDR_PLUGIN_EVENT: "startup" }).status, 0);
  f.update(s => { s.failSnapshot = true; });
  const [cached] = f.json(["status"]).workers;
  assert.equal(cached.status, "gone");
  assert.equal(cached.request.phase, "unverified");
  assert.equal(f.calls().filter(args => args[1] === "start" || args[1] === "prompt").length, 2);
});

test("committee keeps two independent workers and gives an observed follow-up its own request ID", { skip }, t => {
  const f = fixture(t);
  const [a, b] = f.start("committee");
  assert.equal(a.workflowId, b.workflowId);
  assert.deepEqual([a.role, b.role], ["rca", "critic"]);
  assert.notEqual(a.terminalId, b.terminalId);
  const prompts = () => f.calls().filter(args => args[1] === "prompt");
  assert.match(prompts()[0].at(-1)!, /root cause/);
  assert.match(prompts()[1].at(-1)!, /challenge the assumptions/);
  f.update(s => Object.assign(s.agents.find(x => x.name === a.name)!, { agent_status: "idle", state_change_seq: 3, completion_seq: 3 }));
  assert.equal(activeRequest(f.status(a.id)[0]).phase, "settled");
  assert.equal(activeRequest(f.status(b.id)[0]).phase, "working");
  const { worker } = f.json(["send", a.id, "--brief-file", f.brief]);
  assert.notEqual(worker.request.id, activeRequest(a).id);
  assert.equal(worker.request.phase, "working");
  assert.equal(prompts().length, 3);
  assert.equal(prompts()[2][2], a.name);
  assert.equal(activeRequest(f.status(b.id)[0]).id, activeRequest(b).id);
});

test("a fast reply missed by Herdr's detector is identified from the owned Pi session, not stale output", { skip }, t => {
  const f = fixture(t);
  const [worker] = f.start("advisor");
  const launch = f.calls().find(args => args[1] === "start")!;
  const prompt = f.calls().find(args => args[1] === "prompt")!.at(-1)!;
  const file = join(launch[launch.indexOf("--session-dir") + 1], `fixture_${worker.id}.jsonl`);
  f.update(s => Object.assign(s.agents[0], { agent_status: "idle", state_change_seq: 1 }));
  const write = (id: string, text: string) => writeFileSync(file, [
    { type: "session", version: 3, id },
    { type: "message", id: "system", parentId: null, message: { role: "system", content: "fixture system prompt" } },
    { type: "message", id: "u", parentId: "system", message: { role: "user", content: [{ type: "text", text }] } },
    { type: "message", id: "a", parentId: "u", message: { role: "assistant", stopReason: "stop", content: [
      { type: "thinking", thinking: "a".repeat(10_000) }, { type: "text", text: "observed reply" },
    ] } },
  ].map(row => JSON.stringify(row)).join("\n") + "\n");
  write("other-session", prompt);
  assert.notEqual(activeRequest(f.status(worker.id)[0]).phase, "response_observed");
  write(worker.id, "Another user's input");
  assert.notEqual(activeRequest(f.status(worker.id)[0]).phase, "response_observed");
  write(worker.id, prompt);
  assert.equal(activeRequest(f.status(worker.id)[0]).phase, "response_observed");
  assert.equal(f.calls().filter(args => args[1] === "prompt").length, 1);
  const next = f.json(["send", worker.id, "--brief-file", f.brief]).worker as Worker;
  assert.notEqual(activeRequest(next).id, activeRequest(worker).id);
  f.update(s => Object.assign(s.agents[0], { agent_status: "idle", state_change_seq: 1 }));
  assert.notEqual(activeRequest(f.status(worker.id)[0]).phase, "response_observed", "same text cannot match the previous reply");
  const rows = [
    { type: "message", id: "u2", parentId: "a", message: { role: "user", content: [{ type: "text", text: prompt }] } },
    { type: "message", id: "a2", parentId: "u2", message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text: "new reply" }] } },
    { type: "compaction", id: "c", parentId: "a2", firstKeptEntryId: "u2", summary: "Not the reply" },
  ];
  writeFileSync(file, readFileSync(file, "utf8") + rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  assert.equal(activeRequest(f.status(worker.id)[0]).phase, "response_observed");
});

test("handoff can launch in a new Git worktree rather than the caller's checkout", { skip }, t => {
  const f = fixture(t);
  const commit = f.repo();
  const [worker] = f.start("handoff", "--worktree", "handoff/topic", "--base", "main");
  const create = f.calls().find(args => args[0] === "worktree");
  assert.ok(create?.includes("handoff/topic"));
  assert.ok(create?.includes(commit), "the moving base ref was pinned before asking Herdr to create");
  assert.ok(!create?.includes("--trust-repository"));
  assert.notEqual(worker.cwd, f.dir);
  const launch = f.calls().find(args => args[0] === "agent" && args[1] === "start");
  assert.ok(launch?.includes(worker.paneId));
  assert.ok(!launch?.includes("--tools"));
  assert.equal(f.invoke(["start", "advisor", "--brief-file", f.brief, "--worktree", ".."]).status, 1);
  assert.equal(f.calls().filter(args => args[0] === "worktree").length, 1);
  assert.equal(worker.spaceId, worker.paneId.split(":")[0], "a worktree is its own Herdr Space");
  assert.deepEqual(worker.worktree, { path: worker.cwd, branch: "handoff/topic", base: "main", commit, repoKey: join(f.dir, ".git") });
});

test("--space runs the workflow in a dedicated Herdr Space while the caller's tab keeps its layout", { skip }, t => {
  const f = fixture(t);
  const before = f.snapshotNow().panes;
  const [worker] = f.start("advisor", "--space");
  const create = f.calls().find(args => args[0] === "workspace" && args[1] === "create");
  assert.ok(create?.includes(f.dir) && create?.includes("Agents w1:p1") && create?.includes("--no-focus") && !create.includes("--focus"), create?.join(" "));
  assert.match(worker.spaceId ?? "", /^w\d+$/);
  assert.notEqual(worker.spaceId, "w1");
  assert.equal(worker.tabId, `${worker.spaceId}:t1`, "the Space's own root pane is used, not an extra shell");
  assert.equal(worker.cwd, f.dir);
  assert.equal(worker.status, "working");
  assert.ok(!f.calls().some(args => args[1] === "split"), "one worker needs no split in a full-size Space");
  assert.deepEqual(f.snapshotNow().panes.filter(p => p.workspace_id === "w1"), before);
  assert.equal(f.status(worker.id)[0].spaceId, worker.spaceId);
  assert.equal(f.json(["focus", worker.id]).ok, true);
  assert.ok(f.calls().some(args => args.slice(0, 3).join(" ") === `agent focus ${worker.name}`));
  const panel = renderStatus({ online: true, workers: f.status() });
  assert.match(panel, new RegExp(`${worker.paneId} @ ${worker.tabId} in Space ${worker.spaceId} ← w1:p1`));
});

test("--space reuses the tracked Space with a fresh tab per workflow and never subdivides other panes there", { skip }, t => {
  const f = fixture(t);
  f.update(s => { s.panes[0].rect.width = 30; });
  const [first] = f.start("advisor", "--space");
  const space = first.spaceId!;
  f.update(s => {
    // The user opens a tab of their own in the Agents Space.
    s.panes.push({ ...s.panes.find(p => p.pane_id === first.paneId)!, pane_id: `${space}:pU`, terminal_id: "user_in_space", tab_id: `${space}:tU`,
      rect: { x: 0, y: 0, width: 118, height: 43 } });
  });
  const group = f.start("committee", "--space");
  assert.ok(group.every(w => w.spaceId === space));
  assert.ok(group.every(w => w.tabId !== first.tabId && w.tabId !== `${space}:tU`));
  assert.equal(group[0].tabId, group[1].tabId);
  assert.equal(f.calls().filter(c => c[0] === "workspace" && c[1] === "create").length, 1, "the tracked Space is reused");
  const tabs = f.calls().filter(c => c[0] === "tab" && c[1] === "create");
  assert.equal(tabs.length, 1);
  assert.ok(tabs[0].includes(space) && tabs[0].includes(f.dir) && tabs[0].includes("--no-focus"), tabs[0].join(" "));
  assert.ok(f.snapshotNow().panes.filter(p => p.tab_id === group[0].tabId).every(p => p.rect.width >= 40 && p.rect.height >= 10));
  assert.equal(f.snapshotNow().panes.find(p => p.pane_id === `${space}:pU`)?.rect.width, 118, "the user's own tab in the Space is untouched");
  assert.equal(f.snapshotNow().panes.find(p => p.pane_id === first.paneId)?.rect.width, 118);
  f.update(s => {
    // The user closes the whole Space in Herdr.
    s.panes = s.panes.filter(p => p.workspace_id !== space);
    s.agents = s.agents.filter(a => a.workspace_id !== space);
    s.workspaces = s.workspaces.filter(w => w.workspace_id !== space);
  });
  const [next] = f.start("advisor", "--space");
  assert.notEqual(next.spaceId, space);
  assert.equal(f.calls().filter(c => c[0] === "workspace" && c[1] === "create").length, 2);
});

test("per-parent capacity rejects a whole workflow or restore before creating panes, including retained shells", { skip, timeout: 25_000 }, t => {
  const f = fixture(t);
  const [old] = f.start("advisor", "--space");
  writeFileSync(sessionFile(f, old), jsonl([{ type: "session", version: 3, id: old.id }]));
  f.json(["close", old.id, "--yes"]);
  const live = [...f.start("committee", "--space"), ...f.start("committee", "--space"), ...f.start("advisor", "--space")];
  const shell = live[0];
  f.update(s => { s.agents = s.agents.filter(agent => agent.name !== shell.name); });
  const before = f.snapshotNow().panes;
  const mutations = () => f.calls().filter(c => ["create", "split", "open", "close", "prompt"].includes(c[1]));
  const history = mutations();
  const refused = f.invoke(["start", "committee", "--space", "--brief-file", f.brief]);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /worker pane limit.*5.*6.*need 2/i);
  assert.deepEqual(f.snapshotNow().panes, before);
  assert.deepEqual(mutations(), history);
  assert.equal(f.status().length, 6, "the refused workflow made no worker records");
  const [sixth] = f.start("advisor", "--space");
  assert.match(f.invoke(["restore", old.id]).stderr, /worker pane limit/i);
  f.json(["close", sixth.id, "--yes"]);
  const { worker } = f.json(["restore", old.id]);
  assert.equal(worker.id, old.id);
  assert.notEqual(worker.terminalId, old.terminalId);
});

test("--space does not reuse the caller's worktree Space", { skip }, t => {
  const f = fixture(t);
  f.repo();
  const [first] = f.start("handoff", "--worktree", "task/fix");
  const [second] = f.start("advisor", "--space");
  assert.notEqual(second.spaceId, first.spaceId);
  assert.equal(second.cwd, f.dir);
  assert.ok(!f.calls().some(c => c[0] === "tab" && c.includes(first.spaceId!)));
});

test("--space refuses a viewport that cannot fit the workflow before creating anything", { skip }, t => {
  const f = fixture(t);
  f.update(s => { s.panes[0].rect = s.area = { x: 0, y: 0, width: 66, height: 19 }; });
  assert.match(f.invoke(["start", "committee", "--brief-file", f.brief, "--space"]).stderr, /No room for 2 subagent pane/);
  assert.deepEqual(f.status(), []);
  assert.ok(!f.calls().some(c => ["create", "split", "start", "prompt"].includes(c[1])));
  assert.equal(f.snapshotNow().workspaces.length, 2);
});

test("a failed launch closes only the fresh Space it created; a possibly busy pane is retained", { skip }, t => {
  const f = fixture(t);
  const baseline = f.snapshotNow().panes;
  f.update(s => { s.failLaunch = "idle"; });
  const result = f.invoke(["start", "advisor", "--brief-file", f.brief, "--space"]);
  assert.equal(result.status, 1);
  const data = JSON.parse(result.stdout);
  assert.equal(data.ok, false);
  assert.equal(data.workers[0].cleanup, "closed_empty_pane");
  assert.deepEqual(f.snapshotNow().panes, baseline);
  assert.equal(f.snapshotNow().workspaces.length, 2, "closing the root also closed the empty Space");
  f.update(s => { s.failLaunch = "busy"; });
  const retained = JSON.parse(f.invoke(["start", "advisor", "--brief-file", f.brief, "--space"]).stdout);
  assert.equal(retained.workers[0].cleanup, "pane_retained");
  assert.equal(f.snapshotNow().workspaces.length, 3, "an occupied pane keeps its Space");
});

test("a worktree Committee reviews one pinned checkout, without sharing the caller's dependencies or edits", { skip }, t => {
  const f = fixture(t);
  const commit = f.repo();
  mkdirSync(join(f.dir, "node_modules"));
  writeFileSync(join(f.dir, ".env.local"), "fixture-only=1\n");
  writeFileSync(join(f.dir, "README.md"), "caller's uncommitted edit\n");
  writeFileSync(join(f.config, "agents.json"), JSON.stringify({ v: 1, profiles: { critic: { model: "x/y" } } }));
  const group = f.start("committee", "--worktree", "review/main", "--base", "main");
  const create = f.calls().find(args => args[0] === "worktree")!;
  assert.ok(create.includes("review/main") && create.includes(commit) && create.includes("--no-focus") && !create.includes("--trust-repository"), create.join(" "));
  assert.ok(!f.calls().some(args => args[0] === "workspace" && args[1] === "create"), "a worktree already is a Space");
  assert.equal(group.length, 2);
  const [rca, critic] = group;
  assert.ok([rca, critic].every(w => w.cwd !== f.dir && w.spaceId === rca.spaceId && w.tabId === rca.tabId && w.spaceId === w.paneId.split(":")[0]));
  assert.notEqual(rca.paneId, critic.paneId);
  assert.ok(f.calls().filter(args => args[1] === "start").every(args => args.includes("read,grep,find,ls")), "analysts stay read-only in a worktree");
  assert.ok(f.calls().some(args => args[1] === "start" && args.includes(critic.name) && args.includes("x/y")), "the critic keeps its profile model");
  const checkout = rca.cwd;
  for (const worker of group) {
    const agent = f.snapshotNow().agents.find(a => a.pane_id === worker.paneId);
    assert.equal(agent?.cwd, checkout, `${worker.role} really starts in the worktree, not merely in its Space`);
  }
  assert.equal(readFileSync(join(checkout, "README.md"), "utf8"), "tracked", "the checkout shows the committed state, not the caller's edits");
  assert.ok(!existsSync(join(checkout, "node_modules")));
  assert.ok(!existsSync(join(checkout, ".env.local")));
  const worktree = { path: checkout, branch: "review/main", base: "main", commit, repoKey: join(f.dir, ".git") };
  assert.deepEqual(rca.worktree, worktree);
  assert.deepEqual(critic.worktree, worktree);
  const prompt = f.calls().find(args => args[1] === "prompt")!.at(-1)!;
  assert.ok(prompt.includes(`Checkout: Git worktree ${JSON.stringify(checkout)} on branch review/main`));
  assert.ok(prompt.includes(commit));
  assert.match(prompt, /Xem thiết kế\nDòng hai của brief\.$/);
  const panel = renderStatus({ online: true, workers: f.status() });
  assert.match(panel, new RegExp(`${rca.paneId} @ ${rca.tabId} in Space ${rca.spaceId} ⎇ review/main`));
});

test("restore brings a Space worker back into a Space: a fresh tab there, or a new Space after the user closed it", { skip }, t => {
  const f = fixture(t);
  const [rca, critic] = f.start("committee", "--space");
  f.json(["close", rca.id, "--yes"]);
  mkdirSync(join(sessionFile(f, rca), ".."), { recursive: true });
  writeFileSync(sessionFile(f, rca), JSON.stringify({ type: "session", version: 3, id: rca.id }) + "\n");
  const restored = f.json(["restore", rca.id]).worker as Worker;
  assert.equal(restored.id, rca.id);
  assert.equal(restored.spaceId, rca.spaceId, "the tracked Space is reused while it exists");
  assert.notEqual(restored.tabId, rca.tabId, "in a fresh tab");
  assert.notEqual(restored.terminalId, rca.terminalId);
  assert.equal(f.snapshotNow().panes.filter(p => p.tab_id === "w1:t1").length, 1, "never in the caller's tab");
  assert.equal(f.snapshotNow().panes.find(p => p.pane_id === critic.paneId)?.tab_id, rca.tabId, "the peer keeps its pane");
  // Closing the last pane closes the Space in Herdr; the user may also close it explicitly.
  f.update(s => {
    s.panes = s.panes.filter(p => p.workspace_id !== rca.spaceId);
    s.agents = s.agents.filter(a => a.workspace_id !== rca.spaceId);
    s.workspaces = s.workspaces.filter(w => w.workspace_id !== rca.spaceId);
  });
  const again = f.json(["restore", rca.id]).worker as Worker;
  assert.equal(again.id, rca.id);
  assert.notEqual(again.spaceId, rca.spaceId, "a closed Space is replaced");
  assert.equal(f.calls().filter(c => c[0] === "workspace" && c[1] === "create").length, 2);
  assert.ok(!f.calls().some(c => c[0] === "worktree"), "a restore never recreates a checkout");
});

test("a failed worktree launch preserves the worktree and its pane for inspection", { skip }, t => {
  const f = fixture(t);
  f.repo();
  f.update(s => { s.failLaunch = "idle"; });
  const failed = JSON.parse(f.invoke(["start", "advisor", "--brief-file", f.brief, "--worktree", "scratch/topic"]).stdout);
  assert.equal(failed.ok, false);
  const [worker] = failed.workers as Worker[];
  assert.equal(worker.cleanup, "pane_retained");
  assert.equal(f.snapshotNow().workspaces.length, 3);
  assert.ok(existsSync(worker.cwd));
  assert.ok(!f.calls().some(c => ["remove", "close", "prompt"].includes(c[1])));
});

test("an existing branch on a different commit never gets the worktree brief for the requested base", { skip }, t => {
  const f = fixture(t);
  const older = f.repo();
  f.git("commit", "--allow-empty", "-qm", "later");
  f.git("branch", "review/other"); // Herdr allows existing local branches, which ignore --base.
  const result = f.invoke(["start", "committee", "--worktree", "review/other", "--base", older, "--brief-file", f.brief]);
  assert.equal(result.status, 1);
  const [worker] = JSON.parse(result.stdout).workers;
  assert.equal(worker.error, "worktree_base_mismatch");
  assert.equal(worker.cleanup, "pane_retained");
  assert.ok(!f.calls().some(c => c[0] === "agent" && ["start", "prompt"].includes(c[1])));
  assert.ok(!f.calls().some(c => ["remove", "close"].includes(c[1])));
});

test("restore reopens the exact worktree Space without replay and refuses a changed branch", { skip }, t => {
  const f = fixture(t);
  f.repo();
  const [worker] = f.start("handoff", "--worktree", "task/restore");
  const file = sessionFile(f, worker);
  writeFileSync(file, JSON.stringify({ type: "session", version: 3, id: worker.id }) + "\n");
  f.json(["close", worker.id, "--yes"]);
  const restored = f.json(["restore", worker.id]).worker as Worker;
  assert.equal(restored.cwd, worker.cwd);
  assert.ok(restored.spaceId && restored.spaceId !== worker.spaceId, "the closed worktree's Space was reopened");
  assert.deepEqual(restored.worktree, worker.worktree);
  assert.equal(f.calls().filter(c => c[0] === "worktree" && c[1] === "create").length, 1);
  assert.ok(f.calls().some(c => c[0] === "worktree" && c[1] === "open" && c.includes(worker.cwd)));
  assert.equal(f.calls().filter(c => c[1] === "prompt").length, 1);
  f.json(["close", worker.id, "--yes"]);
  f.git("-C", worker.cwd, "switch", "-qc", "task/other");
  const refused = f.invoke(["restore", worker.id]);
  assert.equal(refused.status, 1);
  assert.equal(JSON.parse(refused.stdout).worker.error, "worktree_identity_changed");
  assert.equal(f.calls().filter(c => c[0] === "agent" && c[1] === "start").length, 2);
});

test("control follows a moved terminal; it never closes another occupant or addresses the focused pane", { skip }, t => {
  const f = fixture(t);
  const [worker] = f.start("handoff");
  const moved = "w2:p3";
  f.update(s => {
    const pane = s.panes.find(x => x.pane_id === worker.paneId)!;
    Object.assign(pane, { workspace_id: "w2", pane_id: moved });
    Object.assign(s.agents[0], pane);
  });
  assert.equal(f.status(worker.id)[0].paneId, moved);
  assert.equal(f.json(["read", worker.id]).text.trim(), "fixture terminal text");
  f.json(["focus", worker.id]);
  assert.equal(f.json(["interrupt", worker.id]).worker.request.interruptRequested, true);
  f.json(["keys", worker.id, "down", "enter"]);
  assert.ok(f.calls().some(args => args.slice(0, 3).join(" ") === `agent send-keys ${worker.name}` && args.at(-1) === "esc"));
  assert.match(f.invoke(["close", worker.id]).stderr, /close <id> yes to confirm/);
  // Same agent name, terminal and pane, but changed native conversation.
  f.update(s => { s.agents[0].agent_session!.value = join(f.dir, "not-the-same.jsonl"); });
  assert.equal(f.status(worker.id)[0].status, "different_agent");
  assert.match(f.invoke(["close", worker.id, "--yes"]).stderr, /not live/);
  assert.ok(!f.calls().some(args => args[0] === "pane" && args[1] === "close"));
  assert.match(f.invoke(["interrupt", worker.id]).stderr, /not live/);
});

test("closing an owned worker requires confirmation and restoring it does not dispatch a prompt", { skip }, t => {
  const f = fixture(t);
  const [worker] = f.start("handoff");
  const ok = f.json(["close", worker.id, "--yes"]);
  assert.equal(ok.worker.status, "closed");
  assert.ok(f.calls().some(args => args.join(" ") === `pane close ${worker.paneId}`));
  assert.match(f.invoke(["restore", worker.id]).stderr, /No unique saved Pi conversation/);
  const launch = f.calls().find(args => args[1] === "start")!;
  const file = join(launch[launch.indexOf("--session-dir") + 1], `fixture_${worker.id}.jsonl`);
  writeFileSync(file, JSON.stringify({ type: "session", version: 3, id: "not-the-same" }) + "\n");
  assert.match(f.invoke(["restore", worker.id]).stderr, /identity does not match/);
  writeFileSync(file, JSON.stringify({ type: "session", version: 3, id: worker.id }) + "\n");
  const restored = f.json(["restore", worker.id]).worker as Worker;
  assert.equal(restored.id, worker.id);
  assert.notEqual(restored.terminalId, worker.terminalId);
  assert.equal(activeRequest(restored).id, activeRequest(worker).id);
  const restore = f.calls().filter(args => args[1] === "start").at(-1)!;
  assert.equal(restore[restore.indexOf("--session") + 1], file);
  assert.equal(f.calls().filter(args => args[1] === "prompt").length, 1);
});

test("an unverified prompt is not echoed, replayed or replaced implicitly", { skip }, t => {
  const f = fixture(t);
  const [worker] = f.start("advisor");
  f.update(s => {
    s.failPrompt = "timeout";
    Object.assign(s.agents[0], { agent_status: "idle", state_change_seq: 3, completion_seq: 3 });
  });
  const args = ["send", worker.id, "--brief-file", f.brief];
  const attempt = f.invoke(args);
  assert.equal(attempt.status, 1);
  assert.equal(JSON.parse(attempt.stdout).worker.request.phase, "unverified");
  assert.doesNotMatch(attempt.stderr + attempt.stdout, /Xem thiết kế/);
  assert.equal(activeRequest(f.status(worker.id)[0]).phase, "unverified");
  assert.match(f.invoke(args).stderr, /Previous submission is not settled/);
  assert.equal(f.calls().filter(call => call[1] === "prompt").length, 2);
  f.update(s => { delete s.failPrompt; });
  assert.equal(f.json([...args, "--replace"]).worker.request.phase, "working");
  assert.equal(f.calls().filter(call => call[1] === "prompt").length, 3);
});

test("an interrupted controller leaves an unverified request, with exactly one submission", { skip, timeout: 8000 }, async t => {
  const f = fixture(t);
  const [worker] = f.start("advisor");
  f.update(s => {
    s.holdPrompt = true;
    Object.assign(s.agents[0], { agent_status: "idle", state_change_seq: 3, completion_seq: 3 });
  });
  const cmd = ["--disable-warning=ExperimentalWarning", testController, "send", worker.id, "--brief-file", f.brief];
  const child = spawn(process.execPath, cmd, { cwd: f.dir, env: f.env, stdio: "ignore" });
  const exited = once(child, "exit");
  t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill(); });
  const sends = () => f.calls().filter(call => call[1] === "prompt").length;
  const deadline = performance.now() + 3000;
  while (sends() < 2 && performance.now() < deadline) await delay(15);
  assert.equal(sends(), 2);
  assert.match(f.invoke(cmd.slice(2)).stderr, /operation in progress/);
  child.kill("SIGKILL");
  await exited;
  assert.equal(activeRequest(f.status(worker.id)[0]).phase, "unverified");
  assert.equal(sends(), 2);
});

test("an agent launches a managed split from its inherited Herdr pane without opening the dashboard", { skip }, t => {
  const f = fixture(t);
  const ordinary = { HERDR_PLUGIN_ID: undefined, HERDR_PLUGIN_STATE_DIR: undefined, HERDR_PLUGIN_CONFIG_DIR: undefined };
  const args = ["agents", "start", "advisor", "--model", "zai/glm-5.3-flash", "--brief-file", f.brief];
  assert.match(f.invoke(args, { ...ordinary, HERDR_PANE_ID: undefined }, cli).stderr, /inside.*Herdr/);
  assert.deepEqual(f.calls(), []);
  const out = f.json(args, ordinary, cli);
  assert.equal(out.workers.length, 1);
  assert.equal(out.workers[0].parent.paneId, "w1:p1");
  assert.equal(out.workers[0].profile.model, "zai/glm-5.3-flash");
  assert.ok(f.calls().some(args => args.slice(0, 4).join(" ") === "pane split --pane w1:p1"));
  assert.ok(!f.calls().some(args => args[0] === "plugin" && args[1] === "pane"));
  assert.equal(f.calls().filter(args => args[0] === "agent" && args[1] === "prompt").length, 1);
  const spaced = f.json(["agents", "start", "advisor", "--space", "--brief-file", f.brief], ordinary, cli).workers as Worker[];
  assert.match(spaced[0].spaceId ?? "", /^w\d+$/);
  assert.notEqual(spaced[0].spaceId, "w1");
  assert.ok(!f.calls().some(c => c[0] === "worktree"), "--space alone creates no worktree");
  assert.equal(f.json(["agents", "status", out.workers[0].id], ordinary, cli).workers[0].id, out.workers[0].id);
  f.update(s => { s.panes[0].terminal_id = "term_replacement"; });
  assert.match(f.invoke(["agents", "interrupt", out.workers[0].id], ordinary, cli).stderr, /not a subagent of this Herdr terminal/);
});

function testParent(f: ReturnType<typeof fixture>, t: TestContext, options: { watch?: typeof import("node:fs").watch } = {}) {
  const ordinary = { ...f.env, HERDR_PLUGIN_ID: undefined, HERDR_PLUGIN_STATE_DIR: undefined, HERDR_PLUGIN_CONFIG_DIR: undefined } as NodeJS.ProcessEnv;
  const original = "parent-session";
  const agentSession = { kind: "id", value: original, source: "herdr:pi", agent: "pi" };
  f.update(s => s.agents.push({ ...s.panes[0], name: "parent", agent: "pi", agent_status: "idle", state_change_seq: 1, agent_session: agentSession }));
  const callbacks: { content: string; session: string }[] = [];
  const entries: { type: string; customType: string; details: object }[] = [];
  const handlers = new Map<string, InboxEventHandler>();
  let idle = false;
  let session = original;
  const ctx = { mode: "tui", isIdle: () => idle, hasPendingMessages: () => false,
    sessionManager: { getSessionId: () => session, getSessionFile: () => join(f.dir, `${session}.jsonl`), getBranch: () => entries } };
  inbox({ on: (name, handler) => handlers.set(name, handler), sendMessage: (message, opts) => {
      assert.ok(idle && opts.triggerTurn);
      callbacks.push({ content: message.content, session });
      entries.push({ type: "custom_message", customType: message.customType, details: message.details });
      idle = false; // Peers must wait for this callback turn to finish.
      void handlers.get("context")?.({}, ctx);
    } }, { env: ordinary, ...options });
  const wakeEvent = (pane: string) => assert.equal(f.invoke(["event"], { HERDR_PLUGIN_EVENT: "pane.agent_status_changed",
    HERDR_PLUGIN_EVENT_JSON: JSON.stringify({ data: { pane_id: pane } }) }).status, 0);
  const read = (args: string[]) => f.json(["agents", ...args], ordinary, cli);
  async function until(predicate: () => boolean) {
    const deadline = performance.now() + 3500;
    while (!predicate() && performance.now() < deadline) await delay(20);
    assert.ok(predicate(), "expected Pi inbox to process the saved callback");
  }
  t.after(() => handlers.get("session_shutdown")?.({}, ctx));
  return { ordinary, original, callbacks, agents: read, wakeEvent, until,
    async start(id = original) {
      await handlers.get("session_shutdown")?.({}, ctx);
      session = id;
      f.update(s => { s.agents[0].agent_session!.value = id; });
      await handlers.get("session_start")?.({}, ctx);
    },
    settle() { idle = true; void handlers.get("agent_settled")?.({}, ctx); },
  };
}

function writeOutcome(f: ReturnType<typeof fixture>, w: Worker, content: Record<string, unknown>[] | null) {
  const launch = f.calls().find(c => c[1] === "start" && c.includes(w.id))!;
  const sent = f.calls().find(c => c[1] === "prompt" && c[2] === w.name)!;
  const file = join(launch[launch.indexOf("--session-dir") + 1], `fixture_${w.id}.jsonl`);
  writeFileSync(file, [
    { type: "session", version: 3, id: w.id },
    { type: "message", id: "u", parentId: null, message: { role: "user", content: sent[3] } },
    { type: "message", id: "a", parentId: "u", message: content ? { role: "assistant", stopReason: "stop", content }
      : { role: "assistant", stopReason: "error", content: [], errorMessage: "HIDDEN PROVIDER DETAILS" } },
    { type: "compaction", id: "c", parentId: "a", firstKeptEntryId: "u", summary: "NOT THE ANSWER" },
  ].map(row => JSON.stringify(row)).join("\n") + "\n");
  f.update(s => { Object.assign(s.agents.find(a => a.name === w.name)!, { agent_status: "idle", state_change_seq: 3, completion_seq: 3 }); });
}

const delivery = (f: ReturnType<typeof fixture>, id: string) => f.json(["status", id]).workers[0].request.delivery;

// Append the exchange for the worker's latest prompt and report Herdr's completion.
function appendExchange(f: ReturnType<typeof fixture>, w: Worker, text: string) {
  const prompt = f.calls().filter(c => c[1] === "prompt" && c[2] === w.name).at(-1)![3];
  const file = sessionFile(f, w);
  const leaf = (JSON.parse(readFileSync(file, "utf8").trim().split("\n").at(-1)!) as { id: string }).id;
  appendFileSync(file, jsonl([{ ...promptRow("x", prompt), parentId: leaf }, replyRow("x", text)]));
  f.update(s => Object.assign(s.agents.find(a => a.name === w.name)!, { agent_status: "idle", state_change_seq: 9, completion_seq: 9 }));
}

test("a killed worker leaves a private request report with persisted progress, not a fabricated final reply", { skip }, t => {
  const f = fixture(t);
  f.repo();
  const [worker] = f.start("advisor", "--worktree", "review/progress");
  const request = activeRequest(worker);
  const path = request.reportPath;
  assert.ok(path, "the submit response identifies the durable report");
  const key = createHash("sha256").update(f.env.HERDR_SOCKET_PATH!).digest("hex");
  assert.equal(path, join(f.state, "sessions", key, "reports", worker.id, `${request.id}.json`));
  assert.equal(statSync(path).mode & 0o777, 0o600);
  const seed = JSON.parse(readFileSync(path, "utf8"));
  assert.equal(seed.requestId, request.id);
  assert.equal(seed.result, undefined);
  const file = sessionFile(f, worker);
  const sent = f.calls().find(c => c[1] === "prompt" && c[2] === worker.name)![3];
  writeFileSync(file, jsonl([
    { type: "session", version: 3, id: worker.id },
    promptRow("p", sent),
    { type: "message", id: "partial", parentId: "u-p", message: { role: "assistant", stopReason: "toolUse", content: [
      { type: "text", text: "PARTIAL FINDING" }, { type: "thinking", thinking: "HIDDEN REASONING" }, { type: "toolCall", id: "tool", name: "read" },
    ] } },
    { type: "message", id: "tool-result", parentId: "partial", message: { role: "toolResult", toolCallId: "tool", content: "RAW TOOL OUTPUT" } },
  ]) + '{"type":"message",'); // The last append never completed.
  f.update(s => {
    s.panes = s.panes.filter(p => p.pane_id !== worker.paneId);
    s.agents = s.agents.filter(a => a.name !== worker.name);
  });
  assert.equal(f.invoke(["event"], { HERDR_PLUGIN_EVENT: "pane.closed", HERDR_PLUGIN_EVENT_JSON: JSON.stringify({ data: { pane_id: worker.paneId } }) }).status, 0);
  const saved = JSON.parse(readFileSync(path, "utf8"));
  assert.equal(saved.workerStatus, "gone");
  assert.deepEqual(saved.result, { status: "gone" });
  assert.equal(saved.progress?.toolResults, 1);
  assert.equal(saved.progress?.lastAssistantText, "PARTIAL FINDING");
  assert.doesNotMatch(JSON.stringify(saved), /RAW TOOL OUTPUT|HIDDEN REASONING|Xem thiết kế/);
  const ordinary = { HERDR_PLUGIN_ID: undefined, HERDR_PLUGIN_STATE_DIR: undefined, HERDR_PLUGIN_CONFIG_DIR: undefined };
  const report = f.json(["agents", "report", worker.id, "--request", request.id], ordinary, cli);
  assert.equal(report.reportPath, path);
  assert.equal(report.transcriptPath, file);
  assert.deepEqual(report.progress, saved.progress);
  assert.ok(!f.calls().some(c => c[0] === "agent" && c[1] === "read"));
});

test("long-running and blocked workers are flagged for inspection without sending keys or closing anything", { skip }, t => {
  const f = fixture(t);
  const [worker] = f.start("advisor");
  const store = registry(f, t);
  let row = store.get(worker.id);
  const aged = Date.now() - 31 * 60_000;
  store.observe(row, { ...row.worker, request: { ...row.worker.request, startedAt: aged } });
  assert.equal(f.json(["status", worker.id]).workers[0].attention, "request_too_long");
  f.update(s => { Object.assign(s.agents[0], { agent_status: "blocked", state_change_seq: 4 }); });
  assert.equal(f.json(["status", worker.id]).workers[0].attention, undefined, "a new approval did not inherit the age of the whole request");
  row = store.get(worker.id);
  store.observe(row, { ...row.worker, statusSince: Date.now() - 11 * 60_000 });
  const status = f.json(["status", worker.id]);
  assert.equal(status.workers[0].attention, "blocked_too_long");
  assert.match(renderStatus(status), /blocked_too_long/);
  assert.ok(!f.calls().some(c => ["send-keys", "close"].includes(c[1])));
});

test("report storage must be writable before a worker prompt is dispatched", { skip }, t => {
  const f = fixture(t);
  const key = createHash("sha256").update(f.env.HERDR_SOCKET_PATH!).digest("hex");
  const reports = join(f.state, "sessions", key, "reports");
  mkdirSync(join(reports, ".."), { recursive: true });
  writeFileSync(reports, "reports path is not a directory");
  const failed = f.invoke(["start", "advisor", "--brief-file", f.brief]);
  assert.equal(failed.status, 1);
  const [worker] = JSON.parse(failed.stdout).workers;
  assert.equal(worker.error, "report_unavailable");
  assert.ok(!f.calls().some(c => c[0] === "agent" && c[1] === "prompt"));
  assert.equal(worker.request, null);
});

test("results are saved before close and delivered once, only in the original Pi conversation", { skip }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  const args = ["agents", "start", "committee", "--brief-file", f.brief];
  assert.match(f.invoke(args, parent.ordinary, cli).stderr, /No Herdgate Agents inbox/);
  assert.ok(!f.calls().some(c => c[1] === "split" || c[1] === "prompt"));
  await parent.start();
  const { workers: [first, second] } = parent.agents(args.slice(1)) as { workers: Worker[] };
  writeOutcome(f, first, [{ type: "text", text: "VERIFIED CHILD ANSWER" }]);
  writeOutcome(f, second, null);
  parent.wakeEvent(first.paneId);
  parent.wakeEvent(second.paneId);
  f.json(["close", first.id, "--yes"]);
  assert.deepEqual(delivery(f, first.id), { phase: "pending", outcome: "reply" });
  assert.equal(parent.callbacks.length, 0, "Pi is busy, regardless of Herdr's idle snapshot");
  await parent.start("replacement-session");
  parent.settle();
  await delay(200);
  assert.equal(parent.callbacks.length, 0, "never deliver into a replacement conversation");
  assert.deepEqual(delivery(f, first.id), { phase: "pending", outcome: "reply", waiting: "parent_session" }, "and status says why it is still waiting");
  await parent.start();
  await parent.until(() => parent.callbacks.length === 1);
  const [reply] = parent.callbacks;
  assert.equal(reply.session, parent.original);
  assert.match(reply.content, /VERIFIED CHILD ANSWER/);
  assert.ok(reply.content.includes(activeRequest(first).id));
  assert.doesNotMatch(reply.content, /NOT THE ANSWER/);
  parent.settle();
  await parent.until(() => parent.callbacks.length === 2);
  const error = parent.callbacks[1];
  assert.equal(error.session, parent.original);
  assert.ok(error.content.includes(activeRequest(second).id));
  assert.match(error.content, /"status":"provider_error"/);
  assert.doesNotMatch(error.content, /HIDDEN PROVIDER DETAILS|VERIFIED CHILD ANSWER/);
  parent.settle();
  parent.wakeEvent(second.paneId);
  await delay(200);
  assert.equal(parent.callbacks.length, 2);
  assert.deepEqual(delivery(f, first.id), { phase: "accepted", outcome: "reply" });
  assert.deepEqual(delivery(f, second.id), { phase: "accepted", outcome: "provider_error" });
  assert.ok(!f.calls().some(c => c[1] === "read" || (c[1] === "prompt" && c[2] === "w1:p1")));
});

test("a final reply survives a missed lifecycle event, and unreadable proof has its own terminal result", { skip }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [first, second] } = parent.agents(["start", "committee", "--brief-file", f.brief]) as { workers: Worker[] };
  writeOutcome(f, first, [{ type: "text", text: "DISK REPLY" }]);
  // The close is observed before the completion event; the append is durable.
  f.update(s => {
    s.panes = s.panes.filter(p => p.pane_id !== first.paneId);
    s.agents = s.agents.filter(a => a.name !== first.name);
  });
  parent.wakeEvent(first.paneId);
  assert.deepEqual(delivery(f, first.id), { phase: "pending", outcome: "reply" });
  // A structurally valid transcript bigger than the bounded suffix window.
  writeOutcome(f, second, [{ type: "text", text: "x".repeat(2 * 1024 * 1024 + 1) }]);
  parent.wakeEvent(second.paneId);
  assert.deepEqual(delivery(f, second.id), { phase: "pending", outcome: "unverified_reply" });
  parent.settle();
  await parent.until(() => parent.callbacks.length === 1);
  assert.match(parent.callbacks[0].content, /DISK REPLY/);
  parent.settle();
  await parent.until(() => parent.callbacks.length === 2);
  assert.match(parent.callbacks[1].content, /"status":"unverified_reply"/);
  assert.doesNotMatch(parent.callbacks[1].content, /"reply":/);
  parent.settle();
  await delay(100);
  assert.ok(parent.agents(["send", second.id, "--brief-file", f.brief]).ok, "no permanent pending state after invalid proof");
});

test("a definitive worker prompt refusal returns a failure without pinning a peer's callback", { skip }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  f.update(s => { s.failPrompt = "agent_blocked"; });
  const refused = f.invoke(["agents", "start", "advisor", "--brief-file", f.brief], parent.ordinary, cli);
  assert.equal(refused.status, 1);
  const { workers: [first] } = JSON.parse(refused.stdout) as { workers: Worker[] };
  assert.equal(activeRequest(first).phase, "rejected");
  f.update(s => { delete s.failPrompt; });
  const { workers: [peer] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  writeOutcome(f, peer, [{ type: "text", text: "PEER ANSWER" }]);
  parent.wakeEvent(peer.paneId);
  parent.settle();
  await parent.until(() => parent.callbacks.length === 1);
  assert.match(parent.callbacks[0].content, /"status":"dispatch_rejected"/);
  assert.ok(parent.callbacks[0].content.includes(activeRequest(first).id));
  parent.settle();
  await parent.until(() => parent.callbacks.length === 2);
  assert.match(parent.callbacks[1].content, /PEER ANSWER/);
  assert.ok(parent.callbacks[1].content.includes(activeRequest(peer).id));
  // A deliberate follow-up after the refusal has its own request identity.
  parent.settle();
  await delay(100);
  const { worker: next } = parent.agents(["send", first.id, "--brief-file", f.brief]) as { worker: Worker };
  assert.notEqual(activeRequest(next).id, activeRequest(first).id);
  assert.ok(!f.calls().some(c => c[1] === "prompt" && c[2] === "w1:p1"));
});

test("proof tolerates bookkeeping, extension and operator entries between the prompt and the reply", t => {
  const state = mkdtempSync(join(tmpdir(), "hg-agents-proof-"));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  const prompt = "Read only: do not modify files, run commands that mutate state, or delegate to another agent. Answer in this session.\n\nWhat is 2+2?";
  const prove = (between: object[], reply = "4") => {
    const id = randomUUID();
    const file = join(sessionDir(state, id), `2026-01-01T00-00-00_${id}.jsonl`);
    mkdirSync(sessionDir(state, id), { recursive: true });
    writeFileSync(file, JSON.stringify({ type: "session", version: 3, id }) + "\n");
    const proof = beforePrompt(state, id, prompt);
    appendFileSync(file, jsonl([
      promptRow("p", prompt),
      ...between.map((row, n) => ({ id: `b${n}`, parentId: n ? `b${n - 1}` : "u-p", ...row })),
      { ...replyRow("p", reply), parentId: between.length ? `b${between.length - 1}` : "u-p" },
    ]));
    return outcome(state, id, proof);
  };
  // Pi 1.6.1 writes these on the worker's branch without making them the answer:
  // a nested delegation's callback, a context edit, a branch summary, compaction.
  for (const row of [
    { type: "custom_message", customType: "herdgate-agents-result", content: "[herdgate-agents-result] nested", display: true, details: { requestId: "r", workerId: "w" } },
    { type: "context_edit", targetId: "u-p", replacement: null },
    { type: "branch_summary", summary: "NOT THE ANSWER" },
    { type: "compaction", firstKeptEntryId: "u-p", summary: "NOT THE ANSWER" },
  ]) assert.deepEqual(prove([row]), { kind: "reply", text: "4" }, String((row as { type: string }).type));
  assert.deepEqual(prove([], "x".repeat(2 * 1024 * 1024 + 1)), { kind: "unverified_reply" }, "a turn beyond the bounded proof window is still unverified");
});

test("a completion signal before the final append is re-read in a grace window instead of ending as unverified", { skip, timeout: 20_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [first, second] } = parent.agents(["start", "committee", "--brief-file", f.brief]) as { workers: Worker[] };
  const promptOf = (w: Worker) => f.calls().find(c => c[1] === "prompt" && c[2] === w.name)![3];
  const complete = (w: Worker) => f.update(s => Object.assign(s.agents.find(a => a.name === w.name)!, { agent_status: "idle", state_change_seq: 3, completion_seq: 3 }));
  // Herdr reports the turn complete while Pi's file still ends at the prompt.
  writeFileSync(sessionFile(f, first), jsonl([{ type: "session", version: 3, id: first.id }, promptRow("p", promptOf(first))]));
  complete(first);
  assert.deepEqual(delivery(f, first.id), { phase: "pending" }, "one empty read records no result");
  const hook = f.launch(["event"], { HERDR_PLUGIN_EVENT: "pane.agent_status_changed",
    HERDR_PLUGIN_EVENT_JSON: JSON.stringify({ data: { pane_id: first.paneId } }) });
  const exited = once(hook, "exit");
  t.after(() => { if (hook.exitCode === null && hook.signalCode === null) hook.kill(); });
  await delay(600);
  appendFileSync(sessionFile(f, first), jsonl([replyRow("p", "LATE REPLY")]));
  await exited;
  assert.deepEqual(delivery(f, first.id), { phase: "pending", outcome: "reply" }, "the reply that landed inside the grace window is kept");
  parent.settle();
  await parent.until(() => parent.callbacks.length === 1);
  assert.match(parent.callbacks[0].content, /LATE REPLY/);
  parent.settle();
  // Nothing readable for the whole window: the request still ends as unverified.
  writeFileSync(sessionFile(f, second), jsonl([{ type: "session", version: 3, id: second.id }, promptRow("q", promptOf(second))]));
  complete(second);
  const started = performance.now();
  parent.wakeEvent(second.paneId);
  assert.ok(performance.now() - started >= 2_500, "the hook re-reads during the grace window");
  assert.deepEqual(delivery(f, second.id), { phase: "pending", outcome: "unverified_reply" });
  parent.settle();
  await parent.until(() => delivery(f, second.id).phase === "accepted");
});

test("a queued result whose parent conversation is gone is reported, never delivered elsewhere, and only a replacement supersedes it", { skip, timeout: 15_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [first] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  writeOutcome(f, first, [{ type: "text", text: "ORPHAN REPLY" }]);
  parent.wakeEvent(first.paneId);
  assert.deepEqual(delivery(f, first.id), { phase: "pending", outcome: "reply" }, "the parent is busy");
  const original = activeRequest(first).id;
  // The same pane now shows another Pi conversation; the queued one cannot return.
  await parent.start("replacement-session");
  await delay(200);
  assert.equal(parent.callbacks.length, 0);
  assert.deepEqual(delivery(f, first.id), { phase: "pending", outcome: "reply", waiting: "parent_session" });
  const refused = f.invoke(["agents", "send", first.id, "--brief-file", f.brief], parent.ordinary, cli);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /no longer live in this terminal.*--replace/s);
  const { worker } = parent.agents(["send", first.id, "--brief-file", f.brief, "--replace"]) as { worker: Worker };
  assert.notEqual(activeRequest(worker).id, original);
  assert.equal(activeRequest(worker).phase, "working");
  assert.equal(parent.callbacks.length, 0, "the superseded result is never delivered");
  appendExchange(f, first, "SECOND REPLY");
  parent.wakeEvent(first.paneId);
  assert.deepEqual(delivery(f, first.id), { phase: "pending", outcome: "reply" }, "the live replacement conversation is the destination");
  f.update(s => { s.agents = s.agents.filter(a => a.name !== "parent"); });
  assert.deepEqual(delivery(f, first.id), { phase: "pending", outcome: "reply", waiting: "parent_gone" });
  assert.equal(parent.callbacks.length, 0);
});

test("only the original parent may retire the exact handled request; its report and transcript survive", { skip, timeout: 18_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [worker] } = parent.agents(["start", "advisor", "--space", "--brief-file", f.brief]) as { workers: Worker[] };
  const request = activeRequest(worker);
  assert.ok(request.reportPath);
  const cmd = ["agents", "retire", worker.id, "--request", request.id];
  const attempt = (args = cmd) => f.invoke(args, parent.ordinary, cli);
  assert.match(attempt().stderr, /not been accepted/);
  writeOutcome(f, worker, [{ type: "text", text: "HANDLED FINDING" }]);
  parent.wakeEvent(worker.paneId);
  parent.settle();
  await parent.until(() => delivery(f, worker.id).phase === "accepted");
  assert.match(attempt([...cmd.slice(0, -1), randomUUID()]).stderr, /request ID.*current/i);
  await parent.start("another-conversation");
  assert.match(attempt().stderr, /original.*conversation/);
  await parent.start();
  const patchAgent = (patch: Partial<Agent>) => f.update(s => Object.assign(s.agents.find(a => a.name === worker.name)!, patch));
  patchAgent({ agent_status: "working" });
  assert.match(attempt().stderr, /not safely idle/);
  patchAgent({ agent_status: "idle", state_change_seq: 7 });
  assert.match(attempt().stderr, /not safely idle/);
  patchAgent({ state_change_seq: 3, agent_session: undefined });
  assert.match(attempt().stderr, /not safely idle/);
  patchAgent({ agent_session: { agent: "pi", kind: "id", value: worker.id, source: "herdr:pi" } });
  assert.ok(!f.calls().some(c => c[1] === "close"));
  f.update(s => { s.panes.find(p => p.pane_id === worker.paneId)!.focused = true; });
  assert.match(attempt().stderr, /not safely idle/);
  f.update(s => { s.panes.find(p => p.pane_id === worker.paneId)!.focused = false; });
  const backup = readFileSync(request.reportPath);
  rmSync(request.reportPath);
  mkdirSync(request.reportPath);
  assert.match(attempt().stderr, /Could not save the worker report; no pane closed/);
  assert.ok(!f.calls().some(c => c[1] === "close"));
  rmSync(request.reportPath, { recursive: true });
  writeFileSync(request.reportPath, backup, { mode: 0o600 });
  const retired = parent.agents(cmd.slice(1));
  assert.equal(retired.changed, true);
  assert.equal(retired.worker.status, "closed");
  assert.equal(retired.worker.request.retirement.phase, "closed");
  assert.equal(parent.agents(cmd.slice(1)).changed, false, "retiring the same closed request is idempotent");
  assert.deepEqual(f.calls().filter(c => c[1] === "close"), [["pane", "close", worker.paneId]]);
  assert.equal(parent.callbacks.length, 1);
  const report = parent.agents(["report", worker.id, "--request", request.id]);
  assert.equal(report.result.reply, "HANDLED FINDING");
  assert.equal(report.retirement.phase, "closed");
  assert.equal(JSON.parse(readFileSync(request.reportPath, "utf8")).result.reply, "HANDLED FINDING");
  assert.ok(existsSync(sessionFile(f, worker)));
});

test("a possibly applied retire is reported uncertain and never issues a second close", { skip }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [worker] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  const request = activeRequest(worker);
  writeOutcome(f, worker, [{ type: "text", text: "SAVED BEFORE CLOSE" }]);
  parent.wakeEvent(worker.paneId);
  parent.settle();
  await parent.until(() => delivery(f, worker.id).phase === "accepted");
  f.update(s => { s.failClose = true; });
  const args = ["agents", "retire", worker.id, "--request", request.id];
  const attempt = f.invoke(args, parent.ordinary, cli);
  assert.equal(attempt.status, 1);
  assert.equal(JSON.parse(attempt.stdout).worker.request.retirement.phase, "uncertain");
  assert.match(f.invoke(args, parent.ordinary, cli).stderr, /do not retry/);
  assert.equal(f.calls().filter(c => c[1] === "close").length, 1);
  const report = parent.agents(["report", worker.id]);
  assert.equal(report.retirement.phase, "uncertain");
  assert.equal(report.result.reply, "SAVED BEFORE CLOSE");
});

test("restoring an already retired worker does not tie the new pane to the old retire request", { skip, timeout: 18_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [worker] } = parent.agents(["start", "advisor", "--space", "--brief-file", f.brief]) as { workers: Worker[] };
  const request = activeRequest(worker);
  writeOutcome(f, worker, [{ type: "text", text: "ARCHIVED RESULT" }]);
  parent.wakeEvent(worker.paneId);
  parent.settle();
  await parent.until(() => delivery(f, worker.id).phase === "accepted");
  const args = ["retire", worker.id, "--request", request.id];
  assert.equal(parent.agents(args).changed, true);
  const original = readFileSync(request.reportPath!, "utf8");
  // A user tab keeps the old Space open. Restore must not commandeer it.
  f.update(s => {
    s.workspaces.push({ workspace_id: worker.spaceId!, label: "Existing Space" });
    s.panes.push({ ...s.panes[0], workspace_id: worker.spaceId!, pane_id: `${worker.spaceId}:pU`,
      tab_id: `${worker.spaceId}:tU`, terminal_id: "user_in_old_space" });
  });
  const restored = f.json(["restore", worker.id]).worker as Worker;
  assert.notEqual(restored.terminalId, worker.terminalId);
  assert.equal(restored.request, null, "the archived request is not current in the restored terminal");
  assert.match(f.invoke(["agents", ...args], parent.ordinary, cli).stderr, /request ID.*current/i);
  assert.equal(parent.agents(["report", worker.id]).result.reply, "ARCHIVED RESULT");
  assert.equal(readFileSync(request.reportPath!, "utf8"), original);
  assert.equal(f.calls().filter(c => c[1] === "close").length, 1);
});

test("a historical report survives a follow-up, and the old request cannot retire the worker", { skip, timeout: 18_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [worker] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  const request = activeRequest(worker);
  writeOutcome(f, worker, [{ type: "text", text: "FIRST RESULT" }]);
  parent.wakeEvent(worker.paneId);
  parent.settle();
  await parent.until(() => delivery(f, worker.id).phase === "accepted");
  const { worker: next } = parent.agents(["send", worker.id, "--brief-file", f.brief]) as { worker: Worker };
  const after = activeRequest(next);
  assert.notEqual(after.id, request.id);
  assert.notEqual(after.reportPath, request.reportPath);
  assert.equal(parent.agents(["report", worker.id, "--request", request.id]).result.reply, "FIRST RESULT");
  assert.equal(parent.agents(["report", worker.id]).requestId, after.id);
  assert.match(f.invoke(["agents", "retire", worker.id, "--request", request.id], parent.ordinary, cli).stderr, /request ID.*current/i);
  assert.ok(!f.calls().some(c => c[1] === "close"));
});

// Age the moment Pi accepted each result, as if the quiet period had passed.
function ageAcceptance(f: ReturnType<typeof fixture>, t: TestContext, workers: Worker[], minutes = 11) {
  const store = registry(f, t);
  for (const worker of workers) {
    const row = store.get(worker.id);
    const request = row.worker.request!;
    store.observe(row, { ...row.worker, request: { ...request, delivery: { ...request.delivery!, acceptedAt: Date.now() - minutes * 60_000 } } });
  }
}

async function acceptAll(f: ReturnType<typeof fixture>, parent: ReturnType<typeof testParent>, workers: Worker[]) {
  for (const worker of workers) {
    parent.wakeEvent(worker.paneId);
    parent.settle();
    await parent.until(() => parent.callbacks.length === workers.indexOf(worker) + 1);
  }
  parent.settle();
  await parent.until(() => workers.every(w => delivery(f, w.id).phase === "accepted"));
}

test("an accepted, idle and unfocused workflow is retired automatically as a group after its quiet period", { skip, timeout: 18_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers } = parent.agents(["start", "committee", "--brief-file", f.brief]) as { workers: Worker[] };
  const [first, second] = workers;
  writeOutcome(f, first, [{ type: "text", text: "RCA FINDING" }]);
  writeOutcome(f, second, [{ type: "text", text: "CRITIC FINDING" }]);
  await acceptAll(f, parent, workers);
  const byId = () => Object.fromEntries((f.json(["agents", "status"], parent.ordinary, cli).workers as Worker[]).map(w => [w.id, w]));
  for (const worker of workers) {
    const { dueAt, waiting } = byId()[worker.id]!.request!.autoRetire!;
    assert.equal(waiting, undefined);
    assert.ok(dueAt! - Date.now() > 9 * 60_000 && dueAt! - Date.now() <= 10 * 60_000, "status counts the quiet period from the last accepted result");
  }
  parent.wakeEvent(first.paneId);
  assert.ok(!f.calls().some(c => c[1] === "close"), "nothing closes before the quiet period");
  ageAcceptance(f, t, [first]);
  parent.wakeEvent(first.paneId);
  assert.ok(!f.calls().some(c => c[1] === "close"), "the group waits for its last accepted result");
  ageAcceptance(f, t, [second]);
  parent.wakeEvent(first.paneId);
  const closed = byId();
  assert.deepEqual(Object.values(closed).map(w => w.status), ["closed", "closed"]);
  for (const worker of workers) {
    const { retirement } = closed[worker.id]!.request!;
    assert.equal(retirement!.phase, "closed");
    assert.equal(retirement!.by, "auto");
    assert.ok(existsSync(sessionFile(f, worker)), "the transcript stays");
    const saved = JSON.parse(readFileSync(worker.request!.reportPath!, "utf8"));
    assert.equal(saved.retirement.phase, "closed");
    assert.equal(saved.retirement.by, "auto");
    assert.equal(saved.result.reply, worker === first ? "RCA FINDING" : "CRITIC FINDING");
  }
  assert.deepEqual(f.calls().filter(c => c[1] === "close").map(c => c[2]).sort(), [first.paneId, second.paneId].sort());
  assert.ok(!f.calls().some(c => c[1] === "send-keys"));
  assert.equal(parent.callbacks.length, 2, "retiring never sends another callback");
  assert.equal(parent.agents(["retire", first.id, "--request", activeRequest(first).id]).changed, false, "an automatic retire counts as done");
  // Closed workers leave the automatic decision entirely.
  for (const worker of workers) assert.equal(byId()[worker.id]!.request!.autoRetire, undefined);
  // A worker the operator closed is not revisited by later sweeps either.
  const { workers: [manual] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  writeOutcome(f, manual, [{ type: "text", text: "CLOSED BY OPERATOR" }]);
  parent.wakeEvent(manual.paneId);
  parent.settle();
  await parent.until(() => parent.callbacks.length === 3);
  parent.settle();
  await parent.until(() => delivery(f, manual.id).phase === "accepted");
  f.json(["close", manual.id, "--yes"]);
  const operated = registry(f, t).get(manual.id);
  assert.equal(operated.worker.status, "closed");
  parent.wakeEvent(manual.paneId);
  const revisited = registry(f, t).get(manual.id);
  assert.equal(revisited.rev, operated.rev, "a closed worker is not re-processed by sweeps");
  assert.equal(revisited.worker.request?.retirement, undefined);
  assert.equal(byId()[manual.id]!.request!.autoRetire, undefined);
});

test("automatic retire waits for an unfocused, idle worker and never overrides --keep, a disabled setting or a newer request", { skip, timeout: 18_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [kept] } = parent.agents(["start", "advisor", "--keep", "--brief-file", f.brief]) as { workers: Worker[] };
  assert.deepEqual(activeRequest(kept).autoRetire, { waiting: "keep" });
  const { workers: [worker] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  assert.equal(activeRequest(worker).autoRetire, undefined, "nothing is scheduled before a result is accepted");
  writeOutcome(f, worker, [{ type: "text", text: "WAIT FOR ME" }]);
  await acceptAll(f, parent, [worker]);
  ageAcceptance(f, t, [worker]);
  const patch = (change: Partial<Agent>) => f.update(s => Object.assign(s.agents.find(a => a.name === worker.name)!, change));
  // Each sweep below starts past the retry backoff of the one before.
  const sweep = async (expected: string) => {
    const store = registry(f, t);
    const row = store.get(worker.id);
    const { autoRetire: _ignored, ...request } = row.worker.request!;
    store.observe(row, { ...row.worker, request: { ...request, delivery: { ...request.delivery!, acceptedAt: Date.now() - 11 * 60_000 } } });
    parent.wakeEvent(worker.paneId);
    const { autoRetire } = activeRequest((f.json(["status", worker.id]).workers as Worker[])[0]);
    assert.equal(autoRetire?.skipped ?? autoRetire?.stopped ?? autoRetire?.waiting, expected);
    assert.ok(!f.calls().some(c => c[1] === "close"), `${expected} keeps the pane`);
  };
  f.update(s => { s.panes.find(p => p.pane_id === worker.paneId)!.focused = true; });
  await sweep("pane_focused");
  f.update(s => { s.panes.find(p => p.pane_id === worker.paneId)!.focused = false; });
  patch({ agent_status: "working" });
  await sweep("agent_busy");
  patch({ agent_status: "idle" });
  await parent.start("another-conversation");
  await sweep("parent_session");
  await parent.start();
  // A retained shell or another occupant cannot be verified: stop asking for it.
  f.update(s => { s.agents = s.agents.filter(a => a.name !== worker.name); });
  await sweep("pi_exited");
  f.update(s => { s.agents.push({ ...f.snapshotNow().panes.find(p => p.pane_id === worker.paneId)!, name: worker.name, agent: "pi", agent_status: "idle",
    interactive_ready: true, state_change_seq: 3, completion_seq: 3, agent_session: { agent: "pi", kind: "id", value: worker.id, source: "herdr:pi" } }); });
  const store = registry(f, t);
  const row = store.get(worker.id);
  const { autoRetire: _stopped, ...request } = row.worker.request!;
  store.observe(row, { ...row.worker, status: "done", request: { ...request, delivery: { ...request.delivery!, acceptedAt: Date.now() - 11 * 60_000 } } });
  parent.wakeEvent(worker.paneId);
  const done = activeRequest((f.json(["status", worker.id]).workers as Worker[])[0]);
  assert.equal(done.retirement?.by, "auto");
  assert.deepEqual(f.calls().filter(c => c[1] === "close"), [["pane", "close", worker.paneId]]);
  // A newer request, or a disabled setting, leaves the worker to its parent.
  const { workers: [again] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  writeOutcome(f, again, [{ type: "text", text: "FIRST" }]);
  await acceptAll(f, parent, [again]);
  parent.agents(["send", again.id, "--brief-file", f.brief]);
  assert.equal(activeRequest((f.json(["status", again.id]).workers as Worker[])[0]).autoRetire, undefined);
  writeFileSync(join(f.config, "agents.json"), '{"v":1,"profiles":{},"autoRetireMinutes":0}\n');
  const { workers: [off] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  assert.deepEqual(activeRequest(off).autoRetire, { waiting: "disabled" });
  const before = f.calls().filter(c => c[1] === "split" || c[1] === "prompt").length;
  writeFileSync(join(f.config, "agents.json"), '{"v":1,"profiles":{},"autoRetireMinutes":-1}\n');
  const refused = f.invoke(["agents", "start", "advisor", "--brief-file", f.brief], parent.ordinary, cli);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /autoRetireMinutes/);
  assert.equal(f.calls().filter(c => c[1] === "split" || c[1] === "prompt").length, before, "an invalid setting refuses before creating anything");
});

test("a sibling's follow-up resets the whole group's quiet period even after a refused close saved a deadline", { skip, timeout: 18_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers } = parent.agents(["start", "committee", "--brief-file", f.brief]) as { workers: Worker[] };
  const [first, second] = workers;
  const byId = () => Object.fromEntries((f.json(["agents", "status"], parent.ordinary, cli).workers as Worker[]).map(w => [w.id, w]));
  writeOutcome(f, first, [{ type: "text", text: "RCA FINDING" }]);
  writeOutcome(f, second, [{ type: "text", text: "CRITIC FINDING" }]);
  await acceptAll(f, parent, workers);
  ageAcceptance(f, t, workers);
  // The first sweep is refused for both members: one pane is being read, the other is busy.
  f.update(s => { s.panes.find(p => p.pane_id === first.paneId)!.focused = true; s.agents.find(a => a.name === second.name)!.agent_status = "working"; });
  parent.wakeEvent(first.paneId);
  assert.equal(byId()[first.id]!.request!.autoRetire!.skipped, "pane_focused");
  assert.equal(byId()[second.id]!.request!.autoRetire!.skipped, "agent_busy");
  assert.ok(!f.calls().some(c => c[1] === "close"));
  f.update(s => { s.panes.find(p => p.pane_id === first.paneId)!.focused = false; s.agents.find(a => a.name === second.name)!.agent_status = "idle"; });
  // The parent follows up with one member: the whole workflow waits, then counts from the new result.
  const { worker: next } = parent.agents(["send", second.id, "--brief-file", f.brief]) as { worker: Worker };
  assert.equal(byId()[first.id]!.request!.autoRetire!.waiting, "sibling_pending");
  appendExchange(f, second, "CRITIC FOLLOW-UP");
  parent.wakeEvent(second.paneId);
  await parent.until(() => parent.callbacks.length === 3);
  parent.settle();
  await parent.until(() => delivery(f, second.id).phase === "accepted");
  assert.equal(activeRequest(next).autoRetire, undefined, "the new request starts without a schedule");
  const { dueAt, waiting, skipped, stopped } = byId()[first.id]!.request!.autoRetire!;
  assert.equal(waiting, undefined);
  assert.ok(dueAt! - Date.now() > 9 * 60_000 && dueAt! - Date.now() <= 10 * 60_000, "the sibling's new result restarts the quiet period for the whole group");
  assert.equal(skipped, undefined, "a refused attempt only counts while its deadline stands");
  assert.equal(stopped, undefined);
  // Past the retry backoff of the refused attempt, the old deadline still must not close the pane.
  const store = registry(f, t);
  const row = store.get(first.id);
  store.observe(row, { ...row.worker, request: { ...row.worker.request!, autoRetire: { dueAt: dueAt!, checkedAt: Date.now() - 2 * 60_000 } } });
  parent.wakeEvent(first.paneId);
  assert.ok(!f.calls().some(c => c[1] === "close"), "the saved deadline is recomputed, not reused");
  assert.notEqual(byId()[first.id]!.status, "closed");
  assert.equal(parent.callbacks.length, 3, "no extra callback");
});

test("a lost sibling neither holds its workflow nor delays the members that remain", { skip, timeout: 18_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers } = parent.agents(["start", "committee", "--brief-file", f.brief]) as { workers: Worker[] };
  const [first, second] = workers;
  const byId = () => Object.fromEntries((f.json(["agents", "status"], parent.ordinary, cli).workers as Worker[]).map(w => [w.id, w]));
  // `second`'s pane is lost before its result is delivered: its record can only be restored, never retired.
  f.update(s => { s.panes = s.panes.filter(p => p.pane_id !== second.paneId); s.agents = s.agents.filter(a => a.name !== second.name); });
  writeOutcome(f, first, [{ type: "text", text: "RCA FINDING" }]);
  await acceptAll(f, parent, [first]);
  assert.equal(byId()[second.id]!.status, "gone");
  assert.equal(byId()[second.id]!.request!.autoRetire, undefined, "nothing to decide for a lost worker");
  const { dueAt, waiting } = byId()[first.id]!.request!.autoRetire!;
  assert.equal(waiting, undefined, "a lost sibling does not hold the workflow");
  assert.ok(dueAt! - Date.now() > 9 * 60_000 && dueAt! - Date.now() <= 10 * 60_000, "the remaining member is scheduled by its own result");
  ageAcceptance(f, t, [first]);
  parent.wakeEvent(first.paneId);
  const after = byId();
  assert.equal(after[first.id]!.status, "closed");
  assert.equal(after[first.id]!.request!.retirement!.by, "auto");
  assert.equal(after[second.id]!.status, "gone");
  assert.deepEqual(f.calls().filter(c => c[1] === "close").map(c => c[2]), [first.paneId]);
  assert.equal(parent.callbacks.length, 1, "no extra callback");
});

test("an automatic close that may have been applied is uncertain and is never retried by later sweeps", { skip, timeout: 18_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [worker] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  writeOutcome(f, worker, [{ type: "text", text: "SAVED BEFORE SWEEP" }]);
  await acceptAll(f, parent, [worker]);
  ageAcceptance(f, t, [worker]);
  f.update(s => { s.failClose = true; });
  parent.wakeEvent(worker.paneId);
  const request = activeRequest((f.json(["status", worker.id]).workers as Worker[])[0]);
  assert.equal(request.retirement?.phase, "uncertain");
  assert.equal(request.retirement?.by, "auto");
  parent.wakeEvent(worker.paneId);
  assert.equal(f.calls().filter(c => c[1] === "close").length, 1);
  assert.match(f.invoke(["agents", "retire", worker.id, "--request", request.id], parent.ordinary, cli).stderr, /do not retry/);
  assert.equal(parent.agents(["report", worker.id]).retirement.phase, "uncertain");
  assert.equal(parent.agents(["report", worker.id]).result.reply, "SAVED BEFORE SWEEP");
});

test("the Pi inbox requests a sweep once an accepted result passes its quiet period", { skip, timeout: 15_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const scans = () => f.calls().filter(c => c[0] === "plugin" && c[1] === "action" && c[3] === "dev.herdgate.agents.inbox-scan").length;
  const { workers: [worker] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  writeOutcome(f, worker, [{ type: "text", text: "SWEEP ME" }]);
  await acceptAll(f, parent, [worker]);
  const baseline = scans();
  await delay(2300);
  assert.equal(scans(), baseline, "no sweep is requested during the quiet period");
  ageAcceptance(f, t, [worker]);
  await parent.until(() => scans() > baseline);
  assert.equal(f.calls().filter(c => c[1] === "close").length, 0, "the fake Herdr only records the scan request");
});

test("an uncertain delivery keeps the bounded reply readable in status and never blocks a later prompt", { skip }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [first] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  writeOutcome(f, first, [{ type: "text", text: "RECOVERABLE REPLY" }]);
  parent.wakeEvent(first.paneId);
  const store = registry(f, t);
  const [row] = store.inbox("term_parent");
  assert.ok(store.claimReturn(row));
  assert.ok(store.finishReturn(row.id, row.worker.request.id, "uncertain"));
  assert.equal(store.inbox("term_parent").length, 0, "an uncertain result is never offered again");
  assert.deepEqual(delivery(f, first.id), { phase: "uncertain", outcome: "reply", reply: "RECOVERABLE REPLY", truncated: false });
  assert.equal(parent.callbacks.length, 0);
  const { worker } = parent.agents(["send", first.id, "--brief-file", f.brief]) as { worker: Worker };
  assert.equal(activeRequest(worker).phase, "working");
  // A receiver that died holding the claim is recovered the same way.
  appendExchange(f, first, "SECOND REPLY");
  parent.wakeEvent(first.paneId);
  const [second] = store.inbox("term_parent");
  assert.ok(store.claimReturn(second));
  const claimed = store.get(second.id);
  assert.ok(store.observe(claimed, { ...claimed.worker, request: { ...claimed.worker.request,
    delivery: { ...claimed.worker.request.delivery, receiverPid: 2 ** 31 - 1 } } }));
  const recovered = store.get(second.id).worker.request.delivery;
  assert.equal(recovered.phase, "uncertain");
  assert.equal(recovered.result.reply, "SECOND REPLY");
});

test("an inbox that cannot start tells the delegating CLI why, instead of asking to reinstall", { skip }, async t => {
  const f = fixture(t);
  const piEnv = { ...f.env, HERDR_PLUGIN_ID: undefined, HERDR_PLUGIN_STATE_DIR: undefined, HERDR_PLUGIN_CONFIG_DIR: undefined,
    HG_TEST_SNAPSHOT: join(f.dir, "missing.json") } as NodeJS.ProcessEnv;
  f.update(s => s.agents.push({ ...s.panes[0], name: "parent", agent: "pi", agent_status: "idle", state_change_seq: 1,
    agent_session: { kind: "id", value: "parent-session", source: "herdr:pi", agent: "pi" } }));
  const handlers = new Map<string, InboxEventHandler>();
  inbox({ on: (name, handler) => handlers.set(name, handler), sendMessage: () => assert.fail("no delivery without a registry") }, { env: piEnv });
  await handlers.get("session_start")?.({}, { mode: "tui", isIdle: () => true, hasPendingMessages: () => false,
    sessionManager: { getSessionId: () => "parent-session", getSessionFile: () => join(f.dir, "parent-session.jsonl"), getBranch: () => [] } });
  assert.equal(piEnv.HERDGATE_AGENTS_INBOX === undefined, false, "the failure leaves a diagnostic marker");
  const ordinary = { ...f.env, HERDR_PLUGIN_ID: undefined, HERDR_PLUGIN_STATE_DIR: undefined, HERDR_PLUGIN_CONFIG_DIR: undefined,
    HERDGATE_AGENTS_INBOX: piEnv.HERDGATE_AGENTS_INBOX } as NodeJS.ProcessEnv;
  const refused = f.invoke(["agents", "start", "advisor", "--brief-file", f.brief], ordinary, cli);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /inbox could not start in this Pi conversation \(Herdr plugin list: command_failed\)/);
  assert.doesNotMatch(refused.stderr, /--with-pi/);
  assert.ok(!f.calls().some(c => c[1] === "split" || c[1] === "prompt"));
});

test("the inbox still delivers when directory change notifications never arrive", { skip, timeout: 12_000 }, async t => {
  const f = fixture(t);
  let watched = 0;
  const parent = testParent(f, t, { watch: (() => { watched++; return { on() {}, close() {} }; }) as unknown as typeof import("node:fs").watch });
  await parent.start();
  assert.equal(watched, 1, "the fake watcher replaced the real one");
  const { workers: [first] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  writeOutcome(f, first, [{ type: "text", text: "HEARTBEAT REPLY" }]);
  parent.wakeEvent(first.paneId);
  parent.settle();
  await parent.until(() => parent.callbacks.length === 1);
  assert.match(parent.callbacks[0].content, /HEARTBEAT REPLY/);
  assert.ok(parent.callbacks[0].content.includes(activeRequest(first).id));
  parent.settle();
  await parent.until(() => delivery(f, first.id).phase === "accepted");
});

test("native menu keeps the initiating pane even with non-decimal Herdr IDs", { skip }, t => {
  const f = fixture(t);
  f.update(s => { s.workspaces.push({ workspace_id: "wR" }); s.panes.push({ ...s.panes[0], pane_id: "wR:pEG", workspace_id: "wR", tab_id: "wR:tX" }); });
  const ordinary = { HERDR_PLUGIN_ID: undefined, HERDR_PLUGIN_STATE_DIR: undefined, HERDR_PLUGIN_CONFIG_DIR: undefined };
  const paneContext = { workspace_id: "wR", focused_pane_id: "wR:pEG", tab_id: "wR:tX" };
  const host = (source: string) => ({ HERDR_PLUGIN_ACTION_ID: "committee", HERDR_PLUGIN_CONTEXT_JSON: JSON.stringify({ ...paneContext, invocation_source: source }) });
  assert.match(f.invoke(["committee"], host("cli")).stderr, /keybinding in Herdr TUI/);
  assert.deepEqual(f.calls(), [], "a shell invocation of a Herdr action is not a TUI gesture");
  assert.equal(f.invoke(["committee"], host("keybinding")).status, 0);
  assert.deepEqual(f.calls().at(-1), ["plugin", "pane", "open", "--plugin", "dev.herdgate.agents", "--entrypoint", "control", "--env", "HG_AGENTS_MODE=committee", "--env", "HG_AGENTS_WORKSPACE=wR", "--env", "HG_AGENTS_PANE=wR:pEG", "--env", "HG_AGENTS_PARENT_TERMINAL=term_parent", "--env", "HG_AGENTS_PARENT_TAB=wR:tX"]);
  const [worker] = f.start("advisor");
  const result = f.json(["agents", "status"], ordinary, cli);
  assert.equal(result.workers[0].id, worker.id);
  assert.match(f.invoke(["agents", "status"], { ...ordinary, HG_TEST_DISABLED: "1" }, cli).stderr, /not linked and enabled/);
  assert.deepEqual(f.json(["status"], { HERDR_SOCKET_PATH: join(f.dir, "other.sock") }).workers, []);
  assert.match(f.invoke(["interrupt", worker.id], { HERDR_SOCKET_PATH: join(f.dir, "other.sock") }).stderr, /Unknown worker ID/);
});

test("a panel whose parent terminal changed cannot create a split in the current focused pane", { skip }, t => {
  const f = fixture(t);
  f.update(s => { s.panes[0].terminal_id = "term_replacement"; });
  const launch = f.invoke(["start", "advisor", "--brief-file", f.brief]);
  assert.equal(launch.status, 1);
  assert.match(launch.stderr, /opening Herdr pane moved or closed/);
  assert.ok(!f.calls().some(args => args[0] === "pane" && args[1] === "split"));
  assert.deepEqual(f.status(), []);
});

test("panel render: committee is one grouped block; single workers show the parent", () => {
  const held = { id: "d1e2f3a4-0000-4000-8000-000000000005", workflowId: "5a6b7c8d-0000-4000-8000-000000000005", mode: "advisor", role: "advisor", status: "idle", paneId: "w1:p9", parent: { paneId: "w1:p1" },
    request: { phase: "settled", delivery: { phase: "pending", outcome: "reply", waiting: "parent_session" as const } } };
  const waiting = renderStatus({ online: true, workers: [held] }).split("\n")[1];
  assert.match(waiting, /^ d1e2f3a4 5a6b7c8d advisor\s+idle\s+w1:p9 ← w1:p1 · settled \/ return pending \(parent_session\)$/);
  const lines = renderStatus({ online: true, workers: [
    { id: "3f2a91c1-0000-4000-8000-000000000001", workflowId: "9b7d01c2-0000-4000-8000-000000000001", mode: "committee", role: "rca", status: "working", paneId: "w1:p4", parent: { paneId: "w1:p1" }, request: { phase: "submitted" } },
    { id: "7c2b44e0-0000-4000-8000-000000000002", workflowId: "9b7d01c2-0000-4000-8000-000000000001", mode: "committee", role: "critic", status: "done", paneId: "w1:p5", request: { phase: "settled" } },
    { id: "c44e0a37-0000-4000-8000-000000000003", workflowId: "2a8f33d1-0000-4000-8000-000000000004", mode: "handoff", role: "handoff", status: "idle", paneId: "w1:p7", tabId: "w1:tZ", parent: { paneId: "w1:p1", tabId: "w1:t1" }, request: null },
  ] }).split("\n");
  assert.equal(lines.length, 5);
  assert.equal(lines[0], "Herdgate Agents — Herdr lifecycle (not task success)");
  assert.equal(lines[1], " 9b7d01c2 committee (2) ← w1:p1");
  assert.match(lines[2]!, /^   ↳ 3f2a91c1 rca\s+working\s+w1:p4 · submitted$/);
  assert.match(lines[3]!, /^   ↳ 7c2b44e0 critic\s+done\s+w1:p5 · settled$/);
  assert.match(lines[4]!, /^ c44e0a37 2a8f33d1 handoff\s+idle\s+w1:p7 @ w1:tZ ← w1:p1$/);
});

test("panel render: the automatic retire decision is shown as a time or a hold, never acted on", () => {
  const base = { id: "e1e2e3e4-0000-4000-8000-000000000001", workflowId: "f1f2f3f4-0000-4000-8000-000000000001", mode: "advisor", role: "advisor", status: "idle", paneId: "w1:p3", parent: { paneId: "w1:p1" } };
  const line = (autoRetire: AutoRetire) => renderStatus({ online: true, workers: [{ ...base, request: { phase: "settled", delivery: { phase: "accepted" }, autoRetire } }] }).split("\n")[1];
  assert.match(line({ dueAt: Date.now() + 10 * 60_000 }), / · settled \/ return accepted · auto-retire in 10m$/);
  assert.match(line({ dueAt: Date.now() + 10 * 60_000, skipped: "pane_focused" }), /auto-retire in 10m \(held: pane_focused\)$/);
  assert.match(line({ dueAt: Date.now() - 60_000, stopped: "pi_exited" }), /auto-retire in 1m \(stopped: pi_exited\)$/);
  assert.match(line({ waiting: "sibling_pending" }), / · settled \/ return accepted$/);
  assert.match(renderStatus({ online: true, workers: [{ ...base, request: { phase: "settled", autoRetire: { waiting: "keep" } } }] }).split("\n")[1]!, / · settled · keep open$/);
  assert.match(renderStatus({ online: true, workers: [{ ...base, request: { phase: "working", autoRetire: { waiting: "disabled" } } }] }).split("\n")[1]!, / · working · auto-retire off$/);
});

test("panel render: offline banner, empty session, and the row cap with its footer", () => {
  assert.equal(renderStatus({ online: true, workers: [] }),
    "Herdgate Agents — Herdr lifecycle (not task success)\n No managed agents in this session.");
  assert.equal(renderStatus({ online: false, workers: [] }).split("\n")[1], "Herdr unavailable; displayed rows are stale.");
  const workers = Array.from({ length: 10 }, (_, n) => ["rca", "critic"].map((role, i) => ({
    id: `aaaa000${n}${i + 1}-0000-4000-8000-00000000000${n}`,
    workflowId: `bbbb000${n}-0000-4000-8000-00000000000${n}`,
    mode: "committee", role, status: "working", paneId: `w1:p${n}`,
    request: { phase: "working", ...(n === 0 && i === 1 ? { interruptRequested: true } : {}) },
  }))).flat();
  const lines = renderStatus({ online: true, workers }).split("\n");
  assert.equal(lines.filter(l => /committee \(2\)/.test(l)).length, 9, "nine groups fit under the 18-worker cap");
  assert.ok(!lines.some(l => l.includes("bbbb0009")), "the tenth group is cut whole, never split");
  assert.equal(lines.at(-1), " … 2 older workers not shown");
  assert.match(lines[3]!, / · working \/ interrupt sent$/);
});
