import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { ACK_COALESCE_MS, HERDR_BIN_MISSING, LIVENESS_DEADLINE_MS, LIVENESS_IDLE_MS, LIVENESS_METHOD, Session, paneMoveOutcome } from "../src/lib/client/session.ts";
import type { TransportHandlers, TransportStatus } from "../src/lib/client/transport.ts";
import { paneReadsFor } from "../src/lib/client/workbench-reads.ts";
import { classify, decodeBase64, encodeBase64, LIMITS, type BackendStatus, type DevicePayload, type Hello, type Rpc } from "../src/lib/protocol/hv.ts";

const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
const inventory = (count: number) => ({
  panes: Array.from({ length: count }, (_, i) => ({ pane_id: `p${i}`, workspace_id: "w", tab_id: "t" })),
  workspaces: [{ workspace_id: "w" }],
  tabs: [{ tab_id: "t", workspace_id: "w" }],
});

function fake(options: { drop?: boolean; extensions?: string } = {}) {
  let handlers: TransportHandlers;
  let status: TransportStatus = "idle";
  const wire: DevicePayload[] = [];
  const drops: string[] = [];
  const hello: Hello = { hv: 1, kind: "hello", scope: "act", limits: LIMITS, backends: [{ backend: "hc", online: true }, { backend: "tui", online: true }] };
  const hold = new Set<string>();
  let count = 12;
  const reply = (req: Rpc, result: unknown) => handlers.onPayload({ hv: 1, kind: "rpc.result", id: req.id, ok: true, result });
  const setStatus = (next: TransportStatus) => {
    status = next;
    handlers.onStatus(next);
  };
  return {
    hello, hold, wire, drops, setStatus, reply,
    setCount: (next: number) => { count = next; },
    rpcs: (method?: string) => wire.filter((p): p is Rpc => p.kind === "rpc" && (method === undefined || p.method === method)),
    sendHello: () => handlers.onHello(hello),
    push: (payload: Parameters<TransportHandlers["onPayload"]>[0]) => handlers.onPayload(payload),
    opener: (_url: string, _token: string | null, incoming: TransportHandlers) => {
      handlers = incoming;
      setStatus("connecting");
      return {
        get status() { return status; },
        ...(options.extensions !== undefined ? { get extensions() { return options.extensions!; } } : {}),
        close() { setStatus("idle"); },
        ...(options.drop ? { drop(reason: string) { drops.push(reason); setStatus("reconnecting"); } } : {}),
        send(payload: DevicePayload) {
          if (status !== "online") return false;
          wire.push(payload);
          if (payload.kind === "rpc" && !hold.has(payload.method)) {
            switch (payload.method) {
              case "session.snapshot": reply(payload, inventory(count)); break;
              case "terminal.list": reply(payload, { terminals: [{ address: "hc1" }, { address: "hc2" }] }); break;
              default: reply(payload, {});
            }
          }
          return true;
        },
      };
    },
  };
}

async function connected(t: TestContext, scope: Hello["scope"] = "act", streamIds = true, link = fake()) {
  const session = new Session();
  link.hello.scope = scope;
  if (streamIds) Object.assign(link.hello, { attachStreamIds: true });
  t.after(() => session.disconnect());
  session.connect("ws://mock", null, link.opener);
  link.setStatus("online");
  link.sendHello();
  await tick();
  assert.equal(session.state.syncStatus, "ready");
  return { session, link };
}

test("a stale composer cannot send an agent prompt after the pane reports blocked", async (t) => {
  const { session, link } = await connected(t);
  const stalePane = session.terminal("tui:p1")!;
  const snapshot = inventory(12);
  link.hold.add("session.snapshot");
  const refresh = session.refresh();
  link.reply(link.rpcs("session.snapshot").at(-1)!, { ...snapshot, agents: [{ pane_id: "p1", agent: "pi", agent_status: "blocked" }] });
  await refresh;
  assert.equal(session.terminal(stalePane.key)?.status?.state, "blocked");
  await assert.rejects(session.sendPromptOrText(stalePane, "a reply", { asAgentPrompt: true }), /waiting/);
  assert.equal(link.rpcs("agent.prompt").length + link.rpcs("pane.send_input").length, 0);
  await session.sendPromptOrText(stalePane, "a reply");
  assert.deepEqual(link.rpcs("pane.send_input").map((p) => p.params), [{ pane_id: "p1", text: "a reply", keys: ["Enter"] }]);
});

test("O10 activity changes on the existing TUI event refresh and stays isolated per session", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { session, link } = await connected(t);
  const { session: other } = await connected(t);
  const methods = link.rpcs().map(({ method }) => method);
  assert.ok(methods.includes("session.snapshot"));
  assert.equal(session.state.spaceActivity.size, 0);
  link.hold.add("session.snapshot");

  link.push({ hv: 1, kind: "event", backend: "tui", type: "pane.agent_status_changed", pane: "p1" });
  t.mock.timers.tick(150);
  const refresh = link.rpcs().slice(methods.length);
  assert.deepEqual(refresh.map(({ method }) => method), ["session.snapshot"]);
  link.reply(refresh[0]!, { ...inventory(12), agents: [{ workspace_id: "w", pane_id: "p1", agent_status: "blocked", state_change_seq: 70 }] });
  await tick();
  assert.deepEqual(session.state.spaceActivity.get("w"), { key: 70, active: true });
  assert.equal(other.state.spaceActivity.has("w"), false, "another host with the same Space id is unaffected");

  link.push({ hv: 1, kind: "event", backend: "hc", type: "terminal.updated" });
  t.mock.timers.tick(150);
  await tick();
  assert.deepEqual(session.state.spaceActivity.get("w"), { key: 70, active: true }, "an HC-only refresh leaves TUI activity intact");
  link.hold.delete("session.snapshot");
  await session.refresh();
  assert.equal(session.state.spaceActivity.size, 0, "a fresh snapshot without agents clears the previous activity");
});

