# Learning from Paseo — chat, settings, and the law behind both

Read at `9975a771f` (2026-12-14). Paths are relative to `/home/bom/source/source-refs/paseo/`. Paseo is an
npm-workspace monorepo: `packages/server` (daemon, WebSocket API, MCP), `packages/app` (Expo 57 / React Native
0.86 + `react-native-web`, unistyles 3, expo-router, lucide, markdown-it, zustand, tanstack query + virtual;
985 `.tsx`), `packages/cli`, `packages/relay`, `packages/desktop` (`AGENTS.md` § Repository map). The app is
one code base for phone, web and desktop, which is why its design law is written for **compact first**.

## 1. The design law: `docs/design.md` (15 sections)

| § | Rule herdview takes | Line |
|---|---|---|
| 1 Character | *Minimal, spacious, quiet, confident … Every visual decision serves either act on this or understand this — never look at this* | `:7-15` |
| 2 Component reuse | *A semantic element used in three or more places is a primitive. One of a kind is a screen.* A pressable styled to look like a button is wrong; a pressable wrapping an icon is wrong; a hand-rolled status pill is wrong. **Before adding a component, read `components/ui/`** | `:17-27` |
| 3 Hierarchy | Through weight and colour, not size: `fontSize.base` for most text, `sm` for hints; screen titles `<ScreenTitle>` (weight 400 / 300); **structural labels** (section labels, modal titles) are `medium`; **content** (row titles, badges) is `normal`; `foregroundMuted` for context. **Accent is the one CTA per surface**; most pages have zero. **Destructive is a colour, not a click**: the row's button is `outline`; red appears only inside the confirm | `:29-53` |
| 4 Buttons | Five variants, each one job (`default` once per page, `secondary` paired, `outline` on rows, `ghost` chrome, `destructive` only in a confirm). Two sizes from one gate: **32 px pointer / 44 px touch**; `sm` 28 / 32 for tight chrome only; never pick a size from the form factor. Buttons, fields, dropdown triggers and segmented controls **share the size contract** so a row lines up | `:55-85` |
| 5 Borders | Borders group, separate, rarely emphasise. **Rows in a card**: one border around the group, a single top border on every row after the first; a list that *is* the page uses spacing and surface, not borders; pane chrome is one bottom border. Three-rung translucent ladder (`border`, `borderAccent` for interactive edges and floating overlays, `borderFocus`) — geometry never shifts on hover/focus because the 1 px is reserved at rest | `:87-107` |
| 6 Pickers | By option count and anchor: `DropdownMenu` for a small fixed set; `Combobox` for a large or searchable list; `ContextMenu` for right-click / long-press; `AdaptiveModalSheet` (bottom sheet on compact, centred card on desktop) for a focused task; `confirmDialog` for destructive yes/no. *Three themes is a DropdownMenu. Thirty hosts is a Combobox. "Are you sure?" is a confirmDialog.* | `:109-129` |
| 7 Density | Settings and detail pages in a **centred 720 px column**; working surfaces full width; sections sit apart and own their margin; cards closer than sections; **rows in a card touch**; a settings row is ≈ 16 px content + 16 px padding and never shorter than a row holding a switch; **nested rows one step smaller** (8 px, `sm` controls, one height). *Compressing rows below the established density to fit more on the screen is wrong.* A section explains itself through an **info icon on its header**, never a muted paragraph between header and card | `:131-149` |
| 8 Alignment | **Things align to their glyphs, not their boxes.** A card sets a leading rail (icon's left edge) and a trailing rail (last glyph's right edge); a row without an icon still starts its title on the leading rail; indentation is a new rail. Hit areas grow outward from the content and never move it | `:151-163` |
| 9 Responsiveness | Compact-first; **`md: 600`** is the compact/wide boundary; no separate density breakpoint. **List + detail** (Settings, Projects): compact = full-screen list → pushed detail with its own back header; wide = sidebar list + detail pane; one `useIsCompactFormFactor()` at the top, the same two components in both. **Local space budgets, not breakpoints**: Settings prefers 320 + 400, its list shrinks first; Explorer keeps ≥ 240 + a 360 workspace; the sidebar shrinks 320 → 200 to leave a 400 centre; clamps are render-only. **Each window edge has one safe-area owner.** *A new list+detail feature copies the settings shell. A new workspace-shaped feature copies the workspace shell. Inventing a third shape happens in design review, not in a PR.* | `:165-190` |
| 10 Copy | Sentence case; no trailing period on labels and single-clause hints; empty states are short noun phrases; **buttons imperative**; in-flight labels present participle with "…"; errors direct ("Unable to remove host"), recovery concrete; a terminology table (workspace, host, project, provider, agent) | `:192-212` |
| 11 States | Loading is **inline and leads the line**; a settings row's hint takes `hintStatus="busy" / "pending" / "error"` (`components/settings/row-header.tsx:34`); screen-level empty = a muted noun phrase + at most one button; inline error = one sentence under the field; **one `<Alert>` per region**; cross-cutting alerts are **sidebar callouts**, never imported into a page; **changing state must not move the layout** — reserve the box first | `:214-236` |
| 12 List rows | A content column + a trailing slot; **a fixed chevron means navigation** (the whole row is the pressable), a chevron that **rotates** means expand-in-place; kebab for row actions (`align="end"`, hover-revealed on web, always visible on touch); a row may hold both (chevron last); a list the user adds to ends with a muted add-row | `:238-252` |
| 13 Status | **One token per status signal** everywhere (dots are their own family with their own band); identity colours come from a fixed ten-colour table that identifies, never ranks | `:254-268` |
| 15 Canonical surfaces | Every pattern names the file to copy: list+detail = `screens/settings-screen.tsx`; detail card+row = `screens/settings/host-page.tsx`; form modal = `schedules/schedule-form-sheet.tsx`; destructive confirm = `confirmDialog` from `host-page.tsx:541-547`; composer = `components/composer.tsx` | `:293-315` |

