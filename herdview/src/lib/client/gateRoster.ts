/*
 * Roster host từ herdgate (blueprint §13.9, đợt 4c). Một máy trên màn Machines là một host đã đăng ký
 * với Gate, không phải "Herdr TUI qua bridge": Herdr TUI và herdr-core là backend bên trong host,
 * bridge local chỉ là một đường kết nối.
 *
 * Gate trả roster trong `hello` của device: `agents[]` = mọi host (room) của tài khoản, kèm online
 * và scope của chính device ở room của nó (src/cloud/gateway.ts). Vì vậy mỗi Gate chỉ cần dò một lần
 * bằng một device đã lưu: mở socket, gửi hello, đọc `agents`, đóng. Không xin hv hello, không attach,
 * không giữ secret ngoài `CloudDevice.authenticate`.
 *
 * Ví dụ: gate wss://gate.example/v1/device/ws, hello.agents =
 *   [{ roomId: "r1", name: "home-tui", online: true }, { roomId: "r2", name: "laptop-tui", online: false }]
 *   → rosterOf(gate, rooms) = 2 mục; mục r2 offline dù trình duyệt này có hay không device ở r2.
 */
import { HELLO_TIMEOUT_MS } from "../protocol/envelope.ts";
import type { CloudDevice } from "./cloudCredentials.ts";
import { browserSocket, closeSocket, gateHello, receive, type GateRoom, type SocketFactory } from "./cloudProtocol.ts";
import { gateHostOf } from "./cloudHosts.ts";

/** Một host Gate báo, như màn Machines dùng. */
export interface GateHostEntry {
  gate: string;
  gateHost: string;
  roomId: string;
  /** Tên host đặt khi đăng ký (`herdgate` host name); rỗng thì dùng roomId. */
  name: string;
  /** Host đang nối với Gate lúc dò. */
  online: boolean;
}

/** Kết quả dò một Gate: roster, hoặc lý do không đọc được (không bao giờ đoán host). */
export type GateProbe =
  | { gate: string; ok: true; at: number; hosts: GateHostEntry[] }
  | { gate: string; ok: false; at: number; error: string };

export function rosterOf(gate: string, rooms: readonly GateRoom[]): GateHostEntry[] {
  const gateHost = gateHostOf(gate);
  const seen = new Set<string>();
  const hosts: GateHostEntry[] = [];
  for (const room of rooms) {
    if (seen.has(room.roomId)) continue;
    seen.add(room.roomId);
    hosts.push({ gate, gateHost, roomId: room.roomId, name: room.name.trim() || room.roomId, online: room.online });
  }
  return hosts;
}

/** Mã đóng/lỗi mà Gate dùng khi device không còn hợp lệ: không thử lại bằng device này. */
const REFUSED = new Set(["not-paired", "unknown-device"]);

export class GateProbeError extends Error {
  /** true khi Gate từ chối chính device (đã bị thu hồi); false khi chỉ là mạng/timeout. */
  readonly refused: boolean;
  constructor(message: string, refused = false) {
    super(message);
    this.name = "GateProbeError";
    this.refused = refused;
  }
}

/**
 * Mở một kết nối ngắn bằng `device`, đọc roster trong hello rồi đóng. Không bao giờ treo: hết
 * `timeoutMs` là từ chối. Socket luôn được đóng, kể cả khi lỗi.
 */
export function probeGateRoster(device: CloudDevice, options: { socket?: SocketFactory; timeoutMs?: number } = {}): Promise<GateRoom[]> {
  return new Promise<GateRoom[]>((resolve, reject) => {
    let ws: WebSocket;
    try {
      ws = (options.socket ?? browserSocket)(device.gate);
    } catch (error) {
      reject(new GateProbeError(`Could not open the Gate connection: ${(error as Error).message}`));
      return;
    }
    let settled = false;
    const finish = (outcome: () => void): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      closeSocket(ws);
      outcome();
    };
    const timer = setTimeout(() => finish(() => reject(new GateProbeError("The Gate did not answer in time."))), options.timeoutMs ?? HELLO_TIMEOUT_MS);
    ws.onopen = () => {
      if (!device.authenticate(device.gate, ws)) finish(() => reject(new GateProbeError("Could not send the device hello.")));
    };
    ws.onerror = () => finish(() => reject(new GateProbeError("Could not reach the Gate.")));
    ws.onclose = (event) => finish(() => reject(new GateProbeError(`The Gate closed the connection (${event.code}).`, event.code === 4003)));
    ws.onmessage = (event) => {
      const msg = receive(event);
      if (!msg) return;
      if (msg.t === "error") {
        const code = typeof msg.code === "string" ? msg.code : "error";
        finish(() => reject(new GateProbeError(`The Gate refused this device (${code}).`, REFUSED.has(code))));
        return;
      }
      if (msg.t !== "hello") return;
      const hello = gateHello(msg);
      if (!hello) {
        finish(() => reject(new GateProbeError("The Gate sent a hello this page cannot read.")));
        return;
      }
      finish(() => resolve(hello.agents));
    };
  });
}

/** Dò một Gate và gói kết quả; không ném lỗi (lý do nằm trong `error`). */
export async function probeGate(device: CloudDevice, options: { socket?: SocketFactory; timeoutMs?: number; now?: () => number } = {}): Promise<GateProbe> {
  const now = options.now ?? Date.now;
  try {
    const rooms = await probeGateRoster(device, options);
    return { gate: device.gate, ok: true, at: now(), hosts: rosterOf(device.gate, rooms) };
  } catch (error) {
    return { gate: device.gate, ok: false, at: now(), error: error instanceof Error ? error.message : String(error) };
  }
}