test("O10 activity ends with the TUI backend: after a reconnect that reports it away, no Space is shown as active", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { session, link } = await connected(t);
  link.hold.add("session.snapshot");
  link.push({ hv: 1, kind: "event", backend: "tui", type: "pane.agent_status_changed", pane: "p1" });
  t.mock.timers.tick(150);
  const refresh = link.rpcs().filter(({ method }) => method === "session.snapshot");
  link.reply(refresh.at(-1)!, { ...inventory(12), agents: [{ workspace_id: "w", pane_id: "p1", agent_status: "working", state_change_seq: 70 }] });
  await tick();
  assert.deepEqual(session.state.spaceActivity.get("w"), { key: 70, active: true });
  // A hello is read once per connection, so "the TUI backend is away" arrives with a reconnect.
  link.hold.delete("session.snapshot");
  link.hello.backends = [{ backend: "hc", online: true }, { backend: "tui", online: false }];
  session.disconnect();
  session.connect("ws://mock", null, link.opener);
  link.setStatus("online");
  link.sendHello();
  await tick();
  assert.equal(session.state.syncStatus, "ready");
  assert.equal(session.state.spaceActivity.size, 0, "whatever was true before the reconnect is no longer evidence");
});

test("network online does not permit RPC or attach until adapter hello and inventory", async (t) => {
  const session = new Session();
  const link = fake();
  t.after(() => session.disconnect());
  session.connect("ws://mock", null, link.opener);
  link.setStatus("online");
  assert.equal(session.state.syncStatus, "syncing");
  assert.equal(session.canAct, false);
  await assert.rejects(session.rpc("hc", "terminal.list"), /adapter not connected/i);
  assert.equal(link.wire.length, 0);
  link.hold.add("session.snapshot");
  link.sendHello();
  await tick();
  await assert.rejects(session.rpc("tui", "pane.close", { pane_id: "p0" }), /not synchronized/);
  link.reply(link.rpcs("session.snapshot")[0]!, inventory(12));
  await tick();
  assert.equal(session.canAct, true);
  assert.equal(session.state.syncStatus, "ready");
  assert.deepEqual(link.wire.filter((x) => x.kind === "subscribe").map((x) => x.backend), ["hc", "tui"]);
});

test("adapter hello before online delivered synchronously by a custom opener still starts reads", async (t) => {
  const session = new Session();
  const link = fake();
  t.after(() => session.disconnect());
  session.connect("ws://mock", null, (...args) => {
    const transport = link.opener(...args);
    link.sendHello();
    link.setStatus("online");
    return transport;
  });
  await tick();
  assert.equal(session.state.syncStatus, "ready");
});

test("automatic reconnect cancels stranded refresh and writes, then shows 17 panes with no write replay", async (t) => {
  const { session, link } = await connected(t);
  assert.equal(session.state.terminals.filter((x) => x.backend === "tui").length, 12);
  session.select("tui:p1");
  session.setSplit("hc:hc2");
  link.hold.add("session.snapshot");
  link.hold.add("pane.send_input");
  const refresh = session.refresh();
  const write = assert.rejects(session.sendPromptOrText(session.terminal("tui:p1")!, "echo test"), /may already have run/);
  await tick();
  const oldRead = link.rpcs("session.snapshot").at(-1)!;
  link.setStatus("reconnecting");
  await Promise.all([refresh, write]);
  assert.equal(session.state.syncStatus, "stale");
  assert.deepEqual(session.state.inventory, { hc: "stale", tui: "stale" });
  assert.equal(session.canAct, false);
  link.setStatus("online");
  assert.equal(session.state.syncStatus, "syncing");
  link.hold.delete("session.snapshot");
  link.setCount(17);
  link.sendHello();
  await tick();
  link.reply(oldRead, inventory(2));
  assert.equal(session.state.terminals.filter((x) => x.backend === "tui").length, 17);
  assert.equal(session.state.selected, "tui:p1");
  assert.equal(session.state.splitKey, "hc:hc2");
  assert.equal(session.state.syncStatus, "ready");
  assert.deepEqual(session.state.inventory, { hc: "current", tui: "current" });
  assert.equal(link.rpcs("pane.send_input").length, 1);
});

