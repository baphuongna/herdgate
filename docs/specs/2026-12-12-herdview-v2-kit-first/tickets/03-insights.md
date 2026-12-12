# 03 — Insights on `kpi-board` and `agent-activity`

**Status:** needs-info: re-cut to sketch A (K10–K12) after the owner approves the remaining sketches. **Wave:** 3. **Blocked by:** 01, 09. **Blocks:** 08.

The references are `kit-reference/05-blocks-art-motion.md` §kpi-board and
`kit-reference/01-screens-agent.md` §agent-activity. The mappers already exist in
`lib/client/insights-map.ts`.

## Acceptance

- [ ] Overview and trends: `KpiBoard` (named export) with a count formatter and a controlled range;
      `trend-chart` / `kpi-chart` (null = gap); `breakdown-chart`; `stat-card` with a real sparkline.
- [ ] `agent-fleet`, `change-summary` and `decision-inbox` fed by the existing mappers.
- [ ] Activity: fork `agent-activity` (configurable tabs; no Undo or "why it could") with
      `agent-ledger`, `agent-time-split`, `agent-recap`, `agent-findings` and `tool-activity`.
- [ ] Worth a look: the layout of `agent-usage`'s list.
- [ ] Milestones: `data-table` with a `toggle-group` filter. Notes: `comment-thread`.
- [ ] Loop status: fork `agent-schedules`.
- [ ] The D14 cached fleet still shows when a host is away.
- [ ] Insights suites pass; shots.

## Comments
