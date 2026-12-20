import { decode, encode, isScope, type Envelope, type Scope } from "../protocol/envelope.ts";
import { HV, LIMITS, isAdapterPayload, isBackend, type AdapterPayload, type Hello } from "../protocol/hv.ts";

const DEVICE_PATH = "/v1/device/ws";

/** Accept a hostname, an HTTPS origin, or an explicit WebSocket device endpoint. Never carry URL secrets. */
export function gateEndpoint(input: string): string {
  const invalid = "Enter a Gate hostname or its /v1/device/ws URL, without credentials, query or fragment.";
  const text = input.trim();
  if (!text || /[?#@\\\s]/.test(text)) throw new Error(invalid);
  let url: URL;
  try {
    url = new URL(/^[\w+.-]+:\/\//.test(text) ? text : `wss://${text}`);
  } catch {
    throw new Error(invalid);
  }
  if (url.protocol === "https:") url.protocol = "wss:";
  if (url.protocol !== "wss:" && !(url.protocol === "ws:" && /^ws:\/\//i.test(text) &&
    /^(?:localhost|127(?:\.\d{1,3}){3}|\[::1\])$/.test(url.hostname))) {
    throw new Error("Cloud Gate requires wss://. Explicit ws:// is allowed only for loopback fixtures.");
  }
  if (url.username || url.password || (url.pathname !== "/" && url.pathname !== DEVICE_PATH)) throw new Error(invalid);
  url.pathname = DEVICE_PATH;
  return url.href;
}

// The running gateway adds stream/seq and sometimes omits fields in the shared types.
export interface GateRoom { roomId: string; name: string; online: boolean; scope: Scope | null }
export interface GateDevice { id: string; name: string; scope: Scope; roomId: string }
export interface Cursor { room: string; gen: string; seq: number }
export interface GateHello {
  device: GateDevice | null;
  agents: GateRoom[];
  resumed: boolean;
  stream?: { gen: string; seq: number; gap: boolean };
}

type Rec = Record<string, unknown>;
export const record = (value: unknown): value is Rec => typeof value === "object" && value !== null && !Array.isArray(value);
export const nonempty = (value: unknown): value is string => typeof value === "string" && value.length > 0;
export const sequence = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

export function gateDevice(value: unknown): GateDevice | null {
  if (!record(value) || !nonempty(value.id) || !nonempty(value.roomId) || typeof value.name !== "string" || !isScope(value.scope)) return null;
  return { id: value.id, roomId: value.roomId, name: value.name, scope: value.scope };
}

/** The Gate's list of an account's rooms; an entry that is not shaped like a room is left out, never guessed. */
export function gateRooms(value: unknown): GateRoom[] {
  const agents: GateRoom[] = [];
  if (!Array.isArray(value)) return agents;
  for (const room of value as unknown[]) {
    if (!record(room) || !nonempty(room.roomId) || typeof room.name !== "string" || typeof room.online !== "boolean") continue;
    agents.push({ roomId: room.roomId, name: room.name, online: room.online, scope: isScope(room.scope) ? room.scope : null });
  }
  return agents;
}

/**
 * Đợt 5: the roster the Gate sends again while a device is connected (`{ t: "roster", agents }`): the
 * same list its hello carried, after any room of the account came, went, was created, renamed or
 * removed. Null for anything else, or for a list with no readable room (an empty roster is never sent).
 */
export function gateRoster(msg: Envelope): GateRoom[] | null {
  if (msg.t !== "roster" || !Array.isArray(msg.agents)) return null;
  const rooms = gateRooms(msg.agents);
  return rooms.length > 0 ? rooms : null;
}

export function gateHello(msg: Envelope): GateHello | null {
  if (msg.t !== "hello" || !nonempty(msg.session) || !Array.isArray(msg.agents)) return null;
  const device = gateDevice(msg.device);
  if (!device && msg.device !== null) return null;
  const agents = gateRooms(msg.agents);
  const s = msg.stream;
  const stream = record(s) && nonempty(s.gen) && sequence(s.seq) ? { gen: s.gen, seq: s.seq, gap: s.gap === true } : undefined;
  return { device, agents, resumed: msg.resumed === true, stream };
}

export function adapterHello(value: unknown): Hello | null {
  if (!record(value) || value.hv !== HV || value.kind !== "hello" || !isScope(value.scope) || !Array.isArray(value.backends)) return null;
  const limits = value.limits;
  if (!record(limits) || limits.frameBytes !== LIMITS.frameBytes || limits.msgPerS !== LIMITS.msgPerS || limits.burst !== LIMITS.burst) return null;
  const backends: Hello["backends"] = [];
  for (const b of value.backends as unknown[]) {
    if (!record(b) || !isBackend(b.backend) || typeof b.online !== "boolean" || backends.some((seen) => seen.backend === b.backend)) return null;
    // `nativeTerminal` is the adapter's own mark (the live terminal's socket and binary are both there).
    // Measured 05/12: dropping it here made every page paired through a Cloud Gate fall back to the
    // polled mirror (a clipped, 7 px grid) while the same host through the local bridge opened a native terminal.
    // `nativeTerminalOff` rides beside it (2026-12-20): the TUI backend's reason for having no native terminal, kept
    // when it is the one the protocol names and the backend is the one that gives it, so the pane can say what is
    // missing instead of "not available".
    backends.push({ backend: b.backend, online: b.online, ...(typeof b.detail === "string" ? { detail: b.detail } : {}), ...(b.nativeTerminal === true ? { nativeTerminal: true as const } : {}), ...(b.backend === "tui" && b.nativeTerminalOff === "no_herdr_bin" ? { nativeTerminalOff: "no_herdr_bin" as const } : {}) });
  }
  // `health` is checked field by field at the session's border (readHealthSamples); here it only needs to be a list.
  return { hv: HV, kind: "hello", scope: value.scope, backends, limits: LIMITS, ...(value.attachStreamIds === true ? { attachStreamIds: true } : {}), ...(value.attachReady === true ? { attachReady: true } : {}), ...(Array.isArray(value.health) ? { health: value.health as Hello["health"] } : {}) };
}

export function adapterPayload(value: unknown): AdapterPayload | null {
  if (!isAdapterPayload(value)) return null;
  switch (value.kind) {
    case "hello": return adapterHello(value);
    // O8 §3: the samples are checked at the session's border (readHealthSamples); here only the shape.
    case "health": return Array.isArray(value.samples) ? value : null;
    case "rpc.result": return nonempty(value.id) && (value.ok === true || (value.ok === false && record(value.error) &&
      nonempty(value.error.code) && (value.error.message === undefined || typeof value.error.message === "string"))) ? value : null;
    case "attach.data": return nonempty(value.terminal) && sequence(value.seq) && typeof value.chunk === "string" ? value : null;
    case "attach.ready": return nonempty(value.terminal) && nonempty(value.streamId) ? value : null;
    case "attach.end": return nonempty(value.terminal) && typeof value.reason === "string" ? value : null;
    case "attach.lease": return nonempty(value.terminal) && nonempty(value.streamId) && ["observe", "control", "denied"].includes(value.state as string) &&
      (value.reason === undefined || typeof value.reason === "string") ? value : null;
    case "error": return typeof value.message === "string" && (value.id === undefined || typeof value.id === "string") ? value : null;
    case "event": return isBackend(value.backend) && nonempty(value.type) && [value.terminal, value.pane, value.machine].every(
      (target) => target === undefined || typeof target === "string") ? value : null;
  }
}

export type SocketFactory = (url: string) => WebSocket;
export const browserSocket: SocketFactory = (url) => new WebSocket(url);
export const receive = (event: MessageEvent): Envelope | null => typeof event.data === "string" ? decode(event.data) : null;
export function sendEnvelope(ws: WebSocket, msg: Rec): boolean {
  if (ws.readyState !== 1) return false;
  try { ws.send(encode(msg)); return true; } catch { return false; }
}
export function closeSocket(ws: WebSocket): void {
  ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
  try { ws.close(); } catch { /* already gone */ }
}