test("deadline releases a stalled refresh, disables writes, and a later read recovers", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { session, link } = await connected(t);
  link.hold.add("terminal.list");
  const refresh = session.refresh();
  await tick();
  const old = link.rpcs("terminal.list").at(-1)!;
  t.mock.timers.tick(15_000);
  await refresh;
  assert.equal(session.state.syncStatus, "stale");
  assert.equal(session.canAct, false);
  assert.match(session.state.log.at(-1) ?? "", /timed out/i);
  link.hold.clear();
  await session.refresh();
  link.reply(old, { terminals: [{ address: "late" }] });
  assert.equal(session.state.syncStatus, "ready");
  assert.equal(session.terminal("hc:late"), null);
});

test("inventory freshness follows each backend, never promoting a malformed or invalidated snapshot", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { session, link } = await connected(t, "read");
  assert.deepEqual(session.state.inventory, { hc: "current", tui: "current" });
  link.hold.add("session.snapshot");
  link.push({ hv: 1, kind: "event", backend: "tui", type: "pane.agent_status_changed", pane: "p0" });
  // A structural event of a current snapshot is a re-check of rows confirmed a moment ago, not uncertainty.
  assert.deepEqual(session.state.inventory, { hc: "current", tui: "revalidating" });
  t.mock.timers.tick(150);
  const older = link.rpcs("session.snapshot").at(-1)!;
  link.push({ hv: 1, kind: "event", backend: "tui", type: "pane.agent_status_changed", pane: "p1" });
  link.reply(older, inventory(2));
  await tick();
  // The read succeeded, so its rows are confirmed (a moment old): they stay as re-checking until the
  // queued re-read settles, instead of blanking every waiting row for one RPC round trip.
  assert.equal(session.state.inventory.tui, "revalidating", "a queued invalidation keeps the confirmed rows as re-checking");
  link.reply(link.rpcs("session.snapshot").at(-1)!, { snapshot: {} });
  await tick();
  assert.deepEqual(session.state.inventory, { hc: "current", tui: "stale" });
  assert.ok(session.terminal("tui:p1"), "a missing pane array must not erase usable inventory");
  link.hold.delete("session.snapshot");
  await session.refresh();
  assert.equal(session.state.inventory.tui, "current");
});

test("real hc event names invalidate the hc inventory: a re-check keeps the last rows, a failed re-check is stale", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { session, link } = await connected(t, "read");
  // hc 0.1.21 sends bare names: {"type":"removed","terminal":"t5","data":{…}}; `size` only moves the layout.
  for (const type of ["removed", "labels", "finished", "turn", "doc", "ready"]) {
    link.push({ hv: 1, kind: "event", backend: "hc", type, terminal: "hc1" });
    assert.deepEqual(session.state.inventory, { hc: "revalidating", tui: "current" }, type);
    assert.ok(session.terminal("hc:hc2"), `${type}: last confirmed rows stay readable`);
    t.mock.timers.tick(150);
    await tick();
    assert.deepEqual(session.state.inventory, { hc: "current", tui: "current" }, `${type}: a re-read was queued`);
  }
  link.push({ hv: 1, kind: "event", backend: "hc", type: "size", terminal: "hc1" });
  t.mock.timers.tick(150);
  await tick();
  assert.deepEqual(session.state.inventory, { hc: "current", tui: "current" }, "size is not structural");
  link.hold.add("terminal.list");
  link.push({ hv: 1, kind: "event", backend: "hc", type: "removed", terminal: "hc2" });
  assert.deepEqual(session.state.inventory, { hc: "revalidating", tui: "current" });
  t.mock.timers.tick(150);
  const read = link.rpcs("terminal.list").at(-1)!;
  link.reply(read, { terminals: [{ address: "hc1" }] });
  await tick();
  assert.deepEqual(session.state.inventory, { hc: "current", tui: "current" });
  assert.equal(session.terminal("hc:hc2"), null, "the removed pane is gone after the re-read");
  link.push({ hv: 1, kind: "event", backend: "hc", type: "labels", terminal: "hc1" });
  t.mock.timers.tick(150);
  const failing = link.rpcs("terminal.list").at(-1)!;
  link.push({ hv: 1, kind: "rpc.result", id: failing.id, ok: false, error: { code: "internal", message: "boom" } });
  await tick();
  assert.deepEqual(session.state.inventory, { hc: "stale", tui: "current" }, "a failed re-check is stale, not revalidating");
  assert.ok(session.terminal("hc:hc1"), "stale rows remain readable");
  link.hold.delete("terminal.list");
});

test("a failed subscription keeps only that source unverified until reconnect, despite a successful read", async (t) => {
  const { session, link } = await connected(t, "read");
  link.push({ hv: 1, kind: "event", backend: "hc", type: "subscribe_failed" });
  assert.deepEqual(session.state.inventory, { hc: "stale", tui: "current" });
  await session.refresh();
  assert.deepEqual(session.state.inventory, { hc: "stale", tui: "current" });
  assert.equal(session.canAct, false);
  link.setStatus("offline");
  link.setStatus("online");
  link.sendHello();
  await tick();
  assert.deepEqual(session.state.inventory, { hc: "current", tui: "current" });
});

