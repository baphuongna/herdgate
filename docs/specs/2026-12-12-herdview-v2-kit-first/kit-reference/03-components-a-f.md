# TavrixUI components A–F (82 items): a reference for herdview's kit-first redesign

Scope: `herdview/vendor/tavrix/code/components/<id>/` from `agent-branches` to `filter-menu`. Sources read: each
`index.tsx` (signatures, exported names, hard-coded strings), `docs.json` (props, notes), demo files where they
exist, and the CSS headers for responsive rules. Herdview job citations point to
`docs/specs/2026-12-10-herdview-v2-nextjs/05-screens.md` (§1 Workbench … §10 Shell). The v2 files named are under
`herdview_v2/src/`.

## Read this first: what each file actually exports

`docs.json` documents the props of the *real* component in every case. For 33 of the 82 items, though, the
vendored `index.tsx` does not export that component. These files are bundles "reconstructed from the public
upstream demo bundle". Before you plan an import, check which of four export classes the item is in:

| Class | Meaning | Items |
|---|---|---|
| **A. Typed source** | Real component, typed props. Import it as is. | agent-branches, agent-finder, agent-findings, agent-flame-graph, agent-fleet, agent-graph, agent-inbox, agent-issue-stack, agent-ledger, agent-org-chart, agent-overlap-map, agent-plan, agent-sequence, avatar, badge, breadcrumb, button, card, change-summary, chat-composer, checkbox, code-block, color-picker, comment-thread, context-menu, date-picker, decision-inbox, dialog, dropdown-menu, email-draft, empty-state, filter-menu (32) |
| **B. Bundle, real component exported** | `// @ts-nocheck`, minified names. The real component is exported and takes props, but there are no types: write a local `.d.ts` or a typed wrapper. | agent-cursors (`AgentCursors`), agent-handoff (`AgentHandoff`), agent-lanes, agent-loop (`AgentLoop`), agent-metro-map (`AgentMetroMap`), agent-monitor (`AgentMonitor`), agent-queue (`AgentQueue`), agent-recap, agent-steering, agent-time-split, agent-tree (`AgentTree`), collaboration-stream, context-map, context-window, breakdown-chart (default), command-menu (default), data-table (default) (17) |
| **C. Demo only** | The only export is `XxxDemo()`, which takes **no props** and renders sample data. The real component is a private function in the same file (its name is given below). Using it means a **K2b fork** that exports that function: a one-line change plus types. | agent-router (`re`), agent-state-machine (`E`), agent-timing (`v`), agent-trail (`C`), agent-workbench (`h`), ai-answer (`f`), approval-card (`a`), approval-gates (`_`), autonomy-dial (`b`), away-summary (`p`), billing-schedule (`d`), cited-answer (`_`), combobox (`re`), comments-panel (`c`), commit-trail (`k`), compact-breakdown (`p`), conflict-radar (`v`), context-compaction (`_`), cost-waterfall (`ce`), critical-path (`fe`), date-range-picker (`se`), decision-card (`f`), decision-table (`_`), decision-tree (`h`), deep-research-progress (`b`), delegate-board (`ae`), diff-timeline (`_`), dropzone (`x`), experiment-card (`p`), fallback-chain (`T`), fan-out-grid (`h`) (31) |
| **D. Scripted demo** | `AgentCheckpoints()` and `AgentCrew({thumbnail})` play a fixed script from local data files. There is no data-taking component to export. The documented props do not exist. | agent-checkpoints, agent-crew (2) |

Other facts from the source that apply across items:

- **Props that are not documented** (found in the signatures): agent-inbox `lanes`, `highlight`. agent-tree
  `beside`, `top`, `selected`. agent-lanes `highlight`. agent-recap `board`, `onHover`. agent-steering
  `highlight`, `compose`. agent-handoff `tasks`. agent-loop `artifacts`. context-map `compaction`. command-menu
  `groups`, which v2 already relies on in `shell/PaletteDialog.tsx`. chat-composer `approval`,
  `onApprovalChange`, `onLearnMore`, `foot`, `tray`.
- **No sample-data fallbacks.** No class A or B component fills in demo data when its data prop is missing; it
  renders empty. The exceptions are chrome defaults: chat-composer (models, apps, folders, dictation text),
  email-draft (contacts, tones, record fields), command-menu (`groups` defaults to a sample list), and
  data-table (`tagTones`).
- **Runtime `<style precedence>`.** agent-inbox, agent-issue-stack, agent-ledger, agent-org-chart,
  agent-overlap-map, agent-plan, agent-branches, agent-findings and agent-cursors inject CSS this way. v2's
  `scripts/codegen-tavrix.mjs` already extracts it to `.tavrix/hoisted/*.css`, but only for agent-inbox,
  agent-issue-stack, agent-ledger, agent-org-chart, agent-overlap-map and agent-plan. agent-branches,
  agent-findings and agent-cursors need checking against the CSP. **This means the CSP reason given in
  `agents/InboxPanel.tsx` for not using agent-inbox is out of date.**
- **Fixed English.** Status words ("Needs you", "Running", "Done", "Approve", "Reject", "Retry") are hard-coded
  almost everywhere. Under K7 that is acceptable. A `labels` prop exists only on agent-trail, away-summary,
  commit-trail and decision-card.
- **v2's lib already maps data into kit shapes that nothing in the UI imports.**
  `lib/client/insights-map.ts` exports `toFleetRows` (shape = agent-fleet `FleetAgent`), `toTimeSlices`
  (agent-time-split), `toLedgerRows` (agent-ledger), `toFindings` (agent-findings), `toRecapEvents`
  (agent-recap), `toDecisions` (decision-inbox) and `toToolCalls` (tool-call-card). Its header points to "kit
  recipes `src/components/kit/Insights*.tsx`", which do not exist. `lib/client/subagents.ts` `SubagentNode`
  is, field for field, agent-tree's `TreeAgent` (id, name, model, task, status, started, children).

---

## Entries

Each entry gives: **What** · **Props** · **Hard-coded** · **Fit** · **Verdict**. The export class (A/B/C/D) is in
brackets after the name.

### agent-branches [A, default export]
- **What:** A Gantt-like playback of a lead agent forking into sub-agents, with a context-size bar per agent.
- **Props:** `agents[{id,name,parent?,start?,end?,tone?,base?,summary?}]`, `tasks[{id,agent,label,start,end,failed?,tool?,tokens?}]` (seconds), `duration`, `window`, `startAt`, `contextLimit` (default 200k), `speed`, `autoPlay` (default on), `title`.
- **Hard-coded:** autoplay loop, "No agents in this run yet". Runtime `<style>` that codegen does not extract.
- **Fit:** None. Herdview has no per-task timing or token data. The README draft maps it to the Workbench git tools, but this is **not git branches**.
- **Verdict:** no fit. Remove it from the git-tools row of the mapping.

### agent-checkpoints [D]
- **What:** A rewindable checkpoint rail. It is a scripted demo (pricing page, Stripe).
- **Props:** none in code. The docs list `checkpoints`, `head`, `onRewind`, which do not exist.
- **Fit:** none (herdview has no checkpoints).
- **Verdict:** no fit (it would have to be rewritten anyway).

