# TavrixUI kit reference 05: blocks, illustrations, motion

Scope: every file under `herdview/vendor/tavrix/code/blocks/` (16), `code/illustrations/` (31) and
`code/motion/` (8), read against their entries in `vendor/tavrix/docs.json` and `catalog.json`.
Job references are to `docs/specs/2026-12-10-herdview-v2-nextjs/05-screens.md` (written "§4 Agents,
row 'Inbox of requests…'"). Data references are to `herdview_v2/src/lib`.

## Read this first: what applies to every block

1. **The source wins over docs.json, and they disagree often.** Five blocks are catalog status
   `waiting` with an empty catalog description: `mission-control`, `mission-timeline`, `run-inspector`,
   `task-board`, `pricing-plans`. Their docs list props the code does not have:
   - `mission-control`: the docs list `onApprove/onReject/onRetry/onDismiss`, `defaultFilter` and `title`.
     The code has `events` (required, not in the docs) and a single `onResolve(agent, action)`, and no `title` prop.
   - `mission-timeline`: the docs list a filter, `span`, `title` and the approve/reject/retry callbacks.
     The code has **none** of them (only `agents, events, since, now, className`).
   - `task-board`: the docs promise "50 cards per column, Show more". The code has no limit.
   - `pricing-plans`: the docs list `currency`, `defaultBilling` and `className`. The code has none of them.
   - `progress-pill` (illustration): the docs list `title, name, steps, agent, playing, step, hold`. The
     code takes only `className`, and its content is a fixed HTML string.
   - `project-flow`: the docs give `theme` a default of `"light"`. The code defaults to `"dark"`.
2. **The default export is sometimes the demo.** Use the named export for `agent-overview`
   (`AgentOverview`), `kpi-board` (`KpiBoard`) and `invoice-credit` (`InvoiceCredit`). Their
   `export default` is `…Demo`, with sample data and a scale-to-fit frame. `kpi-board/index.tsx` also imports its
   `demo.css`. `mission-control` and `mission-timeline` have **only** a default export.
3. **CSS.** `herdview_v2/scripts/codegen-tavrix.mjs` adds the `import ".../index.css"` for any item
   whose `index.tsx` does not import its own stylesheet, so `@tavrix/blocks/<id>` comes styled. It also
   hoists inline `<style href precedence>` text into `.tavrix/hoisted/*.css`, which matters for the strict CSP.
   Those items are `number-ticker`, `grid-background`, `shimmer-loader`, `model-menu`, `outreach-branches` and `voice-capture`. The one
   exception is **`agent-overview`**: its six cards are minified copies in `blocks/agent-overview/cards/*.js`
   that use the classes of `components/{tool-activity,agent-time-split,token-budget,latency-range,run-transit,run-window}`.
   Their CSS comes in only if those components are imported somewhere (each of those `index.tsx` files imports its own CSS).
   Import the six components, or render them directly, and the cards are styled.
4. **The look follows the kit's tokens.** Every block reads `--aui-*` variables (ink, muted,
   surface, border, radius, focus) with literal fallbacks and has a built-in dark mode under
   `:where(.dark,[data-theme="dark"])`. Layouts use container queries, not the viewport, so they
   work inside the app-shell work area at 1440 and at 390.
5. **The screens do not use these blocks.** No file under `code/screens/` or `code/components/` imports a
   block. The only illustration a screen uses is `model-wheel`, in `screens/settings-models`. A block is therefore
   always a separate import, placed in a screen's `workArea` or `children`.
6. Only `revenue-chat` has `loading`/`empty` props. None of the other blocks draws a loading, empty or
   error state beyond a one-line "No … yet". herdview has to supply those states, with `shimmer-loader` / `skeleton` / `empty-state`.

---

## Blocks

### mission-control ★ (Agents: inbox and fleet)

