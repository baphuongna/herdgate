# 18 — The Settings layer's section nav hides 4 of 8 chips with no fade

**Status:** needs-triage. **Wave:** 4. **Blocked by:** –. **Blocks:** –. **Type:** fix.

From the UX rubric R13 (affordance, [05-ux-rubric.md](../05-ux-rubric.md)): a horizontally scrolled list must show
that it scrolls (a fade or edge mask); the half-cut chip is the only cue today. Spec: [04-spec.md §4](../04-spec.md).

## Today (measured on `698b3d74`, `herdview_v2/src/`)

- In the layer at 390 px the nav `ul` (`components/settings/SettingsContent.tsx:250`) is 617 px wide in a 344 px
  box with `overflow-x: auto` and `maskImage: none` (`r2-measure.json` → `layer390.nav`); 4 of 8 chips sit
  entirely off screen — "Quick replies" x 424–524, "Data" x 528–576, "About" x 580–637 — and "Machines & pairing"
  is cut at x 283–420.
- The page's own phone chip row has the cure at `SettingsContent.tsx:199` (a right-edge gradient) and the composer
  has `scrollFadeMask` (`WorkbenchComposer.tsx:63`); the layer's strip uses neither.

## Target

1. Mask both edges of the layer strip with `scrollFadeMask`/`getScrollEdges` (or the existing gradient class from
   `:199`) so the cut-off chips read as "more", on light and dark.
2. Keep every section reachable by swiping; the search field above still narrows the strip.

## Acceptance

- [ ] At 390 the layer nav shows a visible left/right fade when clipped, in dark and light shots.
- [ ] `layer390.nav.mask` is not `none` when content overflows; all 8 chips become reachable by a scroll; suite green.