test("manual host switch discards old callbacks, resolves old refresh bookkeeping and never selects an old create result", async (t) => {
  const { session, link } = await connected(t);
  link.hold.add("terminal.run");
  link.hold.add("terminal.list");
  const created = session.createHcTerminal();
  // The write is acknowledged immediately before leaving, but its inventory read gets stranded.
  link.reply(link.rpcs("terminal.run")[0]!, { address: "old-only" });
  await tick();
  const oldList = link.rpcs("terminal.list").at(-1)!;
  const next = fake();
  next.setCount(3);
  session.connect("ws://new-host", "token", next.opener);
  assert.deepEqual(session.state.inventory, { hc: "unavailable", tui: "unavailable" });
  assert.equal(session.state.terminals.length, 0);
  next.setStatus("online");
  next.sendHello();
  link.reply(oldList, { terminals: [{ address: "old-only" }] });
  link.setStatus("offline");
  link.sendHello();
  assert.equal(await created, null);
  await tick();
  assert.equal(session.state.url, "ws://new-host");
  assert.equal(session.state.status, "online");
  assert.equal(session.state.syncStatus, "ready");
  assert.equal(session.state.terminals.filter((x) => x.backend === "tui").length, 3);
  assert.notEqual(session.state.selected, "hc:old-only");

  next.hold.add("pane.read");
  const read = assert.rejects(session.rpc("tui", "pane.read"), /disconnected/i);
  session.disconnect();
  await read;
  assert.equal(session.state.syncStatus, "idle");
  assert.equal(session.state.terminals.length, 0);
});

test("TUI refreshes target only watched panes; hc and unrelated events never dirty the displayed pane", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { session, link } = await connected(t);
  const reads = paneReadsFor(session);
  t.after(reads.watch("p0", { source: "recent", onRead() {}, onError: assert.fail }));
  await tick();
  link.wire.length = 0;
  for (let i = 0; i < 14; i++) {
    link.push({ hv: 1, kind: "event", backend: "tui", type: "pane.updated", pane: "p1" });
    t.mock.timers.tick(75);
    await tick();
  }
  assert.equal(link.rpcs("pane.read").length, 0);
  assert.ok(link.rpcs("session.snapshot").length > 0);
  assert.equal(link.rpcs("terminal.list").length, 0);
  link.wire.length = 0;
  link.push({ hv: 1, kind: "event", backend: "hc", type: "terminal.updated", terminal: "p0" });
  t.mock.timers.tick(150);
  await tick();
  assert.equal(link.rpcs("pane.read").length, 0);
  assert.equal(link.rpcs("session.snapshot").length, 0);
  assert.equal(link.rpcs("terminal.list").length, 1);

  link.hold.add("pane.read");
  for (let i = 0; i < 5; i++) link.push({ hv: 1, kind: "event", backend: "tui", type: "pane.scroll_changed", pane: "p0" });
  assert.equal(link.rpcs("pane.read").length, 1);
  link.reply(link.rpcs("pane.read")[0]!, {});
  await tick();
  assert.equal(link.rpcs("pane.read").length, 2);
  link.hold.clear();
  link.reply(link.rpcs("pane.read")[1]!, {});
  await tick();
  await session.sendPromptOrText(session.terminal("tui:p1")!, "hidden");
  assert.equal(link.rpcs("pane.read").length, 2);
  await session.sendKeys(session.terminal("tui:p0")!, ["Enter"]);
  assert.equal(link.rpcs("pane.read").length, 3);
  assert.deepEqual(link.rpcs("pane.read").at(-1)?.params, { pane_id: "p0", source: "recent", lines: 600 });
});

test("events_lost queues a targeted resync even during a snapshot, blocking writes until the queued read finishes", async (t) => {
  const { session, link } = await connected(t);
  const count = link.rpcs("session.snapshot").length;
  link.hold.add("session.snapshot");
  const beforeLoss = session.refresh();
  link.push({ hv: 1, kind: "event", backend: "tui", type: "events_lost" });
  assert.equal(session.state.syncStatus, "stale");
  link.reply(link.rpcs("session.snapshot").at(-1)!, inventory(12));
  await beforeLoss;
  assert.equal(session.state.syncStatus, "stale");
  assert.equal(link.rpcs("session.snapshot").length, count + 2);
  assert.equal(link.rpcs("terminal.list").length, 2); // initial and explicit refresh, not the resync
  await assert.rejects(session.rpc("tui", "pane.close"), /not synchronized/);
  link.reply(link.rpcs("session.snapshot").at(-1)!, inventory(17));
  await tick();
  assert.equal(session.state.syncStatus, "ready");
  assert.equal(session.state.terminals.filter((x) => x.backend === "tui").length, 17);
});

