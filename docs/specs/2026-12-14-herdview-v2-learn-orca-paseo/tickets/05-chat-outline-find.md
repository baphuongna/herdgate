# 05 — Outline rail and find in chat

**Status:** ready-for-human: built on branch (`9019c4bf` on `herdview-v2-learn`), not merged, not deployed; the owner
opens Chat on a pane with three or more prompts at ≥ 1 024 px and sees the rail on the right (the tick of the turn in
view inked), hovers it for the list, clicks a prompt to jump, presses Ctrl+F in the chat (not in the composer) and
steps through the matches; on the phone the top "⋯" menu's "Find in chat". **Wave:** 2. **Blocked by:** 04 ✓. **Blocks:** –.

From Paseo's chat outline (`paseo/packages/app/src/agent-stream/chat-outline/`: a rail of ticks, one per
prompt, **capped at 24** (`geometry.ts:9`), partitioned proportionally (`model.ts:78-81`); hover or keyboard
opens a list of the prompts, 320 px wide, 11 rows (`geometry.ts:14-16`); a touch tap opens the list, mouse and
keyboard jump (`model.ts:67-70`); only a long chat shows it (`model.ts:74`)) and its find with exact positions
and honest stop reasons (`agent-stream/chat-find/model.ts:4-21`). Spec: [04-spec.md §5, §6](../04-spec.md).

## Today (measured on `537b26f8`, `herdview_v2/src/`)

- No outline, no find in the chat view (`grep -rl 'findInChat\|chat-find' src` → 0 files). The files editor
  has a find bar (`files-editor-find`, opened by Ctrl/Cmd+F on `.cm-content`, testid `files-editor-find`).
- The transcript holds the loaded entries in memory (`use-transcript.ts`: `entries`, `version`); the owner's
  own pane showed 200 entries of a 32 776-line session (ticket 18).
- `MessageBubble` for a user line (`components/workbench/ChatTranscript.tsx:148-169`) — the natural anchor of a
  "prompt".

## Target

1. **Outline rail** (desktop only: ≥ 1 024 px and the chat view ≥ 480 px wide): a 12 px rail on the chat
   view's right edge, inside the scroller's padding; one tick per `user` entry, capped at 24 (more prompts →
   proportional ticks, each covering a range); the tick of the turn in view is `--aui-ink`, others
   `--aui-line`; hover or keyboard focus opens a list of the prompts (the first 80 chars of each user line,
   its age) at most 11 rows, scrollable; click / Enter jumps to that bubble (and the rail's tick updates via
   the existing scroll listener, an `IntersectionObserver` per bubble like Settings does,
   `components/settings/SettingsContent.tsx:101-114`). Shown only when ≥ 3 prompts.
