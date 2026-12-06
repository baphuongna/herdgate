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
import { SampleRing, sampleOf } from "../protocol/health.ts";
import type { HealthSample } from "../protocol/hv.ts";
import type { CloudDevice } from "./cloudCredentials.ts";
import { browserSocket, closeSocket, gateHello, receive, type GateRoom, type SocketFactory } from "./cloudProtocol.ts";
import { gateHostOf } from "./cloudHosts.ts";

// O8 §1: what this browser measured of its own Gate hellos (`gate.hello`), by Gate. Browser samples
// are never sent anywhere; the live connection (cloudTransport.ts) and this probe file here alike.
const gateRing = new SampleRing();

/** File one Gate hello round trip in ms — a failure (no hello in time, closed, refused) included, as the contract counts it. */
export function recordGateHello(gate: string, ms: number, failed = false, at = Date.now()): void {
  gateRing.record(gate, ms, at, failed);
}

/** The `gate.hello` samples known at `now`, one per Gate, sorted by Gate. */
export function gateHealthSamples(now = Date.now()): HealthSample[] {
  const out: HealthSample[] = [];
  for (const gate of gateRing.keys()) {
    const sample = sampleOf({ source: "browser", subject: { gate }, probeKind: "gate.hello", ring: gateRing, key: gate, now });
    if (sample) out.push(sample);
  }
  return out;
}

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

/**
 * Đợt 5: roster của mỗi Gate, từ hello của chính fleet. Mỗi host cloud đang kết nối nhận `agents[]`
 * (mọi host của tài khoản, kèm online) trong hello của Gate; `cloudOpener` đăng nó vào đây nên
 * Machines có roster mà không mở socket thứ hai bằng cùng một device (socket đó làm Gate thay thế
 * kết nối đang sống của fleet). Chỉ Gate nào không có host đang sống mới cần dò riêng.
 */
export const rosterStore: {
  get(): readonly GateProbe[];
  subscribe(listener: () => void): () => void;
  /** Thay mục của Gate đó bằng `probe` (mới nhất trước). */
  publish(probe: GateProbe): void;
  /** Bỏ mục của Gate đó ( trình duyệt không còn device nào của Gate, không có host sống). */
  drop(gate: string): void;
} = (() => {
  let probes: readonly GateProbe[] = [];
  const listeners = new Set<() => void>();
  return {
    get: () => probes,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    publish(probe) {
      probes = [probe, ...probes.filter((item) => item.gate !== probe.gate)];
      for (const listener of listeners) listener();
    },
    drop(gate) {
      if (!probes.some((item) => item.gate === gate)) return;
      probes = probes.filter((item) => item.gate !== gate);
      for (const listener of listeners) listener();
    },
  };
})();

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
    const t0 = performance.now();
    try {
      ws = (options.socket ?? browserSocket)(device.gate);
    } catch (error) {
      reject(new GateProbeError(`Could not open the Gate connection: ${(error as Error).message}`));
      return;
    }
    let settled = false;
    const finish = (outcome: () => void, failed = true): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      closeSocket(ws);
      if (failed) recordGateHello(device.gate, performance.now() - t0, true);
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
        // The Gate answered; a refusal is not a failed hello round trip.
        finish(() => reject(new GateProbeError(`The Gate refused this device (${code}).`, REFUSED.has(code))), false);
        return;
      }
      if (msg.t !== "hello") return;
      const hello = gateHello(msg);
      if (!hello) {
        finish(() => reject(new GateProbeError("The Gate sent a hello this page cannot read.")), false);
        return;
      }
      finish(() => resolve(hello.agents), false);
      recordGateHello(device.gate, performance.now() - t0);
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
