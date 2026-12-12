# TavrixUI kit: the 19 `agent*` screens, read for herdview

Kit root: `herdview/vendor/tavrix/code/screens/`. Every file of each screen was read: index.tsx, the other .tsx/.ts parts, demo.tsx, and the CSS for layout and container queries. For the two minified conversions (`agent-chat-rail/thread.tsx` and `agent-orchestration/orchestration.tsx`) I read the props, defaults, sample data and the AppShell call, and only skimmed the rest. `agent-tool-calls/tool-calls.tsx` is the same kind of conversion; for it I took the props and responsive rules from its typed `index.tsx` and its `index.css`.

## Things every screen in this scope shares

- **Frame.** Every screen renders `screens/app-shell` (`AppShell`), either directly or through `AgentShell` in `agent-activity/agent-layout.tsx`. The screen's props are `Omit<AppShellProps, …> & {…}`. The screen passes its own `nav`, `groups`, `workspace`, `workspaceMeta` and `active`, and then spreads `{...shellProps}` last. **So herdview's sidebar (`useKitShell`, as the pilot does) replaces the kit's fixed nav without a fork.** The exception is `active` and `onNavigate`, which some screens omit from the props type and then hard-code: Activity, Memory, Permissions, Schedules, Tasks and Usage all omit `active`.
- **Hard-coded sidebars, overridable through the spread:** agent menu (Thread · Inbox · Tasks · Memory, plus a Workspace group of Schedules · Activity · Usage · Permissions · Settings), workspace "Fieldwork" or "Northwind", and meta "Pro · Personal".
- **Work area.** Most screens open the selected item in the AppShell work area with `useWorkArea({ tabs:[…], newTab:false })` and a `panelTitle` ("Step", "Task", "Agent"…).
- **Responsive (AppShell, `app-shell/index.css` @container `ui-as`).**
  - At ≤ 900 px the sidebar becomes a drawer that slides in from the left (`width: min(264px, 100% − 56px)`).
  - The work area becomes an **overlay sheet from the right**, `min(360px, 100% − 56px)` wide, over a scrim, so it is about 334 px at 390 px.
  - Each screen adds `padding-top: ~56px` or `padding-left: 46px` to make room for the floating drawer and panel toggles.
  - Each screen also has its own container queries at about 720, 560, 480 and 400 px that hide secondary columns and collapse labels.
- **States.** Nearly every screen takes `loading` (skeletons, `Loading` with role=status, fades in after 150 ms) and `empty` (`EmptyState` with an action). `agent-skills` is the exception: no loading or empty.
- **Strings.** All text is fixed English. Some screens expose a `labels` object: Activity, Memory, Permissions, Schedules, Skills, Tasks, Usage, Thread and Chat-rail.
- **Sample defaults leak.** Most data props *default to sample data*, so herdview must pass `[]` or `{}` explicitly where it has nothing. The leaks that matter are listed per screen.

---

## 1. `agent-inbox-board`

**What it is.** Background agent tasks in three lanes (Needs you · Running · Done), shown as a board or a list.
- Scope tabs: All, Needs you, Running, Done.
- An "Agents" filter menu hides an agent's tasks. "New task" opens a dialog.
- A card opens in the work area (title "Task"): what it needs, then Approve / Reject (or Retry, or Open), a live timer, agent, sources, tool calls and steps.
- A task that changes lane waits 900 ms and then animates to its new place (FLIP). J/K step through tasks.

**Layout.**
- Toolbar: scopes on the left; on the right the board/list toggle, the Agents filter and New task. Below it, three columns (max 320 px each) or a list grouped by lane with sticky heads.
- At ≤ 760 px the columns stack vertically and the list rows drop their description.
- At ≤ 560 px the scopes wrap onto their own row, tool labels hide and New task becomes an icon.
- At 390 px it is a single stacked column, and the work area is the right sheet.

**Props.**
- Data: `tasks?: AgentTask[]` (`{id,title,description?,agent,status:"waiting"|"failed"|"running"|"done"|"stopped",startedAt?,elapsed?,sources?,tools?,steps?:{label,time?}[]}`), `agents?: InboxAgent[]` (`{id,name,color?}`), `workspace`, `defaultView: "board"|"list"`, `defaultOpen`.
- Callbacks: `onApprove`, `onReject`, `onRetry`, `onOpen` (shows Open on running/done tasks), `onCreate`.
- States: `loading`, `empty`.
- No ReactNode slots.
- Hard-coded:
  - NAV (Thread, Inbox (live count), Tasks, Memory, Skills) and GROUPS. Both can be overridden through the spread.
  - Sample tasks when `tasks` is undefined. `defaultOpen = "migrate"`. `agents` defaults to the sample.
  - The New task dialog always shows.
  - All strings.

**Kit pieces.** AppShell (`useWorkArea`, `ShellMenu`, `EmptyState`, `Loading`, `Skeleton`, `useToast`); its own pixel `AgentMark` and `StateMark`.

**herdview fit.** This is §4 Agents, "Inbox of requests needing a human", "Filter by lane", "Request detail" and "Reply from the row".
- Data: `components/agents/useBoardRows.ts` (BoardEntry: `row.title/msg/agent/since/machineLabel/space`) through `laneOfEntry`. This is already done in the pilot: `herdgate-kit/herdview_v2/src/components/agents/KitAgentsScreen.tsx`.
- What does not fit:
  - herdview's reply (a shell line, text or a key) cannot be expressed as Approve / Reject.
  - There is no host filter, only an agent filter. "Filter by host" is missing.
  - `sources` and `tools` counts have no source.

**Verdict.** **Fork (done in the pilot).** The fork adds `renderActions(task)` to replace the panel's Approve / Reject, and gates "New task" on `onCreate`. Still to consider: a host scope next to the lane scopes.

---

## 2. `agent-thread`

**What it is.** The orchestrator conversation in the AppShell. It is a thin wrapper (43 lines) over `agent-chat-rail/thread.tsx`, a ~3 700-line `@ts-nocheck` conversion of upstream's minified chunk, and it uses that screen's CSS.
- The thread: user messages; agent messages made of parts (tool steps, text, task cards with progress rings, artifact chips, errors). Streaming caret and Stop.
- A **decision dock above the composer**, with these kinds:
  - "decision" / "pick": up to 5 options, keys 1–n, Later, a pager with "1 of N", and a free-text "Something else…".
  - "approval": Approve / Decline.
