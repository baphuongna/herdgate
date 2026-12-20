// fake herdr-core for the tunnel harnesses: on `connect`, blast BURST_BYTES of a deterministic pattern to
// stdout, then exit 0. Every other argv behaves like the stand-in (it records the spawn and waits).
import { appendFileSync, writeSync } from "node:fs";

const TOTAL = Number(process.env.BURST_BYTES ?? 12 * 1024 * 1024);
const CH = 64 * 1024;
const argv = process.argv.slice(2);
if (process.env.FAKE_HC_LOG) appendFileSync(process.env.FAKE_HC_LOG, JSON.stringify({ argv }) + "\n");
if (argv[0] !== "connect") {
  setInterval(() => {}, 1 << 30);
} else {
  const buf = Buffer.alloc(CH);
  for (let off = 0; off < TOTAL; off += CH) {
    const n = Math.min(CH, TOTAL - off);
    for (let i = 0; i < n; i += 4) buf.writeUInt32BE((off + i) >>> 0, i); // offset-encoded: the receiver verifies order and gaps
    writeSync(1, buf, 0, n);
  }
}