### agent-crew [D]
- **What:** A crew card tree with context bars and handoff lights. Scripted projects from `agent-crew-data.ts`.
- **Props:** only `thumbnail`. The documented `root`, `handoffs`, `onSteer` and the rest do not exist.
- **Fit:** In concept it suits the Agents subagents view (§4 job "Subagent tree"), but the code cannot take data.
- **Verdict:** no fit. Use agent-tree.

### agent-cursors [B, `AgentCursors` and `acceptSuggestion`]
- **What:** A collaborative document with agent cursors, suggestions and comment pins.
- **Props:** `agents`, `blocks`, `cursors`, `suggestions`, `comments`, `onAccept`/`onReject`/`onAcceptAll`, `onReply`, `onResolveComment`, `following`, `tabs`, `title` (default "Untitled").
- **Fit:** none. Herdview has no shared documents.
- **Verdict:** no fit.

### agent-finder [A]
- **What:** A Finder-style browser for a run: an agent is a folder, a tool call is a file, with Quick Look and a right-click menu.
- **Props:** `agents: FinderAgent[]{id,name,status,model,logo,task,tokens,cost,updated,progress,children,files}`, `FinderFile{…,request,response}`, `title`, `subtitle`, `defaultView` icons|list, `onOpen`, `onOpenFile`, `onSelect`, `onAction(action, agent, file?)` (open/info/quick-look/pause/start/restart/duplicate/copy-id…), `onArrange`.
- **Hard-coded:** the macOS look and the context-menu actions.
- **Fit:** Weak. It could browse host → space → pane as folders (§2), but `tree-view` and the app-shell sidebar are the mapped choice, and there are no tool-call files.
- **Verdict:** no fit.

### agent-findings [A]
- **What:** Parallel verifier rows (checks done of total) plus a live feed of findings by severity.
- **Props:** `agents[{name, step, done, total, status?}]`, `findings[{id,severity: critical|warning|note,title,location,at,agentId}]`, `title` (default "Verification"), `rows` (default 4), `now`, `onOpen(finding)`.
- **Hard-coded:** English. Runtime `<style>` (not extracted yet).
- **Fit:** Insights Activity / Overview (§5 "Activity", "Overview"). **`insights-map.toFindings` already returns this `Finding` shape** (restore errors become critical, waiting panes warnings, notices notes). Replaces the hand-drawn "worth a look" lists in `insights/ActivityTab.tsx` and `OverviewTab.tsx`. Also possible for Agents evidence "verification" rows (§4 job 5).
- **Verdict:** use. Adapter: pass `agents=[]` or one row per host; `onOpen` opens the pane.

### agent-flame-graph [A]
- **What:** A flame graph of a run by time, tokens or cost, with zoom, search and retry.
- **Props:** `root: FlameNode{id,name,kind,start,end,status,tokens,cost,model,tool,children}`, `metric`, `zoomId`, `query` (controlled or uncontrolled), `onRetry`, `now`, `startedAt`.
- **Fit:** none (no traces with spans).
- **Verdict:** no fit.

