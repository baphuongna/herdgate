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
 * One shape table for every inbound frame (gate-data-plane #07 — the Rust argument, "the wire is
 * validated by construction", bought in TypeScript). `decode()` is the syntactic step; `checkFrame`
 * is the shape: for the `t` a socket kind accepts, the fields it must carry and the longest a string
 * may be. It never looks at meaning (who owns the room, whether the key is right) — the handlers keep
 * that. A `t` that is not on the socket's list, a missing or mistyped required field, or a string over
 * its cap is `bad-message`, naming `t.field`.
 */
export type SocketKind = "agent" | "bridge" | "device";
export interface FieldShape {
  /** `bytes`: a Buffer/Uint8Array of at most `maxBytes` (a decoded binary frame's payload — never JSON). */
  type: "string" | "number" | "boolean" | "object" | "array" | "bytes";
  optional?: boolean;
  /** Longest string accepted (UTF-16 units, as `String.prototype.length`). */
  maxLen?: number;
  /** Shortest string accepted (an id is never empty). */
  minLen?: number;
  /** Longest `bytes` accepted. */
  maxBytes?: number;
}
export interface FrameShape {
  fields: Record<string, FieldShape>;
}

/** Caps the handlers already enforced by hand, now in one place. */
export const SSH_DATA_B64_MAX = 400_000; // base64 characters of one ssh.data (300 000 raw bytes)
/** Raw bytes of one binary `ssh.data` on the agent leg (ticket 06): 192 KiB is the largest block the text
 *  path could carry whole — 262 144 characters of base64, the agent socket's 256 KiB cap minus the envelope. */
export const SSH_DATA_BYTES_MAX = 192 * 1024;
export const SSH_CMD_MAX = 16 * 1024;
export const SID_MAX = 64;
export const CH_MAX = 64;
export const ATTACHMENT_ID_MAX = 64;
export const ATTACHMENT_NAME_MAX = 255;
export const ATTACHMENT_BLOCK_B64_MAX = 96 * 1024; // a 64 KiB block is ~87 KB of base64
export const ATTACHMENT_DATA_B64_MAX = Math.ceil((4 * 1024 * 1024) / 3) * 4; // the 4 MiB cap, in base64

const S = (maxLen = 4096, optional = false): FieldShape => ({ type: "string", maxLen, optional });
/** An id: a non-empty string of at most `maxLen`. */
const I = (maxLen = 128): FieldShape => ({ type: "string", minLen: 1, maxLen });
const N = (optional = false): FieldShape => ({ type: "number", optional });
const B = (optional = true): FieldShape => ({ type: "boolean", optional });
const O = (optional = false): FieldShape => ({ type: "object", optional });
const BY = (maxBytes: number): FieldShape => ({ type: "bytes", optional: true, maxBytes });

/** What each socket kind accepts. The hello flows are lenient on purpose: their own checks stay. */
export const FRAME_SHAPES: Readonly<Record<SocketKind, Readonly<Record<string, FrameShape>>>> = Object.freeze({
  agent: Object.freeze({
    hello: { fields: { roomToken: I(512), info: O(true), binary: B() } },
    frame: { fields: { device: I(128), payload: O() } },
    "pair.response": { fields: { requestId: I(128), ok: B() } },
    presence: { fields: { online: B(false) } },
    wake: { fields: { device: I(128), note: S(64 * 1024, true) } },
    ping: { fields: { n: N(true) } },
  }),
  bridge: Object.freeze({
    hello: { fields: { bridgeToken: I(512), advertise: O(true), binary: B() } },
    "bridge.open": { fields: { sid: I(SID_MAX) } },
    "bridge.data": { fields: { sid: I(SID_MAX), b64: S(SSH_DATA_B64_MAX) } },
    "bridge.close": { fields: { sid: I(SID_MAX) } },
    ping: { fields: { n: N(true) } },
  }),
  device: Object.freeze({
    hello: { fields: { name: S(4096, true), accountToken: S(4096, true), device: S(4096, true), deviceSecret: S(4096, true), kid: S(4096, true), pub: S(4096, true), resume: O(true) } },
    "hello.prove": { fields: { challengeId: I(4096), sig: I(4096) } },
    "pair.begin": { fields: { roomId: I(128), name: S(64 * 1024, true), scope: I(16) } },
    "pair.propose": { fields: { roomId: I(128), name: S(4096, true), scope: I(16) } },
    "pair.approve": { fields: { offerId: I(128), code: I(64), kid: I(128), sig: I(4096) } },
    "pair.deny": { fields: { offerId: I(128) } },
    "key.challenge": { fields: { kid: I(128) } },
    "key.add": { fields: { challengeId: I(128), key: O(true), name: S(64 * 1024, true), sig: I(4096) } },
    "key.remove": { fields: { kid: I(128) } },
    "secret.drop": { fields: {} },
    ping: { fields: { n: N(true) } },
    frame: { fields: { payload: O() } },
  }),
});

/**
 * The `frame.payload.op` shapes the data plane acts on — the sshd and the plugin check these where
 * the payload lands, so an oversized `ssh.data` can be *answered* (`ssh.error`), not dropped.
 */
export const PAYLOAD_SHAPES: Readonly<Record<string, FrameShape>> = Object.freeze({
  "ssh.open": { fields: { ch: I(CH_MAX), cmd: S(SSH_CMD_MAX), scope: S(16, true) } },
  "ssh.data": { fields: { ch: I(CH_MAX), b64: S(SSH_DATA_B64_MAX, true), bytes: BY(SSH_DATA_BYTES_MAX), stderr: B() } },
  "ssh.eof": { fields: { ch: I(CH_MAX) } },
  "ssh.close": { fields: { ch: I(CH_MAX) } },
  "ssh.closed": { fields: { ch: I(CH_MAX), code: N(true) } },
  "ssh.flow": { fields: { ch: I(CH_MAX), paused: B(false) } },
  "ssh.granted": { fields: { ch: I(CH_MAX), scope: S(16, true) } },
  "ssh.denied": { fields: { ch: I(CH_MAX), reason: S(64 * 1024, true) } },
  "attachment.upload": { fields: { name: S(ATTACHMENT_NAME_MAX), dataBase64: S(ATTACHMENT_DATA_B64_MAX) } },
  "attachment.begin": { fields: { id: I(ATTACHMENT_ID_MAX), name: S(ATTACHMENT_NAME_MAX), size: N() } },
  "attachment.chunk": { fields: { id: I(ATTACHMENT_ID_MAX), seq: N(), dataBase64: S(ATTACHMENT_BLOCK_B64_MAX) } },
  "attachment.commit": { fields: { id: I(ATTACHMENT_ID_MAX) } },
  "attachment.abort": { fields: { id: I(ATTACHMENT_ID_MAX) } },
  "attachment.list": { fields: {} },
});

/** `t.field` when `obj` does not fit `shape`, else null. */
export function checkShape(obj: unknown, shape: FrameShape): string | null {
  if (typeof obj !== "object" || obj === null) return "payload";
  const rec = obj as Record<string, unknown>;
  for (const [name, want] of Object.entries(shape.fields)) {
    const v = rec[name];
    if (v === undefined || v === null) {
      if (!want.optional) return name;
      continue;
    }
    if (want.type === "string") {
      if (typeof v !== "string") return name;
      if (want.maxLen !== undefined && v.length > want.maxLen) return name;
      if (want.minLen !== undefined && v.length < want.minLen) return name;
    } else if (want.type === "bytes") {
      if (!Buffer.isBuffer(v) && !(v instanceof Uint8Array)) return name;
      if (want.maxBytes !== undefined && v.byteLength > want.maxBytes) return name;
    } else if (want.type === "number") {
      if (typeof v !== "number" || !Number.isFinite(v)) return name;
    } else if (want.type === "boolean") {
      if (typeof v !== "boolean") return name;
    } else if (want.type === "object") {
      if (typeof v !== "object" || v === null || Array.isArray(v)) return name;
    } else if (want.type === "array") {
      if (!Array.isArray(v)) return name;
    }
  }
  return null;
}

/** `t` not on this socket's list, or `t.field` that does not fit; null when the shape is fine. */
export function checkFrame(env: Envelope, kind: SocketKind): string | null {
  const shape = FRAME_SHAPES[kind][env.t];
  if (!shape) return env.t;
  const field = checkShape(env, shape);
  return field ? `${env.t}.${field}` : null;
}

/** `op` not in the table, or `op.field` that does not fit; null when the shape is fine. */
export function checkPayload(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) return "payload";
  const op = (payload as { op?: unknown }).op;
  if (typeof op !== "string") return "payload.op";
  const shape = PAYLOAD_SHAPES[op];
  if (!shape) return null; // a control op: the plugin's own dispatch decides
  const field = checkShape(payload, shape);
  if (field) return `${op}.${field}`;
  // A `ssh.data` carries its bytes one way — base64 in the text envelope, or raw in a binary frame (06).
  if (op === "ssh.data") {
    const p = payload as { b64?: unknown; bytes?: unknown };
    if ((p.b64 === undefined) === (p.bytes === undefined)) return "ssh.data.b64";
  }
  return null;
}

