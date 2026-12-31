// Herdr App / herdr-core backend for Herdgate Agents: pure Core paths, snapshot
// mapping, terminal-session records, hc CLI errors/sender stripping, the
// adapter, `agents install --app`, and the owner's TUI+Core merge.
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test, { type TestContext } from "node:test";
import {
  CoreHerdrError, coreHerdr, coreKey, corePaths, coreSession, hcCli, isCoreEnv,
  coreAppKind, procStart, readTerminalSession, removeTerminalSession, snapshotFromTerminals, writeTerminalSession,
} from "../plugin/agents/server/core.mjs";
import { scan } from "../plugin/agents/server/core-scan.mjs";
import inbox from "../plugin/agents/server/pi-inbox.mjs";
import { ID } from "../plugin/agents/server/herdr.mjs";
import { Store, databasePath } from "../plugin/agents/server/state.mjs";

const skip = process.platform === "win32" && "fixture uses POSIX executable shims";
const quote = (value: string) => `'${value.replace(/'/g, `'\\''`)}'`;

function temp(t: TestContext, prefix = "hg-agents-core-") {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function baseEnv(root: string, extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    HOME: join(root, "home"), USERPROFILE: join(root, "home"),
    XDG_CONFIG_HOME: join(root, "config"), XDG_STATE_HOME: join(root, "state"),
    XDG_CACHE_HOME: join(root, "cache"), XDG_DATA_HOME: join(root, "data"),
    HC_SESSION: "core-test", PI_CODING_AGENT_DIR: join(root, "pi"),
    PATH: process.env.PATH ?? "",
    ...extra,
  };
  for (const key of ["HERDR_ENV", "HERDR_PANE_ID", "HERDR_SOCKET_PATH", "HERDR_PLUGIN_ID", "HC_TERMINAL_ID", "HERDGATE_AGENTS_CORE"]) {
    if (!(key in extra)) delete env[key];
  }
  return env;
}

const DEFAULT_TERMINAL = {
  address: "t1", name: "parent", state: "live", cwd: "/work", labels: {}, turn: 0,
  cols: 200, rows: 50, created_ms: 1_700_000_000_000, status_ms: 1_700_000_000_100,
  status: { app: "pi", state: "idle" }, reported: true,
  foreground: { name: "pi", argv: ["pi"], pid: 4242, cwd: "/work" },
};

function fakeHc(t: TestContext, root: string, initial: Record<string, unknown> = {}) {
  const script = join(root, "fake-hc.mjs");
  const bin = join(root, "hc");
  const stateFile = join(root, "hc-state.json");
  const logFile = join(root, "hc-log.jsonl");
  writeFileSync(stateFile, JSON.stringify({ next: 2, terminals: [DEFAULT_TERMINAL], ...initial }));
  writeFileSync(script, `import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