test("read scope receives and acknowledges UTF-8 chunks but never sends resize/input/focus or public TUI attach", async (t) => {
  const { session, link } = await connected(t, "read");
  link.wire.length = 0;
  const decoder = new TextDecoder();
  let decoded = "";
  const grids: Array<[number, number] | undefined> = [];
  const controller = session.attach(session.terminal("hc:hc1")!, {
    onChunk(seq, bytes, grid) { decoded += decoder.decode(bytes, { stream: true }); grids.push(grid); controller.ack(seq); },
    onEnd: () => {},
  });
  const streamId = link.wire.find((p) => p.kind === "attach.open")?.streamId;
  const bytes = new TextEncoder().encode("Tiếng Việt 😀");
  // The last chunk names the grid it was drawn for (a Herdr frame): it reaches the pane's handler as it came.
  for (const [seq, chunk] of [bytes.slice(0, 3), bytes.slice(3, -2), bytes.slice(-2)].entries()) {
    link.push({ hv: 1, kind: "attach.data", terminal: "hc1", streamId, seq, chunk: encodeBase64(chunk), ...(seq === 2 ? { grid: [104, 30] as [number, number] } : {}) });
  }
  assert.equal(decoded, "Tiếng Việt 😀");
  assert.deepEqual(grids, [undefined, undefined, [104, 30]], "the grid of each chunk, absent when it names none");
  controller.resize(100, 31);
  controller.input("é🤖");
  controller.focus(true);
  await assert.rejects(session.rpc("tui", "pane.close"), { code: "act_required" });
  const end: string[] = [];
  link.hello.backends.find((b) => b.backend === "tui")!.nativeTerminal = true;
  session.attach(session.terminal("tui:p0")!, { onChunk: assert.fail, onEnd: (reason) => end.push(reason) });
  assert.match(end[0] ?? "", /not available for this terminal/);
  // Acks are cumulative and gathered (ACK_COALESCE_MS): three chunks drawn in one burst leave as one ack of the highest seq.
  assert.deepEqual(link.wire.map((p) => p.kind), ["attach.open"]);
  await new Promise((resolve) => setTimeout(resolve, ACK_COALESCE_MS + 20));
  assert.deepEqual(link.wire.map((p) => [p.kind, p.seq]), [["attach.open", undefined], ["attach.ack", 2]]);
});

test("on a bridge whose hello says it has no Herdr terminal binary, a device that may act reads that in the ended bar", async (t) => {
  // Observed pane ticket 02: 7475 and every bridge an agent starts without HERDVIEW_HERDR_BIN showed "Live attach is
  // not available for this terminal" — true, and not the cause. The hello now carries the cause; the bar names it.
  const attachOn = async (scope: Hello["scope"], tui: Partial<BackendStatus>) => {
    const session = new Session();
    const link = fake();
    link.hello.scope = scope;
    Object.assign(link.hello, { attachStreamIds: true });
    Object.assign(link.hello.backends.find((b) => b.backend === "tui")!, tui);
    t.after(() => session.disconnect());
    session.connect("ws://mock", null, link.opener);
    link.setStatus("online");
    link.sendHello();
    await tick();
    const words: string[] = [];
    const asked = link.wire.length;
    session.attach(session.terminal("tui:p0")!, { onChunk: () => assert.fail("a chunk on a pane that cannot be attached"), onEnd: (reason) => words.push(reason) });
    return { words, asked: link.wire.length - asked };
  };
  assert.deepEqual(await attachOn("act", { nativeTerminalOff: "no_herdr_bin" }), { words: [HERDR_BIN_MISSING], asked: 0 }, "the cause, before anything is asked");
  assert.deepEqual(await attachOn("act", {}), { words: ["Live attach is not available for this terminal"], asked: 0 }, "an older bridge says only that it has none");
  assert.deepEqual(await attachOn("read", { nativeTerminalOff: "no_herdr_bin" }), { words: ["Live attach is not available for this terminal"], asked: 0 }, "a device that may only read is told that, not about the bridge's binary");
  assert.match(HERDR_BIN_MISSING, /HERDVIEW_HERDR_BIN/, "the words say what to set");
});

test("same-socket reopen drops old or untagged data and ends without losing the new chunk zero", async (t) => {
  const { session, link } = await connected(t);
  const terminal = session.terminal("hc:hc1")!;
  const retired = session.attach(terminal, { onChunk: assert.fail, onEnd: assert.fail });
  const opens = () => link.wire.filter((p) => p.kind === "attach.open");
  const oldId = opens().at(-1)?.streamId;
  retired.close();
  const bytes: string[] = [], ends: string[] = [];
  const controller = session.attach(terminal, { onChunk: (_seq, chunk) => bytes.push(new TextDecoder().decode(chunk)), onEnd: (reason) => ends.push(reason) });
  const streamId = opens().at(-1)?.streamId;
  const base = { hv: 1, terminal: terminal.id } as const;
  link.push({ ...base, kind: "attach.data", streamId: oldId, seq: 0, chunk: "b2xk" });
  link.push({ ...base, kind: "attach.data", seq: 0, chunk: "dW50YWdnZWQ=" });
  link.push({ ...base, kind: "attach.end", streamId: oldId, reason: "late failure" });
  link.push({ ...base, kind: "attach.data", streamId, seq: 0, chunk: "bmV3" });
  assert.deepEqual(bytes, ["new"]);
  assert.deepEqual(ends, []);
  assert.match(streamId ?? "", /^[0-9a-f]{32}$/);
  assert.notEqual(streamId, oldId);
  retired.ack(0);
  controller.ack(0);
  await new Promise((resolve) => setTimeout(resolve, ACK_COALESCE_MS + 20));
  assert.deepEqual(link.wire.filter((p) => p.kind === "attach.ack"), [{ ...base, streamId, kind: "attach.ack", seq: 0 }]);
  link.push({ ...base, kind: "attach.end", streamId, reason: "reopened" });
  assert.deepEqual(ends, ["reopened"]); // even a same-device replacement must end this exact lifetime
});

