# Spec — the contracts the tickets share

Every ticket names what it changes in these registries. Nothing here is a new law: K1–K12, Law 8 (every
frame ≤ 262 144 B; a JSON reply budget of 200 KiB), the testid registry (`herdview_v2/scripts/testids.ts`,
once), EN + VI in one commit (`herdview_v2/test/i18n-leak.test.ts`) and the kit-usage ceilings
(`herdview_v2/scripts/kit-usage.mjs:368-380`: workbench 8 250, total 20 650 hand-written lines) all bind.

## 1. Preferences (per device, `herdview_v2/src/lib/client/prefs.ts`, prefix `herdview.pref.`)

| Key | Type | Default | Set by | Read by |
|---|---|---|---|---|
| `s7.composer.sendShortcut` | `"enter" \| "mod-enter"` | `"enter"` | Settings › Terminal (ticket 01) | the composer: which key sends; the other key + Shift makes a line break |
| `s7.composer.draft.<paneKey>` | `string` (≤ 4 000 chars) | – | the composer, debounced 300 ms (ticket 02) | the composer on mount; pruned to 200 keys and 30 days on write |
| `s7.composer.mode.<paneKey>` | `"shell" \| "agent" \| "key"` | `"shell"` | the mode switch (ticket 01) | the composer on mount, so a pane keeps its mode |
| `chat.display` | `"full" \| "collapse-tools" \| "collapse-turns"` | `"collapse-tools"` (today's look, L4) | Settings › Appearance (ticket 04) | `ChatTranscript` |
| `attention.mutedMachines` | `string[]` | `[]` | the tree's row menu (ticket 07) | `useBoardRows` |
| `attention.mutedSpaces` | `string[]` | `[]` | the tree's row menu (ticket 07) | `useBoardRows` |
| `attention.seen.<paneKey>` | `{ at: number; state: string }` | – | written when a pane is on screen ≥ 2 s (ticket 07) | `useBoardRows`, to clear a reason |

Rules: a key is namespaced by feature so slices never edit one union (`prefs.ts:1-6`); a value is validated on
read (`cleanQuickReplies` is the model, `s7-prefs.ts:57-72`); a `storage` event re-reads across tabs
(`useExplorerPrefs.ts:34`).

## 2. Protocol additions (device → adapter; validated at the server edge, no host path travels)

| Method | Params | Reply | Ticket |
|---|---|---|---|
| `transcript.read` (extended, backward compatible) | `{ pane, tail?, before? }` — `before` is an **entry id the client already holds** (`t:<offset>` \| `u:<offset>` \| `a:<offset>`, the `ENTRY_ID` rule `herdview_v2/src/lib/protocol/transcript.ts:131`; the offset is a byte position in the session file) | the same `TranscriptEntry[]` shape, entries **older than** `before`, `truncated: true` when more exist, `nextBefore` = the first entry **kept**'s id or `null` when the reply starts at the file's first entry | 06 |
| `transcript.read` on an **old adapter** | — | ignores `before`, answers the tail as today; the client sees `nextBefore === undefined` and hides "Load earlier" after the first try | 06 |

`parseTranscriptCall` (the server-edge parser) gets `before` as an optional entry id; a reply is cut at an entry
boundary to ≤ `MAX_TRANSCRIPT_REPLY_BYTES` (`transcript.ts:53`), exactly as `4af28bb4` does for `git.*`.
`transcript.entry` gains a file fallback (ticket 06 §3): a body the pane's last read did not cache is read
from the entry's own offset, as `transcript.image` already does. Nothing else in the protocol changes in this
spec; attention is computed on the device from `terminal.status` (`herdview_v2/src/lib/model.ts:13`) and the
Agents roster.

## 3. Component contracts

### 3.1 Composer mode table (ticket 01)

```ts
// herdview_v2/src/lib/client/composer-mode.ts (pure; no React; not counted by kit-usage)
export type ChatMode = "shell" | "agent" | "key";              // moved from use-chat-state.ts, re-exported there
export type SendShortcut = "enter" | "mod-enter";
export interface ComposerModeContext { phone: boolean; native: boolean; sendShortcut: SendShortcut }
export interface ComposerModePresentation {
  monospace: boolean;          // shell, key: the pane's font; agent: the UI font
  multiline: boolean;          // agent on desktop only (grows to 8 rows); false on the phone; false for shell / key
  spellcheck: boolean;         // agent
  sendAsAgentPrompt: boolean;  // agent
  sendLabelKey: MessageKey;    // composer.send | composer.sendPrompt
  placeholderKey: MessageKey;  // composer.write | workbench.chatPlaceholder (key mode: the key-name hint, built)
  showPasteOnly: boolean;      // shell on the tui backend
}
export function composerModePresentation(mode: ChatMode, ctx: ComposerModeContext): ComposerModePresentation;
export function enterSends(presentation: ComposerModePresentation, key: { shiftKey: boolean; modKey: boolean }): boolean;
```

The chat view and the chat sheet render the same `ChatDraftField` from the table (ticket 01); a difference
between two modes that is not in the table is a bug. The attach / dictation / roles / mention / secret / peek
tools are offered in every mode. The kit's `text-area` fits (K4): `TextArea` grows with the text between
`minRows` and `maxRows`, then scrolls (`herdview/vendor/tavrix/code/components/text-area/index.tsx:9-27`,
reached through `herdview_v2/.tavrix/components/text-area.tsx`). The terminal inline composer under the
terminal (`WorkbenchComposer.tsx`: Shell / Text / Key = delivery kind, one line by design) is a different
control and is not changed by this spec.

### 3.2 Attention (ticket 07)

```ts
// herdview_v2/src/lib/client/attention.ts (pure)
export type AttentionReason = "waiting" | "finished" | "bell";
export interface AttentionMark { reason: AttentionReason; since: number; at: number }
export function nextMark(prev: AttentionMark | null, prevStatus: string, status: string, viewed: boolean, now: number): AttentionMark | null
export function reasonOf(mark: AttentionMark | null, muted: boolean, viewed: boolean): AttentionReason | null
```

- `waiting` ← status becomes `blocked` (today's rule, `roster.ts:79`).
- `finished` ← status leaves `working` for `done` or `idle` while the pane is **not** on screen; a pane on
  screen (≥ 2 s) clears it; `bell` ← a `terminal.bell`-like event if Herdr sends one, else left unused.
- A worker's `return` to its parent changes no mark (the Agents plugin's `return.mjs` path): the parent's pane
  shows the result in its own transcript.
- Mute: a machine or space in the muted lists suppresses `finished` and `bell`, never `waiting`.

### 3.3 Page frame (ticket 08)

`PageFrame` in `herdview_v2/src/components/kit/PageFrame.tsx`: `header` (title, back?, actions, 48 px on
phone / 52 px desktop), optional `toolbar` (search, sort, filter; 42 px), optional `notice` (one kit
`Alert`-like line; the kit's `empty-state` / `badge`), `body` (the page's own scroller). One CSS variable
`--page-gutter` (24 px desktop, 16 px narrow) is the only side edge; scrollers carry no padding, rows pad
themselves (Orca `RailPage.tsx:10-11`). Built from the fork's `app-shell` exports (`SectionHead`, `SearchField`,
`SortButton`, `FilterButton`), not from a new primitive.