/**
 * `ssh.data` on the agent leg, binary (gate-data-plane #06). Once both `hello`s said `binary: true`
 * (`HERDGATE_AGENT_BINARY=off` on either side refuses), a `frame` whose payload is an `ssh.data` rides
 * `[2 bytes LE: header length n][n bytes: the envelope as JSON, without b64][the bytes]`; the receiver
 * gets the same envelope with `payload.bytes` set to a Buffer. Every other message stays text, and a
 * text `ssh.data` on a binary socket is still accepted (a peer of another version). Zero dependencies,
 * so the publisher (`plugin/server/agent-binary.mjs`) carries a copy that `test/agent-binary-frames.test.ts`
 * checks against this one.
 */
export const AGENT_BINARY_HEADER_MAX = 64 * 1024;
export const AGENT_BINARY_VERSION = 1;

/** `HERDGATE_AGENT_BINARY` not `off`. Read per call, so a test can flip it. */
export function agentBinaryEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.HERDGATE_AGENT_BINARY !== "off";
}

/** `frame` minus the bytes, as the sender's envelope: `{ v, t: "frame", device, payload: { op, ch, … } }`. */
export function binaryFrameHeader(device: string, payload: Record<string, unknown>): Record<string, unknown> {
  const { b64: _b64, bytes: _bytes, ...rest } = payload;
  return { v: PROTOCOL_VERSION, t: "frame", device, payload: rest };
}

