# 05 — Outline rail and find in chat

**Status:** needs-triage. **Wave:** 2. **Blocked by:** 04. **Blocks:** –.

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

- [ ] `test/chat-outline.test.ts`: 5 prompts → 5 ticks; 48 prompts → 24 ticks with the right ranges; the tick
      of the prompt in view is found from scroll offsets; < 3 prompts → no rail.
- [ ] `test/chat-find.test.ts`: matches over the three kinds of text; "Tieng" finds "Tiếng"; count "n / m";
      the "last {n} entries" note when truncated; no match → "0 / 0" and no jump.
- [ ] `shell` suite (`workbench-chat`), new steps: hover the rail → the list; click the third prompt → its
      bubble is in view; Ctrl+F → type → next / prev → Escape closes and focus returns to the view.
- [ ] Shots at 1440 dark / light with the rail and the list open; eye-checked.
- [ ] `npm test` green; kit-usage PASSED.

## Open

- Whether find should extend into tool bodies (fetched by id) — not now; summaries only.