## 4. Layout budgets (to measure in ticket 11 and record here)

Target, from Paseo's table (`paseo/docs/design.md:180`) adapted to herdview's shell:

| Region | Budget | Why |
|---|---|---|
| Left sidebar (desktop) | 240 px preferred, 200 px minimum, collapsible (ticket 16) | leaves a 400 px centre at 720 px |
| Right sidebar | 280–460 px (today, `RightSidePanel.tsx:4-5`) | keep |
| Workbench centre | ≥ 400 px | below that the right bar becomes a drawer |
| Settings column | 760 px in a 1 080 px frame (ticket 17); on phone the full width minus 16 px gutters | keep |
| Chat composer | full width of the chat view; the tools bar wraps under 500 px (Paseo `COMPACT_CONTENT_WIDTH`, `design.md:169`) | a narrow pane keeps compact controls |
| Compact boundary | the shell's ≤ 900 px drawers; the composer's phone shape under 640 px | one boundary per region, written down |

Ticket 11 measures today's numbers at 1440 / 1024 / 768 / 390 and replaces "Target" with "Today → Target".

## 5. i18n keys (EN in `herdview_v2/src/lib/i18n.ts`, VI in `i18n.vi.ts`, same commit)

| Key | EN | VI | Ticket |
|---|---|---|---|
| `composer.sendShortcut` | Send shortcut | Phím gửi | 01 |
| `composer.sendShortcut.hint` | Shift+the other key makes a line break | Tổ hợp phím còn lại + Shift xuống dòng | 01 |
| `composer.sendShortcut.enter` | Enter | Enter | 01 |
| `composer.sendShortcut.modEnter` | Ctrl+Enter | Ctrl+Enter | 01 |
| `composer.agentRunning` | {agent} is running — this is typed into the pane | {agent} đang chạy — gửi thẳng vào pane | 01 |
| `chat.jumpLatest` | ↓ {n} new lines | ↓ {n} dòng mới | 03 |
| `chat.jumpLatest.none` | ↓ Jump to latest | ↓ Về cuối | 03 |
| `settings.chatDisplay` | Chat display | Hiển thị chat | 04 |
| `settings.chatDisplay.hint` | How much of the agent's work the chat shows | Chat hiển thị bao nhiêu công việc của agent | 04 |
| `settings.chatDisplay.full` | Full | Toàn bộ | 04 |
| `settings.chatDisplay.collapseTools` | Collapse tool calls | Gập tool | 04 |
| `settings.chatDisplay.collapseTurns` | Collapse turns | Gập lượt | 04 |
| `chat.turnSummary` | {tools} tools · {duration} | {tools} tool · {duration} | 04 |
| `chat.outline` | Outline | Dàn ý | 05 |
| `chat.find` | Find in chat | Tìm trong chat | 05 |
| `chat.loadEarlier` | Load earlier | Tải trước đó | 06 |
| `chat.noEarlier` | No earlier entries | Không còn mục nào trước | 06 |
| `needs.finished` | Finished · {n} | Đã xong · {n} | 07 |
| `needs.finishedHint` | While you were away | Trong lúc bạn vắng mặt | 07 |
| `attention.muteMachine` | Mute {name} | Tắt thông báo {name} | 07 |
| `attention.unmuteMachine` | Unmute {name} | Bật thông báo {name} | 07 |
| `attention.muteSpace` / `unmuteSpace` | Mute {space} / Unmute {space} | Tắt / Bật thông báo {space} | 07 |
| `settings.search.row` | {n} settings | {n} cài đặt | 09 |
| `settings.machinePage` | {name} | {name} | 10 |
| `settings.machine.connection` | Connection | Kết nối | 10 |
| `settings.machine.muteAlerts` | Mute alerts from this machine | Tắt cảnh báo từ máy này | 10 |

