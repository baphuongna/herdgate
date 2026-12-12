# herdview v2: start every view from the kit

**Owner's request, 2026-12-12:** v2 was meant to be a redesign, yet it behaves like v1 and uses almost
none of the TavrixUI kit, and the kit's screens are good. Where the kit has a screen for a view, use it.
Where it has none, follow how the kit's screens lay things out and which components they use.

## Direction chosen by the owner, 2026-12-12: sketch A

The owner looked at kit screens fed with herdview's data
([comparison](kit-reference/README.md)) and said they do not fit herdgate. Their reasons:
- the terminal must be the centre;
- there is too much dashboard;
- the data must be herdgate's (host → space → pane → agent);
- the look must be a dev tool's.

They asked for sketches first, saw three ([`sketches/`](sketches/)), and **chose A**:

![A](sketches/a.jpg)

| # | Decision |
|---|---|
| **K10** | **The home screen is the Workbench, laid out as sketch A.** <ul><li>Left: a sidebar with "Needs you" on top (agents waiting, on every host), then the tree of machines → spaces → panes, each pane with its agent mark and status. Offline machines are dimmed and say how long ago they were last seen.</li><li>Centre: a header with breadcrumbs and the pane's status, the pane tabs, the terminal, then the key bar and the input with Shell / Text / Key.</li><li>Right: the agent panel, with the question it waits on as numbered choices, its subagents, and a summary of the session.</li><li>Phone: the terminal fills the screen, the key bar and input sit below, and a bottom bar holds Panes · Needs you · Machines · Settings ([`sketches/phones.jpg`](sketches/phones.jpg)).</li></ul> |
| **K11** | **Chat is a second view of the same pane, not a separate product.** A Terminal ⇄ Chat switch in the pane header shows the agent's work as messages: tool calls fold into one line each, and questions become cards with buttons ([`sketches/a-chat.jpg`](sketches/a-chat.jpg)). What is sent from Chat is typed into the pane. |
| **K12** | **Use the kit for the frame, the components and the look, not for its products.** <ul><li>`app-shell` (fork, ticket 01) gives the frame.</li><li>Components fill the panels: `tree-view`, `decision-card`, `agent-tree`, `trace-waterfall`, `tool-call-card`, `segmented-control`, `kbd`, `badge`, `command-menu`.</li><li>Kit screens built around chat or SaaS products (dashboards, revenue, integrations directories, onboarding funnels) are **not** imported as views. The mapping below stays as a reference for which component carries which job.</li><li>Insights shrinks to a light Activity page; Machines and Settings follow A's frame. Their sketches come before code.</li></ul> |

## What was measured on `main` (84674650)

| Kit section | In the kit | Imported by `herdview_v2/src` |
|---|---|---|
| components | 163 | **22** |
| screens | 51 | **0** |
| blocks | 16 | **0** |

`src/components` holds about 9 800 hand-written lines. Eight components that
`2026-12-10-herdview-v2-nextjs/04-base-ui.md` §3 itself marks "use it" are imported nowhere:
`agent-inbox`, `decision-card`, `tool-call-card`, `trend-chart`, `kpi-chart`, `combobox`, `spinner`,
`data-table`.

## Why v2 ended up like v1

1. **D16 T3 forbade it.** The rule was "never import a screen into a route; a screen is read, not
   copied". Its premise was that a screen carries the vendor's demo data. **That premise is false.**
   The screens take their data and callbacks as props, and the samples are only defaults. For example,
   `screens/agent-inbox-board` takes `tasks`, `agents`, `onApprove`, `onReject`, `onRetry`, `onOpen`,
   `loading` and `empty`, and `screens/app-shell` takes `nav`, `groups`, `active`, `onNavigate`,
   `header`, `workArea`, `back` and `rail`.
2. **"Done" meant "v1's jobs pass".** `05-screens.md` lists v1's 105 jobs and the behaviour matrix
   lists v1's 46 suites, and no check measured whether the kit was used. So each view was rebuilt in
   v1's shape.
