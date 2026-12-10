import assert from "node:assert/strict";
import { test } from "node:test";
import { FOCUSED_POLL_MS, PaneReads, paneText, VISIBLE_POLL_MS } from "../src/lib/client/workbench-reads.ts";

type Params = { pane_id: string; source: "visible" | "recent"; lines: number | undefined; format?: "ansi" };
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

function fixture() {
  const requests: Array<{ params: Params; reply: (value: unknown) => void; fail: (error: Error) => void }> = [];
  const output: string[] = [];
  const errors: string[] = [];
  let visible = true;
  const reads = new PaneReads((params) => new Promise((reply, fail) => requests.push({ params, reply, fail })));
  const watch = (id: string, source: Params["source"], extra: { format?: "ansi"; intervalMs?: () => number } = {}) => reads.watch(id, {
    source, ...extra,
    isVisible: () => visible,
    onRead: (value) => output.push(paneText(value)),
    onError: (error) => errors.push(error.message),
  });
  return { reads, requests, output, errors, watch, setVisible: (next: boolean) => { visible = next; } };
}

test("source switches and manual refresh fold into one read after the in-flight one, whose old result is ignored", async (t) => {
  const { reads, requests, output, watch } = fixture();
  t.after(() => reads.setReady(false));
  reads.setReady(true);
  const dispose = watch("p1", "visible");
  assert.deepEqual(requests[0]?.params, { pane_id: "p1", source: "visible", lines: 200 });
  dispose();
  t.after(watch("p1", "recent"));
  reads.invalidate("p1");
  reads.invalidate("p1");
  assert.equal(requests.length, 1);
  requests[0]?.reply({ text: "old viewport" });
  await tick();
  assert.deepEqual(output, []);
  assert.equal(requests.length, 2);
  assert.deepEqual(requests[1]?.params, { pane_id: "p1", source: "recent", lines: 600 });
  requests[1]?.reply({ type: "pane_read", read: { text: "tiếng Việt 😀" } });
  await tick();
  assert.deepEqual(output, ["tiếng Việt 😀"]);
  const backToViewport = watch("p1", "visible");
  t.after(backToViewport);
  assert.deepEqual(requests[2]?.params, { pane_id: "p1", source: "visible", lines: 200 });
});

test("watchers share the read and unsubscribe independently; other formats and sources queue separately", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { reads, requests } = fixture();
  t.after(() => reads.setReady(false));
  const seen: Record<"main" | "peek" | "plain" | "recent", string[]> = { main: [], peek: [], plain: [], recent: [] };
  const watch = (name: keyof typeof seen, source: Params["source"] = "visible", format?: "ansi", period?: number) =>
    reads.watch("p1", { source, format, ...(period ? { intervalMs: () => period, isVisible: () => true } : {}),
      onRead: (result) => seen[name].push(paneText(result)), onError: assert.fail });
  reads.setReady(true);
  t.after(watch("main", "visible", "ansi", 700));
  const unpeek = watch("peek", "visible", "ansi", FOCUSED_POLL_MS);
  t.after(unpeek);
  t.after(watch("plain"));
  t.after(watch("recent", "recent", "ansi"));
  assert.equal(requests.length, 1);
  requests[0]!.reply({ text: "shared" });
  await tick();
  assert.deepEqual(seen.main, ["shared"]);
  assert.deepEqual(seen.peek, ["shared"]);
  assert.deepEqual(requests[1]?.params, { pane_id: "p1", source: "visible", lines: 200 });
  requests[1]!.reply({ text: "plain" });
  await tick();
  assert.deepEqual(requests[2]?.params, { pane_id: "p1", source: "recent", lines: 600, format: "ansi" });
  requests[2]!.reply({ text: "recent" });
  await tick();
  t.mock.timers.tick(FOCUSED_POLL_MS);
  assert.equal(requests.length, 4, "the shortest visible interval drives the shared read");
  unpeek();
  requests[3]!.reply({ text: "main only" });
  await tick();
  assert.deepEqual(seen, { main: ["shared", "main only"], peek: ["shared"], plain: ["plain"], recent: ["recent"] });
  t.mock.timers.tick(699);
  assert.equal(requests.length, 4);
  t.mock.timers.tick(1);
  assert.equal(requests.length, 5, "the mirror keeps polling after the other watcher leaves");
});

