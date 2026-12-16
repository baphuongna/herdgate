# 04 — Chat display: Full / Collapse tool calls / Collapse turns, with a summary line per turn

**Status:** ready-for-human: built on branch (`c5665243` on `herdview-v2-learn`), not merged, not deployed; the owner
opens Chat on a pane with a few turns, switches Settings › Appearance › Chat display between the three levels and
sees the ended turns fold into "N tools · duration" rows, the running turn stay open, and the reading position hold
when a fold lands. **Wave:** 2. **Blocked by:** 01 ✓. **Blocks:** 05.

From Paseo's **Chat display** setting (`paseo/packages/app/src/i18n/resources/en.ts:3177-3183`: *How much of
an agent's work the chat shows* — Full / Collapse tool calls / Collapse turns; `screens/settings/chat/
chat-section.tsx:43-61`), its fold model (`agent-stream/turn-collapse/model.ts:18-50`: the **latest turn
renders flat while it runs and folds when it ends**; turns that ended with a call left open stay as they ran;
unchanged summary rows are reused so a row re-renders only when its item changes) and its runs
(`tool-calls/detail-level/grouping.ts`, `overview/`). Spec: [04-spec.md §1, §5](../04-spec.md). Decision L4.

## Today (measured on `537b26f8`, `herdview_v2/src/`)

- Entries: `user`, `assistant` (`id`, `text`, `at`), `tool` (`id` = byte offset, `name`, `summary`,
  `status ok|error|running`, `hasBody`, `imageCount`, `durationMs`) — `lib/protocol/transcript.ts:64-88`.
- `TranscriptList` (`components/workbench/ChatTranscript.tsx:240-268`) draws every entry in order;
  consecutive tool calls share one card, each a `ToolRow` that opens to input / output (`:171-238`).
  There is **no turn grouping and no setting** (`grep -rn 'detailLevel\|detail-level' src` → 0 files).
- The live poll: 4 s while the last call is `running` (`components/workbench/use-transcript.ts:95-100`).

## Target

1. `lib/client/chat-display.ts` (pure): `groupTurns(entries, live)` → `Turn[] { id, user, assistant[], tools[],
   open }` where a turn starts at a `user` entry and holds what follows until the next `user` entry; the last
   turn is `live` while its last tool is `running`. `projectTurns(turns, level, openRows)` → the rows to draw:
   - `full`: as today, every tool row.
   - `collapse-tools` (**default**, today's look): consecutive tools in one card, a row each (unchanged).
   - `collapse-turns`: each ended turn is a **summary row**; the live turn is flat; a turn the reader opened
     stays open (its id in `openRows`) until it is closed; a turn that ended with a tool row open stays open.
2. **Summary row** (a `ToolRow` sibling, same rail): "{n} tools · {duration}" where `n` counts the turn's tool
   entries and `duration` is the sum of the real `durationMs` (formatted with the existing `compactAge`-like
   helper); when the turn's last tool `status` is `error` the row carries the kit `badge` "error"; when a
   turn has no tools, no summary (its prose stays). Click → the turn's rows, with the disclosure keeping the
   row's screen position (Paseo `agent-stream/disclosure.tsx:3-11`).
3. `chat.display` pref ([04-spec §1](../04-spec.md)); Settings › Appearance gets a `SegmentedControl` row
   "Chat display" (default "Collapse tool calls"); the chat view reads it live.
4. `data-testid`: `chat.turnSummary` (with `aria-expanded`), `chat.displayLevel` on the setting.

## Rules it must keep

- L4: with the default, the DOM is the same as today, so `workbench-chat`, `shell` and `tools` steps do not
  change.
- Follow-bottom (ticket 03) keeps working across a fold: a fold that happens above the viewport must not move
  the reading position (Paseo keeps "which mounted row a folded row replaced"; here: measure the first visible
  row's offset before and after a fold that arrives while the reader is detached; restore it).
- K8: the summary row uses the tool row's classes; no new colour.

## Acceptance

- [x] `test/chat-display.test.ts` (4 tests): grouping (3 turns, one live; a lead turn; live ends with the call); the
      three levels' projections and the card rule; an opened turn; a live turn flat at every level, folded once its
      call completes; the summary text ("5 tools · 2m 10s", "2 tools · 2.5s"); `turnFailed` on a failed turn; the
      default pref is `collapse-tools`, an unknown or corrupt value reads as it.
- [x] `shell` suite (the one with the transcript fixture), new steps: Full via Settings (19 cards) → Collapse turns
      ("2 tools · 359ms", "16 tools · 2.9s Error", the live call flat) → click a summary → its rows under it → click →
      folded; parked on turn 2's card with the reader detached, the level changes above: top 81 → 81 (two 34 px rows
      removed); the live turn ends in the file → the poll folds it, the reader above is unmoved (scrollTop and top).
- [x] Shots: the three levels at 1440 and 390, dark and light, plus the opened and the ended state at 1440 (14 in
      `04-shots/`), eye-checked — the summary sits on the tool rail, the user bubble still hugs the right.
- [x] `npm test` 1508 / 0 fail / 1 skipped; kit-usage PASSED (Workbench 8 118 / 8 250 — the rows moved to
      `src/ui/chat/`, which no view counts).

## Open

- Paseo's "Auto expand reasoning" has no counterpart: the parsers skip thinking entries (ticket 18). Nothing
  to expand.
- An opened turn keeps its summary row as the disclosure (`aria-expanded="true"`, the rows under it). The target's
  "stays open until it is closed" needs a handle to close it; a projection that replaced the summary with the rows
  had none.
- `full` is a card per call. The target's "full: as today, every tool row" would draw the same DOM as
  `collapse-tools` ("today's look"); the two levels must differ somewhere, and Paseo's Full differs exactly here.
- Testids: the file has no `chat` group, so `chat.turnSummary` is `workbench.turnSummary` (`workbench-turn-summary`,
  as `chat.jumpLatest` went in 03) and `chat.displayLevel` is `settings.displayLevel` (`settings-chat-display`).
- The place-keeping takes a snapshot only when the level, the open set or the live turn changes. A prepended page
  (learn-06) already moves the scroller by the page's height; a snapshot there would move it twice. Measured: the
  fold above the reader (level change) and the fold below (the live turn ends) — not measured: a reader *inside*
  the live turn when it folds; the rows above and below vanish together and the content is shorter than the scroller
  can scroll, so the browser clamps to the end and the new summary is the last thing in view.
- Paseo reuses unchanged summary rows so a row re-renders only when its item changes; here the rows are keyed by id
  (byte offsets) and React keeps the DOM nodes, but there is no memo on the summary — not needed at 200 entries.
- The turns the reader opened are kept by id for the life of the view; an id is a byte offset, so a turn of a new
  session file that lands on the same offsets would open. Not seen; a per-file key would close it.
- After a change the kit toaster's "Saved: Chat display" covers the composer for its 4 s (every Settings row does
  this; on the phone it covers the whole bar). The suite waits it out before the shots. A finding for ticket 11
  round 2: where the saved toast should sit on the phone.
- The error badge reads "Error" (sentence case like the other badges), not "error".
- The live turn folds on the next 4 s poll after its call completes (the suite waited ≤ 15 s for it; the running
  poll is ticket 18's law).

## Comments

- 2026-12-14 — **closed by the parent Pi**. Commit `c5665243` on `herdview-v2-learn`. Measured: the default level's
  DOM is the one before (3 cards, 19 rows, no summary row; `chat-earlier` and `composer-fixture`, which count the
  column's children, green); Collapse turns folds 2 ended turns into "2 tools · 359ms" and "16 tools · 2.9s" with
  the kit Badge "Error" on the failed one, the live call stays a row; the reading position across a fold above:
  top 81 → 81 with two 34 px rows removed; a fold below moves nothing (scrollTop and top equal). Commands and
  results: `npm run typecheck` clean; `npm run typecheck:test` 75 = base; `npm test` 1508 / 0 fail / 1 skipped;
  `node scripts/kit-usage.mjs` PASSED; suites `shell` (15 ok), `workbench-chat`, `tools` (25 ok), `chat-earlier`,
  `composer-fixture` green on build `4X4_eF0aJ2oQDphbKHr8c`; the source-refs check: 0 shared 8-word runs against the
  orca/paseo docs and the cited paseo sources (the first hint wording shared two — reworded). Not run: the full
  `verify.mjs` (last full at the 01+02 state, 38 / 0 / 4) and the `--real` suites — both await the merge.
