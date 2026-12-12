# 02 — Agents on `agent-inbox-board`, `agent-run-detail` and `agent-handoffs` (pilot)

**Status:** needs-info: re-cut to sketch A (K10–K12) after the owner approves the remaining sketches. **Wave:** 2. **Blocked by:** 01, 09. **Blocks:** 08.

The reference is `kit-reference/01-screens-agent.md`. The pilot (branch `herdview-v2-kit-first`)
already has the inbox fork with `renderActions`.

## Acceptance

- [ ] Inbox: the forked `agent-inbox-board`, with a host scope and the stale mark added.
- [ ] Questions: `decision-card` (export). Tool permissions: `permission-request`.
- [ ] Subagents: `agent-tree` (typed wrapper) in the list; one run on `agent-run-detail`, fed by
      `SubagentRunTrace`, with `trace-waterfall` and `tool-call-card`. Phases on `agent-trail` (export).
- [ ] Handoffs: `agent-handoffs` with `step={0}` and `steps` from `handoffs-model.ts`.
- [ ] Review: `data-table` + `code-block` (O3).
- [ ] Release: `agent-trail` for the six proofs, `commit-trail` for the list (both export).
- [ ] Empty inbox and loading use `EmptyState` + `glow-cloud` and `shimmer-loader`.
- [ ] Replaced: `InboxPanel`, `DecisionPanel`, `SubagentsPanel`, `SubagentDetail`, `HandoffsPanel`,
      `EvidencePanel`, `ReleasePanel`.
- [ ] Agents suites pass: `s4-agents` selectors move to the new board, and jobs are kept.
- [ ] Side-by-side shots (current vs new) at 1440 and 390 for the owner.

## Comments
