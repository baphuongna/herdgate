# 04 — Chat display: Full / Collapse tool calls / Collapse turns, with a summary line per turn

**Status:** needs-triage. **Wave:** 2. **Blocked by:** 01. **Blocks:** 05.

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

- [ ] `test/chat-display.test.ts`: grouping (a session of 3 turns, one live); the three levels' projections;
      an open row keeps its turn open after the level changes; a live turn is flat in every level and folds
      when its last call completes; the summary text ("7 tools · 2m 10s"); an error badge on a failed turn;
      the default pref is `collapse-tools`.
- [ ] `shell` suite (`workbench-chat`), new steps: set `collapse-turns` in Settings → the fixture transcript
      shows 2 summary rows + 1 live turn; click a summary → its rows; the reading position is kept when a
      fold arrives while detached.
- [ ] Shots at 1440 and 390, dark and light, for the three levels, eye-checked.
- [ ] `npm test` green; kit-usage PASSED.

## Open

- Paseo's "Auto expand reasoning" has no counterpart: the parsers skip thinking entries (ticket 18). Nothing
  to expand.