test("an old adapter still serves inventory and RPCs but does not open ambiguous live streams", async (t) => {
  const { session, link } = await connected(t, "act", false);
  const terminal = session.terminal("hc:hc1")!;
  const ends: string[] = [];
  session.attach(terminal, { onChunk: assert.fail, onEnd: (reason) => ends.push(reason) });
  assert.match(ends[0] ?? "", /Update the Herdview adapter/);
  assert.equal(link.wire.some((p) => p.kind === "attach.open"), false);
  assert.equal(session.canAct, true);
  assert.ok(await session.rpc("tui", "session.snapshot"));
});

test("closing/selection/reconnect drops late attach callbacks, preserving UTF-8 input on the new stream", async (t) => {
  const { session, link } = await connected(t);
  const ended: string[] = [];
  const handlers = { onChunk: () => {}, onEnd: (reason: string) => ended.push(reason) };
  session.select("hc:hc1");
  const old = session.attach(session.terminal(session.state.selected)!, handlers);
  old.close();
  session.select("hc:hc2");
  const second = session.attach(session.terminal(session.state.selected)!, handlers);
  link.setStatus("reconnecting");
  assert.deepEqual(ended, ["disconnected"]);
  old.ack(0);
  second.input("lost");
  link.setStatus("online");
  link.sendHello();
  await tick();
  const controller = session.attach(session.terminal(session.state.selected)!, handlers, { cols: 90, rows: 30 });
  link.push({ hv: 1, kind: "attach.end", terminal: "hc2", reason: "closed_by_device" });
  second.ack(0);
  second.close();
  controller.resize(100, 32);
  controller.focus(true);
  controller.input("chào 😀");
  await tick(); // O8-3b: typed bytes leave at the end of their task
  const input = link.wire.find((p) => p.kind === "attach.input");
  assert.equal(input && new TextDecoder().decode(decodeBase64(input.data)), "chào 😀");
  assert.deepEqual(link.wire.filter((p) => p.kind.startsWith("attach.")).map((p) => p.kind), [
    "attach.open", "attach.close", "attach.open", "attach.open", "attach.resize", "attach.focus", "attach.input",
  ]);
});

test("a controller asks for the screen again as `attach.repaint` while its stream is current, and never after it ended", async (t) => {
  const { session, link } = await connected(t);
  const ended: string[] = [];
  session.select("hc:hc1");
  const controller = session.attach(session.terminal(session.state.selected)!, { onChunk: () => {}, onEnd: (reason: string) => ended.push(reason) }, { cols: 90, rows: 30 });
  await tick();
  const open = link.wire.find((p) => p.kind === "attach.open");
  controller.repaint();
  await tick();
  assert.deepEqual(link.wire.filter((p) => p.kind === "attach.repaint"), [{ hv: 1, terminal: "hc1", streamId: open?.streamId, kind: "attach.repaint" }], "the ask names the stream, nothing else: the grid is the adapter's to keep");
  assert.deepEqual(ended, []);
  link.push({ hv: 1, kind: "attach.end", terminal: "hc1", streamId: open?.streamId, reason: "closed_by_device" });
  assert.deepEqual(ended, ["closed_by_device"]);
  controller.repaint();
  controller.resize(100, 32);
  await tick();
  assert.equal(link.wire.filter((p) => p.kind === "attach.repaint").length, 1, "an ended stream asks for nothing");
});

test("a device that only watches asks for the screen as well: the ask needs no act scope", async (t) => {
  const { session, link } = await connected(t, "read");
  assert.equal(session.canAct, false);
  session.select("hc:hc1");
  const controller = session.attach(session.terminal(session.state.selected)!, { onChunk: () => {}, onEnd: () => {} }, { cols: 90, rows: 30 });
  controller.repaint();
  await tick();
  assert.equal(link.wire.filter((p) => p.kind === "attach.repaint").length, 1, "sent under `read`");
  controller.resize(100, 32);
  await tick();
  assert.equal(link.wire.filter((p) => p.kind === "attach.resize").length, 0, "while a resize, which changes the pane, is not");
});

test("the ask waits for the stream to be ready: nothing before Herdr's attach.ready", async (t) => {
  const { session, link } = await connected(t);
  // the adapter's promise is said at the hello, and a hello is heard once per connection: reconnect with it
  Object.assign(link.hello, { attachReady: true });
  link.setStatus("reconnecting");
  link.setStatus("online");
  link.sendHello();
  for (let i = 0; i < 20 && session.state.syncStatus !== "ready"; i++) await tick();
  assert.deepEqual([session.state.syncStatus, session.state.hello?.attachReady], ["ready", true]);
  const ready: string[] = [];
  session.select("hc:hc1");
  const controller = session.attach(session.terminal(session.state.selected)!, { onChunk: () => {}, onReady: () => ready.push("ready"), onEnd: () => {} }, { cols: 90, rows: 30 });
  const open = link.wire.find((p) => p.kind === "attach.open");
  assert.equal(open?.notifyReady, true, "the adapter will say when the stream is up");
  controller.repaint();
  await tick();
  assert.deepEqual([ready, link.wire.filter((p) => p.kind === "attach.repaint").length], [[], 0], "not yet");
  link.push({ hv: 1, kind: "attach.ready", terminal: "hc1", streamId: open?.streamId });
  await tick();
  controller.repaint();
  await tick();
  assert.deepEqual([ready, link.wire.filter((p) => p.kind === "attach.repaint").length], [["ready"], 1], "then at once");
});