test("reconnect while a read is outstanding drains a fresh read when the old one settles", async (t) => {
  const { reads, requests, output, watch } = fixture();
  t.after(() => reads.setReady(false));
  reads.setReady(true);
  t.after(watch("p1", "recent"));
  reads.setReady(false);
  reads.setReady(true);
  assert.equal(requests.length, 1);
  requests[0]!.reply({ text: "old socket" });
  await tick();
  assert.deepEqual(output, []);
  assert.equal(requests.length, 2);
  requests[1]!.reply({ text: "fresh socket" });
  await tick();
  assert.deepEqual(output, ["fresh socket"]);
});

test("pane selection cleanup ignores late errors and reconnect re-reads the mounted source", async (t) => {
  const { reads, requests, output, errors, watch } = fixture();
  t.after(() => reads.setReady(false));
  reads.setReady(true);
  watch("p1", "recent")();
  t.after(watch("p2", "recent"));
  requests[0]?.fail(new Error("previous selection"));
  await tick();
  reads.setReady(false);
  requests[1]?.fail(new Error("lost socket"));
  await tick();
  assert.deepEqual(errors, []);
  assert.equal(requests.length, 2);
  reads.setReady(true);
  assert.deepEqual(requests[2]?.params, { pane_id: "p2", source: "recent", lines: 600 });
  requests[2]?.reply({ lines: ["recovered", "output"] });
  await tick();
  assert.deepEqual(output, ["recovered\noutput"]);
});

test("visible-only polling waits 3s after settlement, never overlaps, and stops when closed or hidden", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { reads, requests, errors, watch, setVisible } = fixture();
  t.after(() => reads.setReady(false));
  reads.setReady(true);
  const close = watch("viewport", "visible");
  t.after(watch("history", "recent"));
  requests[1]?.reply({ text: "history" });
  await tick();
  t.mock.timers.tick(3 * VISIBLE_POLL_MS);
  assert.equal(requests.length, 2); // still reading the viewport; history is not polled
  requests[0]?.reply({ text: "initial" });
  await tick();
  t.mock.timers.tick(VISIBLE_POLL_MS - 1);
  assert.equal(requests.length, 2);
  t.mock.timers.tick(1);
  assert.equal(requests.length, 3);
  assert.equal(requests[2]?.params.pane_id, "viewport");
  requests[2]?.fail(new Error("read failed"));
  await tick();
  assert.deepEqual(errors, ["read failed"]);
  setVisible(false);
  t.mock.timers.tick(VISIBLE_POLL_MS);
  assert.equal(requests.length, 3);
  setVisible(true);
  t.mock.timers.tick(VISIBLE_POLL_MS);
  assert.equal(requests.length, 4);
  requests[3]?.reply({ text: "new output" });
  await tick();
  close();
  t.mock.timers.tick(VISIBLE_POLL_MS);
  assert.equal(requests.length, 4);
});

test("an ANSI viewport read carries no line cap and polls at the pane's own pace", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { reads, requests, output, watch } = fixture();
  t.after(() => reads.setReady(false));
  reads.setReady(true);
  let focused = true;
  assert.equal(FOCUSED_POLL_MS, 120);
  t.after(watch("p9", "visible", { format: "ansi", intervalMs: () => (focused ? FOCUSED_POLL_MS : 700) }));
  assert.deepEqual(requests[0]?.params, { pane_id: "p9", source: "visible", format: "ansi", lines: undefined });
  requests[0]?.reply({ type: "pane_read", read: { text: "\x1b[31mred\x1b[0m\r\nrow 2" } });
  await tick();
  assert.deepEqual(output, ["\x1b[31mred\x1b[0m\r\nrow 2"]);
  t.mock.timers.tick(FOCUSED_POLL_MS - 1);
  assert.equal(requests.length, 1);
  t.mock.timers.tick(1);
  assert.equal(requests.length, 2);
  // The pace is fixed when a read settles: focus is read then, not when the timer fires.
  focused = false;
  requests[1]?.reply({ read: { text: "later" } });
  await tick();
  t.mock.timers.tick(699);
  assert.equal(requests.length, 2, "an unfocused pane waits longer");
  t.mock.timers.tick(1);
  assert.equal(requests.length, 3);
});