- A task panel in the work area (goal, needs-you, steps, history, artifacts, decided).
- Offline and reconnecting banners with a queued message, Back online, Retry now.
- An unread divider, a **"While you were away" card**, "Jump to latest", uploads with progress rings, dictation, and a header summary (N running · N need you).

**Layout.**
- Centred single-column thread. The composer (kit `ChatComposer`) is pinned at the bottom with the dock above it. Artifacts go in the work area, closed by default, panel width 420.
- Sidebar: the agent menu Thread / Inbox / Tasks / Memory plus Workspace › Settings, overridable through the spread.
- Container queries at ≤ 560 px and ≤ 400 px tighten the column and dock. At 390 px it is one column with the composer pinned.

**Props** (`AgentThreadProps`, typed in `agent-chat-rail/index.tsx`).
- Data:
  - `messages?: ThreadMessage[]`. Passing it makes the thread controlled and stops the scripted ops.
  - User messages: `{id, role:"user", at, text, status?:"queued"|"sending"|"sent"|"failed", attachments?}`.
  - Agent messages: `{id, role:"agent", at, parts, streaming?}`, where a part is one of `tools{tools:{id,label,icon?,status,ms?,startedAt?}[]}`, `text`, `artifacts{names}`, `task{task:{id,title,status,done?,steps:{done,total}}}`, `decision{ask}` or `error`.
  - `decisions?: ThreadDecision[]` (`{id, kind, question, task, options?:{id,title,detail?,recommended?}[], facts?}`), `tasks?: Record<id, detail>`, `running?: {running, needs}`, `connection?: "online"|"offline"|"reconnecting"`, `lastSeen`, `awayAfter`, `artifacts`, `openArtifacts`, `models`, `suggested`, `labels` (title, orchestrator, placeholder and 60 more).
- Callbacks: `onSend(text, attachments)`, `onStop`, `onRetry(id)`, `onReconnect`, `onMarkRead`, `onDecide(id, answer)`, `onLater(id)`, `onOpenTask`, `onShowTask`, `onOpenInbox`, `upload(file, progress, signal)`, `transcribe(rec)`.
- States: `loading`, `empty`. `simulate` (Thread only) picks a demo scenario.
- **Leaks you must pass explicitly:**
  - `decisions` falls back to two sample asks unless `[]`.
  - `tasks` falls back to sample details.
  - `artifacts` falls back to four sample files.
  - `running` defaults to `{running:9, needs:5}`.
- `onSend`'s answer shapes are `{option:id}`, `{text}`, or `"approve"` / `"decline"`.

**Kit pieces.** AppShell (work area, `ArtifactChips`, `Wireframe`, `Spinner`), `components/chat-composer`, `components/button`.

**herdview fit.** This is the strongest *layout* match for §7 Chat and composer and the §4 "Decision card: a native prompt with choices".
- The dock is exactly a native prompt with choices. The mapping is `client/s7-prefs.ts knownState` / `request-outcome.ts` → `ThreadDecision{kind:"pick", options}`, with `onDecide` sending the key or line through `client/s7-agents.ts`.
- The connection banner maps to `client/session.ts`.
- The away card maps to `client/away-summary.ts` and `use-away-summary.ts`. The queued-message state maps to `client/input-queue.ts`.
- The header summary maps to `fleet-counts.ts`.
- What does not fit:
  - herdview has **no message transcript**. A pane is a terminal, so `messages` would be empty or synthetic. Subagent run events (`protocol/subagents.ts SubagentRunEvent`) carry kind and toolName but no text, only `detailRef`.
  - The input modes (shell / text / key), quick replies, terminal peek and the key row do not exist here.

**Verdict.** **Borrow the layout and the dock pattern; import only for a subagent "run" view if a transcript ever exists.** The file is minified `@ts-nocheck`, so forking it is expensive. The composer + dock + banners + away card is the frame for the Workbench chat sheet; compose it from `chat-composer` + `decision-card` following this screen.

---

## 3. `agent-chat-rail`

**What it is.** The same `AgentThread` as §2. The only difference is the demo: it passes a `rail` (an app rail of icons left of the sidebar: Chats, Tasks, Runs, Folders, Integrations · Notifications, Settings), chats in project folders, `projects`, and two artifacts open in the work area. `index.tsx` holds the typed API for both screens. `logos.tsx` holds the model logos for the composer's model picker.

**Layout.** The same as §2. The difference is AppShell's `rail` variant: at ≤ 900 px the rail and sidebar become one drawer, `min(320px, 100% − 40px)`.

**Props.** The same as §2, without `simulate`. The `rail`, `chats`, `projects` and `nav` that make the visual difference are plain AppShell props supplied by the caller.

**herdview fit.** The rail pattern fits a herdview frame with **views on a rail and hosts → spaces as sidebar folders** (K3: "machines and spaces as the project list"). `chats` grouped by `folder` could be panes grouped by space, as `ShellChat{id,title,folder,unread,pinned}`. Data source: `client/hosts.ts`, `explorer-model.ts`. The thread itself has the same limits as §2.

**Verdict.** **Borrow layout only** (the rail + folders frame for the shell). It is not a separate import target from §2.

---

## 4. `agent-chat-progress`

**What it is.** A chat with a "Progress" side panel inside the page (not the AppShell work area).
- The thread: user bubbles, and assistant answers made of text and **`ToolCallCard`s** with status, duration, args and result.
- The panel has three folding sections:
  - Progress: steps done / running / todo, the last two shown, then "N earlier steps".
  - Outputs: a page preview and a file list.
  - Used in this session: uploads, connectors, web search, skills.
- The panel can be hidden into a toggle with the output count.

**Layout.**
- Thread and composer on the left, the side panel on the right.
- **At ≤ 720 px the panel starts hidden and slides over the chat**, and Escape closes it. At 390 px it is a full-width thread with an overlay panel.

**Props.** Only `loading` and `empty`, plus the shell props. Everything else is hard-coded sample data: `sampleMessages`, `sampleSteps`, `sampleOutputs`, the "Used in this session" rows, the title, the Notion/Drive/Slack logos, and a send that fakes a search for 1.8 s. The types `ProgressMessage`, `ProgressStep` and `ProgressOutput` are exported but no prop takes them.

