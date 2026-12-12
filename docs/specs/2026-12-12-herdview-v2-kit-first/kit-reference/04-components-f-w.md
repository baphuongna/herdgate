# TavrixUI components F–W (81): what each one is and where it fits in herdview

Sources read: each `vendor/tavrix/code/components/<id>/index.tsx` (exports, props and the defaults in the signature),
its `demo.tsx` where one exists, its `docs.json` entry (extracted with a script) and its `index.css` (responsive rules).
Section numbers such as "§4" refer to `docs/specs/2026-12-10-herdview-v2-nextjs/05-screens.md` (§1 Workbench,
§2 Explorer, §3 Machines, §4 Agents, §5 Insights, §6 Git/Files, §7 Chat/composer, §8 Settings, §10 Shell). v2 paths are under
`herdview_v2/src/`.

## Read this first: kit-wide facts that change how these components can be used

1. **Sample data fills every missing prop.** Many components default their data props to vendor samples (see
   "Hard-coded" in each entry). If herdview omits a prop, the sample shows. Examples: a missing `tasks` on
   `running-now` shows "Refund review / Approve a $240 refund to Acme"; a missing `preview` or `reason` on
   `permission-request` shows "push to main / acme/web"; a missing `change` or `chart` on `stat-card` shows "+16.5% vs last week" and a
   demo sparkline. An adapter must pass **every** data prop, using `[]`, `null` or `NaN` where herdview has nothing.
   v2 already works around this in `components/insights/parts.tsx` (`Stat`).
2. **12 of the 81 are "reconstructed from the public upstream demo bundle"**: minified, with `// @ts-nocheck` and no
   exported TS types. Four of them export **only their demo**, with fixed data and no props: `flow-builder`,
   `guardrail-funnel`, `handoff-relay` and `writing-assistant`. The real component is a private function in the file
   (`C`, `x`, `f`, `o`), so it can be used only through a fork that adds an export. `handoff-swimlanes`, `inline-diff` and
   `thinking-state` export the real component, but only as a default export (`export { T as t }; export default T`). `project-card`,
   `prompt-library`, `rate-limit-planner`, `reasoning-summary` and `repo-map` export a named component with no types.
3. **The docs and the code disagree** in a few places. The code is what runs:
   - `segmented-control`: the code defaults to `variant="buttons"` and has three variants (`buttons | tray | underline`); the docs say `"tray"`.
   - `running-now`: the code defaults to `defaultOpen = true`; the docs say false.
   - `metering-chart`: the code defaults to `live = true`; the docs say false.
   - `integration-picker`: the code defaults to `appName = "Workspace"`; the docs say "TavrixUI".
   - `memory-panel`: `maxHeight` is 330 in the code and 360 in the docs.
   - `thinking-state`: has a `collapseOnDone` prop the docs do not list.
4. **Runtime `<style precedence>`.** 13 components hoist their CSS at runtime (`form-field`, `hover-card`, `icon-button`,
   `integration-picker`, `integration-settings`, `judge-bracket`, `memory-panel`, `model-picker`, `otp-input`, `petri-net`,
   `popover`, `rating`, `reaction-bar`). v2's `scripts/codegen-tavrix.mjs` (`hoistedCssOf`) already turns that CSS into a
   stylesheet for the Gateway's strict `style-src`, so this does not block them. `InboxPanel.tsx`'s complaint about it no longer holds.
5. **English strings are fixed** in most components ("Needs you", "Failed", "Show all", "Open"). Under K7 that is acceptable.
   Several of the hand-written v2 files (`InboxPanel`, `EvidencePanel`, `HandoffsPanel`, `SubagentsPanel`, `DecisionPanel`)
   give "hard-coded English" as their reason for not using the kit, and K7 removes that reason.
