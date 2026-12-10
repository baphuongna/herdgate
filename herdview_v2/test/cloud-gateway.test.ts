import assert from "node:assert/strict";
import { test } from "node:test";
import WS from "ws";
import { Session } from "../src/lib/client/session.ts";
import { CloudDevice } from "../src/lib/client/cloudCredentials.ts";
import { createCloudPairing, type PairState } from "../src/lib/client/cloudPairing.ts";
import { cloudOpener } from "../src/lib/client/cloudTransport.ts";
import { decode, MAX_FRAME_BYTES, type Scope } from "../src/lib/protocol/envelope.ts";
import { localCloud } from "./fixtures/cloud-local.ts";
import { HerdviewCore } from "../adapter/core.ts";
import { FakeBackend, until } from "./helpers.ts";

const waitFor = (predicate: () => boolean) => until(predicate, 2_500);

test("loopback gateway + Herdview host: approvals, rehydration, no write replay, scope change and revocation", { timeout: 20_000 }, async (t) => {
  const f = await localCloud();
  const session = new Session();
  const poses: string[] = [];
  session.listen(() => poses.push(`${session.state.status}/${session.state.hello?.scope ?? "-"}`));
  const sockets: WS[] = [];
  const socketsSincePair: WS[] = [];
  const wire: Record<string, unknown>[] = [];
  const deviceHellos: Record<string, unknown>[] = [];
  const traces: PairState[] = [];
  const flows: ReturnType<typeof createCloudPairing>[] = [];
  const socket = (url: string) => {
    assert.equal(url, f.endpoint);
    const ws = new WS(url);
    ws.on("error", () => {});
    sockets.push(ws);
    return ws as unknown as WebSocket;
  };
  t.after(async () => {
    session.disconnect();
    for (const flow of flows) flow.close();
    for (const ws of sockets) ws.terminate();
    await f.close();
  });
  const pair = async (scope: Scope, online: boolean) => {
    let current: PairState | undefined;
    const flow = createCloudPairing(f.endpoint, (state) => { current = state; traces.push(state); }, { socket });
    flows.push(flow);
    f.loadOwner(flow);
    await waitFor(() => current?.stage === "choose");
    assert.deepEqual(current, { stage: "choose", rooms: [{ roomId: f.roomId, name: "Synthetic TUI", online, scope: null }] });
    flow.pair(f.roomId, "Browser fixture", scope);
    await waitFor(() => current?.stage === "paired" || current?.stage === "error");
    return { state: current, device: flow.takeDevice() };
  };
  let invalidated = 0;
  const connect = (device: CloudDevice) => session.connect(f.endpoint, null, cloudOpener(device, {
    // A fixed short reconnect gives the real host a window to buffer a frame while disconnected.
    retryMs: () => 180,
    onInvalidated: () => invalidated++,
    socket: (url) => {
      const ws = socket(url) as unknown as WS;
      socketsSincePair.push(ws);
      ws.on("message", (data) => { const msg = decode(String(data)); if (msg?.t === "hello") deviceHellos.push(msg); });
      const send = ws.send.bind(ws);
      ws.send = (data: Parameters<WS["send"]>[0]) => {
        const m = decode(String(data));
        if (m) {
          // Record command shape, not the device secret.
          const { deviceSecret, accountToken, ...publicFields } = m;
          wire.push({ ...publicFields, authenticatesAsDevice: typeof deviceSecret === "string", hasOwner: accountToken !== undefined });
        }
        send(data);
      };
      return ws as unknown as WebSocket;
    },
  }));

  // The real Gate pairs read without a host and the client waits for its presence, not an hv hello.
  const read = await pair("read", false);
  assert.ok(read.device);
  connect(read.device);
  await waitFor(() => session.state.detail?.includes("waiting for the host") ?? false);
  assert.equal(session.state.status, "reconnecting");
  assert.equal(session.state.hello?.scope, undefined);
  assert.equal(wire.filter((m) => m.t === "frame").length, 0);
  await f.startHost(false);
  await waitFor(() => session.state.syncStatus === "ready" && session.state.tree[0]?.label === "Before reconnect");
  assert.equal(session.state.hello?.scope, "read");
  await assert.rejects(() => session.rpc("tui", "pane.send_text", { text: "read cannot write" }), /act|read|access|scope/i);
  assert.equal(f.methods.filter((m) => m === "pane.send_text").length, 0);

  // Bypass only the Session UI check in the fixture, not the Gate or host policy.
  session.disconnect();
  const readReplies: import("../src/lib/protocol/hv.ts").AdapterPayload[] = [];
  const readTransport = cloudOpener(read.device, { socket })(f.endpoint, null, {
    onStatus: () => {}, onHello: () => {}, onPayload: (payload) => readReplies.push(payload),
  });
  try {
    await waitFor(() => readTransport.status === "online");
    assert.ok(readTransport.send({ hv: 1, kind: "rpc", backend: "tui", method: "pane.send_text", id: "test-read-only" }));
    await waitFor(() => readReplies.length > 0);
    const reply = readReplies[0];
    assert.ok(reply.kind === "rpc.result" && reply.ok === false);
    assert.equal(reply.error.code, "act_required");
    assert.equal(f.methods.filter((m) => m === "pane.send_text").length, 0);
  } finally {
    readTransport.close();
  }

  const denied = await pair("act", true);
  assert.equal(denied.device, null);
  assert.match(JSON.stringify(denied.state), /denied by the host/);
  const host = await f.startHost(true);
  const act = await pair("act", true);
  assert.ok(act.device);
  connect(act.device);
  await waitFor(() => session.canAct);

  // Drop with one in-flight write. A buffered host event and presence are not app state.
  const pending = assert.rejects(session.rpc("tui", "pane.send_text", { text: "only to synthetic fixture" }), /disconnected|unknown/i);
  await waitFor(() => f.methods.filter((m) => m === "pane.send_text").length === 1);
  const before = socketsSincePair.length;
  socketsSincePair.at(-1)?.terminate();
  await waitFor(() => session.state.status === "reconnecting");
  await pending;
  f.setSnapshot("Authoritative after reconnect");
  host.send(act.device.id, { hv: 1, kind: "event", backend: "tui", type: "old-tail-test" });
  f.releaseWriteReplies();
  await waitFor(() => session.state.syncStatus === "ready" && session.state.tree[0]?.label === "Authoritative after reconnect");
  assert.ok(socketsSincePair.length > before);
  assert.equal(deviceHellos.at(-1)?.resumed, true);
  assert.ok(wire.some((m) => m.t === "hello" && m.resume && m.authenticatesAsDevice && !m.hasOwner));
  assert.match(session.state.detail ?? "", /stream resumed/);
  assert.equal(session.state.events.some((e) => e.type === "old-tail-test"), false);
  assert.equal(f.methods.filter((m) => m === "pane.send_text").length, 1);

  // Force a real bounded-ring gap, then prove it still reads the new snapshot.
  f.setSnapshot("Authoritative despite resume gap");
  socketsSincePair.at(-1)?.terminate();
  await waitFor(() => session.state.status === "reconnecting");
  for (const byte of ["x", "y"]) {
    host.send(act.device.id, { hv: 1, kind: "event", backend: "tui", type: "old-tail-test", data: byte.repeat(150_000) });
  }
  await waitFor(() => session.state.syncStatus === "ready" && session.state.tree[0]?.label === "Authoritative despite resume gap");
  assert.match(session.state.detail ?? "", /resume gap/);
  assert.equal(session.state.events.some((e) => e.type === "old-tail-test"), false);

  // Kick an active act device down to read without silently keeping act or reusing its cursor.
  await f.withdrawAct(act.device.id);
  await waitFor(() => session.state.status === "online" && session.state.hello?.scope === "read" && session.state.syncStatus === "ready");
  assert.equal(session.canAct, false);
  assert.equal(deviceHellos.at(-1)?.resumed, false);

  f.stopHost();
  await waitFor(() => session.state.detail?.includes("waiting for the host") ?? false);
  f.setSnapshot("Authoritative after host returns");
  await f.startHost(false);
  await waitFor(() => session.state.syncStatus === "ready" && session.state.tree[0]?.label === "Authoritative after host returns");
  await f.revoke(act.device.id);
  await waitFor(() => session.state.status === "offline");
  assert.match(session.state.detail ?? "", /revoked/);
  assert.equal(invalidated, 1);
  assert.equal(session.state.hello, null);
  assert.ok(!f.ownerLeaked(JSON.stringify({ traces, poses, state: session.state, wire })));
});