**Kit pieces.** AppShell, `components/chat-composer`, `components/tool-call-card`, `components/button`.

**herdview fit.**
- The thread-with-tool-cards plus "steps" column matches §4 "Evidence per request" and §7 "Terminal peek".
- Progress steps ← `SubagentRequest.phase` / `request-outcome.ts`. Tool cards ← `SubagentRunEvent` (tool events) or `insights-map.ts toToolCalls`.
- None of it is reachable through props.

**Verdict.** **Fork, or borrow the layout.** A fork would add `messages`, `steps`, `outputs`, `used` and `onSend` props and delete the samples. The "panel that slides over below 720 px" is the pattern to copy for the Workbench's chat sheet on a phone.

---

## 5. `agent-chat`

**What it is.** A marketing demo, "Generate on-brand creative".
- An orchestrator thread with "Worked for 3m 38s" and "Agents working" chips. Its composer is routed to "Orchestrator".
- The work area holds a **Brief** with Brief / Assets / Activity tabs: product, selling angle, audience, channels, palette, formats, details, files, Generate ads. `chat.tsx` scripts the replies, which "think" with `ThinkingState` and then stream in.

**Layout.** The thread column, a crumb bar (Home / title / ⋯ menu) and the composer at the bottom. Brief in the work area (380 px). Little responsive work of its own beyond AppShell's.

**Props.** `loading` and `empty` only. **Everything else is hard-coded**: the ad brief, palette, channels, chats, artifacts and reply text.

**herdview fit.** None for the data. The "agents working" chip row under an answer, and the "Worked for …" mark, could illustrate a parent pane's subagents.

**Verdict.** **Not useful.** At most borrow the crumb bar with the ⋯ chat menu (Pin / Rename / Share / Delete).

---

## 6. `agent-run-detail`

**What it is.** One run as a **trace waterfall**.
- Header: who ran it, the title, and Time · Cost · Tokens · Steps stat tiles.
- One row per step on a time axis, coloured by kind: Thinking (llm), Tool call (with GitHub, Slack and Postgres logos), Sub-agent (with a pixel agent mark), or Failed. `depth: 1` nests a step under the previous one.
- A step opens in the "Step" work area: started, took, tokens in/out, cost, error, input and output with Copy.
- `elapsed` plays a live run: future steps are hidden, running bars grow with a "now" line, and the header shows Stop instead of Rerun.

**Layout.**
- Head and stats grid, then the axis and a label column with bars.
- At ≤ 640 px the stats go to 2 × 2.
- At ≤ 480 px each row stacks its label above the bar, the label column collapses and odd ticks hide. At 390 px the rows are readable.

**Props.**
- Data: `run?: Run`, where `Run` is `{id,title,agent:{id,name,color?},model,startedAt,total?,steps:RunStep[]}` and `RunStep` is `{id,label,kind:"llm"|"tool"|"agent",app?,agent?,depth?,start,duration?,tokens?:{in,out},cost?,input?,output?,failed?,error?}`. Also `elapsed?`, `defaultOpen` (default "write"), `workspace`.
- Callbacks: `onRerun`, `onStop`.
- States: `loading`, `empty`.
- Hard-coded:
  - Nav is `agentNav` with an Agents entry, plus `agentGroups()`. Both can be overridden.
  - Cost is formatted as EUR.
  - The app logos exist only for GitHub, Slack and Postgres.
  - `run` defaults to the sample.

**Kit pieces.** AppShell (`useWorkArea`, `useToast`, `EmptyState`, `Loading`), the pixel agent mark shared with the inbox board, icons from `evals` and `agent-run`.

**herdview fit.** **Strong.** This is §4 "Subagent tree: parent → children → phases" and "Evidence per request".
- Data: `protocol/subagents.ts SubagentRunTrace`.
  - `page.events[]`: `kind` message → llm, tool → tool (label = `toolName`). `startAt`/`durationMs` → `start`/`duration` relative to `usage.startedAt`. `parentEventId` → `depth`. `status: error|aborted|limit` → `failed`.
  - `usage` (tokens, `cost.total`, `toolCalls`) gives the stats.
  - Child subagents (`Subagent.parentPaneId`) become `kind:"agent"` steps.
- Hooks: `ui/agents/useSubagents.ts`, `components/agents/useWorkerDetail.ts`.
- What does not fit:
  - Events carry no input/output text (`detailRef` only), so the panel's Input/Output stay empty unless herdview fetches them.
  - The currency label is wrong for non-EUR runs.

**Verdict.** **Import as-is** with herdview's `run` built from the trace, and nav overridden through the spread. Fork only if the currency or the Input/Output lazy load is needed.

---

## 7. `agent-orchestration`

**What it is.** A live multi-agent run as a **tree on a pannable, zoomable canvas**.
- The orchestrator on top, every agent it started as a card, and pulsing links where work flows. Pan, zoom, fit, locate; arrow keys follow the tree.
- A path bar (project ▾ · run ▾) and run controls (Pause / Resume / Stop / Run again).
- A bottom run panel with Trace (a bar per agent with its LLM and tool calls), Tokens & cost, and Events.
- Opening an agent shows Overview / Tasks / Context in a drawer. A waiting agent asks there (Approve / Reject).
- The clock ticks while `live`.

**Layout.**
- A full-bleed canvas with the top bar floating, the run panel docked below, and the drawer on the right.
- `data-narrow` mode. At ≤ 720 px the env chip hides; at ≤ 480 px the path crumbs collapse and the trace ticks thin out. At 390 px it works but is cramped (a canvas UI).

**Props** (typed in `index.tsx`; the implementation is a ~4 150-line `@ts-nocheck` conversion).
- Data:
  - `agents?: AoAgent[]`, where `AoAgent` is `{id,parent?,name,role,task,model,maker?,tools?,status:"queued"|"running"|"waiting"|"done"|"failed"|"stopped",start?,end?,tokensIn/Out/Cached?,cost?,rate?,ask?,error?,retryOf?,tasks?:AoTask[],context?}`.
  - `tools?: AoTool[]`, `spans?: AoSpan[]`, `events?: AoEvent[]` (types start/handoff/tool/approval/error/retry/done).
  - `elapsed`, `live`, `project`, `runId`, `workspace`, `defaultTab`, `labels` (the run-control words).