**What it is.** It is the home of an agent product. A header bar has the title "Mission control" and a
segmented radio filter: All / Running / Needs you / Failed, each with a count. Under it runs a full-width
`AgentRecap` "Since you looked", a time curve of events from `since` to `now`; a dot on the curve
highlights its agent. Below is a two-column grid: on the left the `AgentFleet` (fixed column
`--ui-mcc-fleet-w: 664px`; lead agents as cards, the open lead's sub-agents beside it or below it). On the right
the `AgentInbox` (1fr, its card list scrolls inside, minimum height 240). Under a container width of
860px the inbox goes under the fleet. Built from `components/agent-fleet`, `agent-inbox` and `agent-recap`.

**Props (source):**
- `agents: FleetAgent[]`: `{ id, name, model?, avatar?: ReactNode, tools?: ReactNode[], task, status:
  queued|pending|running|waiting|done|failed|stopped, cost?, started?, ended?, ask?, error?, steps?:
  {title,status?,tool?,took?}[], children?: FleetAgent[] }`. A waiting agent's `ask` and a failed
  agent's `error` become the inbox card's description.
- `events: MissionEvent[]`: `{ id, agent, at, kind: done|needs|failed, title, detail?, logo?, count? }`.
  They feed the curve.
- `since`, `now?`, controlled `filter?` and `onFilterChange?`.
- `onResolve?(agent, "approve"|"reject"|"retry"|"dismiss")`: from the **fleet** cards only.
- `className?`.

**Hard-coded / defects:**
- The title "Mission control", the filter labels and "Since you looked" are fixed (no `title` prop).
- The recap's `onAction`/`onUndo`/`onRedo`/`onHover` are no-ops.
- **The inbox's Approve/Reject/Retry change only local state and never call `onResolve`.** An answer
  from the inbox never reaches the app.
- **Local status overrides are never cleared.** After any answer, that agent's `status` from props is ignored for the rest of the
  component's life. The docs say "holds until the status changes in your data", which is not what the code does.
- There is no callback to open an agent: AgentFleet's `onSelect` and AgentInbox's `onOpen` are not
  passed through.
- "Needs you" counts both waiting and failed. Costs are formatted as `$`.

**herdview fit.**
- §4 Agents: "Inbox of requests needing a human", "Filter by lane and by host" (lanes yes, no host filter),
  and "Reply from the row" (only Approve/Reject, while herdview replies with shell/text/key).
- §3 Machines: "The fleet board: every host's agents at once" and "a card opens its pane" (needs the open callback).

**Data that maps.**
- `client/agents-board.ts` `BoardItem` maps onto `FleetAgent`: `BoardState`, i.e.
  waiting→waiting, working→running, done→done, idle→stopped, error→failed, unknown/rechecking→pending.
  `title`→task, `detail` (the waiting pane's question)→`ask`, `since`→`started`.
- The subagent tree (`protocol/subagents.ts` `Subagent.parentPaneId`, `request.phase`, `error`) gives `children`.
- `events` can come from `agents-board.historyOf` / `HistoryEvent`, and "since you looked" maps onto
  `client/seen.ts` + `away-summary.ts`.
- `model` comes from `Subagent.model`. `cost` comes from `SubagentRunUsage.cost.total`.

**Verdict: fork** into `src/screens/mission-control/`. The fork must:
- wire the inbox to `onResolve`, and drop or clear the sticky overrides when props change;
- add `onOpen(agent)`, the pane link, on fleet cards and inbox cards;
- add a host filter (a second chip group, or a `filter-menu`);
- replace Approve/Reject with herdview's reply (a decision maps to a key, e.g. `y`/Enter, or opens the
  ReplyBar), and add a `title` prop.

The layout, the filter and the recap curve can stay as they are. This is the strongest single block for the Agents view.

### mission-timeline (Agents/Insights: lanes over time)

**What it is.** The same frame as mission-control, but there is **no header or filter** (the CSS for
them exists, unused). The recap curve is followed by `AgentLanes`: a time axis of the last 30 minutes, agent names
in a fixed 196px column and task blocks on the axis. The inbox is on the right (`--ui-mtc-side-w: 340px`,
"needs" lane only). It stacks under 860px, and the lane flags hide under 600px.

**Props (source):** `agents: TimelineAgent[]` (a FleetAgent plus `tasks?: { id, title, status, start,
end?, tools? }[]`), `events: MissionEvent[]`, `since`, `now?`, `className?`. Nothing else.

**Hard-coded / defects:**
- The span is fixed at 30 minutes.
- `onOpen` is a no-op. Approve/Reject in the lanes and the inbox only set local overrides, which are sticky as above.
- There are no callbacks at all and no filter.

**herdview fit.**
- §5 Insights "Activity: what changed, by pane". Agent tasks map from `SubagentEvent` (`kind: request`,
  `at`, `endedAt`) or from `MilestoneRow`.
- §4 Agents, as a "timeline" tab beside the inbox.
- The data exists: `SubagentEvent.at/endedAt/outcome`, and the request phases.

**Verdict: fork**, only if a time view is wanted. The fork adds a `span` prop, `onOpen`, `onResolve`, and the
filter copied from mission-control. Otherwise borrow the lane layout for Insights › Activity.

### run-inspector ★ (Agents: subagents, evidence)

**What it is.** One multi-agent run as a tree, built on `components/agent-tree`. At the top is a fact strip
(`--ui-rinc-details-w: 680px`): Duration · Cost · Tokens · Model calls · Tool calls · Errors, six columns that
wrap to three under 720px. Under it are the agent cards joined by connectors. An optional `supervisor` card sits beside the root,
joined by a dashed line. Each card lists its calls as rows: an icon (✦ llm, ◇ tool), the name, a mini Gantt bar on the
agent's own time axis, and the duration. A running bar has a sweeping sheen. The first 4 calls are shown, then
"+N more". A click on a row opens its detail: tool/model, state, error, output/result (3 lines),
"Called with" args. Picking an agent card fades the rest and re-sums the facts for its subtree.
When `now` is not given, a 1s clock ticks by itself while anything runs. Narrow, the tree becomes an indented list.

**Props (source = docs):**
- `run: RunSpan`, where a RunSpan is `{ id, name, kind: agent|llm|tool, status: queued|running|waiting|done|failed,
  start, end?, model?, icon?, task?, tool?, args?, result?, input?, output?, error?, tokensIn?,
  tokensOut?, cost?, children? }`.
- `supervisor?`, `now?`, `startedAt?`.
- Controlled `selected`/`onSelectedChange`, controlled `call`/`onCallChange`.
- `formatCost?`, `className?`.
- Export: named `RunInspector` only.

**Hard-coded:**
- The fact labels.
- The state word is only Failed/Running/Done: `waiting` and `queued` read "Done" in the call detail.
- The 4-row cut-off.
- Costs and tokens are summed from calls only. An agent's own cost is the sum of its direct calls.

**herdview fit.**
- §4 "Subagent tree: parent → children → phases".
- §4 "Evidence per request: report, verification, metrics".
- §4 "Request detail: phase, outcome, verdict".

**Data that maps.**
- `SubagentRunTrace.page.events` (`SubagentRunEvent`):
  - `kind: tool` → a `tool` span (`toolName`, `startAt/endAt/durationMs`, status
    ok→done, error/aborted/limit→failed, running→running);
  - `kind: message, role: assistant` → an `llm` span;
  - `parentEventId` → nesting.
- `SubagentRunUsage` (tokens, `cost.total`, `toolCalls`, `toolErrors`) gives the run totals. It has no per-call tokens,
  so put the aggregate on the agent's llm span, or fork the facts.
- Subagents with `parentPaneId` → child `agent` spans.
- A `critic`/`advisor` role worker → `supervisor`.
- `request.error`/`errorClass` → `error`.
- Pass `formatCost={n => n ? fmt(n) : "—"}` so that missing costs do not read "$0.00".

**Verdict: import.** An adapter turns herdview's trace into a `RunSpan` tree. Fork only to rename the
facts or to show `waiting` correctly. Strongest fit for the subagents detail.

### live-session ★ (Workbench chat / Agents handoffs)

**What it is.** A multi-agent working view. In the middle is a `CollaborationStream` (640px; agent tabs, messages
with from→to, kinds ask/spawn/share/reply/handoff/question, attachments with previews, message
details, a composer with @-mentions). On the right is a 360px aside: `AgentSteering` "Team plan" (ordered steps
with agent, status, running time, pause/resume) and an optional `ContextWindow` "Shared context" (a 120-cell
grid of token parts). Picking an agent fades the other messages and highlights that agent's steps. Side by side, the stream
is exactly as tall as the aside. Under 860px the aside goes under the stream, which then takes `maxHeight`.

**Props (source = docs):**
- `agents: {id,name,model?,avatar?}[]`.
- `messages: {id, from, to, kind, text, at?, replyTo?, typing?, attachments?: {label,kind?,meta?,preview?}[], details?}[]`.
- `task`.
- `steps: {id,title,agent,status: pending|active|done, startedAt?, duration?}[]`.
- `status?: running|paused|done`, `startedAt?`.
- `context?: {parts:{id,label,tokens,locked?,color?}[], limit, model?, modelIcon?}`.
- `live?`, `logos?: Record<string,ReactNode>`.
- Controlled `focusAgent`/`onFocusAgentChange`.
- `onSend({text,to,replyTo?})`, `onPause`, `onResume`, `maxHeight=560`, `className?`.

**Hard-coded:**
- The titles "Team plan" and "Shared context", and "N agents".
- The steering queue, interrupt, remove and draft are all disabled no-ops. The context window's remove/compact are no-ops.
- The stream's own message selection is not exposed.

**herdview fit.**
- §4 "Handoffs: lanes, edges, unlinked": a workflow of a parent and its workers.
- §7 "Chat sheet over the pane" and "Composer: send text to the pane", when a pane has subagents.

**Data that maps.**
- `SubagentHandoff` edges with phases dispatched/adopted/replied → `spawn`/`handoff`/`reply` messages.
- `SubagentReport.reply`/`progress` → message text.
- Request phases → `steps`.
- `SubagentRunUsage.contextUsed/contextLimit` → `context`.
- `LoopSnapshot.paused` → `status: "paused"`; `onPause`/`onResume` → the loop pause/resume.
- `onSend` → `client/s7-agents.ts` reply.

The weak point is message text: herdview has request prompts and report replies, not a full transcript.

**Verdict: import** for the Agents › workflow (handoffs) detail. For a single pane's chat, use
`agent-thread`/`chat-composer` instead, as the docs say ("one agent and one user – use Agent Chat").

### agent-overview (Machines › one machine, Agents › one agent)

**What it is.** A two-column grid of six chart cards: Tool Activity, Agent Time Split, Token Budget,
Latency Range, Run Transit, Run Window. Every card has the same height. A card left out takes no room. Optional heading and sub-line.
One column under 720px of container width. The order is fixed.

**Props:**
- `title?`, `subtitle?`.
- `activity?`, `timeSplit?`, `budget?`, `latency?`, `transit?`, `window?`: each one is the full props object of that card.
  From the demo:
  - ToolActivity `{title, tools:{id,name}[], days:{label, counts}[], onAction}`
  - AgentTimeSplit `{title, slices:{id,label,ms}[], live, onAction}`
  - TokenBudget `{title, runs:{id,label,model,tokens}[], limit, models, onAction}`
  - LatencyRange `{title, points:{label,p50,p95,runs}[], target, formatMs?, onAction}`
  - RunTransit `{title, from:{code,label}, to, progress, eta, took, status, agent, onAction}`
  - RunWindow `{title, range:[min,max], start, end, now (minutes of day), onChange, agent, label, onAction}`
- `className?`.
- **Use the named `AgentOverview`; the default export is the demo.** The cards are typed `Record<string,unknown>`.

**Hard-coded:** nothing beyond each card's own labels ("Open" buttons with `onAction`).

**herdview fit.**
- §3 "Machine detail: panes, health samples by source, check again":
  - LatencyRange from `protocol/health.ts` `Observation {ms, at, failed}`, bucketed per hour with `nearestRank` p50/p95
    (the function already exists), `runs` = sample count;
  - ToolActivity from run events by `toolName` per day;
  - AgentTimeSplit from `client/agent-clock.ts` (working / waiting on you / idle durations);
  - TokenBudget from `SubagentRunUsage.totalTokens` per request against `contextLimit`.
- RunWindow fits `LoopSnapshot.deferredUntil`/`lastNudgeAt` only loosely. RunTransit (a move from A to B with ETA)
  has no herdview counterpart: leave it out.

**Verdict: import** `AgentOverview` with four cards, or import the four components directly if the
two-up grid is not wanted.

### kpi-board ★ (Insights: overview and trends)

**What it is.** The top of a dashboard. A bar holds an optional heading and a "Date range" picker (a combobox). Under it
are three `StatCard`s with sparklines (`TrendChart variant="sparkline"`), then a wide overview StatCard with an
area chart of this period against the previous one and an optional "Segment" picker, then a "focus" card (icon,
title, note, metric, big number with unit, sparkline with a scrubbable index, legend previous/current,
optional `setup` and `action` buttons). Numbers roll and lines glide when the range changes.
Layout: 3 small cards over [overview | focus]; under 820px the lower two take full rows; under 600px everything stacks.

**Props (source = docs):**
- `data: Record<rangeId, { stats: {id,label,kind: money|count, labels, values, previous, lowerIsBetter?}[], overview: {title, labels, current, previous, segments?}, focus: {title, note?, metric, unit?, unitOne?, labels, values, previous} }>`.
- `ranges`; `range`/`defaultRange`/`onRangeChange`.
- `segments`; `segment`/`defaultSegment`/`onSegmentChange`.
- `compareLabel`, `currentLabel`, `previousLabel`.
- `formatMoney`, `icon`, `title`, `setup`, `action`, `className`.

**Hard-coded:**
- A stat's value is always the **sum** of its series.
- The overview is always formatted with `formatMoney`, so pass a count formatter.
- `kind` is only money|count.
- The picker labels, and the default cube icon.
- The default export is the demo, and `index.tsx` imports `demo.css`.

**herdview fit.** §5 Insights "Overview" and "Trends: a metric series, read once on mount, re-read on period
change". A controlled `range` + `onRangeChange` is exactly that read-on-change job.

**Data that maps.**
- `protocol/series.ts` `SeriesDay.values` over the 8 `METRICS`:
  - stats: `verify.verified`, `verdict.accept`, `release.recorded`; `verify.failed` and `verdict.reject` use `lowerIsBetter`;
  - `previous` = the same sum over the prior window;
  - overview: runs verified this vs. last period, with `segments` = verify / verdict / release;
  - focus: `release.probed` with unit "release", or the loop `cycles`.
- Ranges 7d/30d/90d match `SeriesCall` periods.
- Null values count as 0 and leave gaps, which matches `complete` flags only roughly.

**Verdict: import** the named `KpiBoard` with `formatMoney = count formatter`.

### metrics-dashboard (Insights, alternative)

**What it is.** A bar (title, site · "Last N days", Week/Month/Quarter radio with a sliding thumb, an Export button
that flips to "Exported"). Under it, four KPI StatCards as tabs pick the metric. One `TrendChart` shows it as a line or as bars,
with a "Compare" previous-period toggle. Then two ranked share lists, "Top products" and "Channels". Values ease.
Under 640px the KPIs go 2×2 and the lists stack. Under 460px the chart is 168px tall.

**Props:** `title="Sales"`, `site="Northwind Store"`, `defaultRange`, `defaultMetric`, `onExport(range,metric)`,
`data?: {date, revenue, orders, refunded}[]` (sample data when left out), `products`, `channels`, `currency`, `className`.

**Hard-coded:**
- The metric set is fixed to revenue / orders / avg. order / refund rate, with the math in `total()`.
- The list header reads "Revenue".
- The ranges are fixed. Uncontrolled only (no `onRangeChange`, so it cannot re-read on period change).

**herdview fit.** It covers the same jobs as kpi-board, but the data shape is sales.

**Verdict: borrow layout** (KPI-cards-as-tabs + one chart + line/bars toggle is a good Trends layout),
or **fork**: replace `METRICS`/`MetricsDatum` with the 8 series metrics, make the range controlled, rename the lists to
"By host" / "By workflow". Prefer kpi-board for import.

### app-directory (Machines list, Agent manifests)

**What it is.** A card with an intro (title, subtitle + a fixed "Learn more" link to `#`, "N connected"). A tool row
has a search field and a Show filter menu (All apps / Connected / Not connected). Below, a left category nav with counts
(chips under 820px) and a grid of app tiles: logo tile, name, vendor, description, and a Connect / Connected·Disconnect
button that morphs. A "Discover more" tile sits in the Essentials view. Empty texts: "No apps match.", "No
apps in this category yet.", plus a "Clear search" button. Three columns → two under 820px → one under 560px. The source is a minified port.

**Props:**
- `apps` (`{id, name, vendor, description, categories, logo?, tile?, essential?, connected?}`).
- `categories` (`{id,label,icon}`; the default list includes `essentials` and `all`, and a custom list must too).
- `title="Integrations"`, `subtitle`, `onToggle(app, connected)`, `className`.
- Named `AppDirectory`, plus `defaultApps` and `defaultCategories`.

**Hard-coded / behaviour:**
- Connect fakes a 900ms "Connecting…" and only then calls `onToggle`. Disconnect is instant, with no confirmation.
- The connected state is uncontrolled, seeded once from `apps`.
- The start category is "essentials". "Learn more" and "Discover more" are fixed.

**herdview fit.**
- §3 "List machines with health", "Search hosts", "Add / rename / remove a machine; removal asks twice".
  This conflicts with the instant disconnect, and the health/stale marking is missing.
- §7 "Agent manifests: what each agent is and runs": a directory of agents (claude, codex, pi) by category.

**Verdict: borrow layout.** Category nav + search + filter + tile grid, the same shape as the `integrations`
screen, which the README already names for Machines. A fork would need a controlled connected state, a real
async toggle, a removal confirmation and a status badge per tile.

### client-context (machine detail / notes, layout only)

**What it is.** One "client" page. A header has a client switcher (create new), a mark, meta and "Synced 3m ago ·
Sync now". Four KPI toggle cards with sparklines that draw in. Tabs Context / Reports / Financials / Settings. The Context
tab has search, a filter (All/Notes/Files/Reports/Integrations), a composer with `@report` mentions and file
attachments (pdf/xlsx/csv/doc chips; ⌘/Enter adds), and a timeline of entries. Reports are disclosure rows. Financials are rows.
Settings are switches: "Use context in AI answers", "Daily digest", "Share reports with the client", and a Stripe connect row. Under 680px the
KPIs wrap and search moves below the tabs. Minified port, 1 791 lines.

**Props:** `clients` (`{id,name,meta,mark:{letter,bg,fg},kpis:{label,value,previous,delta,points,color}[],
reports:{name,when,summary}[], context: ContextEntry[]}`), `me`, `onAddContext(clientId,text,files)`,
`onCreateClient(name)`, `className`. Everything else is internal state. Named `ClientContext`, plus `defaultClients` and `defaultPeople`.

**Hard-coded:** the tab set and labels, the Financials and Settings content, Stripe as the integration,
"Connect the books under Settings…" empty texts, the sample attachments, and the people.

**herdview fit.** In shape only:
- §3 machine detail: switcher = host switcher; KPIs = panes / agents waiting / p95 latency / errors; Sync now = "check again".
- §5 "Notes: stored on the device": the composer + timeline is a good notes surface.

**Verdict: borrow layout.** Header with switcher + KPI strip + tabs + composer-over-timeline. A fork is too costly:
minified, CRM tabs, uncontrolled.

### task-board (not useful)

**What it is.** A Linear-style kanban:
- a breadcrumb + star;
- a toolbar with count, search, a label filter menu and a compact toggle;
- columns by status, with a status glyph chosen by column **index**;
- draggable cards (priority bars, title clamped to 3 lines, key, estimate, created, labels max 3, due/subtasks/PR, assignee initials);
- an inline "+" new task (keys `TASK-n`);
- a right-side `<dialog>` with title edit, status/priority radios, labels, assignee, and "Delete task".

Columns keep a minimum width and the board scrolls sideways.

**Props:** `tasks`, `statuses`, `labels`, `people`, `path`, `onChange(tasks)` (all required). Named `TaskBoard`.

**Hard-coded:** the priority names None…Urgent, `TASK-n` keys, "No labels", the icons drawn as text glyphs (☆ ⌕ ⚑ ▤ ＋ ×),
and native drag and drop (mouse only).

**herdview fit.** An agent's state is not user-settable by dragging. The review queue (§4 "one row per request,
pending first") is a list with a verdict, not a board.

**Verdict: not useful.** At most, borrow the column-with-count header for a lanes view.

### revenue-chat (not useful)

**What it is.** A chat column (760px) where assistant answers carry KPI cards, a chart (trend / forecast /
split, via `TrendChart` and `ModelUsage`), a caption, sources and "next" chips. Users can drag across a line or click a bar to
ask about that part. It also has a loading skeleton and an empty state with starter questions, plus a `ChatComposer`.

**Props:** `onAsk(question, focus?) => Answer|Promise<Answer>`, `turns`, `loading`, `empty`, `className`.

**Hard-coded:**
- The money formatting ($K/$M), "Reading Stripe and HubSpot…", and the empty-state copy and starter questions.
- The sample answers when `onAsk` is missing, and a forced 1 400ms delay before every answer.

**herdview fit.** There is no question-answering backend over metrics. §5 "Lab: the experiment surface" is the only remote match.

**Verdict: not useful.** The "answer = text + KPI row + chart" turn is worth borrowing only if Lab grows a Q&A.

### agent-gallery (not useful)

A landing-page carousel. Slim gradient panels (CSS artwork from two colours); the picked one widens into a
mock product screen. That screen hard-codes "Lena Hart", "Jonas Weber", fake KPIs and Slack/HubSpot lines,
with a caption and arrows. **Props:** `title`, `subtitle`, `items: {id,name,description,colors,trigger?,steps?,skills?,guardrail?}[]`,
`defaultIndex`, `className`. There are no callbacks. **Verdict: not useful** (marketing; the screen inside is fake).

### invoice-credit (not useful)

An invoice and its credit note stacked like paper, with a tab switch, credit-line checkboxes and amount editing.
**Props:** `seller`, `buyer`, `invoiceNo`, `creditNo`, dates, `lines`, `currency`, `onIssue(credits,total)`, `className`. The default
export is the demo, and the PDF button is a demo stub. **Verdict: not useful.**

### pricing-plans (not useful)

One to three plan cards, a monthly/yearly radio, limits, a features fold, and an app row loaded from `/pricing-plans/*.svg`.
**Props:** `plans`, `title`, `subtitle`, `onSelect(plan,billing)`. The "Start free trial" label and "per month" are fixed.
**Verdict: not useful.**

### logo-marquee (not useful)

The endless "Trusted by" strip: one or two rows, rAF velocity, drag/fling, pause on hover/focus, grayscale.
**Props:** `logos {name,svg?,src?,color?,scale?,href?}[]`, `speed`, `direction`, `rows`, `gap`, `pauseOnHover`,
`grayscale`, `labels`, `label`, `className`. **Verdict: not useful.** It has no app surface in herdview.

### testimonial-wall (not useful)

Vertically scrolling quote columns (3/2/1 by container width), with pause on hover/focus/hold and a masonry grid under reduced motion.
**Props:** `items {quote,name,role?,company?,avatar?,rating?,verified?}[]`, `columns`, `speed`, `pauseOnHover`,
`label`, `className`. **Verdict: not useful.**

---

## Illustrations (31)

Each item is decorative (`role="img"` + `label`, or `aria-hidden`) unless noted. Most have no data props:
their content is fixed and often carries third-party brand logos, which rules them out in a product UI. "Dark" says
whether the CSS has a dark variant.

| Item | What it shows / does, key props | herdview placement |
|---|---|---|
| `glow-cloud` | A glowing cloud mascot with eyes that blink, glance, follow the pointer and wink on click. `color: blue\|orange` (default orange), `background`, `followPointer`, `label`. ≥48px. Dark yes. | **Error states**: the render-error boundary (§10 "A render error is caught…") and "A failed backend says so" (§3), with orange. **Agents inbox empty** ("Nothing needs you"), with blue and `background={false}`. |
| `frost-cloud` | The same mascot, frosted white on a sky gradient. Same props, default blue. | **Offline / no connection** (§3 "Offline: what is known stays readable"): a calm blue cloud above the "Reconnecting…" text. **First run** hero, small. |
| `voice-orb` | A dot sphere with states idle/listening/thinking/speaking; it reacts to `level` (0–1). It becomes a button with `onPress`. `size`, `dots`, `accent`, `label` (texts "Tap to speak/Listening/Thinking/Speaking", replaceable). Not a static picture. | **§7 "Dictation where the platform has it"**: a mic sheet over the composer, `state` from `client/speech.ts`, `level` from an analyser, `onPress` start/stop. The best functional illustration in the set. Not below 96px. |
| `voice-capture` | A fake recorder panel: waveform, red dot, counting timer. `playing`, `start`. Inline hoisted CSS. Dark yes. | No use. At most a still frame in the Tips panel next to the dictation tip. |
| `integration-beam` | A hub tile between up to 4 tools left and right; pulses travel left→hub→right; a status chip "Syncing…" / "N connected" / "All paused"; tools can be paused by click (local only). `left`, `right: {name, logo}[]`, `center: {name, logo?}`, `label`. It stacks vertically when narrow. Dark yes. | **First run / onboarding `preview` slot** (`OnboardingLayout.preview` in `screens/onboarding-website/onboarding-flow.tsx`): center = herdgate, left = the user's machines, right = agents (claude, codex, pi). Also an empty **Machines** page. |
| `layer-stack` | An isometric 5-layer stack plus a list; autoplays, pauses on hover; icons bolt/database/plug/spark/pulse. `items {title, hint?, icon?}[]` (≤5), `defaultIndex`, `interval`, `onChange`. Dark yes. | **First run explainer** or **Settings › About › setup guide**: machine → herdr → herdgate → herdview → agents, one layer each. |
| `team-invite` | A cursor carries the third avatar into a dashed slot; the line goes solid and a green dot pops in. `avatars: [{src,name?}×3]` (square images, required). | **§3 "Pair a device"** empty/success art: two paired machines plus the one being paired. It needs three square images (machine glyph PNG/SVG); otherwise no use. |
| `tab-overload` | Three overlapping browser windows with shimmering placeholders; the highlight follows hover. `label`. Dark yes. | **Workbench with no pane open** ("Open a pane from the tree"). Its edges fade out by design, so it needs room. |
| `glass-folder` | A glassy blue folder; the pocket tips open on hover. `label`. Some dark rules, but the docs say it is drawn for light. | **Files tool, empty directory / no file open** (§6 "Browse the tree"). Check it in dark. |
| `side-folder` | The same folder on its side; documents slide out. `label`. **No dark CSS.** | Files empty state in light theme only. Prefer glass-folder. |
| `empty-calendar` | Stacked calendar cards with an "Empty" badge and a disabled "Join meeting" button. `label`. Dark yes. | Weak. Only for "nothing scheduled" (loop deferred / no milestones in range). The "Join meeting" text does not fit, so probably no use. |
| `ghosted-chat` | Messages left on read; a thumbs-down reply pops in on hover; "No new messages". `label`. | No use: the tone is negative, about outreach that gets ignored. |
| `progress-pill` | A fixed HTML pill: "Q3 revenue report", "Analyst · Read 24 sources…", fake percentages on a 10s loop. **Only `className`**. | No use without a fork. A real progress display is `progress-tracker` / `thinking-loader`. |
| `agent-mode` | A close crop of a composer where a cursor switches on the "Agent" pill. `placeholder`, `agentPlaceholder`, `label`, `agent`, `active`. | No use. At most a Tips image for §7 "Input modes: shell vs text vs key", with `label="Text"`. |
| `agent-team` | A prompt types itself and branches into exactly 3 agents with photo avatars; tools limited to linkedin/hubspot/slack/gmail/salesforce. `prompt`, `members` (required). | No use (photos, CRM tools). |
| `inspect-agent-card` | An agent card shown as a design-tool selection (frame, spacing numbers). `agent {name, model?, avatar?, tools?, task, status}`, `above`, `playing`, `hold`, `delay`, `mirror`, `flat`. | No use (kit-marketing look). |
| `inspect-composer` | The same, for a composer. `message`, `above`, `mode`, `playing`… | No use. |
| `glow-keyboard` | A self-typing AI input over a glass keyboard with a gradient wave per key. `prompts`, `placeholder`, `onSubmit`, `label`. Large, and tiny below 360px. | No use in the app. Possibly a **Settings › Keyboard** header, but it is a hero piece. |
| `model-menu` | A faded model list with a pink band gliding between rows. `models {name, logo}[]`, `title`, `selected`, `playing`, `hold`, `walk`. No CSS file; inline hoisted. | No use. herdview picks an agent, not a model. |
| `model-orbit` | AI vendor logos on a slanted, draggable ring with sparks. `models {name, logo}[]` ≤12, `labels`, `draggable`, `label`. Wide 16:9. | Optional **first-run** "works with claude, codex, pi…" (pass those logos). Low priority. |
| `model-wheel` | A model-name drum that turns on a spring. `models {name, viewBox, color, d}[]` (≥7), `hold`, `label`. Used by `screens/settings-models`. | No use. herdview has fewer than 7 agent kinds. |
| `integration-grid` | A honeycomb of up to 22 logos around a centre mark. `logos {name, path, color?, darkColor?}[]`, `mark`, `columns`. Static, with a hover lift. | No use (herdview has too few things to tile). |
| `integration-flow` | Integration pills on a dashed arc beaming into a "Data Analysis" hub, on a coral background. `items {name, icon, title?, mono?}[]`, `label`. | No use (coral brand, analysis hub). |
| `logo-cluster` | Brand logos bounce out of a centre disc and orbit. Logos fixed (Notion, Linear, GitHub, Stripe…). `label` only. | No use (fixed brands). |
| `enrichment-orbit` | A Grok tile in two rings with comets. `label` only. | No use (fixed brand). |
| `lead-sourcing` | A ChatGPT tile linked to Gmail and Grok, with a shine. `label` only. | No use (fixed brands). |
| `outreach-branches` | One line fanning out to Gmail/Slack/Notion with pulses. `label` only. | No use. |
| `project-flow` | A self-playing scene: a client task branches into subtasks/roles; a hand drags cards. `theme` (default **dark** in code), `label`. Fixed HTML (2312×1644 artboard). | No use. |
| `cover-flow` | A 3D cover carousel with spring drag. `items {id, title?, subtitle?, image?, cover?}[]`, controlled index, `onSelect`, sizes, reflection, ticks, sound. | No use. (Catalog previews are a grid job.) |
| `region-dach` | A DACH/US/CN/IN/BR/JP map with a travelling border band and a region menu. | No use. |
| `world-map` | A continent highlight map with a menu (`WorldMapContinental`). | No use. |

Summary: **6 with a real place** (glow-cloud, frost-cloud, voice-orb, integration-beam, layer-stack,
tab-overload), **3 conditional** (glass-folder, team-invite, model-orbit), and the rest no use.

---

## Motion (8)

| Item | What it does, props | herdview placement |
|---|---|---|
| `shimmer-loader` | `Skeleton {width, height, radius, circle, className, style}` (aria-hidden; the highlight is pinned to the viewport, so all blocks sweep together) and `ShimmerText {children, duration}`. Inline style hoisted by codegen. | **Loading everywhere**: Agents list (replaces `components/agents/ListSkeleton.tsx`), Insights panels before the series read, machine detail before health samples. `ShimmerText` for "Reconnecting…" in the status bar (§1 "Reconnect after the socket drops") and "Working…" on a running agent row. Pick one of `motion/shimmer-loader` and `components/skeleton` (revenue-chat uses the latter) and keep to it. |
| `blur-crossfade` | `id` (change it to swap), `children`, `duration=420`, `blur=10`, `morph: height\|both\|none`, `as`, `className`, `style`. Keeps only the latest leaving copy. | **Status text that changes in place**: connection chip Connecting → Connected → Offline (§10 status bar); the file editor's Save → Saving… → Saved and "a write that lost a race says so" (§6); the reply button's Sent state (§4); the swap between pane tools in a sheet. Put `aria-live` on the parent. |
| `number-ticker` | `value`, `format: Intl.NumberFormatOptions`, `locale`, `duration=900`, `delay`, `className`. Counts in from 0 when first in view; aria-live final value. | **Insights KPIs** (if not using kpi-board's own rolling numbers), **Machines** counts (online/offline), **"N waiting"** in the Agents header. Not on tab badges that change many times a second, and not in tables. |
| `text-reveal` | `text`, `by: word\|char`, `stagger`, `delay`, `duration`, `as`, `once`, `className`. | **First run headline** only ("Connect your first machine"). Nothing in daily views. |
| `gradient-text` | `children`, `colors`, `speed`, `sweep`, `as`, `className`. | One word on **first run** or the **operator login** (§11) title ("herdview"). Use it once. |
| `grid-background` | `children`, `size=48`, `color`, `speed`, `direction`, `reveal`, `fade`, `className`. Decorative layer, content stays interactive. | **Empty Workbench** background behind the "no pane open" state, **first run** backdrop, **offline** full-page state. The docs name empty states as a use. Keep it to one per view. |
| `gradient-floor` | `children`, `colors [3]`, `speed`, `className` (give it a height); `--ui-gf-bg`. | Behind the **empty composer / new-session** prompt (§7 "New session: start an agent in a space"), or the first-run call to action. It is bright: not behind text. |
| `tilt-card` | `children`, `maxTilt`, `glare`, `scale`, `perspective`, `className`; touch does not tilt. | No use. At most the pairing-code card on the pairing success step. |

---

## Recommended use by herdview view

| herdview view / state | Import | Fork | Borrow layout | Art / motion |
|---|---|---|---|---|
| **Agents: inbox and fleet** (§4 inbox, filter, reply; §3 fleet board) | – | **mission-control**: wire the inbox to `onResolve`, clear the overrides, add `onOpen`, host filter, herdview reply, `title` | – | `glow-cloud` (blue) for an empty inbox; `number-ticker` for "N waiting"; `shimmer-loader` while the roster loads |
| **Agents: subagents / request detail / evidence** | **run-inspector** (adapter from `SubagentRunTrace` + subagent tree) | (optional) facts and `waiting` label | – | `blur-crossfade` for phase/verdict changes |
| **Agents: handoffs / workflow** | **live-session** (handoff edges → messages, phases → steps, usage → context, loop → pause) | – | – | – |
| **Agents: one agent page** | **agent-overview** (named export; ToolActivity, TimeSplit, TokenBudget) | – | – | – |
| **Agents / Insights: timeline** | – | mission-timeline (only if a time view is wanted) | mission-timeline lanes | – |
| **Insights: overview and trends** | **kpi-board** (named, count `formatMoney`, controlled range) | – | metrics-dashboard (KPI-as-tabs + line/bars) | `number-ticker` (if kpi-board is not used) |
| **Insights: notes** | – | – | client-context (composer over timeline) | – |
| **Machines: list, pairing** | – | – | app-directory (category nav + search + filter + grid) | `integration-beam` on the empty page; `team-invite` for pairing (needs images); `blur-crossfade` for status chips |
| **Machines: one machine, health** | agent-overview with **LatencyRange** (health observations → p50/p95/hour) and TimeSplit | – | client-context header (switcher, KPI strip, Sync now) | `shimmer-loader` while samples load |
| **Workbench: chat, composer** | live-session only for multi-agent panes | – | – | **`voice-orb`** for dictation; `gradient-floor` behind an empty new-session composer |
| **Workbench: no pane open** | – | – | – | `tab-overload` + `grid-background` |
| **Git / Files tools** | – | – | – | `glass-folder` for an empty directory; `blur-crossfade` for Save → Saved |
| **Settings** | – | – | – | `layer-stack` in About / setup guide |
| **First run (no machine)** | – | – | – | `integration-beam` or `layer-stack` in `OnboardingLayout.preview`; `text-reveal` / `gradient-text` headline; `frost-cloud` small |
| **Offline / error** | – | – | – | `frost-cloud` (offline), `glow-cloud` orange (error boundary, failed backend), `ShimmerText` "Reconnecting…" |
| **Shell / status bar** | – | – | – | `blur-crossfade` for connection state; `number-ticker` for tab badges only where they change slowly |

Not used anywhere: agent-gallery, invoice-credit, pricing-plans, logo-marquee, testimonial-wall,
revenue-chat, task-board, and 19 of 31 illustrations.

## Gaps

1. **No block for herdview's core surfaces:** the terminal workbench (splits, tabs, key bar), the
   explorer tree (host → space → pane), the git/diff tools, the file tree/editor, settings, the command palette.
   These stay composed from components (K2c), as the README already says.
2. **The agent blocks assume decision-style answers** (Approve/Reject/Retry/Dismiss). herdview's reply is
   shell text, free text or a key (§4 "Reply from the row", §7 "Input modes"). Every agent block needs that
   added in a fork, or a `ReplyBar` beside it.
3. **No "open the pane" path.** mission-control and mission-timeline do not pass `onSelect`/`onOpen`
   through, yet "a card opens its pane" (§3) and "open a pane from the tree" are core jobs.
4. **No host dimension.** No block filters or groups by machine. herdview's filter by host (§4) and
   per-host fleet (§3) need a fork or an outer `filter-menu`.
5. **No stale / offline / re-checking state** in any block (herdview has `stale`, `rechecking`, roster
   recovery, §3 "Offline: what is known stays readable, marked stale"). Fleet cards, inbox and tiles have
   no "stale" badge, so a fork must add it.
6. **No loading / empty / error props** on blocks except revenue-chat. herdview has to wrap each block with
   `shimmer-loader` / `empty-state` and its own error rows.
7. **Destructive actions lack confirmation:** app-directory disconnects instantly. herdview requires
   "removal asks twice" (§3) and force-with-lease confirmation (§6).
8. **The docs cannot be trusted for the `waiting` items.** mission-control, mission-timeline, run-inspector,
   task-board and pricing-plans, plus progress-pill and project-flow, differ from their source (see "Read this
   first"). Ticket 02's pilot should read the source of mission-control before planning on its docs.
9. **Sticky local overrides** in mission-control and mission-timeline break the "data is real" rule: after one
   click, the live status from herdview is ignored for that agent. This must be fixed in the fork.
10. **No illustration specifically for "disconnected" or "pairing code".** frost-cloud and team-invite are the
    nearest. Most illustrations carry fixed third-party brand marks (Grok, ChatGPT, Gmail, Stripe, HubSpot)
    and cannot ship in herdview as they are.
11. **Hard-coded `$` cost formatting** in mission-control (`AgentFleet` default) and in run-inspector's default.
    herdview's cost is often missing (`cost: null`), so pass a `formatCost` that writes "—".
12. **i18n (K7):** no block exposes its fixed labels ("Mission control", "Needs you", "Since you looked",
    "Team plan", "Shared context", "Duration/Cost/Tokens…", "Date range"). With Vietnamese chosen they stay
    English, which K7 accepts. The forks above can route them through `t()` at no extra cost.
