# 06 — Load earlier turns: `transcript.read { before }`

**Status:** ready-for-human: built on branch (11e71f0e, 988a6301), merged and deployed 2026-12-14 20:04 on main (`4a3f7c19`, BUILD_ID `ospuN3ZfUq1xpXgq48P89`); the owner opens Chat on a long pane, reaches the top and sees earlier turns arrive with the line under their eyes kept. **Wave:** 2. **Blocked by:** –. **Blocks:** –.

From Paseo's history-start pagination (`paseo/packages/app/src/agent-stream/history-start-pagination.ts:1-22`:
older history loads when the reader comes within **96 px** of the top; one operation owns the initial reveal so
the position is kept). Spec: [04-spec.md §2, §5, §6](../04-spec.md). Decision L8.

## Today (measured on `537b26f8`, `herdview_v2/`)

- `transcript.read { pane, tail }` reads only the end of the file (`src/lib/protocol/transcript.ts:17`), from
  the last 4 MiB (`MAX_TRANSCRIPT_TAIL_BYTES`, `:46`), at most 400 entries (`:48`), text clipped at 4 000
  chars (`:50`), reply ≤ 200 KiB (`MAX_TRANSCRIPT_REPLY_BYTES`, `:53`); `truncated: true` says more exists.
  The parser is pure (`adapter/transcript-parse.ts`); the adapter reads the file Herdr named through
  `resolveFile` (the symlink fence) and drops a half-written last line (ticket 18).
- **Ids are byte offsets** of an entry's first line (`transcript.ts:75`, built by `splitLines` in
  `src/lib/protocol/transcript-parse.ts:219-233`; format `t:<offset>` | `u:<offset>` | `a:<offset>`, the
  `ENTRY_ID` rule at `transcript.ts:131`) — stable across reads of a file that only grows. That is the handle
  an earlier page needs.
- `adapter/transcript.ts` (278 lines): `readTail` (`:87-120`) opens the file, reads `[size − 4 MiB, size)`, drops
  a partial first line, keeps the last `tail × 3` lines, parses, slices `-tail`, `fitReply` (`:73-81`) drops
  the **oldest** entries over 200 KiB. **`transcript.entry` reads a body only from the pane's last read**
  (`bodies` map, one entry per pane, replaced on every read, TTL 60 s; `:146-147, 173-175, 253-266`).
- The client (`src/components/workbench/use-transcript.ts`, 103 lines): `load()` (`:68-84`) replaces the
  snapshot with the tail (`TAIL` entries) on open, on an agent-state change and every `RUNNING_POLL_MS` while
  the last entry is a running tool; `version` counts the reads; `bodyOf` / `imageOf` by id.
- The owner's session: 32 776 lines; the view shows 200.

## Target

1. **Protocol** (`src/lib/protocol/transcript.ts`): `transcript.read { pane, tail?, before? }`; `before` is an
   optional **entry id** the client holds (the `ENTRY_ID` rule, `:131`), validated at the server edge in
   `parseTranscriptCall` (`:134-153`; the read branch gains `before`); the reply gains `nextBefore: string | null`
   (`TranscriptResult`, `:112-119`): the first entry **kept**'s id, or `null` when the reply starts at the
   file's first entry. Same entry shape. Old adapters answer without `nextBefore`.
