# Herdview kit — the 12 recipes

One file per recipe in `src/components/kit/`. The kit wraps TavrixUI items with source (TavrixUI's `access` flag — `free` or `pro` — is provenance only;
the app shows no access mark). The `kit-conventions` test checks imports against `vendor/tavrix/catalog.json`
and confines imports of items it flags `pro` to the kit. Screens compose recipes, not primitives. Import `src/styles/kit.css`
after vendor styles. For copy, translate caller-supplied labels and use `t("kit.*")`
for shared labels (`src/lib/i18n.ts`, en + vi). The palette (S2c) is the first screen to
compose a recipe: `CommandPalette` builds the groups, the `Picker` owns the query, the fuzzy
ranking (`src/lib/client/picker-search.ts`), the keys and the combobox/listbox aria; a
selection reports `item.id` and the caller closes through `onOpenChange` — the recipe never
talks to a backend.

| # | Recipe (file) | Free base (`@tavrix/components/…`) | Used by (from wave S1+ on) |
|---|---|---|---|
| 1 | `Row.tsx` (+`RowAction`) | `button` | Explorer, Agents, Machines, palette, Settings index, link chooser |
| 2 | `SectionHeader.tsx` | `separator` | every list |
| 3 | `StatusPill.tsx` | `badge` | header pill, dock chip, tab dot |
| 4 | `Segmented.tsx` | `segmented-control` | view switch, Viewport/History/Live, Agents filter |
| 5 | `Picker.tsx` (`Picker`, `PickerItem`, `PickerGroup`) | `dialog`, `text-field`, `kbd` | command palette, phone pane picker, Side by side, Attach |
| 6 | `Menu.tsx` (`Menu`, `ContextMenu`, `orderMenuItems`) | `dropdown-menu`, `context-menu` | tab ⋯, pane ⋯, rail ⋯, header ⋯ |
| 7 | `Dialog.tsx` | `dialog` | New…, Connection, Diagnostics, Settings (400/560/900), link chooser |
| 8 | `Sheet.tsx` | `dialog` | every dialog on ≤ 560 px frames (70dvh, grab handle), the link chooser on a compact frame |
| 10 | `Composer.tsx` | `text-area`, `kbd`, `button`, `spinner` | the one write box, Terminal + chat |
| 11 | `DecisionCard.tsx` | `badge`, `button` (Free `decision-inbox` pattern) | reply surface, header pill entry |
| 9 | `Peek.tsx` | `hover-card`, `popover` | pane/agent peek |
| 12 | `Feedback.tsx` + `Toaster.tsx` (`Empty`, `ErrorState`, `Loading`, `Spinner`, `useToast`) | `empty-state`, `skeleton`, `spinner`, `button` | every list, async surface and non-blocking result |


**Round 4 (blueprint §13, 2026-12-03)** — items TavrixUI flags `pro` are back in the branch (`f2f19d92`); a recipe may wrap
one, a screen may not (the `kit-conventions` gate). Items that are 0-byte placeholders upstream are rejected.

| # | Recipe (file) | Base | Used by |
|---|---|---|---|
| 13 | `Settings.tsx` (`SettingsSection`, `SettingRow`) | — (kit controls inside) | every Settings section |
| 14 | `Choice.tsx` (`Switch`, `ToggleGroup`) | Free `switch`, `toggle-group` | Settings booleans and 2–5 option picks |
| 15 | `NumberField.tsx` (`clampNumber`) | Free `number-input` | font size, line height, limits |
| 16 | `TagField.tsx` (`tagProblem`) | Free `tag-input` | quick replies |
| 17 | `ConfirmDialog.tsx` | Free `dialog` (AlertDialog) | close tab/space, reset, switch machine |
| 18 | `FilterMenu.tsx` (`isFilterEmpty`) | Free `filter-menu` | Explorer and Agents filters |
| 19 | `Notices.tsx` | Free `notification-stack` | lasting notices (offline summary, setup left) |
| 20 | `AgentBoard.tsx` (`toAgentTask`) | `agent-inbox` (`pro` flag) | Agents view |
| 20b | `AgentBoardSelect.tsx` (`SelectableAgentBoard`) | `agent-inbox` (`pro` flag) | Agents view: a card click selects (detail panel); `data-answers="none"` hides the vendor's Approve/Reject, which otherwise fakes a state change |
| 21 | `HostMenu.tsx` | Free `profile-menu` in `popover` | header: connection card (connection, Machines, Settings, Diagnostics, guide) |
| 12+ | `Feedback.tsx` `Empty art=` | Free illustrations `frost-cloud`, `ghosted-chat`, `side-folder`, `tab-overload` | big empty states |

