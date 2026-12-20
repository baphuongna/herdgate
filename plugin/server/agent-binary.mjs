/**
 * Binary `ssh.data` on the agent leg (gate-data-plane #06) — the publisher's copy of the codec in
 * src/protocol/envelope.ts (`encodeAgentBinary` / `decodeAgentBinary`). A Herdr plugin ships this
 * directory alone, so the copy is deliberate; test/agent-binary-frames.test.ts rounds one side's
 * encoder through the other side's decoder.
 *
 * Once both `hello`s said `binary: true` (`HERDGATE_AGENT_BINARY=off` on either side refuses), a `frame`
 * whose payload is an `ssh.data` rides one binary WebSocket message:
 *
 *   [2 bytes LE: header length n][n bytes: the envelope as JSON, without b64][the raw bytes]
 *
 * The receiver gets the same envelope with `payload.bytes` set to the raw Buffer. Every other message
 * stays a text envelope, and a text `ssh.data` on a binary socket is still accepted (a gate of another
 * version, or the forced-off path).
 */

/** Raw bytes of one binary `ssh.data` — the largest block the text path carried whole. */
export const SSH_DATA_BYTES_MAX = 192 * 1024;
export const AGENT_BINARY_HEADER_MAX = 64 * 1024;

/** `HERDGATE_AGENT_BINARY` not `off`. */
export function agentBinaryEnabled(env = process.env) {
  return env.HERDGATE_AGENT_BINARY !== "off";
}

/** `frame` minus the bytes: `{ v: 1, t: "frame", device, payload: { op, ch, … } }`. */
export function binaryFrameHeader(device, payload) {
  const { b64: _b64, bytes: _bytes, ...rest } = payload;
  return { v: 1, t: "frame", device, payload: rest };
}

/** The bytes an `ssh.data` payload carries, whichever way (`bytes` raw, or `b64` decoded); null for neither. */
export function sshDataBytes(payload) {
  if (Buffer.isBuffer(payload.bytes) || payload.bytes instanceof Uint8Array) {
    return Buffer.isBuffer(payload.bytes) ? payload.bytes : Buffer.from(payload.bytes);
  }
  if (typeof payload.b64 === "string") return Buffer.from(payload.b64, "base64");
  return null;
}

/** The wire message for `header` followed by `bytes`; null for a header that does not fit. */
export function encodeAgentBinary(header, bytes) {
  const json = Buffer.from(JSON.stringify(header), "utf8");
  if (json.length > AGENT_BINARY_HEADER_MAX) return null;
  const out = Buffer.alloc(2 + json.length + bytes.byteLength);
  out.writeUInt16LE(json.length, 0);
  json.copy(out, 2);
  Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).copy(out, 2 + json.length);
  return out;
}

/** A binary agent message taken apart: `{ header, bytes }` (a view into `message`), or null when malformed. */
export function decodeAgentBinary(message) {
  // An ArrayBuffer (a browser-style WebSocket's `binaryType = "arraybuffer"`) or a view into one.
  const buf = Buffer.isBuffer(message) ? message : message instanceof ArrayBuffer ? Buffer.from(message) : Buffer.from(message.buffer, message.byteOffset, message.byteLength);
  if (buf.length < 2) return null;
  const n = buf.readUInt16LE(0);
  if (n < 2 || n > AGENT_BINARY_HEADER_MAX || buf.length < 2 + n) return null;
  let header;
  try {
    header = JSON.parse(buf.subarray(2, 2 + n).toString("utf8"));
  } catch {
    return null;
  }
  if (typeof header !== "object" || header === null || Array.isArray(header)) return null;
  if (header.v !== 1 || header.t !== "frame" || typeof header.device !== "string") return null;
  const payload = header.payload;
  if (typeof payload !== "object" || payload === null || Array.isArray(payload) || payload.op !== "ssh.data") return null;
  return { header, bytes: buf.subarray(2 + n) };
}

/**
 * What one frame costs the pacer's byte bucket. The budget was set on base64 characters, so a raw
 * `bytes` frame is charged as the text it would have been (× 4/3): the same budget admits the same
 * raw bytes on both paths (ticket 06, target 4). The envelope's ~96 bytes are included as before.
 */
export function frameChars(payload) {
  const bytes = Buffer.isBuffer(payload.bytes) || payload.bytes instanceof Uint8Array ? payload.bytes.byteLength : 0;
  if (bytes) return Math.ceil((bytes * 4) / 3) + 96;
  return String(payload.b64 ?? "").length + 96;
}
