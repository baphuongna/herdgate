# 04 — The Timeline fold's context figure, from the trace

**Status:** ready-for-agent — triaged in by the owner on 2026-12-15 ("thực hiện cả 5"): the Timeline fold is the one the person watches while a request runs, and its trace's `usage` is the running total, so the figure is live where the person looks (U1, U5); the Evidence fold's Usage block unmounts between requests and shows the ended reading. Runs beside 05 (05 may not edit `UsageBlock.tsx`, this ticket may not edit `SubagentDetail.tsx`).
**Wave:** 3. **Blocked by:** 02 (landed `215ca24b`). **Blocks:** –

From the learn round: the context meter is the one live number, placed where the person already looks (Paseo
`context-window-meter.tsx:40-45, 76-84`, in the composer toolbar). herdview's equivalent of "while it runs" is
the Timeline fold: `agents.timeline` reads the trace of a request that may still be running, and the trace
carries `usage` (`SubagentRunTrace.usage`, `src/lib/protocol/subagents.ts:641-647`). Spec:
[03-spec §6](../03-spec.md). Decisions U1, U3, U5.

## Today (measured on `d4d94cb0`, `herdview_v2/src/`)

- `RunTimelinePanel.tsx:39` holds `traces: SubagentRunTrace[]`; `:64` `timelineOf(traces, requestId, workerId)`
  gives `state.status` with `"inFlight"` (`:97-98` prints a word for it). The trace's `usage` is never read
  (`grep -n usage src/components/agents/RunTimelinePanel.tsx` → nothing).
- Compaction rows carry `tokensBefore` (`src/ui/agents/evidence/timeline-model.ts:179`); the fold says how full
  the context was **before each compaction**, never how full it is now.

## Target (if triaged in)

1. Under the fold's heading, one compact line `data-testid=agents.timeline.context`: the Context figure of
   `usageView` (percent · used / limit · the 6 px meter · the tone Badge at warn/limit) and, when the trace's
   `usage.cost` is known, the Cost figure beside it; "still running" replaces Duration while `inFlight`.
2. The same `UsageBlock` pieces (exported as `ContextFigure` from `src/ui/agents/evidence/UsageBlock.tsx`),
   no second formatter; the freshness node reads "read N ago" against `observedAt`.
3. The timeline suite row asserts the line at load and "still running" for the in-flight fixture.

## Not to do

No ring, no chart, no per-turn series: the trace page is events, not a usage series (that is ticket 05's read).

## Acceptance (when claimed)

- [ ] `agents.timeline.context` drawn from the trace; `usage-view.test.ts` unchanged and green; the timeline suite row green with a shot at 1440 and 390.
- [ ] kit-usage PASSED (Activity ≤ 2 450); i18n EN + VI one commit; typecheck 0; typecheck:test 75; npm test green; shingle script clean.
