// fake herdr-core for the tunnel harnesses: on `connect`, blast BURST_BYTES of a deterministic pattern to
// stdout, then exit 0. Every other argv behaves like the stand-in (it records the spawn and waits).
// The pattern: offset-encoded words by default (the receiver verifies order and gaps; it does not compress);
// with BURST_ANSI=1, a styled cell repeated — the truecolour paint of a TUI, the wire's most compressible bytes.
import { appendFileSync, writeSync } from "node:fs";

const TOTAL = Number(process.env.BURST_BYTES ?? 12 * 1024 * 1024);
const CH = 64 * 1024;
const CELL = "\x1b[38;2;123;45;67m\x1b[48;2;201;202;203mX"; // 37 bytes: its own foreground, background, a glyph
const argv = process.argv.slice(2);
if (process.env.FAKE_HC_LOG) appendFileSync(process.env.FAKE_HC_LOG, JSON.stringify({ argv }) + "\n");
if (argv[0] !== "connect") {
  setInterval(() => {}, 1 << 30);
} else {
  const buf = Buffer.alloc(CH);
  // The paint's phase runs on across chunk boundaries: what the receiver gets is the cell repeated from
  // the first byte to the last, so a receiver that rebuilds the paint finds its buffer equal to the stream.
  // (A phase that restarted at every 64 KiB chunk made them differ, and a test that compared the two with
  // deepEqual paid for Node's diff of two 4 MiB buffers with 8 GiB — the OOM of 2026-12-21 07:01.)
  const paint = process.env.BURST_ANSI === "1" ? Buffer.from(CELL.repeat(Math.ceil(CH / CELL.length) + 1), "latin1") : null;
  for (let off = 0; off < TOTAL; off += CH) {
    const n = Math.min(CH, TOTAL - off);
    if (paint) paint.copy(buf, 0, off % CELL.length, off % CELL.length + n);
    else for (let i = 0; i < n; i += 4) buf.writeUInt32BE((off + i) >>> 0, i); // offset-encoded
    writeSync(1, buf, 0, n);
  }
}