// ---- E4: moving a pane into another tab (or a new one) of its space ----

/** Herdr's `PaneMoveResult`, trimmed to what the folder reads. */
const moveResult = (changed: boolean, reason?: string) => ({ changed, ...(reason ? { reason } : {}), previous_pane_id: "p1", pane: { pane_id: "p1" } });

test("E4: a move into another tab sends one pane.move with the tab as an id and no target pane", async (t) => {
  const { session, link } = await connected(t);
  link.hold.add("pane.move");
  const before = link.rpcs("pane.move").length;
  const snapshotReads = link.rpcs("session.snapshot").length;
  const pending = session.moveTuiPaneToTab("p1", { tabId: "t2" });
  const sent = link.rpcs("pane.move").slice(before);
  assert.equal(sent.length, 1, "exactly one pane.move");
  assert.deepEqual(sent[0]?.params, { pane_id: "p1", focus: false, destination: { type: "tab", tab_id: "t2", split: "right" } });
  const destination = sent[0]?.params?.destination as Record<string, unknown>;
  assert.equal("target_pane_id" in destination, false, "Herdr appends in the tab, so no sibling is named");
  link.reply(sent[0]!, moveResult(true));
  const outcome = await pending;
  assert.deepEqual(outcome, { changed: true, reason: null });
  await tick();
  assert.equal(link.rpcs("session.snapshot").length, snapshotReads + 1, "one refresh after the write, and only one");
  assert.equal(link.rpcs("pane.move").length, before + 1, "no retry");
});

test("E4: a move into a new tab names the space and carries no tab_id", async (t) => {
  const { session, link } = await connected(t);
  link.hold.add("pane.move");
  const before = link.rpcs("pane.move").length;
  const pending = session.moveTuiPaneToTab("p1", { newTab: true }, "w");
  const sent = link.rpcs("pane.move").slice(before);
  assert.deepEqual(sent[0]?.params, { pane_id: "p1", focus: false, destination: { type: "new_tab", workspace_id: "w" } });
  link.reply(sent[0]!, moveResult(true));
  assert.equal((await pending).changed, true);
  // Without a space the destination is still well formed; Herdr reads the pane's own space.
  const second = session.moveTuiPaneToTab("p1", { newTab: true });
  const last = link.rpcs("pane.move").at(-1)!;
  assert.deepEqual(last.params?.destination, { type: "new_tab" });
  link.reply(last, moveResult(true));
  await second;
});

test("E4: a refused move returns Herdr's reason instead of throwing, and still refreshes once", async (t) => {
  const { session, link } = await connected(t);
  link.hold.add("pane.move");
  const snapshotReads = link.rpcs("session.snapshot").length;
  const pending = session.moveTuiPaneToTab("p1", { tabId: "t2" });
  link.reply(link.rpcs("pane.move").at(-1)!, moveResult(false, "zoomed_tab"));
  assert.deepEqual(await pending, { changed: false, reason: "zoomed_tab" });
  await tick();
  assert.equal(link.rpcs("session.snapshot").length, snapshotReads + 1, "law 2: one refresh, even when nothing moved");
  assert.equal(session.state.inventory.tui, "current", "a refusal is not a stale inventory");
});

test("E4: paneMoveOutcome is fail-closed — a reply without `changed` never reads as a move", () => {
  assert.deepEqual(paneMoveOutcome({ changed: true }), { changed: true, reason: null });
  assert.deepEqual(paneMoveOutcome({ changed: false, reason: "same_tab" }), { changed: false, reason: "same_tab" });
  assert.deepEqual(paneMoveOutcome({ changed: true, reason: "" }), { changed: true, reason: null }, "an empty reason is no reason");
  assert.deepEqual(paneMoveOutcome({}), { changed: false, reason: null }, "a trimmed reply is not a move");
  assert.deepEqual(paneMoveOutcome(null), { changed: false, reason: null });
  assert.deepEqual(paneMoveOutcome({ changed: "true" }), { changed: false, reason: null }, "a string is not a boolean");
  assert.deepEqual(paneMoveOutcome({ changed: true, reason: 7 }), { changed: true, reason: null });
});

test("LIVENESS_METHOD is a read known to each backend's protocol allow-list", () => {
  for (const backend of ["tui", "hc"] as const) {
    assert.equal(classify(backend, LIVENESS_METHOD[backend]), "read", `${backend}: ${LIVENESS_METHOD[backend]}`);
  }
  assert.equal(LIVENESS_METHOD.tui, "ping");
  assert.equal(LIVENESS_METHOD.hc, "server.status");
});

test("session exposes the transport's negotiated extensions, and unknown when the opener omits them", async (t) => {
  const withExtensions = fake({ extensions: "permessage-deflate" });
  const first = await connected(t, "act", true, withExtensions);
  assert.equal(first.session.state.extensions, "permessage-deflate");
  first.session.disconnect();
  assert.equal(first.session.state.extensions, undefined);
  const withoutExtensions = await connected(t);
  assert.equal(withoutExtensions.session.state.extensions, undefined);
});

