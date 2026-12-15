# 14 — The Terminal key row clips at every desktop width

**Status:** needs-triage. **Wave:** 4. **Blocked by:** –. **Blocks:** –. **Type:** fix.

From the UX rubric R14 (layout density, [05-ux-rubric.md](../05-ux-rubric.md)): the centre's minimum before the key
bar wraps should have an answer; today the row scrolls instead. Spec: [04-spec.md §4](../04-spec.md).

## Today (measured on `698b3d74`, `herdview_v2/src/`)

- `components/workbench/WorkbenchComposer.tsx` renders the key row as `overflow-x: auto` with conditional edge
  buttons (`:174,192`) and scrolls it with `row.scrollBy({ behavior: "smooth" })` (`:164`, bypassing
  `jumpBehavior(prefersReducedMotion())` in `ui/chat/follow-bottom.ts`).
- `budgets.json` → `workbench` and `keyRowShrink`: 620 px of keys sit in 531 px at 1440 (89 clipped, right arrow
  only), 115 px at 1024 (505 clipped) and 465 px at 768 (155 clipped); the arrow stays from 1440 until 560 px. At
  390 the phone scroller holds 620 in 620 with no arrows.
- The chat view has no key row — the finding belongs to the Terminal frame (`ScrollableKeyRow`).

## Target

1. Decide where the row fits: give it the composer's full width on desktop, or keep only the workflow keys (Esc,
   Tab, Ctrl, Enter, ↑↓) and move the rest behind the existing `dropdown-menu`. State the minimum centre width the
   chosen set fits in.
2. Every key is reachable without a clip at 1440 and 1024; the scroll path respects reduced motion.

## Acceptance

- [ ] At 1440 and 1024 `keyRowOverflow.scrollWidth <= clientWidth`, or the documented minimum width with a visible
  cue is recorded in §4 of the spec.
- [ ] The key-bar suite is green and `behavior: "smooth"` goes through `jumpBehavior(prefersReducedMotion())`.