- Callbacks: `onSelect(agent|null)`, `onResolve(agent, "approve"|"reject")`, `onRunControl("start"|"pause"|"resume"|"stop"|"restart")`.
- States: `loading`, `empty`.
- **Leaks:** `agents`, `tools`, `events` and `elapsed` default to the sample. `live` defaults to **true**, which makes running agents tick tokens and cost on their own, so pass `live={false}`. A new `agents` array resets the clock and the selection.
- Nav is `orchestrationNav` (active "Orchestrations"), overridable.

**Kit pieces.** AppShell, `components/context-map` (the Context tab), `ShellMenu`, `useToast`.

**herdview fit.** **Strong for the shape** of §4 "Subagent tree" and §2 "Explorer… agents".
- `protocol/subagents.ts Subagent` gives: `id`; parent from `parentPaneId` → the parent subagent or the root pane; name and role from `role`/`mode`; status (`working`→running, `blocked`→waiting, `done`, `exited/gone`→stopped, `error`→failed); `model`; `createdAt` → start; `request.phase` → task; `attention` → ask; `error`.
- `SubagentHandoff` → `events` of type "handoff". `SubagentRunUsage` → tokens and cost.
- What does not fit:
  - Approve / Reject is not herdview's reply (that is a key, a line or text).
  - Run controls (pause / stop / restart a whole run) have no herdview job.
  - The Tools and Context tabs have no data.

**Verdict.** **Import with care** (`live={false}`, `tools={[]}`, `events` from handoffs, `onRunControl` left out). A fork means editing minified code. If Approve / Reject must become herdview's reply, prefer `agent-run-detail` for the per-worker view and use this screen only as the read-only tree.

---

## 8. `agent-tool-calls`

**What it is.** One agent and the tools it can call.
- A board in one of three layouts: org chart (agent above its tools), free canvas, or compact list.
- Each tool card shows calls, failures and a state chip (Calling / Needs you / Failed / Ready / Paused); links pulse while a call runs.
- Below, a calls table (Tool calls · Failed) with time, tool, input, duration, tokens and run. A resizable drawer.
- Clicking the agent, a tool or a call opens a side panel:
  - the agent's stats;
  - a tool's mode (Allowed / Ask first / Paused) and its recent calls;
  - a call's input and output with Copy, and Approve / Reject for a waiting call.
- "+ Connect a tool" opens the Integration Picker.

**Layout.**
- Top crumbs (agent · range: today / 7d / 30d · live), the board, and the bottom drawer with the table.
- At ≤ 1180 px and ≤ 960 px the table drops the run and tokens columns. At ≤ 480 px the crumbs collapse. At ≤ 640 px the picker overlay docks to the bottom.

**Props.**
- Data:
  - `agent?: {id,name,task?,model?,maker?}`, `tools?: AgentTool[]` (`{id,name,fn,logo?,source,description?,features?,params?,mode?:"auto"|"ask"|"off"}`).
  - `calls?: ToolCall[]` (`{id,tool,at,status:"running"|"waiting"|"done"|"failed"|"rejected",input:Record,ms?,output?,tokens?,run?,error?}`).
  - `now`, `live` (default **true**), `defaultRange`, `layout`, `catalog`.
- Callbacks: `onSelect`, `onResolve(call, "approve"|"reject")`, `onModeChange`, `onDisconnect`, `onConnect`, `onAddTool`, `onPause`.
- States: `loading`, `empty`.
- Hard-coded: the sample "now" is Nov 19 2026, and the tool catalog and its logos are fixed (Web, Files…).

**Kit pieces.** AppShell, the Integration Picker, its own Board / Links / ZoomToolbar.

**herdview fit.** **Medium.** This is §4 "Evidence per request" (what tools a worker called) and §5 Insights Activity (tool-call cards).
- `SubagentRunEvent` where `kind==="tool"` → `ToolCall{tool: toolName, at: startAt, ms: durationMs, status}`; tools are the distinct `toolName`s.
- Or `lib/client/insights-map.ts toToolCalls` (a `ToolCallRow` with name, summary, status and args), which already exists for exactly this.
- What does not fit: tool modes, connect / disconnect, the catalog and approvals have no herdview job, and there is no call input or output text.

**Verdict.** **Borrow the calls table and the compact layout only.** Importing would need `live={false}` and `calls`/`tools` from the trace, but most of the chrome (modes, connect, picker) would be dead buttons. Low priority.

---

## 9. `agent-handoffs`

**What it is.** One run as **swimlanes**, using `components/handoff-swimlanes`.
- A lane per person, agent or tool. Every task sits in the lane of whoever does it, with an arrow each time work changes hands.
- Below the swimlanes, a log of every handoff (newest first, from → to, what was handed over, when, state badge). Each row unfolds into both sides' steps with "Show in diagram".
- A **gate** waiting for you asks in its row and in the diagram (Approve / Reject).
- Stop run / Rerun, and a ⋯ menu: copy link, copy id, export trace, rerun.
- The log's top edge resizes it (drag, ↑/↓, Home/End, double-click resets).

**Layout.**
- Title row with actions, the diagram card, then the log card with a grip.
- At ≤ 1000 px the log drops its time column.
- At ≤ 600 px the diagram and log stack at natural height, the grip hides, the diagram stops panning, the log goes edge to edge and drops its "what" column. 390 px works.

**Props.**
- Data:
  - `lanes?: HandoffLane[]` (`{id,name,kind?:"person"|"agent"|"tool",role?,description?,logo?,color?}`).
  - `tasks?: HandoffTask[]` (`{id,lane,title,kind?:"start"|"gate"|"end",after?:string[],output?,at?,detail?,duration?}`).
  - `steps?: HandoffStep[]` (moments: `{done[],active[],failed?,waiting?}`), `step?` (pins one moment; controlled, nothing plays), `title`, `runId`, `workspace`.
- Callbacks: `onApprove(task)`, `onReject(task)`, `onStop`.
- States: `loading`, `empty`.
- Hard-coded and leaks:
  - It **plays itself** through `steps` unless `step` is given.
  - Lanes, tasks and steps default to the "Ship the billing fix" sample.
  - The sample durations are applied by task id.
  - Rerun, copy and export are toast-only, with no callbacks.
  - Nav is Overview / Agents / Runs / Workflows / Tools.
