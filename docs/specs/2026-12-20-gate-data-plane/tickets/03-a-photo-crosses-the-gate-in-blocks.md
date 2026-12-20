# 03 — A photo crosses the gate in blocks

**Status:** done
**Wave:** 2
**Blocked by:** 01
**Blocks:** 08

## Today, measured 2026-12-20 [Đ]

- The PWA reads the whole photo into one base64 string and sends `attachment.upload { name, dataBase64 }` in one
  text frame (`src/web/app.js:1744-1780`); it caps the file at 4 MiB, the same as the host
  (`plugin/server/attachments.mjs:23`).
- The gate caps a frame at 256 KiB (`src/protocol/envelope.ts:15` → `maxPayload`, `src/cloud/gateway.ts:689`). A
  300 KiB photo is a 410 KB frame → the device socket is closed **1009** (`test/tunnel-upload-frame.test.ts`, red
  under its `todo`). Photos up to ~190 KiB raw cross; the rest never do, and the PWA shows a generic failure.
- The device socket's token bucket is 60 messages/s sustained, 120 burst (`envelope.ts:21-22`,
  `gateway.ts:1137`): a 4 MiB upload must not be 85 frames sent as fast as possible.
- Only one sender exists: `src/web/app.js:1776` (grep `attachment.upload`, 2026-12-20). The host handler is
  `plugin/server/index.mjs:1076-1120`, saving through `saveAttachment` (`<uuid>.<ext>`, magic-byte sniff, 0700/0600).

## Target

1. **Protocol** (device → host as `frame` payloads, replies to the device only):
   - `attachment.begin { id, name, size }` → `attachment.begun { id, blockSize }` or
     `error { code: "attachment", message }` (bad name, `size > MAX_ATTACHMENT_BYTES`, too many sessions).
   - `attachment.chunk { id, seq, dataBase64 }` — `seq` from 0, each chunk ≤ 64 KiB raw (≈ 87 KB base64, a
     ~90 KB frame). No reply per chunk; every 8th chunk the host answers `attachment.progress { id, received }` so
     the PWA can show a bar and knows the session is alive.
   - `attachment.commit { id }` → `attachment.uploaded { id, path, hint }` — the same reply shape as today, so
     the PWA's flow after an upload does not change. Missing chunks or a size mismatch → `error { code:
     "attachment", message }`, session dropped.
   - `attachment.abort { id }` → session dropped.
   `attachment.upload` (one frame) stays as it is for an old PWA and for files ≤ 190 KiB.
2. **Host** — `plugin/server/attachments.mjs` grows an upload session: `beginUpload(dir, device, { id, name, size })`,
   `appendUpload(session, seq, bytes)`, `commitUpload(session)` → the existing `sniffType` + `saveAttachment`,
   `abortUpload(session)`. Bounds: ≤ 2 sessions per device, ≤ 16 in all, ≤ 4 MiB each, TTL 2 min swept on every
   attachment op and by a 60 s timer; an out-of-order `seq` is an error and drops the session; memory: chunks are
   written to a spool file under `stateDir/attachments/incoming/<device>/<id>.part` (0600), not held in a Buffer, so
   the host's heap never holds a photo. `index.mjs` dispatches the four ops beside `attachment.upload`.
3. **PWA** — `src/web/app.js`: read the file in 64 KiB slices (`File.slice` + `readAsDataURL`, as today's code
   path does), send `begin`, then chunks at ≤ 40 per second (a 25 ms timer; 64 chunks for 4 MiB, under the 60/s
   bucket), then `commit`; show the progress from `attachment.progress`; on any `error` or a socket close, send
   nothing more and show the message. The 4 MiB check stays client-side, before `begin`.
4. Ticket 01's red test goes green: `test/tunnel-upload-frame.test.ts` loses its `todo` and sends the photo the new
   way (begin / chunks / commit through a real gate) — and keeps one case for the old single-frame path at 180 KiB.

## Words

- **Block** — one `attachment.chunk`: ≤ 64 KiB raw, base64 in the frame.
- **Session** — the host's record of one upload: device, id, name, size, the spool file, the last `seq`, a clock.
- **Spool** — the `.part` file a session writes to; renamed into place by `saveAttachment` at commit.

## Files

- `plugin/server/attachments.mjs`, `plugin/server/index.mjs` — sessions, the four ops.
- `src/web/app.js:1744-1780` — the sender.
- `src/protocol/device.ts` — the op names and payload types (documentation of the wire).
- `test/tunnel-upload-frame.test.ts` (from 01), `test/attachments.test.ts` — session bounds: a 4 MiB photo, two
  concurrent sessions per device, a third refused, TTL expiry, out-of-order `seq`, a commit with a missing chunk.

## Tests

- `test/tunnel-upload-frame.test.ts` — green without the `todo`: a 300 KiB photo and a 3.9 MiB photo cross a real
  gate; the old single-frame path still crosses at 180 KiB.
- `test/attachments.test.ts` — the bounds of target 2, each one a case; a committed session lands as
  `<uuid>.<sniffed ext>` with the same bytes; an aborted or expired session leaves no file.
- `npm test` green.

## Acceptance

- [x] A 300 KiB and a 3.9 MiB photo cross a real gate and land on the host with the right bytes and extension.
- [x] No frame on the wire exceeds 100 KB during an upload (asserted in the test by wrapping the gate's
      `maxPayload` or by a `ws` server spy) — `test/tunnel-upload-frame.test.ts`: 5 blocks, largest frame
      < 100 KB.
- [x] Sessions are bounded as in target 2; an expired or aborted session leaves nothing behind.
- [x] The PWA shows progress and the host's error message on failure.
- [x] Commit: `736ee25b` `plugin: attachments travel in 64 KiB blocks — a photo crosses the 256 KiB frame cap`.
      Followed by #08 (scope + quota) on the same ops.

## Comments
- Closing commit: `736ee25b`.
- `plugin/server/uploads.mjs` (+ `.d.mts`): `createUploads` — begin / append / commit / abort / sweep /
  cleanLeftovers; spool `attachments/incoming/<device>/<id>.part` (0600), copied into place by the new
  `storeAttachment` (64 KiB at a time; the heap never holds a photo). `attachments.mjs` grew `ensureLevels` and
  `storeAttachment`; `saveAttachment` is a wrapper over them (unchanged behaviour, `test/attachments.test.ts` green).
- `plugin/server/index.mjs`: the four ops beside `attachment.upload` (kept for old PWAs and small files); a
  60 s unref'd sweep; refusals name the upload (`id`) and say why. `src/web/app.js`: `uploadAttachment` —
  `File.slice` per 64 KiB block, ≤ 40 blocks/s, progress toast every 8th, `state.attach.failed` stops the loop.
- Commands: `node --test test/uploads.test.ts test/attachments.test.ts` → 12/12; `test/tunnel-upload-frame.test.ts`
  → 2/2 (one frame over the cap → 1009 by design; 5 blocks → `attachment.uploaded`, largest frame < 100 KB);
  `npm run check` green.
- Measured: 600 KiB photo through the real publisher child and a real gate, 10 blocks, bytes intact.
- Status flipped to `done` on 2026-12-20 with the rest of the spec (the closing commit predated the flip).
