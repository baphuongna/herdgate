import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { QUICK_READY_MS, runQuickCommand } from "../src/ui/quick/quick-run.ts";
import type { HostSession } from "../src/lib/client/hosts.ts";
import type { Status, Terminal, TerminalMeta } from "../src/lib/model.ts";
import type { QuickCommand } from "../src/lib/protocol/quick-commands.ts";
import type { QuickRefusal, QuickRunHost, QuickRunInput } from "../src/ui/quick/quick-run.ts";

/** The port is a view of a real host session: this line stops typechecking when that is no longer so. */
type HostSessionFitsThePort = HostSession extends QuickRunHost ? true : never;
const portFits: HostSessionFitsThePort = true;
void portFits;

const pane = (key: string, state: Status["state"], extra: Partial<Terminal> = {}): Terminal => {
  const [backend, id] = key.split(":") as ["tui" | "hc", string];
  return { key, backend, id, label: key, status: { state }, attachable: false, ...extra };
};
const shell: QuickCommand = { id: "quick-1", label: "tests", kind: "terminal-command", text: "npm test", appendEnter: true, hostId: "local" };
const prompt: QuickCommand = { id: "quick-2", label: "review", kind: "agent-prompt", text: "summarize the change", appendEnter: true, agent: "pi", hostId: "local" };
const current: Terminal = pane("tui:p1", "idle", { cwd: "/repo", workspaceId: "w1" });
const fresh = (command: QuickCommand, terminal: Terminal | null = current): QuickRunInput => ({ terminal, workspaceId: "w1" });
/** One macrotask: every promise step of the runner has run, so a prompt is now waiting or done. */
function settle(): Promise<void> {
  return new Promise<void>((done) => {
    setImmediate(done);
  });
}

type Sent = { key: string; text: string; options: { asAgentPrompt?: boolean; submit?: boolean } };
type Call = { backend: "tui" | "hc"; method: string; params: Record<string, unknown> | undefined };

class FakeHost implements QuickRunHost {
  id = "local";
  kind: "local" | "cloud" = "local";
  status = "online";
  scope = "act";
  canAct = true;
  selected: string | null = "tui:p1";
  terminals: Terminal[] = [current];
  metas: Record<string, TerminalMeta> = {};
  readonly sent: Sent[] = [];
  readonly rpcs: Call[] = [];
  readonly creates: { workspaceId?: string; label?: string; cwd?: string | undefined; line?: string }[] = [];
  /** `null`: the create answered nothing; `stale`: it named the pane that was selected before. */
  createAnswer: "new" | "stale" | null = "new";
  startError: Error | null = null;
  sendError: Error | null = null;
  refreshCalls = 0;
  #sealed = false;
  #listeners: (() => void)[] = [];
  #next = 9;