- Status comes from `steps[step]`, not from the task, so herdview must pass a one-moment `steps` plus `step={0}`.

**Kit pieces.** AppShell, `components/handoff-swimlanes` (untyped), `ShellMenu`, `useToast`.

**herdview fit.** **Strong.** This is §4 "Handoffs: lanes, edges, unlinked".
- `ui/agents/handoffs/handoffs-model.ts lanesOf()` already produces `lanes` (parent / worker / successor) with edges from `protocol/subagents.ts SubagentHandoff` (`fromId`, `toId`, `phase` dispatched … closed, `at`).
- Mapping: lane ← `Lane{id, kind}` (parent → "person" or agent); task ← each edge's endpoint (`after` = the previous edge, `output` = phase or outcome, `at`). `delivery_waiting` → `waiting`.
- What does not fit:
  - "unlinked" takeovers and "unknown time" edges have no visual.
  - Approve / Reject gates have no herdview job.
  - The status-by-moment model means building `HandoffStep` by hand.

**Verdict.** **Import** (`step={0}`, a single-moment `steps`, `onApprove`/`onReject` left out), or a **light fork** to add an "unlinked" badge and a `renderActions` slot in place of the gate buttons.

---

## 10. `agent-run`

**What it is.** One agent run, live.
- Run header: who started it, title, progress bar, the apps it uses, steps, tool calls, time and cost.
- The **plan** (`AgentPlan`), then an activity feed of each step's tool calls (`ToolCallCard` / `ToolCallGroup`).
- A step with `approval` pauses the run until Approve / Deny in the "Needs your input" work-area panel. That panel also shows the draft being written (**`InlineDiff`**) and the files produced (`ArtifactChips`).
- Stop run / Run again / Retry a failed step.

**Layout.** Header card, plan, feed. Work area 360 px. Little extra responsive CSS (145 lines); it relies on AppShell.

**Props.**
- Data:
  - `title`, `steps?: RunStep[]` (`{id,title,detail?,tool?,approval?:{title,description?,risk?,details?},calls:{name,summary?,args?,result?,duration,icon?}[]}`).
  - `draft?: {label,original,suggested}|null`, `agent`, `cost`, `files?: Record<name, ShellArtifact>`, `autoRun`.
- Callbacks: `onApprove(stepId)`, `onDeny(stepId)`, `onStop`, `onDone`.
- States: `loading`, `empty`.
- **Problem:** the run's state is a **timeline player**. Step and call statuses are derived from "beats played" on a timer. With `autoRun={false}` nothing has happened yet, so **real current state (step 3 running, step 1 done) cannot be passed in**.
- Hard-coded: nav (Home / Chat / Runs / Analytics / Deliverables, group Agents) and the brand logos (Stripe, Drive, Docs, Gmail, Calendar). Steps, draft and files default to the board-memo sample.

**Kit pieces.** AppShell, `components/agent-plan`, `tool-call-card`, `inline-diff`, `thinking-loader`, `button`.

**herdview fit.** The README maps it to Review and evidence, and to Release. The *composition* fits well:
- plan = request phases;
- feed = tool events;
- InlineDiff = §4 "Diff proof" (`protocol/git.ts`);
- the approval panel = release gates (`protocol/release.ts`).

The data model does not fit, because herdview has states, not a script.

**Verdict.** **Fork, replacing the beat timeline with status props.** Add `status` on `RunStep` and its calls and drop `timeline()` and `played`. Otherwise **borrow the layout**: header + `AgentPlan` + `ToolCallGroup` feed + the InlineDiff panel, composed from the same kit components.

---

## 11. `agents`

**What it is.** The team of agents as a grid (or list) of cards. Each card has a mark, job, status (working / idle / paused), "doing now", apps, model, and this week's runs and cost.
- Tabs: All / Working / Idle / Paused.
- An agent opens in the work area: status, model, owner, a 14-day runs chart, instructions (Show all), skills, apps (links to Skills and Permissions), and recent tasks. Message and Pause/Resume buttons.
- "New agent" opens a dialog (name, job, model, colour).

**Layout.** Toolbar, then a card grid (auto-fill) or list. At ≤ 720 px and ≤ 560 px the grid goes to one column and labels collapse. Work-area sheet at 390 px.

**Props.**
- Data: `agents?: Agent[]` (`{id,name,role,color?,model,status,doing?,lastRun?,runs,cost,owner?,instructions?,skills?,apps?,recent?:{title,state,at}[],daily?}`), `defaultView`, `defaultOpen` (default "builder"), `workspace`.
- Callbacks: `onPause(agent, paused)`, `onMessage(agent)`, `onCreate(agent)`.
- States: `loading`, `empty`.
- Hard-coded:
  - **"New agent" always shows.**
  - Cost is in EUR.
  - `daily` is invented from the id when absent.
  - The apps come from `agentApps` (Gmail, Slack…).

**Kit pieces.** AppShell, `agent-layout` (agentNav, agentGroups, agentApps), the pixel mark.

**herdview fit.** Partial. Two uses:
- §7 "Agent manifests: what each agent is and runs": one card per agent program (claude, codex, pi) from `client/agent-roster.ts` / `model.ts`.
- §3 "The fleet board: every host's agents at once": one card per agent pane from `client/agents-board.ts` / `useBoardRows`, with `doing` = `row.activity` or `msg`, status = working / idle, and `recent` from history.

What does not fit:
- Runs and cost per week, instructions, skills, apps, Pause, and New agent have no source.
- "Message" would have to mean "open the pane".

**Verdict.** **Fork lightly** (gate "New agent" on `onCreate`, hide cost/runs when absent, make `onMessage` say "Open"), or **borrow the grid**. It is a secondary candidate for the Machines fleet board.

---

## 12. `agent-tasks`

**What it is.** Everything the agent works on, as a **tree of projects → tasks** (Active · Done).
- A row shows a progress ring, title, status line, a "Needs you" badge when an ask waits, steps done, artifacts, and when it last moved.
- A row opens in the work area: goal, the decision waiting ("Decide" opens it in Inbox), status, project, steps, what happened, artifacts (each opens as a tab), and what was decided.
- "New task" (C or N) puts a composer above the tree.
- It is a roving-tabindex tree: ↑/↓, Home/End, ←/→ fold, J/K.

