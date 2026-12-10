import { PAIR_ANSWER_MS } from "../../../../src/protocol/envelope.ts";
import { HELLO_TIMEOUT_MS, isScope, type Scope } from "../protocol/envelope.ts";
import { CloudDevice } from "./cloudCredentials.ts";
import { browserSocket, closeSocket, gateDevice, gateEndpoint, gateHello, nonempty, receive, sendEnvelope, type GateRoom, type SocketFactory } from "./cloudProtocol.ts";

export type PairState =
  | { stage: "connecting" | "paired" }
  | { stage: "choose" | "waiting"; rooms: GateRoom[] }
  | { stage: "error"; message: string };

export function createCloudPairing(input: string, onState: (state: PairState) => void, options: {
  socket?: SocketFactory;
  helloMs?: number;
  chooseMs?: number;
  pairMs?: number;
} = {}) {
  const gate = gateEndpoint(input);
  let owner: string | null = null;
  let socket: WebSocket | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let rooms: GateRoom[] = [];
  let request: { roomId: string; scope: Scope; name: string } | null = null;
  let paired: CloudDevice | null = null;
  let phase: "idle" | "connecting" | "choose" | "waiting" | "done" = "idle";

  const finish = () => {
    clearTimeout(timer);
    const ws = socket;
    socket = null;
    owner = null;
    rooms = [];
    request = null;
    phase = "done";
    if (ws) closeSocket(ws);
  };
  const fail = (message: string) => { finish(); onState({ stage: "error", message }); };

  return {
    start(accountToken: string): void {
      if (phase !== "idle") return;
      owner = accountToken.trim();
      accountToken = "";
      if (!owner) return fail("Enter the Gate account token to pair a new device.");
      phase = "connecting";
      let ws: WebSocket;
      try { ws = (options.socket ?? browserSocket)(gate); }
      catch { return fail("Could not open the Gate connection."); }
      socket = ws;
      timer = setTimeout(() => fail("The Gate did not answer the owner hello."), options.helloMs ?? HELLO_TIMEOUT_MS);
      ws.onopen = () => {
        if (socket !== ws || owner === null) return;
        if (!sendEnvelope(ws, { t: "hello", accountToken: owner })) fail("Could not send the owner hello.");
      };
      ws.onclose = ({ code, reason }) => {
        if (socket !== ws) return;
        fail((code === 4001 && reason === "unknown account token") || code === 4003
          ? "The Gate rejected the account token. Check it and try again."
          : "The pairing connection closed. Start again to pair a device.");
      };
      ws.onmessage = (event) => {
        if (socket !== ws) return;
        const msg = receive(event);
        if (!msg) return;
        if (msg.t === "error") {
          return fail(msg.code === "no-such-room" ? "This room is no longer available. Load the host list again."
            : "The Gate refused pairing. Check the Gate and try again.");
        }
        if (phase === "connecting" && msg.t === "hello") {
          const hello = gateHello(msg);
          if (!hello || hello.device !== null) return fail("The Gate did not send an owner hello.");
          // Never expose raw envelope fields or an echoed token in a room label.
          const secret = owner!;
          owner = null;
          rooms = hello.agents.flatMap((room) => room.roomId.includes(secret) ? [] : [{
            ...room, name: room.name.includes(secret) ? "Unnamed host" : room.name,
          }]);
          clearTimeout(timer);
          // This socket still has owner authority even though the token is gone.
          timer = setTimeout(() => fail("Pairing expired. Load the host list again."), options.chooseMs ?? 5 * 60_000);
          phase = "choose";
          onState({ stage: "choose", rooms });
          return;
        }
        if (phase !== "waiting" || !request) return;
        if (msg.t === "pair.denied") {
          return fail(msg.reason === "host did not answer" ? "Host approval timed out."
            : msg.reason === "host offline" || msg.reason === "host disconnected; try Pair again once it is online"
              ? "The host went offline before approving pairing."
              : msg.reason === "host reconnected; try Pair again" ? "The host reconnected before approving pairing."
              : "Act pairing was denied by the host. Pair with read access or ask the host owner to allow act.");
        }
        if (msg.t === "pair.granted") {
          const device = gateDevice(msg.device);
          if (!device || device.roomId !== request.roomId || device.scope !== request.scope || !nonempty(msg.deviceSecret)) {
            return fail("The Gate did not return a valid device grant. Pair again.");
          }
          paired = new CloudDevice(gate, { ...device, name: request.name, roomName: rooms.find((room) => room.roomId === device.roomId)?.name ?? "" }, msg.deviceSecret);
          finish(); // The owner connection is never used for adapter traffic.
          onState({ stage: "paired" });
        }
      };
      onState({ stage: "connecting" });
    },
    pair(roomId: string, label: string, scope: Scope = "read"): void {
      // The real owner-only hello is a snapshot. The owner socket is not a recipient of room presence.
      const ws = socket;
      const room = rooms.find((r) => r.roomId === roomId);
      if (!ws || phase !== "choose" || !room || !isScope(scope) || (scope === "act" && !room.online)) return;
      const name = label.trim().slice(0, 64);
      if (!name || /[\u0000-\u001f\u007f]/.test(name)) return;
      request = { roomId, name, scope };
      phase = "waiting";
      clearTimeout(timer);
      timer = setTimeout(() => fail("The Gate did not return a pairing decision in time."), options.pairMs ?? PAIR_ANSWER_MS + 5_000);
      if (!sendEnvelope(ws, { t: "pair.begin", ...request })) return fail("Could not send the pairing request.");
      onState({ stage: "waiting", rooms });
    },
    takeDevice(): CloudDevice | null {
      const device = paired;
      paired = null;
      return device;
    },
    close(): void {
      finish();
      paired?.discard();
      paired = null;
    },
  };
}