  /** From now on every read throws, so a runner that still polls its host after the attempt ended fails the test. */
  seal(): void { this.#sealed = true; }
  #check(): void {
    if (this.#sealed) throw new Error("the runner read the host after the attempt ended");
  }
  get state(): QuickRunHost["state"] {
    this.#check();
    return { status: this.status, hello: { scope: this.scope }, terminals: this.terminals, selected: this.selected };
  }
  get listenerCount(): number { return this.#listeners.length; }
  listen(listener: () => void): () => void {
    this.#check();
    const list = this.#listeners;
    list.push(listener);
    return () => {
      const at = list.indexOf(listener);
      if (at >= 0) list.splice(at, 1);
    };
  }
  emit(): void { this.#listeners.slice().forEach((listener) => listener()); }
  terminal(key: string | null): Terminal | null { this.#check(); return key ? this.terminals.find((item) => item.key === key) ?? null : null; }
  meta(key: string | null): TerminalMeta | undefined { this.#check(); return key ? this.metas[key] : undefined; }
  async refresh(): Promise<void> { this.#check(); this.refreshCalls += 1; }
  async rpc(backend: "tui" | "hc", method: string, params?: object): Promise<unknown> {
    this.rpcs.push({ backend, method, params: params as Record<string, unknown> | undefined });
    if (method === "agent.start" && this.startError) throw this.startError;
    return {};
  }
  async sendPromptOrText(terminal: Terminal, text: string, options: { asAgentPrompt?: boolean; submit?: boolean } = {}): Promise<void> {
    this.sent.push({ key: terminal.key, text, options });
    if (this.sendError) throw this.sendError;
  }
  async createTuiTab(workspaceId: string, label: string, cwd?: string): Promise<string | null> {
    this.creates.push({ workspaceId, label, cwd });
    if (this.createAnswer === null) return null;
    if (this.createAnswer === "stale") return "tui:p1";
    const key = `tui:p${this.#next++}`;
    this.terminals.push(pane(key, "working", { workspaceId, ...(cwd ? { cwd } : {}) }));
    this.selected = key;
    return key;
  }
  async createHcTerminal(options: { name?: string; cwd?: string; line?: string } = {}): Promise<string | null> {
    this.creates.push({ line: options.line, cwd: options.cwd });
    if (this.createAnswer === null) return null;
    const key = `hc:t${this.#next++}`;
    this.terminals.push(pane(key, "working", options.cwd ? { cwd: options.cwd } : {}));
    this.selected = key;
    return key;
  }
  /** The pane names the agent and sits idle; on Herdr it also says it takes interactive input. */
  ready(key: string, agent: string, interactive = true): void {
    this.metas[key] = { key, agentName: agent, ...(interactive ? { interactiveReady: true } : {}) };
    const target = this.terminal(key);
    if (target) target.status = { state: "idle" };
  }
}

test("a shell command is typed once into the current pane, with Enter when the row says so", async () => {
  const host = new FakeHost();
  assert.deepEqual(await runQuickCommand(host, shell, fresh(shell)), { ok: true, key: "tui:p1" });
  assert.deepEqual(host.sent, [{ key: "tui:p1", text: "npm test", options: { submit: true } }]);
  assert.deepEqual([host.rpcs.length, host.creates.length, host.listenerCount], [0, 0, 0]);
});

test("a shell command saved without Enter is pasted only", async () => {
  const host = new FakeHost();
  const command: QuickCommand = { ...shell, appendEnter: false };
  assert.deepEqual(await runQuickCommand(host, command, fresh(command)), { ok: true, key: "tui:p1" });
  assert.deepEqual(host.sent, [{ key: "tui:p1", text: "npm test", options: { submit: false } }]);
});

test("the session's own error comes back in words and nothing is retried", async () => {
  const host = new FakeHost();
  host.sendError = new Error("Paste without Enter is available in the live terminal.");
  const command: QuickCommand = { ...shell, appendEnter: false };
  assert.deepEqual(await runQuickCommand(host, command, fresh(command)), { ok: false, reason: "failed", message: "Paste without Enter is available in the live terminal." });
  assert.equal(host.sent.length, 1);
});

test("a row that may not run is refused with the reason, and nothing is opened, started or typed", async () => {
  const cases: [string, (host: FakeHost, command: QuickCommand, input: QuickRunInput) => void, QuickRefusal][] = [
    ["a paired machine", (host) => { host.kind = "cloud"; }, "remote-host"],
    ["a row saved for another machine", (_host, command) => { command.hostId = "laptop"; }, "other-host"],
    ["an offline host", (host) => { host.status = "reconnecting"; host.canAct = false; }, "not-connected"],
    ["a read-only connection", (host) => { host.scope = "read"; host.canAct = false; }, "read-only"],
    ["an inventory that is not ready", (host) => { host.canAct = false; }, "not-connected"],
    ["no current pane", (_host, _command, input) => { input.terminal = null; }, "no-terminal"],
    ["a pane whose agent is waiting", (host) => { host.terminals = [pane("tui:p1", "blocked")]; }, "agent-waiting"],
    ["blank text", (_host, command) => { command.text = "   "; }, "blank-text"],
    ["text over the limit", (_host, command) => { command.text = "x".repeat(2_001); }, "text-too-long"],
    ["an agent that is not on the list", (_host, command) => { command.kind = "agent-prompt"; command.agent = "bash"; }, "unknown-agent"],
    ["no workspace for the new tab", (_host, command, input) => { command.kind = "agent-prompt"; command.agent = "pi"; input.workspaceId = " "; }, "no-workspace"],
  ];
  for (const [name, arrange, detail] of cases) {
    const host = new FakeHost();
    const command: QuickCommand = { ...shell };
    const input = fresh(command);
    arrange(host, command, input);
    assert.deepEqual(await runQuickCommand(host, command, input), { ok: false, reason: "refused", detail }, name);
    assert.deepEqual([host.sent.length, host.rpcs.length, host.creates.length, host.listenerCount], [0, 0, 0, 0], name);
  }
});

test("an aborted call types nothing", async () => {
  const host = new FakeHost();
  const controller = new AbortController();
  controller.abort();
  assert.deepEqual(await runQuickCommand(host, shell, fresh(shell), controller.signal), { ok: false, reason: "aborted" });
  assert.deepEqual([host.sent.length, host.creates.length], [0, 0]);
});

test("an agent prompt opens a new tab, starts the agent there and sends once when it says it is ready", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const host = new FakeHost();
  const running = runQuickCommand(host, prompt, fresh(prompt));
  await settle();
  assert.deepEqual(host.creates, [{ workspaceId: "w1", label: "review", cwd: "/repo" }]);
  assert.deepEqual(host.rpcs, [{ backend: "tui", method: "agent.start", params: { name: "pi", kind: "pi", pane_id: "p9" } }]);
  assert.equal(host.sent.length, 0);
  t.mock.timers.tick(5_000);
  host.ready("tui:p9", "pi");
  host.emit();
  assert.deepEqual(await running, { ok: true, key: "tui:p9" });
  assert.deepEqual(host.sent, [{ key: "tui:p9", text: "summarize the change", options: { asAgentPrompt: true } }]);
  assert.deepEqual([host.listenerCount, host.refreshCalls > 0], [0, true]);
  // Once the wait is over the runner must not touch the host again.
  host.seal();
  t.mock.timers.tick(30_000);
  await settle();
});

test("a pane that is idle but has not said it takes input is not ready yet", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const host = new FakeHost();
  let outcome: unknown;
  const running = runQuickCommand(host, prompt, fresh(prompt)).then((result) => { outcome = result; return result; });
  await settle();
  host.ready("tui:p9", "pi", false);
  host.emit();
  t.mock.timers.tick(10_000);
  await settle();
  assert.equal(outcome, undefined);
  assert.equal(host.sent.length, 0);
  host.ready("tui:p9", "pi");
  t.mock.timers.tick(1_000);
  assert.deepEqual(await running, { ok: true, key: "tui:p9" });
});

test("a pane running some other agent is never sent the prompt", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const host = new FakeHost();
  const running = runQuickCommand(host, prompt, fresh(prompt));
  await settle();
  host.ready("tui:p9", "codex");
  t.mock.timers.tick(QUICK_READY_MS);
  assert.deepEqual(await running, { ok: false, reason: "not-ready" });
  assert.equal(host.sent.length, 0);
  assert.equal(host.listenerCount, 0);
});

test("an agent that never says it is ready cancels the attempt at 15 s", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const host = new FakeHost();
  let outcome: unknown;
  const running = runQuickCommand(host, prompt, fresh(prompt)).then((result) => { outcome = result; return result; });
  await settle();
  t.mock.timers.tick(QUICK_READY_MS - 1);
  await settle();
  assert.equal(outcome, undefined);
  t.mock.timers.tick(1);
  assert.deepEqual(await running, { ok: false, reason: "not-ready" });
  assert.deepEqual([host.sent.length, host.listenerCount], [0, 0]);
  host.seal();
  t.mock.timers.tick(30_000);
  await settle();
});

test("a new pane whose agent is already waiting stops the wait at once", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const host = new FakeHost();
  const running = runQuickCommand(host, prompt, fresh(prompt));
  await settle();
  host.ready("tui:p9", "pi");
  const target = host.terminal("tui:p9")!;
  target.status = { state: "blocked" };
  host.emit();
  assert.deepEqual(await running, { ok: false, reason: "blocked" });
  assert.deepEqual([host.sent.length, host.listenerCount], [0, 0]);
});

test("an answer that names no new pane starts nothing", async () => {
  for (const answer of ["nothing", "the pane selected before"] as const) {
    const host = new FakeHost();
    host.createAnswer = answer === "nothing" ? null : "stale";
    assert.deepEqual(await runQuickCommand(host, prompt, fresh(prompt)), { ok: false, reason: "no-new-pane" }, answer);
    assert.deepEqual([host.sent.length, host.rpcs.length, host.listenerCount], [0, 0, 0], answer);
  }
});

test("a failing agent start is reported and nothing is typed", async () => {
  const host = new FakeHost();
  host.startError = new Error("unknown agent");
  assert.deepEqual(await runQuickCommand(host, prompt, fresh(prompt)), { ok: false, reason: "agent-start-failed", message: "unknown agent" });
  assert.deepEqual([host.sent.length, host.listenerCount], [0, 0]);
});

test("losing act, the pane or the selection while waiting types nothing", async (t: TestContext) => {
  const cases: [string, (host: FakeHost) => void, unknown][] = [
    ["act", (host) => { host.canAct = false; }, { ok: false, reason: "host-lost" }],
    ["the pane", (host) => { host.terminals = host.terminals.filter((item) => item.key !== "tui:p9"); }, { ok: false, reason: "target-lost" }],
    ["the selection", (host) => { host.selected = "tui:p1"; }, { ok: false, reason: "switched-away" }],
  ];
  for (const [name, change, expected] of cases) {
    t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
    const host = new FakeHost();
    const running = runQuickCommand(host, prompt, fresh(prompt));
    await settle();
    change(host);
    host.emit();
    assert.deepEqual(await running, expected, name);
    assert.deepEqual([host.sent.length, host.listenerCount], [0, 0], name);
    t.mock.timers.reset();
  }
});

test("aborting while waiting types nothing, also when the pane says ready later", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const host = new FakeHost();
  const controller = new AbortController();
  const running = runQuickCommand(host, prompt, fresh(prompt), controller.signal);
  await settle();
  controller.abort();
  host.emit();
  assert.deepEqual(await running, { ok: false, reason: "aborted" });
  host.ready("tui:p9", "pi");
  host.emit();
  t.mock.timers.tick(QUICK_READY_MS);
  await settle();
  assert.equal(host.sent.length, 0);
  assert.equal(host.listenerCount, 0);
  host.seal();
  t.mock.timers.tick(30_000);
  await settle();
});

