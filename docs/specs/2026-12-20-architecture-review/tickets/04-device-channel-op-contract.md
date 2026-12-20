# 04 — The device-channel ops have one list, and the PWA is checked against it

**Status:** done
**Wave:** 1
**Blocked by:** —
**Blocks:** —

The PWA (`src/web/app.js`) spells 24 Gate-leg op names that `src/protocol` also defines, and about 27
publisher ops (`file.tree`, `diff.get`, `receipt.*`, `pane.focus`, …) that exist only as string literals
on both sides: in the PWA and in the `if (op === …)` chain of `plugin/server/index.mjs` (36 ops). A plugin
folder is copied whole into the Herdr home, so the list lives in the plugin.

- [x] `plugin/server/ops.mjs` exports the ops the publisher accepts and the replies it sends, as frozen
      lists; `index.mjs` answers an unknown op by naming the accepted ones.
- [x] A contract test: every op the chain in `index.mjs` handles is in the list, and every `op: "…"` the
      PWA sends to a publisher is in the list; every Gate-leg op the PWA sends is in `src/protocol`.
- [x] Root suite 0 fail; `npm run check` 0 errors.

## Closing — 2026-12-21

Commit `6694cd79`.

- `plugin/server/ops.mjs`: `PUBLISHER_OPS` 34 (11 of them `ACT_OPS`, refused to a `read` device),
  `PUBLISHER_REPLIES` 36, `isPublisherOp`; `index.mjs` names the accepted ops when it refuses an unknown
  one. `plugin/server/ops.d.mts` beside it for the tests.
- `test/ops-contract.test.ts` (4 / 4): the list equals the `if (op === …)` chain (36 comparisons, two of
  which are not branches: `typeof op === "string"` and an outgoing frame's `payload.op === "ssh.data"`);
  the replies equal what every `plugin/server/*.mjs` sends (`op: "…"`); every act-gated op is in a branch
  that can refuse it (by `requires-act` or through `attachmentMayWrite()`), and every op a
  `requires-act` message names is gated; and the PWA both ways — it asks only for accepted ops and waits
  only for replies that are sent. `attachment.begin/chunk/commit/upload` are act-gated through
  `ATTACHMENTS_NEED_ACT` (`index.mjs:1071,1167`), not a literal `requires-act`; `worker.status` is not
  gated, `worker.submit` is.
- What changed against the proposal: the PWA's 24 op names were never the gap — those are the Gate
  leg's, and `src/protocol` has them; the gap was the publisher's own device channel, which existed as
  string literals on the two sides of the wire and nowhere else.
- Root gate on the branch tip `8e152378`: `npm run check` 0 errors; `npm test` — 1,138 tests, 1,120 pass,
  0 fail, 18 skipped (690 s). On `main` at the release it was 1,121 / 1,104 / 17. The first full run
  of the branch (`a3ed4873`) had 2 red: `test/env-doc.test.ts` (the CLI's modules had moved under
  `src/host/`, so the names they read were filed under the wrong area — fixed in `544b4d64`) and one
  snapshot test in `agents-plugin.test.ts` that passes alone (106 / 106) and in the final run.