/** The bytes an `ssh.data` payload carries, whichever way (`bytes` raw, or `b64` decoded); null for neither. */
export function sshDataBytes(payload: Record<string, unknown>): Buffer | null {
  if (Buffer.isBuffer(payload.bytes) || payload.bytes instanceof Uint8Array) return Buffer.isBuffer(payload.bytes) ? payload.bytes : Buffer.from(payload.bytes as Uint8Array);
  if (typeof payload.b64 === "string") return Buffer.from(payload.b64, "base64");
  return null;
}

/** The wire frame for `header` (a text envelope) followed by `bytes`; null for a header that does not fit. */
export function encodeAgentBinary(header: Record<string, unknown>, bytes: Buffer | Uint8Array): Buffer | null {
  const json = Buffer.from(JSON.stringify(header), "utf8");
  if (json.length > AGENT_BINARY_HEADER_MAX) return null;
  const out = Buffer.alloc(2 + json.length + bytes.byteLength);
  out.writeUInt16LE(json.length, 0);
  json.copy(out, 2);
  Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).copy(out, 2 + json.length);
  return out;
}

/** A binary agent frame taken apart: the envelope and the bytes (a view into `frame`). Null when malformed. */
export function decodeAgentBinary(frame: Buffer | Uint8Array | ArrayBuffer): { header: Envelope & { payload: Record<string, unknown> }; bytes: Buffer } | null {
  // An ArrayBuffer (a browser-style WebSocket's `binaryType = "arraybuffer"`) or a view into one.
  const buf = Buffer.isBuffer(frame) ? frame : frame instanceof ArrayBuffer ? Buffer.from(frame) : Buffer.from(frame.buffer, frame.byteOffset, frame.byteLength);
  if (buf.length < 2) return null;
  const n = buf.readUInt16LE(0);
  if (n < 2 || n > AGENT_BINARY_HEADER_MAX || buf.length < 2 + n) return null;
  let header: unknown;
  try {
    header = JSON.parse(buf.subarray(2, 2 + n).toString("utf8"));
  } catch {
    return null;
  }
  if (typeof header !== "object" || header === null || Array.isArray(header)) return null;
  const h = header as Envelope & { payload?: unknown };
  if (h.v !== PROTOCOL_VERSION || h.t !== "frame" || typeof h.device !== "string" || typeof h.payload !== "object" || h.payload === null || Array.isArray(h.payload)) return null;
  return { header: { ...h, payload: h.payload as Record<string, unknown> }, bytes: buf.subarray(2 + n) };
}

/**
 * What a frame costs the stream byte bucket. The budget (16 MiB/s) was set when every byte was base64 in
 * JSON, so a binary frame is charged as the text it would have been — the budget means the same raw bytes
 * on both paths (ticket 06, target 4). The envelope's own ~96 bytes are included as before.
 */
export function streamCharge(textBytes: number, binaryRawBytes = 0): number {
  return binaryRawBytes > 0 ? Math.ceil((binaryRawBytes * 4) / 3) + 96 : textBytes;
}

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
