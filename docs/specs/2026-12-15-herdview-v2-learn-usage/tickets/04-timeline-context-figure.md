# 04 — The Timeline fold's context figure, from the trace

**Status:** ready-for-human: built on `main` (`1c2e1900` + its docs commit), merged and pushed by the parent on the owner's word, deployed (shell `5e44697a43b0` → the next build). Triaged in by the owner on 2026-12-15 ("thực hiện cả 5").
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

- [x] `agents.timeline.context` drawn from the trace; `usage-view.test.ts` unchanged and green; the timeline suite row green with a shot at 1440 and 390.
- [x] kit-usage PASSED (Activity ≤ 2 450); i18n EN + VI one commit; typecheck 0; typecheck:test 75; npm test green; shingle script clean.

## Comments

**2026-12-15 — built by worker `0fb4b78c` (one round, cut before the browser gates), finished by the parent** at
`1c2e1900` on `main`.

Decisions while building:

- The testid is `agents.timelineContext` (`scripts/testids.ts`, the file's camelCase style), not the ticket's
  `agents.timeline.context`.
- `UsageBlock.tsx` exports four of the pieces it is made of — `ContextFigure`, `CostFigure`, `DurationFigure({ running })`,
  `Freshness` — and composes its own `Figures` from them (same DOM, classes, testids; the `usage` suite untouched);
  the Timeline line composes the same components, so there is one formatter and one figure grammar.
- Cost is drawn whenever the trace has a usage — "Cost unknown" with its why when the figure is `null` (U2) —
  rather than omitted as the ticket's "when known" said; the Usage block reads the same way.
- "still running" (`ux.usage.running` EN + VI) takes the Duration slot while `inFlight`; the none state draws
  the block's `noUsage` words and no meter.
- The freshness node lives in the line's `Freshness` leaf with `useClock(30 s)` (U5); the line is mounted above
  the event window, not inside the list.

| Gate (in the worktree, under `timeout`) | Result |
|---|---|
| `npm run typecheck` / `typecheck:test` | 0 / 75 (baseline; none in the ticket's files) |
| `npm test` | 1633 / 1632 pass / 0 fail / 1 skipped |
| `verify --only timeline,usage,evidence` | **PASS** — 20 s / 28 s / 17 s, 2 devices, three loads (ended, running, none) |
| `node scripts/kit-usage.mjs --check` | PASSED; total **20 365** / 20 650 (+10), Activity **2 340** / 2 450 (+10; `RunTimelinePanel.tsx` +10) |
| `provenance-shingles.py` | 0 on the two new files and the added lines of the edited ones (the parent reordered one class string and the suite's imports) |

Texts the suite read (both devices, dark): ended — `Cost 0.02 by Pi's price table, not a bill · Context 80 % 800.0k /
1.0M · Close to the limit (Badge warning, meter role=meter) · Duration 1m 30s · read just now`; running — the same
with `Duration still running`; none — `No usage data for this request.`, no meter, `scrollWidth` 1440 / 390. Shots:
`04-shots/timeline-{ended,running}-{1440,390}.png`.

Not verified: the line's 30 s freshness tick in the Timeline fold specifically (the same `Freshness` leaf ticked
in the Usage block: "read 2 min ago" → "read 3 min ago" after 31 s, parent's probe); VI on screen for this line.