6. **Responsive behaviour** is mostly `@container` queries (narrow layouts at 280–640px of the component's own width) plus
   `@media (pointer: coarse)`, which gives larger touch targets. Nothing depends on the viewport, so every component works
   inside a 390px pane.

---

## Entries

### flow-builder
- **What it is:** a canvas for building automations: a trigger, then steps (action, agent, branch, wait), a "+" menu, and a test run.
- **Props (in the docs):** `steps/defaultSteps/onStepsChange: FlowStep[]`, `templates`, `triggers`, `status: Record<id, idle|running|done|failed|skipped>`, `selected/onSelect`, `onRun/onStop`, `height`, `name`.
- **Hard-coded:** **the file exports only `FlowBuilderDemo`**, which takes no props and runs a sample workflow. The real component (`C`) is private.
- **herdview fit:** none. herdview builds no workflows.
- **Verdict:** no fit.

### form-field
- **What it is:** a wrapper that gives any control a label, hint, error, required/optional marker and counter, and wires up `id`/`aria-*`.
- **Props:** `label, hint, error, counter: ReactNode`, `required, optional, disabled`, `htmlFor`, `children: ReactElement | (field) => ReactNode`, plus div props.
- **Hard-coded:** the word "Optional".
- **herdview fit:** §8 Settings and §1 reading tools. `components/workbench/ReadingTools.tsx` draws native controls with kit tokens and its own labels. `settings/TerminalAlertsSections.tsx` has `ClockField` and the key-row controls. `settings/settings-ui.tsx` `Group`.
- **Verdict:** use. Wrap every native or third-party control that has no label of its own.

### guardrail-funnel
- **What it is:** a funnel of guardrail stages (input → PII → tools → output), showing what each one caught, with examples.
- **Hard-coded:** **only `GuardrailFunnelDemo` is exported**, with sample data and a random ticker. The real component (`x`) is private.
- **herdview fit:** none.
- **Verdict:** no fit.

### handoff-relay
- **What it is:** a replay of one task passing like a baton through a chain of agents, with a log, cost and playback.
- **Props (in the docs):** `agents: {id,name,role?,model?,doing?,color?}[]`, `events: {at(ms), agent, text, to?, end?, note?, logo?, cost?}[]`, `time`, `autoPlay`, `speed`, `onHandoff`, `onFinish`, `task`, `title`.
- **Hard-coded:** **only `HandoffRelayDemo` is exported** ("Summarize churn drivers from Q2 tickets"). The real component (`f`) is private.
- **herdview fit:** §4 "Handoffs: lanes, edges, unlinked". The data would fit: `SubagentHandoff {fromId, toId, phase, at}` converts to events. But only a fork that exports `f` makes it usable, and `handoff-swimlanes` already covers the job.
- **Verdict:** no fit as shipped. The DRAFT lists it for Agents/handoffs, so it needs correcting: use only through a fork, and only if a replay is wanted.

### handoff-swimlanes
- **What it is:** a swimlane diagram, one row per participant (person, agent or tool), with task boxes, approval-gate diamonds and the edges between them.
- **Props:** `lanes: {id,name,kind?:person|agent|tool,role?,logo?,color?,description?}[]`, `tasks: {id,lane,title,status?:queued|active|waiting|done|failed|skipped, kind?:task|gate|start|end, after?:string[], duration?, detail?}[]`, `title="Handoffs"`, `onSelect`, `onApprove/onReject` (only gates show these), `laneHeight=60`, `fitHeight`.
- **Hard-coded:** no sample data. English ("Approve", "Reject"). Reconstructed, so there are no types, and it is a default export only.
- **herdview fit:** §4 Handoffs, replacing `components/agents/HandoffsPanel.tsx`. The lanes are the holders from `handoffs-model.ts` `lanesOf` (parent, worker, the worker that took over, plus an "unlinked" lane). Each `SubagentHandoff` becomes a task: `title` is the phase word, `after` is the previous edge, and status comes from the phase (`delivery_waiting`→waiting, `closed`→done, `replied/accepted`→done, `dispatched`→active). Leave out `onApprove`/`onReject`, because herdview cannot approve.
- **Verdict:** **use with an adapter.** The adapter converts `SubagentHandoff[]` into lanes and tasks. Declare a local type for the props.

### hover-card
- **What it is:** a card that opens when the pointer rests on, or keyboard focus reaches, a link or name. It is a preview, not a menu.
- **Props:** `content: ReactNode`, `children: ReactElement`, `side`, `align`, `offset`, `openDelay=600`, `closeDelay=300`, `width`, `open/onOpenChange`, `disabled`.
- **Hard-coded:** nothing.
- **herdview fit:** §2 Explorer and §4 Agents inbox. A pane or host name can preview the pane's last lines ("terminal peek", §7), its state and its host. In §3 a host row can preview its health summary.
- **Verdict:** use, as an optional extra. Touch screens get no hover, so the job must also be reachable another way.

### icon-button
- **What it is:** a button that shows only an icon, with a required `label` that becomes its aria-label and tooltip. Variants are ghost, secondary and primary. It can act as a toggle through `pressed`.
- **Props:** `icon: ReactNode | HugeIcon`, `label` (required), `variant`, `size: sm|md`, `pressed`, `title`, plus button props.
- **Hard-coded:** nothing.
- **herdview fit:** the controls in §10 Shell and §1 Workbench. `workbench/ComposerExtras.tsx` says "no icon-button" for dictation and attach. The close button in `kit/TabStrip.tsx` is a raw `<button>`. Other places: `explorer/RowActions.tsx` triggers, the pane-menu trigger in `WorkbenchTabs.tsx`, the Explorer and menu buttons in `shell/ShellHeader.tsx`.
- **Verdict:** use.

### inline-diff
- **What it is:** a word-by-word diff of two strings of prose, where each change can be accepted or rejected ("AI rewrote your paragraph").
- **Props:** `original`, `suggested`, `changes?: DiffSegment[]`, `onChange(text)`, `onDone(text)`, `label`.
- **Hard-coded:** English. Reconstructed, default export only.
- **herdview fit:** none. §4 "Diff proof" and §6 "Diff view" are unified git diffs. `agents/DiffProof.tsx` explains why this component does not fit, and the explanation is correct.
- **Verdict:** no fit. The DRAFT lists it under Agents/review and Workbench/git, so it needs correcting.

### integration-picker
- **What it is:** a directory of services in two columns, with search, Connected and Available groups, and a detail pane with a connect switch and an "Explore" button.
- **Props:** `integrations: Integration[]` (`{id,name,domain?,category?,description?,features?,icon?|path+color,tile?,connected?}`), `appName`, `appIcon`, `defaultSelected`, `onToggle(id, connected)`, `onExplore(id)`, `onBack`, `onClose`, `labels: {title,search,explore,connect,disconnect}`, `action: explore|connect`.
- **Hard-coded:** **`integrations` defaults to 10 sample services** (Figma, ClickUp…). `appName` is "Workspace". It keeps its own `connected` Set, seeded once from the props, so a toggle flips the switch optimistically.
- **herdview fit:** §3 "Pair a device" / "Pairing remembered". `machines/PairingsSection.tsx` already copies this layout (All / Connected / Available, plus search). Each saved pairing becomes an `Integration`: `connected` is a live host, `description` is the address, and `icon` is a status dot.
- **Verdict:** **use with an adapter.** Remount it (with `key`) whenever the real connection truth changes, because its internal Set is not honest after a failed connect. `onToggle(false)` must open the "Forget" ConfirmGate rather than forget straight away. Pass `labels` for the pairing words.

### integration-settings
- **What it is:** the settings card of one connected service, with fixed fields (enabled, site URL, time zone, API key with generate) and a save bar.
- **Props:** `name, logo, count, meta`, `defaultValues: {enabled, siteUrl, timeZone, apiKey}`, `siteHint`, `timeZones`, `onGenerateKey`, `onSave`, `onToggle`.
- **Hard-coded:** defaults "Shopify store", count 128 and "Connected on March 4…". The fields are fixed.
- **herdview fit:** none. A machine's settings are a name, an address and a default/reconnect choice, not a site URL, time zone or API key.
- **Verdict:** no fit. The DRAFT lists it for Machines/health, so it needs correcting (or use it only as a layout reference).

### judge-bracket
- **What it is:** a tournament bracket for LLM-as-a-judge, with the matches, the judge's verdicts and a winner.
- **Hard-coded:** `contenders` and `verdicts` default to samples (Claude, OpenAI and Gemini logos). Judge: "Claude Opus".
- **herdview fit:** none. A committee of subagents returns verdicts but no pairwise matches.
- **Verdict:** no fit.

### kbd
- **What it is:** a key chip. `mod` shows ⌘ or Ctrl depending on the platform.
- **Props:** `keys: string | string[]`, `children`, `size: sm|md`, `platform`.
- **Hard-coded:** the glyph table.
- **herdview fit:** §8 Keyboard (shortcut list), §10 command palette and tooltips. v2 already imports it.
- **Verdict:** use (already in use).

### kpi-chart
- **What it is:** a card with one headline number, a delta, and a multi-line chart of how its parts moved.
- **Props:** `title, value (string), delta (number)`, `labels[]`, `tooltipLabels[]`, `series: {label, values:(number|null)[], color?}[]`, `format`, `footer`, `defaultIndex`, `emptyText="No data yet"`.
- **Hard-coded:** a palette. Its data defaults to empty, which is safe.
- **herdview fit:** §5 Trends. Use it as the headline: `value` is the period's verdict total, and the series are `verify.verified/failed/partial` per day from `SeriesDay.values`. Null values leave gaps, so an uncovered day is not drawn as 0.
- **Verdict:** **use with an adapter** (`SeriesPage` → labels and series). Keep `TrendsTable` beneath it as the source of truth, because the chart cannot show "≥ n".

### latency-range
- **What it is:** a tile with a p50 bar and a p95 whisker per time bucket, against a target line.
- **Props:** `points: {label, p50, p95, runs?}[]`, `target`, `title="Latency Range"`, `icon`, `actionLabel/onAction`, `formatMs`.
- **Hard-coded:** the title "Latency Range" and the label "Open". No sample points.
- **herdview fit:** §3 machine detail health ("health samples by source"). Take the `Observation {ms, at, failed}` ring of one source (`protocol/health.ts`), bucket it by hour, and compute `nearestRank` p50 and p95. `HealthSection.tsx` and `HealthParts.tsx` today show p50 and p95 only as table numbers.
- **Verdict:** **use with an adapter** (bucket observations into points, one tile per source family). Keep the text table, because health is "text first".

### memory-graph
- **What it is:** a radial graph of what an agent remembers and which tools it can reach.
- **Hard-coded:** a full sample agent, memories and tools.
- **herdview fit:** none.
- **Verdict:** no fit.

### memory-panel
- **What it is:** a panel listing an assistant's memories, with edit, pause, forget-with-undo and a "Use memory" switch.
- **Hard-coded:** `memories` defaults to samples.
- **herdview fit:** none. Notes (§5) are a composer plus a list. The layout is close, but forget-with-undo and categories are not that job.
- **Verdict:** no fit.

### message-actions
- **What it is:** the action bar under a chat message: copy, regenerate, thumbs with reasons, read aloud, and a "‹ 2/3 ›" version switch.
- **Hard-coded:** the actions copy, regenerate, feedback and speak. The reasons are "Not accurate"…
- **herdview fit:** none. A terminal pane has no messages with versions. The DRAFT lists it for the Workbench chat, so it needs correcting.
- **Verdict:** no fit.

### metering-chart
- **What it is:** a card of daily usage bars that drift in colour, with a breakdown tag, totals and a "live" last bar.
- **Props:** `title, data: {label, value?, breakdown?}[], totals: {label, value, format?}[], period, live, badge, format, axisFormat, colors, accent, height, emptyText, breakdownLimit, otherLabel`.
- **Hard-coded:** **`data`, `totals`, `title="API calls"` and `period="Sep 1 – Sep 21"` all default to samples. `live` defaults to true.**
- **herdview fit:** §5 Trends, as an option. Show runs per day (the `verify.*` sum) with a breakdown by metric. Only today can be live.
- **Verdict:** use with an adapter, as an option. Pass every prop and set `live` explicitly. `kpi-chart` with `trend-chart` is the better primary choice.

### model-picker
- **What it is:** a model switch for a composer toolbar, with speed, quality and cost meters, plus thinking, effort and web-search switches.
- **Hard-coded:** the effort labels. The thinking and web-search rows are always present.
- **herdview fit:** none. §7 "New session" picks an agent (claude, codex, pi), not a model. herdview has no web-search toggle.
- **Verdict:** no fit.

### model-router
- **What it is:** an AI gateway's traffic split across models, with strategies, fallback and deploy.
- **Verdict:** no fit.

### model-usage
- **What it is:** stacked bars per provider of the tokens, cost or requests each of its models used, with a task-kind list and a "+38% since last week" figure.
- **Props:** `companies: {id,name,color?,logo?,models: {id,name,usage:{tokens?,cost?,requests?}, tasks?}[]}[]`, `metrics`, `defaultMetric`, `title="This week"`, `previous`, `since`, `kinds`.
- **Hard-coded:** **`companies ?? sampleCompanies`** (from `sample.tsx`) and `previous ?? samplePrevious` when the companies are missing.
- **herdview fit:** §5 Insights, only if usage is gathered across requests. `SubagentRunUsage` (model "provider/model", tokens, cost, turns) exists per request (`agents.report`), but no read returns a summed list today.
- **Verdict:** use with an adapter, later. It needs an aggregation over reports. Until then it does not fit.

### notification-stack
- **What it is:** stacked notice cards in a corner, each with a badge, title, text and one action, closed with ×.
- **Props:** `notices: {id, badge?, title, text, action?: {label, href?, onClick?, external?}, pattern?}[]`, `onDismiss`.
- **Hard-coded:** nothing.
- **herdview fit:** §10 Toasts and notices (away, expiry). It is already used by `shell/AwayNotice.tsx`.
- **Verdict:** use (already in use).

### number-input
- **What it is:** a number field with −/+ steppers, clamping, units and locale formatting.
- **Props:** `value/defaultValue/onValueChange`, `min, max, step, largeStep`, `unit, prefix`, `locale, formatOptions`, `label, hint, error, optional`, `size`, `name`.
- **Hard-coded:** nothing.
- **herdview fit:** §8 terminal font size, line height and scrollback. Already used in `settings/AppearanceSection.tsx` and `TerminalAlertsSections.tsx`. `workbench/ReadingTools.tsx` still uses native inputs.
- **Verdict:** use (already in use). Extend it to `ReadingTools.tsx`.

### otp-input
- **What it is:** boxes for a one-time code, with paste and autofill, verifying, error and success states, and a resend countdown.
- **Hard-coded:** "That code didn't work…", "Verified", "Verification code".
- **herdview fit:** none today. Cloud pairing (`lib/client/cloudPairing.ts`) uses an owner token and a room choice, then the host confirms. No code is typed. It would fit only if pairing ever showed a short code. The DRAFT lists it for Machines, so it needs correcting.
- **Verdict:** no fit.

### pagination
- **What it is:** pages for a table: "1–25 of 1,284", page numbers and rows per page.
- **Props:** `page, onPageChange` (required), `total | pageCount`, `pageSize`, `pageSizes`, `onPageSizeChange`, `siblings`, `compact`, `disabled`.
- **herdview fit:** none. Milestones, the review queue and git history all page by cursor or `skip` with no known total, and use "Load more".
- **Verdict:** no fit.

### parallel-attempts
- **What it is:** a best-of-N race. Each attempt has a progress bar and a score, the best is marked, and there is a "Use this one" button.
- **herdview fit:** weak. A committee's subagents run in parallel, but they have no progress fraction and no score, and "Best" picks itself by score.
- **Verdict:** no fit.

### permission-request
- **What it is:** a card in which an agent asks for one right. It shows the risk, the agent's reason, a preview of what will happen, and a choice of once, 1 hour or always. Allow and Deny set a decision, which can later be revoked.
- **Props:** `agent: {name, model?, avatar?}`, `action`, `target`, `toolIcon`, `risk: safe|risky|destructive`, `reason`, `preview: {id,label,meta?,icon?}[]`, `previewTitle`, `previewLimit`, `scopes: (once|timed|always)[]`, `scope/defaultScope/onScopeChange`, `duration=60`, `decision/defaultDecision/onDecisionChange`, `now`.
- **Hard-coded:** **samples fill `agent` ("Coder"), `action` ("push to main"), `target` ("acme/web" with a GitHub mark), `reason` and `preview` (two files with +12 −4).** The scope labels "Just once", "1 hour" and "Always" are fixed. A destructive action never offers "Always".
- **herdview fit:** §4 "Decision card: a native prompt with choices" and "Reply from the row", for agent panes stopped at a **tool-permission** prompt (Claude Code: "Yes / Yes, don't ask again / No"). Map it with `scopes=["once","always"]`. `onDecisionChange({allow, scope})` sends the matching key to the pane through the `deliverReply` path. Revoke has no meaning here, because a sent key cannot be taken back. `action` and `target` come from the pane's question text. Other kinds of question stay on `decision-card`, which is out of this scope.
- **Verdict:** **use with an adapter.** Parse the prompt into `action`, `target` and `risk`. Pass `preview={[]}`, `reason` and `toolIcon={null}` explicitly so the samples never show. Treat any non-null decision as final, and hide Revoke and Change with CSS. Pane prompts that are not about permission keep `DecisionPanel`.

### petri-net
- **What it is:** an animated Petri net of agents waiting for each other's tokens.
- **Verdict:** no fit.

### plan-vs-actual
- **What it is:** a Gantt chart of planned against actual durations, with dependencies and a "late because of" view.
- **herdview fit:** none. Release steps (`bump…probe`) have no planned durations. The DRAFT lists it under Insights/activity, so it needs correcting.
- **Verdict:** no fit.

### popover
- **What it is:** a controlled, non-modal dialog anchored to its trigger, for short forms such as rename, invite or schedule. It flips side when there is no room, and closes on Esc or on a click outside.
- **Props:** `open`, `onClose`, `side`, `align`, `offset`, `anchor`, `title`, `description`, `width`, `focusOnOpen`, `unstyled`, `role`.
- **herdview fit:** §1 pane menu and rename. `workbench/RenameDialog.tsx` (114 lines) is a short "rename" form and the docs name exactly that use. Also: quick "New…" choices, and host-picker forms.
- **Verdict:** use. Keep `dialog` for flows that must take over the screen on a phone.

### profile-menu
- **What it is:** a dropdown behind an avatar, with name, email, items (label, icon, badge) and an optional "finish setup" progress row.
- **Props:** `name, email, avatar`, `items: {id,label,icon?,badge?,onSelect?}[]`, `setup: {done,total,next,onContinue}`.
- **Hard-coded:** **`items` defaults to Settings, Docs, Apps "New" and Logout.** It exports `SettingsIcon`, `LanguageIcon`, `DocsIcon`, `AppsIcon` and `LogoutIcon`.
- **herdview fit:** §10 Shell (the K3 frame) and §11 operator. `name` is the operator or this device, and `email` the Gate or bridge host. Items: Settings, Language, Tips, Diagnostics and Sign out (on an operator build). `setup` takes the detected guide steps (`GuideTips.tsx` `guideSteps`) and `onContinue` reopens the guide. It replaces part of `shell/ShellMenu.tsx`.
- **Verdict:** **use with an adapter.** Always pass `items`.

### progress-tracker
- **What it is:** a "Getting started" checklist card in which **the user ticks steps** (there is also an `autoPlay` demo mode), with a celebratory progress bar.
- **Props:** `steps: {id,label,done?,icon?}[]`, `title="Getting started"`, `autoPlay`, `interval`, `onChange`.
- **herdview fit:** none. Release steps have pass/fail/unproven states that a person must not tick, and first-run steps are *detected*, not ticked (`setup-guide` already covers first run). The DRAFT lists it for release and activity, so it needs correcting.
- **Verdict:** no fit.

### project-card
- **What it is:** a project card with a subtask ring that opens on hover into a task list, members and a status menu.
- **Verdict:** no fit (reconstructed, no types).

### prompt-library
- **What it is:** saved prompt templates with `{variables}`. You fill in the blanks, see a token estimate, then use or copy the result.
- **Props:** `templates: {id,title,category?,tone?,body,variables?}[]` (**required**: it reads `templates[0]` without a guard), `value/defaultValue/onSelect`, `onUse(prompt, template, values)`, `onCopy`, `title="Prompts"`, `useLabel="Use prompt"`.
- **Hard-coded:** nothing, but missing templates crash it. Reconstructed, no types.
- **herdview fit:** §7 "Quick replies: one tap sends a stored answer" and the Replies section of `workbench/ChatSections.tsx`. Each quick reply becomes a template, and `onUse` inserts the text into the draft. Placeholders such as `{branch}` would be a new ability.
- **Verdict:** use with an adapter, as an option. It is heavier than the one-tap chips the job asks for. Keep chips for one tap, and use this for templates that have variables.

### rate-limit-planner
- **What it is:** a chart for planning cron and batch runs against an API's tokens-per-minute limit.
- **Verdict:** no fit.

### rating
- **What it is:** a star rating or thumbs up/down control.
- **Verdict:** no fit (herdview rates nothing).

### reaction-bar
- **What it is:** a pill with like, comment, repost and share counts.
- **Verdict:** no fit.

### reasoning-summary
- **What it is:** a bar of how long an agent thought, split by step kind (search, analyze, code…), with per-model effort and cost, and sources.
- **herdview fit:** weak. Run events have kind `message|tool` and durations, but no reasoning kinds or effort. The DRAFT lists it for the Workbench chat, so it needs correcting.
- **Verdict:** no fit.

### repo-map
- **What it is:** a treemap of a repo's files, tinted by which agent edited them.
- **herdview fit:** none. There is no per-agent file edit data.
- **Verdict:** no fit.

### resizable
- **What it is:** a panel group with drag handles, keyboard steps, min/max and collapsible panels.
- **Props:** `ResizablePanelGroup {direction, onLayout(sizes%), keyboardStep}`, `ResizablePanel {defaultSize, minSize, maxSize, collapsible, collapsedSize}`, `ResizableHandle {withHandle, aria-label}`.
- **herdview fit:** §1 "Split the workbench; drag dividers". v2 wraps it in `kit/SplitPane.tsx`, **but that wrapper is used only by the kit gallery.** The real Workbench draws its own dividers in `workbench/SplitDivider.tsx` (100 lines of pointer and keyboard code over Herdr's absolute grid). It also fits the Explorer | work-area split and the Files tree | editor split (`pane-tools/FilesTool.tsx`).
- **Verdict:** use (already imported). Use `SplitPane` (nested from `layoutDividers`) for the pane grid in place of `SplitDivider.tsx`, unless the server-driven absolute layout makes nesting impossible. If so, `SplitDivider.tsx` must give that reason (K4).

### response-stream
- **What it is:** a streamed assistant answer in its writing, stopped, failed and done states, with continue, retry, steer chips, copy and regenerate.
- **Hard-coded:** **`text` defaults to "Roll the new billing page out "**. Other samples: error "Connection lost…", agent "atlas", `meta` with tokens 182.
- **herdview fit:** none. A pane's output is a terminal, not an answer string.
- **Verdict:** no fit.

### review-center
- **What it is:** a human-in-the-loop queue. The reviewer approves, rejects, edits or skips each agent output, using risk and confidence filters, an SLA timer, a unified diff for code items with flagged spans, plan steps, keyboard shortcuts and an imperative `ref` handle.
- **Props:** `items: ReviewItem[]` (`{id,title,agent,model?,icon?,type,risk,confidence,createdAt,reasoning?,fields?,body?,files?:{path,added?,removed?,diff?,start?}[],steps?,format?}`), `onDecide(item,{decision,reason?,text?,fields?})`, `onUndo`, `onSkip`, `reviewed`, `total`, `sla`, `now`, `lowConfidence`, `reasons`, `order`, `filter/defaultFilter/onFilterChange`, `ref`.
- **Hard-coded:** the rejection reasons "Wrong info", "Tone"…. `items` defaults to `[]`, which is safe.
- **herdview fit:** **poor for the §4 review queue as it is.** herdview's queue (`agents/ReviewPanel.tsx`, `ReviewSummary`) is **read-only**: the parent Pi writes the verdict, and there is no `verdict` write method (`SUBAGENT_WRITE_METHODS` = send, interrupt, close, hold, unhold). Approve and Reject buttons would do nothing. Its unified-diff file view is the only kit part that draws a git diff, which is what `DiffProof.tsx` needs, but that view cannot be used on its own.
- **Verdict:** no fit until herdview gains a verdict write. If the owner wants humans to give verdicts, this is the component to build that on. The DRAFT lists it for review, so mark it as conditional.

### root-cause-tree
- **What it is:** a tree of hypotheses for a failure, with or/and gates, ruled-out and confirmed states, and evidence.
- **Hard-coded:** **`failure = DEFAULT_FAILURE`** (exported).
- **herdview fit:** none. The `rca` subagent role returns an unstructured report.
- **Verdict:** no fit.

### run-controls
- **What it is:** a chat composer for one agent run. It shows the prompt, the streamed answer, Stop, Resume, Retry and Dismiss, sends steers while running and queues messages, and has chat/act mode, a permission level and a context meter.
- **Hard-coded:** **a sample `agent` ("travel"), `prompt` ("Plan four days in Lisbon…"), `answer`, `status="running"` and `context=0.34`.**
- **herdview fit:** weak. The §7 composer sends a shell line, text or a key to a terminal, and there is no answer string. The DRAFT puts it under Agents/release, which is wrong: it has nothing to do with releases.
- **Verdict:** no fit. Correct the DRAFT.

### running-now
- **What it is:** a header trigger with a progress ring and the count of agents "running" or "needing you", which opens a popover of background tasks with Pause, Resume and Open and an "Open Tasks" footer.
- **Props:** `tasks: {id,title,step,done,total,state: running|paused|needs-you|done}[]`, `onPause`, `onResume`, `onOpen`, `onOpenAll`, `open/defaultOpen/onOpenChange`, `align`, `labels: Partial<RunningNowLabels>` (every word can be replaced, so it is fully translatable).
- **Hard-coded:** **`tasks` defaults to 5 samples. `defaultOpen` is true in the code.** The Pause and Resume buttons render for running and paused rows **even with no callback**.
- **herdview fit:** §10 "Tab strip with live badges" / "Status bar: panes waiting", and §4 inbox at a glance. Each agent pane on the board (`client/agents-board.ts` `BoardItem`) becomes a task: `waiting`→needs-you, `working`→running, `done`→done. `step` is the status message (the question for a waiting pane). `done/total` are 0/0, so the ring stays empty. `onOpen` opens the pane, and `onOpenAll` goes to Agents. For subagents, Pause and Resume map to `agents.hold` / `agents.unhold`.
- **Verdict:** **use with an adapter.** Pass `tasks` (even `[]`), `defaultOpen={false}` and `labels` via `t()`. Plain panes cannot pause, so hide `.ui-rnc__row-btn` for them or map them to a state that has no button. It replaces the waiting count in `shell/StatusBar.tsx` and `ShellHeader.tsx`.

### run-transit
- **What it is:** a tile for one long job moving from A to B, with progress, ETA and the agent's mark riding the bar.
- **herdview fit:** none. A pane move is instant, and a deploy has no progress fraction.
- **Verdict:** no fit.

### run-window
- **What it is:** a tile with a draggable time window on a ruler of minutes from midnight. It can wrap past midnight, has a "now" line, and snaps to a step.
- **Props:** `range: [min,max]`, `start`, `end`, `now`, `onChange(start,end)`, `step=5`, `agent`, `label="Run"`, `title="Run Window"`, `icon`, `actionLabel/onAction`.
- **herdview fit:** §8 Notifications "quiet hours" (HH:MM, may cross midnight, `TerminalAlertsSections.tsx`). Use `range=[0,1440]` or a range that crosses midnight, with `title`/`label` set to "Quiet hours" and no `agent`.
- **Verdict:** use with an adapter, as an optional visual next to two `time-picker`s.

### scheduled-runs
- **What it is:** a week grid of usage-limited sessions into which queued tasks are sorted and split.
- **Hard-coded:** sample tasks, days, sessions and agents.
- **Verdict:** no fit.

### scroll-area
- **What it is:** a scroll box with styled bars (hover, scroll or always), edge fades and `viewportRef`.
- **Props:** `orientation`, `type`, `fade`, `maxHeight`, `viewportRef`, `onScroll`, `aria-label`.
- **herdview fit:** §2 Explorer tree, the §4 inbox list, the §7 chat peek, the §1 tab strip (horizontal), the key bar (horizontal, `FrameKeyRow.tsx`) and the §5 milestones list. It is not for the terminal, which has its own scrollback.
- **Verdict:** use.

### segmented-control
- **What it is:** a radio or tab switch of 2–6 options with a sliding pill (`buttons`, `tray` or `underline`). Each option can carry a count or badge.
- **Props:** `options: {value,label?,icon?,count?,badge?,disabled?,ariaLabel?,controls?}[]`, `value/defaultValue/onChange`, `size`, `variant` (**the code default is `buttons`**), `fullWidth`, `kind: radio|tabs`.
- **herdview fit:** already used 15 times (reply kind, input modes §7, trends period §5, milestones filter, theme §8). `kind="tabs"` with counts fits view tabs such as Agents' inbox, subagents, review, handoffs and release.
- **Verdict:** use (already in use). Set `variant` explicitly.

### select
- **What it is:** a single-select field with icons and descriptions on its options, and label, hint and error.
- **herdview fit:** §8, and `kit/HostPicker.tsx` (already).
- **Verdict:** use (already in use).

### separator
- **What it is:** a horizontal or vertical hairline, optionally with a label in the middle.
- **Props:** `orientation`, `label`, `decorative`.
- **herdview fit:** §8 Settings groups (`settings-ui.tsx` `Group` draws `border-b`). Also the §10 status bar ("2 hosts | 1 waiting") and toolbar groups.
- **Verdict:** use.

### setup-guide
- **What it is:** a floating guide of groups of steps that can be folded away.
- **Props:** `groups: {id,title,tasks:{id,label,done?}[]}[]`, `title`, `onEdit`, `onClose`, `onChange(doneIds)`.
- **Hard-coded:** **`groups = DEFAULT_GROUPS`.**
- **herdview fit:** first run and §10 tips. Already used in `settings/GuideTips.tsx` with detected steps.
- **Verdict:** use (already in use).

### skeleton
- **What it is:** `Skeleton` (a shape) and `Loading` (an aria-busy wrapper that keeps the real layout's class).
- **herdview fit:** every loading state. Already used in `agents/ListSkeleton.tsx`. **`insights/parts.tsx` `SkeletonRows` is a hand-written `animate-pulse` copy** used in `MilestonesTab`, `TrendsTab` and `InsightsScreen`.
- **Verdict:** use. Replace `SkeletonRows`.

### smart-recommendation
- **What it is:** a card with one recommended option (reason, signal 0–3), alternatives, accept and undo.
- **herdview fit:** weak. `DecisionPanel` shows the recommended choice first, but a key sent to a pane cannot be undone, and `decision-card` is the right component.
- **Verdict:** no fit.

### spinner
- **What it is:** a 14px `currentColor` spinner, with `role=status` when it has a label.
- **herdview fit:** "Check again" (§3 health), connect and reconnect (§10 status), pairing waits, git fetch/pull/push (§6) and send buttons. It is not imported today. The README lists it among the eight components marked "use it" but used nowhere.
- **Verdict:** use.

### stat-card
- **What it is:** a KPI card with a rolling number, change %, icon, a chart slot, link or button behaviour, a selected state and loading.
- **Props:** `label, value, format, change, changeFormat, changeLabel, lowerIsBetter, icon, chart, layout, footer, loading, href, onClick, hitProps, action, selected`.
- **Hard-coded:** **`label="Spend"`, `value=2741`, `change=16.5`, `changeLabel="vs last week"`, and `chart ?? <TrendChart sample>`.** It imports `../trend-chart`.
- **herdview fit:** §5 Overview counters (already, via `insights/parts.tsx` `Stat`, which passes `change=NaN` and hides the chart). §3 machines counts.
- **Verdict:** use (already in use). Better: pass a real `trend-chart variant="sparkline"` as `chart` from the series, rather than hiding the slot. With `hitProps` the cards can act as tabs for the Insights sections.

### stepper-form
- **What it is:** a multi-step form wizard with validation, Back and Edit, a review step and a success screen. Helpers: `StepperField`, `StepperInput`, `StepperTags`, `StepperChoices` (radio cards), `StepperReview` and `StepperSuccess`.
- **Props:** `steps: {id,title,heading?,description?,render(ctx),validate?}[]`, `initialValues`, `onComplete(values)` (a promise shows `submittingLabel`), `initialStep`, `step/onStepChange` (controlled), `submitLabel="Finish"`, `submittingLabel="Creating…"`, `success(values, reset)`.
- **Hard-coded:** **`steps = DEFAULT_STEPS`** (a sample workspace setup).
- **herdview fit:** first run (no machine yet) and §3 "Connection dialog: bridge URL, cloud sign-in, pair, retry". The steps would be: Gate URL → owner token → choose a host (`StepperChoices` over `GateRoom[]`) → waiting for confirmation → `StepperSuccess`. It replaces the hand-written `PairStepper` and the stage switch in `machines/ConnectionPanes.tsx` `GatePane`.
- **Verdict:** **use with an adapter.** Pairing moves forward on socket events, so drive `step` in controlled mode from `useConnectionPairing`.

### switch
- **What it is:** a toggle with label, description and `placement="end"` for settings rows.
- **Verdict:** use (already in use; `settings-ui.tsx` `PrefSwitch`).

### tag-input
- **What it is:** chips in one field, with validate, normalize, split on paste, a maximum count and form posting.
- **Props:** `value/defaultValue/onChange: string[]`, `validate(tag) => true | msg`, `normalize`, `splitOnSpace`, `max`, `avatar`, `label/hint/error/optional`, `placeholder`, `name`.
- **herdview fit:** §8 Keyboard "touch key row (reorder, remove, add)" in `settings/MachinesKeysRepliesSections.tsx`. Use `validate = key ∈ KEY_SPECS` and `max`. It cannot reorder, so keep the move buttons.
- **Verdict:** use with an adapter, as an option. It covers add, remove and paste a list. Reordering stays custom.

### text-area
- **Verdict:** use (already in use). It fits the §7 composer (`onSubmitShortcut` for ⌘↵, `expandable`, `inputClassName` for a monospace font) and §5 notes.

### text-field
- **Verdict:** use (already in use, 22 imports). `copyable` with `readOnly` fits "Copy a path" (§6) and showing an address (§3). `clearable` fits the filters.

### thinking-loader
- **What it is:** a one-line pill with a spinner that cycles through phase labels and turns into "Thought for Ns" when done.
- **Props:** `phases`, `interval`, `phase` (controlled), `loop`, `done`, `doneLabel`, `size`, `variant: pill|plain`.
- **Hard-coded:** **`phases` defaults to "Thinking / Searching the web / Reading sources / Writing response".**
- **herdview fit:** weak. It could show an agent pane's "working" state in the chat row (§7) with `phases=[status msg]`. That is a small, decorative use.
- **Verdict:** use with an adapter, as an option. Always pass `phases`. Do not use its timer, because it would invent progress.

### thinking-state
- **What it is:** a timed reveal of thinking and search steps with sources, then "Finished thinking".
- **herdview fit:** none. It reveals steps on a timer, which is a demo pattern. The DRAFT lists it for the Workbench chat, so it needs correcting.
- **Verdict:** no fit.

### time-picker
- **What it is:** an "HH:mm" field with a list of times at a step, min and max, a 12/24-hour cycle and locale, and label, hint and error.
- **Props:** `value/defaultValue/onChange("HH:mm"|null)`, `step=15`, `min`, `max`, `hourCycle`, `locale`, `placeholder`, `label`, `hint`, `error`, `optional`, `size`, `name`.
- **herdview fit:** §8 Notifications quiet hours, which is `ClockField` in `settings/TerminalAlertsSections.tsx` today: a text field checked with `parseClock`. It is an exact fit, and crossing midnight is two separate values.
- **Verdict:** **use** (replaces `ClockField`).

### tips-panel
- **Verdict:** use (already in use: `GuideTips.tsx`, `ShellMenu.tsx`). Note that it also exports a `Kbd`.

### toaster
- **Verdict:** use (already in use via `kit/toast.ts`). `toast.promise` fits git fetch/pull/push and save (§6).

### toggle-group
- **What it is:** a group of toggles that allows several on at once (`type="multiple"`) or one (`single`), in `tray` or `buttons` style.
- **Props:** `items: {value,label?,icon?,ariaLabel?,disabled?}[]`, `type`, `value/defaultValue/onChange`, `variant`, `size`, `disabled`.
- **herdview fit:** §4 "Filter by lane and by host" (Running, Needs you, Done… and hosts, multiple). Also the §5 milestones kind filter, the §8 "which events notify", and explorer show/hide sections.
- **Verdict:** **use.** It is not imported today.

### token-budget
- **What it is:** a tile with one bar per run of tokens used, coloured by model, against a per-run limit line.
- **Props:** `runs: {id,tokens,model?,label?}[]`, `limit`, `models: {id,name,color?}[]`, `title`, `icon`, `actionLabel/onAction`, `formatTokens`.
- **Hard-coded:** **`runs` and `models` default to samples, `limit=250_000`, and `title="Research agent tokens"`.**
- **herdview fit:** §5 or §4. It would fit `SubagentRunUsage.totalTokens` per request with `model`, but herdview has no list of usage across requests (only `agents.report` per request), and no per-run limit. `contextLimit` is a context size, not a budget.
- **Verdict:** no fit now. It becomes usable with an adapter if a usage list is added. The DRAFT lists it for the Workbench chat, which is wrong.

### token-flow
- **What it is:** a Sankey diagram of tokens and cost from sources through models to outcomes.
- **Verdict:** no fit. It also has no `defaultProps` export: only `export { TokenFlow }`.

### tool-access-map
- **What it is:** a map of agents to the tools they may use and use, with each call's input and output and Replay.
- **Verdict:** no fit (herdview has no tool-permission inventory).

### tool-activity
- **What it is:** a tile with a dot matrix of tools × days, each dot sized against that tool's busiest day.
- **Props:** `tools: {id,name,color?}[]`, `days: {label, counts: Record<toolId, number>}[]`, `unit="calls"`, `title="Tool Activity"`, `icon`, `actionLabel/onAction`.
- **Hard-coded:** **`tools` and `days` default to samples.**
- **herdview fit:** §5 Activity and Milestones "what changed". Use rows = `MilestoneKind` (or hosts, or panes) and days = counts per day from `MilestoneRow.at`, with `unit="events"`. It adds a fortnight-at-a-glance view to `insights/ActivityTab.tsx`, whose proportion bar is hand-made.
- **Verdict:** use with an adapter. Always pass `tools`, `days` and `title`.

### tool-call-card
- **What it is:** one tool call (name in a monospace font, a summary, status as a spinner, check or "Failed" with a live timer or duration, args and result as highlighted JSON, Retry). `ToolCallGroup` folds several calls into one "Used N tools" header.
- **Props:** `name`, `status: running|success|error`, `summary`, `icon`, `args`, `result`, `error`, `startedAt`, `duration`, `defaultOpen/open/onOpenChange`, `openOnError`, `onRetry`, `maxCodeHeight`. Group: `label`, `runningLabel`, `duration`, `defaultOpen/open/onOpenChange`.
- **Hard-coded:** English ("Failed", "Show all", "Retry", "Used N tools"). No sample data.
- **herdview fit:** §4 "Evidence per request". The `SubagentRunEvent`s with `kind:"tool"` (from `agents.timeline`) map as: `toolName`→name, `status` ok/error/running→success/error/running, `durationMs`→duration, `startAt`→startedAt. There are no args or results (only `detailRef`), so the cards show headers only. `agents/EvidencePanel.tsx` copied its layout and rejected it only because of English.
- **Verdict:** **use with an adapter** for the run's tool events, inside a `ToolCallGroup`. The verification state machine in `EvidencePanel` stays custom (badges with words).

### tool-calls-network
- **What it is:** a list of every LLM and tool call, like the browser's DevTools Network tab: a timeline, filters (errors, retries), sorting, and a detail pane with request and response.
- **Props:** `calls: {id,name,detail?,kind:llm|tool,status,agent,start,end?,phases?,tokensIn?,tokensOut?,cost?,request?,response?,retries?}[]`, `agents`, `now`, `startedAt`, `live`, `openId/defaultOpenId/onOpenChange`, `rows=12`, `title`.
- **herdview fit:** §4 evidence. It is an alternative to `trace-waterfall` for long runs (events `message`→llm, `tool`→tool, times relative to `startedAt`). There are no request or response bodies.
- **Verdict:** use with an adapter, as an option. Pick it or `trace-waterfall`, not both.

### tooltip
- **What it is:** a label tooltip with an optional shortcut chip. Text only.
- **herdview fit:** every icon-only control in §10, §1 and §2. Combine it with `kbd` shortcuts from `client/key-bindings.ts`.
- **Verdict:** use.

### trace-waterfall
- **What it is:** a timeline of nested spans (agent, subagent, llm, tool) with cost and token totals, a "Slowest" tag, fold and open details, and a live clock.
- **Props:** `root: TraceSpan` (`{id,name,kind,status:running|done|failed,start,end?,detail?,icon?,model?,tokensIn?,tokensOut?,cost?,input?,output?,error?,children?}`), `now`, `startedAt`, `collapsed/defaultCollapsed/onCollapsedChange`, `openId/defaultOpenId/onOpenChange`, `markSlowest`, `minRange`, `formatCost`, `title="Trace"`.
- **Hard-coded:** English kind and status labels. No sample data, because `root` is required.
- **herdview fit:** §4 "Request detail" and "Evidence: metrics" (`agents/SubagentDetail.tsx` and `EvidencePanel.tsx`). Build the root from `SubagentRunTrace`: root = the request (kind `subagent`, cost and tokens from `usage`), children = `page.events` nested by `parentEventId` (`message`→llm, `tool`→tool), with times relative to `usage.startedAt`. `page.inFlight` means the span is running. A page truncated at 100 events must say so outside the component.
- **Verdict:** **use with an adapter.** This is the strongest new visual for Agents/subagents.

### tree-view
- **Verdict:** use (already in use via `kit/WorkspaceTree.tsx`, §2).

### trend-chart
- **What it is:** a bare chart (line, area, bar or sparkline) without a card, with null gaps, a "previous" overlay, a shared hover index and its own formatters.
- **Props:** `labels`, `tooltipLabels`, `series: {label, values:(number|null)[], color?, previous?}[]`, `variant`, `format`, `axisFormat`, `height`, `axis`, `tooltip`, `zero`, `index/onIndexChange/defaultIndex`, `label`, `emptyText`, `fill`.
- **Hard-coded:** a palette. Its data defaults to empty, which is safe.
- **herdview fit:** §5 Trends. `insights/TrendsTab.tsx` dropped the chart because "it cannot say –", **but `null` values draw a gap**, so an uncovered day is not drawn as 0. Only "≥ n" lower bounds cannot be shown, and the table can keep those. It is also the sparkline for `stat-card`.
- **Verdict:** **use with an adapter** (`SeriesDay[]` → labels and series, `missing`→null). Keep `TrendsTable.tsx` under it. The README lists it among the eight components marked "use it" but imported nowhere.

### usage-meter
- **What it is:** a billing card of credits used by category against the plan total, with limit meters (seats, storage), a period switch, a reset date and an Upgrade button.
- **Hard-coded:** **`total=10000`, `used`, `limits`, `periods` and `daily` default to samples. `title="Acme AI"`, `plan="Pro plan"`.**
- **herdview fit:** none. herdview has no credits or plan. A provider `usage_limit` with `resetAt` is a single fact, not a meter. The DRAFT lists it for Insights and Machines, so it needs correcting.
- **Verdict:** no fit.

### voice-session
- **What it is:** a live voice call card with speaking lanes, latency budget, transcript and barge-in.
- **herdview fit:** none. §7 dictation is speech-to-text into the draft (`client/speech.ts`).
- **Verdict:** no fit.

### writing-assistant
- **What it is:** a small "Quill" writing helper.
- **Hard-coded:** **only `WritingAssistantDemo` is exported**, with no props.
- **Verdict:** no fit.

---

## Recommended use by herdview view

| View | Use (already in use, or new) | Use with an adapter | Optional |
|---|---|---|---|
| **Frame / Shell** (§10, K3) | icon-button, tooltip, kbd, separator, spinner, scroll-area, toaster, notification-stack, popover | **running-now** (header: agents running or needing you; replaces the waiting count in StatusBar/ShellHeader), **profile-menu** (operator or device, Settings, Language, Tips, Diagnostics, setup progress) | hover-card |
| **Agents: inbox and lanes** (§4) | toggle-group (lane and host filter), segmented-control `kind="tabs"` with counts, scroll-area, skeleton | **permission-request** (tool-permission prompts only), running-now | hover-card (pane peek) |
| **Agents: subagents and evidence** (§4) | spinner | **trace-waterfall** (run events tree), **tool-call-card + ToolCallGroup** (tool events) | tool-calls-network (instead of trace-waterfall for long runs) |
| **Agents: handoffs** (§4) | – | **handoff-swimlanes** (`SubagentHandoff[]` → lanes and tasks, without approve/reject) | handoff-relay only through a fork |
| **Agents: review and release** (§4) | – | – | review-center **only if** herdview adds a verdict write. Nothing in this range fits release (progress-tracker and run-controls were wrong guesses) |
| **Insights** (§5) | stat-card (with a real sparkline), skeleton (replaces `SkeletonRows`), toggle-group (milestones filter) | **trend-chart** and **kpi-chart** (Trends, null gaps), **tool-activity** (milestones or activity per day) | metering-chart, model-usage (only once usage is summed across reports) |
| **Machines** (§3) | text-field `copyable`, spinner | **integration-picker** (pairings directory), **latency-range** (health p50/p95 per hour per source), **stepper-form** (Gate pairing flow) | hover-card |
| **Workbench: terminal, tabs, splits** (§1) | **resizable** (via `kit/SplitPane`, in place of `SplitDivider.tsx`), icon-button, tooltip, scroll-area (tab strip, key row), kbd, segmented-control | – | – |
| **Workbench: chat and composer** (§7) | text-area (`onSubmitShortcut`, `expandable`), icon-button (dictation, attach), popover | prompt-library (quick replies that have variables) | thinking-loader (the pane's working state, always with explicit `phases`) |
| **Git and Files** (§6) | text-field `copyable` (copy path), toaster `toast.promise` (fetch/pull/push), spinner, resizable (tree \| editor), scroll-area | – | – |
| **Settings** (§8) | form-field, switch, select, number-input, **time-picker** (quiet hours), toggle-group (which events notify), separator, kbd, segmented-control | tag-input (touch key row: add, remove, paste; reorder stays custom) | run-window (quiet hours visual) |
| **First run** | setup-guide | **stepper-form** (bridge or Gate → token → choose host → done) | – |

**Corrections to the DRAFT mapping in the kit-first README** (for the components in this range):

- **No fit:** `inline-diff` (it diffs prose, not git), `integration-settings` (its fields are fixed), `otp-input` (pairing uses a token, not a code), `message-actions`, `reasoning-summary`, `thinking-state`, `usage-meter`, `token-budget` (no usage data across requests), and `plan-vs-actual` (no planned durations).
- **Wrong place:** `progress-tracker` (the user ticks its steps, so it cannot show detected release proof) and `run-controls` (a chat composer for streamed answers, unrelated to release).
- **Fork only:** `handoff-relay` (demo-only export).
- **Conditional:** `review-center` (herdview's review queue is read-only).

## v2 hand-written components that a component in this range should replace

| v2 file (under `herdview_v2/src/components/`) | Replace with | Notes |
|---|---|---|
| `agents/HandoffsPanel.tsx` | handoff-swimlanes | keep `handoffs-model.ts` `lanesOf` as the adapter |
| `agents/EvidencePanel.tsx` (the run and metrics part) | trace-waterfall, plus tool-call-card / ToolCallGroup | the verification state stays custom |
| `agents/SubagentDetail.tsx` (the timeline part) | trace-waterfall | – |
| `agents/DecisionPanel.tsx` (tool-permission prompts only) | permission-request | other questions go to decision-card (outside this range) |
| `insights/parts.tsx` `SkeletonRows` | skeleton `Loading` + `Skeleton` | – |
| `insights/parts.tsx` `Stat` | stat-card with a real `trend-chart` sparkline | not `chart={<span/>}` |
| `insights/TrendsTab.tsx` (no chart today) | kpi-chart / trend-chart above `TrendsTable.tsx` | – |
| `insights/ActivityTab.tsx` (hand-made proportion bar) | tool-activity | – |
| `machines/PairingsSection.tsx` | integration-picker | – |
| `machines/ConnectionPanes.tsx` `PairStepper` and the `GatePane` stage switch | stepper-form (controlled) | – |
| `machines/HealthParts.tsx` / `HealthSection.tsx` (p50/p95 as numbers only) | latency-range above the table | – |
| `workbench/SplitDivider.tsx` | resizable via `kit/SplitPane.tsx` | the wrapper exists and is unused outside the gallery |
| `workbench/RenameDialog.tsx` | popover with text-field | – |
| `workbench/ReadingTools.tsx` (native controls) | form-field with number-input, select and switch | – |
| `workbench/ComposerExtras.tsx` (the dictation and attach buttons) | icon-button + tooltip | – |
| `settings/TerminalAlertsSections.tsx` `ClockField` | time-picker | – |
| `settings/settings-ui.tsx` `Group` border | separator | small change |
| `shell/StatusBar.tsx` and `shell/ShellHeader.tsx` (the waiting count) | running-now | – |
| `shell/ShellMenu.tsx` (the account and setup part) | profile-menu | – |
| `kit/TabStrip.tsx` (the close button) | icon-button | the strip itself stays custom: the kit has no closable tabs |
| `kit/KeyBar.tsx` / `workbench/FrameKeyRow.tsx` (the scroll container only) | scroll-area horizontal | the keys, the repeat behaviour and the frozen-frame rules stay custom |
