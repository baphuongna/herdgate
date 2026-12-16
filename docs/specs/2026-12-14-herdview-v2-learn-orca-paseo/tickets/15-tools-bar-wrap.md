# 15 — The composer tools bar wraps at 774 px and non-monotonically

**Status:** needs-triage. **Wave:** 4. **Blocked by:** –. **Blocks:** –. **Type:** fix.

From the UX rubric R16 (side-by-side layouts, [05-ux-rubric.md](../05-ux-rubric.md)): a row's wrap width is a budget
(500 px, Paseo's compact content width) and must be monotonic as the window shrinks. Spec: [04-spec.md §4](../04-spec.md).

## Today (measured on `698b3d74`, `herdview_v2/src/`)

- The chat tools bar (`components/workbench/WorkbenchChatView.tsx:406-444`, labels on `AttachButton`,
  `DictationButton`, Secret, Paste, Peek and quick replies) is 1 line at 1440 (bar 806 px) and wraps to 2 lines at
  viewport 1408 (bar 774 px) — 274 px before the 500 px budget.
- `budgets.json` → `toolsShrink` (8 px steps): 2 lines 1408–1160, 3 at 1152, 4 at 1088, 5 at 904, then **1 line at
  896** (the right bar becomes a drawer and the bar jumps to 868 px), 2 at 800, 3 at 536, 4 at 472.

## Target

1. Below the labelled buttons' fit width, drop the four labels to the kit `icon-button` with tooltips so the first
   row stays one line down to the 500 px budget; the wrap must be monotonic and land at the budget.
2. Record the one wrap width in §4 and keep the bar within it.

## Acceptance

- [ ] `toolsShrink` between 1440 and 500 shows one wrap point, at the budget, with no un-wrap.
- [ ] The chat suite is green; `chat-1440-dark.png` and a 1024 shot show the bar on one line at 1440.