test("a second tap after an abort opens another pane and sends once, to that pane only", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const host = new FakeHost();
  const controller = new AbortController();
  const first = runQuickCommand(host, prompt, fresh(prompt), controller.signal);
  await settle();
  controller.abort();
  host.emit();
  assert.deepEqual(await first, { ok: false, reason: "aborted" });
  const second = runQuickCommand(host, prompt, fresh(prompt));
  await settle();
  assert.deepEqual(host.rpcs.map((call) => call.params?.["pane_id"]), ["p9", "p10"]);
  host.ready("tui:p10", "pi");
  host.emit();
  assert.deepEqual(await second, { ok: true, key: "tui:p10" });
  host.ready("tui:p9", "pi");
  host.emit();
  t.mock.timers.tick(QUICK_READY_MS);
  await settle();
  assert.deepEqual(host.sent.map((sent) => sent.key), ["tui:p10"]);
});

test("a send that throws is reported as not confirmed and is not repeated", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const host = new FakeHost();
  host.sendError = new Error("Adapter not connected");
  const running = runQuickCommand(host, prompt, fresh(prompt));
  await settle();
  host.ready("tui:p9", "pi");
  host.emit();
  assert.deepEqual(await running, { ok: false, reason: "failed", message: "Adapter not connected" });
  t.mock.timers.tick(QUICK_READY_MS);
  await settle();
  assert.deepEqual([host.sent.length, host.listenerCount], [1, 0]);
});

test("on herdr-core a prompt opens a terminal running the agent and sends once hc reports it idle", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const host = new FakeHost();
  const onHc = pane("hc:t1", "idle", { cwd: "/repo" });
  host.terminals = [onHc];
  host.selected = onHc.key;
  let outcome: unknown;
  const running = runQuickCommand(host, prompt, fresh(prompt, onHc)).then((result) => { outcome = result; return result; });
  await settle();
  assert.deepEqual(host.creates, [{ line: "pi", cwd: "/repo" }]);
  assert.equal(host.rpcs.length, 0);
  host.terminal("hc:t9")!.status = { state: "idle" };
  t.mock.timers.tick(3_000);
  await settle();
  assert.equal(outcome, undefined);
  host.ready("hc:t9", "pi", false);
  host.emit();
  assert.deepEqual(await running, { ok: true, key: "hc:t9" });
  assert.deepEqual(host.sent, [{ key: "hc:t9", text: "summarize the change", options: {} }]);
  assert.equal(host.listenerCount, 0);
});
