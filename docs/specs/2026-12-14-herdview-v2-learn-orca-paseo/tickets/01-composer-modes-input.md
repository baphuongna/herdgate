# 01 — Composer: one mode table, a growing input, Enter / Shift+Enter and a "Send shortcut" setting

**Status:** needs-triage. **Wave:** 1. **Blocked by:** –. **Blocks:** 02, 03, 04, 11.

From Paseo's `composer/input-mode.ts:13-45` (one composer, a presentation table per mode) and
`screens/settings/general/sending-section.tsx:40-51` (Send shortcut); Orca's "pre-reserve the space a swap
will occupy" (`docs/STYLEGUIDE.md:82`). Spec: [04-spec.md §3.1, §1, §5](../04-spec.md).

## Today (measured on `537b26f8`, `herdview_v2/src/`)

- Three modes, `ChatMode = "shell" | "agent" | "key"` (`components/workbench/use-chat-state.ts:14`); what
  differs between them is decided by props and branches in `components/workbench/WorkbenchComposer.tsx`
  (570 lines): the desktop input at `:361-372`, a second one for the phone at `:527-537`.
- Both are `<input type="text">`: Enter sends, a line break cannot be typed, there is no setting.
- The draft is `useState("")` (`:229`) — ticket 02.
- The send gate: `busy` + `blockedReason` (`use-chat-state.ts:40-56`); Mod+J toggles the view with IME
  guards (`isComposing`, keyCode 229, `:28`).
- Attachments, mentions and dictation exist (`components/workbench/ComposerExtras.tsx`), quick numbers
  (`WorkbenchComposer.tsx:460-467`), the mode switch Shell / Text / Key.

## Target

1. `components/workbench/composer-mode.ts` (pure): `ComposerMode`, `ComposerModePresentation`,
   `COMPOSER_MODE_PRESENTATION` as in [04-spec §3.1](../04-spec.md#31-composer-mode-table-ticket-01). Every
   difference between the modes is one row of that table; `WorkbenchComposer` reads it and keeps no mode
   branch of its own.
2. One input component for desktop and phone: the kit `TextArea` (`minRows = 1`, `maxRows = 8` in agent
   mode on desktop; `maxRows = 1` in shell / key mode and everywhere on the phone, so the phone keeps today's
   single line). It keeps the terminal's IME guards and `inputmode`.
3. **Send shortcut**: `s7.composer.sendShortcut` = `enter` (default) | `mod-enter`. Enter sends and
   Shift+Enter breaks the line (agent mode only); with `mod-enter`, Ctrl/⌘+Enter sends and Enter breaks the
   line. Shell and key modes never break lines (the pane would read them as commands).
4. The pane's `working` state shows in the composer as one line under the input: "{agent} is running — this
   is typed into the pane" (`model.ts:13`), with the send button enabled (O4: send now).
5. Settings › Terminal gets a `SegmentedControl` row "Send shortcut" with the hint from §5.
6. `data-testid`: `composer.input` on the single input (the suites' `workbench.inlineInput` stays as an
   alias on the same element); `composer.sendMode` on the setting.

## Rules it must keep

- K11: what is sent from Chat is typed into the pane; the Shell / Text / Key semantics are unchanged.
- IME: `isComposing` / 229 guards before Enter is read (`use-chat-state.ts:28`); the `ime` suite stays green.
- The phone composer (ticket 10: 44 px cells, quick numbers) is unchanged in look.
- L9: the send button is disabled at once; its label does not change width when busy (a fixed `width`).

## Acceptance

- [ ] `test/composer-mode.test.ts`: for every field of `ComposerModePresentation`, the three modes' values
      are the ones in the table; a mode without a branch in the component (grep: no `mode ===` in
      `WorkbenchComposer.tsx` outside the table read).
- [ ] `shell` suite: in agent mode Shift+Enter inserts `\n` and does not send; Enter sends; with the pref
      `mod-enter`, Enter inserts `\n` and Ctrl+Enter sends; in shell mode Shift+Enter sends. IME composition
      + Enter does not send (the existing step).
- [ ] `tools` suite: the Settings row changes the pref and the composer follows without a reload.
- [ ] Shots at 1440 and 390, dark and light: the grown input with 4 lines in agent mode; the phone unchanged.
- [ ] `npm test` green; `kit-usage --check` PASSED (workbench: `WorkbenchComposer.tsx` shrinks; the new
      `composer-mode.ts` is counted under workbench).
- [ ] Measured after: `WorkbenchComposer.tsx` line count and the number of `mode ===` branches (before: 570
      lines; count recorded in Comments).

## Open

- Whether the hint under the input should also offer "Open Agents" when the pane is a worker (not now).
