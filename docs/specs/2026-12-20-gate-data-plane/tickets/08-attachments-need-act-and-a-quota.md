# 08 — Attachments need `act` and a per-device quota

**Status:** done
**Wave:** 3
**Blocked by:** 03
**Blocks:** —

## Today, measured 2026-12-20 [Đ]

M-2 of the review: `attachment.upload` (`plugin/server/index.mjs:1076-1120`) checks neither the device's scope nor
a quota. A `read` device — one that paired without the host's approval (`gateway.ts:1515`) — writes a 4 MiB file
onto the agent machine per request, as often as the message bucket allows (60/s). The file lands under the plugin's
state dir as `<uuid>.<ext>` and the reply hands the device the path. Ticket 03 bounds one *session*; nothing bounds
the *rate* or the *scope*.

## Decision for the owner

Uploading a file is a write on the agent machine. Two questions:

1. Does `read` lose attachments? Proposed **yes**: `attachment.begin` / `attachment.upload` from a `read` device
   → `error { code: "attachment", message: "attachments need the act scope" }`, logged. The PWA hides the paper
   clip for a `read` device and says why. (A `read` phone that today sends a photo to ask "what is this?" loses
   that; the owner decides if that workflow matters.)
2. The quota. Proposed: **20 files and 40 MiB per device per hour**, 4 MiB per file (as today); over it →
   `error { code: "attachment", message: "upload quota reached, try later" }`, logged; the counter lives in
   memory beside the sessions of 03 and resets on a plugin restart.

## Target (once the owner answers)

1. `plugin/server/index.mjs`: the scope check on every attachment op, before any work; the quota counter per
   device (files and bytes, two windows of an hour); both replies and both log lines as above.
2. `src/web/app.js`: the composer shows the paper clip only to `act`; the two messages are shown as they arrive
   (no generic failure).
3. `docs/DEPLOY.md` or the PWA help text: one line on the scope and the quota.

## Tests

- `test/attachments.test.ts`: a `read` device is refused on `begin` and on `upload`; an `act` device is not; the
  quota trips at the 21st file and at 40 MiB + 1, and resets after the window (injected clock).
- `test/tunnel-upload-frame.test.ts`: unchanged (its device is `act`).

## Acceptance

- [x] Owner's answer recorded under `## Comments` — given 2026-12-20, after the defaults were applied ("làm cả
      4", the four open items taken together): the two proposed answers stand as applied.
- [x] The scope check and the quota are in place with their tests.
- [x] Commit: `3efcf756` `plugin: attachments need the act scope and answer a per-device quota`.

## Comments

### Closed 2026-12-20 — commit `3efcf756` (branch `gate-data-plane`)

**The decision, as applied (the proposal above, unchanged).** 1. `read` loses attachments: every write op
(`attachment.begin` / `chunk` / `commit` / `upload`) from a device that is not `act` is answered
`error { code: "attachment", message: "attachments need the act scope" }` and logged once per op;
`attachment.list` stays a read (a `read` device may still see what is there). 2. The quota: **20 files and
40 MiB per device per hour**, 4 MiB per file as today; the window starts at the device's first file of it;
in memory beside the sessions of 03, gone on a plugin restart; over it →
`error { code: "attachment", message: "upload quota reached, try later" }`, logged, nothing stored.

Each is one constant: `ATTACHMENTS_NEED_ACT` (`plugin/server/index.mjs`, `true`) and `ATTACHMENT_QUOTA`
(`plugin/server/uploads.mjs`, `{ files: 20, bytes: 40 MiB, windowMs: 1 h }`). If the owner answers
differently — `read` keeps attachments for the "what is this?" photo, or other numbers — it is a one-line
change and the tests name the numbers.

**Files.** `plugin/server/uploads.mjs` (+ `.d.mts`): `ATTACHMENT_QUOTA`, `createAttachmentQuota({ now,
files, bytes, windowMs })` → `allows / charge / used`; `plugin/server/index.mjs`: the scope check before
any work on the five ops, the quota on `begin` (before a spool is made) and on `upload` (before the store),
the charge after a store, both log lines; `src/web/app.js`: `syncAttachScope()` — every 📎 on the page is
hidden unless the device is `act`, with a tooltip that says why (the composer is rebuilt on each render, so
the sync is by selector and runs where the scope is set or cleared); the two refusals reach the composer as
they arrive through the pick's own error lane (#03). `README.md`: one line on the scope and the quota.

**Tests.** `test/attachments.test.ts` (real publisher, a `read` and an `act` device): the read device is
answered on `upload` and on `begin`, the log says it once, nothing is stored; the act device uploads; 20
files go, the 21st `upload` and a `begin` are answered "upload quota reached, try later", logged with the
count; the list shows exactly the 20. `test/uploads.test.ts`: the pure quota — 20 files, 40 MiB, a single
file over the whole quota, each device its own, asking is free, the window restarts an hour after the
device's first file and not before. `test/tunnel-upload-frame.test.ts` unchanged (its device is `act`).
The marker test asserts the clip is hidden for a `read` device and the tooltip says why.

**Commands.** `node --test --test-timeout=120000 test/attachments.test.ts test/uploads.test.ts
test/tunnel-upload-frame.test.ts test/frame-shapes.test.ts` → 13/13; the publisher set (`web*`, `term`,
`file-ops`, `e2e*`, `plugin`, `publisher-loopback`, …) → 91/91; `npm run check` clean.
**The owner's answer (2026-12-20).** Asked with the three other open items ("làm cả 4"): both proposed answers
stand as applied — `read` loses attachments; 20 files and 40 MiB per device per hour. Nothing to change; the two
constants stay where a later answer can move them.