2. **Adapter** (`adapter/transcript.ts`): with `before`, the offset is `Number(before.slice(2))` (as `image`
   does, `:224`); the window is `[max(0, offset − 4 MiB), offset)` — the same read, drop-partial-first-line,
   `keepLast(tail × 3)`, parse, `-tail`, `fitReply` path as `readTail` (one function, two ends). `truncated =
   from > 0 || entries dropped before the kept ones || fit.truncated`; `nextBefore = fit.entries[0]?.id ?? null`,
   and `null` exactly when `from === 0` and no entry was dropped before the first kept one. A window that
   holds no entry answers `entries: [], nextBefore: null` (the file's start, or an id past the end).
3. **`transcript.entry` falls back to the file**: bodies are still cached per pane, but a miss (another page
   was read since, or the 60 s TTL) reads a window from the id's offset — as `image` does (`:209-225`) — and
   returns that entry's body (`entry_not_found` only when the file no longer has an entry there). Without this,
   a tool call in the tail stops opening after an earlier page was read. The cache line and TTL stay.
4. **Client** (`use-transcript.ts`): `earlier: TranscriptEntry[]` (per pane, dropped with the pane) above
   the live tail; `loadEarlier()` sends `before = earlier[0]?.id ?? entries[0]?.id ?? null`; `nextBefore`
   from each reply is kept (`null`, or `undefined` on an old adapter → "No earlier entries", never asked
   again for that pane); the 4 s poll's `load()` never touches `earlier`. `TranscriptList` draws
   `earlier ++ entries` (`WorkbenchChatView.tsx:218`).
5. **Trigger** (`WorkbenchChatView.tsx`): a scroll listener on the same element `useFollowBottom` uses
   (`ChatTranscript.tsx:270-283`): within 96 px of the top while `nextBefore` is set → `loadEarlier()`; while
   loading a one-line "Loading…" row at the top (`chat.loadEarlier`, `aria-busy`); on arrival the entries are
   prepended and `scrollTop` is increased by the height the new rows added (a `ResizeObserver` on the list), so
   the line under the reader's eyes stays there. When `nextBefore === null` and `earlier.length > 0`, the top
   row reads "No earlier entries" once (`chat.noEarlier`); the existing `workbench.chatEarlier` note (`WorkbenchChatView.tsx:215-217`)
   stays for a tail that is cut without an earlier page yet.
6. The outline (05) counts both lists; find (05) scans both.
7. `data-testid`: `chat.loadEarlier` (the row; `aria-busy` while loading), `chat.noEarlier`.

## Rules it must keep

- Law 8: every reply ≤ 262 144 B on the wire; the JSON budget is 200 KiB; the cut is at an entry boundary.
- No host path travels: `before` is a number the client got from a reply.
- Scope `act` (ticket 18): a session can hold secrets; unchanged.
- The 4 s poll and the images (`transcript.image` by id + offset) keep working; `hasBody` entries from an
  earlier page fetch their body by id as today (`transcript.entry { pane, id }` reads from the file at the
  offset, so it works for earlier pages too — verify in the adapter test).

## Acceptance

- [x] `test/transcript.test.ts` (+1): `before` optional and an entry id; `""`, `"x:1"`, `"t:"`, a non-digit
      offset → `invalid`; `before` without `pane` → `invalid` (the existing rule); `tail` and `before` together
      are accepted.
- [x] `test/transcript-adapter.test.ts` (+5): a 600-line fixture → tail 50 (`nextBefore` = the 551st line's
      offset) → `before` that → the previous 50, in order, `truncated: true` → again → reaches the start,
      `nextBefore: null`; a page whose entries over 200 KiB is cut at an entry boundary, its frame (the
      `encode()` used in `git-adapter.test.ts`) is ≤ 262 144 B and `nextBefore` = the first kept id (asking
      with it returns the entries that were dropped, no gap); `transcript.entry` by id works for an entry
      of an earlier page **after** a newer read replaced the cache, and for one of the tail after an earlier
      page was read (the fallback); a `before` past the file's end answers `[]` with `nextBefore: null`;
      ids stay byte offsets when the window starts mid-file after a multi-byte line.
- [x] `test/transcript-client.test.ts` (pure model, or the existing client test file): an old adapter's reply
      (no `nextBefore`) → "No earlier entries" after one try and never asked again for that pane; `earlier`
      survives a `version` change; `loadEarlier` sends `earlier[0].id`.
- [x] `shell` suite (`workbench-chat`), new step: with the fixture session of 600 lines, scroll to the top →
      the "Loading…" row → 50 more rows and the first line the reader saw is still at the same y.
- [x] `npm test` green; kit-usage PASSED.

## Open

- Not covered by a test: "ids stay byte offsets when the 4 MiB window starts mid-file after a multi-byte line" —
  every fixture is under 4 MiB, so `from` is always 0. The parser's partial-first-line skip is the existing code
  path (unchanged by this ticket), but the claim is not proven.
- The transcript is the file as the agent wrote it (ticket 18, Open): a `/clear` or compaction leaves earlier
  turns in the file; "earlier" means earlier in the file, not in the current context. The view's note says so.

## Comments

- 2026-12-14 — claimed by the parent Pi on the owner's word ("cho các subagent chạy task, bạn review"). Dispatched as a handoff worker (Pi, `chiase/deepseek-v4.1-flash`, thinking max) on branch `learn-06-transcript-earlier` from `herdview-v2-learn`; brief `/tmp/hv-learn/brief-06.md`. Runs beside 01: the two share only the i18n and testid registries; the parent merges.
- 2026-12-14 — dispatched: worker `1ec957ed` (Space `wZ`), checkout `~/.herdr/worktrees/herdgate/learn-06-transcript-earlier`, base `herdview-v2-learn` @ `ebf7be7a`; policy `rate_limit:retry 3 in 3-5m; *:stop`. Waiting for the callback.
- 2026-12-14 — **closed by the parent Pi** (the worker `1ec957ed` hit `response_limit` three times; its protocol
  edit was correct and became part of this). Commits `11e71f0e` (server) and `988a6301` (client) on
  `herdview-v2-learn`, merged into `main` as `4a3f7c19` and pushed (`537b26f8..4a3f7c19`). Commands and results:
  `npm run typecheck` clean; `npm run typecheck:test` 75 errors = base (diffed per file); `npm test` 1487 tests,
  0 fail; `npm run kit-usage` PASSED (Workbench 7 933 / 8 250); full `node scripts/verify.mjs --out
  /tmp/hv-learn-full` at `51928c0a`: **38 pass / 0 fail / 0 timeout / 4 skipped** (real-fixture suites), report
  sha256 `f5b999c5…`. Real-adapter smoke on the review instance (7475 → the real Herdr, pane `1`): tail 166
  entries with the Load earlier control, after one scroll to the top 305 entries, control still offered
  (`/tmp/hv-learn-06/real/{before,after}-1440.png`). Deployed 20:04: `herdview-v2-operator.service` (7848, PID
  29739) and `herdview-v2.service` (7475, PID 29750) restarted on the new build; the public URL answers the
  Cloudflare Access login (302) as before. Deviations: the UI step is its own suite `chat-earlier` (200-entry
  pages, the UI's own `TAIL`, not 50); the "old adapter" and "survives a version change" claims are proven by
  `chat-earlier.test.ts` and the Firefox suite, not a `transcript-client.test.ts`. One pre-existing local
  artifact moved: `herdview_v2/public/review/` (excluded via `.git/info/exclude`, kit-first ticket 10 review
  pages with `#rrggbb` literals) failed `tokens.test.ts` on this checkout and was served by both instances;
  now at `/tmp/hv-review-pages/review/`.

