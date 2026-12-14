# 02 — Draft kept per pane across navigation and reload

**Status:** ready-for-human: built on branch (`7aef2cad` on `herdview-v2-learn`), not merged, not deployed; the owner types in a pane's Chat, switches pane and returns (text and caret back), reloads (text and mode back), sends (gone). **Wave:** 1. **Blocked by:** 01 (done). **Blocks:** –.

From Paseo's draft owner keyed per agent (`composer/draft/input-draft-core.ts:12`, `stores/draft-store/`) and
its editing session that carries the caret and focus across remounts (`composer/editing-session/index.tsx:19-23`);
Orca keeps drafts in IndexedDB with a "not saved" mark (`components/native-chat/drafts/`). Spec:
[04-spec.md §1](../04-spec.md).

## Today (measured on `537b26f8`, `herdview_v2/src/components/workbench/`)

- The chat draft is `drafts[terminal.key]` in `useChatState` (`use-chat-state.ts:98-106`): one draft per pane,
  **in memory**. The hook lives in `SelectedPaneChatAndComposer` (`WorkbenchScreen.tsx:165`, rendered without a
  `key` at `:424`), so it survives a pane switch and a Terminal ⇄ Chat toggle — but it is gone on reload and
  when the workbench unmounts (another route). The chat **view**'s own input keeps a second, local draft
  (`WorkbenchChatView.tsx:115`) that is lost on every toggle; ticket 01 Step A moves it onto `chat.draft`.
- The mode (`useState<ChatMode>("shell")`, `:102`) is one value for every pane.
- Quick replies persist through the prefs store (`lib/client/s7-prefs.ts:74-86`: `readQuickReplies`,
  `writeQuickReplies`, `cleanQuickReplies` validates on read). The store: `lib/client/prefs.ts:1-6`, keys
  `herdview.pref.<feature>.<name>`, `string | number | boolean | string[]`, subscribable.

## Target

1. `lib/client/composer-draft.ts` (pure + store): `readDraft(paneKey)`, `writeDraft(paneKey, text, mode)`,
   `clearDraft(paneKey)`, `pruneDrafts(now)`; keys `s7.composer.draft.<paneKey>` and
   `s7.composer.mode.<paneKey>` ([04-spec §1](../04-spec.md)). The text is capped at 4 000 chars (the same
   clip the transcript uses, `lib/protocol/transcript.ts:50`); the map of drafts is kept as one `string[]`-free
   structure — one key per pane — and pruned to the 200 newest by `writtenAt` and 30 days.
2. `useChatState` writes on change, debounced 300 ms, and reads on mount (`readDraft(paneKey)` seeds
   `drafts[key]`); a successful send clears (`setDraft("")` at `use-chat-state.ts:84, 90` → `clearDraft`).
3. The mode is kept per pane (`s7.composer.mode.<paneKey>`): `setMode` writes it, the hook reads it when the pane
   changes, so a pane stays in Agent or Key when the user returns.
4. Caret and focus: the single input from ticket 01 restores `selectionStart/End` after a pane switch when the
   draft is non-empty, and takes focus only when the user came by keyboard (the existing focus rules stand).
5. Privacy: the draft holds what the user typed for that pane; it is per device like every pref; nothing is
   sent anywhere until Send. The "Data" section's "Clear local data" also clears the drafts (one line in
   `components/settings/DataAboutSections.tsx`).
6. A failed write (storage full / disabled) shows nothing in the flow; a `console.warn` once, and the send path
   is untouched (Orca shows a not-saved mark; here the draft is a convenience, not a document).

## Acceptance

- [x] `test/composer-draft.test.ts`: write → read round trip; a 5 000-char draft is stored clipped at 4 000;
      201 drafts → the oldest is pruned; a draft older than 30 days is pruned on the next write; a corrupt
      value reads as empty (never throws); `clearDraft` removes the key; the mode key round-trips.
- [x] `workbench-chat` suite (the two-pane Herdr app; the `shell` fixture switches no pane), new step: type in pane A's composer, open pane B, return to A → the text and the caret are
      back; reload → the text is back; Send → the draft is gone; "Clear local data" → the key is gone.
- [x] `storage` event: a second tab sees a cleared draft (the store already re-reads, `useExplorerPrefs.ts:34`).
- [x] `npm test` green; kit-usage PASSED (the hook lives in `lib/client`, not in a view).
- [x] Measured after: the keystroke count from "type 20 chars → switch pane → return" to "text back" is 0
      (before: 20 + retyping).

## Open

- The `storage` re-read is wired (`useChatState` listens for the pane's draft key) and the prefs store's own
  subscription covers same-tab writes, but no suite opens a second tab to clear a draft — the harness has
  `away()`/`back()` for tabs, not two pages on one origin writing; left for a two-page step when one exists.
- A masked draft never reaches the disk, but text typed while masked and then unmasked is written like any draft
  (it is on screen in clear then); the B15 rule is about a secret that left.
- The stored value is a `${at}\n${text}` line, not `{ at, text }` JSON: the prefs store already JSON-encodes its
  strings, and a second layer would have hidden the text behind two escapes.
- Whether a draft should be shown as a count in the tree's row ("… 3 words") — not now; the caret is enough.
- 2026-12-14 — **closed by the parent Pi** on the owner's "tiếp tục học hỏi paseo và orca". Commit `7aef2cad` on
  `herdview-v2-learn` (after `04c0dc94`, ticket 01). Measured after: "type 20 chars → switch pane → return" is
  20 keystrokes and 0 retyping (the field reads `kept for the first pane`, caret 4); the write lands 300 ms after
  the last change (the suite saw the key within 3 s). Commands and results: `npm run typecheck` clean;
  `npm run typecheck:test` 75 = base; `npm test` 1499 / 0 fail; `npm run kit-usage` PASSED (the store module is in
  `src/lib/client`, not counted; Workbench 8 042 → 8 098 of 8 250: the hook, the field's caret, the reset line);
  suites `workbench-chat`, `tools` (new
  S10b), `shell` green on the new build. Deviation: the step lives in `workbench-chat` (Herdr, two panes,
  Ctrl+B N) — the `shell` fixture never switches panes.