Copy rules (L10): sentence case, no trailing period on labels and single-clause hints, imperative buttons,
"Saving…" for in-flight, result verbs only after a result.

## 6. Testids (added once to `herdview_v2/scripts/testids.ts`)

`composer.sendMode` (the mode chip at the chat view's field, with `data-mode`), `settings.sendShortcut` (the
Settings › Terminal control). The ids the suites already use stay on their controls: `workbench.chatInput`
(now a `<textarea>`), `workbench.chatSend`, `workbench.composerDraft`, `workbench.composerMode`,
`workbench.composerSend`, `workbench.composerPaste`, `workbench.secretToggle`. `chat.jumpLatest`, `chat.turnSummary`, `chat.outline`, `chat.outlineList`,
`chat.find`, `chat.findNext`, `chat.findPrev`, `chat.loadEarlier`, `needs.finished`, `attention.muteMachine`,
`attention.muteSpace`, `settings.result` (one search result row), `settings.row` (every `SettingRow`, with
`data-setting-id`), `settings.machineRow`, `settings.machinePage`, `pageFrame.header`, `pageFrame.toolbar`,
`pageFrame.notice`, `rightbar.tab.agent` / `.files` / `.git` (with `data-count`).

## 7. Test plan per wave

| Wave | Suites that must stay green | New proof |
|---|---|---|
| 1 (01–03) | `shell`, `tools`, `workbench-frame`, `ime` (the composer is typed into) | `test/composer-mode.test.ts` (the table: every difference between modes is a table row); `test/chat-draft.test.ts` (persist, restore, prune, cap); `shell` step: detach → pill with count → click → end; the `ComposerSurroundings` fixture shot at 320 / 390 / 720 both themes, eye-checked |
| 2 (04–06) | `shell`, `tools`, `agents`, `evidence` | `test/chat-display.test.ts` (the fold model: live turn flat, folds when done, open rows stay); `test/transcript-adapter.test.ts` (+ `before`: older entries, boundary cut, `nextBefore`, old adapter ignores it, a frame ≤ 262 144 B); `shell` steps: outline jump, find next / prev, load earlier keeps the scroll position |
| 3 (07–12) | all 46 (`verify.mjs --real`) | `test/attention.test.ts` (the mark transitions, mute, viewed clears, worker return marks nothing); `test/settings-search.test.ts` (row match by label and keyword, EN + VI); `test/page-frame.test.ts` (the bands' heights, one gutter); kit-usage: every new file says which kit item it is (K4) |

Every ticket closes with the commands run and their result under `## Comments` (`docs/agents/issue-tracker.md`).

## 8. Out of scope

Listed in [03-gap-analysis.md § Not taken](03-gap-analysis.md#not-taken-with-the-reason) and the open
decisions O4–O8 in the README.