const args = process.argv.slice(2);
if (process.env.FAKE_HC_LOG) appendFileSync(process.env.FAKE_HC_LOG, JSON.stringify({
  argv: args, HC_TERMINAL_ID: process.env.HC_TERMINAL_ID ?? null, HC_SCOPE: process.env.HC_SCOPE ?? null,
  HC_SESSION: process.env.HC_SESSION ?? null,
}) + "\\n");
if (process.env.FAKE_HC_HANG === "1") { setTimeout(() => {}, 10000); }
const stateFile = process.env.FAKE_HC_STATE;
const state = JSON.parse(readFileSync(stateFile, "utf8"));
const save = () => writeFileSync(stateFile, JSON.stringify(state));
const out = value => process.stdout.write(JSON.stringify(value) + "\\n");
const fail = (kind, message, code = 3) => { process.stderr.write(JSON.stringify({ error: { kind, message, hint: "fixture" } }) + "\\n"); process.exit(code); };
const find = ref => state.terminals.find(term => term.address === ref || term.name === ref);
const [command, ...rest] = args;
if (command === "ls") out({ hidden_finished: 0, terminals: state.terminals.filter(term => rest.includes("--all") || term.state === "live") });
else if (command === "get") {
  if (state.invalidJson) { process.stdout.write("not json\\n"); process.exit(0); }
  const term = find(rest[0]);
  if (!term) fail("not_found", \`no terminal "\${rest[0]}"\`);
  out(term);
} else if (command === "run") {
  if (state.runFail) fail(state.runFail.kind ?? "command_failed", state.runFail.message ?? "run failed");
  if (state.nameTaken) fail("conflict", "name already in use");
  const value = flag => { const at = rest.indexOf(flag); return at >= 0 ? rest[at + 1] : undefined; };
  const name = value("--name");
  const labels = {};
  for (let i = 0; i < rest.length; i++) if (rest[i] === "--label" && rest[i + 1]) { const [k, ...v] = rest[i + 1].split("="); labels[k] = v.join("="); }
  const term = { address: \`t\${state.next++}\`, name, state: "live", cwd: value("--cwd") ?? "/work", labels, turn: 0,
    created_ms: Date.now(), status_ms: null, status: null, reported: false,
    foreground: { name: "pi", argv: ["pi"], pid: 5000 + state.next, cwd: value("--cwd") ?? "/work" } };
  state.terminals.push(term); save();
  out({ address: term.address, agent: "pi", cwd: term.cwd, name, state: "live", turn: 0 });
} else if (command === "send") {
  if (state.sendFail) fail(state.sendFail.kind, state.sendFail.message);
  const term = find(rest[0]);
  if (!term || term.state !== "live") fail("not_found", \`no terminal "\${rest[0]}"\`);
  if (term.status) term.status = { app: term.status.app ?? "pi", state: state.sendStatus ?? "working" };
  term.turn = (term.turn ?? 0) + 1; save();
  out({ started: true, status: term.status?.state ?? null, turn: term.turn });
} else if (command === "keys") {
  const term = find(rest[0]);
  if (!term) fail("not_found", \`no terminal "\${rest[0]}"\`);
  out({ status: term.status?.state ?? null, turn: term.turn ?? 0 });
} else if (command === "kill") {
  const term = find(rest[0]);
  if (!term) fail("not_found", \`no terminal "\${rest[0]}"\`);
  term.state = "finished"; term.exit_code = 0; term.reason = "killed"; save(); out(term);
} else if (command === "rm") {
  const term = find(rest[0]);
  if (!term) fail("not_found", \`no terminal "\${rest[0]}"\`);
  state.terminals = state.terminals.filter(entry => entry !== term); save(); out({ removed: term.address });
} else if (command === "read") {
  process.stdout.write("screen text\\n");
} else fail("unsupported", args.join(" "), 2);
`, { mode: 0o700 });
  writeFileSync(bin, `#!/bin/sh\nexec ${quote(process.execPath)} ${quote(script)} "$@"\n`, { mode: 0o700 });
  chmodSync(bin, 0o700);
  const env = baseEnv(root, { HERDGATE_HC_BIN: bin, FAKE_HC_STATE: stateFile, FAKE_HC_LOG: logFile });
  return {
    bin, stateFile, logFile, env,
    readState: () => JSON.parse(readFileSync(stateFile, "utf8")),
    writeState: (value: Record<string, unknown>) => writeFileSync(stateFile, JSON.stringify(value)),
    calls: () => existsSync(logFile) ? readFileSync(logFile, "utf8").trim().split("\n").filter(Boolean).map(line => JSON.parse(line) as { argv: string[]; HC_TERMINAL_ID: string | null; HC_SCOPE: string | null; HC_SESSION: string | null }) : [],
  };
}

