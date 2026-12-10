// Roster host từ herdgate: rosterOf (thuần) và probeGate qua một socket giả (không mạng thật).
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { encode } from "../src/lib/protocol/envelope.ts";
import { CloudDevice } from "../src/lib/client/cloudCredentials.ts";
import { probeGate, rosterOf } from "../src/lib/client/gateRoster.ts";

const GATE = "ws://127.0.0.1:7777/v1/device/ws";
const SECRET = "synthetic-device-value";

class FakeSocket {
  readyState = 0;
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onclose: ((e: Pick<CloseEvent, "code" | "reason">) => void) | null = null;
  onerror: (() => void) | null = null;
  sent: Record<string, unknown>[] = [];
  send(text: string) { this.sent.push(JSON.parse(text)); }
  open() { this.readyState = 1; this.onopen?.(); }
  close() { this.readyState = 3; this.closed = true; }
  reply(msg: Record<string, unknown>) { this.onmessage?.({ data: encode(msg) } as MessageEvent); }
}

function fixture() {
  const sockets: FakeSocket[] = [];
  const socket = (url: string) => {
    assert.equal(url, GATE);
    const ws = new FakeSocket();
    sockets.push(ws);
    return ws as unknown as WebSocket;
  };
  const device = new CloudDevice(GATE, { id: "dev-1", roomId: "r1", name: "Browser", scope: "act" }, SECRET);
  return { sockets, socket, device };
}

describe("rosterOf", () => {
  test("one entry per room, named by the host; an empty name falls back to the room id", () => {
    const hosts = rosterOf(GATE, [
      { roomId: "r1", name: "home-tui", online: true, scope: "act" },
      { roomId: "r2", name: "  ", online: false, scope: null },
      { roomId: "r1", name: "dup", online: false, scope: null },
    ]);
    assert.deepEqual(hosts.map((h) => [h.roomId, h.name, h.online]), [["r1", "home-tui", true], ["r2", "r2", false]]);
    assert.equal(hosts[0]!.gateHost, "127.0.0.1:7777");
  });
});

describe("probeGate", () => {
  test("reads every host of the account from the device hello, then closes", async () => {
    const f = fixture();
    const pending = probeGate(f.device, { socket: f.socket, now: () => 42 });
    const ws = f.sockets[0]!;
    ws.open();
    assert.equal(ws.sent[0]!.t, "hello");
    assert.equal(ws.sent[0]!.device, "dev-1");
    ws.reply({ t: "hello", session: "s", resumed: false, device: { id: "dev-1", roomId: "r1", name: "Browser", scope: "act" },
      agents: [{ roomId: "r1", name: "home-tui", online: true, scope: "act" }, { roomId: "r2", name: "laptop-tui", online: false, scope: null }] });
    const result = await pending;
    assert.equal(result.ok, true);
    assert.ok(result.ok);
    assert.equal(result.at, 42);
    assert.deepEqual(result.hosts.map((h) => `${h.name}:${h.online}`), ["home-tui:true", "laptop-tui:false"]);
    assert.equal(ws.closed, true);
  });

  test("a refused device is a failed probe, never an empty roster", async () => {
    const f = fixture();
    const pending = probeGate(f.device, { socket: f.socket });
    f.sockets[0]!.open();
    f.sockets[0]!.reply({ t: "error", code: "unknown-device", message: "gone" });
    const result = await pending;
    assert.equal(result.ok, false);
    assert.ok(!result.ok);
    assert.match(result.error, /unknown-device/);
    assert.equal(f.sockets[0]!.closed, true);
  });

  test("a Gate that never answers times out", async () => {
    const f = fixture();
    const result = await probeGate(f.device, { socket: f.socket, timeoutMs: 10 });
    assert.equal(result.ok, false);
    assert.ok(!result.ok);
    assert.match(result.error, /did not answer/);
    assert.equal(f.sockets[0]!.closed, true);
  });

  test("the secret never appears in a result", async () => {
    const f = fixture();
    const pending = probeGate(f.device, { socket: f.socket });
    f.sockets[0]!.open();
    f.sockets[0]!.onclose?.({ code: 1006, reason: "" });
    const result = await pending;
    assert.ok(!JSON.stringify(result).includes(SECRET));
  });
});
