# 01 — Chat composer: one mode table, one field for the view and the sheet, Enter / Shift+Enter, a "Send shortcut" setting

**Status:** claimed. **Wave:** 1. **Blocked by:** –. **Blocks:** 02, 03, 04, 11.

From Paseo's `composer/input-mode.ts:13-45` (one composer, a presentation table per mode) and
`screens/settings/general/sending-section.tsx:40-51` (Send shortcut); Orca's "pre-reserve the space a swap
will occupy" (`docs/STYLEGUIDE.md:82`). Spec: [04-spec.md §3.1, §1, §5, §6](../04-spec.md).
*Corrected 2026-12-14 after re-measuring: the workbench has three input surfaces, not one (table below).*

## Today (measured on `537b26f8`, `herdview_v2/src/components/workbench/`)

| # | Surface | Input | Draft owner | Modes | Enter |
|---|---|---|---|---|---|
| 1 | **Terminal inline composer** (under the terminal; key bar + quick 1/2/3 + switch) `WorkbenchComposer.tsx` (570 lines) | `<input type="text">`, desktop `:361-372`, phone `:527-537` | local `useState("")` `:229` — one for every pane | `ReplyKind` shell / text / key = **how the text is delivered** (`components/agents/agents-model.ts:14-31`: `line` = text + Enter, `paste` = text only, `keys` = key labels) | submits the form |
| 2 | **Chat sheet** (dialog: Mod+J `use-chat-state.ts:24-35` or the ⋯ button `WorkbenchComposer.tsx:394-402`) `ChatSections.tsx` | kit `TextArea`, `minRows 2 maxRows 8` (`DraftField` `:68-97`) | `useChatState` → `drafts[paneKey]` `:99`, in memory inside `SelectedPaneChatAndComposer` (`WorkbenchScreen.tsx:165`, no `key` → survives a pane switch and Terminal ⇄ Chat; gone on reload) | `ChatMode` shell / agent / key (`use-chat-state.ts:14`; `ModeButtons` `ChatSections.tsx:50-64`, Agent only on the `tui` backend) | Enter sends, Shift+Enter breaks, IME guards `:83` |
| 3 | **Chat view composer** (bottom of the Terminal ⇄ Chat view) `WorkbenchChatView.tsx:372-407` | `<input type={secret ? "password" : "text"}>` `:378-388` — **one line** | local `useState("")` `:115` → **lost on every Terminal ⇄ Chat toggle** (the view unmounts, `WorkbenchScreen.tsx:168`) and on a pane switch (the effect `:231-244` returns to the terminal) | **none**: always `sendPromptOrText(…, { asAgentPrompt: false, submit })` `:127-139` | submits the form |

Also on surface 3: the tools bar behind the ⋯ toggle (`:326-371`: attach, dictation, secret, paste on `tui`,
peek, quick replies, roles, mention — all from `ComposerExtras.tsx`), slash quick-replies (`:145-150`),
Escape with an empty input → back to the terminal (`:167-179`), the note line (`:409-411`).

So the chat the user sees most (3) is the weakest: one line, no mode, draft lost on toggle; the sheet (2)
already has the better field. Surface 1 is the terminal's type-ahead line — one line **by design**; it is
not changed by this ticket.

## Target

Two commits, in this order.

### Step A — one field, one state owner, the mode table (behaviour-preserving except where said)