**Layout.** Head (tabs, New), then a tree with group heads and rows. At ≤ 560 px and ≤ 400 px rows drop their meta columns. Work-area sheet.

**Props.**
- Data:
  - `tasks?: AgentTask[]` (`{id,title,project,status?:"planning"|"running"|"paused",statusText?,asks?:{id,kind,question}[],needs?,done?,updatedAt,goal?,started?,steps?,artifacts?,history?,decided?}`).
  - `projects?: string[]` (ordering), `artifacts?: Record<name, InboxArtifact>`, `defaultTab`, `defaultSelected` (default "ingest"), `suggested`, `labels`, `workspace`.
- Callbacks: `onSelect`, `onCreate`, `onOpenInbox(taskId, askId?)`, `onOpenArtifact`, `onArtifactChange`, `onNavigate`.
- States: `loading`, `empty`.
- Hard-coded: the AgentShell sidebar (`active` is fixed) and the sample tasks.

**Kit pieces.** AgentShell / AppShell work area, `ArtifactChips`, `ShellMenu`; `InboxArtifact` comes from `screens/inbox/data`.

**herdview fit.** **Good and unexpected:** this tree is a ready-made **Explorer** (§2).
- project = space (or host · space), task = pane, `asks` = a waiting prompt (`row.msg`), `statusText` = `row.activity`, `done`, `updatedAt` = `since`.
- Data: `client/explorer-model.ts` / `hosts.ts`, or `useBoardRows`.
- It also suits §4 "Request detail: phase, outcome, verdict" per worker: steps = phases.
- What does not fit:
  - The tree is two levels (project → task), not host → space → pane.
  - "10 spaces then more" paging, move-pane, pin/hide and the "New task" composer have no herdview meaning.
  - `active` cannot be set.

**Verdict.** **Fork** to make the grouping key a prop (host · space) and to swap "New task" for herdview's New… dialog. Or **borrow the tree's keyboard model and row anatomy** for the Explorer.

---

## 13. `agent-activity`

**What it is.** What the agent did, step by step: one sentence per row with the app's logo and who allowed it ("On its own" under a rule, or "You approved"), grouped by day, newest first.
- Tabs: All / On its own / You approved / Undone. Search with `/`.
- A row opens in the "Step" work area: when, task, cost, what happened (details and a message preview clamped to six lines), why it could (the rule, linking to Permissions), and whether it can be taken back (Undo with a deadline).
- J/K and ↑/↓ move between rows; U undoes.
- `agent-layout.tsx` is shared by Activity, Memory, Permissions, Schedules, Tasks, Usage, Run detail and Agents.

**Layout.**
- Head (title, segmented tabs with counts, search), then day sections of rows: time · app mark · sentence + meta · Undo / Final.
- At ≤ 720 px the tab counts hide. At ≤ 560 px the title becomes screen-reader only, the search shrinks to an icon that expands on focus, and the tabs scroll. 390 px is good.

**Props.**
- Data:
  - `items?: ActivityItem[]` (`{id,at,app,text,task?,by:"auto"|"approved",rule?,approvedAt?,details?,preview?,undo?:{until,how},undone?,final?,cost?}`).
  - `apps?: AgentApp[]` (`{id,name,account?,logo?,tile?,icon?}`), `defaultSelected` (default "a1"), `labels` (40 strings), `workspace`.
- Callbacks: `onUndo`, `onOpenTask`, `onSelect`, `onNavigate`.
- States: `loading`, `empty`.
- Hard-coded:
  - The filter set is built around auto / approved / undone.
  - "Why it could" and "Taking it back" sections always render.
  - Cost is in EUR.
  - `active="Activity"` is fixed.

**Kit pieces.** AgentShell (AppShell), `useWorkArea`, `EmptyState`, `Skeleton`, `rovingKey`.

**herdview fit.** **Good for §5 Insights "Activity: what changed, by pane".**
- `lib/client/insights-map.ts toLedgerRows()` returns `LedgerRow{id, action, target, system, at, detail, reversible:false}`. It was clearly modelled on this screen's sibling. Mapping: `text` = action + target, `app` = host or backend (`system`), `final` = "herdview cannot undo".
- The day grouping, search and J/K all work unchanged.
- What does not fit:
  - `by` (auto / approved) has no source, so the tab set is wrong.
  - "Why it could" and "Taking it back" are meaningless, since nothing is reversible.

**Verdict.** **Fork.** Make the tabs configurable (for example All / by host / notices), and hide the Why and Undo sections when an item has no `rule` or `undo`. Keep everything else.

---

## 14. `agent-memory`

**What it is.** What the agent remembers, grouped "About you" and by project.
- Each row shows where the memory came from, how often it was used and when last. Saved / To review tabs, with Keep or Don't keep for things picked up on its own.
- A row opens in the work area: text (edit in place), scope, where it was learned (quote, with a link to the Thread or Inbox), where it was used, and Forget.
- "Remember" (N) adds one. It is a roving tree. Forget and Don't keep show a 5-second Undo bar.

**Layout.** Head (tabs, search, Remember), then a tree with group heads. Container queries at 720, 560 (56 px rows, icon-only button), 460, 400 and 340 px. 390 px is good.

**Props.**
- Data: `memories?: AgentMemory[]` (`{id,text,project?,review?,source:{kind:"thread"|"decision"|"told"|"file",at,quote?,question?,file?},uses?,usedAt?,usedIn?}`), `projects`, `defaultTab`, `defaultSelected` (default "friday"), `inboxCount`, `labels`.
- Callbacks: `onSelect`, `onCreate`, `onChange`, `onForget`, `onRestore(memory, index)`, `onKeep`, `onOpenSource`, `onNavigate`.
- States: `loading`, `empty`.

**Kit pieces.** AgentShell, `useWorkArea`, `ShellMenu` (scope menu), `rovingKey`.

**herdview fit.** Weak. §5 "Notes: stored on the device" (`client/notes-store.ts`, `components/insights/use-notes.ts`) could be memories grouped by host or pane, with edit-in-place, Forget + Undo, and create. The source / uses / review concepts have no herdview data.

**Verdict.** **Borrow the layout** (grouped list + edit-in-place panel + undo bar) for Notes. Not worth importing.

---

## 15. `agent-permissions`