2. **Find in chat**: Ctrl/Cmd+F while the focus is inside the chat view (not the terminal, not the composer's
   textarea) opens the same find bar component the editor uses (`chord`-based, testid `chat.find`): a text
   field, "n / m", previous, next, close (Escape); matches over the loaded entries' **visible text** (user
   text, assistant prose, tool `summary`), case-insensitive, diacritic-insensitive for Vietnamese (NFD strip);
   the match count is exact for what is loaded, and the bar says "in the last {n} entries" so it never
   overclaims (L10) when `truncated` is true; Enter = next, Shift+Enter = previous; a match scrolls its
   bubble into view and flashes it with the same highlight Settings uses (ticket 09's class).
3. `data-testid`: `chat.outline`, `chat.outlineList`, `chat.outlineTick` (with `data-index`), `chat.find`,
   `chat.findNext`, `chat.findPrev`, `chat.findInput`, `chat.findCount`.

## Rules it must keep

- O2 JS budget: no new dependency; the rail is plain DOM, the find is a string scan over ≤ 400 entries.
- The rail never covers text: the scroller's right padding grows by 16 px only while the rail is shown.
- Phone: no rail; find through the top "⋯" menu's "Find in chat" item (O5 keeps the dropdown).

## Acceptance

- [x] `test/chat-outline.test.ts` (5): 5 prompts → 5 ticks; 48 → 24 ticks of two, 50 → 24 ticks of two or three,
      contiguous and covering all; the prompt in view from scroll offsets (the start, the end, the heading passed);
      fewer than 3 prompts → no rail; prompts clipped to 80 characters.
- [x] `test/chat-find.test.ts` (4): matches over the three kinds of text in order, each occurrence counted; "Tieng"
      finds "Tiếng" (and "Đi" → "di"); the count over what is loaded; nothing → no match. The "last {n} entries" note
      is the bar's: measured in `composer-fixture` ("sidebar" → "1 / 200" and the note at 320 / 390 / 720).
- [x] `shell` suite (the one with the transcript fixture), new steps: a real hover → the 320 px list with the three
      prompts and their ages; click the first prompt → its bubble at the top edge, tick 0 inked; a tick click and
      ArrowUp + Enter jump too; Ctrl+F → the bar with the field focused → "npm test" → 1 / 16, the row flashing in
      view → Enter 2 / 16 (scrolled) → Shift+Enter and the buttons → Escape closes and the focus is on the view; the
      pane menu's "Find in chat" opens it; "Find in pane" in Terminal view; no bar from the composer's field.
- [x] Shots in `05-shots/`: the rail and the open list at 1440 dark and light, the bar with a match at 1440, the bar
      from the menu at 390 — eye-checked (the buttons fade in from disabled over 140 ms; the shots wait for it).
- [x] `npm test` 1517 / 0 fail / 1 skipped; kit-usage PASSED (Workbench 8 140 / 8 250; the rail and the find live in
      `src/ui/chat/`, the shared bar in the kit layer, 12 files).

## Open

- Whether find should extend into tool bodies (fetched by id) — not now; summaries only.
- "The same find bar component the editor uses" did not exist: the editor's bar was inline. It is lifted into
  `src/components/kit/FindBar.tsx` (text-field + button; the editor's case / regex / replace toggles in its `extra`
  slot, its replace row as children) and the editor uses it — the `tools` suite's editor-find step stays green.
- The prompt in view is one rule with three cases, measured from the scroller's offsets on scroll (once a frame) —
  not an `IntersectionObserver` per bubble: nothing scrolled → the first; at the end of the transcript → the lowest
  prompt that entered the viewport (the running turn, however short: a reader stuck at the end of a session watches
  "sửa lại test", not the turn before it); elsewhere → the heading at or above the top edge (48 px of bias), as
  Settings does. A single "heading passed" rule would ink the previous turn through most of a live turn.
- `--aui-line` is not a token; idle ticks are `--aui-border`, the active one `--aui-ink`.
- Testids: `chat.find` was taken (`workbench.find` is the terminal's bar), so the bar is `workbench.chatFind`
  (`workbench-chat-find`) with `chatFindInput` / `chatFindCount` / `chatFindPrev` / `chatFindNext`; the rail is
  `workbench.outline` / `outlineList` / `outlineTick` (`data-index` = the prompt the tick starts at).
- The matches are counted and ordered exactly, but not marked inside the text: the row scrolls into view and flashes
  (`HIT_FLASH_CLASSES`; ticket 09's Settings search should wear the same). Paseo marks the occurrence; marking inside
  the prose renderer (`Prose`, bold and code spans) is a follow-up, the model already returns the original ranges.
- The fold searches the tool row's `summary` (what the row shows after the name), not the name; the assistant text is
  searched as written, so `**` markers count in the positions.
- Ctrl/Cmd+F with the focus in the composer's field is left to the field (Key mode sends it to the pane) as the
  target says; Firefox's own find opens then. Escape closes the bar wherever the focus is and stops the view's
  "Escape → back to the terminal" from firing on the same press.
- On the phone the bar's Previous / Next / Close wrap to a second row under the field and count (the editor's bar
  wraps the same way at 390).
- The list opens centred on the hovered point, clamped inside the rail's span; the active row is scrolled into it.
- Not measured: INP of the rail on a long scroll (one `querySelector` per prompt, ≤ 24, once a frame).

## Comments

- 2026-12-14 — **closed by the parent Pi**. Commit `9019c4bf` on `herdview-v2-learn`. Measured: the rail is 12 px
  wide at the scroller's right edge, the scroller's right padding 32 px while shown (16 otherwise), three ticks with
  `data-index` 0 / 1 / 2 and the one in view inked (rgba .9 vs .14); the list 320 px wide, max 320 px, left of the
  rail; a click puts the bubble at the top edge; the find bar: "npm test" → 1 / 16, Enter → 2 / 16 with a scroll,
  Shift+Enter → 1 / 16, "chay" → 1 / 1, nothing → 0 / 0 with both buttons disabled, Escape → closed, focus on the
  view; `composer-fixture`: "sidebar" → 1 / 200 with "in the last N entries" at 320 / 390 / 720. Commands and
  results: `npm run typecheck` clean; `npm run typecheck:test` 75 = base; `npm test` 1517 / 0 fail / 1 skipped;
  `node scripts/kit-usage.mjs` PASSED; suites `shell` (16 ok), `workbench-chat`, `tools` (25 ok), `chat-earlier`,
  `composer-fixture` green on build `8OGD8KqQBPZkpV5LXI6Wn`; 0 shared 8-word runs against the orca/paseo docs (the
  paseo outline / find sources are not in the local source-refs; the docs are). Not run: the full `verify.mjs` and the
  `--real` suites — both await the merge.
- 2026-12-14 — **full verify at `44a8d07c` with `--real`** (`node scripts/verify.mjs --out /tmp/hv-learn-01-05-full
  --real`, 1 140 s, report sha256:989dd3016828…): 42 pass, 0 fail, 1 timeout, 0 skipped — the four real-fixture suites
  included (terminal-real, terminal-native, insights-real, terminal-pi). The one timeout is `s6c-machines`: its log
  holds only "Firefox BiDi did not start" (the browser's launch, before any step) and the process then sat out its
  900 s; run alone on the same build (`node test/ui/s6c-machines-firefox.mjs /tmp/hv-learn-01-05-full/build/web`) it is
  `s6c-machines ok` in 11 s. A second full run with `--at 44a8d07c` failed in its own build lane ("Could not find the
  Next.js package" from a detached checkout with linked node_modules) — a harness limit, recorded; the clean full run
  is repeated in-tree at the learn-07 commit.