## 2. The form law: `docs/forms.md`

Every non-trivial form is a **plain TypeScript model** (zero React) with commands and derived state; the
component renders and dispatches intent (`:16-29`). Six lifecycle rules, *each one killed a real shipped bug*
(`:31-58`):

1. Fresh mount per open — the sheet returns `null` when closed and mounts the form with a key from mode + record.
2. **Construct the model once per mount** (`useState(() => open(snapshot))`), never `useMemo` on live data.
3. Late data is an explicit model input (`applyHosts(…)`, `applyProviderSnapshot(…)`), not a reconstruction.
4. Resolution is explicit per-host state (`idle | pending | complete`).
5. Selected displays are owned state, captured at selection, never re-derived from a live list.
6. Disclosure is derived in the model from user intent, so fields cannot pop in from cache timing.

Form kit: `Field` / `SelectField` / `FormTextInput` / `SearchField` / `SegmentedControl` / `Switch`; geometry owned
by `components/ui/control-geometry.ts`; a field whose capability does not apply is **hidden**, not disabled with
an explanation; copy is opt-in and rare (`:60-96`). Data gating: aggregate hooks return `connecting | loading |
loaded`, and an empty state is typeable only inside `loaded` (`:98-111`). Anti-patterns to reject on sight:
`useEffect` choreography, one instance for create and edit, `useMemo`-keyed construction, displays derived from
live lists, `isLoading`/`isEmpty` boolean bags (`:113-120`). Ticket 12 audits herdview's dialogs against these.

## 3. Chat — the stream, the composer, the settings

### 3.1 One composer, a table of modes

`composer/input-mode.ts:1-12`: *`Composer` and `MessageInput` are one component with several jobs … a terminal
prompt still wants the same bordered surface, grow-on-newline, submit button, focus handling*. A mode is
`"chat" | "message" | "terminal"` and **a presentation table decides everything** (`:13-45`): attachments, voice,
autocomplete, agent controls, usage meter, client slash commands, monospace, the accessibility label key.
*Callers pick a mode and nothing else … so the presentations cannot drift apart one prop at a time.*
Ticket 01 gives herdview's Shell / Text / Key modes the same table.

### 3.2 Sending: two settings

`screens/settings/general/sending-section.tsx:40-51` — **Send shortcut**: `Enter` or `{{modifier}}+Enter`
(`i18n/resources/en.ts:3154-3158`); **Default send** while the agent runs: *interrupt* / *steer* / *queue*
(`:3133-3152`, hint quoted in `settings-screen.tsx:271-272`). Ticket 01 takes the first (L4 keeps the second as
O4).

### 3.3 Chat display: three levels, a live turn, a summary line