1. `src/lib/client/composer-mode.ts` (pure; no React; not counted by kit-usage):

   ```ts
   export type ChatMode = "shell" | "agent" | "key";              // moved from use-chat-state.ts, re-exported there
   export type SendShortcut = "enter" | "mod-enter";
   export interface ComposerModeContext { phone: boolean; native: boolean; sendShortcut: SendShortcut }
   export interface ComposerModePresentation {
     monospace: boolean;          // shell, key
     multiline: boolean;          // agent on desktop only (grows to 8 rows); false on the phone; false for shell / key
     spellcheck: boolean;         // agent
     sendAsAgentPrompt: boolean;  // agent
     sendLabelKey: MessageKey;    // composer.send | composer.sendPrompt
     placeholderKey: MessageKey;  // composer.write | workbench.chatPlaceholder (key mode: the key-name hint, built)
     showPasteOnly: boolean;      // shell on the tui backend
   }
   export function composerModePresentation(mode: ChatMode, ctx: ComposerModeContext): ComposerModePresentation;
   export function enterSends(presentation, event: { shiftKey: boolean; modKey: boolean }): boolean;
   ```

   `enterSends`: a composing event never sends (the caller checks `isComposing` / 229 first). When
   `multiline`: plain Enter sends iff `sendShortcut === "enter"`; Mod+Enter sends iff `"mod-enter"`; any other
   Enter is left alone (a line break). When not `multiline`: Enter, Shift+Enter and Mod+Enter all send. The
   attach / dictation / roles / mention / secret / peek tools are offered in **every** mode; a future
   difference must be added as a table field, never as a branch.
2. `ChatDraftField.tsx` (split out of `ChatSections.tsx` `DraftField`): the kit `TextArea` (`minRows 1`,
   `maxRows` 8 or 1 from the table), `font-mono` when `monospace`, `spellCheck` from the table, placeholder
   from the table, the secret mask as today (`:88-95`); `onKeyDown` reads
   `enterSends` after the IME guards. It takes `chat: ChatState` and `field: RefObject<HTMLTextAreaElement>`
   (the sheet's `initialFocus`) and writes `chat.setDraft`; `maxLength = DRAFT_MAX_BYTES` (`ChatSections.tsx:20`,
   32 KiB, kept).
3. **The chat view uses it**: surface 3's `<input>` becomes `ChatDraftField` bound to `chat.draft` /
   `chat.mode` / `chat.secret` (the `chat` prop it already receives, `WorkbenchChatView.tsx:84, 95`); its local
   `draft`, `secret`, `sending` and `sendLine` go; sends go through `chat.send(submit)` (the paste button →
   `chat.send(false)`; the secret button → `chat.setSecret`; errors → `chat.error` line as in the sheet).
   `inputRef` becomes the `TextArea` ref (Escape rule unchanged). `data-testid` stays `workbench.chatInput`
   on the field (now a `<textarea>`); the send button keeps `workbench.chatSend` and calls `chat.send(true)`.
4. **The mode switch comes to the view**: a small chip at the field's left edge (the phone composer's
   pattern, `WorkbenchComposer.tsx:539-545`): `data-testid={TESTID.composer.sendMode}` with `data-mode`,
   label = the sheet's (`composer.shellText` / `composer.agentMode` / `composer.keyboard`), a kit
   `DropdownMenu` of three radio items (Agent disabled when `!native`, as `ModeButtons` does). The sheet keeps
   its `ModeButtons` (`workbench.composerMode`) and both call `chat.setMode`. Default mode stays `"shell"`.
5. The tools bar, slash chips, waiting card, peek panel, the note line: unchanged.

### Step B — Send shortcut setting, agent-running hint

6. `lib/client/s7-prefs.ts`: `SEND_SHORTCUT_PREF = "s7.composer.sendShortcut"`, `readSendShortcut()`
   (validates: anything but `"mod-enter"` reads as `"enter"`), `writeSendShortcut()`; the composer reads it
   with `usePrefState` so the change applies without a reload.
7. Settings › Terminal (`components/settings/TerminalAlertsSections.tsx`, `TerminalSection`): after the
   "Open chat view by default" row (`settings.term.chatDefault`, `:131-136`, a `PrefSwitch`) a `SettingRow`
   "Send shortcut" with the hint, a kit `SegmentedControl` (`className="w-full"`; the file already uses it at
   `:166, 181`) with two options; `data-testid={TESTID.settings.sendShortcut}` (added to the registry, §6).
