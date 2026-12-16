# 16 — Settings layer controls are under the 44 px touch minimum

**Status:** needs-triage. **Wave:** 4. **Blocked by:** –. **Blocks:** –. **Type:** fix.

From the UX rubric R13 (affordance, [05-ux-rubric.md](../05-ux-rubric.md)): 32 px with a pointer, 44 px on touch
(Paseo's two button sizes). Spec: [04-spec.md §4](../04-spec.md).

## Today (measured on `698b3d74`, `herdview_v2/src/`)

- In the Settings layer at 390 px wide, 19 of 19 interactive controls are under 44 px
  (`r2-measure.json` → `layer390.small`): the dialog close is 28 × 28 at x 350, y 53, the search field is 28 px
  tall, the nav chips are 32 px (they now carry `pointer-coarse:min-h-11` in `SettingsContent.tsx:260`, but the
  probe's fine pointer sees 32), and the segmented options (`AppearanceSection.tsx:74,90,105,121,137`), section
  info icon (`settings-ui.tsx:103`) and size steppers are 24 px.
- The same app already uses `size-11` (44 px) for Needs you's two phone-header icon buttons.

## Target

1. Use the touch scale at the phone breakpoint: `min-h-11` / `size-11` for the close, the search field, the nav
   chips, the segmented controls, the info icon and the steppers, keeping 32 px for fine pointers.
2. The two scales are chosen by pointer capability, not by a width guess, and every control passes the 44 px box
   under a coarse pointer.

## Acceptance

- [ ] At 390 with a coarse pointer every interactive box in `settings-layer` is ≥ 44 × 44 (measured, not inferred).
- [ ] `tools` / `settings` suites green; the layer still fits 390 × 844 with its inner scroll.
