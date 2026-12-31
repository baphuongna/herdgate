import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { appendFileSync, chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import test, { type TestContext } from "node:test";
import { renderStatus } from "../plugin/agents/server/panel.mjs";
import inbox, { type InboxEventHandler } from "../plugin/agents/server/pi-inbox.mjs";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";
import { annotateReport, readReport, writeReport } from "../plugin/agents/server/report.mjs";
import { beforePrompt, outcome, sessionDir, sessionModel } from "../plugin/agents/server/transcript.mjs";
import type { RequestTree, VerifyProof } from "../plugin/agents/server/verify-proof.mjs";

const root = join(import.meta.dirname, "..");
const entry = join(root, "plugin", "agents", "server", "index.mjs");
const testController = join(root, "test", "fixtures", "agents-controller.mjs");
const internalCommands = new Set(["start", "send", "focus", "interrupt", "keys", "close", "restore", "model", "resume"]);
const cli = join(root, "bin", "herdgate.mjs");
const skip = process.platform === "win32" && "CLI fixture uses a POSIX executable shim";
const WORKER_ID = "0f6d3f4e-6b1e-4a7e-9d5e-2f1f6f8e9a1b";
// The report file of a worker's current request, from the registry record.
const reportFileFor = (f: ReturnType<typeof fixture>, w: Worker) => join(f.state, "sessions", createHash("sha256").update(f.env.HERDR_SOCKET_PATH!).digest("hex"), "reports", w.id, `${activeRequest(w).id}.json`);

interface Rect { x: number; y: number; width: number; height: number }
interface Pane { pane_id: string; terminal_id: string; workspace_id: string; tab_id: string; cwd: string; rect: Rect; focused?: boolean }
interface Agent extends Pane { name: string; agent: string; agent_status: string; interactive_ready?: boolean; state_change_seq: number; completion_seq?: number; agent_session?: { kind: string; value: string; agent: string; source: string } }
interface Snapshot { workspaces: { workspace_id: string; label?: string; worktree?: { checkout_path: string; is_linked_worktree: boolean; repo_key: string } }[]; panes: Pane[]; agents: Agent[]; seq: number; area?: Rect; zoomed?: boolean; zoomedTab?: string; failLaunch?: "idle" | "busy"; holdLaunch?: boolean; failSnapshot?: boolean; snapshotCalls?: number; failSnapshotAfter?: number; failClose?: boolean; failPrompt?: "timeout" | "agent_blocked"; holdPrompt?: boolean }
interface Delivery { phase: string; outcome?: string; waiting?: "parent_session" | "parent_gone"; reply?: string; truncated?: boolean; acceptedAt?: number }
interface AutoRetire { dueAt?: number; waiting?: string; skipped?: string; stopped?: string }
interface Worktree { path: string; branch: string; base: string; commit: string; repoKey: string; repoCwd?: string; state?: "removed" | "kept"; reason?: string; ignored?: string[]; patch?: string; untracked?: string; cached?: string[]; cache?: string; setupCommand?: string; setup?: { command: string; ok: boolean; at: number }; restored?: { patch?: boolean; untracked?: boolean; reason?: string } }
interface Worker { id: string; workflowId: string; name: string; role: string; createdAt: number; paneId: string; tabId: string; workspaceId: string; terminalId: string; status: string; cwd: string; parent: { paneId: string; tabId: string; workspaceId?: string }; spaceId?: string; branch?: string; worktree?: Worktree; cleanup?: string; keep?: boolean; profile: { model?: string; thinking?: string }; log: Record<string, unknown>[]; request: { id: string; startedAt: number; phase: string; reportPath?: string; interruptRequested?: boolean; retirement?: { phase: string; by?: string; reason?: string; at?: number }; delivery?: Delivery; autoRetire?: AutoRetire; result?: { status: string; reply?: string; truncated?: boolean; replyPath?: string; error?: { class: string; message: string } }; outcome?: string; error?: { class: string; message: string; resetAt?: string }; model?: { model: string; thinking?: string }; transcriptPath?: string; progress?: { toolResults?: number; lastAssistantText?: string }; policy?: { text: string }; attachments?: { name: string; bytes: number }[]; evidence?: Evidence; tree?: RequestTree | null; verification?: VerifyProof | null; retry?: Record<string, unknown> & { phase: string; n: number; dueAt?: number } } | null; hold?: { mode: string; until?: number; at: number; by?: string; untilText?: string; expired?: boolean }; takesOver?: { id: string; name: string; at: number }; handedOff?: { to: string; at: number }; lastRequestId?: string;
  evidence?: Evidence }
type Evidence = { head: string | null; dirty: boolean; reportHash: string; path: string; exit: number | null; summary?: Record<string, number>; at: number; command: string };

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
  s.snapshotCalls = (s.snapshotCalls ?? 0) + 1; save();
  if (s.failSnapshot || (s.failSnapshotAfter !== undefined && s.snapshotCalls > s.failSnapshotAfter)) error('server_not_running');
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
} else if (group === 'pane' && op === 'current') {
  const pane = s.panes.find(p => p.pane_id === process.env.HERDR_PANE_ID);
  if (!pane) error('pane_not_found');
  send({pane});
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
  // The public CLI prints one line per worker; tests read its --json form unless they opt out.
  const invoke = (args: string[], extra: NodeJS.ProcessEnv = {}, file?: string) => {
    const full = file === cli && !args.includes("--json") && extra.HG_TEST_TEXT !== "1" ? [...args, "--json"] : args;
    const r = spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", file ?? (internalCommands.has(args[0] ?? "") ? testController : entry), ...full], { ...argv(args, extra), encoding: "utf8", timeout: 12_000 });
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

test("advisor starts one Pi in an Agents tab of the same workspace and sees its native working state without a receipt", { skip }, t => {
  const f = fixture(t);
  const workers = f.start("advisor");
  assert.equal(workers.length, 1);
  const [worker] = workers;
  assert.equal(worker.role, "advisor");
  assert.ok(!f.calls().some(args => args[0] === "pane" && args[1] === "split"), "one worker uses the new tab's root pane");
  assert.notEqual(worker.tabId, "w1:t1", "never in the caller's tab");
  assert.equal(worker.workspaceId, "w1", "same workspace as the caller");
  assert.equal(f.snapshotNow().panes.filter(p => p.tab_id === worker.tabId).length, 1, "use the new tab's root, not an extra shell");
  assert.deepEqual(f.snapshotNow().panes.filter(p => p.tab_id === "w1:t1").map(p => p.rect), [{ x: 0, y: 0, width: 118, height: 43 }], "the caller keeps its whole pane");
  assert.deepEqual(f.calls().filter(c => c[0] === "tab" && c[1] === "create").map(c => c.slice(2)), [["--workspace", "w1", "--cwd", f.dir, "--label", `Agents w1:p1 ${worker.workflowId.slice(0, 6)}`, "--no-focus"]]);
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

test("a new Committee divides the existing worker region in the Agents tab without touching the caller", { skip }, t => {
  const f = fixture(t);
  const before = f.snapshotNow().panes[0].rect;
  const [first] = f.start("advisor");
  const group = f.start("committee");
  const after = f.snapshotNow();
  assert.deepEqual(after.panes[0].rect, before);
  assert.equal(group.length, 2);
  assert.ok(group.every(worker => worker.tabId === first.tabId), "the whole workflow reuses the tracked Agents tab");
  assert.ok(after.panes.every(pane => pane.rect.width >= 40 && pane.rect.height >= 10));
  const splits = f.calls().filter(args => args[0] === "pane" && args[1] === "split");
  assert.equal(splits[0][3], first.paneId, "subdivide the owned region");
  assert.equal(splits[1][3], group.find(worker => worker.role === "rca")?.paneId, "keep Committee members together");
  const [handoff] = f.start("handoff");
  assert.equal(handoff.tabId, first.tabId);
  const full = f.snapshotNow().panes;
  assert.deepEqual(full[0].rect, before);
  assert.equal(f.snapshotNow().panes.filter(p => p.tab_id === "w1:t1").length, 1, "only the caller in its own tab");
  assert.equal(f.calls().filter(c => c[0] === "tab" && c[1] === "create").length, 1, "one Agents tab serves every workflow of this caller");
});

test("a cramped viewport rejects the whole workflow without a pane or a worker record; a zoomed caller stays zoomed and untouched", { skip }, t => {
  const f = fixture(t);
  const args = ["start", "committee", "--brief-file", f.brief];
  f.update(s => { s.panes[0].rect = s.area = { x: 0, y: 0, width: 66, height: 19 }; });
  assert.match(f.invoke(args).stderr, /No room for 2 subagent pane/);
  assert.deepEqual(f.status(), []);
  assert.ok(!f.calls().some(c => ["create", "split", "start", "prompt", "zoom", "close"].includes(c[1])));
  f.update(s => { s.panes[0].rect = s.area = { x: 0, y: 0, width: 200, height: 19 }; s.zoomed = true; });
  const [rca, critic] = f.start("committee");
  assert.equal(f.snapshotNow().zoomed, true, "the plugin never unzooms the caller");
  assert.ok([rca, critic].every(worker => worker.tabId !== "w1:t1"));
  assert.ok(!f.calls().some(c => c[0] === "pane" && c[1] === "split" && c[3] === "w1:p1"));
});

test("a crowded caller still gets one native Agents tab for a whole Committee, then reuses it without touching unrelated tabs", { skip }, t => {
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
  assert.equal(third.tabId, rca.tabId, "a later CLI process reuses the tracked Agents tab");
  assert.deepEqual(f.snapshotNow().panes.filter(p => untouched.some(base => base.pane_id === p.pane_id)), untouched);
  const creates = f.calls().filter(c => c[0] === "tab" && c[1] === "create");
  assert.equal(creates.length, 1);
  assert.ok(creates[0].includes("--workspace") && creates[0].includes("w1") && creates[0].includes("--no-focus"));
});

test("a resize that makes the existing Agents tab too small leads to a fresh tab", { skip }, t => {
  const f = fixture(t);
  const [worker] = f.start("advisor");
  f.update(s => {
    s.area = { x: 0, y: 0, width: 98, height: 43 };
    s.panes[0].rect.width = 59;
    const old = s.panes.find(p => p.pane_id === worker.paneId)!;
    Object.assign(old.rect, { x: 59, width: 39 });
  });
  const origin = f.snapshotNow().panes.filter(p => p.tab_id === worker.tabId);
  const [next] = f.start("advisor");
  assert.notEqual(next.tabId, worker.tabId);
  assert.notEqual(next.tabId, "w1:t1", "never back into the caller's tab");
  assert.deepEqual(f.snapshotNow().panes.filter(p => p.tab_id === worker.tabId), origin);
});

test("an exited worker with a retained terminal keeps its region and is not subdivided or put in the caller's tab", { skip }, t => {
  const f = fixture(t);
  const [first] = f.start("advisor");
  f.update(s => { s.agents = []; }); // Pi exited, but its terminal is still open as a shell.
  const origin = f.snapshotNow().panes.filter(p => p.tab_id === first.tabId);
  const [second] = f.start("advisor");
  assert.ok(![first.tabId, "w1:t1"].includes(second.tabId));
  assert.deepEqual(f.snapshotNow().panes.filter(p => p.tab_id === first.tabId), origin);
});

test("placement skips zoomed or mixed-use Agents tabs instead of taking them over", { skip }, t => {
  const f = fixture(t);
  f.update(s => { s.panes[0].rect.width = 30; });
  const [first] = f.start("advisor");
  f.update(s => { s.zoomedTab = first.tabId; });
  const [second] = f.start("advisor");
  assert.notEqual(second.tabId, first.tabId);
  f.update(s => {
    const pane = s.panes.find(p => p.pane_id === second.paneId)!;
    s.panes.push({ ...pane, pane_id: "w1:pY", terminal_id: "unmanaged_in_agents_tab" });
  });
  const untouched = f.snapshotNow().panes;
  const [third] = f.start("advisor");
  assert.ok(![first.tabId, second.tabId].includes(third.tabId));
  assert.equal(f.snapshotNow().zoomedTab, first.tabId);
  assert.deepEqual(f.snapshotNow().panes.filter(p => p.tab_id !== third.tabId), untouched);
});

test("a failed launch in a fresh Agents tab closes only its verified idle root and does not try another tab", { skip }, t => {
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

test("two controllers cannot place workers for the same parent concurrently", { skip, timeout: 12_000 }, async t => {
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
  assert.match(second.stderr, /worker capacity is being reserved by another operation/);
  assert.deepEqual(await exited, [0, null]);
  assert.equal(f.calls().filter(c => c[0] === "tab" && c[1] === "create").length, 1, "the held placement opened exactly one Agents tab");
  assert.ok(!f.calls().some(c => c[0] === "pane" && c[1] === "split"));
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

  // A4b: the outage notice names why everywhere it is shown — `results` keeps the reason beside `online`, and the
  // text of `ls`, `status` and `results` (the public CLI) opens with it; it used to say only "Herdr unavailable".
  // The public CLI finds the calling pane first (one snapshot) and reads the workers second; Herdr dying in between is the
  // window in which these commands answer from the record instead of failing: the fake lets exactly the second read fail.
  f.update(s => { s.failSnapshot = false; s.failSnapshotAfter = 1; s.snapshotCalls = 0; });
  const ordinary = { HERDR_PLUGIN_ID: undefined, HERDR_PLUGIN_CONFIG_DIR: undefined, HERDR_PLUGIN_STATE_DIR: undefined } as NodeJS.ProcessEnv;
  const polled = f.invoke(["agents", "results", "--all"], ordinary, cli);
  assert.equal(polled.status, 1, "an offline poll is a refusal, not an empty answer");
  assert.equal(polled.stderr, "", "a dead Herdr after the caller lookup is an answer, not an error");
  const results = JSON.parse(polled.stdout);
  assert.equal(results.online, false);
  assert.ok(offline.errorDetail, "a failed read names why");
  assert.equal(results.reason, offline.reason);
  assert.equal(results.errorDetail, offline.errorDetail);
  for (const command of ["ls", "status", "results"]) {
    f.update(s => { s.snapshotCalls = 0; });
    const shown = f.invoke(["agents", command], { ...ordinary, HG_TEST_TEXT: "1" }, cli);
    assert.equal(shown.status, 1, `${command} offline is a refusal`);
    assert.ok(shown.stdout.split("\n")[0]!.startsWith(`Herdr unavailable (${offline.errorDetail}); showing stale records.`), `${command}: ${shown.stdout.split("\n")[0]}`);
  }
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
  assert.match(prompts()[1].at(-1)!, /Challenge the brief/);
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
  assert.deepEqual(worker.worktree, { path: worker.cwd, branch: "handoff/topic", base: "main", commit, repoKey: join(f.dir, ".git"), repoCwd: f.dir });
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

test("a worker pane never starts workers, and Herdr-wide capacity and memory refuse before any pane", { skip, timeout: 15_000 }, t => {
  const f = fixture(t);
  const [worker] = f.start("advisor");
  const fromWorker = f.invoke(["start", "committee", "--brief-file", f.brief], { HERDR_PANE_ID: worker.paneId });
  assert.equal(fromWorker.status, 1);
  assert.match(fromWorker.stderr, /worker does not start workers/i);
  assert.equal(f.status().length, 1, "the refused call made no worker records");
  assert.equal(f.snapshotNow().panes.filter((p: { pane_id: string }) => p.pane_id === worker.paneId).length, 1, "the worker pane is untouched");

  const low = f.invoke(["start", "advisor", "--brief-file", f.brief], { HG_TEST_MEM_AVAILABLE_KB: "65536" });
  assert.equal(low.status, 1);
  assert.match(low.stderr, /64 MiB of memory is available.*no new pane was created/i);
  assert.equal(f.status().length, 1);
  assert.equal(f.json(["start", "advisor", "--brief-file", f.brief], { HG_TEST_MEM_AVAILABLE_KB: "2097152" }).workers.length, 1, "2 GiB available starts one more");

  writeFileSync(join(f.config, "agents.json"), '{"v":1,"profiles":{},"autoRetireMinutes":0,"maxWorkerPanes":2}\n');
  const capped = f.invoke(["start", "advisor", "--brief-file", f.brief]);
  assert.equal(capped.status, 1);
  assert.match(capped.stderr, /Worker pane limit for this Herdr: 2\/2, need 1/i);
  assert.equal(f.status().length, 2, "the refused call made no worker records");
  writeFileSync(join(f.config, "agents.json"), '{"v":1,"profiles":{},"maxWorkerPanes":0}\n');
  assert.match(f.invoke(["start", "advisor", "--brief-file", f.brief]).stderr, /maxWorkerPanes from 1 to 64/);
});

test("a worker starts with the thinking level its launch names; an unknown level creates nothing", { skip, timeout: 15_000 }, async t => {
  const f = fixture(t);
  const started = f.json(["start", "handoff", "--brief-file", f.brief, "--model", "zai/glm-5.4", "--thinking", "max"]);
  const [worker] = started.workers;
  assert.deepEqual({ model: registry(f, t).get(worker.id).worker.profile.model, thinking: registry(f, t).get(worker.id).worker.profile.thinking }, { model: "zai/glm-5.4", thinking: "max" }, "the record carries both for this launch");
  const refused = f.invoke(["start", "handoff", "--brief-file", f.brief, "--thinking", "turbo"]);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /thinking level/);
  assert.equal(f.status().length, 1, "the refused call made no worker record");
  assert.match(f.invoke(["start", "handoff", "--brief-file", f.brief, "--model", "nope"]).stderr, /provider\/model-id/);
});

test("model and resume move a worker that hit a rate limit to the next model on the same Pi conversation", { skip, timeout: 15_000 }, async t => {
  const f = fixture(t);
  const [worker] = f.start("advisor");
  const ordinary = { ...f.env, HERDR_PLUGIN_ID: undefined, HERDR_PLUGIN_STATE_DIR: undefined, HERDR_PLUGIN_CONFIG_DIR: undefined } as NodeJS.ProcessEnv;
  const call = (args: string[]) => f.invoke(["agents", ...args], ordinary, cli);
  assert.equal(call(["model", worker.id, "--model", "nope"]).status, 1, "a bare model name is refused");
  assert.match(call(["model", worker.id, "--model", "nope"]).stderr, /provider\/model-id/);
  assert.match(call(["model", worker.id, "--model", "zai/glm-5.3", "--thinking", "turbo"]).stderr, /thinking level/);
  assert.equal(registry(f, t).get(worker.id).worker.profile.model, undefined, "a refused call changes nothing");
  assert.match(call(["model", worker.id, "--model", "zai/glm-5.3"]).stderr, /still open/, "an open worker is not re-targeted behind the parent's back");
  assert.match(call(["resume", worker.id, "--model", "zai/glm-5.3"]).stderr, /still live/, "nothing to resume while it runs");

  // The provider ends the request on a cap; the record and the transcript stay.
  writeOutcome(f, worker, null);
  f.invoke(["event"], { HERDR_PLUGIN_EVENT: "pane.agent_status_changed", HERDR_PLUGIN_EVENT_JSON: JSON.stringify({ data: { pane_id: worker.paneId } }) });
  f.update(s => { s.panes = s.panes.filter(p => p.pane_id !== worker.paneId); s.agents = s.agents.filter(a => a.name !== worker.name); });
  assert.equal(f.invoke(["status", worker.id]).status, 0);
  assert.equal(registry(f, t).get(worker.id).worker.request.result.status, "provider_error");
  // A worker that answered normally is not re-targeted: its result stands as
  // evidence, and a cheaper model would answer a different question.
  const [answered] = f.start("advisor");
  writeOutcome(f, answered, [{ type: "text", text: "FINDINGS answered" }]);
  f.invoke(["event"], { HERDR_PLUGIN_EVENT: "pane.agent_status_changed", HERDR_PLUGIN_EVENT_JSON: JSON.stringify({ data: { pane_id: answered.paneId } }) });
  f.update(s => { s.panes = s.panes.filter(p => p.pane_id !== answered.paneId); s.agents = s.agents.filter(a => a.name !== answered.name); });
  assert.match(call(["model", answered.id, "--model", "chiase/deepseek-v4.1-flash"]).stderr, /ended on a provider error/);
  const again = call(["resume", answered.id]);
  assert.match(again.stderr, /already answered/, `continue is for unfinished work; an answered worker needs a brief: ${again.stderr}`);
  assert.equal(f.calls().filter(c => c[1] === "start").length, 2, "nothing opened for it");

  // The model is recorded first, the replacement pane starts after, so a crash
  // in between leaves the intent visible in the record.
  const remodelled = call(["model", worker.id, "--model", "chiase/deepseek-v4.1-flash"]);
  assert.equal(remodelled.status, 0, remodelled.stderr || remodelled.stdout);
  const changed = registry(f, t).get(worker.id).worker;
  assert.equal(changed.profile.model, "chiase/deepseek-v4.1-flash", "the recorded profile carries the next model in the chain");
  assert.ok(changed.profile.profileChangedAt, "the change is dated, so the report says which model answered");

  const resumed = call(["resume", worker.id]);
  assert.equal(resumed.status, 0, resumed.stderr || resumed.stdout);
  const started = f.calls().filter(c => c[1] === "start").at(-1)!;
  assert.ok(started.includes("chiase/deepseek-v4.1-flash"), "the replacement pane runs the newly recorded model");
  assert.ok(started.includes("--session") && started.includes("--session-dir"), "and the same saved Pi conversation");
  assert.match(String(f.calls().filter(c => c[1] === "prompt").at(-1)![3]), /Continue the work you had before this worker stopped/, "a resume without a brief asks to continue, not to start over");
  const after = registry(f, t).get(worker.id).worker;
  assert.equal(after.id, worker.id, "the same worker record continues");
  assert.equal(after.profile.model, "chiase/deepseek-v4.1-flash");

  // The other order: one call changes the model and resumes.
  const [capped] = f.start("advisor");
  writeOutcome(f, capped, null);
  f.invoke(["event"], { HERDR_PLUGIN_EVENT: "pane.agent_status_changed", HERDR_PLUGIN_EVENT_JSON: JSON.stringify({ data: { pane_id: capped.paneId } }) });
  f.update(s => { s.panes = s.panes.filter(p => p.pane_id !== capped.paneId); s.agents = s.agents.filter(a => a.name !== capped.name); });
  // With the brief inline, as the usage reads (`only(1)` refused it until 2026-12-16).
  const direct = call(["resume", capped.id, "--model", "zai/glm-5.3-flash", "--thinking", "max", "Pick up the parser part."]);
  assert.equal(direct.status, 0, direct.stderr || direct.stdout);
  assert.match(String(f.calls().filter(c => c[1] === "prompt").at(-1)![3]), /Pick up the parser part\./, "the inline brief is the prompt");
  const directStart = f.calls().filter(c => c[1] === "start").at(-1)!;
  assert.ok(directStart.includes("zai/glm-5.3-flash"), "resume takes the model it is given");
  assert.ok(directStart.includes("--thinking") && directStart.includes("max"), "and the thinking level");
  const directRecord = registry(f, t).get(capped.id).worker;
  assert.equal(directRecord.profile.model, "zai/glm-5.3-flash");
  assert.equal(directRecord.profile.thinking, "max");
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
  const worktree = { path: checkout, branch: "review/main", base: "main", commit, repoKey: join(f.dir, ".git"), repoCwd: f.dir };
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
  writeFileSync(join(worker.cwd, "uncommitted.txt"), "keeps the checkout on disk\n");
  f.json(["close", worker.id, "--yes"]);
  const saved = f.json(["status", worker.id]).workers[0].worktree as Worktree;
  assert.equal(saved.state, "removed", "an explicit --yes removes the checkout once its uncommitted work is saved");
  assert.ok(saved.untracked, "the untracked file is a tarball beside the reports, not a lost file");
  f.json(["restore", worker.id]);
  assert.equal(readFileSync(join(worker.cwd, "uncommitted.txt"), "utf8"), "keeps the checkout on disk\n", "the file comes back with the checkout");
  assert.equal(f.calls().filter(c => c[0] === "agent" && c[1] === "start").length, 3, "each restore relaunches the worker once, without a prompt");
  // A kept checkout whose branch moved under the saved work is not reopened on a guess.
  f.git("-C", worker.cwd, "switch", "-qc", "task/other");
  // (closed behind the plugin's back, as an auto-retire or an older version left it)
  const store = registry(f, t);
  const row = store.get(worker.id);
  store.observe(row, { ...row.worker, status: "closed" });
  f.update(s => { s.panes = s.panes.filter(p => p.pane_id !== worker.paneId); s.agents = s.agents.filter(a => a.pane_id !== worker.paneId); });
  assert.equal(f.json(["close", worker.id]).changed, true);
  assert.equal(store.get(worker.id).worker.worktree.state, "kept", "a plain close never deletes uncommitted work");
  const refused = f.invoke(["restore", worker.id]);
  assert.equal(refused.status, 1);
  assert.equal(JSON.parse(refused.stdout).worker.error, "worktree_identity_changed");
  assert.equal(f.calls().filter(c => c[0] === "agent" && c[1] === "start").length, 3, "the refused restore launched nothing");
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
  assert.notEqual(restored.tabId, "w1:t1", "restore never cuts the caller's tab");
  assert.ok(!f.calls().some(c => c[0] === "pane" && c[1] === "split"));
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

test("an agent launches a worker in an Agents tab from its inherited Herdr pane without opening the dashboard", { skip }, t => {
  const f = fixture(t);
  const ordinary = { HERDR_PLUGIN_ID: undefined, HERDR_PLUGIN_STATE_DIR: undefined, HERDR_PLUGIN_CONFIG_DIR: undefined };
  const args = ["agents", "start", "advisor", "--model", "zai/glm-5.3-flash", "--brief-file", f.brief];
  assert.match(f.invoke(args, { ...ordinary, HERDR_PANE_ID: undefined }, cli).stderr, /inside.*Herdr/);
  assert.deepEqual(f.calls(), []);
  const out = f.json(args, ordinary, cli);
  assert.equal(out.workers.length, 1);
  assert.equal(out.workers[0].parent.paneId, "w1:p1");
  assert.equal(out.workers[0].profile.model, "zai/glm-5.3-flash");
  assert.ok(f.calls().some(args => args[0] === "tab" && args[1] === "create"), "the worker opens in an Agents tab, never by splitting the caller");
  assert.notEqual(out.workers[0].tabId, "w1:t1");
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

test("the agent CLI is one short surface: inline or stdin briefs, one line per worker, its own worker list and short IDs", { skip }, t => {
  const f = fixture(t);
  const env = { ...f.env, HERDR_PLUGIN_ID: undefined, HERDR_PLUGIN_STATE_DIR: undefined, HERDR_PLUGIN_CONFIG_DIR: undefined, HG_TEST_TEXT: "1" } as NodeJS.ProcessEnv;
  const run = (args: string[], input?: string) => {
    const r = spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", cli, "agents", ...args], { cwd: f.dir, env, encoding: "utf8", input, timeout: 12_000 });
    assert.ifError(r.error);
    return r;
  };
  const out = run(["advisor", "Brief một dòng."]);
  assert.equal(out.status, 0, out.stderr);
  const [header, row] = out.stdout.trim().split("\n");
  assert.match(header, /^workflow [0-9a-f]{8} ok$/);
  assert.match(row, /^([0-9a-f]{8}) advisor\s+working\s+[\w:]+\/[\w:]+ · working$/);
  assert.doesNotMatch(out.stdout, /["{}]/);
  const id = row!.slice(0, 8);
  const piped = run(["handoff", "-"], "Dòng một\nDòng hai.\n");
  assert.equal(piped.status, 0, piped.stderr);
  assert.match(piped.stdout, /^workflow [0-9a-f]{8} ok\n[0-9a-f]{8} handoff\s+working\s/);
  assert.match(run(["ls"]).stdout, /^2 open workers\n/);
  assert.equal(run(["ls"]).stdout.trim().split("\n").length, 3);
  const detail = run(["status", id]).stdout;
  assert.match(detail, new RegExp(`^${id} advisor\\s+working\\s+\\S+ · working\\n   workflow [0-9a-f-]{36} · request [0-9a-f-]{36}\\n   report \\S+/reports/[0-9a-f-]{36}/[0-9a-f-]{36}\\.json\\n?$`), `the detail prints the full IDs and the report for report --request: ${JSON.stringify(detail)}`);
  assert.match(run(["read", id.slice(0, 4)]).stdout, /fixture terminal text/, "a unique four-character ID prefix addresses the worker");
  assert.equal(run(["advisor", "--json", "Json brief."]).stdout.trim().startsWith("{"), true, "--json keeps the full record");
  assert.match(run(["committee", "--bogus"]).stderr, /Unknown option/, "an unknown flag is refused before any pane is created");
  assert.equal(f.status().length, 3);
  { const d = run(["read", "ffffffff"]); assert.match(d.stderr, /Unknown worker ID/, JSON.stringify(d.stderr)); }
  assert.equal(run(["read", "ff"]).stderr.includes("at least its first four characters"), true);
});

test("the agent closes its own worker: an idle one directly, a busy or replaced one only with --yes; a leftover shell frees its slot", { skip }, t => {
  const f = fixture(t);
  const env = { ...f.env, HERDR_PLUGIN_ID: undefined, HERDR_PLUGIN_STATE_DIR: undefined, HERDR_PLUGIN_CONFIG_DIR: undefined, HG_TEST_TEXT: "1" } as NodeJS.ProcessEnv;
  const run = (args: string[]) => {
    const r = spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", cli, "agents", ...args], { cwd: f.dir, env, encoding: "utf8", timeout: 12_000 });
    assert.ifError(r.error);
    return r;
  };
  const [worker] = f.start("advisor");
  assert.match(run(["close", worker.id]).stderr, /The worker is busy; use close <id> yes to confirm/);
  assert.ok(f.snapshotNow().panes.some(p => p.pane_id === worker.paneId), "a busy worker survives a plain close");
  f.update(s => Object.assign(s.agents[0], { agent_status: "idle", completion_seq: s.agents[0].state_change_seq }));
  assert.equal(run(["close", worker.id]).status, 0);
  assert.match(run(["close", worker.id]).stdout, new RegExp(`^${worker.id.slice(0, 8)} advisor\\s+closed\\s`));
  assert.equal(run(["close", worker.id]).status, 0, "closing an already closed worker is harmless");
  const [leftover] = f.start("handoff");
  f.update(s => { s.agents = []; }); // Pi exited; its shell still holds the pane and the parent's slot.
  const listed = run(["ls", "-a"]);
  assert.match(listed.stdout, new RegExp(`${leftover.id.slice(0, 8)} handoff\\s+exited\\s`), listed.stdout + listed.stderr);
  assert.match(run(["close", leftover.id]).stderr, /no longer runs the verified worker Pi; use close <id> yes to confirm/);
  assert.ok(f.snapshotNow().panes.some(p => p.pane_id === leftover.paneId));
  f.update(s => { s.failLaunch = "busy"; }); // Something other than the shell is now the foreground process.
  assert.match(run(["close", leftover.id, "--yes"]).stderr, /in use by another process; close it from Herdr directly/);
  assert.ok(f.snapshotNow().panes.some(p => p.pane_id === leftover.paneId), "--yes never closes a terminal somebody is using");
  f.update(s => { delete s.failLaunch; });
  assert.equal(run(["close", leftover.id, "--yes"]).status, 0);
  assert.ok(!f.snapshotNow().panes.some(p => p.pane_id === leftover.paneId), "--yes closes the recorded pane only");
  assert.match(run(["ls"]).stdout, /^0 open workers\n$/, "ls hides closed workers");
  assert.match(run(["ls", "-a"]).stdout, /2 records/, "-a keeps the history");
  assert.deepEqual(f.snapshotNow().panes.map(p => p.pane_id), ["w1:p1"], "the calling pane is untouched");
  const [again] = f.start("advisor");
  assert.ok(again.id, "the freed slot is reusable");
  assert.match(run(["close", "w1:p1", "--yes"]).stderr, /Use a worker ID/, "a pane ID is never a worker ID");
  f.update(s => { s.panes[0].terminal_id = "term_replacement"; });
  assert.match(run(["close", again.id, "--yes"]).stderr, /not a subagent of this Herdr terminal/, "another terminal's pane cannot close it");
});

test("every short workflow command routes its results back to the calling Pi conversation", { skip, timeout: 15_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  for (const [mode, count] of [["advisor", 1], ["committee", 2], ["handoff", 1]] as const) {
    const { workers } = parent.agents([mode, "Inline brief."]) as { workers: Worker[] };
    assert.equal(workers.length, count);
    for (const w of workers) assert.deepEqual(delivery(f, w.id), { phase: "pending" }, `${mode} binds its result to this conversation`);
  }
  assert.equal(parent.agents(["ls", "--json"]).workers.length, 4);
  assert.equal((parent.agents(["ls", "--json"]).workers as Worker[]).every(w => w.request!.delivery?.phase === "pending"), true);
});

test("a Pi parent whose session Herdr does not report cannot start a worker without a result route", { skip }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  f.update(s => { s.agents = []; }); // Herdr no longer shows the Pi session in the calling pane.
  for (const args of [["advisor", "Inline brief."], ["committee", "--brief-file", f.brief], ["handoff", "-"]]) {
    const refused = f.invoke(["agents", ...args], { ...parent.ordinary, HG_TEST_TEXT: "1" }, cli);
    assert.equal(refused.status, 1, args.join(" "));
    assert.match(refused.stderr, /identified Pi session in the calling pane.*no prompt was sent/);
  }
  assert.ok(!f.calls().some(c => ["create", "split", "start", "prompt"].includes(c[1])), "refused before any pane existed");
  assert.deepEqual(f.status(), []);
});

test("a Claude pane is a caller like a plain shell: its workers start for the human to watch, not refused for a Pi route", { skip }, async t => {
  const f = fixture(t);
  f.update(s => s.agents.push({ ...s.panes[0], name: "claude", agent: "claude", agent_status: "working", state_change_seq: 1 }));
  const ordinary = { ...f.env, HERDR_PLUGIN_ID: undefined, HERDR_PLUGIN_STATE_DIR: undefined, HERDR_PLUGIN_CONFIG_DIR: undefined } as NodeJS.ProcessEnv;
  const started = f.invoke(["agents", "handoff", "Inline brief."], { ...ordinary, HG_TEST_TEXT: "1" }, cli);
  assert.equal(started.status, 0, started.stderr);
  assert.doesNotMatch(started.stderr, /identified Pi session/);
  assert.equal(f.status().length, 1);
});

test("the same Pi conversation resumed in a new terminal keeps control of the workers it started", { skip, timeout: 15_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [worker] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  // The operator closes the old pane and resumes the same conversation elsewhere.
  f.update(s => { s.panes[0].terminal_id = "term_new"; s.agents[0].terminal_id = "term_new"; });
  await parent.start();
  assert.deepEqual((parent.agents(["ls"]).workers as Worker[]).map(w => w.id), [worker.id], "the conversation, not the terminal, owns the worker");
  writeOutcome(f, worker, [{ type: "text", text: "ADOPTED REPLY" }]);
  parent.wakeEvent(worker.paneId);
  parent.settle();
  await parent.until(() => delivery(f, worker.id).phase === "accepted");
  const retired = parent.agents(["retire", worker.id]) as { changed: boolean };
  assert.equal(retired.changed, true);
  // A different conversation in that terminal is a stranger to the worker.
  await parent.start("someone-else");
  assert.deepEqual(parent.agents(["ls"]).workers, []);
  assert.match(f.invoke(["agents", "status", worker.id], parent.ordinary, cli).stderr, /not a subagent of this Herdr terminal/);
});

test("an idle worker whose parent terminal is gone is retired automatically after its quiet period, with or without a delivered result", { skip, timeout: 18_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [routed] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  writeOutcome(f, routed, [{ type: "text", text: "ORPHAN REPLY" }]);
  parent.wakeEvent(routed.paneId);
  parent.settle();
  await parent.until(() => delivery(f, routed.id).phase === "accepted");
  await parent.start("replacement");
  const [unrouted] = f.start("advisor"); // Started for a human to watch, like the dashboard does.
  writeOutcome(f, unrouted, [{ type: "text", text: "UNROUTED REPLY" }]);
  f.update(s => { const a = s.agents.find(a => a.name === unrouted.name)!; Object.assign(a, { agent_status: "idle", state_change_seq: a.state_change_seq + 1, completion_seq: a.state_change_seq + 1 }); });
  const event = (pane: string) => f.invoke(["event"], { HERDR_PLUGIN_EVENT: "pane.agent_status_changed", HERDR_PLUGIN_EVENT_JSON: JSON.stringify({ data: { pane_id: pane } }) });
  assert.equal(event(unrouted.paneId).status, 0, "Herdr reports the idle transition");
  assert.equal(registry(f, t).get(unrouted.id).worker.request.phase, "settled");
  // The parent terminal disappears: nobody can read these workers any more.
  f.update(s => { s.panes = s.panes.filter(p => p.pane_id !== "w1:p1"); s.agents = s.agents.filter(a => a.name !== "parent"); });
  const sweep = () => event(routed.paneId);
  assert.equal(sweep().status, 0);
  assert.ok(f.snapshotNow().panes.some(p => p.pane_id === routed.paneId), "not before the quiet period");
  ageAcceptance(f, t, [routed]);
  const store = registry(f, t);
  const row = store.get(unrouted.id);
  store.observe(row, { ...row.worker, request: { ...row.worker.request!, at: Date.now() - 4 * 60_000 } });
  assert.equal(sweep().status, 0);
  assert.ok(!f.snapshotNow().panes.some(p => p.pane_id === routed.paneId), "the delivered orphan pane is closed");
  assert.ok(!f.snapshotNow().panes.some(p => p.pane_id === unrouted.paneId), "the undelivered orphan pane is closed too");
  for (const id of [routed.id, unrouted.id]) {
    const { worker } = store.get(id);
    assert.equal(worker.status, "closed");
    assert.deepEqual(worker.request.retirement, { phase: "closed", by: "auto", at: worker.request.retirement.at });
    assert.ok(existsSync(worker.request.reportPath), "evidence survives the orphan cleanup");
  }
  assert.equal(f.calls().filter(c => c[1] === "close").length, 2);
});

test("a Herdr server restart that re-creates terminal IDs neither loses the workers nor counts the parent as gone", { skip, timeout: 18_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [replied, interrupted] } = parent.agents(["start", "committee", "--brief-file", f.brief]) as { workers: Worker[] };
  writeOutcome(f, replied, [{ type: "text", text: "REPLY BEFORE RESTART" }]);
  // The second member was aborted by the restart: its transcript ends on an aborted answer.
  const launch = f.calls().find(c => c[1] === "start" && c.includes(interrupted.id))!;
  const sent = f.calls().find(c => c[1] === "prompt" && c[2] === interrupted.name)!;
  writeFileSync(join(launch[launch.indexOf("--session-dir") + 1], `fixture_${interrupted.id}.jsonl`), [
    { type: "session", version: 3, id: interrupted.id },
    { type: "message", id: "u", parentId: null, message: { role: "user", content: sent[3] } },
    { type: "message", id: "a", parentId: "u", message: { role: "assistant", stopReason: "aborted", content: [] } },
  ].map(row => JSON.stringify(row)).join("\n") + "\n");
  f.update(s => Object.assign(s.agents.find(a => a.name === interrupted.name)!, { agent_status: "idle", state_change_seq: 3, completion_seq: 3 }));
  await acceptAll(f, parent, [replied, interrupted]);
  assert.equal(registry(f, t).get(interrupted.id).worker.request.result.status, "interrupted");
  // Herdr restarts: every terminal ID is new while the panes and the Pi
  // conversations are the same; a relaunched Pi counts its state from zero.
  f.update(s => {
    for (const p of s.panes) p.terminal_id = `term2_${p.terminal_id}`;
    for (const a of s.agents) { a.terminal_id = `term2_${a.terminal_id}`; if (a.name !== "parent") a.state_change_seq = 2; }
  });
  const event = (pane: string) => f.invoke(["event"], { HERDR_PLUGIN_EVENT: "pane.agent_status_changed", HERDR_PLUGIN_EVENT_JSON: JSON.stringify({ data: { pane_id: pane } }) });
  assert.equal(event(replied.paneId).status, 0);
  const seen = (parent.agents(["ls", "--json"]).workers as Worker[]);
  assert.deepEqual(seen.map(w => [w.id, w.status]).sort(), [[replied.id, "idle"], [interrupted.id, "idle"]].sort(), "found again by pane ID and Pi conversation, not gone, still the parent's own");
  assert.notEqual(registry(f, t).get(replied.id).worker.terminalId, replied.terminalId, "the record adopts the new terminal");
  ageAcceptance(f, t, [replied, interrupted]);
  assert.equal(event(replied.paneId).status, 0);
  assert.ok(f.snapshotNow().panes.some(p => p.pane_id === replied.paneId), "a reply whose Pi was relaunched is left to a person");
  assert.ok(!f.snapshotNow().panes.some(p => p.pane_id === interrupted.paneId), "an accepted interrupted worker is retired once its Pi is idle");
  const store = registry(f, t);
  assert.equal(store.get(replied.id).worker.request.autoRetire.stopped, "request_changed");
  assert.equal(store.get(interrupted.id).worker.request.retirement.by, "auto");
  assert.equal(store.get(interrupted.id).worker.request.retirement.phase, "closed");
  assert.equal((parent.agents(["close", replied.id, "--json"]) as { changed: boolean }).changed, true, "the parent still closes its own worker after the restart");
  assert.equal(f.calls().filter(c => c[1] === "close").length, 2);
});

test("closing a worker also removes its clean worktree; a dirty checkout is kept, stays listed, and goes only with close --yes", { skip, timeout: 15_000 }, async t => {
  const f = fixture(t);
  f.repo();
  const [clean] = f.start("handoff", "--worktree", "task/clean");
  const [dirty] = f.start("handoff", "--worktree", "task/dirty");
  const [legacy] = f.start("handoff", "--worktree", "task/legacy");
  writeOutcome(f, clean, [{ type: "text", text: "CANDIDATE done in the worktree" }]); // also leaves a saved Pi conversation to restore
  // Git treats ignored files as nothing: they go with a "clean" checkout, so the record must name them.
  mkdirSync(join(clean.cwd, "node_modules", "pkg"), { recursive: true });
  writeFileSync(join(clean.cwd, "node_modules", "pkg", "i.js"), "");
  mkdirSync(join(f.dir, ".git", "info"), { recursive: true });
  appendFileSync(join(f.dir, ".git", "info", "exclude"), "node_modules/\n");
  for (const w of [clean, dirty, legacy]) {
    assert.ok(existsSync(w.cwd), "the checkout exists while the worker runs");
    f.update(s => Object.assign(s.agents.find(a => a.name === w.name)!, { agent_status: "idle", state_change_seq: 3, completion_seq: 3 }));
  }
  writeFileSync(join(dirty.cwd, "uncommitted.txt"), "work in progress\n");
  const ordinary = { ...f.env, HERDR_PLUGIN_ID: undefined, HERDR_PLUGIN_STATE_DIR: undefined, HERDR_PLUGIN_CONFIG_DIR: undefined } as NodeJS.ProcessEnv;
  const lines = () => f.invoke(["agents", "ls"], { ...ordinary, HG_TEST_TEXT: "1" }, cli).stdout;
  assert.equal((f.json(["close", clean.id]) as { changed: boolean }).changed, true);
  assert.ok(!existsSync(clean.cwd), "the clean checkout leaves with its pane; the branch keeps the commits");
  assert.equal(registry(f, t).get(clean.id).worker.worktree.state, "removed");
  assert.deepEqual(registry(f, t).get(clean.id).worker.worktree.cached, ["node_modules"], "the record names the ignored directories kept in the branch cache");
  assert.match(f.invoke(["agents", "ls", "-a"], { ...ordinary, HG_TEST_TEXT: "1" }, cli).stdout, new RegExp(`${clean.id.slice(0, 8)}\\s+handoff\\s+closed\\s+.*worktree removed \\(cached: node_modules\\)`));
  assert.equal((f.json(["close", dirty.id]) as { changed: boolean }).changed, true);
  assert.ok(existsSync(dirty.cwd), "uncommitted work is never deleted by a plain close");
  assert.match(lines(), new RegExp(`${dirty.id.slice(0, 8)}\\s+handoff\\s+closed\\s+.*worktree kept \\(dirty\\) ${dirty.cwd.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`), "the leftover stays visible");
  assert.ok(!lines().includes(clean.id.slice(0, 8)), "a removed checkout leaves no line behind");
  // A worker closed before this cleanup existed: its checkout is swept once no pane is left in its Space.
  const store = registry(f, t);
  const row = store.get(legacy.id);
  store.observe(row, { ...row.worker, status: "closed" });
  f.update(s => { s.panes = s.panes.filter(p => p.pane_id !== legacy.paneId); });
  const swept = f.invoke(["event"], { HERDR_PLUGIN_EVENT: "pane.agent_status_changed", HERDR_PLUGIN_EVENT_JSON: JSON.stringify({ data: { pane_id: legacy.paneId } }) });
  assert.equal(swept.status, 0, swept.stderr);
  assert.ok(!existsSync(legacy.cwd), "the legacy checkout is removed by the sweep");
  assert.equal(store.get(legacy.id).worker.worktree.state, "removed");
  // Restore re-adds the removed checkout from its branch; an explicit --yes is what removes a dirty one.
  const restored = f.invoke(["restore", clean.id]);
  assert.equal(restored.status, 0, restored.stderr);
  assert.ok(existsSync(clean.cwd), "restored from the branch");
  assert.equal((f.json(["close", clean.id]) as { changed: boolean }).changed, true);
  assert.ok(!existsSync(clean.cwd), "and leaves again with its pane");
  assert.equal((f.json(["close", dirty.id, "--yes"]) as { changed: boolean }).changed, true);
  assert.ok(!existsSync(dirty.cwd), "the parent confirmed the dirty checkout may go");
  assert.equal(registry(f, t).get(dirty.id).worker.worktree.state, "removed");
  assert.match(lines(), /^0 open workers/);
});

test("a clean checkout's ignored directories are cached when it goes and linked back when it is restored; --setup prepares a fresh checkout once", { skip, timeout: 40_000 }, async t => {
  const f = fixture(t);
  f.repo();
  mkdirSync(join(f.dir, ".git", "info"), { recursive: true });
  appendFileSync(join(f.dir, ".git", "info", "exclude"), "node_modules/\ndist/\n");
  const ordinary = { ...f.env, HERDR_PLUGIN_ID: undefined, HERDR_PLUGIN_STATE_DIR: undefined, HERDR_PLUGIN_CONFIG_DIR: undefined } as NodeJS.ProcessEnv;
  const text = (args: string[]) => f.invoke(["agents", ...args], { ...ordinary, HG_TEST_TEXT: "1" }, cli).stdout;
  const setup = `node -e "const fs=require('fs'); fs.mkdirSync('node_modules/pkg',{recursive:true}); fs.writeFileSync('node_modules/pkg/i.js',''); fs.mkdirSync('dist'); fs.writeFileSync('dist/index.js','')"`;
  const refused = f.invoke(["start", "handoff", "--brief-file", f.brief, "--setup", setup]);
  assert.equal(refused.status, 1, "--setup without --worktree is refused before any pane");
  assert.match(refused.stderr, /--setup prepares a --worktree checkout/);
  assert.ok(!f.calls().some(c => ["create", "split", "start"].includes(c[1])));
  let worker: Worker;
  try { [worker] = f.start("handoff", "--worktree", "task/cache", "--setup", setup) as Worker[]; }
  catch (error) { const r = f.invoke(["start", "handoff", "--brief-file", f.brief, "--worktree", "task/cache2", "--setup", setup]); console.log("DBG-SETUP", r.status, r.stderr.slice(0, 200), JSON.stringify(JSON.parse(r.stdout).workers.map((w: Worker) => ({ error: (w as unknown as { error?: string }).error, stage: (w as unknown as { errorStage?: string }).errorStage, failure: (w as unknown as { setupFailure?: unknown }).setupFailure })))); throw error; }
  assert.ok(existsSync(join(worker.cwd, "node_modules", "pkg", "i.js")), "the setup prepared the checkout before Pi started");
  assert.ok(f.calls().find(c => c[1] === "start")!, "the worker started after it");
  const record = () => registry(f, t).get(worker.id).worker.worktree;
  assert.equal(record().setupCommand, setup);
  assert.equal(record().setup.exitCode, 0);
  assert.ok(record().setup.durationMs >= 0);
  assert.match(text(["status", worker.id]), /checkout fresh · setup ok \d+s/);
  writeOutcome(f, worker, [{ type: "text", text: "CANDIDATE done" }]); // also leaves the saved conversation a restore resumes
  assert.equal((f.json(["close", worker.id]) as { changed: boolean }).changed, true);
  assert.ok(!existsSync(worker.cwd), "the clean checkout goes");
  assert.deepEqual(record().cached, ["dist", "node_modules"], "its ignored directories are named and cached");
  const cache = record().cache!;
  assert.ok(existsSync(join(cache, "node_modules", "pkg", "i.js")) && existsSync(join(cache, "dist", "index.js")), "the cache holds them");
  assert.match(cache, new RegExp(`^${f.state}/sessions/[0-9a-f]{64}/wt-cache/[0-9a-f]{16}/[0-9a-f]{16}$`));
  assert.match(text(["ls", "-a"]), new RegExp(`${worker.id.slice(0, 8)}\\s+handoff\\s+closed\\s+.*worktree removed \\(cached: dist, node_modules\\)`));
  // Restore: the checkout is re-added from the branch and linked to the cache; the setup does not run again.
  const setupAt = record().setup.at;
  const restored = f.invoke(["restore", worker.id]);
  assert.equal(restored.status, 0, restored.stderr);
  assert.ok(existsSync(join(worker.cwd, "README.md")), "re-added from the branch");
  assert.ok(lstatSync(join(worker.cwd, "node_modules", "pkg")).isSymbolicLink() && existsSync(join(worker.cwd, "node_modules", "pkg", "i.js")), "node_modules is a real directory whose packages link into the cache");
  assert.equal(realpathSync(join(worker.cwd, "node_modules", "pkg", "i.js")), join(cache, "node_modules", "pkg", "i.js"));
  assert.ok(existsSync(join(worker.cwd, "dist", "index.js")));
  assert.deepEqual(record().linked, ["dist", "node_modules"]);
  assert.equal(record().setup.at, setupAt, "the setup ran once");
  assert.match(text(["status", worker.id]), /checkout linked from cache: dist, node_modules/);
  // It goes again: the links are deleted with the checkout, the cache stays as it is.
  f.update(s => Object.assign(s.agents.find(a => a.name === worker.name)!, { agent_status: "idle", state_change_seq: 3, completion_seq: 3 }));
  assert.equal((f.json(["close", worker.id]) as { changed: boolean }).changed, true);
  assert.equal(record().state, "removed");
  assert.ok(existsSync(join(cache, "node_modules", "pkg", "i.js")), "the cache survives the checkout");
  // A worker without a checkout of its own has no diff or log.
  const [plain] = f.start("advisor");
  assert.match(f.invoke(["agents", "diff", plain.id], ordinary, cli).stderr, /no checkout of its own/);
  assert.match(f.invoke(["agents", "log", plain.id], ordinary, cli).stderr, /no checkout of its own/);
});

test("a dirty checkout removed on the parent's word leaves its work as a patch and a tarball; restore applies them again, or keeps the patch on a conflict; gc removes a dirty checkout only after a snapshot; diff and log read a closed checkout", { skip, timeout: 60_000 }, async t => {
  const f = fixture(t);
  f.repo();
  const ordinary = { ...f.env, HERDR_PLUGIN_ID: undefined, HERDR_PLUGIN_STATE_DIR: undefined, HERDR_PLUGIN_CONFIG_DIR: undefined } as NodeJS.ProcessEnv;
  const call = (args: string[]) => f.invoke(["agents", ...args], { ...ordinary, HG_TEST_TEXT: "1" }, cli);
  const text = (args: string[]) => call(args).stdout;
  const gitIn = (cwd: string, ...args: string[]) => spawnSync("git", ["-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid", ...args], { cwd, env: f.env, encoding: "utf8" });
  const [wip] = f.start("handoff", "--worktree", "task/wip");
  const [kept] = f.start("handoff", "--worktree", "task/kept");
  writeOutcome(f, wip, [{ type: "text", text: "CANDIDATE wip" }]);
  writeOutcome(f, kept, [{ type: "text", text: "CANDIDATE kept" }]);
  for (const w of [wip, kept]) f.update(s => Object.assign(s.agents.find(a => a.name === w.name)!, { agent_status: "idle", state_change_seq: 3, completion_seq: 3 }));
  writeFileSync(join(wip.cwd, "README.md"), "tracked\n+ work in progress\n");
  mkdirSync(join(wip.cwd, "notes"));
  writeFileSync(join(wip.cwd, "notes", "new.md"), "untracked note\n");
  writeFileSync(join(kept.cwd, "wip.txt"), "kept by hand\n");
  // diff and log read the checkout while the worker is open.
  assert.match(text(["diff", wip.id]), /\+\+ work in progress/);
  assert.match(text(["diff", wip.id]), /\?\? notes\//);
  assert.doesNotMatch(text(["diff", wip.id]), /untracked note/, "untracked files are named, not printed");
  assert.match(text(["diff", wip.id, "--stat"]), /README\.md\s*\|\s*3 \+\+-\n 1 file changed, 2 insertions\(\+\), 1 deletion\(-\)/);
  assert.match(call(["diff", wip.id, "--base", "HEAD;rm"]).stderr, /Give --base as a Git ref/);
  assert.match(call(["diff", wip.id, "--base", "no-such-ref"]).stderr, /git diff failed in the checkout/, "a base that is not a commit in this repository fails in git, not in the plugin");
  assert.match(text(["log", wip.id]), /\(no commits since then\)/);
  assert.match(call(["log", wip.id, "abc"]).stderr, /number of commits to show/);
  const committed = gitIn(wip.cwd, "commit", "-qam", "worker step");
  assert.equal(committed.status, 0, `${committed.stderr} (the worker may commit; the plugin never does)`);
  assert.match(readFileSync(join(wip.cwd, "README.md"), "utf8"), /work in progress/, "the commit holds the edit");
  assert.match(text(["log", wip.id]), /worker step/);
  assert.match(text(["log", wip.id, "5", "--base", "HEAD"]), /\(no commits since then\)/, "a base of HEAD shows nothing");
  // Work left on top of that commit: a tracked edit and an untracked file.
  writeFileSync(join(wip.cwd, "README.md"), "tracked\n+ more work after the commit\n");
  writeFileSync(join(wip.cwd, "notes", "another.md"), "second note\n");
  const before = gitIn(wip.cwd, "rev-parse", "HEAD").stdout.trim();
  // The parent's explicit word removes the dirty checkout, after saving its work.
  assert.equal((f.json(["close", wip.id, "--yes"]) as { changed: boolean }).changed, true);
  assert.ok(!existsSync(wip.cwd));
  const gone = registry(f, t).get(wip.id).worker.worktree;
  assert.ok(gone.patch && existsSync(gone.patch) && gone.untracked && existsSync(gone.untracked), JSON.stringify(gone));
  assert.match(readFileSync(gone.patch!, "utf8"), /more work after the commit/);
  const listed = spawnSync("tar", ["-tf", gone.untracked!], { encoding: "utf8" }).stdout;
  assert.match(listed, /notes\/new\.md/);
  assert.equal(gitIn(f.dir, "rev-parse", "task/wip").stdout.trim(), before, "no commit was made by the plugin");
  assert.match(text(["status", wip.id]), /worktree removed/);
  // Restore re-adds the branch and puts the work back.
  assert.equal(f.invoke(["restore", wip.id]).status, 0);
  assert.match(readFileSync(join(wip.cwd, "README.md"), "utf8"), /more work after the commit/);
  assert.ok(existsSync(join(wip.cwd, "notes", "new.md")));
  assert.deepEqual(registry(f, t).get(wip.id).worker.worktree.restored, { patch: true, untracked: true });
  assert.match(text(["status", wip.id]), /uncommitted work restored/);
  // The same work, on a branch that moved underneath: the patch no longer applies and is kept.
  f.update(s => Object.assign(s.agents.find(a => a.name === wip.name)!, { agent_status: "idle", state_change_seq: 3, completion_seq: 3 }));
  assert.equal((f.json(["close", wip.id, "--yes"]) as { changed: boolean }).changed, true);
  assert.ok(registry(f, t).get(wip.id).worker.worktree.patch, "saved again");
  assert.equal(gitIn(f.dir, "worktree", "add", join(f.dir, "mover"), "task/wip").status, 0, "the branch moves under the saved work");
  writeFileSync(join(f.dir, "mover", "README.md"), "tracked\n+ someone else's edit\n");
  assert.equal(gitIn(join(f.dir, "mover"), "commit", "-qam", "moved").status, 0);
  assert.equal(gitIn(f.dir, "worktree", "remove", "--force", join(f.dir, "mover")).status, 0);
  assert.equal(f.invoke(["restore", wip.id]).status, 0);
  const conflicted = registry(f, t).get(wip.id).worker.worktree;
  assert.equal(conflicted.restored.reason, "conflict");
  assert.equal(conflicted.restored.patch, false);
  assert.ok(existsSync(conflicted.patch!), "the patch is kept for the parent");
  assert.match(text(["status", wip.id]), /uncommitted work restored \(conflict; patch kept at /);
  // gc: a dirty checkout is kept and its patch saved on a dry run; --yes snapshots it, then removes it.
  assert.equal((f.json(["close", kept.id]) as { changed: boolean }).changed, true);
  assert.ok(existsSync(kept.cwd), "uncommitted work is never removed by a plain close");
  assert.equal((f.json(["close", wip.id, "--yes"]) as { changed: boolean }).changed, true); // the conflicted checkout goes on the parent's word
  assert.equal(gitIn(f.dir, "worktree", "add", "--detach", join(f.dir, "handmade"), "main").status, 0);
  const dry = text(["gc"]);
  assert.match(dry, /^Dry run: nothing removed; 1 checkout of this session's workers/);
  assert.match(dry, new RegExp(`${kept.id.slice(0, 8)}\\s+handoff\\s+closed\\s+\\S+ · task/kept · kept \\(dirty\\)\\n   saved: untracked \\S+\\n   untracked: wip\\.txt\\n   gc --yes snapshots it, then removes it`));
  assert.ok(existsSync(kept.cwd) && existsSync(join(f.dir, "handmade")), "a dry run removes nothing; a worktree made by hand is not this registry's");
  assert.ok(registry(f, t).get(kept.id).worker.worktree.untracked, "its uncommitted work is saved beside the reports");
  assert.match(text(["ls", "-a"]), new RegExp(`${kept.id.slice(0, 8)}\\s+handoff\\s+closed\\s+.*worktree kept \\(dirty\\) \\S+ · untracked \\S+`));
  assert.match(call(["gc", "--yes", "--dry-run"]).stderr, /Use gc \[--dry-run \| --yes\]/);
  // diff and log still read the kept checkout of a closed worker.
  assert.match(text(["diff", kept.id]), /wip\.txt/);
  assert.match(f.invoke(["agents", "diff", wip.id], ordinary, cli).stderr, /checkout is gone; restore/);
  // gc --yes: the dirty checkout goes once a snapshot holds it (herdgate-teams 02 §7.2); before, it stayed for ever.
  const yes = text(["gc", "--yes"]);
  assert.match(yes, /^1 checkout of this session's workers/);
  assert.match(yes, /removed · snapshot #\d+ · dirty; snapshotted and its patch saved first/);
  assert.ok(!existsSync(kept.cwd) && existsSync(join(f.dir, "handmade")), "a worktree made by hand is not this registry's");
  const swept = registry(f, t).get(kept.id).worker.worktree;
  assert.equal(swept.state, "removed");
  assert.ok(swept.untracked, "its uncommitted work is saved beside the reports too");
  assert.equal(gitIn(f.dir, "show", `refs/herdgate/snap/${kept.id}/${swept.snapshot.seq}:wip.txt`).stdout, "kept by hand\n", "the snapshot holds the untracked file");
});
test("a worktree Committee's shared checkout goes with its last pane, never with the first member closed", { skip, timeout: 15_000 }, async t => {
  const f = fixture(t);
  f.repo();
  const [rca, critic] = f.start("committee", "--worktree", "review/shared");
  assert.equal(rca.cwd, critic.cwd);
  for (const w of [rca, critic]) f.update(s => Object.assign(s.agents.find(a => a.name === w.name)!, { agent_status: "idle", state_change_seq: 3, completion_seq: 3 }));
  assert.equal((f.json(["close", rca.id]) as { changed: boolean }).changed, true);
  assert.ok(existsSync(join(critic.cwd, "README.md")), "the checkout stays while the critic still runs in it");
  assert.equal(registry(f, t).get(rca.id).worker.worktree.state, undefined, "nothing decided yet; the sweep decides once the Space is empty");
  assert.equal((f.json(["close", critic.id]) as { changed: boolean }).changed, true);
  assert.ok(!existsSync(critic.cwd), "the last pane takes the clean checkout with it");
  assert.equal(registry(f, t).get(critic.id).worker.worktree.state, "removed");
});

test("the parent keeps control after Herdr moves its tab, and retire addresses the current request by default", { skip, timeout: 15_000 }, async t => {
  const f = fixture(t);
  const parent = await (async () => { const p = testParent(f, t); await p.start(); return p; })();
  const { workers: [worker] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  f.update(s => { s.panes[0].tab_id = "w1:t9"; }); // Same terminal and Pi conversation, new tab.
  assert.equal(parent.agents(["status", worker.id]).workers[0].id, worker.id, "the inbox marker's terminal, not the stale tab, identifies the caller");
  writeOutcome(f, worker, [{ type: "text", text: "HANDLED" }]);
  parent.wakeEvent(worker.paneId);
  parent.settle();
  await parent.until(() => delivery(f, worker.id).phase === "accepted");
  const retired = parent.agents(["retire", worker.id]) as { changed: boolean; worker: Worker };
  assert.equal(retired.changed, true, "no --request needed for the request just handled");
  assert.equal(retired.worker.request!.retirement!.phase, "closed");
  assert.deepEqual(f.calls().filter(c => c[1] === "close"), [["pane", "close", worker.paneId]]);
  // Without the marker Herdr's own answer for the calling pane replaces the stale tab…
  const plain = f.invoke(["agents", "status", worker.id], { ...parent.ordinary, HERDGATE_AGENTS_INBOX: undefined, HERDR_TAB_ID: "w1:t1" }, cli);
  assert.equal(plain.status, 0, plain.stderr);
  assert.equal(JSON.parse(plain.stdout).workers[0].id, worker.id);
  // …but a close that needs the conversation identity still refuses without it.
  assert.match(f.invoke(["agents", "retire", worker.id], { ...parent.ordinary, HERDGATE_AGENTS_INBOX: undefined, HERDR_TAB_ID: "w1:t1" }, cli).stderr, /No Herdgate Agents inbox in this Pi conversation/);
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

// The CLI's local clock for an edge's ISO time, as its text shows it.
const clockOf = (iso: string | null) => { if (!iso) return "??-?? ??:??:??"; const d = new Date(Date.parse(iso)), p = (n: number) => String(n).padStart(2, "0"); return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
function writeOutcome(f: ReturnType<typeof fixture>, w: Worker, content: Record<string, unknown>[] | null, providerText = "HIDDEN PROVIDER DETAILS") {
  const launch = f.calls().find(c => c[1] === "start" && c.includes(w.id))!;
  const sent = f.calls().find(c => c[1] === "prompt" && c[2] === w.name)!;
  const file = join(launch[launch.indexOf("--session-dir") + 1], `fixture_${w.id}.jsonl`);
  writeFileSync(file, [
    { type: "session", version: 3, id: w.id },
    { type: "message", id: "u", parentId: null, message: { role: "user", content: sent[3] } },
    { type: "message", id: "a", parentId: "u", message: content ? { role: "assistant", stopReason: "stop", content }
      : { role: "assistant", stopReason: "error", content: [], errorMessage: providerText } },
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
  const n = randomUUID().slice(0, 8);
  appendFileSync(file, jsonl([{ ...promptRow(n, prompt), parentId: leaf }, replyRow(n, text)]));
  f.update(s => Object.assign(s.agents.find(a => a.name === w.name)!, { agent_status: "idle", state_change_seq: 9, completion_seq: 9 }));
}

// The worker's latest prompt ends on a provider error (Pi saves the provider's text; the parent never sees it).
function appendFailure(f: ReturnType<typeof fixture>, w: Worker, providerText: string) {
  const prompt = f.calls().filter(c => c[1] === "prompt" && c[2] === w.name).at(-1)![3];
  const file = sessionFile(f, w);
  const leaf = (JSON.parse(readFileSync(file, "utf8").trim().split("\n").at(-1)!) as { id: string }).id;
  const n = randomUUID().slice(0, 8);
  appendFileSync(file, jsonl([{ ...promptRow(n, prompt), parentId: leaf }, { type: "message", id: `a-${n}`, parentId: `u-${n}`, timestamp: new Date().toISOString(),
    message: { role: "assistant", stopReason: "error", content: [], errorMessage: providerText, model: "terra", provider: "chiase", thinkingLevel: "high" } }]));
  f.update(s => Object.assign(s.agents.find(a => a.name === w.name)!, { agent_status: "idle", state_change_seq: 9, completion_seq: 9 }));
}

// Make a scheduled retry due now, as the wait having passed would.
function retryDueNow(f: ReturnType<typeof fixture>, t: TestContext, w: Worker) {
  const store = registry(f, t);
  const row = store.get(w.id);
  assert.equal(row.worker.request.retry?.phase, "scheduled", JSON.stringify(row.worker.request.retry));
  store.observe(row, { ...row.worker, request: { ...row.worker.request, retry: { ...row.worker.request.retry, dueAt: Date.now() - 1, checkedAt: Date.now() - 61_000 } } });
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
  // A transcript whose branch forks after the answer: not this request's proof, whatever it says.
  writeOutcome(f, second, [{ type: "text", text: "NOT THIS REQUEST" }]);
  appendFileSync(sessionFile(f, second), jsonl([{ ...replyRow("fork", "forked"), parentId: "not-on-branch" }]));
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

test("a worker is asked to classify its answer first, separate verified from unverified, and committee roles get different questions", { skip }, t => {
  const f = fixture(t);
  const [rca, critic] = f.start("committee");
  const prompt = (worker: Worker) => f.calls().filter(c => c[0] === "agent" && c[1] === "prompt" && c[2] === worker.name).at(-1)![3] as string;
  const firstLine = (worker: Worker) => prompt(worker).split("\n")[0];
  for (const worker of [rca, critic]) {
    const text = prompt(worker);
    assert.match(text, /Start your reply with one line: (FINDINGS|CANDIDATE|REOPEN_REQUEST|DEPENDENCY_REQUEST|BLOCKED|QUESTION)/, "the parent reads the kind before the body");
    assert.match(text, /Mark verified .* only the claims your conclusion depends on .* unverified/, "claims carry their evidence level");
    assert.match(text, /what you did not (check|do)/i, "the reply names its limits");
    assert.ok(text.endsWith("Xem thiết kế\nDòng hai của brief."), "both roles receive the same brief");
  }
  assert.notEqual(firstLine(rca), firstLine(critic), "RCA and critic answer different questions");
  assert.match(prompt(rca), /root cause|hypothes/i);
  assert.match(prompt(critic), /assumptions?|evidence|alternatives/i);
  assert.match(prompt(rca), /Read only: do not modify files/, "read-only roles stay fenced");
  const [handoff] = f.start("handoff");
  assert.match(prompt(handoff), /State the write scope you kept or relinquished, and list the files you created, changed or left untracked/, "a writer declares its scope and its leftovers");
  assert.match(prompt(handoff), /Do not commit, merge, publish or delegate unless the user explicitly asked/);
  assert.ok(prompt(handoff).length < 1200, "the contract stays short");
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
  // The proof window is a scan budget, not a cap on the answer: a 2 MiB reply is verified whole (agents-transcript.test.ts).
  assert.deepEqual(prove([], "x".repeat(2 * 1024 * 1024 + 1)), { kind: "reply", text: "x".repeat(2 * 1024 * 1024 + 1) });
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

test("history agrees with status on why a queued result waits: a live parent is not `parent_gone` (found on a real host after A4)", { skip, timeout: 15_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [first] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  writeOutcome(f, first, [{ type: "text", text: "QUEUED REPLY" }]);
  parent.wakeEvent(first.paneId);
  assert.deepEqual(delivery(f, first.id), { phase: "pending", outcome: "reply" }, "the parent is busy; the result waits without a reason");
  // `history` is what Herdview's lanes read. It used to build its worker from the record alone, without the parent's
  // live session, so every queued result said `parent_gone` there while the parent sat working (status said otherwise).
  type Page = { worker: { request: { delivery?: Delivery } }; handoffs: { phase: string; waiting?: string }[] };
  const waitingEdges = (page: Page) => page.handoffs.filter(e => e.phase === "delivery_waiting").map(e => e.waiting ?? null);
  const live = parent.agents(["history", first.id]) as Page;
  assert.equal(live.worker.request.delivery?.waiting, undefined, "a live parent is not gone");
  assert.deepEqual(waitingEdges(live), [null], "the waiting edge names no reason");
  f.update(s => { s.agents = s.agents.filter(a => a.name !== "parent"); });
  assert.deepEqual(delivery(f, first.id), { phase: "pending", outcome: "reply", waiting: "parent_gone" });
  const gone = parent.agents(["history", first.id]) as Page;
  assert.equal(gone.worker.request.delivery?.waiting, "parent_gone");
  assert.deepEqual(waitingEdges(gone), ["parent_gone"], "the edge carries the reason the lane shows");
  const story = f.invoke(["agents", "history", first.id], { ...parent.ordinary, HG_TEST_TEXT: "1" }, cli);
  assert.equal(story.status, 0, story.stderr);
  assert.match(story.stdout, /delivery_waiting request [0-9a-f]{8} .* · waiting: parent_gone \(plugin\)/);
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

// A worker exchange with tool calls before a long answer: the saved
// conversation `recall` reads, and a reply longer than the bounded copy.
function writeWork(f: ReturnType<typeof fixture>, w: Worker, final: string) {
  const launch = f.calls().find(c => c[1] === "start" && c.includes(w.id))!;
  const sent = f.calls().find(c => c[1] === "prompt" && c[2] === w.name)!;
  const file = join(launch[launch.indexOf("--session-dir") + 1], `fixture_${w.id}.jsonl`);
  const tool = (id: string, parentId: string, callId: string, name: string, args: object) => ({ type: "message", id, parentId, message: { role: "assistant", stopReason: "toolUse", content: [{ type: "toolCall", id: callId, name, arguments: args }] } });
  const result = (id: string, parentId: string, callId: string, toolName: string, text: string) => ({ type: "message", id, parentId, message: { role: "toolResult", toolCallId: callId, toolName, content: [{ type: "text", text }] } });
  writeFileSync(file, [
    { type: "session", version: 3, id: w.id },
    { type: "message", id: "u", parentId: null, message: { role: "user", content: sent[3] } },
    tool("a1", "u", "t1", "read", { path: "README.md" }), result("r1", "a1", "t1", "read", "# Readme"),
    tool("a2", "r1", "t2", "edit", { path: "src/auth.ts" }), result("r2", "a2", "t2", "edit", "ok"),
    tool("a3", "r2", "t3", "bash", { command: 'git commit -m "fix(auth): refresh token"' }),
    result("r3", "a3", "t3", "bash", "[main abc1234] fix(auth): refresh token\n 1 file changed"),
    { type: "message", id: "a4", parentId: "r3", message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text: final }] } },
  ].map(row => JSON.stringify(row)).join("\n") + "\n");
  f.update(s => { Object.assign(s.agents.find(a => a.name === w.name)!, { agent_status: "idle", state_change_seq: 3, completion_seq: 3 }); });
}

test("results gathers every waiting answer with its evidence paths; a long reply is kept whole; recall reads the worker's conversation by entry", { skip, timeout: 18_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [first, second] } = parent.agents(["start", "committee", "--brief-file", f.brief]) as { workers: Worker[] };
  const long = `FINDINGS (answered)\n${"a line of evidence\n".repeat(320)}last line`;
  writeWork(f, first, long);
  writeOutcome(f, second, null);
  await acceptAll(f, parent, [first, second]);

  // The callback names the evidence files, so no lookup is needed before a claim is checked.
  const [reply, error] = parent.callbacks;
  assert.match(reply.content, /"truncated":true/);
  assert.match(reply.content, /"replyPath":"/);
  assert.match(reply.content, /"report":"\//);
  assert.match(reply.content, /"transcript":"\//);
  assert.equal((reply.content.match(/"replyPath"/g) ?? []).length, 1);
  const payload = JSON.parse(reply.content.slice(reply.content.indexOf("{")));
  assert.equal(readFileSync(payload.replyPath, "utf8"), long, "the whole answer is on disk beside its report");
  assert.ok(payload.reply.length <= 4000 && payload.reply.startsWith("FINDINGS (answered)"));
  assert.ok(existsSync(payload.report) && existsSync(payload.transcript));
  assert.match(error.content, /"status":"provider_error"/);
  assert.ok(error.content.includes('"report":"'), "an error result names its report too");

  // One read for every answer still waiting.
  const text = (args: string[]) => f.invoke(["agents", ...args], { ...parent.ordinary, HG_TEST_TEXT: "1" }, cli);
  const all = text(["results"]);
  assert.equal(all.status, 0, all.stderr);
  assert.match(all.stdout, /^2 answers waiting/);
  for (const worker of [first, second]) {
    assert.ok(all.stdout.includes(worker.id.slice(0, 8)), "each worker is listed");
    assert.ok(all.stdout.includes(`/reports/${worker.id}/`), "with its report path");
    assert.ok(all.stdout.includes(`/pi/${worker.id}/`), "and its saved conversation");
  }
  assert.match(all.stdout, /full reply \S+\.reply\.md \(the text below is its first 4000 characters\)/);
  assert.match(all.stdout, /   FINDINGS \(answered\)/);
  assert.match(all.stdout, /provider_error: no reply/);
  const gathered = parent.agents(["results"]) as { waiting: number; workers: Worker[] };
  assert.equal(gathered.waiting, 2);
  const mine = gathered.workers.find(w => w.id === first.id)!;
  assert.equal(mine.request!.result!.truncated, true);
  assert.equal(mine.request!.result!.replyPath, payload.replyPath);
  assert.equal(mine.request!.reportPath, payload.report);
  assert.equal(mine.request!.transcriptPath, payload.transcript);
  assert.equal(mine.request!.result!.reply!.length, 4000);

  // recall: what the worker touched, attributed by its own tool calls.
  const touched = parent.agents(["recall", first.id]) as { mode: string; worker: { id: string }; modified: { files: { path: string; n: number }[] }; read: { files: { path: string; n: number }[] }; commits: { subject: string; hash?: string; n: number }[]; entryCount: number };
  assert.equal(touched.mode, "touched");
  assert.equal(touched.worker.id, first.id);
  assert.deepEqual(touched.modified.files, [{ path: "src/auth.ts", n: 3 }]);
  assert.deepEqual(touched.read.files, [{ path: "README.md", n: 1 }]);
  assert.deepEqual(touched.commits, [{ subject: "fix(auth): refresh token", hash: "abc1234", n: 5 }]);
  const shown = text(["recall", first.id]);
  assert.equal(shown.status, 0, shown.stderr);
  assert.match(shown.stdout, /Modified \(1\): src\/auth\.ts \(#3\)/);
  assert.match(shown.stdout, /Commits \(1\): abc1234: fix\(auth\): refresh token \(#5\)/);
  const page = parent.agents(["recall", first.id, "range", "0", "3"]) as { entries: { n: number; role: string; summary: string }[]; pages: number };
  assert.deepEqual(page.entries.map(e => [e.n, e.role]), [[0, "user"], [1, "assistant"], [2, "toolResult"], [3, "assistant"]]);
  assert.match(page.entries[1]!.summary, /^read\(path=README\.md\)/);
  const expanded = parent.agents(["recall", first.id, "expand", "5", "99"]) as { entries: { n: number; text: string }[]; missing: number[] };
  assert.match(expanded.entries[0]!.text, /^bash \{"command":"git commit -m/);
  assert.deepEqual(expanded.missing, [99]);
  const found = parent.agents(["recall", first.id, "query", "abc1234"]) as { entries: { n: number; score: number }[] };
  assert.deepEqual(found.entries.map(e => e.n), [6], "the search reads full text, not only the summary");
  assert.deepEqual((parent.agents(["recall", first.id, "query", "/abc[0-9]+/"]) as { entries: { n: number }[] }).entries.map(e => e.n), [6]);
  assert.match(text(["recall", first.id, "range", "1"]).stderr, /range <from> <to>/);
  assert.match(text(["recall", first.id, "query"]).stderr, /query <words/);
  assert.match(text(["recall", first.id, "bogus"]).stderr, /herdgate agents — control/);
  assert.equal((text(["status", first.id]).stdout.match(/   report \//g) ?? []).length, 1, "status names the report too");

  // Once handled and retired, an answer leaves the waiting list; -a keeps the record reachable.
  for (const worker of [first, second]) assert.equal(parent.agents(["retire", worker.id]).changed, true);
  assert.match(text(["results"]).stdout, /^0 answers waiting/);
  const kept = text(["results", "-a"]);
  assert.match(kept.stdout, /^2 answers \(retired workers included\)/);
  assert.ok(kept.stdout.includes("FINDINGS (answered)"));
});

// A request whose answer cannot be retired and whose worker has no pane: the
// queue row `forget` exists for. The outcome is a provider error, `retire`
// refuses it (not a retirable completion), and Herdr closes the pane so nothing
// is left to verify. The chat text of the reply must never appear in the output.
test("forget drops an answer whose worker lost its pane from results, keeps it under -a, and writes nothing else; a live worker without a verdict is refused", { skip, timeout: 30_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [dead, liveWorker] } = parent.agents(["start", "committee", "--brief-file", f.brief]) as { workers: Worker[] };
  // An answer that ends with a tool call still open: a reply Pi never finished, so
  // retire refuses it and no pane can be closed to take the row off the list.
  const open = [
    { type: "message", id: "u", parentId: null, message: { role: "user", content: f.calls().find(c => c[1] === "prompt" && c[2] === dead.name)![3] } },
    { type: "message", id: "a1", parentId: "u", message: { role: "assistant", stopReason: "stopUse", content: [{ type: "text", text: "SECRET ANSWER OF THE DEAD WORKER" }, { type: "toolCall", id: "t1", name: "read", arguments: { path: "diff" } }] } },
  ];
  writeFileSync(sessionFile(f, dead), jsonl([{ type: "session", version: 3, id: dead.id }, ...open]));
  f.update(s => Object.assign(s.agents.find(a => a.name === dead.name)!, { agent_status: "idle", state_change_seq: 3, completion_seq: 3 }));
  writeOutcome(f, liveWorker, [{ type: "text", text: "LIVE ANSWER TEXT" }]);
  parent.wakeEvent(dead.paneId);
  await acceptAll(f, parent, [liveWorker]);
  assert.equal(registry(f, t).get(dead.id).worker.request!.result!.status, "unverified_reply");
  // Herdr already lost the dead worker's pane: retire has nothing it may close,
  // and the row stays in the queue for ever.
  f.update(s => { s.panes = s.panes.filter(p => p.pane_id !== dead.paneId); s.agents = s.agents.filter(a => a.name !== dead.name); });
  const text = (args: string[]) => f.invoke(["agents", ...args], { ...parent.ordinary, HG_TEST_TEXT: "1" }, cli);
  assert.match(text(["results"]).stdout, /^2 answers waiting/);
  const refused = text(["retire", dead.id]);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /No verified completion eligible for retire/);

  // (b) A worker whose pane is live and whose answer carries no verdict is not the parent's to drop.
  const beforeLive = registry(f, t).get(liveWorker.id).worker;
  const kept = text(["forget", liveWorker.id]);
  assert.equal(kept.status, 1);
  assert.match(kept.stderr, /still live and its answer has no verdict: use verdict <id>, close <id> or retire <id>/);
  assert.deepEqual(registry(f, t).get(liveWorker.id).worker.request!.retirement, undefined, "a refused forget writes nothing");
  assert.deepEqual(registry(f, t).get(liveWorker.id).worker.log, beforeLive.log, "and leaves the timeline alone");

  // (d) --dry-run names the row and writes nothing.
  const dry = f.json(["agents", "forget", dead.id, "--dry-run"], parent.ordinary, cli) as { changed: boolean; dryRun: boolean; forgotten: { workerId: string; requestId: string }[] };
  assert.equal(dry.changed, false);
  assert.equal(dry.dryRun, true);
  assert.deepEqual(dry.forgotten, [{ workerId: dead.id, requestId: registry(f, t).get(dead.id).worker.request!.id }]);
  assert.equal(registry(f, t).get(dead.id).worker.request!.retirement, undefined, "a dry run writes nothing");
  assert.match(text(["results"]).stdout, /^2 answers waiting/, "and the queue is unchanged");

  // (a) The real thing: the row leaves results, -a keeps it, the evidence stays.
  const forgetOut = text(["forget", dead.id, "--reason", "worker pane was lost; nothing to verify"]);
  assert.equal(forgetOut.status, 0, forgetOut.stderr);
  assert.match(forgetOut.stdout.trimEnd(), /^1 row forgotten\nforget [0-9a-f]{8} [0-9a-f]{8} · worker pane was lost; nothing to verify$/);
  const forgotten = f.json(["agents", "forget", dead.id], parent.ordinary, cli) as { changed: boolean };
  assert.equal(forgotten.changed, false, "the first call already dropped it");
  const record = registry(f, t).get(dead.id).worker;
  assert.deepEqual(record.request!.retirement, { phase: "closed", by: "parent", reason: "forgotten", note: "worker pane was lost; nothing to verify", at: record.request!.retirement!.at, requestId: record.request!.id });
  assert.equal(record.request!.result!.status, "unverified_reply", "the result stays as recorded");
  assert.equal(f.snapshotNow().panes.some(p => p.pane_id === liveWorker.paneId), true, "no other worker's pane was touched");
  assert.equal(f.calls().filter(c => c[1] === "close").length, 0, "forget never closes a pane");
  assert.match(text(["results"]).stdout, /^1 answer waiting/, "only the live worker is left");
  assert.ok(text(["results"]).stdout.includes(liveWorker.id.slice(0, 8)));
  const all = text(["results", "-a"]);
  assert.match(all.stdout, /^2 answers \(retired workers included\)/);
  assert.ok(all.stdout.includes(dead.id.slice(0, 8)), "-a still reaches the forgotten request");
  assert.ok(!forgetOut.stdout.includes("SECRET ANSWER OF THE DEAD WORKER"), "the forgotten answer's text is never printed by forget");

  // (e) history carries the parent's own line for it, with its reason, and the
  // forget output itself carries ids only — never the answer it drops.
  const story = text(["history", dead.id]);
  assert.equal(story.status, 0, story.stderr);
  assert.match(story.stdout, /forget by parent · request [0-9a-f]{8} · dropped from the waiting list — worker pane was lost; nothing to verify/);
  assert.ok(!story.stdout.includes("SECRET ANSWER OF THE DEAD WORKER"), "history prints no answer text either");
  assert.match(text(["history", dead.id]).stdout, /retired by parent/, "the retirement still shows on the request line");

  // The same call again is a no-op, not a second write.
  const again = f.json(["agents", "forget", dead.id], parent.ordinary, cli) as { changed: boolean };
  assert.equal(again.changed, false);
  const logged = registry(f, t).get(dead.id).worker.log.filter((e: { kind?: string }) => e.kind === "forget");
  assert.equal(logged.length, 1, "one line on the timeline, and the second call added none");
});

test("forget refuses a worker it does not own, another worker's request ID, an unknown ID, and one with no result yet; a historical request is forgotten on its own report", { skip, timeout: 30_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [worker] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  const first = activeRequest(worker);
  writeOutcome(f, worker, [{ type: "text", text: "HISTORICAL ANSWER" }]);
  parent.wakeEvent(worker.paneId);
  parent.settle();
  await parent.until(() => delivery(f, worker.id).phase === "accepted");
  const text = (args: string[], env = parent.ordinary) => f.invoke(["agents", ...args], { ...env, HG_TEST_TEXT: "1" }, cli);

  // (f) An ID no record answers to: refused by `resolve`, before anything is observed.
  assert.equal(text(["forget", "deadbeef"]).status, 1);
  assert.match(text(["forget", "deadbeef"]).stderr, /Unknown worker ID/);
  // A different Pi conversation in the same terminal is a stranger to the worker.
  await parent.start("a-different-conversation");
  const stranger = text(["forget", worker.id]);
  assert.equal(stranger.status, 1);
  assert.match(stranger.stderr, /Forget needs the original parent Pi conversation; nothing was written/);
  assert.equal(registry(f, t).get(worker.id).worker.request!.retirement, undefined);
  await parent.start();
  // A request ID that is not this worker's, and one that is not a request at all.
  assert.match(text(["forget", worker.id, "--request", randomUUID()]).stderr, /No durable report for this request/);
  assert.match(text(["forget", worker.id, "--request", "not-a-request"]).stderr, /--request takes the full ID of a request/);
  assert.match(text(["forget"]).stderr, /Use forget <id>|forget --dead/);
  assert.match(text(["forget", worker.id, "--reason", "x\u0007"]).stderr, /--reason is text of at most 500 characters/);

  // A follow-up leaves the first request only on its report: the registry holds
  // the second one now, and the parent judges the first on the pane it still has.
  const { worker: next } = parent.agents(["send", worker.id, "--brief-file", f.brief]) as { worker: Worker };
  const second = activeRequest(next);
  assert.notEqual(second.id, first.id);
  const verdict = parent.agents(["verdict", worker.id, "--request", first.id, "reject — the pane answered something else"]);
  assert.equal(verdict.verdict.requestId, first.id);
  // The pane is still live, so dropping a judgement-carrying answer needs the verdict — which it now has.
  const historical = f.json(["agents", "forget", worker.id, "--request", first.id, "--reason", "superseded"], parent.ordinary, cli) as { changed: boolean };
  assert.equal(historical.changed, true);
  assert.equal(registry(f, t).get(worker.id).worker.request!.id, second.id, "the follow-up stays current");
  assert.equal(registry(f, t).get(worker.id).worker.request!.retirement, undefined, "and is not retired by it");
  const file = reportFileFor(f, { ...worker, request: { ...first } } as Worker);
  assert.equal(JSON.parse(readFileSync(file, "utf8")).retirement.reason, "forgotten", "the earlier request's report carries its own retirement");  assert.equal(JSON.parse(readFileSync(file, "utf8")).result.reply, "HISTORICAL ANSWER", "its answer is untouched");
  assert.equal((parent.agents(["history", worker.id]).events as { kind: string }[]).filter(e => e.kind === "forget").length, 1);
  assert.equal((parent.agents(["status", worker.id]).workers[0] as Worker).request!.retirement, undefined, "status still shows the live request as it is");
});

test("forget --dead drops only the waiting answers whose worker has no pane, names what it kept, and fails only when it drops nothing", { skip, timeout: 40_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [lost, answered] } = parent.agents(["start", "committee", "--brief-file", f.brief]) as { workers: Worker[] };
  const { workers: [leaked] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  // Every answer is recorded on disk; only some workers lose their pane.
  for (const worker of [lost, answered, leaked]) writeOutcome(f, worker, null, "PROVIDER TEXT THAT MUST NOT BE PRINTED");
  await acceptAll(f, parent, [lost, answered, leaked]);
  const text = (args: string[]) => f.invoke(["agents", ...args], { ...parent.ordinary, HG_TEST_TEXT: "1" }, cli);
  assert.equal(registry(f, t).get(lost.id).worker.request!.result!.status, "provider_error");
  f.update(s => { s.panes = s.panes.filter(p => p.pane_id !== lost.paneId); s.agents = s.agents.filter(a => a.name !== lost.name); });
  assert.match(text(["results"]).stdout, /^3 answers waiting/);

  // (c) One pass: the lost pane goes, the live one is kept and named.
  const swept = f.json(["agents", "forget", "--dead", "--reason", "pane gone"], parent.ordinary, cli) as { ok: boolean; changed: boolean; forgotten: { workerId: string }[]; kept: { workerId: string; reason: string }[] };
  assert.equal(swept.ok, true);
  assert.deepEqual(swept.forgotten.map(row => row.workerId), [lost.id]);
  assert.deepEqual(swept.kept.map(row => [row.workerId, row.reason]).sort(),
    [[answered.id, "the worker still has a pane"], [leaked.id, "the worker still has a pane"]].sort());
  const again = text(["forget", "--dead"]);
  assert.equal(again.status, 1, "nothing dropped is a failure");
  const lines = again.stdout.trimEnd().split("\n");
  assert.equal(lines.length, 3, "a head line and one keep line per live worker");
  assert.match(lines[0]!, /^0 rows forgotten, 2 kept$/);
  assert.ok(lines.slice(1).every(line => /^keep [0-9a-f]{8} [0-9a-f]{8} · the worker still has a pane$/.test(line)));
  assert.ok(!again.stdout.includes("PROVIDER TEXT"), "no reply text is ever printed");
  assert.match(text(["results"]).stdout, /^2 answers waiting/);
  assert.ok(text(["results"]).stdout.includes(answered.id.slice(0, 8)));
  assert.ok(!text(["results"]).stdout.includes(lost.id.slice(0, 8)), "the forgotten row is gone from the queue");

  // A worker with no pane whose answer nobody judged is still dropped: the rule
  // protects a live pane's answer, not a record nobody can open any more.
  f.update(s => {
    for (const pane of [answered.paneId, leaked.paneId]) {
      s.panes = s.panes.filter(p => p.pane_id !== pane);
    }
    s.agents = s.agents.filter(a => ![answered.name, leaked.name].includes(a.name));
  });
  const dry = f.json(["agents", "forget", "--dead", "--dry-run"], parent.ordinary, cli) as { changed: boolean; dryRun: boolean; forgotten: { workerId: string }[] };
  assert.equal(dry.changed, false, "a dry run reports no change even when rows qualify");
  assert.equal(dry.dryRun, true);
  const ids = dry.forgotten.map(row => row.workerId).sort();
  assert.deepEqual(ids, [answered.id, leaked.id].sort(), "every waiting answer of a worker with no pane is listed");
  assert.equal(registry(f, t).get(answered.id).worker.request!.retirement, undefined, "and none of them is written");
  const done = f.json(["agents", "forget", "--dead"], parent.ordinary, cli) as { ok: boolean; forgotten: { workerId: string }[] };
  assert.equal(done.ok, true);
  assert.deepEqual(done.forgotten.map(row => row.workerId).sort(), ids);
  assert.match(text(["results"]).stdout, /^0 answers waiting/);
  assert.match(text(["results", "-a"]).stdout, /^3 answers \(retired workers included\)/);

  // A worker another Pi conversation owns is never touched by the sweep, and is
  // not even named: another parent's queue is not this pane's.
  await parent.start("someone-else");
  const foreign = text(["forget", "--dead"]);
  assert.equal(foreign.status, 1);
  assert.equal(foreign.stdout.trimEnd(), "0 rows forgotten");
  assert.ok(!foreign.stdout.includes(answered.id.slice(0, 8)), "another parent's workers never appear in this pane's sweep");
});

test("results --verify matches a callback's IDs and reads a request's proof again; reply prints a request's last answer, whole with --full", { skip, timeout: 30_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [first, second] } = parent.agents(["start", "committee", "--brief-file", f.brief]) as { workers: Worker[] };
  const long = `FINDINGS (answered)\n${"evidence line\n".repeat(900)}last line`;
  writeWork(f, first, long);
  // The second worker's file holds the prompt and a message with a call still open when Herdr reports the turn complete.
  const prompt = f.calls().find(c => c[1] === "prompt" && c[2] === second.name)![3] as string;
  const open = [
    { type: "message", id: "u", parentId: null, message: { role: "user", content: prompt } },
    { type: "message", id: "a1", parentId: "u", message: { role: "assistant", stopReason: "stopUse", content: [{ type: "text", text: "CANDIDATE (work to accept): reading the diff" }, { type: "toolCall", id: "t1", name: "read", arguments: { path: "diff" } }] } },
  ];
  writeFileSync(sessionFile(f, second), jsonl([{ type: "session", version: 3, id: second.id }, ...open]));
  f.update(s => Object.assign(s.agents.find(a => a.name === second.name)!, { agent_status: "idle", state_change_seq: 3, completion_seq: 3 }));
  parent.wakeEvent(first.paneId);
  parent.settle();
  await parent.until(() => parent.callbacks.length === 1);
  parent.wakeEvent(second.paneId);
  parent.settle();
  for (const deadline = performance.now() + 9_000; delivery(f, second.id).outcome !== "unverified_reply" && performance.now() < deadline;) await delay(50);
  assert.equal(delivery(f, second.id).outcome, "unverified_reply", "nothing conclusive inside the grace window ends as unverified");
  parent.settle();
  await parent.until(() => parent.callbacks.length === 2);
  assert.match(parent.callbacks[1].content, /"status":"unverified_reply"/);

  // --verify: the IDs of a callback against the registry, and where each reply stands.
  const text = (args: string[]) => f.invoke(["agents", ...args], { ...parent.ordinary, HG_TEST_TEXT: "1" }, cli);
  const verified = parent.agents(["results", "--verify"]) as { waiting: number; match: boolean; workers: (Worker & { request: { verify: Record<string, unknown> } })[] };
  assert.equal(verified.match, true);
  assert.equal(verified.waiting, 2);
  const byWorker = (w: Worker) => verified.workers.find(x => x.id === w.id)!.request.verify;
  assert.deepEqual([byWorker(first).status, byWorker(first).source, byWorker(first).unverified], ["reply", "registry", false]);
  assert.equal((byWorker(first).reply as string).length, 4000, "the registry's reply stays bounded; --full and reply <id> --full give the rest");
  assert.equal(byWorker(first).workflowId, first.workflowId);
  assert.equal(byWorker(first).requestId, activeRequest(first).id);
  // Nothing conclusive on disk: the registry's verdict stands and the read says so.
  assert.deepEqual([byWorker(second).status, byWorker(second).source, byWorker(second).unverified, byWorker(second).inconclusive], ["unverified_reply", "registry", true, true]);
  assert.equal(byWorker(second).registry, "unverified_reply");
  assert.equal(byWorker(second).unverifiedText, "CANDIDATE (work to accept): reading the diff", "text that is not an answer is named as such");
  assert.equal(byWorker(second).reply, undefined);
  const shown = text(["results", "--verify"]);
  assert.equal(shown.status, 0, shown.stderr);
  assert.match(shown.stdout, /verify {5}reply from registry · registry reply/);
  assert.match(shown.stdout, /verify {5}unverified_reply from registry \(transcript re-read inconclusive\) · registry unverified_reply\n {3}unverified text, not an answer:\n {3}CANDIDATE \(work to accept\): reading the diff/);
  const narrowed = parent.agents(["results", "--verify", "--worker", second.id.slice(0, 8)]) as { waiting: number; match: boolean };
  assert.deepEqual([narrowed.waiting, narrowed.match], [1, true]);
  const stray = parent.agents(["results", "--verify", "--request", "00000000-0000-4000-8000-000000000000"]) as { waiting: number; match: boolean };
  assert.deepEqual([stray.waiting, stray.match], [0, false], "a request ID this pane never issued does not match");
  assert.equal(text(["results", "--verify", "--request", "nope"]).status, 0, "a non-matching ID is an answer, not a failure");
  assert.match(text(["results", "--verify", "--worker", "deadbeef"]).stderr, /Unknown worker ID/);

  // reply: the registry's answer, whole on request.
  const bounded = parent.agents(["reply", first.id]) as { status: string; source: string; reply: string; truncated: boolean };
  assert.deepEqual([bounded.status, bounded.source, bounded.truncated], ["reply", "registry", true]);
  assert.equal(bounded.reply.length, 4000);
  const whole = parent.agents(["reply", first.id, "--full"]) as { reply: string; truncated: boolean };
  assert.equal(whole.reply, long, "--full prints the whole answer from its file");
  assert.equal(whole.truncated, false);
  assert.equal(text(["reply", first.id, "--full"]).stdout, `${long}\n`, "text output is the answer itself");
  const cut = text(["reply", first.id]).stdout;
  assert.equal(cut.startsWith(`${long.slice(0, 4000)}\n\n(the first 4000 characters; --full prints the whole answer)\n`), true, "text output names the cut and the way to the whole answer");

  // reply before the registry has one: the proof is read again, and what is not an answer is not printed as one.
  const pending = parent.agents(["reply", second.id]) as { status: string; source: string; verified: boolean; reply: string | null; unverifiedText: string | null; inconclusive?: boolean };
  assert.deepEqual([pending.status, pending.source, pending.inconclusive, pending.verified, pending.reply, pending.unverifiedText], ["unverified_reply", "registry", true, false, null, "CANDIDATE (work to accept): reading the diff"]);
  assert.match(text(["reply", second.id]).stdout, /^No verified reply for request [0-9a-f-]+: unverified_reply\./);

  // The turn completes on disk after the window: the same proof now reads the answer, without a new callback.
  appendFileSync(sessionFile(f, second), jsonl([
    { type: "message", id: "r1", parentId: "a1", message: { role: "toolResult", toolCallId: "t1", toolName: "read", content: [{ type: "text", text: "diff read" }], isError: false } },
    { type: "message", id: "a2", parentId: "r1", message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text: "CANDIDATE (work to accept): the diff is sound" }] } },
  ]));
  const late = parent.agents(["results", "--verify", "--worker", second.id]) as { workers: (Worker & { request: { verify: Record<string, unknown> } })[] };
  assert.deepEqual([late.workers[0]!.request.verify.status, late.workers[0]!.request.verify.source, late.workers[0]!.request.verify.unverified, late.workers[0]!.request.verify.reply],
    ["reply", "transcript", false, "CANDIDATE (work to accept): the diff is sound"]);
  const answered = parent.agents(["reply", second.id]) as { status: string; source: string; verified: boolean; reply: string };
  assert.deepEqual([answered.status, answered.source, answered.verified, answered.reply], ["reply", "transcript", true, "CANDIDATE (work to accept): the diff is sound"]);
  assert.equal(text(["reply", second.id]).stdout, "CANDIDATE (work to accept): the diff is sound\n", "text output is the answer itself");
  assert.equal(parent.callbacks.length, 2, "reading the proof again delivers nothing twice");
  parent.settle();
  const kept = registry(f, t).get(second.id).worker.request!;
  assert.deepEqual([kept.result!.status, kept.delivery!.outcome], ["unverified_reply", "unverified_reply"], "a read does not rewrite the registry's verdict or what the parent accepted");
});

test("a provider error is classed for the parent and never quoted; the session's model, who changed it, the parent's verdict and --jq; history tells the whole story", { skip, timeout: 40_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [worker] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  const sent = f.calls().find(c => c[1] === "prompt" && c[2] === worker.name)![3] as string;
  const at = (ms: number) => new Date(ms).toISOString();
  // Worker creation can precede dispatch by seconds under load. Anchor the
  // transcript to the actual request rather than assuming a startup latency.
  const { startedAt } = activeRequest(worker);
  // The session was launched on the profile's model; the turn ended on a usage cap with a reset time.
  writeFileSync(sessionFile(f, worker), jsonl([
    { type: "session", version: 3, id: worker.id, timestamp: at(startedAt) },
    { type: "model_change", id: "m1", parentId: null, timestamp: at(startedAt + 1), provider: "openai-codex", modelId: "gpt-6.1-terra" },
    { type: "thinking_level_change", id: "t1", parentId: "m1", timestamp: at(startedAt + 2), thinkingLevel: "high" },
    { type: "message", id: "u", parentId: "t1", message: { role: "user", content: sent } },
    { type: "message", id: "a", parentId: "u", timestamp: at(startedAt + 3), message: { role: "assistant", stopReason: "error", content: [], provider: "openai-codex", model: "gpt-6.1-terra", thinkingLevel: "high",
      errorMessage: "HTTP 429: usage limit reached for this model, resets in 90 minutes. HIDDEN PROVIDER DETAILS" } },
  ]));
  f.update(s => Object.assign(s.agents.find(a => a.name === worker.name)!, { agent_status: "idle", state_change_seq: 3, completion_seq: 3 }));
  parent.wakeEvent(worker.paneId);
  parent.settle();
  await parent.until(() => parent.callbacks.length === 1);
  const callback = parent.callbacks[0].content;
  assert.match(callback, /"status":"provider_error"/);
  assert.match(callback, /"error":\{"class":"usage_limit","message":"usage_limit \(429\): usage cap reached; lifts at 20[0-9-]+T[0-9:.]+Z"(,"resetAt":"[^"]+")?\}/);
  assert.match(callback, /"model":\{"model":"openai-codex\/gpt-6.1-terra","thinking":"high"\}/);
  assert.doesNotMatch(callback, /HIDDEN PROVIDER DETAILS|resets in 90 minutes/, "the provider's words are classed, not forwarded");

  // status: the error by its class, the model the answer ran on, and the model the session runs on now.
  type Shown = Worker & { sessionModel: { model: string; thinking: string; source: string; modelChangedAt: string }; request: Worker["request"] & { error: { class: string; message: string; resetAt?: string }; model: { model: string; thinking?: string }; verdict?: { decision: string; note: string } } };
  const shown = () => (parent.agents(["status", worker.id]) as { workers: Shown[] }).workers[0]!;
  assert.deepEqual([shown().request.error.class, shown().request.model.model, shown().request.model.thinking], ["usage_limit", "openai-codex/gpt-6.1-terra", "high"]);
  const resetAt = shown().request.error.resetAt;
  assert.ok(resetAt && Date.parse(resetAt) > Date.now() + 80 * 60_000, "the reset time the provider stated is kept");
  assert.deepEqual([shown().sessionModel.model, shown().sessionModel.thinking, shown().sessionModel.source], ["openai-codex/gpt-6.1-terra", "high", "launch"]);

  // A change made in the pane, after the turn: status names who did it.
  appendFileSync(sessionFile(f, worker), jsonl([
    { type: "model_change", id: "m2", parentId: "a", timestamp: at(Date.now()), provider: "zai", modelId: "glm-5.3-flash" },
    { type: "thinking_level_change", id: "t2", parentId: "m2", timestamp: at(Date.now() + 1), thinkingLevel: "max" },
  ]));
  assert.deepEqual([shown().sessionModel.model, shown().sessionModel.thinking, shown().sessionModel.source], ["zai/glm-5.3-flash", "max", "pane"]);
  const text = (args: string[]) => f.invoke(["agents", ...args], { ...parent.ordinary, HG_TEST_TEXT: "1" }, cli);
  const line = text(["status", worker.id]);
  assert.equal(line.status, 0, line.stderr);
  assert.match(line.stdout, new RegExp(`${worker.id.slice(0, 8)} advisor +\\S+ +\\S+ .* · zai/glm-5.3-flash max \\(changed in pane\\) · usage_limit \\(429\\): usage cap reached; lifts at `));
  assert.doesNotMatch(line.stdout, /HIDDEN PROVIDER DETAILS/);

  // --jq prints one field by path and evaluates nothing.
  const field = (path: string) => text(["status", worker.id, "--jq", path]);
  assert.equal(field("workers.0.request.error.class").stdout, "usage_limit\n");
  assert.equal(field("workers.0.sessionModel.source").stdout, "pane\n");
  assert.equal(field("workers.0.request.error").stdout, JSON.stringify(shown().request.error) + "\n");
  assert.equal(field("online").stdout, "true\n");
  assert.deepEqual([field("workers.0.request.reply").status, field("workers.0.request.reply").stderr], [1, "herdgate agents: --jq: no field reply\n"]);
  const injected = field("workers.0.request.error.class; touch /tmp/x");
  assert.deepEqual([injected.status, injected.stderr], [1, "herdgate agents: --jq: no field class; touch /tmp/x\n"], "a path is looked up, never run");

  // verdict: written to the request's report, never sent to the worker.
  const promptsBefore = f.calls().filter(c => c[1] === "prompt" || c[1] === "send-keys").length;
  const verdict = parent.agents(["verdict", worker.id, "reject — usage limit, not a rate limit: no retry, change the model"]) as { ok: boolean; verdict: { decision: string; note: string; requestId: string }; worker: Shown };
  assert.deepEqual([verdict.ok, verdict.verdict.decision, verdict.verdict.note, verdict.verdict.requestId], [true, "reject", "usage limit, not a rate limit: no retry, change the model", activeRequest(worker).id]);
  assert.equal(verdict.worker.request.verdict!.decision, "reject");
  assert.equal(JSON.parse(readFileSync(activeRequest(verdict.worker).reportPath!, "utf8")).verdict.decision, "reject", "the report on disk carries it");
  assert.equal(shown().request.verdict!.decision, "reject");
  assert.match(text(["verdict", worker.id, "accept"]).stdout, /verdict accept · request [0-9a-f]{8} · recorded \d\d-\d\d \d\d:\d\d:\d\d \(written to the report; nothing sent\)\n$/);
  assert.match(text(["verdict", worker.id, "maybe later"]).stderr, /Start the verdict with accept, reject, need evidence, defer/);
  assert.equal(f.calls().filter(c => c[1] === "prompt" || c[1] === "send-keys").length, promptsBefore, "a verdict sends nothing to the worker");
  assert.equal(parent.callbacks.length, 1, "a verdict is not a result and wakes nobody");

  // history: spawn, the model it launched on, the request with its outcome, error class and model, the pane change, the verdict.
  const history = parent.agents(["history", worker.id]) as { events: Record<string, unknown>[]; since: string | null; worker: Shown };
  assert.equal(history.since, null);
  // The dispatch begins before Pi writes its first entry, so the request leads the launch model here.
  assert.deepEqual(history.events.map(e => e.kind), ["spawn", "request", "model", "thinking", "model", "thinking", "verdict", "verdict"]);
  const [spawn, request, launchModel, , paneModel, , refused, judged] = history.events as [{ mode: string; profile: string }, Record<string, unknown>, { model: string; source: string }, unknown, { model: string; source: string; compactions: number; at: number }, unknown, { decision: string }, { decision: string; requestId: string }];
  assert.deepEqual([spawn.mode, spawn.profile], ["advisor", null], "the fixture's profile names no model; the launch model comes from the transcript");
  assert.deepEqual([launchModel.model, launchModel.source], ["openai-codex/gpt-6.1-terra", "launch"]);
  assert.deepEqual([request.requestId, request.outcome, (request.error as { class: string }).class, request.model, request.thinking, request.verdict, request.current], [activeRequest(worker).id, "provider_error", "usage_limit", "openai-codex/gpt-6.1-terra", "high", "accept", true]);
  assert.equal(typeof request.endedAt, "number");
  assert.deepEqual([paneModel.model, paneModel.source, paneModel.compactions], ["zai/glm-5.3-flash", "pane", 0]);
  assert.deepEqual([refused.decision, judged.decision, judged.requestId], ["reject", "accept", activeRequest(worker).id], "every verdict stays on the timeline; the request keeps the latest");
  const story = text(["history", worker.id]);
  assert.equal(story.status, 0, story.stderr);
  const [head, count, spawnLine, requestLine, errorLine, verdictLine] = story.stdout.split("\n");
  assert.match(head, new RegExp(`^${worker.id.slice(0, 8)} advisor +\\S+ +\\S+ .* · zai/glm-5.3-flash max \\(changed in pane\\)`));
  assert.equal(count, "   8 events");
  assert.match(spawnLine, /^\d\d-\d\d \d\d:\d\d:\d\d spawn advisor · advisor$/);
  assert.match(requestLine, /^\d\d-\d\d \d\d:\d\d:\d\d request [0-9a-f]{8} \(current\) · settled · ended \d\d-\d\d \d\d:\d\d:\d\d · provider_error · openai-codex\/gpt-6.1-terra high$/);
  assert.match(errorLine, /^   usage_limit \(429\): usage cap reached; lifts at 20[0-9-]+T[0-9:.]+Z$/);
  assert.equal(verdictLine, "   verdict accept");
  assert.doesNotMatch(story.stdout, /HIDDEN PROVIDER DETAILS/);
  // --since keeps only what happened from that moment.
  const since = new Date((paneModel.at as number) + 1).toISOString();
  const recent = parent.agents(["history", worker.id, "--since", since]) as { events: Record<string, unknown>[]; since: string };
  assert.deepEqual([recent.since, recent.events.map(e => e.kind)], [since, ["thinking", "verdict", "verdict"]], "the thinking change written 1 ms after the model change is in; all before is out");
  assert.deepEqual((parent.agents(["history", worker.id, "--since", "2999-01-01"]) as { events: unknown[] }).events, [], "a date in the future leaves nothing");
  const span = parent.agents(["history", worker.id, "--since", "1s"]) as { since: string };
  assert.ok(Date.now() - Date.parse(span.since) <= 1_500, "a span is counted back from now");
  assert.match(text(["history", worker.id, "--since", "yesterday"]).stderr, /Give --since as/);
  assert.equal(text(["history", worker.id, "--jq", "events.0.kind"]).stdout, "spawn\n");

  // After retire the request stays on record with its verdict, and the report keeps it.
  parent.settle();
  await parent.until(() => delivery(f, worker.id).phase === "accepted");
  parent.settle();
  assert.equal((parent.agents(["retire", worker.id]) as { changed: boolean }).changed, true);
  assert.equal((parent.agents(["verdict", worker.id, "defer — look again after the model change"]) as { verdict: { decision: string } }).verdict.decision, "defer");
  const after = (parent.agents(["history", worker.id]) as { events: { kind: string; verdict?: string; retired?: { by: string } }[] }).events;
  assert.deepEqual(after.filter(e => e.kind === "request").map(e => [e.verdict, e.retired?.by]), [["defer", "parent"]], "the latest verdict replaces the earlier one on the same request; retirement is on the timeline");
  assert.equal(JSON.parse(readFileSync(reportFileFor(f, worker), "utf8")).verdict.decision, "defer");
});

// A verdict on a request whose record has left the registry goes to the report alone.
test("annotateReport writes only the verdict and keeps everything else as recorded", { skip }, t => {
  const f = fixture(t);
  const requestId = randomUUID();
  const path = join(f.state, "reports", WORKER_ID, `${requestId}.json`);
  mkdirSync(dirname(path), { recursive: true });
  writeReport(f.state, { id: WORKER_ID, workflowId: randomUUID(), role: "advisor", mode: "advisor", cwd: f.dir, status: "closed", request: { id: requestId, phase: "settled", at: 1, startedAt: 1, result: { status: "reply", reply: "ok" }, reportPath: path } } as never);
  const before = readFileSync(path, "utf8");
  const verdict = { decision: "accept", note: "fine", at: 5, requestId, by: "parent" } as const;
  annotateReport(path, WORKER_ID, requestId, { verdict });
  const after = JSON.parse(readFileSync(path, "utf8"));
  assert.deepEqual(after.verdict, verdict);
  assert.deepEqual({ ...after, verdict: undefined }, { ...JSON.parse(before), verdict: undefined });
  assert.throws(() => annotateReport(path, WORKER_ID, requestId, { result: { status: "reply" } } as never), /Invalid report annotation/);
  assert.throws(() => annotateReport(path, WORKER_ID, randomUUID(), { verdict }), /identity mismatch|No durable report/);
});

test("send on a closed worker reopens its saved conversation and sends the brief as a new request, in one command, under the restore checks and the new-request rule", { skip, timeout: 40_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [worker] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  const first = activeRequest(worker).id;
  const text = (args: string[]) => f.invoke(["agents", ...args], { ...parent.ordinary, HG_TEST_TEXT: "1" }, cli);
  writeOutcome(f, worker, [{ type: "text", text: "FINDINGS (answered)\nfirst turn" }]);
  parent.wakeEvent(worker.paneId);
  parent.settle();
  await parent.until(() => delivery(f, worker.id).phase === "accepted");
  parent.settle();
  assert.equal(registry(f, t).get(worker.id).worker.profile.model, undefined, "the fixture's profile names no model");

  // The result is queued for the parent conversation; the parent then moves to another one, and the worker is closed.
  await parent.start("elsewhere");
  assert.equal(delivery(f, worker.id).waiting, undefined, "already accepted: nothing is queued any more");
  assert.equal((parent.agents(["close", worker.id]) as { changed: boolean }).changed, true);
  assert.equal(registry(f, t).get(worker.id).worker.status, "closed");
  const starts = () => f.calls().filter(c => c[0] === "agent" && c[1] === "start");
  const prompts = () => f.calls().filter(c => c[0] === "agent" && c[1] === "prompt");
  assert.equal(starts().length, 1);

  // One command: reopen on the saved conversation, then the new brief. No model is chosen, nothing of the old turn is replayed.
  const sent = parent.agents(["send", worker.id, "Next step: check the second file"]) as { ok: boolean; reopened: boolean; worker: Worker };
  assert.deepEqual([sent.ok, sent.reopened], [true, true]);
  assert.equal(starts().length, 2, "reopened once");
  const reopen = starts()[1]!;
  assert.ok(reopen.includes("--session") && reopen.includes(sessionFile(f, worker)), "the saved conversation is resumed");
  assert.ok(!reopen.includes("--model"), "the model is the record's, never chosen for the parent");
  assert.equal(prompts().length, 2);
  assert.ok(String(prompts()[1]![3]).endsWith("Next step: check the second file"), "the new brief, nothing of the old one");
  assert.notEqual(sent.worker.request!.id, first, "a new request");
  assert.equal(sent.worker.status, "working");
  assert.equal(sent.worker.request!.phase, "working");
  const record = registry(f, t).get(worker.id).worker;
  assert.deepEqual([record.log!.at(-1)!.kind, (record.log!.at(-1) as { then?: string }).then], ["restore", "send"]);
  const story = text(["history", worker.id]);
  assert.match(story.stdout, /\d\d-\d\d \d\d:\d\d:\d\d restore → send\n/);
  const reopenedText = text(["send", worker.id, "and again"]);
  assert.deepEqual([reopenedText.status, reopenedText.stderr], [1, "herdgate agents: Agent is not ready for a new prompt; read the pane or resolve its blocked/working state first\n"], "a busy worker is refused by the ordinary rule; no reopen");
  assert.equal(starts().length, 2, "an open worker is never reopened");

  // A queued result for a parent conversation that is gone blocks a plain send; --replace is the explicit way past it.
  await parent.start();
  const { workers: [second] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  writeOutcome(f, second, [{ type: "text", text: "FINDINGS (answered)\nsecond" }]);
  parent.wakeEvent(second.paneId);
  parent.settle();
  await parent.until(() => delivery(f, second.id).outcome === "reply");
  assert.equal(delivery(f, second.id).phase, "pending", "the callback turn is still queued while the parent Pi is busy");
  await parent.start("elsewhere-2");
  assert.equal(delivery(f, second.id).waiting, "parent_session", "queued for the conversation that requested it, which is no longer the parent's");
  assert.equal((parent.agents(["close", second.id]) as { changed: boolean }).changed, true);
  const before = starts().length;
  const blocked = text(["send", second.id, "not without --replace"]);
  assert.equal(blocked.status, 1);
  assert.match(blocked.stderr, /queued for a parent Pi conversation that is no longer live in this terminal; no new prompt was sent\. Read the worker, then use send --replace \(dashboard: send-new\) for a new request/);
  assert.equal(starts().length, before, "refused before anything was opened");
  const replaced = parent.agents(["send", second.id, "--replace", "a new request, the old answer read"]) as { ok: boolean; reopened: boolean; worker: Worker };
  assert.deepEqual([replaced.ok, replaced.reopened, starts().length], [true, true, before + 1]);
  assert.equal(delivery(f, second.id).waiting, undefined, "the new request is routed to the parent's current conversation");
  assert.equal(parent.callbacks.length, 1, "the superseded result is not delivered, and nothing else wakes the parent");

  // A worker lost mid-turn leaves an unsettled request: no plain send reopens it; --replace is a decision, not a replay.
  const { workers: [lost] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  writeFileSync(sessionFile(f, lost), JSON.stringify({ type: "session", version: 3, id: lost.id }) + "\n");
  f.update(s => { s.panes = s.panes.filter(p => p.pane_id !== lost.paneId); s.agents = s.agents.filter(a => a.name !== lost.name); });
  parent.wakeEvent(lost.paneId);
  assert.equal(registry(f, t).get(lost.id).worker.request!.phase, "unverified");
  const stale = starts().length;
  const refused = text(["send", lost.id, "try again"]);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /Previous submission is not settled; inspect the pane before using send-new for a new prompt/);
  assert.equal(starts().length, stale, "nothing opened for an unsettled turn");
  assert.equal(text(["send", lost.id, "x", "--replace"]).status, 1, "the fixture has no room for a fourth pane");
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

test("a retry policy resends the same brief after a rate limit without waking the parent; the parent hears once, when the chain ends", { skip, timeout: 40_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const policy = "rate_limit:retry 2 in 30-60s; *:stop";
  const { workers: [worker] } = parent.agents(["advisor", "--brief-file", f.brief, "--on-error", policy]) as { workers: Worker[] };
  assert.equal(activeRequest(worker).policy?.text, policy, "the request carries the policy it was given");
  const first = activeRequest(worker).id;
  const prompts = () => f.calls().filter(c => c[1] === "prompt" && c[2] === worker.name).map(c => c[3]);
  const current = () => activeRequest(f.status(worker.id)[0]);
  const scans = () => f.calls().filter(c => c[3] === "dev.herdgate.agents.inbox-scan").length;

  // A 429 ends the first attempt: recorded, held back from delivery, a retry scheduled for the minimum wait.
  writeOutcome(f, worker, null, "429 Too Many Requests; try again later");
  parent.wakeEvent(worker.paneId);
  parent.settle();
  await delay(200);
  assert.equal(parent.callbacks.length, 0, "an error the policy answers with a retry is not a result for the parent");
  const scheduled = current();
  assert.equal(scheduled.outcome, "provider_error");
  assert.equal(scheduled.error?.class, "rate_limit");
  assert.equal(scheduled.phase, "settled");
  assert.deepEqual({ phase: scheduled.retry!.phase, kind: scheduled.retry!.kind, n: scheduled.retry!.n, class: scheduled.retry!.class, limit: scheduled.retry!.limit, of: scheduled.retry!.of, counts: scheduled.retry!.counts },
    { phase: "scheduled", kind: "retry", n: 1, class: "rate_limit", limit: 2, of: first, counts: { rate_limit: 1 } });
  assert.ok(Math.abs(scheduled.retry!.dueAt! - Date.now() - 30_000) < 5_000, "the first wait is the minimum");
  assert.deepEqual(scheduled.delivery, { phase: "pending" }, "nothing is queued for the parent");
  const text = f.invoke(["agents", "status", worker.id], { ...parent.ordinary, HG_TEST_TEXT: "1" }, cli).stdout;
  assert.match(text, /settled · return pending · retry 1\/2 scheduled after 30s \(rate_limit\) at \d\d-\d\d \d\d:\d\d:\d\d · rate_limit \(429\)/);
  assert.equal(parent.agents(["status", worker.id, "--jq", "workers.0.request.retry.n"]), 1);

  // The wait having passed, a sweep resends the same brief on the same Pi.
  const baseline = scans();
  retryDueNow(f, t, worker);
  await parent.until(() => scans() > baseline);
  parent.wakeEvent(worker.paneId);
  assert.equal(prompts().length, 2, "one more prompt");
  assert.equal(prompts()[1], prompts()[0], "the same brief, not a new one");
  const attempt = current();
  assert.notEqual(attempt.id, first, "a new request, as every submission is");
  assert.ok(["submitted", "working"].includes(attempt.phase), attempt.phase);
  assert.deepEqual({ phase: attempt.retry!.phase, n: attempt.retry!.n, of: attempt.retry!.of, class: attempt.retry!.class, counts: attempt.retry!.counts },
    { phase: "attempt", n: 1, of: first, class: "rate_limit", counts: { rate_limit: 1 } });
  assert.equal(attempt.policy?.text, policy, "the chain keeps its policy");

  // A second 429 schedules the last retry, after the maximum wait.
  appendFailure(f, worker, "429 rate limit exceeded");
  parent.wakeEvent(worker.paneId);
  parent.settle();
  await delay(200);
  assert.equal(parent.callbacks.length, 0);
  const second = current();
  assert.equal(second.retry!.n, 2);
  assert.ok(Math.abs(second.retry!.dueAt! - Date.now() - 60_000) < 5_000, "the wait grows to the maximum");
  retryDueNow(f, t, worker);
  parent.wakeEvent(worker.paneId);
  assert.equal(prompts().length, 3, "the second retry");
  assert.equal(parent.callbacks.length, 0);

  // The third attempt answers: one callback, saying how many retries it took.
  appendExchange(f, worker, "FINDINGS third time lucky");
  parent.wakeEvent(worker.paneId);
  parent.settle();
  await parent.until(() => parent.callbacks.length === 1);
  const payload = JSON.parse(parent.callbacks[0].content.slice(parent.callbacks[0].content.indexOf("{")));
  assert.deepEqual({ status: payload.status, retries: payload.retries, retriedFor: payload.retriedFor, requestId: payload.requestId }, { status: "reply", retries: 2, retriedFor: "rate_limit", requestId: current().id });
  assert.equal(prompts().length, 3, "nothing is sent after the answer");
  const history = f.invoke(["agents", "history", worker.id], { ...parent.ordinary, HG_TEST_TEXT: "1" }, cli).stdout;
  assert.match(history, /request \w+ · settled · ended [^\n]* · provider_error[^\n]*\n\s+rate_limit \(429\): rate limited\n\s+retry 1\/2 scheduled after 30s \(rate_limit\)/);
  assert.match(history, /retry 2\/2 scheduled after 60s \(rate_limit\)/, "the second wait grew to the maximum");
  assert.match(history, /retry 1 sent \(rate_limit\) · request/);
  assert.match(history, /retry 2\/2 \(rate_limit\)/);
});

test("a model rule changes the model, reopens the worker on its conversation and resends the brief; the same cap on the new model ends the chain with one callback", { skip, timeout: 40_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [worker] } = parent.agents(["advisor", "--brief-file", f.brief, "--on-error", "usage_limit:model zai/glm-5.3-flash max; *:stop"]) as { workers: Worker[] };
  const first = activeRequest(worker).id;
  const prompts = () => f.calls().filter(c => c[1] === "prompt" && c[2] === worker.name).map(c => c[3]);
  // The provider states a reset five hours away: another model does not wait for the old one's cap.
  writeOutcome(f, worker, null, "You hit the usage limit; try again in 5 hours");
  parent.wakeEvent(worker.paneId);
  parent.settle();
  await delay(200);
  assert.equal(parent.callbacks.length, 0);
  const firstReport = JSON.parse(readFileSync(reportFileFor(f, worker).replace(activeRequest(registry(f, t).get(worker.id).worker).id, first), "utf8")) as { retry: Record<string, unknown>; result: { error: { resetAt?: string } } };
  assert.ok(firstReport.result.error.resetAt, "the provider's reset time is kept as a fact of the error");
  assert.deepEqual({ kind: firstReport.retry.kind, n: firstReport.retry.n, model: firstReport.retry.model, thinking: firstReport.retry.thinking, forReset: firstReport.retry.forReset, due: (firstReport.retry.dueAt as number) <= Date.now() },
    { kind: "model", n: 1, model: "zai/glm-5.3-flash", thinking: "max", forReset: false, due: true }, "another model is due at once");
  assert.equal(prompts().length, 2, "the sweep that recorded the error also executed the due retry");
  // The open Pi keeps its model: its idle pane is closed, then the conversation resumes on the new model.
  const calls = f.calls();
  const close = calls.find(c => c[1] === "close" && c[0] === "pane");
  assert.ok(close, "the idle pane was closed first");
  const start = calls.filter(c => c[1] === "start").at(-1)!;
  assert.ok(start.includes("zai/glm-5.3-flash") && start.includes("--thinking") && start.includes("max"), "the relaunch runs the policy's model");
  assert.ok(start.includes("--session") && !start.includes("--session-id"), "on the saved conversation");
  assert.equal(prompts().length, 2);
  assert.equal(prompts()[1], prompts()[0], "the same brief");
  const record = registry(f, t).get(worker.id).worker;
  assert.equal(record.profile.model, "zai/glm-5.3-flash");
  assert.equal(record.profile.thinking, "max");
  assert.deepEqual(record.log.filter((e: { kind: string }) => ["close", "model", "restore"].includes(e.kind)).map((e: { kind: string; by?: string; then?: string; for?: string }) => [e.kind, e.by, e.then, e.for]),
    [["close", undefined, undefined, "retry"], ["model", "policy", undefined, undefined], ["restore", undefined, "retry", undefined]]);
  assert.equal(activeRequest(record).retry!.of, first);
  assert.equal(activeRequest(record).retry!.kind, "model", "the attempt says what kind of retry it is");
  parent.settle();
  await delay(100);
  assert.equal(parent.callbacks.length, 0, "still nothing for the parent");
  // The cap again, on the new model: the rule has fired once, so the chain ends and the error is delivered once.
  appendFailure(f, worker, "usage limit reached");
  parent.wakeEvent(record.paneId);
  parent.settle();
  await parent.until(() => parent.callbacks.length === 1);
  const payload = JSON.parse(parent.callbacks[0].content.slice(parent.callbacks[0].content.indexOf("{")));
  assert.deepEqual({ status: payload.status, retries: payload.retries, retriedFor: payload.retriedFor, error: payload.error.class, model: payload.model.model },
    { status: "provider_error", retries: 1, retriedFor: "usage_limit", error: "usage_limit", model: "chiase/terra" });
  assert.equal(prompts().length, 2, "no third attempt");
});

test("a policy never touches an unverified outcome, a bad policy is refused before any pane, a close ends the chain, and agents.json supplies the default", { skip, timeout: 40_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const prompts = () => f.calls().filter(c => c[1] === "prompt").length;
  // An invalid policy is refused before any pane exists.
  const refused = f.invoke(["agents", "advisor", "A brief.", "--on-error", "rate_limit:retry 99"], parent.ordinary, cli);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /retry count for rate_limit must be 1 to 10/);
  assert.ok(!f.calls().some(c => ["create", "split", "start", "prompt"].includes(c[1])), "refused before any pane existed");

  // An unverified outcome is delivered as such, whatever the policy: nothing is repeated on a guess.
  const { workers: [unverified] } = parent.agents(["advisor", "Read only.", "--on-error", "*:retry 3 in 1m"]) as { workers: Worker[] };
  const sent = f.calls().filter(c => c[1] === "prompt" && c[2] === unverified.name).at(-1)![3];
  writeFileSync(sessionFile(f, unverified), jsonl([{ type: "session", version: 3, id: unverified.id }, promptRow("u", "some other prompt"), replyRow("a", "NOT THE ANSWER")]));
  f.update(s => Object.assign(s.agents.find(a => a.name === unverified.name)!, { agent_status: "idle", state_change_seq: 3, completion_seq: 3 }));
  parent.wakeEvent(unverified.paneId);
  parent.settle();
  await parent.until(() => parent.callbacks.length === 1);
  assert.match(parent.callbacks[0].content, /"status":"unverified_reply"/);
  assert.equal(activeRequest(f.status(unverified.id)[0]).retry, undefined, "no retry for an unverified read");

  // The parent's own close ends a retry the policy had scheduled.
  const { workers: [closed] } = parent.agents(["advisor", "Read only.", "--on-error", "rate_limit:retry 3 in 30s"]) as { workers: Worker[] };
  writeOutcome(f, closed, null, "429 Too Many Requests");
  parent.wakeEvent(closed.paneId);
  parent.settle();
  await delay(150);
  assert.equal(activeRequest(f.status(closed.id)[0]).retry?.phase, "scheduled");
  const before = prompts();
  assert.equal((parent.agents(["close", closed.id]) as { ok: boolean }).ok, true);
  assert.equal(activeRequest(f.status(closed.id)[0]).retry?.stopped, "closed");
  retryDueNow(f, t, closed);
  parent.wakeEvent(closed.paneId);
  await delay(150);
  assert.equal(prompts(), before, "nothing is resent after the parent closed the worker");
  assert.match(f.invoke(["agents", "status", closed.id], { ...parent.ordinary, HG_TEST_TEXT: "1" }, cli).stdout, /retry stopped \(closed\)/);

  // agents.json supplies the default; --on-error none asks for none.
  writeFileSync(join(f.config, "agents.json"), JSON.stringify({ v: 1, profiles: {}, policies: { default: "usage_limit:retry 1 in 30s" } }));
  const { workers: [ defaulted, none ] } = parent.agents(["committee", "Look at this."]) as { workers: Worker[] };
  assert.equal(activeRequest(defaulted).policy?.text, "usage_limit:retry 1 in 30s", "the machine's default policy");
  assert.equal(activeRequest(none).policy?.text, "usage_limit:retry 1 in 30s");
  const { workers: [explicit] } = parent.agents(["advisor", "Look again.", "--on-error", "none"]) as { workers: Worker[] };
  assert.equal(activeRequest(explicit).policy, undefined, "none");
  writeFileSync(join(f.config, "agents.json"), JSON.stringify({ v: 1, profiles: {}, policies: { default: "rate_limit:retry 99" } }));
  const broken = f.invoke(["agents", "advisor", "Look again."], parent.ordinary, cli);
  assert.equal(broken.status, 1);
  assert.match(broken.stderr, /agents\.json policies\.default: Policy: the retry count for rate_limit must be 1 to 10/);
});

// The automatic-retire tests wait for real quiet periods and real workers. Measured alone on this 4-core box
// (2026-12-21, load 4-6): 13.0 s, 17.2 s and 14.5 s - the longest sat 0.75 s under the old 18 s, and under the
// full suite (906 s that day) two of them were cancelled at the budget. The budget leaves room for a loaded box.
const AUTO_RETIRE_MS = 45_000;

test("an accepted, idle and unfocused workflow is retired automatically as a group after its quiet period", { skip, timeout: AUTO_RETIRE_MS }, async t => {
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
    assert.ok(dueAt! - Date.now() > 2 * 60_000 && dueAt! - Date.now() <= 3 * 60_000, "status counts the quiet period from the last accepted result");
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

test("send --attach copies local files into the worker's checkout under the request id and names them in the brief; an unreadable, oversized, duplicate or too many files are refused before anything is sent", { skip }, t => {
  const f = fixture(t);
  f.repo();
  const [worker] = f.start("handoff", "--worktree", "task/attach");
  writeOutcome(f, worker, [{ type: "text", text: "STARTED" }]);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a]);
  const shot = join(f.dir, "shot.png");
  writeFileSync(shot, png);
  const notes = join(f.dir, "notes.md");
  writeFileSync(notes, "# notes\n");
  const brief = join(f.dir, "brief-attach.txt");
  writeFileSync(brief, "Look at the screenshot and the notes");
  const prompts = () => f.calls().filter(c => c[1] === "prompt" && c[2] === worker.name).length;
  const before = prompts();
  const send = (...args: string[]) => f.invoke(["send", worker.id, "--brief-file", brief, ...args]);
  const refuse = (args: string[]) => { const r = send(...args); assert.equal(r.status, 1, r.stdout); return r.stderr; };
  assert.match(refuse(["--attach", join(f.dir, "missing.png")]), /not readable on this machine/);
  assert.match(refuse(["--attach", f.dir]), /not a regular file/);
  mkdirSync(join(f.dir, "sub"));
  writeFileSync(join(f.dir, "sub", "shot.png"), "other");
  assert.match(refuse(["--attach", shot, "--attach", join(f.dir, "sub", "shot.png")]), /Two attachments are named shot\.png/);
  writeFileSync(join(f.dir, "big.bin"), Buffer.alloc(5 * 1024 * 1024 + 1));
  assert.match(refuse(["--attach", join(f.dir, "big.bin")]), /larger than 5 MiB/);
  assert.match(refuse(["--attach", "a", "--attach", "b", "--attach", "c", "--attach", "d", "--attach", "e", "--attach", "f", "--attach", "g", "--attach", "h", "--attach", "i"]), /At most 8 files/);
  assert.equal(prompts(), before, "a refused attach sends nothing");
  assert.ok(!existsSync(join(worker.cwd, ".agents")), "a refused attach copies nothing");
  const sent = f.json(["send", worker.id, "--brief-file", brief, "--attach", shot, "--attach", notes]) as { ok: boolean; worker: Worker };
  assert.equal(sent.ok, true);
  const request = activeRequest(sent.worker);
  assert.deepEqual(request.attachments, [{ name: "shot.png", bytes: 7 }, { name: "notes.md", bytes: 8 }]);
  const prompt = f.calls().filter(c => c[1] === "prompt" && c[2] === worker.name).at(-1)![3];
  assert.match(prompt, new RegExp(`Look at the screenshot and the notes\\n\\nAttached files \\(copied into this checkout; open them by these paths relative to your cwd\\):\\n- \\.agents/attach/${request.id}/shot\\.png \\(7 bytes\\)\\n- \\.agents/attach/${request.id}/notes\\.md \\(8 bytes\\)$`));
  assert.deepEqual(readFileSync(join(worker.cwd, ".agents", "attach", request.id, "shot.png")), png, "the same bytes, in the checkout");
  assert.equal(readFileSync(join(worker.cwd, ".agents", "attach", request.id, "notes.md"), "utf8"), "# notes\n");
  assert.match(f.git("-C", worker.cwd, "status", "--short"), /^\?\? \.agents\/$/, "the copies are untracked files the plugin never commits");
  // The proof is the full prompt, so the reply verifies against it.
  appendExchange(f, worker, "SEEN BOTH");
  f.json(["status", worker.id]);
  assert.equal(activeRequest(f.status(worker.id)[0]).phase, "settled", "the attached names were part of the prompt the worker answered");
  // A second request gets its own directory; the first one stays.
  const again = f.json(["send", worker.id, "--brief-file", f.brief, "--attach", shot]) as { worker: Worker };
  const second = activeRequest(again.worker);
  assert.notEqual(second.id, request.id);
  assert.ok(existsSync(join(worker.cwd, ".agents", "attach", request.id, "notes.md")) && existsSync(join(worker.cwd, ".agents", "attach", second.id, "shot.png")));
});

test("handoff --from starts a fresh worker on a closed worker's work — its brief, transcript, report and branch are named in the new brief and the predecessor is marked handed off; an open worker or an unretired result refuses before anything opens", { skip, timeout: 20_000 }, async t => {
  const f = fixture(t);
  f.repo();
  const parent = testParent(f, t);
  await parent.start();
  const text = (args: string[]) => f.invoke(["agents", ...args], { ...parent.ordinary, HG_TEST_TEXT: "1" }, cli).stdout;
  const refuse = (args: string[]) => { const r = f.invoke(["agents", ...args], parent.ordinary, cli); assert.equal(r.status, 1, r.stdout); return r.stderr; };
  const { workers: [old] } = parent.agents(["start", "handoff", "--worktree", "task/carry", "--brief-file", f.brief]) as { workers: Worker[] };
  writeOutcome(f, old, [{ type: "text", text: "HALF DONE" }]);
  await acceptAll(f, parent, [old]);
  const next = join(f.dir, "carry-on.txt");
  writeFileSync(next, "Carry on from here");
  const opens = () => f.calls().filter(c => c[1] === "split" || c[1] === "prompt" || (c[0] === "worktree" && c[1] === "create")).length;
  const before = opens();
  assert.match(refuse(["start", "handoff", "--from", old.id, "--brief-file", next]), new RegExp(`Close ${old.id.slice(0, 8)} first: its pane, checkout and conversation must be free`));
  assert.match(refuse(["start", "advisor", "--from", old.id, "--brief-file", next]), /Use handoff --from <worker-id>/);
  assert.match(refuse(["start", "handoff", "--from", "beef", "--brief-file", next]), /Unknown worker ID/);
  parent.agents(["close", old.id, "--yes"]);
  assert.match(refuse(["start", "handoff", "--from", old.id, "--brief-file", next]), new RegExp(`Retire ${old.id.slice(0, 8)}'s result first`));
  assert.equal(opens(), before, "every refusal came before any pane, prompt or checkout");
  // The pane is already closed, so retire only records that the parent handled the result.
  const retired = parent.agents(["retire", old.id]) as { ok: boolean; worker: Worker };
  assert.equal(retired.ok, true);
  assert.equal(activeRequest(retired.worker).retirement?.phase, "closed");
  const { workers: [fresh] } = parent.agents(["start", "handoff", "--from", old.id, "--brief-file", next]) as { workers: Worker[] };
  assert.equal(fresh.takesOver?.id, old.id);
  assert.equal(fresh.branch, "task/carry", "the predecessor's branch is reused");
  assert.equal(fresh.cwd, old.cwd, "the same checkout, reopened from its branch");
  const request = registry(f, t).get(old.id).worker.request?.id ?? registry(f, t).get(old.id).worker.lastRequestId!;
  assert.ok(request, "the retired request is still named by the record");
  const prompt = f.calls().find(c => c[1] === "prompt" && c[2] === fresh.name)![3];
  assert.match(prompt, new RegExp(`Carry on from here\n\nYou take over the work of worker ${old.name} \\(${old.id}\\), whose own Pi conversation grew too large to continue in\\. Do not start its work from scratch\\.\n- Its original brief: [\\s\\S]*`));
  assert.match(prompt, new RegExp(`- Its conversation \\(read-only; large: read the last entries and any compaction summary, not the whole file\\): \\S+/fixture_${old.id}\\.jsonl\n- Its report of what it did: \\S+/reports/${old.id}/${request}\\.json\n- Its checkout: branch task/carry; no uncommitted work saved\nState what you take over and what is still open, then continue within your own scope and acceptance criteria\\.$`));
  const prior = registry(f, t).get(old.id).worker;
  assert.equal(prior.handedOff?.to, fresh.id);
  assert.equal(fresh.takesOver?.name, old.name);
  assert.match(text(["status", fresh.id]), new RegExp(` · takes over ${old.id.slice(0, 8)}`));
  assert.match(text(["status", old.id]), new RegExp(` · handed off to ${fresh.id.slice(0, 8)}`));
  assert.match(text(["history", old.id]), new RegExp(`handed off to ${fresh.id.slice(0, 8)}`));
  assert.match(refuse(["start", "handoff", "--from", old.id, "--worktree", "elsewhere", "--brief-file", next]), /worked on branch task\/carry; give that branch, or none to reuse it/);
});

test("hold keeps an open worker from auto-retire while the parent waits — until a time, until its next result, or until unhold — and never blocks the parent's own close", { skip, timeout: AUTO_RETIRE_MS }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const refused = (args: string[]) => { const r = f.invoke(["agents", ...args], parent.ordinary, cli); assert.equal(r.status, 1, r.stdout); return r.stderr; };
  const held = () => (f.json(["agents", "status", worker.id], parent.ordinary, cli).workers as Worker[])[0]!;
  const auto = () => activeRequest(held()).autoRetire;
  const { workers: [worker] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  writeOutcome(f, worker, [{ type: "text", text: "ANSWER ONE" }]);
  await acceptAll(f, parent, [worker]);
  // The quiet period has long passed: only the hold stands between the worker and its automatic retire.
  const past = () => {
    const store = registry(f, t);
    const row = store.get(worker.id);
    const { autoRetire: _ignored, ...request } = row.worker.request!;
    store.observe(row, { ...row.worker, request: { ...request, delivery: { ...request.delivery!, acceptedAt: Date.now() - 11 * 60_000 } } });
    parent.wakeEvent(worker.paneId);
  };
  assert.equal((parent.agents(["hold", worker.id]) as { changed: boolean; worker: Worker }).worker.hold?.mode, "manual");
  assert.deepEqual(auto(), { waiting: "hold" });
  past();
  assert.ok(!f.calls().some(c => c[1] === "close"), "a held worker is not retired");
  assert.match(f.invoke(["agents", "status", worker.id], { ...parent.ordinary, HG_TEST_TEXT: "1" }, cli).stdout, / · held \(unhold <id> to release\)/);
  // `until` takes a wait, a clock time (tomorrow when it already passed) or a date and time; anything else is refused.
  const until = parent.agents(["hold", worker.id, "until", "+5m"]) as { changed: boolean; worker: Worker };
  assert.equal(until.worker.hold?.mode, "until");
  assert.ok(until.worker.hold!.until! - Date.now() > 4 * 60_000, "the deadline is five minutes away");
  assert.match(until.worker.hold!.untilText!, /^\d\d\/\d\d \d\d:\d\d [+-]\d\d \(in 5m\)$/);
  assert.match(f.invoke(["agents", "status", worker.id], { ...parent.ordinary, HG_TEST_TEXT: "1" }, cli).stdout, / · held until \d\d\/\d\d \d\d:\d\d [+-]\d\d \(in 5m\)/);
  assert.match(refused(["hold", worker.id, "until", "yesterday"]), /hold until: not a time/);
  assert.match(refused(["hold", worker.id, "until", "2026-11-01 10:00"]), /already past/);
  assert.match(refused(["hold", worker.id, "until", "+9d"]), /more than a week/);
  assert.match(refused(["hold", worker.id, "until"]), /Use hold <id>/);
  assert.match(refused(["hold", worker.id, "forever"]), /Use hold <id>/);
  assert.deepEqual(held().hold ? { mode: held().hold!.mode } : null, { mode: "until" }, "a refused time changes nothing");
  // An expired deadline holds nothing.
  const store = registry(f, t);
  const row = store.get(worker.id);
  store.observe(row, { ...row.worker, hold: { ...row.worker.hold!, until: Date.now() - 1 } });
  assert.ok(auto()?.dueAt && auto()!.dueAt! <= Date.now(), "with the deadline gone only the ordinary rules remain: the overdue retire is due again");
  assert.equal(held().hold?.expired, true, "the record still shows the spent hold until a sweep prunes it");
  // `next-result` ends with the result it waited for; the quiet period then counts from that result.
  assert.equal((parent.agents(["hold", worker.id, "next-result"]) as { worker: Worker }).worker.hold?.mode, "next-result");
  assert.deepEqual(auto(), { waiting: "hold" });
  parent.agents(["send", worker.id, "--brief-file", f.brief]);
  assert.deepEqual(auto(), { waiting: "hold" }, "a request in flight under the hold");
  appendExchange(f, worker, "ANSWER TWO");
  await acceptAll(f, parent, [worker]);
  assert.equal(held().hold, undefined, "the result released the hold");
  assert.ok(auto()?.dueAt! > Date.now(), "a fresh quiet period counts from the new result");
  const history = f.invoke(["agents", "history", worker.id], { ...parent.ordinary, HG_TEST_TEXT: "1" }, cli).stdout;
  assert.match(history, /hold until \d\d-\d\d \d\d:\d\d:\d\d\n[\s\S]*hold next-result\n[\s\S]*unhold \(its result arrived\)/);
  assert.equal((parent.agents(["unhold", worker.id]) as { changed: boolean }).changed, false, "nothing to release");
  // A hold never blocks the parent's own close, and a closed worker has nothing to hold.
  assert.equal((parent.agents(["hold", worker.id]) as { changed: boolean }).changed, true);
  parent.agents(["close", worker.id, "--yes"]);
  assert.equal(held().status, "closed");
  assert.match(refused(["hold", worker.id]), /Only an open worker can be held/);
});

test("automatic retire waits for an unfocused, idle worker and never overrides --keep, a disabled setting or a newer request", { skip, timeout: AUTO_RETIRE_MS }, async t => {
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
  assert.ok(dueAt! - Date.now() > 2 * 60_000 && dueAt! - Date.now() <= 3 * 60_000, "the sibling's new result restarts the quiet period for the whole group");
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
  assert.ok(dueAt! - Date.now() > 2 * 60_000 && dueAt! - Date.now() <= 3 * 60_000, "the remaining member is scheduled by its own result");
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
  assert.equal(renderStatus({ online: false, workers: [], errorDetail: "server_not_running: api snapshot" }).split("\n")[1], "Herdr unavailable (server_not_running: api snapshot); displayed rows are stale.");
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

test("verify <id> runs the project's verification in the worker's checkout while no request is in flight, pins the report hash on the worker and sends it with the next result; a busy worker is refused; the same run is bound to the request as a proof", { skip, timeout: 40_000 }, async t => {
  const f = fixture(t);
  f.repo();
  const parent = testParent(f, t);
  await parent.start();
  const call = (args: string[]) => f.invoke(["agents", ...args], { ...parent.ordinary, HG_TEST_TEXT: "1" }, cli);
  const text = (args: string[]) => call(args).stdout;
  const gitIn = (cwd: string, ...args: string[]) => spawnSync("git", args, { cwd, env: f.env, encoding: "utf8" });
  const [wip] = f.start("handoff", "--worktree", "task/verify");
  writeOutcome(f, wip, [{ type: "text", text: "STARTED" }]);
  // The worker leaves an untracked file in its checkout: the end of the request's tree reads dirty (measured, not assumed).
  writeFileSync(join(wip.cwd, "scratch.txt"), "left behind by the worker\n");
  parent.wakeEvent(wip.paneId);
  assert.equal(activeRequest((parent.agents(["status", wip.id]) as { workers: Worker[] }).workers[0]).phase, "settled", "the opening brief is answered; the worker is idle");
  const head = gitIn(wip.cwd, "rev-parse", "HEAD").stdout.trim();
  const record = () => registry(f, t).get(wip.id).worker;
  // A worker without a checkout of its own has nothing to verify here: the parent runs it in its own directory and attaches.
  const [plain] = f.start("advisor");
  assert.match(call(["verify", plain.id]).stderr, /no checkout of its own.*--attach <dir>/);
  assert.match(call(["verify"]).stderr, /Use verify <id> \[--attach <dir>\] \[--request <request-id>\] \[-- <verify command>\]/);
  assert.match(call(["verify", plain.id, "--request", randomUUID(), "--", "true"]).stderr, /--request names the request an --attach is bound to/);
  // The default command is the project's own `npm run verify`; a repository without it runs and
  // fails, and a failed run is a run, not evidence.
  const failed = call(["verify", wip.id]);
  assert.equal(failed.status, 1, failed.stdout + failed.stderr);
  assert.match(failed.stdout, new RegExp(`${wip.id.slice(0, 8)} handoff\\s+\\S+\\s+.*\\n   verify exit 254 in \\d+ s · \\S+/verify/${wip.id}/\\d+\\n   command npm run verify -- --out \\S+\\n   no evidence: the command wrote no report\\.json and report\\.hash\\n   npm error code ENOENT\\n`), "npm's own exit and the tail of its output; the CLI exits 1");
  assert.equal(record().evidence, undefined);
  assert.equal(record().request!.verification, undefined, "a run without a report binds nothing");
  assert.match(text(["history", wip.id]), /verify 254\nhandoffs:\n   \S+ \S+ dispatched request [0-9a-f]{8} · parent → worker [0-9a-f]{8} \(cli\)\n   \S+ \S+ replied request [0-9a-f]{8} · worker [0-9a-f]{8} → parent · outcome: reply \(plugin\)\n$/, "the history says it ran and how it ended; the answered request's two handoff edges come last");
  // The parent's own command writes the report as the runner does: a job list, and report.hash as
  // the sha256 of the exact bytes of report.json. The plugin recomputes that hash (O7-1), so a made-up
  // one would pin no evidence; and the same run is bound to the request as a proof.
  const script = `printf '{${'"v":1,"startedAt":%s,"head":"%s","dirty":true,"exit":0,"jobs":[{"suite":"roster","build":"web","status":"pass","exit":0,"durationMs":10},{"suite":"fleet","build":"web","status":"pass","exit":0,"durationMs":20}],"summary":{"pass":2,"fail":0,"timeout":0,"refused":0,"skipped":0}'}}' "$(($(date +%s) * 1000))" "$(git rev-parse HEAD)" > {out}/report.json; printf 'sha256:%s' "$(sha256sum {out}/report.json | cut -d' ' -f1)" > {out}/report.hash; echo done in $(pwd)`;
  const ok = call(["verify", wip.id, "--", "sh", "-c", script]);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  const out = ok.stdout.match(/verify exit 0 in \d+ s · (\S+)\n/)?.[1]!;
  const hash = readFileSync(join(out, "report.hash"), "utf8").trim();
  assert.match(hash, /^sha256:[0-9a-f]{64}$/);
  assert.equal(hash, "sha256:" + createHash("sha256").update(readFileSync(join(out, "report.json"))).digest("hex"), "report.hash is the sha256 of the saved file");
  const first = activeRequest(wip);
  assert.match(ok.stdout, new RegExp(`verify exit 0 in \\d+ s · ${out}\\n   evidence ${head.slice(0, 8)} \\(dirty working tree\\) · ${hash}\\n   report ${join(out, "report\\.json")} · 2 pass, 0 fail, 0 timeout, 0 refused, 0 skipped\\n   travels with the next result and callback\\n   request ${first.id.slice(0, 8)} · verified \\(run\\) · HEAD matches the request's tree at its end\n$`));
  const evidence = record().evidence!;
  assert.deepEqual({ head: evidence.head, dirty: evidence.dirty, reportHash: evidence.reportHash, exit: evidence.exit, path: evidence.path },
    { head, dirty: true, reportHash: hash, exit: 0, path: join(out, "report.json") });
  assert.match(text(["status", wip.id]), new RegExp(`verified ${head.slice(0, 8)} \\(dirty working tree\\) · ${hash} · ${join(out, "report\\.json")}`));
  assert.match(text(["history", wip.id]), new RegExp(`verify 0 · ${hash} @ ${head.slice(0, 8)} · verified`));
  // (ix) The same run, bound to the request it measured: `source: "run"`; compact wherever the request is shown, whole in `report`.
  const bound = record().request!;
  assert.equal(bound.verification.source, "run");
  assert.equal(bound.verification.status, "verified");
  assert.deepEqual(bound.verification.request, { workflowId: wip.workflowId, workerId: wip.id, requestId: first.id });
  assert.equal(bound.verification.headMatch, true, "the checkout's HEAD is the request's tree at its end");
  assert.equal(bound.verification.suites.length, 2);
  assert.equal(bound.tree.headAtStart, head, "read before the prompt left");
  assert.equal(bound.tree.headAtEnd, head, "read once, when the request first settled");
  assert.equal(bound.tree.dirtyAtEnd, true, "the worktree's own uncommitted state");
  assert.equal(bound.tree.branch, "task/verify");
  assert.equal(bound.tree.cwd, wip.cwd);
  const shown = parent.agents(["status", wip.id]) as { workers: (Worker & { request: { verification: Record<string, unknown> } })[] };
  assert.equal(shown.workers[0]!.request.verification.status, "verified");
  assert.ok(!("suites" in shown.workers[0]!.request.verification), "ls/status carry the compact proof: no suites");
  assert.match(text(["status", wip.id]), new RegExp(`· verify verified \\(run\\)`));
  const whole = parent.agents(["report", wip.id]) as { requestId: string; verification: { status: string; suites: unknown[]; source: string }; tree: { headAtStart: string; headAtEnd: string } };
  assert.equal(whole.requestId, first.id);
  assert.deepEqual([whole.verification.status, whole.verification.source, whole.verification.suites.length], ["verified", "run", 2]);
  assert.deepEqual([whole.tree.headAtStart, whole.tree.headAtEnd], [head, head]);
  const gathered = parent.agents(["results", "-a"]) as { workers: (Worker & { request: { verification: { status: string } | null } })[] };
  assert.equal(gathered.workers.find(w => w.id === wip.id)!.request.verification?.status, "verified", "results names the request's verification, compact");
  assert.ok(!("suites" in gathered.workers.find(w => w.id === wip.id)!.request.verification!));
  assert.match(text(["results"]), new RegExp(`verification verified \\(run\\) · ${hash} @ ${head.slice(0, 8)}`));
  // While a request is in flight the checkout is the worker's; verify waits.
  const sent = parent.agents(["send", wip.id, "Look at the report and answer"]) as { ok: boolean; worker: Worker };
  assert.equal(sent.ok, true);
  const request = activeRequest(sent.worker);
  assert.equal(request.evidence?.reportHash, hash, "the request records the evidence the checkout carried when it left");
  assert.equal(request.verification, undefined, "the proof belongs to the request it measured, not to the next one");
  assert.match(call(["verify", wip.id, "--", "true"]).stderr, /still on request .*; verify runs between requests/);
  assert.match(call(["verify", wip.id, "--attach", out]).stderr, /still on request .*; attach the run after that request settles/);
  // The answer carries it to the parent's callback and to the result's record.
  appendExchange(f, wip, "EVIDENCE SEEN");
  parent.wakeEvent(wip.paneId);
  parent.settle();
  await parent.until(() => parent.callbacks.some(c => c.content.includes(request.id)));
  const callback = parent.callbacks.find(c => c.content.includes(request.id))!;
  const payload = JSON.parse(callback.content.slice(callback.content.indexOf("{")));
  assert.deepEqual({ status: payload.status, evidence: payload.evidence.reportHash, head: payload.evidence.head }, { status: "reply", evidence: hash, head });
  assert.match(text(["results"]), new RegExp(`evidence\\s+${head.slice(0, 8)} \\(dirty working tree\\) · ${hash}`), "results names the evidence with the answer");
  assert.doesNotMatch(text(["results"]), /verification verified/, "the follow-up request has no proof of its own; the evidence line is the worker's");
  assert.match(text(["status", wip.id]), new RegExp(`request ${request.id}`));
  // A run whose report was edited after its hash was written is `unbound`: no evidence, a proof that says so.
  const tampered = join(f.dir, "tampered");
  mkdirSync(tampered, { recursive: true });
  const bytes = readFileSync(join(out, "report.json"));
  writeFileSync(join(tampered, "report.json"), Buffer.concat([bytes, Buffer.from(" ")]));
  writeFileSync(join(tampered, "report.hash"), hash + "\n");
  const edited = call(["verify", wip.id, "--attach", tampered, "--request", first.id]);
  assert.equal(edited.status, 1, edited.stdout + edited.stderr);
  assert.match(edited.stdout, new RegExp(`\\n   verify attached · unbound · ${tampered}\\n   request ${first.id.slice(0, 8)} \\(an earlier request; written to its report file\\) · unbound \\(attach\\)\\n   not evidence: report\\.json differs from what report\\.hash recorded \\(${hash} against sha256:[0-9a-f]{64}\\): it changed after the run\\n   report ${join(tampered, "report\\.json")}\\n$`));
  assert.equal((parent.agents(["report", wip.id, "--request", first.id]) as { verification: { status: string; reportHash: string } }).verification.status, "unbound", "the latest attach wins, even to say unbound");
  assert.equal(record().evidence!.reportHash, hash, "an unbound report never becomes the worker's latest evidence");
});

// O7-1: `verify <id> --attach <dir> [--request <id>]` — a run made in the parent's directory (where a
// worker without a checkout works), bound to the request without running anything; the tree of the
// request read before the prompt left and once at its end; the five statuses by law.
test("verify --attach binds a run made in the parent's directory to a worker without a checkout: the hash is recomputed, the proof is the request's (compact in ls/status/results, whole in report), five statuses by law, a wrong request id changes nothing", { skip, timeout: 60_000 }, async t => {
  const f = fixture(t);
  f.repo();
  // The fixture's own files (the fake Herdr, its snapshot and call log, the run directories below) are
  // ignored by Git here, so the worker's directory reads clean at the request's end.
  writeFileSync(join(f.dir, ".gitignore"), "server.json\ncalls.jsonl\nherdr\nbrief.md\ngit-config\nstate/\nconfig/\nruns/\n");
  f.git("add", ".gitignore");
  f.git("commit", "-qm", "ignore the fixture");
  const headNow = f.git("rev-parse", "HEAD");
  const parent = testParent(f, t);
  await parent.start();
  const call = (args: string[]) => f.invoke(["agents", ...args], { ...parent.ordinary, HG_TEST_TEXT: "1" }, cli);
  // A refused call prints its reason on stderr and nothing on stdout: `json` is then an empty object.
  const jcall = (args: string[]) => { const r = f.invoke(["agents", ...args], parent.ordinary, cli); return { status: r.status, json: JSON.parse(r.stdout.trim() ? r.stdout : "{}") as Record<string, any>, stderr: r.stderr, stdout: r.stdout }; };
  const registry_ = () => registry(f, t);
  const record = (id: string) => registry_().get(id).worker;
  // A run directory as the runner leaves it: report.json + report.hash (the sha256 of the exact bytes), or a hash of the parent's choosing.
  const runDir = (report: object, recorded?: string) => {
    const dir = join(f.dir, "runs", randomUUID().slice(0, 8));
    mkdirSync(dir, { recursive: true });
    const bytes = `${JSON.stringify(report)}\n`;
    writeFileSync(join(dir, "report.json"), bytes);
    writeFileSync(join(dir, "report.hash"), `${recorded ?? "sha256:" + createHash("sha256").update(bytes).digest("hex")}\n`);
    return dir;
  };
  const hashOf = (dir: string) => readFileSync(join(dir, "report.hash"), "utf8").trim();
  const job = (suite: string, status: string, extra: object = {}) => ({ suite, build: "web", status, exit: status === "pass" ? 0 : 1, durationMs: 10, ...extra });
  const reportOf = (jobs: object[], extra: object = {}) => ({ v: 1, startedAt: Date.now() - 5000, finishedAt: Date.now() - 1000, head: headNow, dirty: false, exit: 0, worktree: f.dir,
    runner: { node: process.version, platform: process.platform }, jobs, summary: { pass: 2, fail: 0, timeout: 0, refused: 0, skipped: 0 }, ...extra });
  const passed = [job("roster", "pass"), job("fleet", "pass")];
  const [worker] = f.start("advisor");
  const first = activeRequest(worker);
  // (vii) The tree is read before the prompt leaves: the branch and HEAD the worker starts from; the end is not read yet.
  assert.deepEqual(first.tree, { cwd: f.dir, branch: "main", headAtStart: headNow });
  // A request still in flight refuses the attach, whatever directory is offered.
  const pending = call(["verify", worker.id, "--attach", runDir(reportOf(passed))]);
  assert.equal(pending.status, 1);
  assert.match(pending.stderr, /still on request .*; attach the run after that request settles/);
  writeOutcome(f, worker, [{ type: "text", text: "CANDIDATE: nothing to run here" }]);
  parent.wakeEvent(worker.paneId);
  const settled = parent.agents(["status", worker.id]).workers[0];
  assert.equal(activeRequest(settled).phase, "settled");
  // (vii) Once the request first reached its final phase, the end of its tree was read: same HEAD, nothing uncommitted.
  assert.deepEqual({ ...activeRequest(settled).tree }, { cwd: f.dir, branch: "main", headAtStart: headNow, headAtEnd: headNow, dirtyAtEnd: false });
  assert.equal(registry(f, t).get(worker.id).worker.request.tree.headAtEnd, headNow);
  // (i) The run the parent made in its own directory, attached: verified, bound to the right three IDs, HEAD matches.
  const dir = runDir(reportOf(passed));
  const dirHash = hashOf(dir);
  const missing = call(["verify", worker.id, "--attach", join(f.dir, "nowhere")]);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /nowhere holds no readable v1 report\.json with a report\.hash beside it; nothing was attached/);
  const attached = jcall(["verify", worker.id, "--attach", dir]);
  assert.equal(attached.status, 0, attached.stdout + attached.stderr);
  assert.equal(attached.json.ok, true);
  assert.equal(attached.json.attached, true);
  assert.equal(attached.json.exitCode, 0);
  assert.equal(attached.json.status, "verified");
  const proof = attached.json.verification;
  assert.equal(proof.source, "attach");
  assert.deepEqual(proof.request, { workflowId: worker.workflowId, workerId: worker.id, requestId: first.id });
  assert.deepEqual(attached.json.request, { workflowId: worker.workflowId, workerId: worker.id, requestId: first.id, tree: { cwd: f.dir, branch: "main", headAtStart: headNow, headAtEnd: headNow, dirtyAtEnd: false }, historical: false });
  assert.equal(proof.headMatch, true);
  assert.equal(proof.reportHash, dirHash);
  assert.equal(proof.headSha, headNow);
  assert.equal(proof.worktree, f.dir, "what the runner measured, not the worker's checkout");
  assert.deepEqual(proof.runner, { node: process.version, platform: process.platform });
  assert.match(proof.ranAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/, "epoch milliseconds become ISO");
  assert.match(proof.finishedAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.match(proof.boundAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.equal(proof.suites.length, 2);
  assert.deepEqual(proof.summary, { pass: 2, fail: 0, timeout: 0, refused: 0, skipped: 0, total: 2 });
  assert.deepEqual(proof.findings, []);
  assert.equal(attached.json.worker.request.verification.status, "verified");
  assert.ok(!("suites" in attached.json.worker.request.verification), "the worker in the reply carries the compact form");
  assert.equal(attached.json.worker.evidence.reportHash, dirHash, "the worker's latest evidence comes from the proof");
  assert.equal(attached.json.worker.evidence.command, `attach ${dir}`);
  // The text form, from a second attach of the same run: the same proof, said in words.
  const attachedText = call(["verify", worker.id, "--attach", dir]);
  assert.equal(attachedText.status, 0, attachedText.stdout + attachedText.stderr);
  assert.match(attachedText.stdout, new RegExp(`\\n   verify attached · verified · ${dir}\\n   request ${first.id.slice(0, 8)} · verified \\(attach\\) · HEAD matches the request's tree at its end\\n   evidence ${headNow.slice(0, 8)} · ${dirHash}\\n   report ${join(dir, "report\\.json")} · 2 pass, 0 fail, 0 timeout, 0 refused, 0 skipped\\n   travels with the next result and callback\\n$`));
  assert.equal(record(worker.id).request.verification.status, "verified");
  assert.equal(record(worker.id).request.verification.suites.length, 2, "the record keeps the whole proof");
  assert.equal(record(worker.id).log.filter((e: { kind?: string }) => e.kind === "verify").length, 2, "each attach is one line in the history");
  // (vi) ls/status/results: compact; report: whole; both name the request's tree.
  for (const shown of [parent.agents(["ls"]) as { workers: (Worker & { request: { verification: Record<string, unknown> } })[] }, parent.agents(["status", worker.id]) as { workers: (Worker & { request: { verification: Record<string, unknown> } })[] }]) {
    const v = shown.workers.find(w => w.id === worker.id)!.request.verification;
    assert.equal(v.status, "verified");
    assert.ok(!("suites" in v), "no suite list outside `report`");
    assert.deepEqual(Object.keys(v).sort(), ["exit", "findings", "headMatch", "headSha", "reportHash", "source", "status", "summary"]);
  }
  const results = parent.agents(["results"]) as { workers: (Worker & { request: { verification: Record<string, unknown>; tree: unknown } })[] };
  assert.equal(results.workers[0]!.request.verification.status, "verified");
  assert.ok(!("suites" in results.workers[0]!.request.verification));
  assert.match(call(["results"]).stdout, new RegExp(`verification verified \\(attach\\) · ${dirHash} @ ${headNow.slice(0, 8)}`));
  assert.match(call(["status", worker.id]).stdout, / · verify verified \(attach\)/);
  const whole = parent.agents(["report", worker.id]) as { requestId: string; verification: { status: string; suites: unknown[]; source: string }; tree: { headAtStart: string; headAtEnd: string; dirtyAtEnd: boolean } };
  assert.equal(whole.requestId, first.id);
  assert.deepEqual([whole.verification.status, whole.verification.source, whole.verification.suites.length], ["verified", "attach", 2]);
  assert.deepEqual(whole.tree, { cwd: f.dir, branch: "main", headAtStart: headNow, headAtEnd: headNow, dirtyAtEnd: false });
  // (viii) The history keeps the attach.
  assert.match(call(["history", worker.id]).stdout.split("\nhandoffs:")[0]!, new RegExp(`verify attached · verified · ${dirHash} @ ${headNow.slice(0, 8)}\\s*$`), "the last event line; the handoff block follows it");
  // (ii) A report edited after its hash was written is unbound: exit 1, ok false, the proof says so, the evidence stays.
  const editedDir = join(f.dir, "runs", "edited");
  mkdirSync(editedDir, { recursive: true });
  const editedBytes = `${JSON.stringify(reportOf(passed))}\n `; // one byte added after the run: the same report to the eye, not the same bytes
  writeFileSync(join(editedDir, "report.json"), editedBytes);
  writeFileSync(join(editedDir, "report.hash"), dirHash + "\n");
  const edited = jcall(["verify", worker.id, "--attach", editedDir]);
  assert.equal(edited.status, 1, edited.stdout + edited.stderr);
  assert.equal(edited.json.ok, false);
  assert.equal(edited.json.attached, false);
  assert.equal(edited.json.status, "unbound");
  assert.equal(edited.json.exitCode, 1);
  assert.equal(edited.json.verification.reportHash, "sha256:" + createHash("sha256").update(editedBytes).digest("hex"), "the hash the plugin recomputed, not the recorded one");
  assert.match(edited.json.reason, /differs from what report\.hash recorded/);
  const editedText = call(["verify", worker.id, "--attach", editedDir]);
  assert.equal(editedText.status, 1);
  assert.match(editedText.stdout, new RegExp(`\\n   verify attached · unbound · ${editedDir}\\n   request ${first.id.slice(0, 8)} · unbound \\(attach\\)\\n   not evidence: report\\.json differs from what report\\.hash recorded \\(${dirHash} against ${edited.json.verification.reportHash}\\): it changed after the run\\n   report ${join(editedDir, "report\\.json")}\\n$`));
  assert.equal(record(worker.id).request.verification.status, "unbound", "the latest attach wins, even to say unbound");
  assert.equal(record(worker.id).evidence.reportHash, dirHash, "an unbound report is not the worker's latest evidence");
  assert.match(call(["history", worker.id]).stdout, new RegExp(`verify attached · unbound · sha256:[0-9a-f]{64} @ ${headNow.slice(0, 8)} \\(report edited after the run\\)\n`));
  // A report.hash that is not a sha256 at all is unbound too.
  const malformed = jcall(["verify", worker.id, "--attach", runDir(reportOf(passed), "not-a-hash")]);
  assert.equal(malformed.status, 1);
  assert.match(malformed.json.reason, /missing or not sha256/);
  // (v) The law, in order: partial (a suite skipped for --only), dry_run, failed (exit 1), unbound (no job).
  const byLaw = (jobs: object[], extra: object = {}, status: string, exit: number) => {
    const result = jcall(["verify", worker.id, "--attach", runDir(reportOf(jobs, extra))]);
    assert.equal(result.json.status, status, JSON.stringify(result.json.verification ?? result.json));
    assert.equal(result.status, exit, `${status}: exit 0 once bound, 1 when unbound`);
    assert.equal(result.json.ok, status === "verified");
    assert.equal(record(worker.id).request.verification.status, status);
    return result.json.verification;
  };
  const partial = byLaw([job("roster", "pass"), job("fleet", "skipped", { build: null, skipKind: "selected", reason: "not selected (--only)" })], {}, "partial", 0);
  assert.equal(partial.summary.skipped, 1);
  assert.equal(partial.suites[1].skipKind, "selected");
  assert.equal(partial.headMatch, true);
  const knownFail = byLaw([job("roster", "pass"), job("fleet", "skipped", { build: null, skipKind: "known_fail", reason: "known fail: flaky" })], {}, "verified", 0);
  assert.equal(knownFail.summary.skipped, 1, "a known fail left out does not keep a run from being verified");
  const dry = byLaw([{ suite: "roster", build: "web", status: "queued" }], { dryRun: true, exit: null }, "dry_run", 0);
  assert.equal(dry.dryRun, true);
  assert.equal(dry.exit, null, "a dry run owes no exit code");
  assert.deepEqual(dry.suites.map((s: { status?: string; skipKind?: string | null }) => [s.status, s.skipKind]), [["skipped", null]], "a queued job is listed as not run");
  const failed = byLaw([job("roster", "pass"), job("fleet", "fail", { reason: "✖ fleet renders", log: "logs/fleet-web.log" })], { exit: 1 }, "failed", 0);
  assert.deepEqual(failed.findings, [{ suite: "fleet", build: "web", status: "fail", reason: "✖ fleet renders", log: "logs/fleet-web.log" }]);
  assert.equal(record(worker.id).evidence!.exit, 1, "a failed run is still the latest evidence: a run happened");
  const timeout = byLaw([job("fleet", "timeout", { reason: "timeout after 900 s" })], { exit: 1 }, "failed", 0);
  assert.equal(timeout.findings[0].status, "timeout");
  const refused = byLaw([job("fleet", "refused", { exit: null, reason: "2 leftover tab(s) in the fixture" })], {}, "failed", 0);
  assert.equal(refused.findings[0].status, "refused");
  const noJobs = byLaw([], {}, "unbound", 1);
  assert.match(noJobs.reportHash, /^sha256:/);
  const noExit = byLaw(passed, { exit: null }, "unbound", 1);
  assert.equal(noExit.status, "unbound");
  // Restore a verified proof for the request, then follow up: a second request, answered.
  byLaw(passed, {}, "verified", 0);
  // (iii) A request id that is not on record is refused before anything changes.
  const before = JSON.stringify(record(worker.id));
  const stray = randomUUID();
  const wrong = jcall(["verify", worker.id, "--attach", runDir(reportOf(passed)), "--request", stray]);
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, new RegExp(`Worker ${worker.id.slice(0, 8)} has no request ${stray} on record; nothing was changed`));
  assert.equal(JSON.stringify(record(worker.id)), before, "not the log, not the evidence, not the proof");
  const notAnId = jcall(["verify", worker.id, "--attach", runDir(reportOf(passed)), "--request", "nope"]);
  assert.equal(notAnId.status, 1);
  assert.match(notAnId.stderr, /--request must be the full ID of a request of worker/);
  const sent = parent.agents(["send", worker.id, "A second look"]) as { ok: boolean; worker: Worker };
  const second = activeRequest(sent.worker);
  assert.notEqual(second.id, first.id);
  assert.deepEqual(second.tree, { cwd: f.dir, branch: "main", headAtStart: headNow }, "the second request's tree is read at its own start");
  assert.equal(second.verification, undefined, "the proof of the first request does not travel with the second");
  // The second request is still in flight: the attach waits, also for an earlier request.
  assert.match(call(["verify", worker.id, "--attach", dir, "--request", first.id]).stderr, /still on request/);
  appendExchange(f, worker, "SECOND ANSWER");
  parent.wakeEvent(worker.paneId);
  assert.equal(activeRequest(parent.agents(["status", worker.id]).workers[0]).phase, "settled");
  assert.deepEqual({ ...activeRequest(parent.agents(["status", worker.id]).workers[0]).tree }, { cwd: f.dir, branch: "main", headAtStart: headNow, headAtEnd: headNow, dirtyAtEnd: false }, "the second request's end is read once it settles");
  // (iv) An earlier request, named: the proof goes into its report file, and `report --request` reads it back.
  const earlier = join(f.dir, "runs", "earlier");
  mkdirSync(earlier, { recursive: true });
  const bytes = `${JSON.stringify(reportOf([job("roster", "pass"), job("kit", "skipped", { build: null, skipKind: "builds", reason: "builds kit not in --builds" })]))}\n`;
  writeFileSync(join(earlier, "report.json"), bytes);
  writeFileSync(join(earlier, "report.hash"), "sha256:" + createHash("sha256").update(bytes).digest("hex") + "\n");
  const attachedEarlier = jcall(["verify", worker.id, "--attach", earlier, "--request", first.id]);
  assert.equal(attachedEarlier.status, 0, attachedEarlier.stdout + attachedEarlier.stderr);
  assert.equal(attachedEarlier.status === 0 && attachedEarlier.json.verification.status, "partial");
  assert.deepEqual([attachedEarlier.json.request.requestId, attachedEarlier.json.request.historical], [first.id, true]);
  const earlierText = call(["verify", worker.id, "--attach", earlier, "--request", first.id]);
  assert.equal(earlierText.status, 0, earlierText.stdout + earlierText.stderr);
  assert.match(earlierText.stdout, new RegExp(`\\n   verify attached · partial · ${earlier}\\n   request ${first.id.slice(0, 8)} \\(an earlier request; written to its report file\\) · partial \\(attach\\) · HEAD matches the request's tree at its end\\n   evidence ${headNow.slice(0, 8)} · sha256:[0-9a-f]{64}\\n   report ${join(earlier, "report\\.json")} · 1 pass, 0 fail, 0 timeout, 0 refused, 1 skipped\\n   travels with the next result and callback\\n$`));
  const file = join(f.state, "sessions", createHash("sha256").update(f.env.HERDR_SOCKET_PATH!).digest("hex"), "reports", worker.id, `${first.id}.json`);
  const saved = readReport(file, worker.id, first.id) as { verification: { status: string; source: string; request: { requestId: string } }; tree: { headAtEnd: string } };
  assert.equal(saved.verification.status, "partial", "in the earlier request's report file");
  assert.equal(saved.verification.source, "attach");
  assert.equal(saved.verification.request.requestId, first.id);
  assert.equal(saved.tree.headAtEnd, headNow);
  const read = parent.agents(["report", worker.id, "--request", first.id]) as { requestId: string; verification: { status: string; suites: { skipKind: string | null }[] } };
  assert.equal(read.requestId, first.id);
  assert.equal(read.verification.status, "partial");
  assert.deepEqual(read.verification.suites.map(s => s.skipKind), [null, "builds"]);
  const current = parent.agents(["report", worker.id]) as { requestId: string; verification?: { status: string } };
  assert.equal(current.requestId, second.id);
  assert.equal(current.verification, undefined, "the second request keeps no proof of the first");
  assert.equal(record(worker.id).request.verification, undefined, "the record of the second request is untouched");
  assert.equal(record(worker.id).request.tree.headAtEnd, headNow);
  // Without --request the current request is the target.
  const toCurrent = jcall(["verify", worker.id, "--attach", dir]);
  assert.equal(toCurrent.json.request.requestId, second.id);
  assert.equal(toCurrent.json.request.historical, false);
  assert.equal(record(worker.id).request.verification.status, "verified");
  // A directory that is not a run, and a command beside --attach, are refused.
  assert.match(call(["verify", worker.id, "--attach", dir, "--", "true"]).stderr, /reads a run that already happened; it takes no command/);
  assert.match(call(["verify", worker.id, "--attach", dir, "--attach", dir]).stderr, /verify takes one --attach/);
  // Node's own wording: the option is declared, its value is not.
  assert.match(call(["verify", worker.id, "--attach"]).stderr, /--attach <value>' argument missing/);
});

test("a worker whose directory is not a Git repository has a tree of nulls: unknown, never invented", { skip, timeout: 20_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const [worker] = f.start("advisor");
  assert.deepEqual(activeRequest(worker).tree, { cwd: f.dir, branch: null, headAtStart: null });
  writeOutcome(f, worker, [{ type: "text", text: "done" }]);
  parent.wakeEvent(worker.paneId);
  const shown = parent.agents(["status", worker.id]).workers[0];
  assert.equal(activeRequest(shown).phase, "settled");
  assert.deepEqual(activeRequest(shown).tree, { cwd: f.dir, branch: null, headAtStart: null, headAtEnd: null, dirtyAtEnd: null });
  const run = join(f.dir, "run");
  mkdirSync(run, { recursive: true });
  const bytes = `${JSON.stringify({ v: 1, startedAt: Date.now(), head: null, dirty: false, exit: 0, jobs: [{ suite: "roster", build: "web", status: "pass", exit: 0 }] })}\n`;
  writeFileSync(join(run, "report.json"), bytes);
  writeFileSync(join(run, "report.hash"), `sha256:${createHash("sha256").update(bytes).digest("hex")}\n`);
  const attached = f.invoke(["agents", "verify", worker.id, "--attach", run], parent.ordinary, cli);
  assert.equal(attached.status, 0, attached.stdout + attached.stderr);
  const proof = JSON.parse(attached.stdout).verification;
  assert.equal(proof.status, "verified");
  assert.equal(proof.headMatch, null, "no HEAD on either side: nothing to compare");
  assert.equal(proof.headSha, null);
  assert.equal(JSON.parse(attached.stdout).worker.request.tree.headAtEnd, null);
});

test("outside every Git repository a handoff lists its files from its own record, and --worktree names the reason before anything is opened", { skip }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const panesBefore = f.snapshotNow().panes.length;
  const args = ["agents", "handoff", `@${f.brief}`, "--worktree", "w/none"];
  const refused = f.invoke(args, parent.ordinary, cli);
  assert.equal(refused.status, 1, refused.stdout + refused.stderr);
  const [failed] = JSON.parse(refused.stdout).workers;
  assert.equal(failed.status, "launch_failed");
  assert.equal(failed.error, "worktree_commit_unavailable");
  assert.match(failed.errorDetail, /The calling directory is not in a Git repository, so --worktree has no commit to check out; call again without --worktree\. No prompt sent/);
  // The text the parent reads by default: the reason itself, not "a worker was started".
  const shown = f.invoke(args, { ...parent.ordinary, HG_TEST_TEXT: "1" }, cli);
  assert.equal(shown.status, 1, shown.stdout + shown.stderr);
  assert.match(shown.stdout, /handoff\s+launch_failed\s+· worktree_create: worktree_commit_unavailable\n   why: The calling directory is not in a Git repository, so --worktree has no commit to check out; call again without --worktree\. No prompt sent\n/);
  assert.doesNotMatch(shown.stdout + shown.stderr, /A worker was started without a verified result route/);
  assert.equal(f.snapshotNow().panes.length, panesBefore, "no pane is opened for a request that cannot be placed");
  assert.equal(f.calls().filter(c => c[1] === "prompt").length, 0, "no prompt left");

  const [worker] = f.start("handoff");
  const sent = f.calls().find(c => c[1] === "prompt" && c[2] === worker.name)!;
  assert.match(sent[3], /State the write scope you kept or relinquished, and list the files you created, changed or left untracked \(Git does not describe this directory: name them from your own tool calls\), so the parent can decide what to keep\./);
  assert.doesNotMatch(sent[3], /git status/, "the worker is not asked for a command that fails where it works");
  assert.deepEqual(activeRequest(worker).tree, { cwd: f.dir, branch: null, headAtStart: null }, "the tree is still recorded as unknown, never invented");
  for (const view of ["diff", "log"]) {
    const shown = f.invoke(["agents", view, worker.id], parent.ordinary, cli);
    assert.equal(shown.status, 1, shown.stdout + shown.stderr);
    assert.match(shown.stderr, new RegExp(`no checkout of its own .*nothing to show\\. recall ${worker.id.slice(0, 8)} lists the files its tool calls touched`), `${view} points at what does work there`);
  }
});

test("inside a repository a handoff is still asked for git status --short — in one without a commit as in one with it", { skip }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  // No commit yet: `git rev-parse --abbrev-ref HEAD` fails (exit 128) while `git status` works.
  f.git("init", "-q", "--initial-branch=main", "--template=");
  const [unborn] = f.start("handoff");
  let sent = f.calls().find(c => c[1] === "prompt" && c[2] === unborn.name)!;
  assert.match(sent[3], /left untracked \(git status --short\), so the parent can decide what to keep\./, "an unborn repository reads as unknown in the tree, not as a directory without Git");
  assert.deepEqual(activeRequest(unborn).tree, { cwd: f.dir, branch: null, headAtStart: null });
  assert.match(f.invoke(["agents", "diff", unborn.id], parent.ordinary, cli).stderr, /nothing to show/);

  const head = f.repo();
  const [born] = f.start("handoff");
  sent = f.calls().find(c => c[1] === "prompt" && c[2] === born.name)!;
  assert.match(sent[3], /left untracked \(git status --short\), so the parent can decide what to keep\./);
  assert.equal(activeRequest(born).tree?.headAtStart, head);
  // A repository, but a base that is not there: the other reason, in its own words.
  const panesBefore = f.snapshotNow().panes.length;
  const missing = f.invoke(["agents", "handoff", `@${f.brief}`, "--worktree", "w/none", "--base", "refs/heads/nope"], parent.ordinary, cli);
  assert.equal(missing.status, 1, missing.stdout + missing.stderr);
  const [unresolved] = JSON.parse(missing.stdout).workers;
  assert.equal(unresolved.error, "worktree_commit_unavailable");
  assert.match(unresolved.errorDetail, /refs\/heads\/nope is not a commit in [^;]+; pass --base as a ref of the repository the calling directory is in/);
  assert.ok(!unresolved.errorDetail.includes("${ref}"), "the ref is interpolated, never printed raw");
  assert.doesNotMatch(unresolved.errorDetail, /not in a Git repository/);
  assert.equal(f.snapshotNow().panes.length, panesBefore, "nothing opened for the base that is not there");
});

test("a request dispatched before trees were recorded is given none later: its tree stays unknown and a proof's headMatch is null, never read from the tree as it is now", { skip, timeout: 20_000 }, async t => {
  const f = fixture(t);
  f.repo();
  const headNow = f.git("rev-parse", "HEAD");
  const parent = testParent(f, t);
  await parent.start();
  const [worker] = f.start("advisor");
  // The record as the previous release left it: a request with no tree.
  await registry(f, t).control(worker.id, (current: Worker, save: (next: Worker) => void) => { save({ ...current, request: { ...current.request!, tree: undefined } }); });
  writeOutcome(f, worker, [{ type: "text", text: "done" }]);
  parent.wakeEvent(worker.paneId);
  const shown = parent.agents(["status", worker.id]).workers[0] as Worker;
  assert.equal(activeRequest(shown).phase, "settled");
  assert.equal(activeRequest(shown).tree, undefined, "the HEAD of the directory now is not the tree this request ended in");
  const run = join(f.dir, "run");
  mkdirSync(run, { recursive: true });
  const bytes = `${JSON.stringify({ v: 1, startedAt: Date.now(), head: headNow, dirty: false, exit: 0, jobs: [{ suite: "roster", build: "web", status: "pass", exit: 0 }] })}\n`;
  writeFileSync(join(run, "report.json"), bytes);
  writeFileSync(join(run, "report.hash"), `sha256:${createHash("sha256").update(bytes).digest("hex")}\n`);
  const attached = f.invoke(["agents", "verify", worker.id, "--attach", run], parent.ordinary, cli);
  assert.equal(attached.status, 0, attached.stdout + attached.stderr);
  const proof = JSON.parse(attached.stdout).verification;
  assert.equal(proof.status, "verified");
  assert.equal(proof.headMatch, null, "no tree at the request's end on record: nothing to compare the report's HEAD with");
  const whole = parent.agents(["report", worker.id]) as { tree?: unknown };
  assert.equal(whole.tree, undefined);
});

// ---- O7-2: RunUsage and RunEvent from the saved Pi conversation ----

// Rows with what Pi writes besides the text (O.7 §3): the user's submission time, each turn's generation
// start, duration and usage, each tool result's write time. Nothing here is the answer.
const T0 = Date.parse("2026-12-06T01:00:00.000Z");
const richUser = (id: string, prompt: string, at: number) => ({ type: "message", id, timestamp: new Date(at + 12).toISOString(), message: { role: "user", content: prompt, timestamp: at } });
const richTurn = (id: string, { at, durationMs = 1000, stopReason = "toolUse", blocks = [], usage }: { at: number; durationMs?: number; stopReason?: string; blocks?: object[]; usage: object }) =>
  ({ type: "message", id, timestamp: new Date(at + durationMs).toISOString(), message: { role: "assistant", content: blocks, provider: "fixture", model: "model-x", thinkingLevel: "high", usage, stopReason, timestamp: at, durationMs } });
const richResult = (id: string, callId: string, at: number, isError = false) =>
  ({ type: "message", id, timestamp: new Date(at).toISOString(), message: { role: "toolResult", toolCallId: callId, toolName: "bash", content: [{ type: "text", text: "SECRET RESULT" }], isError, durationMs: 100, timestamp: at } });
const richUsage = (input: number, output: number, cacheRead: number, total: number) => ({ input, output, cacheRead, cacheWrite: 0, reasoning: 0, totalTokens: input + output + cacheRead, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total, totalFromProvider: false } });
const chainFrom = (rows: object[], from: string | null) => { let parent = from; return rows.map(row => { const entry = { ...row, parentId: parent }; parent = (row as { id: string }).id; return entry; }); };
const idleNow = (f: ReturnType<typeof fixture>, w: Worker) => f.update(s => Object.assign(s.agents.find(a => a.name === w.name)!, { agent_status: "idle", state_change_seq: 9, completion_seq: 9 }));
const lastPrompt = (f: ReturnType<typeof fixture>, w: Worker) => f.calls().filter(c => c[1] === "prompt" && c[2] === w.name).at(-1)![3];
/** The worker's conversation as Pi keeps it once the request ran: the header, then `rows` from the start of the branch. */
const writeTrace = (f: ReturnType<typeof fixture>, w: Worker, rows: object[]) => { writeFileSync(sessionFile(f, w), jsonl([{ type: "session", version: 3, id: w.id, timestamp: new Date(T0 - 1000).toISOString(), cwd: f.dir }, ...chainFrom(rows, null)])); idleNow(f, w); };
/** A later exchange, chained to the conversation's last entry as Pi appends it. */
const appendTrace = (f: ReturnType<typeof fixture>, w: Worker, rows: object[]) => {
  const file = sessionFile(f, w);
  const leaf = (JSON.parse(readFileSync(file, "utf8").trim().split("\n").at(-1)!) as { id: string }).id;
  appendFileSync(file, jsonl(chainFrom(rows, leaf)));
  idleNow(f, w);
};
/** Two turns around one tool call, as a request that read a file and answered. */
const exchange = (tag: string, prompt: string, at: number) => [
  richUser(`u-${tag}`, prompt, at),
  richTurn(`a1-${tag}`, { at: at + 20, durationMs: 2000, blocks: [{ type: "toolCall", id: `c-${tag}`, name: "bash", arguments: { command: "SECRET ARGUMENT" } }], usage: richUsage(1000, 50, 200, 0.02) }),
  richResult(`t-${tag}`, `c-${tag}`, at + 2200),
  richTurn(`a2-${tag}`, { at: at + 2300, durationMs: 800, stopReason: "stop", blocks: [{ type: "text", text: "SECRET ANSWER" }], usage: richUsage(1100, 200, 400, 0.04) }),
];

test("trace <id> reads a request's timeline from the saved Pi conversation — events with Pi's times, usage with its tokens and cost, no text; report carries the usage; an earlier request of a closed worker traces from the proof in its report file", { skip, timeout: 60_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const call = (args: string[]) => f.invoke(["agents", ...args], { ...parent.ordinary, HG_TEST_TEXT: "1" }, cli);
  const jcall = (args: string[]) => { const r = f.invoke(["agents", ...args], parent.ordinary, cli); return { status: r.status, json: JSON.parse(r.stdout.trim() ? r.stdout : "{}") as Record<string, any>, stderr: r.stderr, stdout: r.stdout }; };
  const [worker] = f.start("advisor");
  const first = activeRequest(worker);
  writeTrace(f, worker, [...exchange("1", lastPrompt(f, worker), T0), { type: "compaction", id: "k-1", timestamp: new Date(T0 + 4000).toISOString(), summary: "SECRET SUMMARY", firstKeptEntryId: "u-1", tokensBefore: 3000 }]);
  parent.wakeEvent(worker.paneId);
  assert.equal(activeRequest((parent.agents(["status", worker.id]) as { workers: Worker[] }).workers[0]).phase, "settled");
  // The text form, as `report` prints: one line of usage, one line per event, and where the next page starts.
  const shown = call(["trace", worker.id]);
  assert.equal(shown.status, 0, shown.stdout + shown.stderr);
  assert.match(shown.stdout, new RegExp(`\\n   trace request ${first.id.slice(0, 8)}\\n   2 turns · fixture/model-x high · 2,950 tokens \\(in 2,100, out 250, cache read 600, write 0, reasoning 0\\) · cost \\$0\\.0600 \\(Pi's price table, not an invoice\\) · context 1,500 / unknown · 1 tool call, 0 errors, 0 compactions · \\d\\d-\\d\\d \\d\\d:\\d\\d:\\d\\d → \\d\\d-\\d\\d \\d\\d:\\d\\d:\\d\\d\\n`
    + `   \\d\\d-\\d\\d \\d\\d:\\d\\d:\\d\\d message        user       ok      12 ms\\n   \\d\\d-\\d\\d \\d\\d:\\d\\d:\\d\\d message        assistant  ok      2000 ms\\n   \\d\\d-\\d\\d \\d\\d:\\d\\d:\\d\\d tool           toolResult bash             ok      100 ms\\n   \\d\\d-\\d\\d \\d\\d:\\d\\d:\\d\\d message        assistant  ok      800 ms\\n   4 events on this page\\n$`));
  assert.doesNotMatch(shown.stdout, /SECRET|next page|in flight|truncated/);
  const trace = jcall(["trace", worker.id]).json;
  assert.deepEqual([trace.reason, trace.historical, trace.request], [null, false, { workflowId: worker.workflowId, workerId: worker.id, requestId: first.id }]);
  assert.deepEqual(trace.page.events.map((e: { eventId: string }) => e.eventId), ["u-1", "a1-1", "a1-1#0", "a2-1"], "the compaction after the reply is no event of this request");
  assert.deepEqual(trace.page.events[2], { eventId: "a1-1#0", request: trace.request, kind: "tool", role: "toolResult", toolName: "bash", status: "ok", startAt: new Date(T0 + 2020).toISOString(), endAt: new Date(T0 + 2200).toISOString(), durationMs: 100, parentEventId: "a1-1", detailRef: `${sessionFile(f, worker).split("/").at(-1)}#a1-1` });
  assert.equal(trace.usage.source, "pi-transcript");
  assert.deepEqual([trace.usage.turns, trace.usage.inputTokens, trace.usage.outputTokens, trace.usage.cacheReadTokens, trace.usage.totalTokens, trace.usage.cost, trace.usage.contextUsed, trace.usage.contextLimit, trace.usage.toolCalls, trace.usage.complete, trace.usage.startedAt, trace.usage.endedAt],
    [2, 2100, 250, 600, 2950, { total: 0.06, currency: null, basis: "pi-price-table", fromProvider: false }, 1500, null, 1, true, new Date(T0).toISOString(), new Date(T0 + 3100).toISOString()]);
  assert.equal(trace.page.next, null);
  assert.equal(trace.page.inFlight, false);
  assert.doesNotMatch(JSON.stringify(trace), /SECRET/);
  // `report` carries the usage, read the same way.
  const report = jcall(["report", worker.id]).json;
  assert.equal(report.requestId, first.id);
  assert.equal(report.usage.turns, 2);
  assert.equal(report.proof.prompt, createHash("sha256").update(lastPrompt(f, worker)).digest("hex"), "the report keeps the proof of the request it is about");
  assert.match(call(["report", worker.id]).stdout, /\nusage 2 turns · fixture\/model-x high · 2,950 tokens/);
  // Pages: two at a time, then the rest after the cursor; a cursor from elsewhere, a malformed one and a bad limit are refused.
  const page = jcall(["trace", worker.id, "--limit", "2"]).json;
  assert.deepEqual([page.page.events.length, page.page.next, page.usage.turns], [2, "a1-1", 2], "the usage is the request's, whatever the page");
  const rest = jcall(["trace", worker.id, "--cursor", "a1-1", "--limit", "2"]).json;
  assert.deepEqual([rest.page.events.map((e: { eventId: string }) => e.eventId), rest.page.next], [["a1-1#0", "a2-1"], null]);
  const stray = call(["trace", worker.id, "--cursor", "nope"]);
  assert.equal(stray.status, 1);
  assert.match(stray.stderr, /Unknown cursor nope: no such event in this request's timeline .* read again from the start/);
  assert.match(call(["trace", worker.id, "--cursor", "bad id"]).stderr, /cursor must be an event ID/);
  assert.match(call(["trace", worker.id, "--limit", "0"]).stderr, /trace takes --limit from 1 to 100/);
  assert.match(call(["trace", worker.id, "--limit", "x"]).stderr, /trace takes --limit from 1 to 100/);
  assert.match(call(["trace", worker.id, "--request", randomUUID()]).stderr, new RegExp(`has no request [0-9a-f-]{36} on record; nothing was read`));
  assert.match(call(["trace", worker.id, "--request", "nope"]).stderr, /trace takes the full ID of a request/);
  assert.match(call(["trace"]).stderr, /trace <id> \[--request <request-id>\] \[--cursor <event-id>\] \[--limit n\]/, "no ID prints the usage");
  // A second request on the same conversation: its own proof, its own timeline; the first is traced by name.
  const sent = parent.agents(["send", worker.id, "A second look"]) as { worker: Worker };
  const second = activeRequest(sent.worker);
  assert.notEqual(second.id, first.id);
  appendTrace(f, worker, exchange("2", lastPrompt(f, worker), T0 + 60_000));
  parent.wakeEvent(worker.paneId);
  assert.ok(["settled", "response_observed"].includes(activeRequest((parent.agents(["status", worker.id]) as { workers: Worker[] }).workers[0]).phase), "the second request reached a final phase");
  const now = jcall(["trace", worker.id]).json;
  assert.deepEqual([now.request.requestId, now.page.events.map((e: { eventId: string }) => e.eventId), now.usage.turns, now.usage.totalTokens], [second.id, ["u-2", "a1-2", "a1-2#0", "a2-2"], 2, 2950]);
  const earlier = jcall(["trace", worker.id, "--request", first.id]);
  assert.equal(earlier.status, 0, earlier.stdout + earlier.stderr);
  assert.deepEqual([earlier.json.historical, earlier.json.request.requestId, earlier.json.page.events[0].eventId, earlier.json.usage.turns], [true, first.id, "u-1", 2]);
  assert.match(call(["trace", worker.id, "--request", first.id]).stdout, new RegExp(`trace request ${first.id.slice(0, 8)} \\(an earlier request; proof from its report file\\)`));
  // The worker closes: both requests still trace, the earlier one from its report file's proof.
  assert.equal((parent.agents(["close", worker.id]) as { ok: boolean }).ok, true);
  assert.equal((parent.agents(["status", worker.id]) as { workers: Worker[] }).workers[0].status, "closed");
  const closedEarlier = jcall(["trace", worker.id, "--request", first.id]).json;
  assert.deepEqual([closedEarlier.reason, closedEarlier.historical, closedEarlier.usage?.turns], [null, true, 2]);
  const closedCurrent = jcall(["trace", worker.id]).json;
  assert.deepEqual([closedCurrent.request.requestId, closedCurrent.reason, closedCurrent.usage?.turns], [second.id, null, 2]);
  assert.equal(jcall(["report", worker.id, "--request", first.id]).json.usage.turns, 2, "the report of a closed request still has its usage");
});

test("a request sent before file proofs were kept, a worker without a saved conversation, and a request in flight each say what they could not trace", { skip, timeout: 40_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const call = (args: string[]) => f.invoke(["agents", ...args], { ...parent.ordinary, HG_TEST_TEXT: "1" }, cli);
  const [worker] = f.start("advisor");
  const current = activeRequest(worker);
  // In flight: the prompt is on disk (the fixture writes the whole exchange at once, so first only the prompt), no reply yet.
  writeTrace(f, worker, [richUser("u-1", lastPrompt(f, worker), T0)]);
  parent.wakeEvent(worker.paneId);
  const pending = call(["trace", worker.id]);
  assert.equal(pending.status, 0, pending.stdout + pending.stderr);
  assert.match(pending.stdout, /\n   0 turns · unknown tokens \(in unknown, out unknown, cache read unknown, write unknown, reasoning unknown\) · cost unknown · context unknown \/ unknown · 0 tool calls, 0 errors, 0 compactions · \d\d-\d\d \d\d:\d\d:\d\d → … · incomplete\n   \d\d-\d\d \d\d:\d\d:\d\d message        user       ok      12 ms\n   in flight: the request has not ended, or its last line is still being written\n   1 event on this page\n$/);
  // The reply lands; the request ends.
  appendTrace(f, worker, [richTurn("a1-1", { at: T0 + 20, stopReason: "stop", blocks: [{ type: "text", text: "done" }], usage: richUsage(5, 1, 0, 0.001) })]);
  parent.wakeEvent(worker.paneId);
  assert.equal(activeRequest((parent.agents(["status", worker.id]) as { workers: Worker[] }).workers[0]).phase, "settled");
  assert.doesNotMatch(call(["trace", worker.id]).stdout, /in flight|incomplete/);
  // A record whose request has no proof (sent before proofs were kept): nothing to trace through.
  await registry(f, t).control(worker.id, (worker, save) => { save({ ...worker, request: { ...worker.request, proof: null } }); });
  const noProof = call(["trace", worker.id]);
  assert.equal(noProof.status, 0, "the command ran; the trace says why it is empty");
  assert.match(noProof.stdout, /\n   not traced: no_proof \(the request was sent before file proofs were kept\)\n$/);
  assert.equal(JSON.parse(f.invoke(["agents", "trace", worker.id], parent.ordinary, cli).stdout).usage, null);
});

test("history tells the handoffs: a request goes from the parent to the worker, its answer comes back and is accepted by the parent's Pi, and retire closes it; the text keeps its event lines and adds the block last", { skip, timeout: 40_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [worker] } = parent.agents(["start", "advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  const requestId = activeRequest(worker).id;
  type Edge = { eventId: string; workflowId: string; workerId: string; requestId: string | null; fromId: string; toId: string; phase: string; at: string | null; origin: string; outcome?: string };
  const read = (args: string[] = []) => parent.agents(["history", worker.id, ...args]) as { events: { kind: string; endedAt?: number }[]; handoffs: Edge[] };
  const self = `worker:${worker.id}`, them = "parent:term_parent";
  // In flight: the request went out, nothing came back; the delivery starts pending for every request, which is no edge.
  const flying = read().handoffs;
  assert.equal(flying.length, 1);
  assert.deepEqual(flying[0], { eventId: `dispatched:${flying[0]!.at}:${requestId}`, workflowId: worker.workflowId, workerId: worker.id, requestId, fromId: them, toId: self, phase: "dispatched", at: flying[0]!.at, origin: "cli" });
  assert.match(flying[0]!.at!, /^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/, "a time, in ISO");
  assert.match(flying[0]!.eventId, /^dispatched:20/);
  // The answer lands and is sent to the parent's conversation.
  writeOutcome(f, worker, [{ type: "text", text: "Xong." }]);
  parent.wakeEvent(worker.paneId);
  parent.settle();
  await parent.until(() => parent.callbacks.length === 1);
  // The parent's Pi may take the answer before this read: under load the acceptance landed between the
  // two reads and the two-edge assertion saw three. Wait for it, then judge the first two edges; the third
  // is checked right below.
  await parent.until(() => delivery(f, worker.id).phase === "accepted");
  const sending = read();
  assert.deepEqual(sending.handoffs.slice(0, 2).map(e => [e.phase, e.at, e.requestId, e.fromId, e.toId, e.origin]), [
    ["dispatched", flying[0]!.at, requestId, them, self, "cli"],
    ["replied", new Date(sending.events.find(e => e.kind === "request")!.endedAt!).toISOString(), requestId, self, them, "plugin"]], "the reply is dated as the request event dates its end");
  assert.equal(sending.handoffs[1]!.outcome, "reply");
  // The parent's Pi took it: the acceptance is dated by the record.
  const accepted = read().handoffs;
  assert.deepEqual(accepted.map(e => e.phase), ["dispatched", "replied", "accepted"]);
  assert.deepEqual([accepted[2]!.at, accepted[2]!.eventId, accepted[2]!.fromId, accepted[2]!.toId, accepted[2]!.requestId, accepted[2]!.origin], [accepted[2]!.at, `accepted:${accepted[2]!.at}:${requestId}`, self, them, requestId, "plugin"]);
  assert.ok(Date.now() - Date.parse(accepted[2]!.at!) < 60_000, "the acceptance was just now");
  assert.doesNotMatch(JSON.stringify(accepted), /Xong\.|Xem thiết kế/, "no text of the brief or the reply on an edge");
  // The text: the event lines as before, then the block, one line per edge.
  const text = (args: string[]) => f.invoke(["agents", ...args], { ...parent.ordinary, HG_TEST_TEXT: "1" }, cli);
  const story = text(["history", worker.id]);
  assert.equal(story.status, 0, story.stderr);
  const [events, block] = story.stdout.split("\nhandoffs:\n");
  assert.match(events!, new RegExp(`^${worker.id.slice(0, 8)} advisor +\\S+ +\\S+ .*\\n   \\d+ events\\n\\d\\d-\\d\\d \\d\\d:\\d\\d:\\d\\d spawn advisor · advisor\\n\\d\\d-\\d\\d \\d\\d:\\d\\d:\\d\\d request ${requestId.slice(0, 8)} \\(current\\) · settled · ended \\d\\d-\\d\\d \\d\\d:\\d\\d:\\d\\d · reply[^\\n]*$`), "the event lines, up to the block");
  assert.equal(block, accepted.map(e => `   ${clockOf(e.at)} ${e.phase}${e.requestId ? ` request ${e.requestId.slice(0, 8)}` : ""} · ${e.fromId === self ? `worker ${worker.id.slice(0, 8)}` : "parent"} → ${e.toId === self ? `worker ${worker.id.slice(0, 8)}` : "parent"}${e.outcome ? ` · outcome: ${e.outcome}` : ""} (${e.origin})`).join("\n") + "\n");
  assert.equal(text(["history", worker.id, "--jq", "handoffs.0.phase"]).stdout, "dispatched\n");
  assert.equal(text(["history", worker.id, "--jq", "handoffs.2.at"]).stdout, accepted[2]!.at + "\n", "--jq reads an edge like any field");
  // --since keeps the dated edges from that moment, and an edge without a time whatever the moment.
  const since = accepted[1]!.at!;
  assert.deepEqual(read(["--since", since]).handoffs.map(e => e.phase), ["replied", "accepted"], "an edge at the moment itself is kept, as for events");
  assert.deepEqual(read(["--since", "2999-01-01"]).handoffs, []);
  // Retire closes the request: one more edge, by the parent's word, on the request.
  assert.equal((parent.agents(["retire", worker.id]) as { changed: boolean }).changed, true);
  const retired = read().handoffs;
  assert.deepEqual(retired.map(e => e.phase), ["dispatched", "replied", "accepted", "closed"]);
  assert.deepEqual([retired[3]!.requestId, retired[3]!.fromId, retired[3]!.toId, retired[3]!.origin, retired[3]!.at !== null], [requestId, self, them, "cli", true]);
  assert.match(text(["history", worker.id]).stdout, new RegExp(`\nhandoffs:\n(?:   [^\n]*\n){3}   \\S+ \\S+ closed request ${requestId.slice(0, 8)} · worker ${worker.id.slice(0, 8)} → parent \\(cli\\)\n$`));
});

// ---- herdgate-teams ticket 01 (step 0): fixes and no code loss ----

test("a read-only role starts Pi without MCP tools as well as with its read-only tool list; a handoff keeps both (05 R10)", { skip }, t => {
  const f = fixture(t);
  f.start("advisor");
  f.start("committee");
  const starts = () => f.calls().filter(args => args[0] === "agent" && args[1] === "start");
  assert.equal(starts().length, 3);
  for (const launch of starts()) {
    assert.ok(launch.includes("read,grep,find,ls"), launch.join(" "));
    assert.ok(launch.includes("--no-mcp"), `a read-only role must not reach MCP servers: ${launch.join(" ")}`);
    assert.ok(launch.indexOf("--no-mcp") > launch.indexOf("--"), "a Pi flag, after the separator");
  }
  f.start("handoff");
  const handoff = starts().at(-1)!;
  assert.ok(!handoff.includes("--tools") && !handoff.includes("--no-mcp"), "a handoff launches as before (T11)");
});

test("a retry of a follow-up the parent sent resends that follow-up: send records its brief, so the chain never stops on no_brief", { skip, timeout: 30_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  const { workers: [worker] } = parent.agents(["advisor", "--brief-file", f.brief]) as { workers: Worker[] };
  writeOutcome(f, worker, [{ type: "text", text: "FINDINGS first" }]);
  await acceptAll(f, parent, [worker]);
  const prompts = () => f.calls().filter(c => c[1] === "prompt" && c[2] === worker.name).map(c => c[3]);
  parent.agents(["send", worker.id, "Follow-up: check the second module too.", "--on-error", "rate_limit:retry 1 in 30s"]);
  assert.equal(prompts().length, 2);
  appendFailure(f, worker, "429 Too Many Requests");
  parent.wakeEvent(worker.paneId);
  parent.settle();
  await delay(200);
  const held = activeRequest(registry(f, t).get(worker.id).worker);
  assert.equal(held.retry?.phase, "scheduled", JSON.stringify(held.retry));
  retryDueNow(f, t, worker);
  parent.wakeEvent(worker.paneId);
  const after = activeRequest(registry(f, t).get(worker.id).worker);
  assert.equal(held.retry?.stopped ?? after.retry?.stopped, undefined, `the chain must not stop: ${JSON.stringify(after.retry)}`);
  assert.equal(prompts().length, 3, "the follow-up was sent again");
  assert.equal(prompts()[2], prompts()[1], "the same follow-up, not the first brief");
  assert.match(prompts()[2]!, /Follow-up: check the second module too\./);
});

test("log --base is checked like diff --base: an option or shell text is refused before git runs, a real ref still works", { skip, timeout: 20_000 }, t => {
  const f = fixture(t);
  f.repo();
  const ordinary = { ...f.env, HERDR_PLUGIN_ID: undefined, HERDR_PLUGIN_STATE_DIR: undefined, HERDR_PLUGIN_CONFIG_DIR: undefined } as NodeJS.ProcessEnv;
  const call = (args: string[]) => f.invoke(["agents", ...args], { ...ordinary, HG_TEST_TEXT: "1" }, cli);
  const [worker] = f.start("handoff", "--worktree", "task/log-base");
  const written = join(f.dir, "leak");
  for (const base of [`--output=${written}`, "HEAD;rm", "-p", "a b"]) {
    const refused = call(["log", worker.id, `--base=${base}`]);
    assert.equal(refused.status, 1, `${base}: ${refused.stdout}`);
    assert.match(refused.stderr, /Give --base as a Git ref/, base);
  }
  assert.ok(!readdirSync(f.dir).some(name => name.startsWith("leak")), "git never ran with an option for a base");
  assert.match(call(["diff", worker.id, "--base=-p"]).stderr, /Give --base as a Git ref/, "diff refuses an option too");
  assert.match(call(["log", worker.id, "5", "--base", "HEAD"]).stdout, /\(no commits since then\)/, "a real ref is still read");
});

test("close --yes keeps a dirty checkout whose uncommitted work could not be saved: a failed patch or tarball never deletes the only copy", { skip: skip || (process.getuid?.() === 0 && "root reads every file"), timeout: 20_000 }, async t => {
  const f = fixture(t);
  f.repo();
  const [worker] = f.start("handoff", "--worktree", "task/unsaved");
  writeOutcome(f, worker, [{ type: "text", text: "CANDIDATE unsaved" }]);
  writeFileSync(join(worker.cwd, "README.md"), "tracked\n+ work in progress\n");
  const secret = join(worker.cwd, "unreadable.txt");
  writeFileSync(secret, "the only copy of this work\n");
  chmodSync(secret, 0o000); // tar cannot read it: the untracked archive fails
  t.after(() => { try { chmodSync(secret, 0o600); } catch { /* removed */ } });
  const closed = f.json(["close", worker.id, "--yes"]) as { changed: boolean };
  assert.equal(closed.changed, true, "the pane still closes");
  const record = registry(f, t).get(worker.id).worker.worktree;
  assert.ok(existsSync(worker.cwd) && existsSync(secret), `the checkout must stay: ${JSON.stringify(record)}`);
  assert.equal(record.state, "kept");
  assert.match(record.reason, /not saved|save/i, "the record says why it stayed");
  assert.equal(record.savedError, "tar_failed");
});

test("a provider error held for a retry reaches the parent once the chain stops without another attempt: a close, or a parent gone, never leaves it pending (T13)", { skip, timeout: 30_000 }, async t => {
  const f = fixture(t);
  const parent = testParent(f, t);
  await parent.start();
  // The parent closes the worker while the retry waits: the held error is the request's last word.
  const { workers: [closed] } = parent.agents(["advisor", "Read only.", "--on-error", "rate_limit:retry 3 in 30s"]) as { workers: Worker[] };
  writeOutcome(f, closed, null, "429 Too Many Requests");
  parent.wakeEvent(closed.paneId);
  parent.settle();
  await delay(150);
  assert.equal(parent.callbacks.length, 0, "held while the retry waits");
  assert.deepEqual(delivery(f, closed.id), { phase: "pending" });
  assert.equal((parent.agents(["close", closed.id]) as { ok: boolean }).ok, true);
  assert.equal(activeRequest(f.status(closed.id)[0]).retry?.stopped, "closed");
  parent.settle();
  await parent.until(() => parent.callbacks.length === 1);
  const payload = JSON.parse(parent.callbacks[0]!.content.slice(parent.callbacks[0]!.content.indexOf("{")));
  assert.deepEqual([payload.workerId, payload.status, payload.error?.class], [closed.id, "provider_error", "rate_limit"]);

  // The retry falls due when no parent terminal is left to place it from: the chain stops, the error is queued.
  const { workers: [orphan] } = parent.agents(["advisor", "Read only, again.", "--on-error", "rate_limit:retry 3 in 30s"]) as { workers: Worker[] };
  writeOutcome(f, orphan, null, "429 Too Many Requests");
  parent.wakeEvent(orphan.paneId);
  parent.settle();
  await delay(150);
  assert.equal(parent.callbacks.length, 1);
  retryDueNow(f, t, orphan);
  const saved = f.snapshotNow();
  f.update(s => { s.panes = s.panes.filter(p => p.pane_id !== "w1:p1"); s.agents = s.agents.filter(a => a.name !== "parent"); });
  parent.wakeEvent(orphan.paneId);
  const record = activeRequest(registry(f, t).get(orphan.id).worker);
  assert.equal(record.retry?.stopped, "parent_gone");
  assert.equal(record.delivery?.outcome, "provider_error", "queued for the parent's conversation, wherever it comes back");
  f.update(s => { s.panes.unshift(saved.panes[0]!); s.agents.unshift(saved.agents[0]!); });
  parent.settle();
  await parent.until(() => parent.callbacks.length === 2);
  assert.match(parent.callbacks[1]!.content, /"status":"provider_error"/);
});

test("a turn's end snapshots the worker's checkout without touching HEAD, index or branches; snap takes, lists and restores; close removes a checkout only once a snapshot holds it (02 §7.2)", { skip, timeout: 60_000 }, async t => {
  const f = fixture(t);
  f.repo();
  const ordinary = { ...f.env, HERDR_PLUGIN_ID: undefined, HERDR_PLUGIN_STATE_DIR: undefined, HERDR_PLUGIN_CONFIG_DIR: undefined } as NodeJS.ProcessEnv;
  const call = (args: string[]) => f.invoke(["agents", ...args], { ...ordinary, HG_TEST_TEXT: "1" }, cli);
  const text = (args: string[]) => call(args).stdout;
  const gitIn = (cwd: string, ...args: string[]) => spawnSync("git", ["-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid", ...args], { cwd, env: f.env, encoding: "utf8" });
  const [w, other] = [f.start("handoff", "--worktree", "task/snap")[0]!, f.start("handoff", "--worktree", "task/nosnap")[0]!];
  writeFileSync(join(w.cwd, "README.md"), "tracked\n+ the turn's edit\n");
  writeFileSync(join(w.cwd, "new.txt"), "a new file\n");
  writeFileSync(join(w.cwd, ".env"), "TOKEN=fixture\n");
  const untouched = () => ({ head: gitIn(w.cwd, "rev-parse", "HEAD").stdout, branches: gitIn(f.dir, "for-each-ref", "refs/heads").stdout, status: gitIn(w.cwd, "status", "--porcelain").stdout,
    index: readFileSync(gitIn(w.cwd, "rev-parse", "--path-format=absolute", "--git-path", "index").stdout.trim()).toString("base64") });
  const before = untouched();
  for (const x of [w, other]) {
    writeOutcome(f, x, [{ type: "text", text: "CANDIDATE done" }]);
    f.update(s => Object.assign(s.agents.find(a => a.name === x.name)!, { agent_status: "idle", state_change_seq: 3, completion_seq: 3 }));
  }
  // A snapshot cannot be written for `other`: a ref named like its snapshot directory is in the way.
  assert.equal(gitIn(f.dir, "update-ref", `refs/herdgate/snap/${other.id}`, "HEAD").status, 0);
  f.json(["status"]);
  const snap = (registry(f, t).get(w.id).worker.request as Record<string, any>).snapshot;
  assert.equal(snap.seq, 1, "the turn's end took snapshot #1");
  assert.deepEqual(untouched(), before, "HEAD, the index, branches and the files are as they were");
  assert.equal(gitIn(f.dir, "show", `refs/herdgate/snap/${w.id}/1:README.md`).stdout, "tracked\n+ the turn's edit\n");
  assert.equal(gitIn(f.dir, "show", `refs/herdgate/snap/${w.id}/1:new.txt`).stdout, "a new file\n");
  assert.notEqual(gitIn(f.dir, "cat-file", "-e", `refs/herdgate/snap/${w.id}/1:.env`).status, 0, "a secret-like file is left out");
  assert.match((registry(f, t).get(other.id).worker.request as Record<string, any>).snapshot.error, /ref/, "a failed snapshot is recorded; nothing waited on it");
  // snap list / snap / snap restore.
  assert.match(text(["snap", "list", w.id]), new RegExp(`1 snapshot of \\S+\\n   #1 \\S+ \\S+ [0-9a-f]{12} · turn end of request \\S+ · 1 left out`));
  assert.match(text(["snap", w.id]), /snapshot #1 refs\/herdgate\/snap\/\S+\/1 · [0-9a-f]{12} \(nothing changed since this one\)\n   left out: \.env \(secret\)/);
  writeFileSync(join(w.cwd, "README.md"), "overwritten\n");
  rmSync(join(w.cwd, "new.txt"));
  assert.match(text(["snap", "restore", w.id, "1"]), /restored snapshot #1 into \S+ as uncommitted changes; the state before it is snapshot #2/);
  assert.equal(readFileSync(join(w.cwd, "README.md"), "utf8"), "tracked\n+ the turn's edit\n");
  assert.equal(readFileSync(join(w.cwd, "new.txt"), "utf8"), "a new file\n");
  assert.equal(gitIn(f.dir, "show", `refs/herdgate/snap/${w.id}/2:README.md`).stdout, "overwritten\n", "what the restore replaced is kept");
  assert.match(call(["snap", "restore", w.id, "x"]).stderr, /Use snap <id>, snap list <id> or snap restore <id> <n>/);
  assert.match(call(["snap", "restore", w.id, "9"]).stderr, /No snapshot #9/);
  // close --yes: the dirty checkout goes, and its last state is a snapshot.
  assert.equal((f.json(["close", w.id, "--yes"]) as { changed: boolean }).changed, true);
  const gone = registry(f, t).get(w.id).worker.worktree;
  assert.equal(gone.state, "removed");
  assert.ok(!existsSync(w.cwd));
  assert.equal(gitIn(f.dir, "show", `refs/herdgate/snap/${w.id}/${gone.snapshot.seq}:new.txt`).stdout, "a new file\n");
  assert.match(text(["snap", "list", w.id]), /snapshots \(the checkout is gone\)/, "snapshots outlive the checkout");
  // A checkout no snapshot holds stays, clean or not, even on --yes.
  assert.equal((f.json(["close", other.id, "--yes"]) as { changed: boolean }).changed, true);
  const kept = registry(f, t).get(other.id).worker.worktree;
  assert.equal(kept.state, "kept");
  assert.match(kept.reason, /no snapshot of its current state/);
  assert.ok(existsSync(other.cwd));
});

// ---- spec 2026-12-19-herdview-v2-performance 03: refresh lets the thread run between groups of workers ----

test("status() over many Pi workers lets the thread run between groups, and answers what a direct read answers", async t => {
  const state = mkdtempSync(join(tmpdir(), "hg-agents-yield-"));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  // Through a name, as test/agents-core-tables.test.ts does: a literal would be typed, and the cast refused.
  const controlModulePath = "../plugin/agents/server/control.mjs";
  const controlModule = await import(controlModulePath) as { controller: (...args: unknown[]) => { status(): Promise<{ online: boolean; workers: Array<{ id: string; sessionModel: unknown }> }> }, REFRESH_GROUP: number, endsSlice: (at: number, elapsedMs: number) => boolean };
  const { REFRESH_GROUP, endsSlice } = controlModule;
  // A slice ends when the group is full, or when the turn has used its time, whichever comes first.
  assert.deepEqual([0, 1, REFRESH_GROUP - 2].map(at => endsSlice(at, 0)), [false, false, false]);
  assert.equal(endsSlice(REFRESH_GROUP - 1, 0), true, "a full group");
  assert.equal(endsSlice(0, 1_000), true, "a turn that used its time, even at the first worker");
  const rows = Array.from({ length: REFRESH_GROUP * 3 + 1 }, (_, at) => {
    const id = randomUUID();
    const model = at % 2 ? "glm-5.3-flash" : "gpt-6.1-terra";
    mkdirSync(sessionDir(state, id), { recursive: true });
    writeFileSync(join(sessionDir(state, id), `2026-01-01T00-00-00_${id}.jsonl`), [{ type: "session", version: 3, id },
      { type: "model_change", id: "m1", parentId: null, timestamp: "2026-12-02T08:15:00.900Z", provider: "zai", modelId: model }]
      .map(row => JSON.stringify(row)).join("\n") + "\n");
    return { id, workflowId: randomUUID(), name: `worker-${at}`, role: "worker", mode: "advisor", createdAt: 1, status: "closed", statusSince: 1, cwd: "/tmp",
      paneId: `w1:p${at + 2}`, tabId: "w1:t1", workspaceId: "w1", terminalId: `term_worker_${at}`,
      parent: { paneId: "w1:p1", terminalId: "term_parent", workspaceId: "w1", tabId: "w1:t1" }, profile: {}, log: [] };
  });
  const store = new Store(databasePath(state));
  t.after(() => store.close());
  store.add(rows as never);
  const snapshot = { workspaces: [{ workspace_id: "w1" }],
    panes: [{ pane_id: "w1:p1", terminal_id: "term_parent", workspace_id: "w1", tab_id: "w1:t1", cwd: state }],
    agents: [{ pane_id: "w1:p1", terminal_id: "term_parent", workspace_id: "w1", tab_id: "w1:t1", name: "parent", agent: "pi", agent_status: "idle" }] };
  const control = controlModule.controller({ snapshot: async () => JSON.parse(JSON.stringify(snapshot)) }, store, { state, config: join(state, "config") }, {});
  // One callback per turn of the event loop, counted until status() has answered.
  let answered = false;
  let turns = 0;
  const tick = () => { if (answered) return; turns++; setImmediate(tick); };
  setImmediate(tick);
  const pending = control.status().then(list => { answered = true; return list; });
  const list = await pending;
  assert.ok(turns >= Math.floor(rows.length / REFRESH_GROUP), `the thread ran between groups (${turns} turns)`);
  assert.equal(list.online, true);
  assert.equal(list.workers.length, rows.length);
  const byId = new Map(list.workers.map(worker => [worker.id, worker.sessionModel]));
  for (const row of rows) assert.deepEqual(byId.get(row.id), sessionModel(state, row.id), `worker ${row.name}`);
});
