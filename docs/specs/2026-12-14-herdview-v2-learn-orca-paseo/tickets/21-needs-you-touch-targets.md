# 21 — Needs you's Delegate and waiting-card controls are under the pointer/touch minimum

**Status:** needs-triage. **Wave:** 4. **Blocked by:** –. **Blocks:** –. **Type:** fix.

From the UX rubric R13 (affordance, [05-ux-rubric.md](../05-ux-rubric.md)): 32 px with a pointer, 44 px on touch
(Paseo's two button sizes). The filter row is ticket 19; these are the other small targets. Spec: [04-spec.md §4](../04-spec.md).

## Today (measured on `698b3d74`, `herdview_v2/src/`)

- The header "Delegate…" button (`components/agents/NeedsYouScreen.tsx:323`) is 78 × 24 at both 1440 and 390
  (`r2-measure.json` → `needs1440.controls`, `needs390.controls`); its `pointer-coarse:min-h-11` only applies to
  coarse pointers, so with a mouse it is under the 32 px minimum.
- Waiting-card choices are 38 px tall at 390 and 34 px at 1440 (`:167`), then Reply… / Later are 24 px
  (`:206-215`); the Finished/Idle lane row is 40 px (`min-h-10`, `:447` running and `:526` done).

## Target

1. Give the header Delegate button `size` at least 32 px with a fine pointer (44 on coarse), matching the two
   44 px phone-header icon buttons beside it.
2. Raise the waiting-card choices to ≥ 44 px on touch (`pointer-coarse:min-h-11`) and the lane rows to ≥ 44 px on
   touch, without changing the card's desktop density.

## Acceptance

- [ ] At 390 with a coarse pointer the Delegate button, every choice, Reply…/Later and the done row are ≥ 44 px
  tall; at 1440 with a pointer Delegate is ≥ 32.
- [ ] `s4-agents` suite green; shots at 1440 and 390 attached.
