# 22 — Activity's "Worth a look" rows squeeze their line to 80 px on the phone

**Status:** needs-triage. **Wave:** 4. **Blocked by:** –. **Blocks:** –. **Type:** fix.

From the UX rubric R8 (a row reads as one line first) and R7 (gutters and columns): F23 in [05-ux-rubric.md](../05-ux-rubric.md)
§ Round 3. Spec: [04-spec.md §4](../04-spec.md).

## Today (measured on `5266ed93` at 390 × 844, `herdview_v2/src/components/insights/WorthALook.tsx`)

- A row is `[tone dot] [line · min-w-0 flex-1] [agent] [Open in Workbench]` on one line (`:66`); the line gets
  **80 px** (x 100–180) beside a 38 px agent name and a 130 px button, line-height 16 — "Choose target cluster to
  deploy" is 3 lines, "Run npm test -- --only s4-agents? Do you want to proceed?" is 6 (`08-shots/activity-frame-390-dark.png`).
- The file is unchanged since `16c31cd9` (2026-12-13): not a regression of the page frame (ticket 08), which only
  wrapped the page; the desktop row is one line at 1440 and fine.

## Target

1. On the phone (below 560, `use-phone.ts:7`) the row becomes two lines: the tone dot + the line on the first at
   full width; the agent name and "Open in Workbench" on the second, right-aligned — the desktop row stays as it is.
2. No horizontal scroller anywhere in the row; the line never wraps past two lines at 390 with the fixture's longest
   text.

## Acceptance

- [ ] At 390 the "Worth a look" line is ≥ 250 px wide (one or two lines for every fixture row); the agent and the
  open action sit on their own line under it; at 1440 the row is unchanged (one line, measured against the
  `08-shots/activity-frame-1440-dark.png` crop).
- [ ] `insights-screen` suite green with a step for the phone row; shots at 1440 and 390 attached.

## Comments

- 2026-12-15 — created from the parent's eye-check of ticket 08's shots (F23). Owner's call whether wave 4 runs it.
