/**
 * The herdgate envelope: every WebSocket text frame on every leg is one JSON object
 * `{v, t, ...}`. `v` is the protocol version; a peer that receives another `v`
 * closes the socket. Messages are discriminated by the string `t`.
 *
 * Rule of the house: **payload fields are opaque.** The cloud routes them between
 * legs and never inspects, logs or persists them. This keeps the door open for
 * end-to-end encryption later (the payload becomes a ciphertext string and the
 * cloud does not change).
 */

export const PROTOCOL_VERSION = 1;

/** A frame larger than this (bytes, UTF-8) closes the socket (1009). */
export const MAX_FRAME_BYTES = 256 * 1024;

/** A socket that has not sent a valid `hello` by then is closed (4001). */
export const HELLO_TIMEOUT_MS = 10_000;

/**
 * How long a sink (a device, agent or bridge WebSocket, a local TCP socket) may make no progress
 * while the gate holds bytes for it, before the gate closes **that one** channel or tunnel with
 * 1013 `stalled`. Overridable with `HERDGATE_STALL_MS` (tests use seconds). Before gate-data-plane
 * #04 the gate terminated a socket for buffering over a mark — a phone crossing a dead spot lost
 * its session with no reason; now it is paused, and only a sink that stays silent for this long is
 * closed, with the reason on the wire and in the log (docs/specs/2026-12-20-gate-data-plane, D2).
 */
export const STALL_MS = 30_000;
/** A send that would push a socket's buffer past this waits instead (the source is paused). */
export const SEND_PAUSE_BYTES = 1024 * 1024;
/** … and goes out again once the buffer is under this. */
export const SEND_RESUME_BYTES = 256 * 1024;
/** The most one socket's held sends may add up to; past it the socket is closed `stalled` at once. */
export const HELD_MAX_BYTES = 4 * 1024 * 1024;

/**
 * Binary `bridge.data` frames on the bridge socket (gate-data-plane #05): after a `hello` in which both
 * sides said `binary: true`, the SSH bytes of a session ride one binary WebSocket frame each,
 * `[1 byte sid length n, 1..64][n bytes sid, UTF-8][payload]` — no JSON, no base64 (measured: +33% on
 * the wire and a 9–18 ms loop block per frame on the text path; `01-measurements.md` §1). Every other
 * message on the socket stays a text envelope. Zero dependencies, so the bridge file can carry a copy.
 */
export const BRIDGE_BINARY_SID_MAX = 64;

/** The binary frame for `sid`'s `payload`, or null for a sid that does not fit. */
export function encodeBridgeBinary(sid: string, payload: Buffer | Uint8Array): Buffer | null {
  const id = Buffer.from(sid, "utf8");
  if (id.length < 1 || id.length > BRIDGE_BINARY_SID_MAX) return null;
  return Buffer.concat([Buffer.from([id.length]), id, payload]);
}

/** A binary bridge frame taken apart; null when the header is malformed (the caller closes 1002). */
export function decodeBridgeBinary(frame: Buffer | Uint8Array): { sid: string; payload: Buffer } | null {
  if (frame.length < 2) return null;
  const n = frame[0];
  if (n < 1 || n > BRIDGE_BINARY_SID_MAX || frame.length < 1 + n) return null;
  const bytes = Buffer.isBuffer(frame) ? frame : Buffer.from(frame.buffer, frame.byteOffset, frame.byteLength);
  return { sid: bytes.subarray(1, 1 + n).toString("utf8"), payload: bytes.subarray(1 + n) };
}

/** `HERDGATE_STALL_MS` as a positive integer, else the default. Read once, at start. */
export function stallMsFromEnv(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.HERDGATE_STALL_MS);
  return Number.isSafeInteger(n) && n > 0 ? n : STALL_MS;
}

/** Message-rate ceiling per socket: sustained msgs/s and burst capacity. */
export const RATE_MSG_PER_S = 60;
export const RATE_BURST = 120;

/**
 * Bridged stream frames — a `frame` whose `payload.op` is `ssh.*`: the bytes of `herdr --remote`,
 * herdr-core and the Mobile adapter riding one agent socket — are budgeted by what they cost, not
 * one token each: a 64 KiB chunk of an image is not a `view` reply. Counted on the agent leg by
 * bytes (sustained and burst) on top of a generous message ceiling, so a stream of tiny frames is
 * still bounded. The gate names them in its agent `hello` (`limits.ssh`); a publisher paces itself
 * inside them. Before this, one 10 MiB image was ~160 "messages" in a third of a second and the
 * gate closed the whole publisher with 1008 `rate` (2026-12-01).
 */
export const RATE_SSH_MSG_PER_S = 600;
export const RATE_SSH_BURST = 1200;
export const RATE_SSH_BYTES_PER_S = 16 * 1024 * 1024;
export const RATE_SSH_BURST_BYTES = 64 * 1024 * 1024;

/** The four numbers of a stream budget, as the gate sends and a publisher applies them. */
export interface SshStreamLimits {
  msgPerS: number;
  msgBurst: number;
  bytesPerS: number;
  burstBytes: number;
}

/** What the gate enforces on an agent socket, and tells the publisher in `hello`. */
export const SSH_STREAM_LIMITS: Readonly<SshStreamLimits> = Object.freeze({
  msgPerS: RATE_SSH_MSG_PER_S,
  msgBurst: RATE_SSH_BURST,
  bytesPerS: RATE_SSH_BYTES_PER_S,
  burstBytes: RATE_SSH_BURST_BYTES,
});

/** A `frame` carrying a bridged stream op (`ssh.*`) — the frames `SSH_STREAM_LIMITS` is for. */
export function isSshFrame(msg: Envelope): boolean {
  if (msg.t !== "frame") return false;
  const payload = msg.payload;
  if (typeof payload !== "object" || payload === null) return false;
  const op = (payload as { op?: unknown }).op;
  return typeof op === "string" && op.startsWith("ssh.");
}

/** An agent pairing code lives this long (device-flow). */
export const AGENT_CODE_TTL_MS = 10 * 60_000;

/** A device pair request (approve-on-host) waits this long for the host. */
export const PAIR_ANSWER_MS = 60_000;

export type Scope = "read" | "act";

export interface Envelope {
  v: number;
  t: string;
  [k: string]: unknown;
}

export function encode(msg: Record<string, unknown>): string {
  return JSON.stringify({ v: PROTOCOL_VERSION, ...msg });
}

/** A syntactically valid envelope of this version, or `null`. */
export function decode(text: string): Envelope | null {
  let m: unknown;
  try {
    m = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof m !== "object" || m === null) return null;
  const e = m as Record<string, unknown>;
  if (e.v !== PROTOCOL_VERSION || typeof e.t !== "string" || e.t === "") return null;
  return e as Envelope;
}

export function isScope(v: unknown): v is Scope {
  return v === "read" || v === "act";
}
