# 02 — `agents.list` comes in pages that fit a frame

**Status:** claimed
**Wave:** 1
**Blocked by:** 01
**Blocks:** —

## Today, measured 2026-12-19 [Đ]

- The reply the adapter would send is **302,186 bytes**; a frame may carry 262,144 (`src/protocol/envelope.ts:15`,
  `MAX_FRAME_BYTES`); `herdview_v2/adapter/core.ts:458` refuses it as `frame_too_large` ("ask for less").
- What is in it: 311 workers (283 `closed`, 24 `gone`, 4 `launch_failed`), about 950 bytes each; the heaviest key is
  `request` (120 KB of the 302). The count grows with every worker this Herdr session ever started.
- So since Dec 16 19:54 the Agents page shows the error and the Workbench's side panel has no list; `agents.list` is
  built (`herdview_v2/adapter/subagents.ts:132`, one call, one frame) and thrown away, 1.4 s each time.

## Target

1. `agents.list` takes an optional `cursor` and answers `{ online, workers, next }`: `workers` is packed under a
   byte budget (`LIST_PAGE_BYTES`) so one page always fits a frame with room for the envelope; `next` is the cursor
   of the rest, absent on the last page.
2. The pages of one read come from **one snapshot**: the adapter keeps the list it built for the first page for
   `LIST_KEEP_MS`; a cursor that is unknown or too old is refused as `cursor_expired`, and the client starts over.
3. A request without a `cursor` field is an old client: the answer is what it was (one frame, or `frame_too_large`).
   Nothing is cut silently for a client that cannot follow a cursor.
4. The client (ticket 01's poll) follows `next` until it is absent and shows the list only when the last page is in;
   a page that fails fails that poll, and the previous list stays.

## Words

- **Page** — one frame's share of the list, packed under `LIST_PAGE_BYTES`.
- **Cursor** — the adapter's opaque handle for "the rest of that snapshot".
- **Snapshot** — the list as the plugin answered it once; pages never mix two answers.

## Tests

- `herdview_v2/test/subagents-adapter.test.ts` — with a control that answers N workers: a list under the budget is one
  page without `next`; a list over it comes as pages each under the budget, and following `next` returns all N in
  order; a cursor from another snapshot or after `LIST_KEEP_MS` is `cursor_expired`; a request without `cursor` is
  answered in one frame as before.
- `herdview_v2/test/subagents-protocol.test.ts` — `readSubagentList` keeps `next`; a malformed `next` is refused.
- `herdview_v2/test/subagent-poller.test.ts` — a list in three pages is shown once, whole; a failing second page
  leaves the previous list in place and counts as a failed poll.

## Acceptance

- [ ] On this machine (311 workers) the Agents page lists all 311, through pages each under `LIST_PAGE_BYTES`.
- [ ] The reply to a request with no `cursor` field is unchanged from before (existing `subagents-adapter` tests).
- [ ] A cursor is refused once its snapshot is gone; the client recovers by starting over.
- [ ] Cold typecheck 0 / 75; unit suite green; `agents` suite passes.
