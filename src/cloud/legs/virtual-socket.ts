/**
 * A virtual SSH client socket: bytes arrive from / leave to a bridged or tunnelled WebSocket frame.
 */
import { Duplex } from "node:stream";
/** A virtual SSH client socket: bytes arrive from / leave to a bridged wss frame. */
export class VirtualSshSocket extends Duplex {
  readonly remoteAddress: string; // the sshd's strike map sees this source — documented
  readonly remoteFamily = "IPv4";
  readonly remotePort = 0;
  constructor(addr: string) {
    super({ allowHalfOpen: false });
    this.remoteAddress = addr;
  }
  // ssh2 (isWritable) also reads these — Duplex provides writable/_readableState.
  _write(chunk: Buffer, _enc: string, cb: (err?: Error | null) => void): void {
    this.emit("tobytes", chunk);
    cb(null);
  }
  /** The sshd wants more bytes: the tunnel's handler resumes the WebSocket (gate-data-plane #04). */
  _read(): void {
    this.emit("want");
  }
}
