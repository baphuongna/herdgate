# 13 — The sidebar palette chip reads ⌘K on Linux

**Status:** needs-triage. **Wave:** 4. **Blocked by:** –. **Blocks:** –. **Type:** fix.

From the UX rubric R6 (shortcut labels, [05-ux-rubric.md](../05-ux-rubric.md)): a chip is drawn only for a binding
that fires, spelled for the platform the app is running on. Spec: [04-spec.md](../04-spec.md).

## Today (measured on `698b3d74`, `herdview_v2/src/`)

- `screens/app-shell/shell.tsx:719` hardcodes `<kbd>⌘K</kbd>`; `:711` sets a `title` with `⌘K`; `:712` sets
  `aria-keyshortcuts="Meta+K"`. On this Linux host the chip renders `⌘K` with `data-os` null
  (`/tmp/hv-learn-11/measure.json` → `chat["1440-closed"].kbd`) while the Settings shortcut list renders `Ctrl K`
  for the same `SHORTCUTS` entry `palette.open` (`lib/client/shortcuts.ts:37`).
- The kit `Kbd` (`.tavrix/components/kbd.tsx`) maps `mod` to `Ctrl` off macOS and sets `data-os="other"`.

## Target

1. Render the chip with the kit `Kbd` (`keys={["mod","k"]}`) instead of the literal glyph, and derive `title` and
   `aria-keyshortcuts` from `SHORTCUTS`' `palette.open` and the detected platform — one spelling in both places.

## Acceptance

- [ ] On a Linux build the sidebar chip reads `Ctrl K`, has `data-os="other"`, and its `aria-keyshortcuts` names Ctrl.
- [ ] `npm test` green; one assertion pins the Linux label so a hardcoded `⌘` cannot return.
