import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { QuickRunTracker, quickResultMessage, type QuickRunView } from "../src/ui/quick/quick-run-tracker.ts";
import { loadLang, translate } from "../src/lib/i18n.ts";
import type { QuickRefusal, QuickRunReason, QuickRunResult } from "../src/ui/quick/quick-run.ts";
import { FakeHost, current, fresh, pane, prompt, settle, shell } from "./fixtures/quick-fake-host.ts";

function trackerFor(host: FakeHost, input: () => ReturnType<typeof fresh> = () => fresh(shell)): { tracker: QuickRunTracker; seen: QuickRunView[] } {
  const seen: QuickRunView[] = [];
  return { tracker: new QuickRunTracker(host, input, (view) => seen.push(view)), seen };
}

test("a shell command shows busy at once and no error once it is typed", async () => {
  const host = new FakeHost();
  const { tracker, seen } = trackerFor(host);
  assert.deepEqual(tracker.view, { busy: false, error: null });
  assert.equal(tracker.start(shell), true);
  assert.deepEqual(tracker.view, { busy: true, error: null });
  await settle();
  assert.deepEqual(tracker.view, { busy: false, error: null });
  assert.deepEqual(seen, [{ busy: true, error: null }, { busy: false, error: null }]);
  assert.deepEqual(host.sent.map((sent) => sent.key), ["tui:p1"]);
});

test("a second tap while a command is going runs nothing", async () => {
  const host = new FakeHost();
  const { tracker } = trackerFor(host, () => fresh(prompt));
  assert.equal(tracker.start(prompt), true);
  await settle();
  assert.equal(tracker.start(shell), false);
  await settle();
  assert.deepEqual(tracker.view, { busy: true, error: null });
  assert.deepEqual([host.creates.length, host.sent.length], [1, 0]);
  tracker.dispose();
  assert.equal(host.listenerCount, 0);
});

test("a refusal comes back as its message key", async () => {
  const host = new FakeHost();
  host.kind = "cloud";
  const { tracker } = trackerFor(host);
  assert.equal(tracker.start(shell), true);
  await settle();
  assert.deepEqual(tracker.view, { busy: false, error: { key: "quick.result.refused.remote-host" } });
  assert.equal(host.sent.length, 0);
});

test("every way a run can end has words in English and Vietnamese", async () => {
  await loadLang("vi");
  const refusals: QuickRefusal[] = ["remote-host", "other-host", "not-connected", "read-only", "no-terminal", "agent-waiting", "blank-text", "text-too-long", "unknown-agent", "no-workspace"];
  const reasons: Exclude<QuickRunReason, "refused">[] = ["aborted", "no-new-pane", "agent-start-failed", "not-ready", "blocked", "target-lost", "switched-away", "host-lost", "failed"];
  const failures: Extract<QuickRunResult, { ok: false }>[] = [
    ...refusals.map((detail): Extract<QuickRunResult, { ok: false }> => ({ ok: false, reason: "refused", detail })),
    ...reasons.map((reason): Extract<QuickRunResult, { ok: false }> => ({ ok: false, reason })),
  ];
  assert.equal(failures.length, refusals.length + reasons.length);
  for (const failure of failures) {
    const error = quickResultMessage(failure);
    assert.ok(error, `${failure.reason} must have words`);
    for (const lang of ["en", "vi"] as const) {
      const text = translate(lang, error.key);
      assert.ok(text !== error.key && text.trim() !== "", `${lang} has no words for ${error.key}`);
    }
  }
  assert.equal(quickResultMessage({ ok: true, key: "tui:p1" }), null);
  assert.deepEqual(quickResultMessage({ ok: false, reason: "failed", message: "Adapter not connected" }), { key: "quick.result.failed", detail: "Adapter not connected" });
});

test("stopping a run reports it as stopped and types nothing", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const host = new FakeHost();
  const { tracker } = trackerFor(host, () => fresh(prompt));
  assert.equal(tracker.start(prompt), true);
  await settle();
  tracker.cancel();
  host.emit();
  await settle();
  assert.deepEqual(tracker.view, { busy: false, error: { key: "quick.result.aborted" } });
  assert.deepEqual([host.sent.length, host.listenerCount], [0, 0]);
  host.seal();
  t.mock.timers.tick(30_000);
  await settle();
});

test("a composer that goes away stops its run and hears nothing more", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const host = new FakeHost();
  const { tracker, seen } = trackerFor(host, () => fresh(prompt));
  assert.equal(tracker.start(prompt), true);
  await settle();
  const heard = seen.length;
  tracker.dispose();
  await settle();
  assert.equal(seen.length, heard);
  assert.deepEqual([host.sent.length, host.listenerCount], [0, 0]);
  assert.equal(tracker.start(shell), false);
  assert.deepEqual(tracker.view, { busy: true, error: null });
});

test("a new tap after a stop runs again, once, into its own new pane", async (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const host = new FakeHost();
  const { tracker } = trackerFor(host, () => fresh(prompt));
  assert.equal(tracker.start(prompt), true);
  await settle();
  tracker.cancel();
  host.emit();
  await settle();
  assert.equal(tracker.start(prompt), true);
  await settle();
  host.ready("tui:p10", "pi");
  host.emit();
  await settle();
  assert.deepEqual(host.sent.map((sent) => sent.key), ["tui:p10"]);
  assert.deepEqual(tracker.view, { busy: false, error: null });
  assert.equal(host.listenerCount, 0);
});

test("the session's own words ride along with the message", async () => {
  const host = new FakeHost();
  host.sendError = new Error("Adapter not connected");
  const { tracker } = trackerFor(host);
  tracker.start(shell);
  await settle();
  assert.deepEqual(tracker.view, { busy: false, error: { key: "quick.result.failed", detail: "Adapter not connected" } });
});

test("the pane is read when the row runs, not when the row was made", async () => {
  const host = new FakeHost();
  host.terminals = [current, pane("tui:p2", "idle")];
  let terminal = current;
  const { tracker } = trackerFor(host, () => ({ terminal, workspaceId: "w1" }));
  terminal = host.terminal("tui:p2")!;
  tracker.start(shell);
  await settle();
  assert.deepEqual(host.sent.map((sent) => sent.key), ["tui:p2"]);
  assert.deepEqual(tracker.view, { busy: false, error: null });
});

test("clearing forgets the last error and leaves a run that is going alone", async () => {
  const refused = new FakeHost();
  refused.kind = "cloud";
  const first = trackerFor(refused);
  first.tracker.start(shell);
  await settle();
  const heard = first.seen.length;
  first.tracker.clear();
  assert.deepEqual(first.tracker.view, { busy: false, error: null });
  assert.equal(first.seen.length, heard + 1);
  first.tracker.clear();
  assert.equal(first.seen.length, heard + 1);
  const going = new FakeHost();
  const second = trackerFor(going, () => fresh(prompt));
  second.tracker.start(prompt);
  await settle();
  const before = second.seen.length;
  second.tracker.clear();
  assert.deepEqual(second.tracker.view, { busy: true, error: null });
  assert.equal(second.seen.length, before);
  // the run that was going is still the tracker's: how it ends is reported, not forgotten with the old error
  going.sendError = new Error("Adapter not connected");
  going.ready("tui:p9", "pi");
  going.emit();
  await settle();
  assert.deepEqual(second.tracker.view, { busy: false, error: { key: "quick.result.failed", detail: "Adapter not connected" } });
  assert.equal(going.listenerCount, 0);
  second.tracker.dispose();
});
