/*
 * Rule 8 (one envelope frame ≤ MAX_FRAME_BYTES, 256 KiB) for A15 history reads and every other RPC
 * reply: the line count `historyLinesFor` allows at a pane's width must keep the *encoded* reply
 * under the limit for every offered count and every row shape a real pane paints — plain ASCII, a
 * dense repaint (a colour change every 16 cells, the worst a multicoloured prompt line does) and
 * multibyte text — measured as the frames the reply actually travels in: the local bridge's
 * `{t:"frame",payload}`, the host→Gate `{t:"frame",device,payload}` and the Gate→browser
 * `{t:"frame",payload,seq}`. The adapter's `frame_too_large` guard is the backstop for anything a
 * pane paints outside that model (scrollback wider than today's grid, say): it answers one refused
 * read instead of letting the socket die, and is unit-tested here over a fake backend.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { HerdviewCore } from "../adapter/core.ts";
import { FAST_PACE, FakeBackend, FakeDevice, rpcResultOf, until } from "./helpers.ts";
import { HV, LIMITS, frame } from "../src/lib/protocol/hv.ts";
import { encode, MAX_FRAME_BYTES } from "../src/lib/protocol/envelope.ts";
import { HISTORY_LINES, historyLinesFor } from "../src/lib/client/read-options.ts";

/** The widths the offered history counts are read at, from a phone's pane to a wide desktop one. */
const COLS = [30, 40, 60, 80, 100, 120, 160, 200] as const;

/** One row of `cols` cells in the three shapes the sweep reads: plain, dense SGR, multibyte. */
const SHAPES: Readonly<Record<"plain" | "sgr" | "utf8", (cols: number) => string>> = {
  plain: (cols) => "x".repeat(cols),
  // A colour change every 16 cells: `\u001b[38;5;N m` is 16 JSON bytes once ESC is escaped.
  sgr: (cols) => {
    let row = "";
    for (let at = 0; at < cols; at += 16) row += `\u001b[38;5;${(at / 16) % 256}m` + "x".repeat(Math.min(16, cols - at));
    return row;
  },
  // Every second cell a CJK glyph (3 UTF-8 bytes over 2 cells), an odd cell an accented letter.
  utf8: (cols) => "漢".repeat(Math.floor(cols / 2)) + (cols % 2 ? "é" : ""),
};

/** The reply frame as each leg carries it; the largest of the three is the one that must fit. */
function replyBytes(id: string, text: string, device = "device-0123456789abcdef"): number {
  const payload = { hv: HV, kind: "rpc.result", id, ok: true, result: { text } } as const;
  return Math.max(
    Buffer.byteLength(frame(payload)),
    Buffer.byteLength(encode({ t: "frame", device, payload })),
    Buffer.byteLength(encode({ t: "frame", payload, seq: 987654 })),
  );
}

test("A15: no offered (cols × count × shape) asks for a frame over 256 KiB", () => {
  for (const cols of COLS) {
    for (const asked of HISTORY_LINES) {
      for (const [name, shape] of Object.entries(SHAPES)) {
        const lines = historyLinesFor(asked, cols);
        assert.ok(lines >= 1 && lines <= asked, `${name} cols=${cols} asked=${asked}: ${lines} lines`);
        const text = Array.from({ length: lines }, () => shape(cols)).join("\r\n");
        const bytes = replyBytes("r4294967", text);
        assert.ok(bytes <= MAX_FRAME_BYTES,
          `${name} cols=${cols} asked=${asked} lines=${lines} → ${bytes} bytes (limit ${MAX_FRAME_BYTES})`);
      }
    }
  }
});

test("adapter: a reply over the frame limit is refused with a coded error, never sent", async () => {
  const tui = new FakeBackend("tui");
  const core = new HerdviewCore({ backends: [tui], ...FAST_PACE });
  const device = new FakeDevice("device-0123456789abcdef", "act");
  // Plain text past the limit: whichever leg carries it, it cannot fit.
  tui.rpcResult = { text: "x".repeat(LIMITS.frameBytes) };
  core.handle(device.channel, {
    hv: HV, kind: "rpc", backend: "tui", id: "r1", method: "pane.read",
    params: { pane_id: "p", source: "recent", lines: 100, format: "ansi" },
  });
  await until(() => device.sent.length === 1);
  const refused = rpcResultOf(device.sent, "r1");
  assert.equal(refused.ok, false, "an oversized reply is not delivered as ok");
  assert.equal(refused.error.code, "frame_too_large", "the refusal has a code the UI can name");
  assert.ok((refused.error.message ?? "").includes("frame limit"), "the refusal says what was exceeded");
  // The refusal itself is one small frame — it must not be a second problem.
  assert.ok(Buffer.byteLength(frame(refused)) <= LIMITS.frameBytes);
});

test("adapter: a history-sized reply that fits one frame goes through unchanged", async () => {
  const tui = new FakeBackend("tui");
  const core = new HerdviewCore({ backends: [tui], ...FAST_PACE });
  const device = new FakeDevice("d2", "act");
  const lines = historyLinesFor(2000, 100);
  const text = Array.from({ length: lines }, () => `\u001b[38;5;250m\u001b[1m${"x".repeat(84)}\u001b[0m\u001b[39m`).join("\r\n");
  assert.ok(replyBytes("r2", text) <= MAX_FRAME_BYTES, "the fixture itself fits one frame");
  tui.rpcResult = { text };
  core.handle(device.channel, {
    hv: HV, kind: "rpc", backend: "tui", id: "r2", method: "pane.read",
    params: { pane_id: "p", source: "recent", lines, format: "ansi" },
  });
  await until(() => device.sent.length === 1);
  assert.deepEqual(rpcResultOf(device.sent, "r2"), { hv: HV, kind: "rpc.result", id: "r2", ok: true, result: { text } });
});
