/*
 * Slice S7b, F17: attaching a file through herdr-core's `terminal.put`.
 *
 * What is pinned here is the shape the schema forces (hc 0.1.21, `hc schema --json`): the method takes
 * `{terminal, name, data}` — the **whole** file as base64, at most 8 MB raw — and has no append, no
 * offset and no chunk parameter. One `rpc` is one envelope frame, and a frame over `MAX_FRAME_BYTES`
 * (256 KiB) closes the socket at the Gate, so the honest plan is one frame per file and a refusal for a
 * file that does not fit. These tests measure the frames with the protocol's own encoder and prove both
 * the plan and the refusal, plus the progress text a half-finished attach has to be able to say.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_FRAME_BYTES } from "../src/lib/protocol/envelope.ts";
import {
  ATTACH_MAX_BYTES,
  PUT_CHUNK_BYTES,
  PUT_FRAME_RESERVE,
  attachAvailability,
  attachInputOf,
  attachInsertion,
  base64Length,
  formatSize,
  initialProgress,
  planAttach,
  planSummary,
  progressText,
  putCeiling,
  putFrameBytes,
  safeAttachName,
} from "../src/lib/client/s7-attach.ts";

test("F17: one frame per file, and every planned frame is measured under the frame limit", () => {
  const plan = planAttach("t7", [
    { name: "screenshot.png", bytes: 120 * 1024, image: true },
    { name: "notes.txt", bytes: 900 },
  ]);
  assert.equal(plan.ok, true);
  if (!plan.ok) return;
  assert.equal(plan.frames.length, 2, "two files, two terminal.put calls — there is no join on the backend");
  assert.equal(plan.totalBytes, 120 * 1024 + 900);
  for (const frame of plan.frames) {
    assert.ok(frame.frameBytes <= MAX_FRAME_BYTES - PUT_FRAME_RESERVE, `${frame.name}: ${frame.frameBytes} bytes measured`);
    assert.equal(frame.base64Bytes, base64Length(frame.bytes));
  }
  assert.match(planSummary(plan), /^2 files, .+ in 2 terminal\.put frames \(one per file\)$/);
});

test("F17: a file over one frame's capacity is refused with its size, never split", () => {
  const tooBig = PUT_CHUNK_BYTES + 1;
  const plan = planAttach("t7", [{ name: "video.mp4", bytes: tooBig }]);
  assert.equal(plan.ok, false);
  if (plan.ok) return;
  assert.equal(plan.offending, "video.mp4");
  // The reason names the file, its size and the capacity, and says why parts are not an option.
  assert.match(plan.reason, /video\.mp4 is 180 KiB/);
  assert.match(plan.reason, /one frame carries 180 KiB/);
  assert.match(plan.reason, /terminal\.put takes a whole file and has no append/);
  assert.match(plan.reason, /cannot be sent in parts/);
});

test("F17: the 8 MB ceiling is hc's own limit, and an 8 MB+1 file is refused before any frame", () => {
  const plan = planAttach("t7", [{ name: "huge.bin", bytes: ATTACH_MAX_BYTES + 1 }]);
  assert.equal(plan.ok, false);
  if (plan.ok) return;
  assert.match(plan.reason, /at most 8\.0 MiB/);
  const empty = planAttach("t7", [{ name: "empty.txt", bytes: 0 }]);
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.match(empty.reason, /empty \(0 bytes\)/);
  assert.equal(planAttach("t7", []).ok, false);
});

test("F17: the measured ceiling is PUT_CHUNK_BYTES for any name the panel can produce", () => {
  assert.equal(putCeiling("t7", "a.png"), PUT_CHUNK_BYTES, "a short name reaches the full per-frame raw budget");
  assert.ok(putFrameBytes("t7", "a.png", PUT_CHUNK_BYTES) <= MAX_FRAME_BYTES - PUT_FRAME_RESERVE,
    "and the frame at that ceiling is inside the limit with the reserve intact");
  // The name is JSON bytes, not base64. `safeAttachName` caps it at 120 characters, and even that leaves
  // the ~12 KiB of headroom between PUT_CHUNK_BYTES and the 256 KiB frame untouched.
  assert.equal(putCeiling("t7", "n".repeat(120)), PUT_CHUNK_BYTES);
  // The search below the cap is what a future longer name would meet; pinned so it cannot overrun.
  assert.ok(putCeiling("t7", "n".repeat(200_000)) < PUT_CHUNK_BYTES, "a 200 000-character name carries less");
  assert.equal(putCeiling("t7", "n".repeat(262_000)), 0, "a name past the whole budget leaves no room at all");
  const refused = planAttach("t7", [{ name: `${"n".repeat(400)}.png`, bytes: PUT_CHUNK_BYTES + 1 }]);
  assert.equal(refused.ok, false);
  if (!refused.ok) assert.match(refused.reason, /one frame carries 180 KiB/);
});

test("F17: progress says what landed, and a stop says how many frames it stopped after", () => {
  const plan = planAttach("t7", [{ name: "a.png", bytes: 4096 }, { name: "b.png", bytes: 4096 }]);
  assert.equal(plan.ok, true);
  if (!plan.ok) return;
  const progress = initialProgress(plan);
  assert.deepEqual(progress, { sent: 0, total: 2, bytes: 0, totalBytes: 8192, paths: [] });
  const halfway = { ...progress, sent: 1, bytes: 4096, paths: ["/tmp/hv-put/a.png"] };
  assert.match(progressText(halfway, "terminal.put timed out"), /1 of 2 frames sent \(4\.0 KiB of 8\.0 KiB\) before it stopped: terminal\.put timed out\. Landed: \/tmp\/hv-put\/a\.png\./);
  assert.match(progressText(initialProgress(plan), "backend_error"), /0 of 2 frames sent .* Nothing landed\./);
  const done = { ...progress, sent: 2, bytes: 8192, paths: ["/tmp/hv-put/a.png", "/tmp/hv-put/b.png"] };
  assert.match(progressText(done), /2 of 2 frames sent .* the path is in the draft, not sent/);
});

test("F17: an attach inserts paths (backticked) and never the file's content", () => {
  assert.equal(attachInsertion(["/tmp/hv-put/a.png"]), "`/tmp/hv-put/a.png`");
  assert.equal(attachInsertion(["/tmp/hv-put/a b.png", "/tmp/hv-put/c.txt"]), "`/tmp/hv-put/a b.png`\n`/tmp/hv-put/c.txt`");
  assert.equal(attachInsertion([]), "");
});

test("F17: a selected file becomes a name and size, and separators never survive", () => {
  assert.deepEqual(attachInputOf({ name: "photo.PNG", size: 12, type: "image/png" }), { name: "photo.PNG", bytes: 12, image: true });
  assert.deepEqual(attachInputOf({ name: "report.pdf", size: 4 }), { name: "report.pdf", bytes: 4, image: false });
  assert.equal(safeAttachName("../../etc/passwd"), "passwd");
  assert.equal(safeAttachName("dir\\..\\x.png"), "x.png");
  assert.equal(safeAttachName("\u0000"), "attachment");
  assert.equal(safeAttachName(""), "attachment");
  assert.equal(formatSize(1536), "1.5 KiB");
  assert.equal(formatSize(0), "0 B");
});

test("F17: attaching is herdr-core on an act connection with a current inventory, and says why not", () => {
  assert.deepEqual(attachAvailability({ backend: "hc", online: true, scope: "act", canAct: true }), { ok: true });
  const cases = [
    [{ backend: "tui", online: true, scope: "act", canAct: true }, /Herdr TUI pane has no such method/],
    [{ backend: "hc", online: false, scope: "act", canAct: true }, /not connected/],
    [{ backend: "hc", online: true, scope: "read", canAct: true }, /read only/],
    [{ backend: "hc", online: true, scope: "act", canAct: false }, /inventory is current/],
  ] as const;
  for (const [input, pattern] of cases) {
    const availability = attachAvailability(input as { backend: "hc" | "tui"; online: boolean; scope: "read" | "act" | null; canAct: boolean });
    assert.equal(availability.ok, false);
    if (!availability.ok) assert.match(availability.reason, pattern);
  }
});
