import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import { resolveCaller } from "../plugin/agents/server/identity.mjs";

const herdr = process.env.TEST_HERDR_BIN;
const pi = process.env.TEST_PI_BIN;
const dir = join(import.meta.dirname, "..");
const rootCli = process.env.TEST_HERDGATE_CLI ?? join(dir, "bin", "herdgate.mjs");
const exec = promisify(execFile);
const quote = (text: string) => `'${text.replaceAll("'", "'\\''")}'`;
// Pi's managed launcher finds its own Node under $XDG_DATA_HOME/pi-node, which the private HOME/XDG hides, and then
// falls back to the system Node (too old for Pi 1.9: no `enableCompileCache`). Only Pi gets this runtime on PATH; the
// Herdr server and the plugin keep the bare PATH the test sets on purpose.
const piWrapper = (bin: string) => `#!/bin/sh\nPATH=${quote(dirname(process.execPath))}:$PATH\nexport PATH\nexec ${quote(bin)} --offline --no-approve "$@"\n`;

type Worker = { id: string; name: string; role: string; mode: string; cwd: string; branch?: string; paneId: string; tabId: string; terminalId: string; status: string; spaceId?: string; worktree?: { path: string; commit: string; state?: string; reason?: string }; parent: { paneId: string; tabId: string }; request: { id: string; phase: string; reportPath: string; delivery?: { phase: string } } };
type ModelEvent = { event: string; hold?: boolean; newInput?: boolean; checkpointStored?: boolean; capped?: boolean; model?: string; text?: string; cwd?: string; pane?: string };
type Rect = { x: number; y: number; width: number; height: number };
type Layout = { tab_id: string; area: Rect; zoomed: boolean; focused_pane_id: string; panes: { pane_id: string; rect: Rect }[] };
async function until<T>(label: string, read: () => Promise<T> | T, ms = 12_000): Promise<NonNullable<T>> {
  const deadline = performance.now() + ms;
  let error;
  while (performance.now() < deadline) {
    try {
      const result = await read();
      if (result) return result;
    } catch (e) { error = e; }
    await delay(75);
  }
  throw new Error(`Timed out: ${label}`, { cause: error });
}

// Herdr can report interactive_ready before its Pi integration has supplied the
// persisted session. Re-read the same named agent, never start another one.
async function startParent(h: (...args: string[]) => Promise<{ stdout: string }>, name: string, pane: string) {
  await h("agent", "start", name, "--kind", "pi", "--pane", pane, "--timeout", "30000");
  return until("private Pi parent has a persisted conversation", async () => {
    const agent = JSON.parse((await h("agent", "get", name)).stdout).result.agent;
    const session = agent.agent_session;
    return agent.pane_id === pane && session?.kind === "path" && session.value ? { path: session.value as string, seq: agent.state_change_seq as number } : null;
  });
}

