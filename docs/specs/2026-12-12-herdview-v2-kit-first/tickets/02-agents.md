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