test("a maximum-size hc burst arrives intact across the real Gate and can reopen on the same socket", { timeout: 10_000 }, async (t) => {
  const f = await localCloud();
  const session = new Session();
  let connections = 0;
  const socket = (url: string) => {
    const ws = new WS(url, { maxPayload: MAX_FRAME_BYTES });
    ws.on("error", () => {});
    return ws as unknown as WebSocket;
  };
  let state: PairState | undefined;
  const pair = createCloudPairing(f.endpoint, (next) => { state = next; }, { socket });
  t.after(async () => { pair.close(); session.disconnect(); await f.close(); });
  const terminalId = 'terminal界"\\';
  const hc = new FakeBackend("hc");
  hc.rpcResult = { terminals: [{ address: terminalId }] };
  await f.startHost(false, new HerdviewCore({ backends: [hc] }));
  f.loadOwner(pair);
  await waitFor(() => state?.stage === "choose");
  pair.pair(f.roomId, "hc fixture", "read");
  await waitFor(() => state?.stage === "paired");
  const device = pair.takeDevice();
  assert.ok(device);
  session.connect(f.endpoint, null, cloudOpener(device, { socket: (url) => { connections++; return socket(url); } }));
  await waitFor(() => session.state.syncStatus === "ready");
  assert.equal(session.state.hello?.attachStreamIds, true);
  const terminal = session.terminal(`hc:${terminalId}`)!;
  const bytes = Buffer.alloc(192 * 1024, 0xcf);
  for (let round = 1; round <= 2; round++) {
    const chunks: Buffer[] = [];
    const controller = session.attach(terminal, {
      onChunk(seq, chunk) { chunks.push(Buffer.from(chunk)); controller.ack(seq); },
      onEnd: assert.fail,
    });
    await waitFor(() => hc.attachOpens.length === round);
    hc.streamOf(device.id, terminalId)!.push(bytes);
    await waitFor(() => hc.credits.reduce((sum, entry) => sum + entry.bytes, 0) === round * bytes.length);
    assert.deepEqual(Buffer.concat(chunks), bytes);
    controller.close();
  }
  assert.equal(connections, 1);
  assert.equal(session.state.status, "online");
});