3. **Even T2 was skipped.** When a kit component did not fit at once, a local one was written instead
   of reading the kit's props.

## Decisions (they replace D16 of `2026-12-10-herdview-v2-nextjs`)

| # | Decision |
|---|---|
| **K1** | **The kit decides the layout.** Each view names its **reference screen(s)** from the kit, recorded in the mapping below and in a header comment of the view's file. The view takes that screen's frame, order of sections, density, states (loading, empty, error) and the components it is built from. v1 decides only *what jobs must still be possible*: the behaviour matrix is a floor, not a blueprint. |
| **K2** | **Use a screen in one of three ways, in this order.** (a) **Import** it as it is whenever its props carry herdview's data. **This is the default.** Its English strings are fine, because English is the app's default language (K7). (b) **Fork** it into `herdview_v2/src/screens/<id>/` only when its parts must be rearranged or a herdview job cannot be reached through its props: keep the MIT header, replace the sample data with adapter data, and keep the rest of the file as it is. Wanting a Vietnamese string is never, on its own, a reason to fork. The fork's diff from the vendor file is the record of what changed. (c) **Compose** from kit components following the reference screen, but only where the kit has no screen, such as the terminal. |
| **K3** | **The frame is `screens/app-shell`.** Its sidebar carries herdview's views, with machines and spaces as the project list. It also provides the page header with the view's title and actions, the work area for the detail pane, and the `back` row for Settings. `ShellHeader`, `ShellMenu` and `StatusBar` are replaced. |
| **K4** | **A hand-written component must say why.** A file under `src/components` that draws UI states which kit component it could have been and why that one does not fit. "Easier" is not a reason (same rule as 04-base-ui §T2). |
| **K5** | **Kit use is a gate.** `scripts/kit-usage.mjs` counts, per view, the imported components, screens and blocks and the hand-written lines. Ticket 08 sets the thresholds from the first full run and the gate fails when a number goes the wrong way. |
| **K6** | **Nothing v1 users rely on is lost.** The 46 suites still run. Their selectors move with the new markup (testids stay the API, D24), and a job may move to another place on the page. A job that disappears needs a written reason in the ticket. |
| **K7** | **English is the default; Vietnamese is an option.** The app opens in English unless Vietnamese was chosen in Settings. The browser's language no longer picks Vietnamese (today `public/lang-boot.js:19` does). The kit's English text ships as it is. Herdview's own strings still go through `t()` with an `en` and a `vi` entry. The kit's fixed strings are translated only where a screen exposes them as props, or inside a fork that already exists for another reason. With Vietnamese chosen, text left in English inside an imported screen is accepted. Every view is checked at 1440 and 390, in dark and light. |
| **K8** | **The kit decides the look as well as the layout.** <ul><li>Icons are Hugeicons: 1.5 px stroke, 16 px by default.</li><li>An agent is always shown by its pixel mark.</li><li>Body text is 13 px, meta text 12 px and labels 11 px.</li><li>Spacing follows a 2 px grid; controls are 24/28/32 px tall.</li><li>Motion uses the kit's durations, with reduced-motion support.</li><li>The terminal and find colours become tokens in both themes, replacing the hard-coded amber in `lib/client/attach.ts` and `find.ts`.</li></ul>v2's `muted`, `placeholder` and border tokens differ from the kit's (see open decision O1). |
| **K9** | **Adapters follow the kit as it is, not as its docs describe it** ([kit-reference](kit-reference/README.md)). <ul><li>Pass every data prop, even as `[]`, so that no sample data shows.</li><li>Use the named export of a block.</li><li>Wrap a minified `@ts-nocheck` file in a typed wrapper.</li><li>For a component that exports only its demo, use a K2b fork that adds the export and nothing else.</li><li>Before a ticket plans on an item, read its source. `docs.json` is often wrong.</li></ul> |

## What the kit gives each view

