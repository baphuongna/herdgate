# 02 — `agents.list` comes in pages that fit a frame

**Status:** done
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

- [x] On this machine (311 workers) the Agents page lists all 311, through pages each under `LIST_PAGE_BYTES`.
- [x] The reply to a request with no `cursor` field is unchanged from before (existing `subagents-adapter` tests).
- [x] A cursor is refused once its snapshot is gone; the client recovers by starting over.
- [x] Cold typecheck 0 / 75; unit suite green; `agents` suite passes.

## Comments

### 2026-12-19 — done on `herdview-v2-performance` (`4f6c9520`, `d63ce8d0`; the client's reader in `f906a5a1`) [Đ]

- `src/lib/protocol/subagents.ts`: `LIST_CURSOR`, `cursor?` on the call, `next?` on the list; absent cursor = an old client.
  `adapter/subagents.ts`: `createListPager` — `LIST_PAGE_BYTES` 192 KiB, `LIST_KEEP_MS` 30 s, `LIST_SNAPSHOTS` 4; one
  `status()` per list; `cursor_expired` for an unknown or old cursor; a worker bigger than a page travels alone.
  `subagent-poller.ts`: `readWholeList` follows `next`; a page that fails fails the read.
- One word of the Target corrected: a failed read is the `error` state a screen always saw for a failed read — a screen is never
  shown half a list; the store keeps no earlier list to fall back on, before or after.
- Tests: `subagents-adapter.test.ts` (one page under the budget; 3000 workers in pages each under it, in order, from one
  `status()`; a page never empty; `cursor_expired`; the cursor validated before the plugin is asked; through the adapter with and
  without a cursor field; two lists at once), `subagents-protocol.test.ts` (the reader keeps a well-formed `next`, refuses a
  malformed one), `subagent-poller.test.ts` (three pages read whole; a failing page fails the read and the next one starts over;
  a list whose pages never end is refused).
- On this machine, through a second bridge from the branch (own port, stopped after), raw WebSocket client:
  `{cursor: ""}` → 193 workers, `next: "7107f4e6…:193"`, a 196,142-byte frame; the rest → 118 workers; 311 in 2 pages,
  302,303 bytes on the wire. `{}` (an old client) → `frame_too_large`, "the agents.list reply would be 302189 bytes, over the
  262144-byte frame limit" — as on the deployed build. `{cursor: "zz"}` → `invalid_params`, the plugin not asked.
  `/activity#subagents` in a headless Chrome against that bridge draws 311 worker rows (the deployed build: the error state).
- Gates: cold typecheck 0 / 75; unit 1982 / 0 / 1 skipped; `s4-agents` lane passes.

### 2026-12-19 — deployed: `main` `9b5db571`, release 0.19.1 [Đ]

On the owner's word; the record is the README's "Deployed". Measured 2026-12-20 on the deployed build: the live unit
7475's first `agents.list` after the restart answers 2 pages (1,776 + 58 ms, cold), 311 workers, 302,301 bytes on the
wire; on a second bridge of the deployed checkout, 311 workers in 2 pages, 302,303 bytes, 343–771 ms warm; an old
client's call (no cursor) is refused `frame_too_large` after 296 ms (0.19.0: 1,467 ms per try, then again). The page:
311 rows on 7475.