test("Đợt 5: a Gate with a live host sends its roster again when another room of the account comes or goes — the fleet reads it on the socket it already holds", { timeout: 20_000 }, async (t) => {
  const f = await localCloud();
  await f.addRoom("Other TUI");
  const session = new Session();
  const sockets: WS[] = [];
  const flows: ReturnType<typeof createCloudPairing>[] = [];
  /** One line per roster this page read, newest last: "Other TUI:off Synthetic TUI:off". */
  const rosters: string[] = [];
  const pushes: Record<string, unknown>[] = [];
  t.after(async () => {
    session.disconnect();
    for (const flow of flows) flow.close();
    for (const ws of sockets) ws.terminate();
    await f.close();
  });
  const socket = (url: string) => {
    assert.equal(url, f.endpoint);
    const ws = new WS(url);
    ws.on("error", () => {});
    sockets.push(ws);
    return ws as unknown as WebSocket;
  };
  let current: PairState | undefined;
  const flow = createCloudPairing(f.endpoint, (state) => { current = state; }, { socket });
  flows.push(flow);
  f.loadOwner(flow);
  await waitFor(() => current?.stage === "choose");
  const listed = current?.stage === "choose" ? current.rooms : [];
  assert.deepEqual(listed.map((room) => room.name).sort(), ["Other TUI", "Synthetic TUI"], "the pairing list names both rooms of the account");
  flow.pair(f.roomId, "Browser fixture", "read");
  await waitFor(() => current?.stage === "paired" || current?.stage === "error");
  assert.equal(current?.stage, "paired");
  const device = flow.takeDevice();
  assert.ok(device);
  /** The sockets the roster pushes arrived on: one, the fleet's own — nothing was opened to read them. */
  const pushSockets = new Set<WS>();
  const fleetSockets = new Set<WS>();
  session.connect(f.endpoint, null, cloudOpener(device, {
    socket: (url) => {
      const ws = socket(url) as unknown as WS;
      fleetSockets.add(ws);
      ws.on("message", (data) => { const msg = decode(String(data)); if (msg?.t === "roster") { pushes.push(msg); pushSockets.add(ws); } });
      return ws as unknown as WebSocket;
    },
    onRoster: (hosts) => rosters.push(hosts.map((host) => `${host.name}:${host.online ? "on" : "off"}`).sort().join(" ")),
  }));
  // Neither room has a host yet: the hello's roster says so, and the line waits for its own host.
  await waitFor(() => rosters.length >= 1);
  assert.equal(rosters[0], "Other TUI:off Synthetic TUI:off", "the hello's roster lists both rooms, neither online");
  assert.equal(session.state.status, "reconnecting");
  await f.startHost(true, undefined, "Other TUI");
  await waitFor(() => rosters.includes("Other TUI:on Synthetic TUI:off"));
  assert.equal(session.state.status, "reconnecting", "the other room's host is not this device's: its own line still waits");
  await f.startHost(true, undefined, "Synthetic TUI");
  await waitFor(() => rosters.includes("Other TUI:on Synthetic TUI:on"));
  await waitFor(() => session.state.status === "online");
  f.stopHost();
  await waitFor(() => rosters.at(-1) === "Other TUI:off Synthetic TUI:off");
  assert.ok(pushes.length >= 4, `each edge is one message on the socket this page already holds (${pushes.length})`);
  assert.deepEqual(Object.keys(pushes[0]!).sort(), ["agents", "t", "v"], "a roster is a plain snapshot: no seq, nothing to resume");
  assert.equal(pushSockets.size, 1, "every roster came on one socket — the fleet's own; nothing was opened to read it");
  assert.equal(fleetSockets.has([...pushSockets][0]!), true, "the socket the pushes came on is the fleet's own");
});
