# 02 — Agents on `agent-inbox-board` and `inbox` (pilot)

**Status:** ready-for-agent. **Wave:** 2. **Blocked by:** 01. **Blocks:** 08.

Map `BoardEntry` (useBoardRows) to `AgentTask`: waiting → `waiting`, running → `running`, done → `done`, failed → `failed`. Approve / Reject / Retry / Open call the actions the current panels call.

## Acceptance

- [ ] lanes, board/list, scopes and the detail in the work area come from the forked `agent-inbox-board`
- [ ] decisions and permission requests use `inbox` / `decision-inbox` / `decision-card` / `permission-request`
- [ ] subagents on `agent-run-detail` + `trace-waterfall`; review on `review-center` + `inline-diff`; handoffs on `handoff-swimlanes`; release on `approval-gates`
- [ ] the agents suites of the behaviour matrix pass (selectors moved, jobs kept)
- [ ] side-by-side shots (current vs new) at 1440 and 390 for the owner

## Comments

### 2026-12-12 — pilot, inbox only (branch `herdview-v2-kit-first`)

- `/agents` renders `screens/agent-inbox-board`, forked to `herdview_v2/src/screens/agent-inbox-board/`. The fork
  changes only three things: imports point at the vendor tree, a `renderActions` slot holds herdview's reply, and
  "New task" is shown only when `onCreate` is passed. Its frame is the kit's `app-shell`, which takes the sidebar from
  `src/screens/kit-shell.tsx`: Workbench · Agents (waiting count) · Insights · Machines · Settings, with machines as
  projects. On this route the old bar, Explorer and status bar step aside (`ShellFrame` `KIT_FRAMED`).
- Data comes from `useBoardRows`, as before. Lanes map waiting→Needs you, running→Running, done/idle→Done and
  unknown→stopped. The task panel holds `ReplyBar` (same send path), Open in Workbench, and Handled.
- Shots in `02-shots/`: 1440 and 390, dark and light, plus the phone with a task open. Old page for comparison:
  `../../2026-12-10-herdview-v2-nextjs/tickets/08-shots/inbox-1440-dark.png`.
- Checks: `tsc` is clean. v2 `npm test` gives 1401 pass, 0 fail; lint now skips kit forks under `src/screens/`
  (K2/K7). Nothing scrolls sideways at 390: the closed work area is clipped by the wrapper.
- **Not done yet:** the `s4-agents` suite fails at its first selector (`agents-row` is gone), and its selectors have
  to move to the board. Subagents, Review and Release still use their old panels inside the kit shell. The other
  views still use the old frame.