The table below comes from reading every kit item in its source ([kit-reference/](kit-reference/)).
It replaces the first draft, which was guessed from names alone; the
[corrections](kit-reference/README.md#mapping-errors-in-the-first-draft-names-only-now-corrected)
list what changed.

**How:**
- **import**: used as it is.
- **fork**: copied into `src/screens/<id>/` with the change named in the table (K2b).
- **export**: a K2b fork that only exports a demo-only file's real component.
- **layout**: follow the item's arrangement while composing from components (K2c).

### Frame (all views), §10

| Part | Kit | How |
|---|---|---|
| Frame, sidebar, phone drawers (≤ 900 px), resizers, page header | `app-shell` | **fork**, with small changes: <ul><li>a `commands` prop so ⌘K shows herdview's palette sources</li><li>user menu: Language (en/vi), Theme and Settings that really act; no Log out or Billing</li><li>no `ChatRow`: hosts and spaces go through `groups`, with `nav={[]}` hiding New Chat, Folders and Integrations</li><li>an error state</li></ul> |
| Section header, tabs, search, sort, filter, view toggle, menus, empty, loading, skeleton, icons | `app-shell` exports `SectionHead`, `Tabs`, `SearchField`, `SortButton`, `FilterButton`, `ViewToggle`, `MenuSelect`, `ShellMenu`, `EmptyState`, `Loading`, `Skeleton`, `Spinner`, `Icon` + icons | **import**, used by every view below |
| Agents running or needing you (the header's count) | `running-now` | import, every prop passed |
| Operator and device menu | `profile-menu` | import |
| Away notice | `away-summary` | **export** (it replaces `shell/AwayNotice.tsx`) |
| Toasts with tone, action or persistence (update, expiry) | `toaster`, `notification-stack` | import. The shell's `useToast` is only for "Saved" confirmations |
| Connection, scope and pane count (today's status bar) | `header.actions` of the shell, with `badge` and `tooltip` | the shell has no status-bar slot |
| Offline or error page | `EmptyState` + `frost-cloud` (offline), `glow-cloud` (error) | import |

### Agents, §4

| Job | Kit | How |
|---|---|---|
| Inbox: lanes, board and list, detail, reply | `agent-inbox-board` | **fork**. The pilot is done: `renderActions` carries the herdview reply. Still to add: a host scope and the stale mark |
| Questions with options (native prompts) | `decision-card` | **export**; `onDecide` sends the chosen line |
| Tool-permission prompts | `permission-request` | import, sends the chosen key |
| Subagents: tree | `agent-tree` (in the list); `agent-orchestration` for the canvas view | typed wrapper; orchestration imported read-only (`live={false}`, `tools={[]}`) |
| Subagents: one run, evidence | `agent-run-detail` (screen), with `trace-waterfall` and `tool-call-card` / `ToolCallGroup` | **import**. `SubagentRunTrace` maps one to one onto its steps |
| Subagent phases | `agent-trail` | **export** |
| Handoffs | `agent-handoffs` | **import** with `step={0}` and a single-moment `steps` from `handoffs-model.ts`; `handoff-swimlanes` for the compact view |
| Review queue | `data-table` + `code-block` | import. `review-center` only if O3 adds a verdict write |
| Release proof (six steps), commit list | `agent-trail`, `commit-trail` | **export** both |
| Empty inbox, loading | `EmptyState` + `glow-cloud`, `shimmer-loader`, `number-ticker` | import |

### Insights, §5

`lib/client/insights-map.ts` already shapes herdview's data for the components marked † below. No UI
imports them today.

| Job | Kit | How |
|---|---|---|
| Overview and trends | `kpi-board` (block, named `KpiBoard`), `trend-chart`, `kpi-chart`, `breakdown-chart`, `stat-card` | import. The controlled range drives the re-read on period change. A count formatter replaces the money format. Null values draw a gap, which is herdview's "–" |
| Fleet, comparison, decisions | `agent-fleet`†, `change-summary`†, `decision-inbox`† | import |
| Activity | `agent-activity` (screen) with `agent-ledger`†, `agent-time-split`†, `agent-recap`†, `agent-findings`†, `tool-activity` | **fork** `agent-activity`: configurable tabs; no Undo or "why it could" |
| Worth a look | `agent-usage`'s "Worth a look" list (`insights-worth.ts`) | layout |
| Milestones | `data-table` with `toggle-group` filter, grouped by day as in `agent-activity` | import + layout |
| Notes | `comment-thread` | import. The consent switch and delete stay around it |
| Loop status | `agent-schedules` | **fork**, hiding its pause switch when there is no pause |

### Machines, §3

| Job | Kit | How |
|---|---|---|
| List | `SectionHead` with `Tabs` (All, Online, Offline), `SortButton`, `ViewToggle`, `SearchField` and "Add machine" (the `files` toolbar), rows in `data-table` (the `crm` shape) | import + layout; removal asks twice (`ConfirmGate`) |
| Pairings directory | `integration-picker` | import, every prop passed |
| Pairing flow (bridge or Gate → token → host → done) | `stepper-form` (controlled), with the add → verify → verified rows of `settings-security` | import + layout |
| One machine: header | `folder`'s page header: crumbs, back, mark, name, ⋯ menu, actions | layout, with `breadcrumb` and `dropdown-menu` |
| One machine: health | `agent-overview` (block, named) with `latency-range` for p50/p95 by hour and source | import |
| Agents on that machine | `agent-fleet`, `agent-monitor` | import |

### Settings, §8

| Job | Kit | How |
|---|---|---|
| Frame and sections | `SettingsShell` (from `settings-general/settings-layout.tsx`) with herdview's `groups`, `SettingsCard` / `SettingsRow` (from `settings-profile/settings-rows.tsx`), and the skeleton parts | **import** these shared modules. Each section is composed from them |
| Language, appearance | rows from `settings-preferences` | layout. herdview's own language list, with English as the default (K7) |
| Alerts, quiet hours | rows from `settings-notifications`, `time-picker` (replaces `ClockField`), `toggle-group` | import + layout |
| Saved hosts, data, sessions | `data-table`, rows from `settings-privacy` | import + layout |
| Danger zone | the typed confirmation of `settings-general` | layout |
| Diagnostics | `code-block` | import |
| Controls | `form-field`, `switch`, `select`, `number-input`, `tag-input` (touch key row) | import |

### Workbench, §1, §2, §6, §7

| Job | Kit | How |
|---|---|---|
| Frame | `app-shell` with `layout="flat"` (`app-shell-flat`) | the terminal area is the shell's `children` |
| Terminal, find, key bar | none | **compose** (K2c). `session.ts`, `attach.ts` and the terminal frame stay frozen (Q6) |
| Splits | `resizable` through the existing `kit/SplitPane.tsx` | import (`workbench/SplitDivider.tsx` goes) |
| Pane tabs | `kit/TabStrip.tsx` stays: the kit has no closable tabs | its close button becomes `icon-button` |
| Git, files, chat sheet | **page tabs of `useWorkArea`**, with `newTab:false`. They stay mounted while hidden | import |
| Explorer: host → space → pane | the shell's `groups` with `tree-view` (`kit/WorkspaceTree`) inside; `context-menu` for row actions | import. The shell's projects list has only two levels |
| Composer | `chat-composer` | **fork**: a controlled draft, a read-only state, a configurable Add menu. herdview's shell, text and key modes stay |
| Questions above the composer | `decision-card` | export (same as Agents) |
| Outcome, peek | `agent-monitor`, `code-block` | import |
| Dictation, attach | `voice-orb`, `dropzone` | import; dropzone through export |
| Quick replies with variables | `prompt-library` | import |
| Chat layout, connection banner, "while you were away" card | `agent-thread` / `agent-chat-rail` | **layout** only. herdview has no message transcript to fill the thread |
| Git history, branch switch | `commit-trail` | **export** |
| Read a file, path | `code-block`, `breadcrumb` | import (editing still uses a textarea) |
| No pane open | `EmptyState` + `tab-overload` | import |

### First run (no machine yet)

| Job | Kit | How |
|---|---|---|
| Page and steps | `OnboardingLayout`, `OnboardingSteps`, `ChipField` (from `onboarding-website/onboarding-flow.tsx`) | **import** the shared module |
| Pairing | `stepper-form`, the same flow as Machines | import |
| Ready | `onboarding-ready`'s summary | layout |
| Picture | `integration-beam` in the layout's `preview` slot | import |

### Not used

These are left out, with the reason given in `kit-reference/`:
- **Screens:** `agent-chat`, `agent-skills`, `agent-permissions`, `agent-run` (it plays a script), the
  `settings-models` / `-subscription` / `-members` / `-profile` screens, `kanban`, `prompt-explorer`,
  `workflow-builder`, `brand-regions`, `ai-chat-revenue`, `ai-chat-spend`, `onboarding-brand`,
  `onboarding-tone`.
- **Blocks:** `task-board`, `revenue-chat`, `agent-gallery`, `invoice-credit`, `pricing-plans`,
  `logo-marquee`, `testimonial-wall`.
- **Illustrations:** 19 of the 31, because they carry third-party logos.

## What the kit does not have (herdview builds these, following the kit's look)

1. The terminal, find in scrollback, key bar and IME handling (§1).
2. A three-level explorer with "10 then more", pin, hide and move-between-spaces (§2).
3. A filter by host and the stale/offline marks (§3, §4), added to the forks above.
4. The shell, text and key reply modes (§4, §7), carried in `renderActions` and the composer fork.
5. Error states (§3, §10): composed from `EmptyState` + icon.

## Open decisions for the owner

| # | Question | Recommendation |
|---|---|---|
| **O1** | v2 raised `--aui-muted` (.61/.68) and `--aui-placeholder` (.58) above the kit's (.45 / .30) for contrast. Imported screens then lose their third text level, and dark borders are fainter than the kit's. Should these go back to the kit's values? | **Yes, go back to the kit's values.** Keep muted text at 12 px or larger (the kit's own answer to contrast), and check contrast on the shots. Without this, imported screens will not look like the kit |
| **O2** | Forking `app-shell` means owning a 9 900-line file. | **Fork, but keep the diff small** (palette, menus, error). Re-sync it when the kit updates |
| **O3** | Review is read-only today. Add a verdict write so `review-center` fits? | Not now. Review uses `data-table` + `code-block` |

## Tickets

| # | Ticket | Blocked by |
|---|---|---|
| 01 | [Frame on a forked `app-shell`](tickets/01-frame-app-shell.md) | – |
| 09 | [Look: tokens, type, icons and motion as the kit's (K8)](tickets/09-look-tokens-icons.md) | O1 |
| 02 | [Agents on `agent-inbox-board`, `agent-run-detail` and `agent-handoffs`](tickets/02-agents.md) | 01, 09 |
| 03 | [Insights on `kpi-board` and `agent-activity`](tickets/03-insights.md) | 01, 09 |
| 04 | [Machines on the shell's list tools, `stepper-form` and `agent-overview`](tickets/04-machines.md) | 01, 09 |
| 05 | [Settings on `SettingsShell` and the settings rows](tickets/05-settings.md) | 01, 09 |
| 06 | [Workbench on `app-shell-flat`, with the terminal composed](tickets/06-workbench.md) | 01, 09 |
| 07 | [First run on `OnboardingLayout`](tickets/07-first-run.md) | 01, 04 |
| 08 | [Kit-usage gate, the 46 suites, and the owner's look](tickets/08-gate-parity.md) | 02–07 |

Code goes to the branch `herdview-v2-kit-first` and is merged into `main` when the owner says so.
After K10–K12, tickets 02–07 are re-cut to sketch A once the owner has approved the sketches of Machines, Activity, Settings and the first run. Until then they are `needs-info`. Ticket 01, the frame, follows sketch A.