test("Core session, key, paths and environment detection", () => {
  const root = mkdtempSync(join(tmpdir(), "hg-core-paths-"));
  try {
    const env = baseEnv(root);
    assert.equal(coreSession(env), "core-test");
    assert.equal(coreKey(env), coreKey(env));
    assert.match(coreKey(env), /^[0-9a-f]{64}$/);
    const paths = corePaths(env);
    assert.equal(paths.config, join(root, "config", "herdgate", "agents"));
    assert.match(paths.state, new RegExp(`^${root.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/state/herdgate/agents/core/core-test-[0-9a-f]{12}$`));
    assert.equal(corePaths({ ...env, HC_SESSION: "  other  " }).state.includes("other-"), true);
    assert.equal(corePaths({ ...env, HC_SESSION: "a/b c" }).state.includes("a_b_c-"), true);
    const defaults = corePaths({ HOME: join(root, "h2"), XDG_CONFIG_HOME: "relative" });
    assert.equal(defaults.config, join(root, "h2", ".config", "herdgate", "agents"));
    assert.match(defaults.state, new RegExp(`^${root.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/h2/\\.local/state/herdgate/agents/core/default-`));
    assert.equal(isCoreEnv({ HC_TERMINAL_ID: "t1" }), true);
    assert.equal(isCoreEnv({ HC_TERMINAL_ID: "t1", HERDGATE_AGENTS_CORE: "0" }), false);
    assert.equal(isCoreEnv({}), false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("snapshotFromTerminals maps Core terminals, labels, status and session records", () => {
  const root = mkdtempSync(join(tmpdir(), "hg-core-snap-"));
  try {
    const state = join(root, "state");
    const start = procStart(process.pid);
    assert.ok(start, "the test process has a /proc start time");
    writeTerminalSession(state, { terminal: "t1", pid: process.pid, start, session: { kind: "path", value: "/sessions/p.jsonl" } });
    const terms = [
      { ...DEFAULT_TERMINAL, address: "t1", name: "parent", labels: { "herdr.space": "ws-parent", "hg.name": "hg-advisor-1", "hg.kind": "pi", "hg.worker": "worker-1", "hg.workspace": "ignored" },
        status_ms: 1_700_000_000_321, status: { app: "pi", state: "working" }, pid: process.pid },
      { ...DEFAULT_TERMINAL, address: "t2", name: "claude-1", labels: { "hg.kind": "claude", "hg.name": "claude-worker" }, status: null, reported: false,
        foreground: { name: "claude", argv: ["claude"], pid: 777, cwd: "/repo/sub" }, pid: 777, cols: 120, rows: 40 },
      { ...DEFAULT_TERMINAL, address: "t3", name: "plain", labels: {}, status: null, reported: false, foreground: { name: "sh", argv: ["sh"], pid: 888, cwd: "/tmp" }, pid: 888 },
      { ...DEFAULT_TERMINAL, address: "t6", name: "codex-1", labels: { "hg.kind": "codex", "hg.name": "codex-worker" }, status: null, reported: false, foreground: { name: "codex", argv: ["codex"], pid: 999, cwd: "/repo" }, pid: 999 },
      { ...DEFAULT_TERMINAL, address: "t7", name: "agy-1", labels: { "hg.kind": "agy", "hg.name": "agy-worker" }, status: null, reported: false, foreground: { name: "agy", argv: ["agy"], pid: 1000, cwd: "/repo" }, pid: 1000 },
      // Unlabelled terminals the owner opened: Core's own report names the agent (agy reports as `antigravity`, Codex as `codex`).
      { ...DEFAULT_TERMINAL, address: "t8", name: null, labels: {}, status: { app: "antigravity", state: "idle" }, reported: true, status_ms: 1_700_000_000_555,
        foreground: { name: "agy", argv: ["agy"], pid: 555, cwd: "/repo" }, pid: 555 },
      { ...DEFAULT_TERMINAL, address: "t9", name: null, labels: {}, status: { app: "codex", state: "working" }, reported: true, status_ms: 1_700_000_000_556,
        foreground: { name: "codex", argv: ["codex"], pid: 556, cwd: "/repo" }, pid: 556 },
      { ...DEFAULT_TERMINAL, address: "t4", name: "gone", state: "finished" },
      { ...DEFAULT_TERMINAL, address: "t5", name: "done", labels: { "hg.kind": "pi", "hg.name": "hg-done" }, status: { app: "pi", state: "done" }, status_ms: 1_700_000_000_999 },
    ];
    const snap = snapshotFromTerminals(terms, { state, session: "s1" });
    assert.equal(snap.session, "s1");
    assert.equal(snap.focused_pane_id, null);
    assert.equal(snap.panes.length, 8, "finished terminals are not live panes");
    assert.deepEqual(snap.workspaces.map((w: any) => w.workspace_id).sort(), ["core", "ws-parent"]);
    const parentPane = snap.panes.find((p: any) => p.pane_id === "t1");
    assert.equal(parentPane.workspace_id, "ws-parent");
    assert.equal(parentPane.terminal_id, "t1");
    assert.equal(parentPane.agent, "pi");
    assert.equal(parentPane.agent_status, "working");
    assert.equal(parentPane.focused, false);
    const parent = snap.agents.find((a: any) => a.pane_id === "t1");
    assert.equal(parent.name, "hg-advisor-1");
    assert.deepEqual(parent.agent_session, { agent: "pi", source: "core", kind: "path", value: "/sessions/p.jsonl" });
    assert.equal(parent.state_change_seq, 1_700_000_000_321);
    assert.equal(parent.completion_seq, undefined);
    const claude = snap.agents.find((a: any) => a.pane_id === "t2");
    assert.equal(claude.agent, "claude");
    assert.equal(claude.agent_status, "idle", "a live labelled non-Pi worker without OSC status is ready");
    assert.equal(claude.agent_session, null);
    assert.equal(claude.foreground_cwd, "/repo/sub");
    assert.equal(claude.rect.width, 120);
    assert.equal(snap.agents.some((a: any) => a.pane_id === "t3"), false, "a plain shell is not an agent");
    // Codex and agy workers in App terminals: their kind from the label, ready once started, no Pi session record.
    for (const [address, kind] of [["t6", "codex"], ["t7", "agy"]] as const) {
      const worker = snap.agents.find((a: any) => a.pane_id === address);
      assert.equal(worker?.agent, kind);
      assert.equal(worker?.agent_status, "idle");
      assert.equal(worker?.agent_session, null);
    }
    const unlabelledAgy = snap.agents.find((a: any) => a.pane_id === "t8");
    assert.equal(unlabelledAgy?.agent, "agy", "Core reports agy as antigravity; the snapshot names the herdgate kind");
    assert.equal(unlabelledAgy?.agent_status, "idle");
    assert.equal(unlabelledAgy?.agent_session, null);
    assert.equal(snap.agents.find((a: any) => a.pane_id === "t9")?.agent, "codex");
    assert.equal(coreAppKind("antigravity"), "agy");
    assert.equal(coreAppKind("codex"), "codex");
    assert.equal(coreAppKind(null), null);
    const done = snap.agents.find((a: any) => a.pane_id === "t5");
    assert.equal(done.agent_status, "done");
    assert.equal(done.completion_seq, 1_700_000_000_999);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("terminal session records require a live ancestor PID and a valid session reference", () => {
  const root = mkdtempSync(join(tmpdir(), "hg-core-session-"));
  try {
    const state = join(root, "state");
    const start = procStart(process.pid);
    assert.equal(readTerminalSession(state, "t1", [process.pid]), null);
    writeTerminalSession(state, { terminal: "t1", pid: process.pid, start, session: { kind: "path", value: "/sessions/x.jsonl" } });
    const live = readTerminalSession(state, "t1", [process.pid]);
    assert.equal(live?.kind, "path");
    assert.equal(live?.value, "/sessions/x.jsonl");
    assert.equal(live?.terminal, "t1");
    assert.equal(live?.pid, process.pid);
    assert.equal(readTerminalSession(state, "t1", [999_999]), null, "a PID outside the terminal roots is not trusted");
    assert.deepEqual(readTerminalSession(state, "t1", []), live, "with no root list, PID/start still have to match");
    writeTerminalSession(state, { terminal: "t2", pid: process.pid, start, session: { kind: "id", value: "worker-2" } });
    assert.deepEqual({ kind: readTerminalSession(state, "t2", [process.pid])?.kind, value: readTerminalSession(state, "t2", [process.pid])?.value }, { kind: "id", value: "worker-2" });
    for (const bad of [{ kind: "path", value: "relative.jsonl" }, { kind: "id", value: "" }, { kind: "other", value: "x" }, null]) {
      writeTerminalSession(state, { terminal: "bad", pid: process.pid, start, session: bad as never });
      assert.equal(readTerminalSession(state, "bad"), null);
    }
    writeTerminalSession(state, { terminal: "bad-pid", pid: 99_999_999, start, session: { kind: "id", value: "w" } });
    assert.equal(readTerminalSession(state, "bad-pid"), null);
    writeTerminalSession(state, { terminal: "bad-start", pid: process.pid, start: "0", session: { kind: "id", value: "w" } });
    assert.equal(readTerminalSession(state, "bad-start"), null);
    assert.equal(removeTerminalSession(state, "t1", process.pid + 1), false, "another PID cannot remove the record");
    assert.equal(readTerminalSession(state, "t1", [process.pid])?.kind, "path");
    assert.equal(removeTerminalSession(state, "t1", process.pid), true);
    assert.equal(readTerminalSession(state, "t1", [process.pid]), null);
    assert.equal(removeTerminalSession(state, "missing", process.pid), true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("hcCli maps Core JSON errors and strips sender identity only for sends", { skip }, async (t) => {
  const root = temp(t);
  const hc = fakeHc(t, root);
  const env = { ...hc.env, HC_TERMINAL_ID: "t1", HC_SCOPE: "scope-1" };
  const cli = hcCli(env);
  const prompted = await cli.json(["send", "t1", "--json", "--", "hello"]);
  assert.equal(prompted.started, true);
  const sent = hc.calls()[0];
  assert.equal(sent.HC_TERMINAL_ID, null, "send is not wrapped as an agent-to-agent message");
  assert.equal(sent.HC_SCOPE, null);
  assert.equal(sent.HC_SESSION, "core-test");
  const got = await cli.json(["get", "t1", "--json"]);
  assert.equal(got.address, "t1");
  assert.equal(hc.calls()[1].HC_TERMINAL_ID, "t1", "other calls keep the caller environment");

  await assert.rejects(() => cli.json(["get", "missing", "--json"]), (error: unknown) => {
    assert.ok(error instanceof CoreHerdrError);
    assert.equal(error.kind, "not_found");
    assert.equal(error.apiCode, "not_found");
    assert.match(error.message, /Herdr get missing: not_found/);
    return true;
  });
  hc.writeState({ ...hc.readState(), sendFail: { kind: "blocked", message: "the program is blocked" } });
  await assert.rejects(() => cli.json(["send", "t1", "--json", "--", "hi"]), (error: unknown) => {
    assert.equal(error instanceof CoreHerdrError && error.apiCode, "agent_blocked");
    return true;
  });
  hc.writeState({ ...hc.readState(), sendFail: { kind: "empty_prompt", message: "empty prompt" } });
  await assert.rejects(() => cli.json(["send", "t1", "--json", "--", ""]), (error: unknown) => {
    assert.equal(error instanceof CoreHerdrError && error.apiCode, "empty_agent_prompt");
    return true;
  });
  hc.writeState({ ...hc.readState(), sendFail: undefined, nameTaken: true });
  await assert.rejects(() => cli.json(["run", "--bg", "--json", "--name", "dup", "--", "pi"]), (error: unknown) => {
    assert.equal(error instanceof CoreHerdrError && error.apiCode, "agent_name_taken");
    return true;
  });
  hc.writeState({ ...hc.readState(), nameTaken: undefined, runFail: { kind: "invalid_argument", message: "bad argument" } });
  await assert.rejects(() => cli.json(["run", "--bg", "--json", "--name", "x", "--", "pi"]), (error: unknown) => {
    assert.equal(error instanceof CoreHerdrError && error.apiCode, "agent_start_failed");
    return true;
  });
  hc.writeState({ ...hc.readState(), runFail: undefined, invalidJson: true });
  await assert.rejects(() => cli.json(["get", "t1", "--json"]), (error: unknown) => {
    assert.equal(error instanceof CoreHerdrError && error.apiCode, "invalid_response");
    return true;
  });
  const missing = hcCli({ ...env, HERDGATE_HC_BIN: join(root, "missing-hc") });
  await assert.rejects(() => missing.json(["ls", "--json"]), (error: unknown) => {
    assert.equal(error instanceof CoreHerdrError && error.apiCode, "core_unavailable");
    return true;
  });
  await assert.rejects(() => hcCli({ ...env, FAKE_HC_HANG: "1" }).json(["ls", "--json"], 40), (error: unknown) => {
    assert.equal(error instanceof CoreHerdrError && error.apiCode, "timeout");
    return true;
  });
});

test("coreHerdr adapter reads, starts, prompts, waits, closes and reports process info", { skip }, async (t) => {
  const root = temp(t);
  const hc = fakeHc(t, root, { next: 6, terminals: [
    { ...DEFAULT_TERMINAL, address: "t1", name: "parent" },
    { ...DEFAULT_TERMINAL, address: "t2", name: "hg-advisor-1", labels: { "hg.name": "hg-advisor-1", "hg.kind": "pi" }, status: { app: "pi", state: "idle" } },
    { ...DEFAULT_TERMINAL, address: "t3", name: "claude", labels: { "hg.kind": "claude", "hg.name": "claude-1" }, status: null, reported: false, foreground: { name: "claude", argv: ["claude"], pid: 777, cwd: "/work" }, pid: 777 },
    { ...DEFAULT_TERMINAL, address: "t4", name: "codex", labels: { "hg.kind": "codex", "hg.name": "codex-1" }, status: null, reported: false, foreground: { name: "codex", argv: ["codex", "--no-daemon"], pid: 778, cwd: "/work" }, pid: 778 },
    { ...DEFAULT_TERMINAL, address: "t5", name: "agy", labels: { "hg.kind": "agy", "hg.name": "agy-1" }, status: null, reported: false, foreground: { name: "agy", argv: ["agy", "--gemini_dir", "/g"], pid: 779, cwd: "/work" }, pid: 779 },
  ] });
  const adapter = coreHerdr({ ...hc.env, HC_TERMINAL_ID: "t1", HC_SCOPE: "scope" });
  const snap = await adapter.snapshot();
  assert.equal(snap.agents.length, 5);
  assert.equal(snap.panes.length, 5);
  const byName = await adapter.findTerminalByName("hg-advisor-1");
  assert.equal(byName.address, "t2");
  await assert.rejects(() => adapter.findTerminalByName("nope"), (error: unknown) => error instanceof CoreHerdrError && error.kind === "not_found");
  await assert.rejects(() => adapter.json(["agent", "prompt", "nope", "hi"]), (error: unknown) => {
    assert.equal(error instanceof CoreHerdrError && error.apiCode, "agent_not_ready");
    return true;
  });
  const prompted = await adapter.json(["agent", "prompt", "hg-advisor-1", "hello world"]);
  assert.equal(prompted.agent.name, "hg-advisor-1");
  assert.equal(prompted.agent.agent_status, "working");
  const send = hc.calls().find(call => call.argv[0] === "send");
  assert.ok(send, "prompt uses hc send");
  assert.deepEqual(send?.argv, ["send", "t2", "--json", "--", "hello world"]);
  assert.equal(send?.HC_TERMINAL_ID, null, "the prompt is sent without hc's <hc from> wrapper");
  const keyed = await adapter.json(["agent", "send-keys", "hg-advisor-1", "esc"]);
  assert.equal(keyed.agent.name, "hg-advisor-1");
  assert.deepEqual(hc.calls().find(call => call.argv[0] === "keys")?.argv, ["keys", "t2", "esc", "--json"]);
  const read = await adapter.json(["agent", "read", "hg-advisor-1", "--source", "visible"]);
  assert.equal(read.text, "screen text\n");
  assert.deepEqual(hc.calls().find(call => call.argv[0] === "read")?.argv, ["read", "t2", "--lines", "0"]);
  assert.deepEqual(await adapter.json(["agent", "focus", "hg-advisor-1"]), { ok: true });
  const info = await adapter.json(["pane", "process-info", "--pane", "t1"]);
  assert.equal(info.process_info.pane_id, "t1");
  assert.equal(info.process_info.shell_pid, null);
  assert.deepEqual(info.process_info.foreground_processes, [{ pid: 4242, name: "pi" }]);

  // startWorker passes Core's lifetime/notification flags, explicit parent and clean labels.
  const started = await adapter.startWorker({ name: "hg-advisor-2", cwd: "/work", parent: "t1", labels: { "hg.name": "hg-advisor-2", "hg.kind": "pi", "hg.workspace": "core", empty: "  ", "hg.bad": "a\nb" }, command: "pi", args: ["--model", "x"] });
  assert.equal(started.state, "live");
  const runCall = hc.calls().find(call => call.argv[0] === "run");
  assert.deepEqual(runCall?.argv.slice(0, 7), ["run", "--bg", "--json", "--name", "hg-advisor-2", "--no-notify", "--outlive-parent"]);
  assert.ok(runCall?.argv.includes("--cwd") && runCall.argv.includes("/work") && runCall.argv.includes("--parent") && runCall.argv.includes("t1"));
  assert.ok(runCall?.argv.includes("--label") && runCall.argv.includes("hg.bad=a b"));
  assert.equal(runCall?.argv.includes("empty=  "), false);
  assert.deepEqual(runCall?.argv.slice(-4), ["--", "pi", "--model", "x"]);
  const noParent = await adapter.startWorker({ name: "hg-advisor-3", cwd: "/work", command: "pi", args: [] });
  assert.ok(noParent.address);
  assert.ok(hc.calls().filter(call => call.argv[0] === "run").at(-1)?.argv.includes("--no-parent"));

  // waitReady returns on idle Pi; Claude without OSC status is allowed once foreground matches.
  const readyPi = await adapter.waitReady("t1", "pi", 200);
  assert.equal(readyPi.address, "t1");
  const readyClaude = await adapter.waitReady("t3", "claude", 200, Date.now() - 2_000);
  assert.equal(readyClaude.address, "t3");
  // Codex and agy, like Claude, are ready once the foreground program is the agent (no OSC 7501 through Core).
  const readyCodex = await adapter.waitReady("t4", "codex", 200, Date.now() - 2_000);
  assert.equal(readyCodex.address, "t4");
  const readyAgy = await adapter.waitReady("t5", "agy", 200, Date.now() - 2_000);
  assert.equal(readyAgy.address, "t5");
  await assert.rejects(() => adapter.waitReady("t5", "codex", 60, Date.now() - 2_000), (error: unknown) => error instanceof CoreHerdrError && error.apiCode === "timeout",
    "a terminal running agy is not a ready codex");
  await assert.rejects(() => adapter.waitReady("t2", "pi", 30, Date.now()), (error: unknown) => error instanceof CoreHerdrError && error.apiCode === "timeout");
  // A stopped terminal is a failed start, not a 30 s timeout.
  const stopped = { ...DEFAULT_TERMINAL, address: "t9", name: "stopped", state: "finished" };
  hc.writeState({ ...hc.readState(), terminals: [...hc.readState().terminals, stopped] });
  await assert.rejects(() => adapter.waitReady("t9", "pi", 200), (error: unknown) => error instanceof CoreHerdrError && error.apiCode === "agent_start_failed");

  // Close kills and removes the Core terminal.
  const closed = await adapter.closeTerminal("t2");
  assert.deepEqual(closed, { removed: true });
  const closeCalls = hc.calls().map(call => call.argv[0]);
  assert.ok(closeCalls.includes("kill") && closeCalls.includes("rm"));
  await assert.rejects(() => adapter.getTerminal("t2"), (error: unknown) => error instanceof CoreHerdrError && error.kind === "not_found");
  assert.deepEqual(await adapter.closeTerminal("already-gone"), { removed: false });
});

test("agents install --app writes an owned Core bundle and Pi loader, and refuses foreign loaders", async (t) => {
  // install.mjs is the CLI entry and ships no types; read as any on purpose.
  // @ts-expect-error — installCommand is exercised here
  const { appInboxInstalled, hasManagedPiInbox, installCommand, piLoader } = await import("../plugin/agents/server/install.mjs") as any;
  const root = temp(t);
  const env = baseEnv(root);
  const first = await installCommand("install", ["--app"], env);
  assert.equal(first.environment, "core");
  assert.equal(first.pluginId, ID);
  assert.equal(first.installed, true);
  assert.equal(first.enabled, true);
  assert.equal(first.version, JSON.parse(readFileSync(join(import.meta.dirname, "..", "package.json"), "utf8")).version);
  assert.match(first.path, /[\\/]config[\\/]herdgate[\\/]agents[\\/]herdgate-bundled[\\/]bundle-[0-9a-f]{32}$/);
  assert.equal(first.changed, true);
  assert.equal(first.piInbox, piLoader(env));
  assert.equal(first.piReloadRequired, true);
  assert.ok(existsSync(join(first.path, "server", "core.mjs")));
  assert.ok(existsSync(join(first.path, "server", "core-scan.mjs")));
  assert.match(readFileSync(first.piInbox, "utf8"), /Herdgate Agents managed Pi inbox v1/);
  assert.equal(appInboxInstalled(env), true);
  assert.equal(hasManagedPiInbox(env), true);
  const second = await installCommand("install", ["--app"], env);
  assert.equal(second.changed, false);
  assert.equal(second.piReloadRequired, undefined);
  assert.equal(second.path, first.path);
  await assert.rejects(() => installCommand("install", ["--app", "--disabled"], env), /--disabled is for the Herdr TUI plugin/);
  const removed = await installCommand("uninstall", ["--app"], env);
  assert.equal(removed.environment, "core");
  assert.equal(removed.installed, false);
  assert.equal(removed.changed, true);
  assert.equal(existsSync(first.piInbox), false);
  assert.equal(appInboxInstalled(env), false);
  assert.equal(hasManagedPiInbox(env), false);
  assert.equal((await installCommand("uninstall", ["--app"], env)).changed, false);

  // An extension the person wrote is never replaced.
  const foreignRoot = temp(t, "hg-agents-core-foreign-");
  const foreignEnv = baseEnv(foreignRoot);
  const loader = piLoader(foreignEnv);
  mkdirSync(dirname(loader), { recursive: true });
  writeFileSync(loader, "export default function mine() {}\n");
  await assert.rejects(() => installCommand("install", ["--app"], foreignEnv), /installed separately or changed; left untouched/);
  assert.equal(readFileSync(loader, "utf8"), "export default function mine() {}\n");
  assert.equal(appInboxInstalled(foreignEnv), false);
});

test("owner reads merge TUI and Core sources and pick a targeted worker's own registry", { skip }, async (t) => {
  const root = temp(t);
  const hc = fakeHc(t, root, { terminals: [] });
  const env = baseEnv(root, {
    ...hc.env, HERDR_ENV: "1", HERDR_PLUGIN_ID: ID, HERDR_SOCKET_PATH: join(root, "herdr.sock"),
    HERDR_PLUGIN_CONFIG_DIR: join(root, "tui-config"), HERDR_PLUGIN_STATE_DIR: join(root, "tui-state"),
  });
  // Fake herdr for the TUI snapshot.
  const herdrBin = join(root, "herdr");
  writeFileSync(herdrBin, `#!/bin/sh\ncase "$1 $2" in "api snapshot") echo '{"result":{"snapshot":{"workspaces":[],"panes":[],"agents":[]}}}' ;; *) exit 2 ;; esac\n`, { mode: 0o700 });
  env.HERDR_BIN_PATH = herdrBin;
  const { key } = await import("../plugin/agents/server/herdr.mjs").then(m => ({ key: m.client(env).key }));
  const tuiState = join(root, "tui-state", "sessions", key);
  const coreDir = corePaths(env).state;
  mkdirSync(tuiState, { recursive: true });
  mkdirSync(coreDir, { recursive: true });
  const worker = (id: string, name: string) => ({
    id, workflowId: id, mode: "advisor", role: "advisor", name, status: "closed", createdAt: 1_700_000_000_000,
    terminalId: "gone", paneId: "gone", workspaceId: "core", tabId: "core", cwd: "/", log: [],
    parent: { paneId: "p", terminalId: "parent", workspaceId: "core", tabId: "core" },
    request: { id: "beeeefd9-0000-4000-8000-000000000001", phase: "settled", at: 1_700_000_000_000, startedAt: 1_700_000_000_000,
      result: { status: "reply", reply: "done" }, delivery: { phase: "accepted", outcome: "reply", acceptedAt: 1_700_000_000_001 } },
  });
  const tuiWorker = worker("aaaa0001-0000-4000-8000-000000000001", "tui-worker");
  const coreWorker = worker("bbbb0002-0000-4000-8000-000000000002", "core-worker");
  const tuiStore = new Store(databasePath(tuiState)); tuiStore.add([tuiWorker]); tuiStore.close();
  const coreStore = new Store(databasePath(coreDir)); coreStore.add([coreWorker]); coreStore.close();
  const { ownerRead } = await import("../plugin/agents/server/owner.mjs");
  const all = await ownerRead("status", ["--json", "-a"], env);
  assert.equal(all.online, true);
  assert.deepEqual(all.workers.map((w: { name: string }) => w.name).sort(), ["core-worker", "tui-worker"]);
  const targetedCore = await ownerRead("status", ["--json", coreWorker.id], env);
  assert.deepEqual(targetedCore.workers.map((w: { name: string }) => w.name), ["core-worker"]);
  const targetedTui = await ownerRead("status", ["--json", tuiWorker.id], env);
  assert.deepEqual(targetedTui.workers.map((w: { name: string }) => w.name), ["tui-worker"]);
  const results = await ownerRead("results", ["--json", "-a"], env);
  assert.equal(results.waiting, 2);
  assert.deepEqual(results.workers.map((w: { name: string }) => w.name).sort(), ["core-worker", "tui-worker"]);
});

test("core-scan.mjs runs one headless Pi reconcile pass and reports only its receipt", { skip }, async (t) => {
  const root = temp(t);
  const log = join(root, "pi-log");
  const pi = join(root, "fake-pi");
  writeFileSync(pi, `#!/bin/sh
printf '%s\n%s\n%s\n' "$*" "$HERDGATE_AGENTS_SCAN" "$HERDGATE_AGENTS_SCAN_RECEIPT" > ${quote(log)}
if [ "$FAKE_PI_RECEIPT" = "1" ]; then : > "$HERDGATE_AGENTS_SCAN_RECEIPT"; fi
`, { mode: 0o700 });
  const env = baseEnv(root, { HERDGATE_PI_BIN: pi, FAKE_PI_RECEIPT: "1", HC_TERMINAL_ID: "t1" });
  assert.equal(await scan(env, { timeout: 1_000 }), true);
  const lines = readFileSync(log, "utf8").split("\n");
  assert.match(lines[0], /--offline --no-approve --no-extensions -e .*pi-inbox\.mjs --mode rpc --no-session/);
  assert.equal(lines[1], "1");
  assert.equal(lines[2], join(lines[2].split("/").slice(0, -1).join("/"), "receipt"));
  assert.equal(existsSync(lines[2]), false, "the temporary scan root is cleaned up");
  const noReceipt = { ...env, FAKE_PI_RECEIPT: "0" };
  assert.equal(await scan(noReceipt, { timeout: 300 }), false);
});

test("the Pi inbox in Core mode registers its session record, marker and cleans up on shutdown", { skip }, async (t) => {
  const root = temp(t);
  const hc = fakeHc(t, root);
  const env: NodeJS.ProcessEnv = { ...hc.env, HC_TERMINAL_ID: "t1" };
  const handlers = new Map<string, (event: unknown, ctx: unknown) => Promise<void> | void>();
  const pi = { on: (event: string, fn: (event: unknown, ctx: unknown) => Promise<void> | void) => handlers.set(event, fn) };
  inbox(pi as never, { env, watch: (() => ({ on() {}, close() {} })) as never });
  const session = { id: "sess-core-1", path: join(root, "pi", "sessions", "sess-core-1.jsonl") };
  const ctx = {
    mode: "tui",
    sessionManager: { getSessionId: () => session.id, getSessionFile: () => session.path, getBranch: () => [] },
    isIdle: () => true, hasPendingMessages: () => false, ui: { notify() {} },
  };
  await handlers.get("session_start")?.({}, ctx);
  const marker = JSON.parse(env.HERDGATE_AGENTS_INBOX as string);
  assert.equal(marker.v, 1);
  assert.equal(marker.key, coreKey(env));
  assert.equal(marker.terminal, "t1");
  assert.deepEqual(marker.session, session);
  const record = readTerminalSession(corePaths(env).state, "t1", [process.pid]);
  assert.equal(record?.kind, "path");
  assert.equal(record?.value, session.path);
  handlers.get("session_shutdown")?.({}, ctx);
  assert.equal(env.HERDGATE_AGENTS_INBOX, undefined);
  assert.equal(readTerminalSession(corePaths(env).state, "t1", [process.pid]), null);
});

test("Core delegation without a live herdr-core session explains the App boundary and --owner", { skip }, async (t) => {
  const root = temp(t);
  const env = baseEnv(root, { HC_TERMINAL_ID: "t1", HERDGATE_HC_BIN: join(root, "missing-hc") });
  // @ts-expect-error — delegate.mjs ships no types
  const { delegate } = await import("../plugin/agents/server/delegate.mjs") as { delegate: (command: string, args: string[], env: NodeJS.ProcessEnv) => Promise<unknown> };
  await assert.rejects(() => delegate("ls", [], env),
    /No live local herdr-core session is reachable for this Herdr App terminal.*herdgate agents ls --owner/s);
});