- Settings (`screens/settings/chat/chat-section.tsx:43-61`): **Detail level**, **Auto expand reasoning**,
  **Chat display** — *Full / Collapse tool calls / Collapse turns* (`en.ts:3177-3183`: "How much of an agent's
  work the chat shows").
- `agent-stream/turn-collapse/model.ts:18-50`: a turn's rows are folded under a **summary row**; the **latest
  turn renders flat while it runs and folds when it ends**; turns that ended with a tool call left open stay
  as they ran; the previous fold's unchanged summary rows are reused so a mounted row re-renders only when its
  item changes; a fold keeps the reading position by remembering which folded row hid which mounted row.
- `tool-calls/detail-level/`: `projection.ts` (descriptor per call: name, status `executing | running |
  completed | failed | canceled`, error, metadata), `grouping.ts` (calls and thoughts grouped into **runs**,
  sealed when done), `overview/` (`summarizeToolCalls` → the summary text).
- `agent-stream/disclosure.tsx:3-11`: a disclosure's trigger **keeps its screen position** through the change
  (the viewport holds the row).

### 3.4 Outline and find

- `agent-stream/chat-outline/`: a **rail of ticks, one per prompt, capped at 24** (`geometry.ts:9`), partitioned
  proportionally (`model.ts:78-81`); hover or keyboard opens a **list of the prompts** (320 px wide, 11 visible
  rows, `geometry.ts:14-16`); a touch tap on a capped tick opens the list, mouse and keyboard jump
  (`model.ts:67-70`); a long chat shows the outline, a short one does not (`model.ts:74`).
- `agent-stream/chat-find/model.ts:4-21`: find over the transcript with **exact positions** (the host's count
  per message until a reveal replaces it with the rendered count) and honest stop reasons (`connection`,
  `historyChanged`, `reveal`).

### 3.5 Reading position and older history

- `agent-stream/bottom-anchor-controller.ts:3-22`: mode `sticky-bottom | detached`; a jump is requested for a
  **reason** (`initial-entry`, `resume`, `jump-to-bottom`, `message-sent`, `rewind`) and can be **blocked** until
  history, viewport, content and post-layout verification are ready — so the first paint never shows the wrong
  end. `footer-spacing.ts`, `bottom-overlay-inset.ts` keep the "jump to latest" pill and the composer out of the
  last line.
- `agent-stream/history-start-pagination.ts:1-22`: older history loads when the reader comes within **96 px**
  of the top; one operation owns the initial viewport reveal so the position is kept.

### 3.6 Drafts, editing session, queue

- `composer/draft/input-draft.ts`, `input-draft-core.ts:12` (`resolveDraftKey`), `stores/draft-store/`: the
  draft (text, attachments, controls, metadata) belongs to a **draft owner** keyed per agent / workspace tab
  (`workspace-tab.tsx`, `create-agent-request.ts`), in a zustand store; `composer/editing-session/index.tsx:19-23`:
  *editing state that outlives the editor's mount — the caret and focus intent — while the draft owner carries
  the text*.
- `composer/queue/view.ts:6-19`: queued rows in send order with who queued, a preview, an attachment label, a
  provider-switch label, `canEdit`, and a notice. Not taken for plain panes (O4).

## 4. Settings — two levels and a law for each

`screens/settings-screen.tsx:182-240` registers the sections:

- **App sections**: `general` (send shortcut, default send), `hosts`, `appearance` (**with a live preview**,
  `screens/settings/appearance/appearance-preview.tsx`), `sidebar` (show / hide / reorder the built-in items,
  `sidebar-nav-section.tsx`, `sidebar-nav/model.ts:12-24`), `chat` ("Chat & panes"), `shortcuts` (**hardware
  keyboard only** — `hardwareKeyboardOnly: true` hides it on a phone, `:198-203`), `notifications`, `about`.
  Availability is a function of desktop / web / keyboard (`isSectionAvailable`, `:205-211`).
- **Host sections** under each host: `providers`, `agent-profiles`, `tools`, `projects`, `workspaces`, `voice`,
  `usage`, `terminals` (`:222-240`); the route is `app/settings/[section].tsx` → `app/h/[hostId]/…` with slug
  normalisation and a compatibility redirect (`[section].tsx:17-35`).

Rows are the named components (`components/settings/`): `SettingsCard` owns separators, `SettingsRow`,
`SettingsDetailRow` (chevron = navigation), `SettingsCollapsibleRow` (rotating chevron, nested rows at `sm`),
`SettingsAddRow`, headings (`SettingsSection`, `SettingsGroup`, an `info` tooltip on the header,
`headings/settings-info-tip.tsx`), `row-header.tsx` with `hintStatus` (`:34`, `:163`).

## 5. Panels and layout contracts worth knowing

- `docs/explorer-sidebar.md:1-40`: the Explorer sidebar and the side pane **share panel implementations but have
  different shell contracts**; panels register their supported hosts; Files and Changes are **singletons** (the
  pane's + menu omits them while present); the host keeps three recently used tabs plus modified tabs, others may
  remount; offscreen workspaces sit in a freeze boundary so shell resizes do not re-render them.
- `docs/mobile-panels.md:16-66`: durable intent in the store (`target`, `revision`), **one atomic viewport
  snapshot** solves `leading` / `trailing` placements (`dock | overlay | hidden`) synchronously; stale targets are
  reconciled; rotation snaps with zero bounce; React publishes the active panel only when target and position
  agree.
- `docs/floating-panels.md`: canonical files, a popover width contract, eight gotchas each with its patch
  (portal and coordinate system, keyboard layout anchors, safe-area read where the overlay draws).
- `docs/menus.md`: two presentations (dropdown vs. sheet / page on touch), hover intent, item states.

## 6. What is not for herdview (L2)

Provider / model / thinking chips and the usage meter (herdview's agents are whatever the pane runs), the
message queue for plain panes (O4), edit-and-resend, dictation and voice settings beyond what the composer
already has, schedules, browser panes, forge (PR) panels beyond what Git › Remote shows, plugin sidebar groups.