**What it is.** What the agent may do without asking.
- "How much it does on its own": a radio group of three presets (Careful / Balanced / Hands-off) with a sentence and a bar.
- "Apps": a list with a mini bar per app. An app opens in the work area with its actions grouped Reads / Changes / Needs care, a level menu per action (On its own / Asks first / Never), a money limit, and recent outcomes.
- "Red lines": locked actions.

**Layout.** Cards stacked: autonomy, apps, red lines. At ≤ 620 px it is a single column.

**Props.**
- Data: `rules?: PermissionRule[]` (`{id,app,action,detail?,icon?,kind?,locked?,level:"allow"|"ask"|"never",defaultLevel?,limit?,week?,recent?}`), `apps`, `defaultApp` (default "stripe"), `labels`.
- Callbacks: `onChange(rule)`, `onPreset`, `onSelect`, `onConnect`, `onNavigate`.
- States: `loading`, `empty`.

**Kit pieces.** AgentShell, `useWorkArea`, `ShellMenu`, `components/button`.

**herdview fit.** Almost none. The closest herdview concept is a pane's scope (act vs read) per paired device (`protocol/hv.ts` scope), which is binary and per host. Claude Code's own allow / ask / deny rules are not a herdview job.

**Verdict.** **Not useful** for now. The level-menu row could inspire a Settings › Machines "scope" row.

---

## 16. `agent-schedules`

**What it is.** What the agent does again and again.
- "Around now": a single timeline from 4 h ago to 8 h ahead. Every run is a marker: a dashed ring when it is next, a square once it ran, red when it failed. A running run lifts the line and shows a progress chip ("Running now").
- Below, every schedule with its rhythm, next run, last outcome, cost per run and a pause switch.
- A schedule opens in the work area: Run now, Pause / Resume, the prompt (Show all), the next runs (Skip / Restore), and how the last runs went.

**Layout.** The timeline card on top, then the rows. At ≤ 640 px and ≤ 440 px the row columns collapse and the timeline labels thin out.

**Props.**
- Data: `schedules?: Schedule[]` (`{id,name,project?,tone?,prompt?,cadence:string,runs:number[],duration?,paused?,cost?,history?:{at,outcome:"done"|"needs"|"failed",summary,cost?}[]}`), `defaultSelected`, `labels`, `workspace`.
- Callbacks: `onPause(id, paused)`, `onRunNow`, `onSkip(id, at, skip)`, `onSelect`, `onNavigate`.
- States: `loading`, `empty`.
- Hard-coded: AgentShell with `active` fixed, EUR, and a sample that starts a run 6 s after mount.

**Kit pieces.** AgentShell, `useWorkArea`, its own Switch.

**herdview fit.** Medium, and two uses:
- **§5 "Loop status: what is still running"** (`lib/client/loop-status.ts`, `protocol/loop.ts LoopSnapshot`). One row per looped pane: `status`, `paused` / `pausedBy`, `cycles`. `runs` = [`lastNudgeAt`, `deferredUntil`]. `history` from audits (`lastAuditAt`, `auditHold`).
- The README's suggestion for **Machines › health over time** (`ui/machines/useHostHealth.ts` samples as the markers on "Around now").

What does not fit: `cadence` text, cost, Run now, Skip and the prompt.

**Verdict.** **Fork, or borrow the "Around now" timeline.** Leaving out `onPause` does **not** hide the pause switch: every row always renders a Switch that toggles local state (index.tsx:922). The work area's Run now and Skip are also always present. A read-only Loop status therefore needs a fork that hides those controls and replaces `cadence` and cost with the loop's cycles and next-nudge time.

---

## 17. `agent-skills`

**What it is.** What the agent knows how to do.
- "Installed" skills with on/off switches. "Discover" with Install buttons: a ring fills for 1.4 s, then the card moves into Installed with a glow.
- Category chips, search with `/`.
- A skill opens in the work area: description, a 14-day chart, triggers, steps, needs (linking to Permissions), and recent runs.
- "New skill" opens a dialog: describe it, write it, upload a SKILL.md, or browse.

**Layout.** Head, chips, card grid. At ≤ 560 px it is a single column.

**Props.** Data: `skills?: Skill[]`, `defaultSelected`, `labels`, `workspace`. Callbacks: `onInstall` (can return a Promise), `onRemove`, `onToggle`, `onCreate`, `onSelect`, `onNavigate`. **No `loading` or `empty`.** The nav is its own `skillsNav`.

**Kit pieces.** AppShell, `useWorkArea`, dialog.

**herdview fit.** None. Agent skills (pi or claude skills on a host) are not among the 105 jobs.

**Verdict.** **Not useful.**

---

## 18. `agent-usage`

**What it is.** What the agent spent this month.
- A total card whose digits roll, a budget and pace, a cumulative chart with a dashed forecast (hover or ←/→ shows a day), and four stats.
- "Where it went": by project or by model (tablist). A row opens in the work area: total, share, change vs last month, a bar per day, and what cost the most.
- "Worth a look": spikes, jumps, budgets running out.
- `latest` flashes "+€0.42 · task" for 2.6 s.

**Layout.** Total card, stats row, then breakdown rows and notes. At ≤ 620 px it is a single column.

**Props.**
- Data: `days?: number[]`, `daysInMonth`, `budget`, `currency` (default "EUR"), `projects?: UsageGroup[]` and `models?: UsageGroup[]` (`{id,name,amount,last?,tone?,days?,tasks?}`), `notes?: UsageNote[]` (`{id,kind:"spike"|"jump"|"budget",text,detail?,badge?}`), `stats?: {tasks?,runs?,tokens?}`, `latest?`, `defaultView`, `defaultSelected` (default "northwind"), `labels`.
- Callbacks: `onOpenNote`, `onSelect`, `onNavigate`.
- States: `loading`, `empty`.
- The whole screen is **money-centred**.

**Kit pieces.** AgentShell, `useWorkArea`, its own cumulative chart.

**herdview fit.** Partial. herdview's §5 Insights metrics are counts, not money: `insights-trends.ts` with `verify.verified/failed`, `verdict.*`, `release.*`. The only cost is `SubagentRunUsage.cost` per request.
- **"Worth a look" maps cleanly onto `lib/client/insights-worth.ts WorthEntry{kind, line, detail, badge}`**: critical / warning / note in place of spike / jump / budget.
- `stats` (tasks, runs, tokens) could be fleet counts.