**Round 6 (2026-12-10 TavrixUI `main` 7a8b511)** — the recipes the rebuild added. `Dialog`/`Sheet` also take
`hints` now (the footer's chord row), so every dialog says what Enter and Esc do the same way.

| # | Recipe (file) | Base | Used by |
|---|---|---|---|
| 26 | `SettingsSkeleton.tsx` | — (labels from the entry chunk, ghost rows) | the Settings page while its chunk is on the wire |
| 27 | `Keys.tsx` | Free `kbd` | the `Dialog` hint row, the Tips panel; a chord beside a label is `aria-hidden`, a chord that is the whole hint is not |

Round 5 — `kit/insights/` (its own barrel, imported only by the lazy Insights view, so the vendor CSS
stays out of the main chunk). Mappers are pure in `lib/client/insights-map.ts` (`test/insights-map.test.ts`).

| Recipe (file) | Base | Fed by |
|---|---|---|
| `AgentPanels.tsx`: `FleetPanel`, `TimeSplitPanel`, `EventLedger`, `FindingsPanel`, `RecapPanel`, `DecisionPanel`, `PaneMonitor`, `EventCalls` | `pro` flag: `agent-fleet`, `agent-time-split`, `agent-ledger`, `agent-findings`, `agent-recap`, `decision-inbox`, `agent-monitor`, `tool-call-card` | session panes, the page's own clock, backend events, notices, restore errors. Cost and sub-agent lines are hidden (herdview has neither); the ledger has no undo |
| `Everyday.tsx`: `Counter`, `RevealHeading`, `MachineAvatars`, `MetricChanges`, `SetupChecklist`, `NextSteps`, `Pager`, `DayField`, `TimeField`, `ColorField`, `ThumbsField`, `CopyAction`, `NoticeReactions`, `NoteThread`, `StatusDraft`, `PairingCode`, `ShortcutTips`, `OnboardingForm` | Free `number-ticker`, `text-reveal`, `avatar`, `change-summary`, `progress-tracker`, `smart-recommendation`, `pagination`, date/time/color pickers, `rating`, `message-actions`, `reaction-bar`, `comment-thread`, `email-draft`, `otp-input`, `tips-panel`, `stepper-form` | counts, setup state, events, prefs on this device. `StatusDraft` copies (never sends); `PairingCode` always answers "not available" |
| `shelf.ts` + `Lab.tsx`: `ShelfCard`, `SampleScenes` | every other item with a demo (114) plus six visuals given sample props | their own sample data, each card badged **Sample data**, loaded when near the viewport, one error boundary per card |

Not used: `components/billing-schedule` (its demo does not build) and 81 `screens/*`, `blocks/*`,
`illustrations/*`, `motion/*` items whose `index.tsx` is a 0-byte placeholder in the book. Every
other catalog item with source is in use (185/186). Tests: `test/kit-recipes-r4.test.ts`,
`test/insights-map.test.ts`.

For coarse rows, reserve a 4 px gap between rows so the 40 px row's extended hit area does
not collide with its neighbours. A `Row` may be wrapped in `ContextMenu`; listbox rows should
use that menu rather than sibling actions. Choose `Sheet` at ≤ 560 px; it shares `Dialog` props.

Rules baked in: glossary Space › Tab › Pane, "Needs you"/"Cần bạn"; labels verb-first, sentence
case, no "·", no host:port or machine paths in labels; icon actions name themselves (`RowAction`
makes `label` a required prop); overlays focus their first control and Escape returns the focus;
density comes from `--hv-row`/`--hv-row-touch` through `--hv-kit-*` switches in `kit.css`
(`(pointer: coarse)` and the `data-touch="1"` hook the harness/app can force).

Tests: `test/kit-menu.test.ts` (orderMenuItems), `test/kit-picker.test.ts` (Picker markup), `test/picker-search.test.ts`,
`test/kit-keys.test.ts` (Keys + the Dialog hint row), `test/kit-focus.test.ts` (`focusAfterRemove`)
(fuzzy ranking), `test/kit-conventions.test.ts` (`pro`-flag gate +
primitive-import report), `test/ui/kit-firefox.mjs` (measured checks in Firefox at 1440×900 and
390×740 against the static page in `test/ui/kit/`).
