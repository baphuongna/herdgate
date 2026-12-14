# 06 — Load earlier turns: `transcript.read { before }`

**Status:** needs-triage. **Wave:** 2. **Blocked by:** –. **Blocks:** –.

From Paseo's history-start pagination (`paseo/packages/app/src/agent-stream/history-start-pagination.ts:1-22`:
older history loads when the reader comes within **96 px** of the top; one operation owns the initial reveal so
the position is kept). Spec: [04-spec.md §2, §5, §6](../04-spec.md). Decision L8.

## Today (measured on `537b26f8`, `herdview_v2/`)

- `transcript.read { pane, tail }` reads only the end of the file (`src/lib/protocol/transcript.ts:17`), from
  the last 4 MiB (`MAX_TRANSCRIPT_TAIL_BYTES`, `:46`), at most 400 entries (`:48`), text clipped at 4 000
  chars (`:50`), reply ≤ 200 KiB (`MAX_TRANSCRIPT_REPLY_BYTES`, `:53`); `truncated: true` says more exists.
  The parser is pure (`adapter/transcript-parse.ts`); the adapter reads the file Herdr named through
  `resolveFile` (the symlink fence) and drops a half-written last line (ticket 18).
- **Ids are byte offsets** of an entry's first line (`transcript.ts:75`) — stable across reads of a file that
  only grows. That is the handle an earlier page needs.
- The owner's session: 32 776 lines; the view shows 200.

## Target

1. **Protocol** (`src/lib/protocol/transcript.ts`): `transcript.read { pane, tail?, before? }`; `before` is an
   optional id the client holds (`0 < before ≤ MAX_TRANSCRIPT_TAIL_BYTES`), validated at the server edge in
   `parseTranscriptCall`; the reply gains `nextBefore: string | null` (the first entry's id, or `null` when the
   file's start was reached). Same entry shape.
2. **Adapter** (`adapter/transcript.ts`): with `before`, read backwards from that offset: the same 4 MiB
   window ends at `before`; parse; keep the last `tail` entries of that slice; `truncated` = more exists before
   the slice's first entry; cut the reply at an entry boundary to ≤ 200 KiB (the `fitReply` from `2c46b76e`
   already drops the oldest entries over budget — reuse it, and set `nextBefore` to the first entry **kept**).
   An old adapter ignores `before` and answers the tail; the client detects `nextBefore === undefined`.
3. **Client** (`src/components/workbench/use-transcript.ts`): a second list `earlier: TranscriptEntry[]`
   above the live tail; `loadEarlier()` is called when the reader comes within 96 px of the top (a scroll
   listener on the same element `useFollowBottom` uses) and while loading shows a one-line "Loading…" row at
   the top; on arrival the entries are **prepended** and the scroller's `scrollTop` is increased by the height
   the new rows added (measured with a `ResizeObserver` on the list), so the line under the reader's eyes stays
   there. A `version` change (the 4 s poll) never touches `earlier`. "No earlier entries" is shown once when
   `nextBefore === null`, and after one failed try on an old adapter.
4. `TranscriptList` draws `earlier ++ entries`; the outline (ticket 05) counts both; find (05) scans both.
5. `data-testid`: `chat.loadEarlier` (the row; `aria-busy` while loading), `chat.noEarlier`.

## Rules it must keep

- Law 8: every reply ≤ 262 144 B on the wire; the JSON budget is 200 KiB; the cut is at an entry boundary.
- No host path travels: `before` is a number the client got from a reply.
- Scope `act` (ticket 18): a session can hold secrets; unchanged.
- The 4 s poll and the images (`transcript.image` by id + offset) keep working; `hasBody` entries from an
  earlier page fetch their body by id as today (`transcript.entry { pane, id }` reads from the file at the
  offset, so it works for earlier pages too — verify in the adapter test).

## Acceptance

- [ ] `test/transcript-protocol.test.ts`: `before` optional; `0`, negative, non-integer, > 4 MiB → `invalid`;
      `before` without `pane` → `invalid`.
- [ ] `test/transcript-adapter.test.ts` (+4): a 600-line fixture → tail 50 (`nextBefore` = the 551st line's
      offset) → `before` that → the previous 50, in order, `truncated: true` → again → reaches the start,
      `nextBefore: null`; a pathological escape-heavy page is cut at an entry boundary and its frame (the
      `encode()` used in `git-adapter.test.ts`) is ≤ 262 144 B; `transcript.entry` by id works for an entry
      from an earlier page; a `before` past the file's end answers an empty list with `nextBefore: null`.
- [ ] `test/transcript-old-adapter.test.ts` (or the existing old-adapter test): an adapter that returns no
      `nextBefore` → the client shows "No earlier entries" after one try and never asks again for that pane.
- [ ] `shell` suite (`workbench-chat`), new step: with the fixture session of 600 lines, scroll to the top →
      the "Loading…" row → 50 more rows and the first line the reader saw is still at the same y.
- [ ] `npm test` green; kit-usage PASSED.

## Open

- The transcript is the file as the agent wrote it (ticket 18, Open): a `/clear` or compaction leaves earlier
  turns in the file; "earlier" means earlier in the file, not in the current context. The view's note says so.