// Opt-in Linux TTY test. Real Herdr, real Pi CLI, fake offline model only;
// Herdr's own detection (no lifecycle integration or Herdgate observer).
test("Herdr routes results across Spaces, retires handled workers, and keeps progress when Pi dies", {
  skip: (process.platform !== "linux" || !herdr || !pi) && "requires TEST_HERDR_BIN, TEST_PI_BIN and tmux on Linux",
  timeout: 110_000,
}, async t => {
  assert.ok(herdr && pi);
  const root = mkdtempSync(join(tmpdir(), "hg-agents-e2e-"));
  const socket = join(root, "herdr.sock");
  const home = join(root, "home");
  const work = join(root, "workspace");
  const bin = join(root, "bin");
  const piDir = join(home, "pi");
  const serviceConfig = join(home, "config.toml");
  const brief = join(root, "brief.md");
  for (const p of [home, join(home, "run"), work, bin, piDir]) mkdirSync(p);
  writeFileSync(join(bin, "pi"), piWrapper(pi), { mode: 0o700 });
  writeFileSync(serviceConfig, `onboarding = false
[remote]
manage_ssh_config = false
[[keys.command]]
key = "prefix+alt+s"
type = "plugin_action"
command = "dev.herdgate.agents.open"
`);
  writeFileSync(join(piDir, "settings.json"), JSON.stringify({ defaultProvider: "hg-agents-fixture", defaultModel: "test",
    extensions: [join(dir, "test", "fixtures", "agents-plugin-provider.mjs")],
  }));
  writeFileSync(brief, "Nhận xét chỉ đọc.\nFIXTURE_HOLD\n");
  const env = {
    // Don't give the server the installer runtime on PATH. This covers a
    // service with a missing/older system Node while Pi is still available.
    PATH: `${bin}:/usr/bin:/bin`, HOME: home, USERPROFILE: home, SHELL: "/bin/sh", TERM: "xterm-256color", LANG: "C.UTF-8",
    XDG_CONFIG_HOME: join(home, "config"), XDG_STATE_HOME: join(home, "state"), XDG_CACHE_HOME: join(home, "cache"),
    XDG_DATA_HOME: join(home, "data"), XDG_RUNTIME_DIR: join(home, "run"), HERDR_CONFIG_PATH: serviceConfig,
    HERDR_SOCKET_PATH: socket, PI_CODING_AGENT_DIR: piDir, PI_TELEMETRY: "0", HG_TEST_AGENTS_PROVIDER: root,
  };
  const run = (cmd: string, args: string[], extra = {}) => exec(cmd, args, { cwd: work, env: { ...env, ...extra }, timeout: 38_000 });
  const h = (...args: string[]) => run(herdr, args);
  const manage = async (...args: string[]) => JSON.parse((await run(process.execPath, [rootCli, "agents", ...args], { HERDR_BIN_PATH: herdr })).stdout);
  const tmux = (...args: string[]) => run("tmux", ["-f", "/dev/null", "-S", join(root, "tmux.sock"), ...args]);
  const screen = async () => (await tmux("capture-pane", "-p", "-J")).stdout;
  const server = spawn(herdr, ["server"], { cwd: work, env, stdio: ["ignore", "ignore", "pipe"] });
  let log = "";
  let diagnose: (() => Promise<unknown>) | undefined;
  server.stderr.setEncoding("utf8").on("data", line => { log = (log + line).slice(-4000); });
  try {
    // Only this disposable HOME/XDG configuration is linked and enabled.
    const installed = await manage("install", "--disabled");
    assert.equal(installed.enabled, false);
    assert.ok(installed.path.startsWith(home), 'release assets are staged inside the private Herdr profile');
    await until("private Herdr socket", async () => {
      const status = JSON.parse((await h("status", "server", "--json")).stdout);
      return status.socket === socket && status.running === true;
    });
    assert.equal((await manage("install")).enabled, true);
    const create = JSON.parse((await h("workspace", "create", "--cwd", work, "--label", "fixture-parent", "--focus")).stdout).result;
    const parent = create.root_pane.pane_id as string;
    const ui = { HERDR_ENV: "1", HERDR_BIN_PATH: herdr, HERDR_WORKSPACE_ID: create.workspace.workspace_id, HERDR_PANE_ID: parent, HERDR_TAB_ID: create.root_pane.tab_id };
    const a = async (...args: string[]) => JSON.parse((await run(process.execPath, [rootCli, "agents", ...args, ...args.includes("--json") ? [] : ["--json"]], ui)).stdout);
    const workers = async () => (await a("status")).workers as Worker[];
    diagnose = workers;
    await tmux("new-session", "-d", "-x", "144", "-y", "44", herdr);
    await until("real attached TUI", async () => (await screen()).includes("fixture-parent"));
    const shortcut = (...keys: string[]) => tmux("send-keys", "C-b", ...keys);
    const enter = async (text: string) => { await tmux("send-keys", "-l", text); await tmux("send-keys", "Enter"); };
    const openPanel = async () => {
      await shortcut("M-s");
      await until("management panel opened from a Herdr keybinding", async () => (await screen()).includes("Herdgate Agents —"));
    };
    const snapshot = async () => JSON.parse((await h("api", "snapshot")).stdout).result.snapshot;
    const layoutOf = async (pane: string): Promise<Layout> => JSON.parse((await h("pane", "layout", "--pane", pane)).stdout).result.layout;
    const geometry = () => layoutOf(parent);
    const rectFor = (layout: Layout, id: string) => layout.panes.find(pane => pane.pane_id === id)?.rect;
    const errors = join(root, "agent-call.err");
    const modelCalls = () => readFileSync(join(root, "events.jsonl"), "utf8").trim().split("\n").map(line => JSON.parse(line) as ModelEvent);
    // Exercise public delegation in a real parent pane. It inherits Herdr's
    // identity; no synthetic pane environment, plugin key, or popup launch.
    const delegate = async (mode: string, ...args: string[]) => {
      const output = join(root, `${mode}-call.json`);
      await h("pane", "run", parent, [process.execPath, rootCli, "agents", "start", mode, "--json", "--model", "hg-agents-fixture/test", "--brief-file", brief, ...args]
        .map(quote).join(" ") + ` >${quote(output)} 2>>${quote(errors)}`);
      const result = await until(`${mode} caller receives its managed workers`, () => JSON.parse(readFileSync(output, "utf8")), 30_000);
      assert.equal(result.ok, true, JSON.stringify(result));
      return result.workers as Worker[];
    };
    const before = await geometry();
    const callerTab = before.tab_id;
    assert.equal(callerTab, create.root_pane.tab_id);
    const [first] = await delegate("advisor");
    await until("Pi is working (no report from child)", async () => (await workers()).find(w => w.id === first.id && w.status === "working" && w.request?.phase === "working"));
    await until("the caller's own tab stays in view, without any popup", async () => {
      const text = await screen();
      return text.includes("fixture-parent") && !text.includes("Herdgate Agents");
    });
    assert.equal(first.parent.paneId, parent);
    const layout = await snapshot();
    assert.equal(layout.focused_pane_id, parent, "launch did not steal focus");
    const workerPane = layout.panes.find((p: { pane_id: string }) => p.pane_id === first.paneId);
    assert.notEqual(workerPane.tab_id, callerTab, "the worker never shares the caller's tab");
    assert.equal(workerPane.workspace_id, layout.panes.find((p: { pane_id: string }) => p.pane_id === parent).workspace_id, "same workspace as the caller");
    assert.deepEqual(rectFor(await geometry(), parent), rectFor(before, parent), "the caller keeps its whole pane");
    writeFileSync(join(root, "release"), "fixture only");
    const settled = await until("Herdr observed settle without the popup", async () => (await workers()).find(w => w.request?.phase === "settled"));
    assert.equal(settled.id, first.id);
    assert.match((await a("read", first.id)).text, /HG_NATIVE_REPLY/);
    rmSync(join(root, "release"));

    const short = first.id.slice(0, 8);
    await openPanel();
    await a("send", short, "--brief-file", brief);
    const next = await until("second turn working", async () => (await workers()).find(w => w.request?.phase === "working"));
    assert.notEqual(next.request.id, first.request.id);
    await enter(`interrupt ${short}`);
    await until("Escape really aborts the fake provider", () => readFileSync(join(root, "events.jsonl"), "utf8").includes('"aborted":true'));
    await until("agent ready after interrupt", async () => ["idle", "done"].includes((await workers())[0]?.status));
    await enter(`close ${short} yes`);
    await until("worker closed", async () => (await workers())[0]?.status === "closed");
    await enter(`restore ${short}`);
    const restored = await until("original conversation restored to a ready pane in an Agents tab", async () => (await workers()).find(w => w.id === first.id && w.terminalId !== first.terminalId && ["idle", "done"].includes(w.status)));
    assert.notEqual(restored.terminalId, first.terminalId);
    assert.notEqual(restored.tabId, callerTab, "restore never splits the caller's tab either");
    assert.equal(restored.id, first.id);
    assert.equal(restored.request.id, next.request.id);
    assert.equal(readFileSync(join(root, "events.jsonl"), "utf8").split('"event":"call"').length - 1, 2, "restoring does not replay a prompt");
    assert.match((await a("read", first.id)).text, /HG_NATIVE_REPLY/, "restored terminal shows the previous conversation");
    assert.ok((await snapshot()).panes.some((pane: { pane_id: string }) => pane.pane_id === parent), "original user pane was not closed");
    await enter(`focus ${short}`);
    await until("panel focus lands on worker", async () => (await snapshot()).focused_pane_id === restored.paneId && !(await screen()).includes("Herdgate Agents"));

    // Start from the parent while a different pane is focused: the call
    // must still use the inherited parent, not the client's focus.
    writeFileSync(brief, "Phân tích độc lập, không sửa file.\n");
    const beforeCommittee = await geometry();
    const started = await delegate("committee");
    assert.equal(started.length, 2);
    const committee = await until("both committee workers settle independently", async () => {
      const group = (await workers()).filter(w => ["rca", "critic"].includes(w.role));
      return group.length === 2 && group.every(w => ["response_observed", "settled"].includes(w.request?.phase)) ? group : null;
    });
    assert.notEqual(committee[0].terminalId, committee[1].terminalId);
    assert.ok(committee.every(w => w.parent.paneId === parent));
    await until("Committee splits are both visible, without a popup", async () => {
      const text = await screen();
      return started.every(worker => text.includes(worker.name)) && !text.includes("Herdgate Agents");
    });
    assert.equal((await snapshot()).focused_pane_id, restored.paneId);
    const afterCommittee = await geometry();
    assert.deepEqual(afterCommittee, beforeCommittee, "Committee reused the Agents tab without changing the caller's layout");
    assert.ok(committee.every(w => w.tabId === restored.tabId), "both Committee workers share the existing Agents tab");
    const agentsLayout = await layoutOf(restored.paneId);
    assert.ok(agentsLayout.panes.every(({ rect }) => rect.width >= 40 && rect.height >= 10), JSON.stringify(agentsLayout.panes));

    const tryAnother = () => a("start", "committee", "--brief-file", brief);
    await tmux("resize-window", "-x", "66", "-y", "20");
    const narrow = await until("even a full tab cannot fit two workers in the smaller viewport", async () => {
      const current = await geometry();
      return current.area.width < 80 && current.area.height < 20 ? current : null;
    });
    await assert.rejects(tryAnother(), /No room for 2 subagent pane/);
    assert.deepEqual(await geometry(), narrow, "a small viewport left the whole workflow unstarted");
    await tmux("resize-window", "-x", "144", "-y", "44");
    await until("Herdr received the restored viewport", async () => (await geometry()).area.width === beforeCommittee.area.width);
    const git = (...args: string[]) => run("git", args);
    await git("init", "-q", "--initial-branch=main", "--template=");
    writeFileSync(join(work, "README.md"), "Handoff fixture\n");
    await git("add", "README.md");
    await git("-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "fixture");
    const [handed] = await delegate("handoff", "--worktree", "fixture-handoff", "--base", "HEAD");
    const handoff = await until("handoff completes in the new worktree", async () => (await workers()).find(w => w.id === handed.id && ["response_observed", "settled"].includes(w.request?.phase)));
    assert.notEqual(handoff.cwd, work);
    assert.match(readFileSync(join(handoff.cwd, "README.md"), "utf8"), /Handoff fixture/);
    assert.equal(handoff.parent.paneId, parent);

    // Both analysts must see the same commit while the caller keeps editing.
    const focusBefore = (await snapshot()).focused_pane_id;
    const commit = (await git("rev-parse", "HEAD")).stdout.trim();
    mkdirSync(join(work, "node_modules"));
    writeFileSync(join(work, ".env.local"), "FIXTURE_ONLY=1\n");
    writeFileSync(join(work, "README.md"), "Caller's uncommitted edit\n");
    const review = await delegate("committee", "--worktree", "fixture-review", "--base", commit);
    const analysts = await until("both analysts settle in the worktree Space", async () => {
      const group = (await workers()).filter(w => review.some(r => r.id === w.id));
      return group.length === 2 && group.every(w => ["response_observed", "settled"].includes(w.request?.phase)) ? group : null;
    });
    assert.equal(new Set(analysts.map(w => w.spaceId)).size, 1);
    const reviewSpace = analysts[0].spaceId!;
    assert.notEqual(reviewSpace, create.workspace.workspace_id);
    assert.ok(analysts.every(w => w.cwd !== work && w.tabId === analysts[0].tabId && w.parent.paneId === parent));
    const checkout = analysts[0].cwd;
    assert.equal((await git("-C", checkout, "rev-parse", "HEAD")).stdout.trim(), commit);
    assert.ok(analysts.every(w => w.worktree?.commit === commit && w.cwd === checkout));
    const calls = modelCalls();
    for (const analyst of analysts) {
      assert.ok(calls.some(row => row.pane === analyst.paneId && row.cwd === checkout && row.text?.includes(commit)),
        `${analyst.role} really ran Pi from the pinned checkout`);
    }
    assert.ok(!existsSync(join(checkout, "node_modules")) && !existsSync(join(checkout, ".env.local")));
    assert.equal(readFileSync(join(checkout, "README.md"), "utf8"), "Handoff fixture\n", "the checkout shows the committed state");
    assert.equal(readFileSync(join(work, "README.md"), "utf8"), "Caller's uncommitted edit\n");
    const spaceRecord = (await snapshot()).workspaces.find((w: { workspace_id: string }) => w.workspace_id === reviewSpace);
    assert.ok(spaceRecord?.worktree, "Herdr groups the review Space with the repository workspace");
    assert.equal((await snapshot()).focused_pane_id, focusBefore, "a worktree Space never steals focus");
    assert.deepEqual(rectFor(await geometry(), parent), rectFor(beforeCommittee, parent));
    // Herdr closes a Space with its last pane; the plugin then removes a clean
    // checkout and keeps a dirty one, reporting it, so no directory is left behind unnoticed.
    for (const w of [handed, ...analysts]) await h("pane", "close", w.paneId);
    await until("the closed worktree workers are reported gone", async () => {
      const current = await workers();
      return [handed, ...analysts].every(w => ["gone", "exited", "closed"].includes(current.find(x => x.id === w.id)?.status ?? ""));
    });
    const afterClose = await snapshot();
    assert.ok(!afterClose.workspaces.some((w: { workspace_id: string }) => w.workspace_id === reviewSpace));
    assert.equal(afterClose.focused_pane_id, focusBefore);
    await until("the orphaned checkouts are swept", async () => {
      const current = await workers();
      return [handed, ...analysts].every(w => ["removed", "kept"].includes(current.find(x => x.id === w.id)?.worktree?.state ?? ""));
    }, 20_000);
    for (const w of [handed, ...analysts]) {
      const state = (await workers()).find(x => x.id === w.id)?.worktree?.state;
      assert.equal(existsSync(join(w.cwd, "README.md")), state === "kept", `${w.id.slice(0, 8)}: a clean checkout leaves with its Space, a dirty one is kept and reported`);
    }

    // A zoomed Agents tab is left alone: the next workflow opens another tab
    // instead of unzooming it or splitting anything inside it.
    await h("pane", "zoom", "--pane", restored.paneId, "--on");
    const zoomed = await layoutOf(restored.paneId);
    assert.equal(zoomed.zoomed, true);
    const [elsewhere] = (await a("start", "advisor", "--brief-file", brief)).workers as Worker[];
    assert.notEqual(elsewhere.tabId, restored.tabId, "a zoomed Agents tab is not reused");
    assert.notEqual(elsewhere.tabId, callerTab);
    assert.deepEqual(await layoutOf(restored.paneId), zoomed, "the zoomed tab was not unzoomed or re-split");
    assert.deepEqual(rectFor(await geometry(), parent), rectFor(beforeCommittee, parent));
    await h("pane", "zoom", "--pane", restored.paneId, "--off");

    assert.equal((await manage("uninstall")).installed, false);
    assert.deepEqual(JSON.parse((await h("plugin", "list", "--plugin", "dev.herdgate.agents", "--json")).stdout).result.plugins, []);
    assert.ok((await snapshot()).panes.some((pane: { pane_id: string }) => pane.pane_id === restored.paneId), "uninstall did not close the Pi worker");
    await manage("install");
    const existing = (await workers()).find(w => w.id === first.id);
    assert.equal(existing?.terminalId, restored.terminalId, "reinstall recovers the same registry and worker");
    assert.match((await a("read", first.id)).text, /Operation aborted/, "the current viewport still belongs to the restored Pi");

    // The parent Pi delegates with a bash tool and yields. Check model inputs
    // for callbacks; never use the controller's status/read of these workers.
    await h("integration", "install", "pi");
    const inbox = await manage("install", "--with-pi");
    assert.equal(inbox.piReloadRequired, true);
    const nextLayout = JSON.parse((await h("workspace", "create", "--cwd", work, "--label", "return-parent", "--focus")).stdout).result;
    const parentPane: string = nextLayout.root_pane.pane_id;
    const parentTab: string = nextLayout.root_pane.tab_id;
    const ws: string = nextLayout.workspace.workspace_id;
    const { root_pane: other } = JSON.parse((await h("tab", "create", "--workspace", ws, "--cwd", work, "--label", "User-work", "--no-focus")).stdout).result;
    const otherBefore = await layoutOf(other.pane_id);
    for (let i = 0; i < 2; i++) await h("pane", "split", "--pane", parentPane, "--direction", "right", "--no-focus");
    const cramped = await layoutOf(parentPane);
    assert.ok(rectFor(cramped, parentPane)!.width < 40, "caller is too narrow even for an Advisor split");
    const parentName = "fixture-return-parent";
    const { path: parentSession, seq: parentStart } = await startParent(h, parentName, parentPane);
    const parentAgent = async () => JSON.parse((await h("agent", "get", parentName)).stdout).result.agent;
    const callbacks = () => modelCalls().filter(row => row.event === "call" && row.newInput && row.text?.startsWith("[herdgate-agents-result]"));
    let parentCommands = 0;
    const fromPi = async (...args: string[]) => {
      const output = join(root, `parent-call-${++parentCommands}.json`);
      const command = [process.execPath, rootCli, "agents", ...args, "--json"].map(quote).join(" ");
      writeFileSync(join(root, "parent-command"), `${command} >${quote(output)} 2>>${quote(errors)}`);
      await h("agent", "prompt", parentName, "HG_PARENT_DELEGATE");
      const result = await until("parent submitted through its own pane", () => JSON.parse(readFileSync(output, "utf8")), 30_000);
      assert.equal(result.ok, true, JSON.stringify(result));
      return result;
    };
    const startFromPi = async (mode: string, ...extra: string[]) =>
      (await fromPi("start", mode, "--brief-file", brief, ...extra)).workers as Worker[];
    writeFileSync(brief, "Return smoke.\nFIXTURE_HOLD\n");
    const overflow = await startFromPi("committee");
    const tabId = overflow[0].tabId;
    assert.equal(overflow.length, 2);
    assert.ok(tabId && tabId !== parentTab && tabId !== other.tab_id);
    assert.ok(overflow.every(w => w.tabId === tabId && w.parent.paneId === parentPane && w.parent.tabId === parentTab));
    const { tab } = JSON.parse((await h("tab", "get", tabId)).stdout).result;
    assert.equal(tab.workspace_id, ws);
    assert.match(tab.label, /^Agents /);
    const assertOriginUntouched = async () => {
      assert.equal((await snapshot()).focused_pane_id, parentPane);
      assert.deepEqual(await layoutOf(parentPane), cramped);
      assert.deepEqual(await layoutOf(other.pane_id), otherBefore);
    };
    await assertOriginUntouched();
    assert.equal((await layoutOf(overflow[0].paneId)).panes.length, 2, "root pane was used by the first worker");
    await until("overflow tab is visible in the user's workspace without stealing focus", async () => (await screen()).includes(tab.label));
    await until("the parent yielded and both background workers reached the model", async () => {
      const calls = modelCalls();
      const agent = await parentAgent();
      return overflow.every(w => calls.some(row => row.event === "call" && row.hold && row.pane === w.paneId))
        && agent.completion_seq > parentStart && ["idle", "done"].includes(agent.agent_status);
    });
    assert.equal(callbacks().length, 0);
    const draft = "FIX_DRAFT_6d8c";
    await tmux("send-keys", "-l", draft); // No Enter: leave an unsent user draft.
    await until("the draft is visible before the workers finish", async () => (await screen()).includes(draft));
    writeFileSync(join(root, "release"), "finish both workers");
    const assertReturns = async (expected: Worker[]) => {
      await until("each worker delivered its own result to the original parent model", () => callbacks().length >= expected.length);
      const returned = callbacks();
      assert.equal(returned.length, expected.length);
      const history = readFileSync(parentSession, "utf8").trim().split("\n").map(line => JSON.parse(line));
      const inboxEntries = history.filter(row => row.type === "custom_message" && row.customType === "herdgate-agents-result");
      assert.equal(inboxEntries.length, expected.length, "Pi persists results as extension messages, not typed prompts");
      for (const worker of expected) {
        assert.equal(inboxEntries.filter(row => row.details?.requestId === worker.request.id && row.details?.workerId === worker.id).length, 1);
        assert.equal(returned.filter(row => row.pane === parentPane && row.text?.includes(`"requestId":"${worker.request.id}"`)
          && row.text.includes('"reply":"HG_NATIVE_REPLY"')).length, 1);
      }
      await until("the parent processed the callbacks visibly", async () => (await screen()).includes("HG_PARENT_RECEIVED")
        && ["idle", "done"].includes((await parentAgent()).agent_status));
    };
    await until("the first result reaches the parent model", () => callbacks().length > 0);
    assert.ok(!modelCalls().some(row => row.text?.includes(draft)), "an automatic callback must not submit the user's draft");
    await assertReturns(overflow);
    assert.ok((await screen()).includes(draft), "the draft stays in the editor after both callbacks");
    await tmux("send-keys", "C-u"); // Clear only the synthetic draft in the fixture.
    await until("the fixture editor is clear for the next delegation", async () => !(await screen()).includes(draft));
    writeFileSync(brief, "Reuse the overflow tab for this short reply.\n");
    const [reused] = await startFromPi("advisor");
    assert.equal(reused.tabId, tabId, "the next delegation reused the owned tab");
    assert.equal((await layoutOf(reused.paneId)).panes.length, 3);
    await assertReturns([...overflow, reused]);
    await assertOriginUntouched();
    writeFileSync(brief, "Run in a Space and return here.\n");
    const [spaced] = await startFromPi("advisor", "--space");
    assert.ok(spaced.spaceId && spaced.spaceId !== ws, "the worker left the caller's workspace");
    assert.equal(spaced.parent.paneId, parentPane);
    assert.equal((await snapshot()).workspaces.find((w: { workspace_id: string }) => w.workspace_id === spaced.spaceId)?.label, `Agents ${parentPane}`);
    assert.equal((await layoutOf(spaced.paneId)).panes.length, 1, "the Space's own root pane hosts the worker");
    await assertReturns([...overflow, reused, spaced]);
    const retireOutput = join(root, "retired.json");
    writeFileSync(join(root, "retire-command"), [process.execPath, rootCli, "agents", "retire", "WORKER_ID", "--request", "REQUEST_ID", "--json"]
      .map(quote).join(" ") + ` >${quote(retireOutput)} 2>>${quote(errors)}`);
    const [isolated] = await startFromPi("handoff", "--worktree", "fixture-return", "--base", commit);
    assert.ok(isolated.spaceId && ![ws, spaced.spaceId].includes(isolated.spaceId));
    assert.equal(isolated.worktree?.commit, commit);
    const expected = [...overflow, reused, spaced, isolated];
    await assertReturns(expected);
    assert.ok(modelCalls().some(row => row.pane === isolated.paneId && row.cwd === isolated.cwd && row.text?.includes(commit)));
    await assertOriginUntouched();
    const retired = await until("Pi retires the Handoff from inside the actual callback turn", () => JSON.parse(readFileSync(retireOutput, "utf8")));
    assert.equal(retired.changed, true, JSON.stringify(retired));
    assert.ok(!(await snapshot()).panes.some((p: { pane_id: string }) => p.pane_id === isolated.paneId));
    assert.ok(!existsSync(join(isolated.cwd, "README.md")), "retire removes the clean checkout with its pane; nothing is left behind");
    assert.equal((await git("rev-parse", "--verify", "fixture-return")).stdout.trim(), commit, "the branch keeps the pinned base");
    const archived = JSON.parse(readFileSync(isolated.request.reportPath, "utf8"));
    assert.equal(archived.result.reply, "HG_NATIVE_REPLY");
    assert.equal(archived.retirement.phase, "closed");
    assert.equal(archived.delivery.phase, "accepted");
    await assertOriginUntouched();

    writeFileSync(brief, "Write a checkpoint before the fixture crashes.\nFIXTURE_CRASH_CHECKPOINT\n");
    const [crashing] = await startFromPi("handoff", "--space");
    await until("worker persisted an assistant step and a tool result", () => modelCalls().some(row => row.pane === crashing.paneId && row.checkpointStored));
    writeFileSync(join(root, "crash-worker"), "kill the fixture Pi only");
    const crash = await until("worker death was checkpointed without a pane read", () => {
      const data = JSON.parse(readFileSync(crashing.request.reportPath, "utf8"));
      // Herdr can still detect a stale or different occupant in the shell
      // left by SIGKILL; none of these lifecycle observations implies a reply.
      return ["gone", "exited", "different_agent"].includes(data.result?.status) ? data : null;
    });
    assert.equal(crash.progress.lastAssistantText, "CHECKPOINT_FINDING");
    assert.equal(crash.progress.toolResults, 1);
    assert.equal(crash.result.reply, undefined);
    await until("parent received a failure, not the partial text as a reply", () => callbacks().some(row =>
      row.pane === parentPane && row.text?.includes(`"requestId":"${crashing.request.id}"`)
      && !row.text.includes('"reply":') && !row.text.includes("CHECKPOINT_FINDING")));
    await assertOriginUntouched();
    await h("agent", "focus", spaced.name); // what the dashboard's focus command issues
    await until("focus presents the worker's Space", async () => {
      const current = await snapshot();
      return current.focused_pane_id === spaced.paneId && current.focused_workspace_id === spaced.spaceId && (await screen()).includes("Run in a Space and return here.");
    });
    assert.ok(!(await screen()).includes("Herdgate Agents"));
    await h("workspace", "focus", ws);
    await until("back in the caller's Space", async () => {
      const current = await snapshot();
      return current.focused_workspace_id === ws && current.focused_pane_id === parentPane;
    });
    await assertOriginUntouched();

    // The human's dashboard asks for a Space too, and lands on the worker.
    await openPanel();
    await enter("space advisor Done from the dashboard.");
    // Status is scoped to the calling terminal: ask as the Pi parent's pane.
    const parentStatus = async () => JSON.parse((await run(process.execPath, [rootCli, "agents", "status", "--json"],
      { HERDR_ENV: "1", HERDR_BIN_PATH: herdr, HERDR_WORKSPACE_ID: ws, HERDR_PANE_ID: parentPane, HERDR_TAB_ID: parentTab })).stdout).workers as Worker[];
    diagnose = parentStatus;
    const dash = await until("dashboard Space worker settles in the tracked Space", async () => (await parentStatus()).find(w =>
      w.mode === "advisor" && !expected.some(prior => prior.id === w.id) && w.parent.paneId === parentPane
      && ["response_observed", "settled"].includes(w.request?.phase)));
    assert.equal(dash.spaceId, spaced.spaceId, "the parent's Agents Space is reused");
    assert.notEqual(dash.tabId, spaced.tabId, "in a fresh tab");
    await until("the dashboard closed on the worker's pane in its Space", async () => {
      const current = await snapshot();
      return current.focused_pane_id === dash.paneId && current.focused_workspace_id === dash.spaceId && !(await screen()).includes("Herdgate Agents");
    });
    // A dashboard start has no Pi caller to return to; the human reads or watches the Space.
    assert.equal(dash.request.delivery, undefined);
    assert.equal(callbacks().length, expected.length + 1, "no callback without an identified Pi caller");
    t.diagnostic(`${expected.length}/${expected.length} successful callbacks, draft preserved, Handoff retired; SIGKILL preserved partial progress with a failure callback`);
    // Focus now shows the dashboard's worker by design; the caller's layout is still intact.
    assert.deepEqual(await layoutOf(parentPane), cramped);
    assert.deepEqual(await layoutOf(other.pane_id), otherBefore);
  } catch (error) {
    t.diagnostic(log);
    const terminal = await screen().catch(() => "No UI");
    t.diagnostic(terminal.split("\n").filter(line => /agent|herdr|worktree|focus|Error|busy|prompt/i.test(line)).slice(0, 30).join("\n"));
    t.diagnostic(JSON.stringify(await diagnose?.().catch(() => null)));
    try { t.diagnostic(readFileSync(join(root, "agent-call.err"), "utf8").slice(-1500)); } catch { /* caller did not run */ }
    try { t.diagnostic(readFileSync(join(root, "events.jsonl"), "utf8").slice(-2500)); } catch { /* fixture did not get to the model */ }
    t.diagnostic((await h("plugin", "log", "list", "--plugin", "dev.herdgate.agents", "--limit", "10").catch(() => ({ stdout: "No plugin logs" }))).stdout);
    throw error;
  } finally {
    await tmux("kill-server").catch(() => {});
    await h("server", "stop").catch(() => {});
    if (server.exitCode === null && server.signalCode === null) {
      const exited = once(server, "exit");
      server.kill();
      await exited;
    }
    rmSync(root, { recursive: true, force: true });
  }
});

test("a worker that hit a provider error continues on the same Pi conversation with the next model, and the answer returns to the parent", {
  skip: (process.platform !== "linux" || !herdr || !pi) && "requires TEST_HERDR_BIN and TEST_PI_BIN on Linux",
  timeout: 110_000,
}, async t => {
  assert.ok(herdr && pi);
  const root = mkdtempSync(join(tmpdir(), "hg-agents-resume-"));
  const socket = join(root, "herdr.sock");
  const home = join(root, "home");
  const work = join(root, "workspace");
  const bin = join(root, "bin");
  const piDir = join(home, "pi");
  for (const p of [home, join(home, "run"), work, bin, piDir]) mkdirSync(p, { recursive: true });
  writeFileSync(join(bin, "pi"), piWrapper(pi), { mode: 0o700 });
  writeFileSync(join(home, "config.toml"), "onboarding = false\n[remote]\nmanage_ssh_config = false\n");
  writeFileSync(join(piDir, "settings.json"), JSON.stringify({ defaultProvider: "hg-agents-fixture", defaultModel: "test",
    extensions: [join(dir, "test", "fixtures", "agents-plugin-provider.mjs")] }));
  const brief = join(root, "brief.md");
  const errors = join(root, "agent-call.err");
  writeFileSync(brief, "A request the fixture provider refuses.\nFIXTURE_PROVIDER_ERROR\n");
  const env = {
    PATH: `${bin}:/usr/bin:/bin`, HOME: home, USERPROFILE: home, SHELL: "/bin/sh", TERM: "xterm-256color", LANG: "C.UTF-8",
    XDG_CONFIG_HOME: join(home, "config"), XDG_STATE_HOME: join(home, "state"), XDG_CACHE_HOME: join(home, "cache"),
    XDG_DATA_HOME: join(home, "data"), XDG_RUNTIME_DIR: join(home, "run"), HERDR_CONFIG_PATH: join(home, "config.toml"),
    HERDR_SOCKET_PATH: socket, PI_CODING_AGENT_DIR: piDir, PI_TELEMETRY: "0", HG_TEST_AGENTS_PROVIDER: root,
  };
  const run = (cmd: string, args: string[], extra = {}) => exec(cmd, args, { cwd: work, env: { ...env, ...extra }, timeout: 38_000 });
  const h = (...args: string[]) => run(herdr, args);
  const manage = async (...args: string[]) => JSON.parse((await run(process.execPath, [rootCli, "agents", ...args], { HERDR_BIN_PATH: herdr })).stdout);
  const server = spawn(herdr, ["server"], { cwd: work, env, stdio: ["ignore", "ignore", "pipe"] });
  let log = "";
  server.stderr.setEncoding("utf8").on("data", line => { log = (log + line).slice(-4000); });
  try {
    await manage("install");
    await until("private Herdr socket", async () => {
      const status = JSON.parse((await h("status", "server", "--json")).stdout);
      return status.socket === socket && status.running === true;
    });
    await h("integration", "install", "pi");
    assert.equal((await manage("install", "--with-pi")).installed !== false, true);
    const create = JSON.parse((await h("workspace", "create", "--cwd", work, "--label", "resume-parent", "--focus")).stdout).result;
    const parentPane: string = create.root_pane.pane_id;
    const parentName = "fixture-resume-parent";
    await startParent(h, parentName, parentPane);
    const modelCalls = () => readFileSync(join(root, "events.jsonl"), "utf8").trim().split("\n").map(line => JSON.parse(line) as ModelEvent);
    const callbacks = () => modelCalls().filter(row => row.event === "call" && row.newInput && row.text?.startsWith("[herdgate-agents-result]"));
    let commands = 0;
    // The parent Pi runs every command itself, from inside its own pane, the way an agent does.
    const fromPi = async (...args: string[]) => {
      const output = join(root, `parent-call-${++commands}.json`);
      writeFileSync(join(root, "parent-command"), [process.execPath, rootCli, "agents", ...args, "--json"].map(quote).join(" ") + ` >${quote(output)} 2>>${quote(errors)}`);
      await h("agent", "prompt", parentName, "HG_PARENT_DELEGATE");
      const result = await until(`parent ran agents ${args[0]}`, () => JSON.parse(readFileSync(output, "utf8")), 30_000);
      assert.notEqual(result.ok, false, JSON.stringify(result)); // reads (status, results) carry no ok
      return result;
    };

    // The provider ends the turn with an error (a rate limit): the record and the conversation stay.
    const [worker] = (await fromPi("start", "advisor", "--brief-file", brief, "--model", "hg-agents-fixture/test")).workers as Worker[];
    const short = worker.id.slice(0, 8);
    await until("the worker's provider error reached the parent as a failure, not a reply", () => callbacks().find(row =>
      row.pane === parentPane && row.text?.includes(`"workerId":"${worker.id}"`) && row.text.includes('"status":"provider_error"') && !row.text.includes('"reply":')), 30_000);
    const sessionBefore = JSON.parse((await h("agent", "get", worker.name)).stdout).result.agent.agent_session.value as string;
    assert.equal((await fromPi("close", short)).changed, true, "the idle Pi after the error closes without --yes");

    // The parent moves the same record to the next model and resumes: a new pane, the same conversation.
    const changed = await fromPi("model", short, "--model", "hg-agents-fixture/test2");
    assert.equal(changed.changed, true);
    assert.equal(changed.worker.profile.model, "hg-agents-fixture/test2");
    assert.ok(changed.worker.profile.profileChangedAt);
    const resumed = await fromPi("resume", short);
    assert.equal(resumed.ok, true, JSON.stringify(resumed));
    assert.equal(resumed.worker.id, worker.id, "the same worker record continues");
    assert.notEqual(resumed.worker.paneId, worker.paneId);
    assert.notEqual(resumed.worker.tabId, create.root_pane.tab_id, "the replacement never splits the caller's tab");
    assert.notEqual(resumed.worker.request.id, worker.request.id, "a new request on the old conversation");
    await until("the resumed worker answered on the next model and the parent received it", () => {
      const call = modelCalls().find(row => row.event === "call" && row.pane === resumed.worker.paneId && row.text?.includes("Continue the work you had before this worker stopped"));
      return call?.model === "test2" && callbacks().find(row => row.pane === parentPane && row.text?.includes(`"workerId":"${worker.id}"`)
        && row.text?.includes(`"requestId":"${resumed.worker.request.id}"`) && row.text.includes('"reply":"HG_NATIVE_REPLY"') && row.text.includes('"status":"reply"'));
    }, 30_000);
    const sessionAfter = JSON.parse((await h("agent", "get", worker.name)).stdout).result.agent.agent_session.value as string;
    assert.equal(sessionAfter, sessionBefore, "resume continues the saved Pi conversation, it does not start over");
    const panes = (JSON.parse((await h("api", "snapshot")).stdout).result.snapshot.panes as { pane_id: string }[]).map(pane => pane.pane_id);
    assert.ok(!panes.includes(worker.paneId) && panes.includes(resumed.worker.paneId), "the old pane is gone and the replacement is there");
    const results = await fromPi("results");
    assert.equal(results.waiting, 1);
    assert.equal(results.workers[0].request.result.reply, "HG_NATIVE_REPLY");
    assert.ok(results.workers[0].request.reportPath && results.workers[0].request.transcriptPath, "the parent gets the evidence paths in one read");
    t.diagnostic("provider_error callback → close → model → resume on the same Pi conversation → reply callback with results paths");
    t.diagnostic(log);
  } catch (error) {
    t.diagnostic(log);
    t.diagnostic(JSON.stringify((await h("api", "snapshot").catch(() => ({ stdout: "{}" })))).slice(0, 1500));
    try { t.diagnostic(readFileSync(join(root, "events.jsonl"), "utf8").slice(-2500)); } catch { /* fixture did not get to the model */ }
    try { t.diagnostic(readFileSync(errors, "utf8").slice(-1500)); } catch { /* parent did not run a command */ }
    throw error;
  } finally {
    await h("server", "stop").catch(() => {});
    if (server.exitCode === null && server.signalCode === null) {
      const exited = once(server, "exit");
      server.kill();
      await exited;
    }
    rmSync(root, { recursive: true, force: true });
  }
});

// Teams on starts a detached watcher per registry (watcher.mjs), the gate a runner, and the server's last
// hooks (index.mjs) can still be running, and still start a watcher, a moment after it is gone: all outlive
// the server. The processes whose command line names `root` are this test's, and none other's.
function leftoverProcesses(root: string) {
  const found: { pid: number; cmdline: string }[] = [];
  for (const entry of readdirSync("/proc")) {
    if (!/^\d+$/.test(entry)) continue;
    try {
      const cmdline = readFileSync(`/proc/${entry}/cmdline`, "utf8");
      if (cmdline.includes(root) && /\b(index|watcher|runner)\.mjs/.test(cmdline)) found.push({ pid: Number(entry), cmdline });
    } catch { /* gone meanwhile */ }
  }
  return found;
}
async function endLeftovers(root: string) {
  // Look, end what is there, look again (found: one watcher left per run when the look came too early):
  // leave only once two looks in a row, half a second apart, found nothing.
  let quiet = 0;
  for (let round = 0; round < 20 && quiet < 2; round++) {
    const left = leftoverProcesses(root);
    for (const { pid } of left) { try { process.kill(pid, "SIGKILL"); } catch { /* gone meanwhile */ } }
    quiet = left.length ? 0 : quiet + 1;
    await delay(500);
  }
  assert.deepEqual(leftoverProcesses(root), [], "no hook, watcher or runner of this registry outlives the test");
}

// A team of one Lead and one Peer (herdgate-teams 02 §7, 03 §4) on real Herdr and real Pi: a charter, a Lead
// that hands one task to a Peer, the Peer's commit and CANDIDATE, the gate, `verdict accept`, `integrate`, the
// Lead's CANDIDATE, the owner's accept, `merge-main`. The model is the offline fixture
// test/fixtures/agents-teams-provider.mjs: every command is a bash tool call the member runs in its own pane.
// The owner is who the process tree says (identity.mjs): from inside an agent's tree this test cannot turn
// Teams on, and says so; CI and the owner's own shell are outside any agent.
test("a Lead and one Peer take a task through the gate into main: handoff, CANDIDATE, verdict accept, integrate, accept, merge-main", {
  skip: (process.platform !== "linux" || !herdr || !pi) && "requires TEST_HERDR_BIN and TEST_PI_BIN on Linux",
  timeout: 150_000,
}, async t => {
  assert.ok(herdr && pi);
  // The owner is who the process tree says (identity.mjs): inside an agent's tree nobody may approve, so
  // Teams cannot be turned on there; CI and the owner's own shell are outside any agent.
  const who = resolveCaller({ pid: process.pid });
  if (who.kind !== "owner") return t.skip(`this process is ${who.kind}${"reason" in who ? ` (${who.reason})` : ""} by ancestry, not the owner; run it from a shell outside any agent`);
  const started = performance.now();
  const root = mkdtempSync(join(tmpdir(), "hg-agents-teams-"));
  const socket = join(root, "herdr.sock");
  const home = join(root, "home");
  const work = join(root, "workspace");
  const bin = join(root, "bin");
  const piDir = join(home, "pi");
  for (const p of [home, join(home, "run"), work, bin, piDir]) mkdirSync(p, { recursive: true });
  writeFileSync(join(bin, "pi"), piWrapper(pi), { mode: 0o700 });
  writeFileSync(join(home, "config.toml"), "onboarding = false\n[remote]\nmanage_ssh_config = false\n");
  writeFileSync(join(piDir, "settings.json"), JSON.stringify({ defaultProvider: "hg-agents-fixture", defaultModel: "test",
    extensions: [join(dir, "test", "fixtures", "agents-teams-provider.mjs")] }));
  // Members call `herdgate agents` from their own panes (the fixture's bash tool calls): HERDR_BIN_PATH is
  // how the plugin finds Herdr there (herdr.mjs), HG_TEST_HERDGATE_CLI the fixture's path to this checkout.
  const env = {
    PATH: `${bin}:/usr/bin:/bin`, HOME: home, USERPROFILE: home, SHELL: "/bin/sh", TERM: "xterm-256color", LANG: "C.UTF-8",
    XDG_CONFIG_HOME: join(home, "config"), XDG_STATE_HOME: join(home, "state"), XDG_CACHE_HOME: join(home, "cache"),
    XDG_DATA_HOME: join(home, "data"), XDG_RUNTIME_DIR: join(home, "run"), HERDR_CONFIG_PATH: join(home, "config.toml"),
    HERDR_SOCKET_PATH: socket, PI_CODING_AGENT_DIR: piDir, PI_TELEMETRY: "0", HG_TEST_AGENTS_PROVIDER: root,
    HERDR_BIN_PATH: herdr, HG_TEST_HERDGATE_CLI: rootCli,
  };
  const run = (cmd: string, args: string[], extra = {}) => exec(cmd, args, { cwd: work, env: { ...env, ...extra }, timeout: 58_000 });
  const h = (...args: string[]) => run(herdr, args);
  const git = (...args: string[]) => run("git", ["-c", "commit.gpgsign=false", ...args]);
  const head = async (ref: string) => (await git("rev-parse", ref)).stdout.trim();
  // The owner, from outside every pane: its own channel for the decisions (the identity is this process's
  // ancestry), `--owner` for the reads that answer for the machine (owner.mjs).
  // `install` takes no flag and answers JSON already.
  const own = (command: string) => ["install", "approvals", "approve", "reject", "approver", "team"].includes(command);
  const owner = async (...args: string[]) => JSON.parse((await run(process.execPath, [rootCli, "agents", ...args,
    ...(own(args[0]) ? [] : ["--owner"]), ...(args[0] === "install" ? [] : ["--json"])]).catch((error: { stdout?: string; stderr?: string; message?: string }) => ({ stdout: error.stdout?.trim() ? error.stdout : JSON.stringify({ ok: false, output: "refused", why: String(error.message).slice(0, 300), stderr: String(error.stderr ?? "").slice(0, 300) }) }))).stdout);
  const server = spawn(herdr, ["server"], { cwd: work, env, stdio: ["ignore", "ignore", "pipe"] });
  let log = "";
  server.stderr.setEncoding("utf8").on("data", line => { log = (log + line).slice(-4000); });
  // What the owner types in their own (shell) pane: `--json` keeps a command's record (its text is `output`).
  let paneCalls = 0;
  let parentPane = "";
  let installed: Record<string, any> = {};
  const inPane = async (...args: string[]): Promise<Record<string, any>> => {
    const out = join(root, `pane-${++paneCalls}.txt`);
    const errors = join(root, "pane.err");
    writeFileSync(join(root, "pane-command"), [process.execPath, rootCli, "agents", ...args, "--json"].map(quote).join(" ") + ` >${quote(out)} 2>>${quote(errors)}`);
    await h("pane", "run", parentPane, ["sh", "-c", readFileSync(join(root, "pane-command"), "utf8")].map(quote).join(" "));
    return until(`the owner's pane ran agents ${args[0]}`, () => {
      const text = readFileSync(out, "utf8");
      if (!text.trim()) return null;
      try { return JSON.parse(text); } catch { return { raw: text, stderr: readFileSync(errors, "utf8").slice(-300) }; }
    }, 60_000);
  };
  // What a member's command wrote (the fixture redirects each answer to a file): its record, once it is there.
  const wrote = (name: string) => until(name, () => {
    try { const text = readFileSync(join(root, name), "utf8"); return text.trim() ? JSON.parse(text) : null; } catch { return null; }
  }, 60_000) as Promise<Record<string, any>>;
  const events = () => readFileSync(join(root, "events.jsonl"), "utf8").trim().split("\n").map(line => JSON.parse(line) as ModelEvent & { script?: string; reason?: string });
  try {
    await git("init", "-q", "-b", "main");
    await run("sh", ["-c", "mkdir -p src/auth && echo hello > README && echo a > src/auth/a.txt"]);
    await git("add", "-A");
    await git("-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-qm", "init");
    const mainBefore = await head("main");
    installed = await owner("install");
    assert.equal(installed.installed, true, JSON.stringify(installed));
    await until("private Herdr socket", async () => {
      const status = JSON.parse((await h("status", "server", "--json")).stdout);
      return status.socket === socket && status.running === true;
    });
    await h("integration", "install", "pi");
    assert.equal((await owner("install", "--with-pi")).installed !== false, true);
    parentPane = (JSON.parse((await h("workspace", "create", "--cwd", work, "--label", "owner", "--focus")).stdout).result.root_pane as { pane_id: string }).pane_id;
    // 1: Teams on. `config set` is privileged, so in a pane it only pends an approval; `approve` is the owner's,
    // from outside. Herdr links the plugin a moment after `install` (its list is what the owner channel checks).
    const enabled = await inPane("config", "set", "enabled", "true");
    const approval = /approve ([0-9a-f-]{36})/.exec(JSON.stringify(enabled))?.[1];
    assert.ok(approval, JSON.stringify(enabled));
    const approved = await until("the owner's approve ran", async () => {
      const answer = await owner("approve", approval) as { ok: boolean; output?: string; why?: string };
      return answer.ok === true || !/not linked/i.test(JSON.stringify(answer)) ? answer : null;
    }, 20_000) as { ok: boolean; output?: string };
    assert.equal(approved.ok, true, JSON.stringify(approved));
    const tests = await inPane("config", "set", "test_commands", JSON.stringify({ unit: "test -f src/auth/ok.txt" }));
    assert.equal((await owner("approve", /approve ([0-9a-f-]{36})/.exec(JSON.stringify(tests))![1])).ok, true);
    const charter = join(root, "charter.md");
    writeFileSync(charter, "---\ngoal: src/auth/ok.txt says ok\nscope: [src/auth/**]\nout_of_scope: everything else\ndone_when:\n  - src/auth/ok.txt says ok\ntest: unit\n---\nKeep it small.\n");
    const chartered = await inPane("charter", "--name", "t1", `@${charter}`);
    assert.equal(chartered.ok, true, JSON.stringify(chartered));
    assert.match(chartered.id, /^hc-t1-/);
    const leadStarted = await inPane("lead", "--name", "t1", "--model", "hg-agents-fixture/test", "HG_TEAMS_LEAD_HANDOFF hand the task to one Peer, then yield");
    assert.equal(leadStarted.ok, true, JSON.stringify(leadStarted));
    assert.equal(leadStarted.output, `Lead t1 started (${leadStarted.workers[0].id.slice(0, 8)})`, "--json keeps the record, and the record carries the text");
    const leadShort = leadStarted.workers[0].id.slice(0, 8) as string;
    const lead = async () => (await owner("status", leadShort)).workers[0] as Worker;
    // 5, the other way round: while nothing has passed, the workstream gate refuses merge-main and main stays.
    const early = await inPane("merge-main", "t1", "--evidence", "src/auth/ok.txt");
    assert.equal(early.ok, false, JSON.stringify(early));
    assert.equal(early.result.reason, "gate", JSON.stringify(early));
    assert.match(early.result.reasons.join("\n"), /(peers: fix \(running\)|done_when: src\/auth\/ok\.txt is neither)/, JSON.stringify(early));
    assert.equal(await head("main"), mainBefore, "a refused gate leaves main alone");
    // 2: the Lead hands one task to a Peer, from its own pane; the Peer commits inside its scope and answers CANDIDATE.
    const handoff = await wrote("lead-handoff.json");
    assert.equal(handoff.ok, true, JSON.stringify(handoff));
    const peer = handoff.workers[0];
    assert.equal(peer.role, "handoff");
    assert.equal(peer.branch, "team/t1/t/fix");
    // 3: the gate passes and the Lead hears it. That message is queued by the runner, a process of its own,
    // and the Lead's turn is over by then: no pane event would wake a delivery (found on real Herdr: queued
    // for 60 s), so the runner asks for the scan (runner.mjs). Only files are read here: an owner command in
    // the pane would be an event, and hide a stall.
    const verdict = await wrote("lead-verdict.json");
    assert.equal(verdict.ok, true, JSON.stringify(verdict));
    assert.match(verdict.output, new RegExp(`^accepted ${peer.name} \\(task fix, .* into int\\); retired$`));
    const integrated = await wrote("lead-integrate.json");
    assert.equal(integrated.ok, true, JSON.stringify(integrated));
    assert.match(integrated.output, /^integrate team\/t1\/work into team\/t1\/int: /);
    const intHead = await head("team/t1/int");
    assert.equal(await head("team/t1/t/fix"), intHead, "what passed the gate is what merged");
    assert.notEqual(intHead, mainBefore);
    // 4: the Lead's own CANDIDATE settles, with a report; the owner accepts the workstream on its evidence.
    const leadPane = (await lead()).paneId;
    await until("the Lead's CANDIDATE turn settled", async () => {
      const rows = events();
      const said = rows.findIndex(row => row.event === "call" && row.script?.startsWith("CANDIDATE") && row.pane === leadPane);
      return said >= 0 && rows.slice(said).some(row => row.event === "result") && (await lead())?.request?.phase === "settled";
    }, 60_000);
    const results = await owner("results");
    for (const member of [await lead(), peer]) {
      const report = (results.workers as Worker[]).find(w => w.id === member.id)?.request?.reportPath;
      assert.ok(report && existsSync(report), `${member.name}'s report is there for the owner`);
    }
    const accepted = await inPane("verdict", leadShort, "accept", "--evidence", "src/auth/ok.txt");
    assert.equal(accepted.ok, true, JSON.stringify(accepted));
    assert.match(accepted.charter, /^hc-t1-/);
    assert.equal(accepted.output, `accepted workstream t1 (${accepted.charter})`);
    // 5: merge-main. `main` is checked out in the owner's tree, and under the default policy herdgate never
    // moves a working tree: the merge waits under refs/herdgate/pending-main/t1 with the old main kept, the
    // owner takes it there, and merge-main records it.
    const merged = await inPane("merge-main", "t1", "--evidence", "src/auth/ok.txt");
    assert.equal(merged.ok, true, JSON.stringify(merged));
    assert.equal(merged.merged, false, JSON.stringify(merged));
    assert.equal(merged.pending, true, JSON.stringify(merged));
    assert.equal(merged.held, "refs/herdgate/pending-main/t1");
    assert.equal(merged.production.policy, "notify");
    assert.equal(merged.output, `merged commit ${String(merged.commit).slice(0, 12)} waits for the owner: policy notify`);
    assert.equal(await head("refs/herdgate/pending-main/t1"), intHead);
    assert.equal(await head("main"), mainBefore);
    assert.equal((await git("for-each-ref", "--format=%(objectname)", "refs/herdgate/premerge/t1/")).stdout.trim(), mainBefore, "the old main is kept");
    await git("merge", "--ff-only", intHead);
    assert.equal(await head("main"), intHead, "main has the commit, and only now");
    const recorded = await inPane("merge-main", "t1", "--evidence", "src/auth/ok.txt");
    assert.equal(recorded.ok, true, JSON.stringify(recorded));
    assert.equal(recorded.kind, "noop", JSON.stringify(recorded));
    const board = await inPane("team");
    assert.equal(board.teams?.find((team: { team: string }) => team.team === "t1")?.charter?.state, "merged", JSON.stringify(board));
    assert.equal(board.teams[0].gate.tasks[0]?.state, "accepted");
    // The Peer's pane closed at the accept; the owner closes the Lead's. None is left open.
    assert.equal((await inPane("close", leadShort, "--yes")).changed, true);
    const left = (await owner("ls", "-a")).workers as Worker[];
    assert.deepEqual(left.filter(w => w.status !== "closed").map(w => w.name), []);
    assert.ok(left.some(w => w.id === peer.id && w.status === "closed"), "the accept retired the Peer");
    t.diagnostic(`handoff → CANDIDATE → gate → verdict accept → integrate → Lead CANDIDATE → accept → merge-main (pending, taken by the owner) in ${((performance.now() - started) / 1000).toFixed(1)} s`);
  } catch (error) {
    t.diagnostic(log);
    try { t.diagnostic(events().slice(-12).map(row => `${row.pane}:${row.event}:${row.script ?? row.reason ?? ""}`).join(" | ")); } catch { /* the model was not called */ }
    try { t.diagnostic(readFileSync(join(root, "pane.err"), "utf8").slice(-1500)); } catch { /* nothing failed in the pane */ }
    throw error;
  } finally {
    await h("server", "stop").catch(() => {});
    if (server.exitCode === null && server.signalCode === null) {
      const exited = once(server, "exit");
      server.kill();
      await exited;
    }
    await endLeftovers(root).finally(() => rmSync(root, { recursive: true, force: true }));
  }
});