### agent-fleet [A, default export]
- **What:** A fleet board. Each main agent is a card, one tree is open at a time, there is a "Needs you" phrase per agent and a total cost.
- **Props:** `agents: FleetAgent[]{id,name,task,status,model?,avatar?,tools?,cost?,started?,ended?,ask?,error?,steps?,children?}`. Status is queued|pending|running|waiting|done|failed|stopped. `open`/`defaultOpen`/`onOpenChange`, `onResolve(agent, approve|reject|retry|dismiss)`, `onSelect(agent)`, `now`, `formatCost`, `title` (default "Agents").
- **Hard-coded:** status words, the approve/reject/retry/dismiss buttons. With no `cost` the bar shows no money.
- **Fit:** Strong. Machines "The fleet board: every host's agents at once" and "Pick a host on the board; a card opens its pane" (§3), and Insights Overview "what the fleet is doing now" (§5). Use one main agent per host and its panes as children. **`insights-map.toFleetRows` already returns `FleetAgent` rows.** Replaces `machines/FleetSection.tsx` + `FleetParts.tsx` (for the agents board, not hc's `machine.list`) and the fleet part of `insights/OverviewTab.tsx`.
- **Verdict:** use with adapter. Wrap hosts as roots. `onSelect` opens the pane. `onResolve` approve/reject must route to the reply path (`ReplyBar.deliverReply`) or open the decision card, never answer on its own.

### agent-graph [A]
- **What:** A radial graph of agents, tools and the user, with call pulses and link heat.
- **Props:** `nodes[{id,name,kind: agent|tool|user,status,detail,doing,cost,lead,icon,short}]`, `calls[{id,from,to,at,status,label,ms}]`, `edges`, `now`, `heatWindow`, `onSelect`, `height`.
- **Fit:** Weak. It could draw hosts → panes as a hero view, but there are no calls.
- **Verdict:** no fit (decorative at best).

### agent-handoff [B, `AgentHandoff`]
- **What:** A relay of agents in columns. Handoff cards land between `from` and `to` and list what was passed on and what was lost. Drag a card to reassign.
- **Props:** `agents[{id,name,model,avatar,description}]`, `handoffs[{id,from,to,task,items[{…,lost?,why?}]}]`, `tasks` (undocumented), `onAssign(task, agent)`, `onRestore(handoff, item)`.
- **Hard-coded:** English. Drag-to-assign is always present (omitting `onAssign` makes it inert).
- **Fit:** Agents "Handoffs: lanes, edges, unlinked" (§4 job 9). `SubagentHandoff{fromId,toId,phase,at,origin}` can map to `{from,to,task: phase word, items:[origin, at]}`. Unlinked edges can map to an item with `lost:true`. Candidate to replace `agents/HandoffsPanel.tsx`. The README maps handoffs to `handoff-swimlanes`/`handoff-relay` (outside this scope); compare with those first.
- **Verdict:** use with adapter (map edges to cards; leave `onAssign` out), second choice after handoff-relay.

### agent-inbox [A]
- **What:** A board or list of tasks in three lanes (Needs you / Running / Done). Cards unfold in place to their last steps and actions. There is a live clock.
- **Props:** `tasks: AgentTask[]{id,title,description,agent,status: running|waiting|done|failed|pending,startedAt,elapsed,tools,sources,steps[{label,time}]}`, `onApprove`/`onReject` (waiting), `onRetry` (failed), `onOpen` (running and done only), `title` (default "Agent inbox", shown after "Agents /"), `action{label,onClick}`, `view`/`defaultView`/`onViewChange`, undocumented `lanes` (which lanes to show) and `highlight`.
- **Hard-coded:** lane names, status words, button labels, "You approved – continuing". **There is no slot for a reply field in the card**, and **`onOpen` is not offered on waiting cards**. Three lanes against D05's five: idle and unknown would need `pending` or `done`.
- **Fit:** Agents "Inbox of requests needing a human" and "Request detail" (§4 jobs 1 and 4). `agents-board.BoardItem{id,title,detail,where,state,since,history}` maps to `AgentTask` almost directly (history becomes steps, `since` becomes startedAt). Replaces `agents/InboxPanel.tsx`.
- **Verdict:** use with adapter. Map 5 lanes to 4 statuses. Approve/Reject on a waiting card open the reply (ReplyBar / forked decision-card) for that pane. Keep "Reply from the row" (§4 job 3) in the detail pane or the `agent-inbox-board` screen.

### agent-issue-stack [A]
- **What:** A carousel of one issue at a time (stack or cycle) with PR/branch ref, priority bars and an owner agent.
- **Props:** `issues[{id,title,text,icon,color,ref{kind,label},time,priority,users,diff{add,del},owner{id,name,color,working}}]`, `variant`, `autoPlay`, `interval`, `onChange`.
- **Fit:** Weak. It could be a dashboard corner showing what agents are on now (Insights Overview), but it autoplays and the full board is better.
- **Verdict:** no fit (optional decoration).

### agent-lanes [B]
- **What:** Swimlanes of time per agent (default 30 minutes), with task blocks, approve/reject on waiting blocks and a tooltip summary.
- **Props:** `agents[{id,name,model,avatar}]`, `tasks` (per lane: status, start, end, ask, summary, tools), `span`, `now`, `onApprove`, `onReject`, `onOpen`, `title`, `highlight`.
- **Hard-coded:** Approve/Reject/Open. Without handlers it changes statuses by itself.
- **Fit:** Insights Activity "what changed, by pane" (§5): one lane per pane, with blocks for working/waiting stretches from `agent-clock`. v2's HandoffsPanel considered it and rejected it (it has no edge model).
- **Verdict:** use with adapter for Activity (pane state history becomes tasks; handlers must not mutate state on their own).

### agent-ledger [A]
- **What:** An audit trail of changes, with before → after, undo/redo and dependents.
- **Props:** `entries[{id,action,target,system,icon,at,change,detail,reversible,dependsOn}]`, `agent`, `now`, `undone`, `onUndo`/`onRedo`, `pointAt`, `title` (default "Ledger").
- **Fit:** Insights Activity (§5). **`insights-map.toLedgerRows` already emits `LedgerEntry` with `reversible:false`**. Replaces the hand-drawn ledger list in `insights/ActivityTab.tsx`.
- **Verdict:** use.

### agent-loop [B, `AgentLoop`]
- **What:** A fixed-step loop (plan → build → test → ship) with loop-back arrows and counts, plus artifacts.
- **Props:** `steps[{id,label,status,agent,model,summary,time,tokens,progress,tools}]`, `loops[{from,to,count,label,reasons}]`, `artifacts`, `title`, `subtitle`, `iteration`, `onSelect`, `children` slot.
- **Fit:** Insights "Loop status" (§5 job 7) has only `{status, paused, cycles, nudges}` and no steps.
- **Verdict:** no fit (it would show invented steps).

### agent-metro-map [B, `AgentMetroMap`]
- **What:** A metro map: one line per agent, stations on a grid, approve at waiting stations.
- **Props:** `stations[{id,label,col,row,labelSide,status,detail,tools,duration}]`, `lines[{id,name,stations,at,status,color,model,logo}]`, `onApprove`, `onReject`, `onSelect`, `title` (default "Metro map").
- **Fit:** Weak. Release proof steps (§4 job 8) could be one line, but that is gimmicky.
- **Verdict:** no fit.

### agent-monitor [B, `AgentMonitor`]
- **What:** One agent's live tile: state pill, current step in a "well", clock, cost, steps strip. Waiting shows an ask with the exact command and Allow/Decline (Enter/Esc). Finished and failed show an outcome or error. Pause, resume, cancel, retry, log. Can fold.
- **Props:** `state` (idle|running|waiting|paused|finished|failed|cancelled), `agent{name,role,mark}`, `steps[{label,kind,icon,tool,detail,output,…}]`, `current`, `since`, `until`, `pausedFor`, `cost`, `ask{title,command,icon}`, `outcome{added,removed,files,note}`, `error`, `onAllow`, `onDecline`, `onPause`, `onResume`, `onCancel`, `onRetry`, `onOpenLog`, `defaultFolded`.
- **Hard-coded:** English. "Agent" is the default name.
- **Fit:** Good for one pane's agent status. Workbench chat sheet "Outcome" section (§7), Agents request detail (§4 job 4, phase and outcome), Machines detail per pane (§3 job 2). A waiting pane's question becomes `ask.title`. Allow/Decline become shell replies through `deliverReply`. `onOpenLog` opens the pane. Leave out `cost` (no data); `steps` can be empty. Replaces parts of `agents/SubagentDetail.tsx` (header and controls) and the Outcome section in `workbench/ChatSections.tsx`.
- **Verdict:** use with adapter (map pane state to `state`; Allow/Decline go to the reply path).

### agent-org-chart [A]
- **What:** An org chart of people and agents, with escalations travelling up.
- **Props:** `nodes[{id,kind: person|agent,name,parent,role,avatar,model,logo,tools,status,task}]`, `escalations[{id,from,to,label}]`, `onApprove`, `onReply`, `title`.
- **Fit:** none (no people hierarchy).
- **Verdict:** no fit.

### agent-overlap-map [A]
- **What:** A map of conflicts between several people's agents (same files, contradictions).
- **Props:** `people`, `conflicts[{id,label,title,severity,sides}]`, `harnesses`, selection and highlight props, `height`.
- **Fit:** none.
- **Verdict:** no fit.

### agent-plan [A]
- **What:** An editable plan (draft) that becomes an execution view (running/done), with retry from a step.
- **Props:** `steps`/`defaultSteps[{id,title,detail,tool,status,duration,error}]`, `status` draft|running|done, `onChange`, `onRun`, `onCancel`, `onRetry`, `title`, `estimate`.
- **Fit:** Workbench "chat sections … progress" in the README mapping. Herdview gets no plan steps from panes, and subagent phases fit agent-trail better.
- **Verdict:** no fit for now (it becomes a fit if a plugin reports plan steps).

### agent-queue [B, `AgentQueue`]
- **What:** A job queue with workers, a depth chart, rate-limit pauses, a concurrency stepper, promote and cancel.
- **Props:** `jobs[{id,name,kind,status,enqueuedAt,priority,startedAt,endedAt,worker,progress,estimate,attempt}]`, `workers`, `now`, `rateLimits`, `paused`/`onPausedChange`, `onConcurrencyChange`, `backpressure`, `window`, `totals`, `openId`, `onPromote`, `onCancel`, `title` (default "Queue").
- **Fit:** Weak. Subagent requests with plugin retries (`attempt n of m`) look like a queue, but there are no workers or enqueue times.
- **Verdict:** no fit.

### agent-recap [B]
- **What:** "While you were away": three lanes (needs / failed / done) of cards with a replay chart from `since` to `until`, acting in place.
- **Props:** `events[{id,at,kind: needs|failed|done,title,detail,logo,count,action,doneLabel}]`, `since`, `until`, `onAction(event, primary|review)` (may be a Promise), `onUndo`/`onRedo`, `limit` (3), `replay` (1800 ms), `title`, `locale`, undocumented `board`, `onHover`.
- **Fit:** Insights Activity and the Agents landing (§5, §10 "Toasts and notices (away…)"). **`insights-map.toRecapEvents` already emits `{id,kind,title,at}`**. Replaces the recap block in `insights/ActivityTab.tsx`. The primary action opens the pane.
- **Verdict:** use (set `replay={0}` for reduced motion and tests).

### agent-router [C, `re`]
- **What:** A router agent distributes incoming requests to agents, with confidence and scores.
- **Props (private):** `router`, `agents`, `requests`, `title`, `max`, `onReroute`, `onSelect`, `layout`.
- **Fit:** none.
- **Verdict:** no fit.

### agent-sequence [A]
- **What:** A UML sequence diagram: participants as lifelines, calls and replies, frames (par/retry).
- **Props:** `participants[{id,name,kind,logo,color,model,description}]`, `messages[{id,from,to,label,kind call|reply,replyTo,status,at,frame,detail}]`, `running`, `times`, `onSelect`, `formatTime`, `title`.
- **Fit:** Weak to moderate. Subagent history (parent ↔ worker events, `SubagentEvent[]`) could be drawn as calls and replies for request detail (§4 job 4). Text is clearer.
- **Verdict:** no fit (optional later).

### agent-state-machine [C, `E`]
- **What:** A UML state diagram with the current state glowing, transition counts and approve at waiting states.
- **Props (private):** `states`, `transitions`, `current`, `agent`, `title`, `onApprove`, `onReject`, `onSelect`, `formatTime`.
- **Fit:** Weak. The pane lanes (idle → working → blocked → done) could be states with counts, but that is decorative.
- **Verdict:** no fit.

### agent-steering [B]
- **What:** Steer a running agent: a plan of steps, a queue of notes for the next step, "Now" to interrupt (Ctrl+Enter), pause/resume.
- **Props:** `title`, `agent`, `steps[{id,title,status,duration,startedAt,notes}]`, `queue[{id,text}]`, `status`, `startedAt`, `onQueue(text)`, `onInterrupt(text, queuedId?)`, `onRemove`, `onPause`/`onResume`, `draft`/`onDraftChange` (controlled), `placeholder`, undocumented `compose`, `highlight`.
- **Fit:** Moderate. Workbench composer and Agents reply (§7 "Composer: send text", "Quick replies"; §4 job 3). Queued notes are text held until the agent is idle; "Now" is send immediately. It needs at least one step, which can be the pane's status line. It has a controlled draft, unlike chat-composer.
- **Verdict:** use with adapter, only if herdview adds a "queue until idle" job. Otherwise no fit.

### agent-time-split [B]
- **What:** A tick strip of where an agent's time went (working, waiting, idle…), with a legend.
- **Props:** `slices[{id,label,ms,color}]`, `live`, `ticks` (60), `title` (default "Agent Time Split"), `icon`, `actionLabel`/`onAction`, `formatDuration`.
- **Fit:** Insights Activity (§5). **`insights-map.toTimeSlices` emits `{id,wordKey,ms}`**: map `label = t(wordKey)`. Replaces the hand-drawn proportion bar in `insights/ActivityTab.tsx`.
- **Verdict:** use.

### agent-timing [C, `v`]
- **What:** A timing chart per participant (thinking, working, waiting segments) with handoff arrows.
- **Props (private):** `participants`, `segments[{who,state,start,end,label}]`, `handoffs`, `now`, `duration`, `title`.
- **Fit:** Insights Activity (pane state segments over time) is the same idea as agent-lanes.
- **Verdict:** no fit (agent-lanes is exported; prefer it).

### agent-trail [C, `C`]
- **What:** A vertical trail of steps: done ✓ with time, running spinner with a status word, a waiting gate with Approve/Decline, failed or declined, sub-steps.
- **Props (private):** `steps[{id,title,state,duration,status,startedAt,gate,tool,substeps,ask}]`, `title`, `agent{name,logo}`, `expanded`/`onExpandedChange`, `onApprove`, `onDecline`, `labels` (every word can be changed).
- **Fit:** Strong in shape:
  - Agents "Subagent tree: parent → children → phases" and "Request detail: phase" (§4 jobs 4 and 10): subagent phases become steps.
  - **Release evidence: six proof steps** (§4 job 8; `RELEASE_STEPS` in `protocol/release.ts`), with steps done/failed/pending.
  - Insights setup steps (`insights-map.setupSteps`).
  - It replaces the step list in `agents/ReleasePanel.tsx` and the phase fold in `agents/SubagentDetail.tsx`.
- **Verdict:** use with fork (export `C`; `labels` makes it translatable). This is a better release fit than approval-gates.

### agent-tree [B, `AgentTree`]
- **What:** An orchestrator → sub-agent tree with drawn connectors, folding, "Needs you" and error windows, costs adding up the tree, and a ticking clock.
- **Props:** `root: TreeAgent{id,name,task,model,avatar,tools,status,ask,error,cost,started,ended,children}`, `collapsed`/`defaultCollapsed`/`onCollapsedChange`, `onResolve(agent, approve|reject|retry|dismiss)`, `onSelect`, `now`, `formatCost`, `title` (default "Agents"), undocumented `beside` (a sibling card next to the root), `top`, `selected`.
- **Hard-coded:** status words (Queued/Running/Needs you/Done/Failed/Stopped) and Approve/Reject/Retry/Dismiss.
- **Fit:** Strong. Agents "Subagent tree" (§4 job 10). **`lib/client/subagents.SubagentNode` already has the `TreeAgent` fields**; map `status` (TreeStatus) and leave out `cost`. `onSelect` opens `SubagentDetail`. Replaces `agents/SubagentsPanel.tsx`; its reason (English words) no longer holds under K7.
- **Verdict:** use (a thin adapter for status and checks, which go in `task`/`ask`. One tree per parent pane; for several roots use one tree per root or a synthetic host root).

### agent-workbench [C, `h`]
- **What:** One agent on one request: the user's message on the left, the agent in the middle, tool cards below, files on the right, the last three steps.
- **Props (private):** `user{name,message,photo}`, `agent{id,name,subtitle,details}`, `tools[{…scope,last,when}]`, `files`, `steps[{at,running,…}]`, `reading`, `done`, `title`.
- **Fit:** Weak. Herdview does not see tool calls inside a pane.
- **Verdict:** no fit.

### ai-answer [C, `f`]
- **What:** A streaming answer with citation chips, feedback, regenerate, follow-ups.
- **Props (private):** `question`, `sources`, `answer` (mini-markdown with [n] citations), `streaming`, `animate`, `speed`, `followUps`, `onFollowUp`, `onRegenerate`, `onStop`, `onFeedback`, `feedbackReasons`, `onCopy`, `framed`.
- **Fit:** none. Herdview relays terminals; it does not run an LLM. A subagent report is plain text: use code-block or prose.
- **Verdict:** no fit.

### approval-card [C, `a`]
- **What:** A human-in-the-loop card for one risky action: risk badge, detail rows, preview slot, Approve (⌘↵) / Deny (Esc) / Edit, "Always allow", optional expiry countdown.
- **Props (private):** `title`, `description`, `risk`, `icon`, `details[{label,value}]`, `preview`/`children`, `status`/`defaultStatus`/`onApprove({always})`/`onDeny({reason})`/`onEdit`, `expiresIn`/`onExpire`, `allowAlways`, `alwaysLabel`/`approveLabel`/`denyLabel`/`editLabel`, `shortcuts`, `label`, `actions` tray|card.
- **Fit:** Agents "Decision card: a native prompt with choices" (§4 job 11) when the prompt is a yes/no permission (claude "Allow this command?"), with the pane's last lines as `preview` (code-block). Labels are props, so it can be translated.
- **Verdict:** use with fork (export `a`) for yes/no prompts. Use decision-card for multi-option prompts. Set `allowAlways={false}`: herdview does not remember permissions.

### approval-gates [C, `_`]
- **What:** A stack of open approval gates with diff or arguments, plus a "Decided" history (approved, edited, rejected).
- **Props (private):** `gates[]`, `task`, `live`, `onDecide(id, decision, value?)`, `title`.
- **Fit:** The README maps it to Agents release, but release is a read-only proof list with nothing to approve. Review queue (§4 job 7) verdicts are the parent's, not the user's.
- **Verdict:** no fit (use agent-trail for release proof steps).

### autonomy-dial [C, `b`]
- **What:** A three-level permission dial (always ask / if risky / full auto) with pinned actions and the exported `asksFirst` rule.
- **Fit:** none (herdview does not set agent permissions).
- **Verdict:** no fit.

### avatar [A, `Avatar`, `AvatarGroup`]
- **What:** Person initials or photo, square workspace tile, or `kind="agent"` pixel mark (twinkles with `working`). AvatarGroup shows +N.
- **Props:** `name`, `src`, `size` 20|24|32|40, `shape`, `status` online|away|busy, `kind`, `seed`, `color`, `working`. Group: `max`, `size`, `total`.
- **Fit:** An agent mark per pane in Agents and Explorer rows (seed = pane key, working = running), and a host tile in the Machines list and the sidebar project list (§2, §3, §4).
- **Verdict:** use.

### away-summary [C, `p`]
- **What:** An in-thread "while you were away" card: needs-you first, then failed, then done, one action per row, "Got it" folds it to a divider.
- **Props (private):** `since`, `items[{id,title,kind: needs-you|failed|done,detail,action}]`, `onAction(id,item)` (Promise), `onDismiss`, `collapsed`/`defaultCollapsed`/`onCollapsedChange`, `limit` (5), `timeStyle`, `now`, `locale`, `labels` (every word).
- **Fit:** Strong. Shell "Toasts and notices (away …)" (§10). `lib/client/use-away-summary.ts` and `away-summary.ts` already produce the lines. Replaces `shell/AwayNotice.tsx` (today on notification-stack), or sits at the top of the Agents view.
- **Verdict:** use with fork (export `p`; `labels` makes it translatable).

### badge [A]
- **What:** Status pill or count (tones neutral, info, success, warning, danger, purple; dot, live, count/max).
- **Fit:** Already used everywhere. `kit/StatusPill.tsx` wraps it.
- **Verdict:** use (already imported). StatusPill can stay as a thin tone map, which the badge docs recommend.

### billing-schedule [C, `d`]
- **What:** Builds a billing schedule (phases, products, discounts).
- **Verdict:** no fit.

### breadcrumb [A]
- **What:** A trail with an overflow "…" menu past `maxItems`, folding on narrow widths. A crumb is a link or a button.
- **Props:** `items[{label,href,onClick,icon}]`, `separator` chevron|slash|node, `maxItems` (4), `aria-label`.
- **Fit:** Files "Breadcrumb + back" (§6), currently hand-drawn in `pane-tools/FilesTree.tsx`/`FilesEditor.tsx`. The page head in Machine detail (`machines/MachineDetailScreen.tsx`). Workbench host › space › pane in the app-shell header (K3).
- **Verdict:** use.

### breakdown-chart [B, default `d`]
- **What:** Stacked bars over flat records. The user switches measure, slice dimension and segment dimension.
- **Props:** `records`, `dimensions[{key,label,values,colors,icons}]`, `measures[{key,label,unit,field}]`, `title` (default "Workload"), `defaultMeasure`, `defaultSlice`, `defaultSegment`.
- **Fit:** Insights Overview (§5): one record per pane with dimensions host, lane and agent kind, counted. "Panes by host × state" without a chart library. Could replace the counter row in `insights/OverviewTab.tsx`.
- **Verdict:** use with adapter (terminals become records; no types, wrap it).

### button [A]
- **Verdict:** use (already the most-used import).

### card [A, `Card`/`CardHeader`/`CardContent`/`CardFooter`]
- **What:** A container with title, description, icon and action slots, and a gray footer tray. It can be interactive or selected.
- **Fit:** The Machines list as cards (`machines/MachineRow.tsx`), Settings groups (`settings/settings-ui.tsx` `Section`), Insights blocks (`insights/parts.tsx` `Block`), connection dialog choices (`machines/ConnectionPanes.tsx`).
- **Verdict:** use. It replaces several hand-rolled bordered `div`s.

### change-summary [A]
- **What:** **A metrics recap**: rows of "label · change text" with a good/bad/neutral arrow ("Up 6.1% to 18.2K"). It is not a git change list.
- **Props:** `changes[{label,change,tone,direction}]`, `title` (default "What's changed"), `period`, `icon`.
- **Fit:** Insights Overview "what changed" (§5). `insights-map` has `compareCounts` for this. Replaces the hand-drawn "what changed" list in `insights/OverviewTab.tsx`. The README lists it under Workbench git tools and Agents review, which is **a name-based mistake**.
- **Verdict:** use (Insights only). Remove it from the git-tools and review rows of the mapping.

### chat-composer [A, `ChatComposer`]
- **What:** An AI prompt card: textarea, Add menu, approval-mode menu, model picker, a dictation button that plays a **fake** transcript, Send, and a tray below with folder and app pickers.
- **Props:** `placeholder`, `models` (default Claude/GPT list; `[]` hides it), `dictation` (demo text, no SpeechRecognition), `onSend(message,{model})`, `onModelChange`, `onAttach(id)`, `approval`/`onApprovalChange`/`onLearnMore`, `folders` (`[]` hides), `folder`/`onFolderChange`, `apps` (`[]` hides)/`connectedApps`/`onAppsChange`, `foot` (ReactNode tray), `tray` (false = reply composer).
- **Hard-coded:** **the Add menu sections** ("Attach Claude", "Goal", "Plan mode", "Record a skill", "Draw", "Documents", "PDF") and the **approval modes** cannot be turned off. **No controlled value** (quick replies cannot insert into the draft). **No disabled or read-only state** (§7 "Read scope: attach without send"). No input-mode switch.
- **Fit:** Workbench "Composer: send text to the pane", "Input modes", "Dictation", "Drag a file in" (§7). It would replace the composer in `workbench/ChatSections.tsx` and parts of `ComposerExtras.tsx`.
- **Verdict:** use with fork (the file is typed adapted source under MIT). Add `value`/`onValueChange`, `disabled` + reason, and a configurable Add menu (attach, @file, command menu). Put the shell/text/key segmented-control in `foot`. Hide models, approval and apps. Wire dictation to the existing `ime-*`/Dictation code.

### checkbox [A]
- **Verdict:** use (already imported).

### cited-answer [C, `_`]
- **What:** A finished answer with numbered source chips and a passage preview.
- **Verdict:** no fit (no RAG).

### code-block [A, `CodeBlock`]
- **What:** Code with header (filename or language), copy button, line numbers, highlighted lines, wrap, max height. Colours TS/JS/JSON/Bash/Python.
- **Props:** `code` (required), `language`, `filename`, `showLineNumbers`, `highlightLines`, `wrap`, `maxHeight`, `copyable`, `onCopy`.
- **Fit:**
  - Agents evidence: the report text, verification output, diff-proof file lists (§4 jobs 5–6; `agents/EvidencePanel.tsx`, `DiffProof.tsx`).
  - Files "Open a file, read source" in read mode (§6; `pane-tools/FilesEditor.tsx`). Editing still needs a textarea or editor.
  - Chat "Terminal peek" (§7, `ChatSections.tsx` Peek).
  - Settings diagnostics report (`settings/DiagnosticsDialog.tsx`).
  - Decision-card and approval-card previews.
- **Verdict:** use.

### collaboration-stream [B]
- **What:** A chat stream of messages between agents (ask, reply, handoff, question, spawn), with attachments, details, @-mention composer and agent focus tabs.
- **Props:** `agents[{id,name,model,avatar}]`, `messages[{id,from,to,kind,text,at,replyTo,typing,attachments,details}]`, `task`, `live`, `selected`/`onSelectedChange`, `focusAgent`/`onFocusAgentChange`, `onSend({text,to,replyTo})`, `placeholder`, `logos`, `maxHeight` (520), `title`.
- **Fit:** Weak. Subagent handoffs (spawn, handoff, delivery) could be read as a stream, but there is no message text between agents.
- **Verdict:** no fit (revisit if the subagent plugin exposes messages).

### color-picker [A, `ColorPicker`, `ColorPickerPanel`]
- **What:** Hex/alpha picker with presets.
- **Fit:** none. Settings "Theme" is dark, light or system; herdview has no user colours for spaces or tabs.
- **Verdict:** no fit.

### combobox [C, `re`]
- **What:** A searchable multi or single select with chips, groups, avatars, creatable.
- **Props (private):** `options[{value,label,hint,avatar,color,icon,group,keywords}]`, `multiple` (true), `value`/`defaultValue`/`onChange`, `placeholder`, `creatable`/`onCreate`/`createLabel`, `maxVisibleTags`, `label`, `defaultOpen`, `emptyText`.
- **Fit:**
  - Machines "Search hosts" (§3).
  - Agents "Filter by host" (§4 job 2).
  - Explorer "Move a pane between spaces" target picker (§2).
  - `kit/HostPicker.tsx`, which explicitly fell back to `select` because combobox "is a minified reconstruction with no typed export".
- **Verdict:** use with fork (export `re`, add types). 04-base-ui already says to use it.

### command-menu [B, default `h`]
- **What:** The ⌘K list with groups, filtering and an "ask" fallback.
- **Props:** undocumented `groups[{id,label,commands[{id,label,hint,keywords}]}]` (defaults to a **sample list**, so always pass it), `placeholder`, `onRun(id, query?)`, `onClose`, `autoFocus`.
- **Fit:** Already used in `shell/PaletteDialog.tsx`. Also the composer's command menu (§7 "Command menu and its outcome row", hand-drawn in `workbench/ComposerExtras.tsx`).
- **Verdict:** use (extend it to the composer command menu).

### comments-panel [C, `c`]
- **What:** A comments sidebar where `/edit` comments become runnable edits.
- **Verdict:** no fit (comment-thread is exported and closer to Notes).

### comment-thread [A, `CommentThread`, `AssistantMark`]
- **What:** One thread: messages with author and time, a reply field, an optional assistant thinking state and status line.
- **Props:** `messages[{id,author,createdAt,text,…}]`, `currentUser`, `assistant`, `onReply(text) → message | Promise | void`, `onClose`, `title` (default "Comment").
- **Fit:** Insights "Notes: stored on the device" (§5 job 6). `insights/NotesTab.tsx` already borrowed its layout. Notes become messages and `onReply` stores a note.
- **Verdict:** use with adapter. Keep the consent switch (switch) and delete (ConfirmGate) around it. Message order is oldest first while NotesTab is newest first; check this.

### commit-trail [C, `k`]
- **What:** A commit list with author, co-author (agent mark), relative time, kind tags (feat/fix…), merges folding their branch commits, a branch switcher menu, a pending ("Committing") row, and `hasMore` fade.
- **Props (private):** `commits[{id,message,author{name,agent,color,avatar},coAuthor,time,kind,tag,files,added,removed,body,commits,pending}]`, `branches`/`branch`/`defaultBranch`/`onBranchChange`, `open`, `expanded`, `hasMore`, `maxHeight`, `locale`, `kinds`, `refs`, `labels`.
- **Fit:** Strong. Git "History: commits, ages, authors" (§6) and "Commit list with the release proof beside it" (§6, §4 job 8 via `tag`). `GitCommit` from `protocol/git.ts` maps to `{id: hash, message: subject, author, time}`; `kind` can be parsed from conventional-commit prefixes. Replaces `pane-tools/GitHistory.tsx` (which borrowed its layout) and the branch switch in `GitBranches.tsx`. "Show more" goes through `hasMore` plus a button outside the component.
- **Verdict:** use with fork (export `k`; it has `labels`).

### compact-breakdown [C, `p`]
- **What:** One total with a ranked parts list and stacked bar, a period switch and a delta pill.
- **Props (private):** `items[{id,label,value,color}]`, `title`, `periods`/`period`/`onPeriodChange`, `delta`, `format`, `totalLabel`, `footer`.
- **Fit:** Insights Overview or Trends (§5): panes by state or by host, for the period. It is in the README Insights list by family.
- **Verdict:** use with fork (export `p`), low priority after breakdown-chart and stat-card.

### conflict-radar [C, `v`]
- **What:** A file × agent matrix of overlapping edits across agent branches, with pick and merge.
- **Verdict:** no fit (herdview does not see the edits of several agents).

### context-compaction [C, `_`]
- **What:** Context entries with auto-compaction into a summary.
- **Verdict:** no fit (no token data).

### context-map [B]
- **What:** A treemap of context-window blocks by kind, with a before/after compaction view.
- **Verdict:** no fit (no token data).

### context-menu [A, `ContextMenu`]
- **What:** A right-click menu on its one child. Items can be built from the target element; submenus, radio/checkbox items, danger, shortcuts. Keyboard reachable.
- **Props:** `children` (one ref-taking element), `items` (array or `(target) => items`), `title`, `aria-label`, `onOpenChange(open, target)`, `disabled`, `width`, `menuClassName`. Item fields are the same as dropdown-menu's.
- **Fit:**
  - Explorer rows: open, move, pin/hide, rename (§2; `explorer/RowActions.tsx`, which today is a dialog opened with Shift+F10).
  - Workbench "Open the pane menu; copy; paste" (§1) on the terminal area and tabs (`workbench/WorkbenchTabs.tsx`, `kit/TabStrip.tsx`).
  - Files tree rows (`pane-tools/FilesTree.tsx`: copy path, new file).
  - The docs say to keep the same actions behind a ⋯ dropdown-menu, so RowActions' keyboard route stays.
- **Verdict:** use.

### context-window [B]
- **What:** A cell field of context usage per part, with compact and remove actions.
- **Fit:** none. Herdview does not see the agent's token counts. If an agent status reports "context N%", a small meter would do.
- **Verdict:** no fit.

### cost-waterfall [C, `ce`]
- **What:** A cost or token waterfall per step and sub-agent.
- **Fit:** Listed under Insights in the README, but herdview has no cost data. `insights-map` deliberately "leaves cost out rather than guessed".
- **Verdict:** no fit.

### critical-path [C, `fe`]
- **What:** Lanes of spans with dependencies and what-if editing of durations.
- **Verdict:** no fit.

### data-table [B, default `m`]
- **What:** A spreadsheet-like grid: typed columns (title, tag, link, number, text), row checkboxes, copy and paste, undo, Add row.
- **Props:** `title`, `icon`, `columns[{key,label,icon,width,type,editable,options,format}]`, `rows[{id,logo,…}]`, `tagTones` (defaults to a sample tone map), `editable` (true; `false` keeps selection and copy), `onRowsChange`, `onSelectionChange`.
- **Hard-coded:** no row-click or open callback. Selection is by checkbox only.
- **Fit:**
  - Insights "Trends" table (§5; `insights/TrendsTable.tsx`).
  - Machines "List machines with health" (§3; `machines/MachinesScreen.tsx` + `MachineRow.tsx`) with `editable={false}`, though row actions (rename, remove, open) need a column of links or buttons outside the grid.
  - Settings saved hosts (`settings/MachinesKeysRepliesSections.tsx`).
- **Verdict:** use with adapter (read-only, wrap with types). For Machines, prefer the `integrations` screen cards if open-on-click matters.

### date-picker [A]
- **What:** A single-date field with a calendar.
- **Fit:** none (Trends periods are presets; quiet hours are times, not dates).
- **Verdict:** no fit.

### date-range-picker [C, `se`]
- **What:** A range picker with presets and compare.
- **Fit:** Insights Trends "re-read on period change" (§5 job 2) uses fixed periods, and segmented-control covers that.
- **Verdict:** no fit (fork only if custom ranges become a job).

### decision-card [C, `f`]
- **What:** A pager of open decisions above the chat composer. Kinds are `decision` (options with summary, one recommended), `pick` (visual tiles) and `approval` (approve/decline). There is an own-words field, keyboard 1–5, Later/Esc folding, and `reveal` to pulse it.
- **Props (private):** `decisions[{id,kind,task,question,options[{id,title,summary,recommended,blocks}]}]`, `onDecide(id, {option}|{text}|"approve"|"decline")`, `onLater`, `defaultFolded`, `reveal`, `labels` (every word, including `waiting(n)` and `of(i,n)`).
- **Fit:** Strong. Agents "Decision card: a native prompt with choices" (§4 job 11) and Workbench chat sheet (§7). `agents-model.decisionOf` turns a waiting pane's status line into question and options. `onDecide` sends the option as a shell line through `deliverReply`; `{text}` is the own answer. Replaces `agents/DecisionPanel.tsx`, which says it was hand-built only because this item "exports only its demo".
- **Verdict:** use with fork (export `f`, keep `labels` for `t()`). This is the single most valuable fork in this range.

### decision-inbox [A, `DecisionInbox`]
- **What:** A tray of yes/no decisions, each with a primary (dark) and secondary button, foldable.
- **Props:** `decisions[{id,title,detail,primary,secondary,collapsed}]`, `onDecide(decision, primary|secondary)`.
- **Hard-coded:** a small amount of English ("needs your input", per v2's note).
- **Fit:** Insights Overview or the Agents landing: "panes that need you", answered with Open pane / Later. **`insights-map.toDecisions` already emits this exact shape.** It does not replace the full decision card (no options).
- **Verdict:** use (for the Overview "needs you" list).

### decision-table [C, `_`]
- **What:** A DMN rule table that evaluates a request.
- **Verdict:** no fit.

### decision-tree [C, `h`]
- **What:** A decision with 2–4 option branches, each listing its effects and flagged risks, the agent's pick marked, and "Other…" instruction.
- **Props (private):** `decisions[{id,question,context,agent,model,icon,risk,options[{label,effects,pick}]}]`, `onChoose(decision, {index,option}|{other})`, `allowOther`, `title` (default "Decisions"), imperative `ref`.
- **Fit:** An alternative for §4 job 11 when the agent's options carry consequences. Herdview only has option labels from the terminal.
- **Verdict:** no fit (decision-card covers it).

### deep-research-progress [C, `b`]
- **Verdict:** no fit.

### delegate-board [C, `ae`]
- **What:** Drag tasks onto agents by their load, with auto mode.
- **Verdict:** no fit (herdview does not assign tasks).

### dialog [A, `Dialog`, `AlertDialog`]
- **What:** A native `<dialog>` with title, description, scrollable body, footer tray, sizes, `contained`.
- **Fit:** Already used (ConfirmGate, MachineDialog, NewDialog, RenameDialog, ChatSheet, palette).
- **Verdict:** use (already imported).

### diff-timeline [C, `_`]
- **What:** File rows × time: when a coding agent's edits happened, and how big they were.
- **Props (private):** `agent{id,name}`, `context`, `edits[{at (seconds), file, added, removed, lines}]`, `elapsed`, `live`, `duration`, `maxRows`.
- **Fit:** Agents "Diff proof" (§4 job 6) has per-file stats but **no per-edit timestamps**.
- **Verdict:** no fit (it would show invented times). Use inline-diff and code-block for diff proof.

### dropdown-menu [A]
- **What:** A ⋯ menu with checked items, submenus, header, danger.
- **Fit:** Already used. Also: the phone ⋯ menu (`shell/ShellMenu.tsx`), Machines row actions (`MachineRow.tsx`), Workbench tab menus, the Settings language/theme quick menus.
- **Verdict:** use (extend it to ShellMenu if app-shell does not cover it).

### dropzone [C, `x`]
- **What:** A drop area plus file rows with progress, error and retry.
- **Props (private):** `accept`, `maxSize` (25 MB), `onUpload(file, onProgress) → Promise`, `onChange(items)`, `hint`, `autoplay`.
- **Fit:** Chat "Drag a file in to attach; the note row" (§7; the attach upload in `workbench/ComposerExtras.tsx`).
- **Verdict:** use with fork (export `x`). Check that its full-size drop area fits inside the chat sheet; otherwise use it only for the file rows.

### email-draft [A]
- **What:** An approve-and-send card for an agent-drafted email (renewal sample defaults).
- **Verdict:** no fit.

### empty-state [A]
- **Verdict:** use (already imported). Use it for "no machine yet" in first run and for empty inbox, tree and history panes.

### experiment-card [C, `p`]
- **What:** A/B variants with metrics and a winner pick.
- **Fit:** Insights "Lab" (§5) shows samples of features without data. This is not an experiment.
- **Verdict:** no fit.

### fallback-chain [C, `T`]
- **What:** A model fallback chain (request → tried providers → answer).
- **Verdict:** no fit.

### fan-out-grid [C, `h`]
- **What:** A grid of many task cells (queued, running, retrying, done, failed) with retry-failed, ETA and cost.
- **Props (private):** `tasks[{id,label,status,worker,start,end,cost,attempts,result,error}]`, `job`, `workers`, `now`, `onRetry(ids)`, `onSelect`, `formatCost`, `title`, `icon`.
- **Fit:** Moderate. Agents subagents overview when one parent fans out to many workers (`SubagentNode.attempt` gives retrying). Also the fleet as a dense grid of all panes across hosts (status cells), as a compact alternative to the board.
- **Verdict:** use with fork, optional (after agent-tree and agent-fleet).

### filter-menu [A, `FilterMenu`]
- **What:** A card of filter groups with option checkboxes and chips, keyboard hints.
- **Props:** `groups[{id,label,options[{id,label}],chipPrefix}]`, `value`/`defaultValue`/`onChange(Record<group, ids[]>)`, `defaultOpen`, `title` (default "Filters"), `hints`.
- **Fit:** Agents "Filter by lane and by host" (§4 job 2), Machines list filters (README), Catalog filters (`catalog/CatalogFilters.tsx`).
- **Verdict:** use (in a popover or dropdown next to the inbox header).

---

## Recommended use by herdview view

| View | Use (import) | Use after a K2b fork (export the private component) | Adapter notes |
|---|---|---|---|
| **Frame / shell** (§10) | breadcrumb, dropdown-menu (⋯ menu), command-menu (palette), dialog, badge, avatar (host and agent marks in the sidebar) | away-summary (replaces AwayNotice) | command-menu: always pass `groups` |
| **Agents: inbox** (§4 jobs 1–4) | agent-inbox, filter-menu, decision-inbox (the short "needs you" list), avatar | combobox (host filter) | Map 5 lanes to the inbox statuses. Approve/Reject on waiting cards open the reply path. Reply stays in the detail pane. |
| **Agents: decisions** (§4 job 11) | — | **decision-card** (multi-option), approval-card (yes/no with code-block preview) | `onDecide` → `deliverReply` shell line; `labels` → `t()` |
| **Agents: subagents and detail** (§4 jobs 4, 5, 10) | **agent-tree**, agent-monitor (detail header, ask, outcome), code-block (report and verification) | agent-trail (phases), fan-out-grid (optional) | `SubagentNode` → `TreeAgent` with a status map. No cost. |
| **Agents: handoffs** (§4 job 9) | agent-handoff (second choice after handoff-relay) | — | edge → handoff card; unlinked → `lost` item; no `onAssign` |
| **Agents: release and review** (§4 jobs 7–8) | code-block | **agent-trail** (six proof steps), commit-trail (commit list with `tag`) | approval-gates does **not** fit |
| **Insights** (§5) | **agent-fleet** (`toFleetRows`), **agent-ledger** (`toLedgerRows`), **agent-time-split** (`toTimeSlices`), **agent-recap** (`toRecapEvents`), **agent-findings** (`toFindings`), **decision-inbox** (`toDecisions`), **change-summary** (`compareCounts`), breakdown-chart, agent-lanes (activity per pane), data-table (Trends table), comment-thread (Notes) | compact-breakdown | The mappers already exist in `lib/client/insights-map.ts` |
| **Machines** (§3) | agent-fleet (agents board per host), data-table or card (list), filter-menu, breadcrumb (detail page head), agent-monitor (a pane on the detail page), avatar (host tile), dropdown-menu (row actions) | combobox (Search hosts) | Leave out cost everywhere |
| **Workbench: terminal, tabs, explorer** (§1–2) | context-menu (pane menu, tree rows, tabs), breadcrumb (host › space › pane), avatar, dropdown-menu | combobox (move-pane target) | The terminal is composed (K2c) |
| **Workbench: chat and composer** (§7) | agent-monitor (Outcome), code-block (Peek), command-menu (composer commands) | **chat-composer** (fork: value, disabled, configurable Add menu), decision-card (above the composer), dropzone (attach) | agent-steering only if a "queue until idle" job is added |
| **Git and Files tools** (§6) | code-block (read a file), breadcrumb (path + back), context-menu (tree rows) | **commit-trail** (History, branch switch) | agent-branches and change-summary are **not** git components |
| **Settings** (§8) | card (section groups), data-table (saved hosts, read-only), code-block (diagnostics), checkbox, dialog | — | autonomy-dial, color-picker and date pickers: no job |
| **First run** (no machine) | empty-state, card | — | onboarding screens are outside this range |

## v2 hand-written components a kit component in this range should replace

| v2 file (`herdview_v2/src/components/…`) | Replace with | Its K4 reason today, and whether it still holds |
|---|---|---|
| `agents/InboxPanel.tsx` | agent-inbox (+ filter-menu) | English words (acceptable under K7); 3 lanes vs 5 (use `lanes` and a status map); runtime `<style>` (already hoisted by codegen); no reply (put the reply in the detail pane) |
| `agents/DecisionPanel.tsx` | decision-card (fork `f`) | "exports only its demo" is true, and K2b now allows the fork |
| `agents/SubagentsPanel.tsx` | agent-tree | English status words (acceptable under K7); `SubagentNode` already matches `TreeAgent` |
| `agents/SubagentDetail.tsx` (header, controls, phase fold) | agent-monitor + agent-trail (fork) | — |
| `agents/ReleasePanel.tsx` (proof steps) | agent-trail (fork), commit-trail (fork) for the list | It says commit-trail has "no proof model". Pass proofs as trail steps instead. |
| `agents/HandoffsPanel.tsx` | agent-handoff (or handoff-relay, outside this range) | It rejected agent-lanes; agent-handoff does have an edge model |
| `agents/EvidencePanel.tsx`, `agents/DiffProof.tsx` (raw text parts) | code-block | — |
| `insights/ActivityTab.tsx` | agent-time-split, agent-ledger, agent-recap, agent-findings, agent-lanes | "read, not imported" (D16), which K2 has dropped; the mappers already exist |
| `insights/OverviewTab.tsx` | agent-fleet, change-summary, decision-inbox, breakdown-chart | same as above |
| `insights/TrendsTable.tsx` | data-table (`editable={false}`) | — |
| `insights/NotesTab.tsx` (list and composer) | comment-thread | keep the consent switch and delete around it |
| `insights/parts.tsx` (`Block`) | card | — |
| `machines/FleetSection.tsx` + `FleetParts.tsx` (agents board) | agent-fleet | only where it shows agents; hc's `machine.list` rows stay a list or data-table |
| `machines/MachineRow.tsx` / list in `MachinesScreen.tsx` | card or data-table + dropdown-menu | — |
| `machines/MachineDetailScreen.tsx` (page head) | breadcrumb | — |
| `kit/HostPicker.tsx` | combobox (fork `re`) | "minified reconstruction with no typed export" is true; fork and type it |
| `explorer/RowActions.tsx` | context-menu (+ the same items in a dropdown-menu for keyboard) | keep the Shift+F10 route |
| `shell/AwayNotice.tsx` | away-summary (fork `p`) | — |
| `shell/ShellMenu.tsx` | dropdown-menu (or app-shell's own menu, K3) | — |
| `workbench/ChatSections.tsx` (Composer, Outcome, Peek) | chat-composer (fork), agent-monitor, code-block | chat-composer lacks a controlled draft, read-only state and a configurable Add menu, so the fork is required |
| `workbench/ComposerExtras.tsx` (attach, command menu) | dropzone (fork `x`), command-menu | — |
| `pane-tools/GitHistory.tsx` (+ branch switch in `GitBranches.tsx`) | commit-trail (fork `k`) | — |
| `pane-tools/FilesEditor.tsx` (read view), `FilesTree.tsx` (breadcrumb, row menu) | code-block, breadcrumb, context-menu | editing still needs a textarea or editor |
| `settings/settings-ui.tsx` (`Section`) | card | — |
| `settings/DiagnosticsDialog.tsx` (report body) | code-block | — |

### Corrections to the draft mapping in the kit-first README

- **agent-branches** is a sub-agent fork timeline and **change-summary** is a metric recap. Neither belongs to
  Workbench git tools; change-summary belongs to Insights only.
- **approval-gates** does not fit Agents release, which is read-only proof. Use **agent-trail** (fork).
- **cost-waterfall** and **context-window** need cost or token data herdview does not have.
- **decision-card, approval-card, commit-trail, combobox, diff-timeline, cost-waterfall, away-summary** cannot be
  imported as they are. They need the K2b fork, because each file exports only a no-prop demo.
  **diff-timeline** also needs per-edit timestamps herdview lacks.
- **agent-checkpoints** and **agent-crew** are not components at all (scripted demos).
