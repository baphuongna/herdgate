/** Raw bytes of one binary `ssh.data` on the agent leg (gate-data-plane #06). */
export const SSH_DATA_BYTES_MAX: number;
export const AGENT_BINARY_HEADER_MAX: number;
/** `HERDGATE_AGENT_BINARY` not `off`. */
export function agentBinaryEnabled(env?: NodeJS.ProcessEnv): boolean;
/** `frame` minus the bytes: `{ v: 1, t: "frame", device, payload: { op, ch, … } }`. */
export function binaryFrameHeader(device: string, payload: Record<string, unknown>): Record<string, unknown>;
/** The bytes an `ssh.data` payload carries, whichever way (`bytes` raw, or `b64` decoded); null for neither. */
export function sshDataBytes(payload: Record<string, unknown>): Buffer | null;
/** The wire message for `header` followed by `bytes`; null for a header that does not fit. */
export function encodeAgentBinary(header: Record<string, unknown>, bytes: Buffer | Uint8Array): Buffer | null;
/** A binary agent message taken apart, or null when malformed. */
export function decodeAgentBinary(message: Buffer | Uint8Array | ArrayBuffer): { header: Record<string, unknown>; bytes: Buffer } | null;
/** What one frame costs the pacer's byte bucket (base64 characters; raw bytes charged ×4/3). */
export function frameChars(payload: Record<string, unknown>): number;
