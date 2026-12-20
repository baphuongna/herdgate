# 08 — Attachments need `act` and a per-device quota

**Status:** needs-triage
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

- [ ] Owner's answer recorded under `## Comments`.
- [ ] The scope check and the quota are in place with their tests.
- [ ] Commit: `plugin: attachments need the act scope and answer a per-device quota`.

## Comments