8. The note line under the field on desktop shows `composer.agentRunning` ({agent} = `meta?.agentName` ??
   the agent mark's program ?? `composer.agentFallback`) while `terminal.status?.state === "working"`
   (`lib/model.ts:13`), else today's `workbench.chatNote`. The send button stays enabled while the agent
   runs (O4) and has a fixed `min-width` so its label never moves (L9).

## Rules it must keep

- K11: what is sent from Chat is typed into the pane; Shell / Agent / Key semantics of `useChatState.send`
  (`use-chat-state.ts:77-93`) are unchanged; surface 1 is untouched.
- IME: `isComposing` / keyCode 229 are checked **before** `enterSends`; the `ime` and `workbench-ime`
  suites stay green.
- The phone chat view keeps its 36 px row (`h-9`) and one-line field (`multiline` is false on the phone).
- `data-testid`s that suites use stay on the same control (`chatInput`, `chatSend`, `chatToolsToggle`,
  `chatToolsBar`, `composerDraft`, `composerMode`, `composerSend`, `composerPaste`, `secretToggle`).
- kit-usage: new logic lives in `src/lib/client` (not counted); `src/components/workbench` does not grow
  (measure before / after: the ceiling is 8 250, measured 7 850 at `537b26f8`).

## Acceptance

- [ ] `test/composer-mode.test.ts`: every field × mode × context (`phone`, `native`) equals the table;
      `enterSends` truth table (multiline × shortcut × shift × mod; non-multiline sends on all three);
      `readSendShortcut` validates. Grep: no `chat.mode ===` / `mode === "agent"` in
      `WorkbenchChatView.tsx`, `ChatDraftField.tsx`, `ChatSections.tsx` outside `ModeButtons`' labels.
- [ ] `workbench-chat` suite: the field is a `TEXTAREA`; in Agent mode Shift+Enter adds `\n` and sends
      nothing (the fixture's input log is unchanged); Enter sends the two lines as one prompt; Terminal ⇄
      Chat keeps the text; the mode chip opens the menu and Key changes the placeholder; in Shell mode
      Shift+Enter sends. The suite's existing steps stay.
- [ ] `tools` suite: Settings › Terminal › Send shortcut → Ctrl+Enter; back in `/w` chat in Agent mode
      Enter adds a line and Ctrl+Enter sends (without a reload).
- [ ] `workbench-ime` and `ime` suites green (IME composition + Enter does not send).
- [ ] Shots at 1440 and 390, dark and light: the chat view with a 4-line agent draft; the phone unchanged.
- [ ] `npm test`, `npm run typecheck`, `npm run kit-usage` green.
- [ ] Measured before / after in Comments: `WorkbenchChatView.tsx` and `ChatSections.tsx` line counts; the
      count of `chatInput` occurrences in the suites (unchanged).

## Open

- Two mode sets with overlapping names: the terminal inline composer's Shell / Text / Key (delivery) and the
  chat's Shell / Agent / Key. Rename one when both are seen together (owner's call).
- Whether surface 1's draft should also join `useChatState` (then a half-typed command follows the pane) —
  ticket 02 decides after measuring.

## Comments

- 2026-12-14 — claimed by the parent Pi on the owner's word ("cho các subagent chạy task, bạn review"). Dispatched as a handoff worker (Pi, `chiase/deepseek-v4.1-flash`, thinking max) on branch `learn-01-chat-composer` from `herdview-v2-learn`; brief `/tmp/hv-learn/brief-01.md`. Round 1 covers both steps (A, B) of the ticket.
- 2026-12-14 — dispatched: worker `de85f4f1` (Space `wY`), checkout `~/.herdr/worktrees/herdgate/learn-01-chat-composer`, base `herdview-v2-learn` @ `ebf7be7a`; policy `rate_limit:retry 3 in 3-5m; *:stop`. Waiting for the callback.