test("liveness: no payload for 10 s sends one ping; its answer keeps the connection", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const link = fake({ drop: true });
  const { session } = await connected(t, "act", true, link);
  t.mock.timers.tick(LIVENESS_IDLE_MS - 1);
  assert.equal(link.rpcs("ping").length, 0);
  t.mock.timers.tick(1);
  assert.deepEqual(link.rpcs("ping").map((p) => [p.backend, p.params]), [["tui", {}]]);
  t.mock.timers.tick(LIVENESS_DEADLINE_MS);
  assert.equal(link.rpcs("ping").length, 1);
  assert.deepEqual(link.drops, []);
  assert.equal(session.state.status, "online");
});

test("liveness: two unanswered pings drop once with a reason and leave the session reconnecting", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const link = fake({ drop: true });
  const { session } = await connected(t, "act", true, link);
  link.hold.add("ping");
  t.mock.timers.tick(LIVENESS_IDLE_MS);
  assert.equal(link.rpcs("ping").length, 1);
  t.mock.timers.tick(LIVENESS_DEADLINE_MS);
  assert.deepEqual(link.drops, []);
  assert.equal(session.state.status, "online");
  t.mock.timers.tick(LIVENESS_IDLE_MS);
  assert.equal(link.rpcs("ping").length, 2);
  t.mock.timers.tick(LIVENESS_DEADLINE_MS);
  assert.equal(link.drops.length, 1);
  assert.match(link.drops[0] ?? "", /pings/i);
  assert.equal(session.state.status, "reconnecting");
  t.mock.timers.tick(LIVENESS_IDLE_MS + LIVENESS_DEADLINE_MS);
  assert.equal(link.drops.length, 1, "the watch stops after the drop");
  assert.equal(link.rpcs("ping").length, 2);
});

test("liveness: a payload inside 10 s resets the idle clock and sends no ping", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const link = fake({ drop: true });
  const { session } = await connected(t, "act", true, link);
  t.mock.timers.tick(5_000);
  link.push({ hv: 1, kind: "health", samples: [] });
  t.mock.timers.tick(LIVENESS_IDLE_MS - 1);
  assert.equal(link.rpcs("ping").length, 0);
  t.mock.timers.tick(1);
  assert.equal(link.rpcs("ping").length, 1);
  assert.equal(session.state.status, "online");
});

test("liveness: any inbound payload during the deadline proves the path and clears the miss", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const link = fake({ drop: true });
  const { session } = await connected(t, "act", true, link);
  link.hold.add("ping");
  t.mock.timers.tick(LIVENESS_IDLE_MS);
  assert.equal(link.rpcs("ping").length, 1);
  t.mock.timers.tick(2_000);
  link.push({ hv: 1, kind: "health", samples: [] });
  t.mock.timers.tick(LIVENESS_DEADLINE_MS + 5_000);
  assert.equal(link.rpcs("ping").length, 2);
  assert.deepEqual(link.drops, []);
  assert.equal(session.state.status, "online");
});

test("liveness: the watch stops while offline and restarts on the next hello", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const link = fake({ drop: true });
  const { session } = await connected(t, "act", true, link);
  link.setStatus("reconnecting");
  t.mock.timers.tick(LIVENESS_IDLE_MS + LIVENESS_DEADLINE_MS);
  assert.equal(link.rpcs("ping").length, 0);
  assert.deepEqual(link.drops, []);
  link.setStatus("online");
  link.sendHello();
  await tick();
  t.mock.timers.tick(LIVENESS_IDLE_MS);
  assert.equal(link.rpcs("ping").length, 1);
  assert.equal(session.state.status, "online");
});

test("liveness: prefers tui, falls back to hc server.status, and skips when neither backend is online", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const hcOnly = fake({ drop: true });
  hcOnly.hello.backends = [{ backend: "hc", online: true }, { backend: "tui", online: false }];
  const first = await connected(t, "act", true, hcOnly);
  t.mock.timers.tick(LIVENESS_IDLE_MS);
  assert.deepEqual(
    hcOnly.rpcs().filter((p) => p.method === "ping" || p.method === "server.status").map((p) => [p.backend, p.method, p.params]),
    [["hc", "server.status", {}]],
  );
  first.session.disconnect();
  const none = fake({ drop: true });
  none.hello.backends = [{ backend: "hc", online: false }, { backend: "tui", online: false }];
  const second = await connected(t, "act", true, none);
  t.mock.timers.tick(LIVENESS_IDLE_MS * 3);
  assert.deepEqual(none.rpcs(), []);
  assert.equal(second.session.state.status, "online");
  assert.deepEqual(none.drops, []);
});

test("liveness: a transport without drop is handled without throwing", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const link = fake();
  const { session } = await connected(t, "act", true, link);
  link.hold.add("ping");
  t.mock.timers.tick(LIVENESS_IDLE_MS);
  t.mock.timers.tick(LIVENESS_DEADLINE_MS);
  t.mock.timers.tick(LIVENESS_IDLE_MS);
  t.mock.timers.tick(LIVENESS_DEADLINE_MS);
  assert.equal(link.rpcs("ping").length, 2);
  assert.equal(session.state.status, "online");
});
