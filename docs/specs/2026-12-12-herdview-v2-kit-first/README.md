# herdview v2: start every view from the kit

**Owner's request, 2026-12-12:** v2 was meant to be a redesign, yet it behaves like v1 and uses almost
none of the TavrixUI kit, and the kit's screens are good. Where the kit has a screen for a view, use it.
Where it has none, follow how the kit's screens lay things out and which components they use.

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

## Mapping: v2 view to kit

| v2 view | Reference screen(s) | Blocks | Components to use (beyond button, badge, text-field) |
|---|---|---|---|
| **Frame** (header, menu, status bar, palette, toasts) | `app-shell`, `app-shell-flat` | – | `command-menu`, `profile-menu`, `breadcrumb`, `toaster`, `notification-stack`, `tooltip`, `kbd` |
| **Agents**: inbox and lanes | `agent-inbox-board`, `inbox` | `mission-control` | `decision-inbox`, `decision-card`, `approval-card`, `permission-request`, `agent-queue`, `running-now` |
| **Agents**: subagents | `agent-run-detail`, `agent-orchestration` | `run-inspector` | `agent-tree`, `agent-monitor`, `trace-waterfall`, `tool-call-card`, `tool-activity` |
| **Agents**: review and evidence | `agent-run` | `live-session` | `review-center`, `change-summary`, `inline-diff`, `diff-timeline`, `cited-answer`, `code-block` |
| **Agents**: handoffs | `agent-handoffs` | – | `handoff-swimlanes`, `handoff-relay` |
| **Agents**: release | `agent-run` | – | `approval-gates`, `run-controls`, `progress-tracker` |
| **Insights**: overview and trends | `agent-usage`, `agent-analytics` | `metrics-dashboard`, `kpi-board` | `kpi-chart`, `trend-chart`, `breakdown-chart`, `metering-chart`, `model-usage`, `cost-waterfall`, `usage-meter`, `stat-card` |
| **Insights**: activity, milestones, notes | `agent-activity`, `agent-tasks` | `mission-timeline` | `progress-tracker`, `plan-vs-actual`, `comments-panel`, `data-table` |
| **Machines**: list and pairing | `integrations`, `onboarding` | `app-directory` | `integration-picker`, `stepper-form`, `otp-input`, `data-table`, `filter-menu` |
| **Machines**: one machine, health | `folder` (page head), `agent-schedules` (timeline) | – | `agent-monitor`, `latency-range`, `run-window`, `usage-meter`, `integration-settings` |
| **Workbench**: chat sections, composer, progress | `agent-thread`, `agent-chat-rail`, `agent-chat-progress` | `live-session` | `chat-composer`, `thinking-state`, `reasoning-summary`, `agent-plan`, `context-window`, `token-budget`, `message-actions` |
| **Workbench**: explorer and tabs | `app-shell` (sidebar projects, work-area tabs) | – | `tree-view`, `agent-tree`, `context-menu`, `scroll-area` |
| **Workbench**: git tools | `agent-run` (feed shape) | – | `change-summary`, `inline-diff`, `commit-trail`, `agent-branches`, `code-block` |
| **Workbench**: terminal, key bar, split panes | none: compose (K2c) following `app-shell`'s work area | – | `resizable`, `segmented-control`, `kbd` |
| **Settings** | `settings-preferences`, `settings-notifications`, `settings-privacy`, `settings-security`, `settings-general` | – | `form-field`, `switch`, `select`, `toggle-group`, `setup-guide` |
| **First run** (no machine yet) | `onboarding`, `onboarding-ready` | – | `stepper-form`, `setup-guide` |

## Tickets

| # | Ticket | Blocked by |
|---|---|---|
| 01 | [Frame on `app-shell`, and the fork rules](tickets/01-frame-app-shell.md) | – |
| 02 | [Agents on `agent-inbox-board` and `inbox`](tickets/02-agents.md) | 01 |
| 03 | [Insights on `agent-usage` and `agent-analytics`](tickets/03-insights.md) | 01 |
| 04 | [Machines on `integrations` and `onboarding`](tickets/04-machines.md) | 01 |
| 05 | [Settings on the `settings-*` screens](tickets/05-settings.md) | 01 |
| 06 | [Workbench: thread, composer and tools from the kit, terminal composed](tickets/06-workbench.md) | 01 |
| 07 | [First run on `onboarding`](tickets/07-first-run.md) | 01, 04 |
| 08 | [Kit-usage gate, the 46 suites, and the owner's look](tickets/08-gate-parity.md) | 02–07 |

Code goes to the branch `herdview-v2-kit-first` and is merged into `main` when the owner says so.
Ticket 02 is the pilot: the owner looks at it, next to the current page, before 03–07 start.
