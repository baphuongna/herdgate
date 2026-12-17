import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { QUICK_READY_MS, runQuickCommand } from "../src/ui/quick/quick-run.ts";
import type { HostSession } from "../src/lib/client/hosts.ts";
import type { QuickCommand } from "../src/lib/protocol/quick-commands.ts";
import type { QuickRefusal, QuickRunHost, QuickRunInput } from "../src/ui/quick/quick-run.ts";
import { FakeHost, current, fresh, pane, prompt, settle, shell } from "./fixtures/quick-fake-host.ts";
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
  let outcome: unknown;
  const ended = running.then((result) => { outcome = result; return result; });
  await settle();
  controller.abort();
  await settle(); // one macrotask, no tick and no emit: the abort alone has had every chance to end the wait
  // an assertion, not a hang, when the abort is not heard
  assert.deepEqual(outcome, { ok: false, reason: "aborted" });
  assert.deepEqual(await ended, { ok: false, reason: "aborted" });
  host.ready("tui:p9", "pi");
  host.emit();
  t.mock.timers.tick(QUICK_READY_MS);
  await settle();
  assert.deepEqual([host.sent.length, host.listenerCount], [0, 0]);
  host.seal();
  t.mock.timers.tick(30_000);
  await settle();
});

test("a row whose text ends with a carriage return does not press Enter with it", async () => {
  for (const text of ["echo hi\r\n", "echo hi\r"]) {
    const host = new FakeHost();
    const command: QuickCommand = { ...shell, text, appendEnter: false };
    assert.deepEqual(await runQuickCommand(host, command, fresh(command)), { ok: true, key: "tui:p1" }, JSON.stringify(text));
    assert.deepEqual(host.sent, [{ key: "tui:p1", text: "echo hi", options: { submit: false } }], JSON.stringify(text));
  }
});

test("a refresh still in flight when the wait ends is dropped: nothing reads the host after the attempt ended", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const host = new FakeHost();
  host.holdRefresh(); // the bridge answers the first look's refresh only when the test says so
  const running = runQuickCommand(host, prompt, fresh(prompt));
  await settle();
  assert.equal(host.refreshCalls, 1);
  host.ready("tui:p9", "pi");
  host.emit(); // the pane says it takes input while that refresh is still out
  assert.deepEqual(await running, { ok: true, key: "tui:p9" });
  assert.equal(host.sent.length, 1);
  host.seal();
  host.releaseRefresh(); // the late answer
  await settle();
  await settle();
  assert.deepEqual([host.lateReads, host.listenerCount], [0, 0]);
});

test("a pane that stops being ready on the very event that said ready is not sent to", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const host = new FakeHost();
  const running = runQuickCommand(host, prompt, fresh(prompt));
  await settle();
  host.ready("tui:p9", "pi");
  // something else on that event has the agent start working before the send can run
  host.emit(() => {
    const opened = host.terminal("tui:p9")!;
    opened.status = { state: "working" };
    host.metas["tui:p9"] = { key: "tui:p9", agentName: "pi" };
  });
  assert.deepEqual(await running, { ok: false, reason: "not-ready" });
  assert.deepEqual([host.sent.length, host.listenerCount], [0, 0]);
});

test("an agent named with other case or spaces still matches the row's agent", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const host = new FakeHost();
  const running = runQuickCommand(host, prompt, fresh(prompt));
  await settle();
  host.ready("tui:p9", " PI ");
  host.emit();
  assert.deepEqual(await running, { ok: true, key: "tui:p9" });
  assert.deepEqual(host.sent, [{ key: "tui:p9", text: "summarize the change", options: { asAgentPrompt: true } }]);
});

test("a row saved with trailing newlines sends its text without them; leading spaces stay", async (t: TestContext) => {
  const host = new FakeHost();
  const padded: QuickCommand = { ...shell, text: "  npm test\n\n" };
  assert.deepEqual(await runQuickCommand(host, padded, fresh(padded)), { ok: true, key: "tui:p1" });
  assert.deepEqual(host.sent, [{ key: "tui:p1", text: "  npm test", options: { submit: true } }]);
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const other = new FakeHost();
  const paddedPrompt: QuickCommand = { ...prompt, text: "summarize\n" };
  const running = runQuickCommand(other, paddedPrompt, fresh(paddedPrompt));
  await settle();
  other.ready("tui:p9", "pi");
  other.emit();
  assert.deepEqual(await running, { ok: true, key: "tui:p9" });
  assert.deepEqual(other.sent.map((sent) => sent.text), ["summarize"]);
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

test("a refresh that ends in a state change is not answered with another one: one refresh per look, never a storm", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const host = new FakeHost();
  host.refreshNotifies = true; // the real session tells its listeners after every refresh
  let outcome: unknown;
  const running = runQuickCommand(host, prompt, fresh(prompt)).then((result) => { outcome = result; return result; });
  await settle();
  await settle();
  assert.deepEqual([outcome, host.refreshCalls], [undefined, 1]);
  t.mock.timers.tick(3_000);
  await settle();
  assert.deepEqual([outcome, host.refreshCalls], [undefined, 4]); // the first look and one per tick
  host.ready("tui:p9", "pi");
  host.emit();
  assert.deepEqual(await running, { ok: true, key: "tui:p9" });
  assert.deepEqual([host.sent.length, host.refreshCalls], [1, 4]); // a state change is looked at, not refreshed
});
