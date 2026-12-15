# 19 — The Needs you phone filter row is 24 px tall

**Status:** needs-triage. **Wave:** 4. **Blocked by:** –. **Blocks:** –. **Type:** fix.

From the UX rubric R13 (affordance, [05-ux-rubric.md](../05-ux-rubric.md)): 32 px with a pointer, 44 px on touch
(Paseo's two button sizes). This row is the screen's primary control on a phone. Spec: [04-spec.md §4](../04-spec.md).

## Today (measured on `698b3d74`, `herdview_v2/src/`)

- At 390 the lane filter is a kit `SegmentedControl` with `size="sm"` (`components/agents/NeedsYouScreen.tsx:349-361`
  inside `[data-testid="agents-lane-filter"]` at `:348`); its options measure All 31 × 24, Needs you 77 × 24,
  Running 63 × 24, Finished 64 × 24, Idle 37 × 24 at y 57 (`r2-measure.json` → `needs390.filters`), the same 24 px
  at 1440.
- The phone header right beside it already holds two 44 × 44 icon buttons (`shell-sidebar-toggle`, `shell-menu-open`),
  so the same band mixes two touch scales.

## Target

1. At the phone breakpoint render the five filters at ≥ 44 px tall (the kit segmented control's larger size, or
   `pointer-coarse:min-h-11` on the options), keeping the row's search field and one line of layout.
2. The same control stays 24–32 px with a fine pointer on desktop.

## Acceptance

- [ ] With a coarse pointer at 390 every option in `agents-lane-filter` is ≥ 44 × 44; measured in the probe.
- [ ] `s4-agents` suite green; a shot at 390 shows the row still fits the 390 width without cutting a label.
