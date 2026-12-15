# 20 — Needs you shows no primary action, on the card or the empty state

**Status:** needs-triage. **Wave:** 4. **Blocked by:** –. **Blocks:** –. **Type:** fix.

From the UX rubric R2 (action hierarchy, [05-ux-rubric.md](../05-ux-rubric.md)): one primary action per region,
painted with the kit `button` `variant="primary"`; secondary and rare actions never compete. Spec: [04-spec.md §4](../04-spec.md).

## Today (measured on `698b3d74`, `herdview_v2/src/`)

- `r2-measure.json` finds **0 primary controls** on Needs you at 1440 and 390 (the same 0 in `measure.json` after
  the round-1 build). The waiting card's row-open is a plain button (`NeedsYouScreen.tsx:131-152`, 694 × 71.6),
  its choice buttons are 34 px desktop / 38 px phone (`:162-172`), and Reply… / Later are ghost (`:206-215`).
- The only named actions are secondary: the header "Delegate…" (`:323-324`) and the empty-state "Open Workbench"
  (`:417-419`), both `variant="secondary"` and 116 × 24 / 78 × 24.

## Target

1. Make the next action the one filled control in its region: the waiting card's recommended choice (or the card's
   open action when there is no recommendation), and "Open Workbench" in the empty state — kit `button`
   `variant="primary"`; filters and Delegate stay secondary.
2. One filled control per region, never two in the same card/header band.
3. (F25, added 2026-12-15) The header's count badge shows nothing when nothing waits — a muted "0" beside the title
   is noise next to the page's own empty state (`NeedsYouScreen.tsx:294-302` renders `waiting.length` unconditionally).

## Acceptance

- [ ] A fixture with a waiting card and the empty fixture each show exactly one primary control (class check and
  shot); the waiting card's next action reads first.
- [ ] `s4-agents` suite stays green; both shots at 1440 and 390 are attached.
- [ ] With zero waiting rows the header carries no count badge; with one or more it does.