**Verdict.** **Borrow the layout.** Use the "Worth a look" list and the breakdown → work-area panel pattern. Importing would force a currency total that herdview does not have.

---

## 19. `agent-analytics`

**What it is.** How a project's agents use their models.
- A project switcher (menu) above Overview / Agents / Models / Runs / Tools tabs. Only Models is built; the other tabs only show a toast.
- A period control (7d / 14d / 30d / Custom), four KPIs (runs, success rate, tokens, most used model).
- "Tokens by model": an area **`TrendChart`** with a legend that hides and shows series (hover dims the others), and a table where clicking a row solos that model.
- Export and Runs buttons.

**Layout.** Head (project menu, tabs), period bar, a KPI grid of 4, then the chart card with the table. At ≤ 1100 px the table drops Success and Last used. At ≤ 900 px the KPIs go 2 × 2. At ≤ 600 px the table shows only name, runs and tokens and the meters hide. 390 px is good.

**Props.**
- Data: `models?: AgentModel[] | (period) => AgentModel[]` (`{id,name,maker,logo?,color,runs,tokens,cost,success,change:{runs,tokens},lastUsed,daily:number[]}`), `projects?: {name,sub?}[]`, `project`, `today` (default 25 Nov 2026), `workspace`.
- Callbacks: `onTab`, `onExport(period)`.
- States: `loading`, `empty`.
- **Hard-coded:**
  - The **KPI deltas** ("+8%", "+1.3%") are fixed strings.
  - The tabs are fixed.
  - The labels "Agent runs", "Tokens used" and so on are fixed.
  - The period list is fixed (7 / 14 / 30 / Custom = 21 days).
  - The nav is fixed (Overview, Agents, Model usage, Runs, Tools).

**Kit pieces.** AppShell, **`components/trend-chart`**, `ShellMenu`, `useToast`.

**herdview fit.** This is §5 "Trends: a metric series, re-read on period change" (`client/insights-trends.ts`, `ui/insights/use-metric-series.ts`). Each metric (`verify.verified`, …) could be a "model" row, with `daily` = per-day values, and the period function → re-read.
- What does not fit:
  - herdview's periods are 7 / 30 / 90.
  - The KPI deltas are fake.
  - The "missing" and "lower-bound" cells of `TrendCell` have no visual.
  - Cost and success-rate fields are forced.

**Verdict.** **Borrow the layout.** Use period segmented control + KPI tiles + `TrendChart` with a toggling legend + a solo-able table, composed directly from `components/trend-chart`. A fork would mean changing the periods, KPIs and tabs, which is most of the file.

---

## Recommended mapping for my scope

| herdview view (05-screens.md) | Item(s) | How |
|---|---|---|
| §4 Agents: inbox, lanes, reply from the row | `agent-inbox-board` | Fork (done in the pilot: `renderActions`; add a host scope) |
| §4 Agents: subagent tree | `agent-orchestration` (tree canvas), `agent-run-detail` (per worker) | Import orchestration read-only (`live={false}`, no run controls); import run-detail with `run` from `SubagentRunTrace` |
| §4 Agents: evidence per request (timeline, tool calls) | `agent-run-detail`; `agent-tool-calls` (calls table only) | Import run-detail; borrow the tool-calls table |
| §4 Agents: handoffs | `agent-handoffs` | Import with `step={0}` and a one-moment `steps` from `handoffs-model.ts`, or a light fork for unlinked edges and a replacement for the gate buttons |
| §4 Agents: review queue, diff proof, release gates | `agent-run` | Fork (status props in place of the beat player), or compose `AgentPlan` + `ToolCallGroup` + `InlineDiff` following its layout |
| §4 Decision card (native prompt with choices) | `agent-thread` dock | Borrow the dock pattern (or `components/decision-card`) |
| §7 Workbench chat sheet: composer, peek, banners, away card | `agent-thread` / `agent-chat-rail`, `agent-chat-progress` (side panel that overlays below 720 px) | Borrow the layout; compose `chat-composer` + dock + connection banner + away card |
| §10 Frame: rail + hosts/spaces as folders | `agent-chat-rail` (AppShell `rail` + `chats` by `folder`) | Borrow (it is AppShell props) |
| §2 Explorer tree | `agent-tasks` | Fork (group by host · space, drop New task), or borrow the tree's keyboard model |
| §3 Fleet board / §7 agent manifests | `agents` | Light fork (gate New agent, hide cost and runs) |
| §5 Insights: activity | `agent-activity` | Fork (configurable tabs, hide Why/Undo when absent); data `toLedgerRows` |
| §5 Insights: trends | `agent-analytics` | Borrow the layout around `components/trend-chart` |
| §5 Insights: overview, "worth a look" | `agent-usage` | Borrow "Worth a look" (`insights-worth.ts`) and the breakdown → panel |
| §5 Insights: loop status | `agent-schedules` | Fork, or borrow the "Around now" timeline |
| §5 Insights: notes | `agent-memory` | Borrow the layout |
| Not used | `agent-chat`, `agent-skills`, `agent-permissions` | — |

## Gaps (herdview jobs nothing in this scope covers)

- **§1 Workbench terminal:** attach, input, local echo, Telex/IME, find in scrollback, splits, tabs, key bar, read-only scope, reconnect. Nothing here; compose it (K2c).
- **§7 Input modes (shell / text / key), quick replies, terminal peek, the command menu.** The thread composer has none of these; herdview's own `ChatSections` must keep them.
- **§2 Explorer specifics:** three levels (host → space → pane), "10 spaces then more", move a pane between spaces, pin/hide, herdr's saved SSH machines. `agent-tasks` gives two levels only.
- **§3 Machines:** list with health, add / rename / remove (asks twice), pairing, roster stale marking, connection dialog. None here; the health timeline only by borrowing from `agent-schedules`.
- **§4 Filter by host.** No screen has a host or machine filter.
- **§4 Release evidence on the commit list, and verify findings (suites).** Nothing; `agent-run` only gives the approval-panel shape.
- **§5 Milestones** (cursor paging, dedupe) and **Lab.** No match; `agent-activity`'s day-grouped list is the nearest layout.
- **§6 Git / Files, §8 Settings, §9 Catalog, §11 Operator login.** Out of this scope.
- **Unknown-time edges, unlinked takeovers, and the trend "lower-bound / missing" cells** have no visual in any of these screens.
