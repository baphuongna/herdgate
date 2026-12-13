# 12 — Phone: the soft keyboard lifts the page

**Status:** ready-for-human: built on branch (24a81912), not deployed. **Wave:** 6. **Blocked by:** –. **Blocks:** –.

Owner, 2026-12-13: on the phone, when the keyboard shows, the page does not move up.

## Finding

v2's frame is `h-dvh`. A soft keyboard often shrinks only the visual viewport (iOS Safari; Android Chrome's default
`interactive-widget=resizes-visual`), and `100dvh` does not follow it, so the input and key row sat under the keyboard.
v1 tracks `window.visualViewport` on a phone and sizes its frame with `--hv-usable-height` (herdview/src/App.tsx, workbench.css).

## Acceptance

- [x] `useUsableHeight` (src/lib/client/use-usable-height.ts), as v1: on a phone, the visual viewport's height becomes
      `--hv-usable-height` on the frame and <body>; the frame's height is `var(--hv-usable-height, 100dvh)`; pinch zoom is ignored;
      `data-keyboard="1"` while a field has the focus and the viewport is < 80 % of its tallest; an iOS pan is undone.
- [x] Phone Chrome with a stubbed visual viewport: frame 844 → 470 with the keyboard up (input bottom 424, key row bottom 470),
      back to 844 when it closes; no page errors.
- [x] npm test 1421/0, typecheck 0, kit-usage passed; verify --real 40/41 in the full run. decision-card timed out once
      under the full run's load, then passed three times (alone and with s4-agents and shell).
- [ ] Owner checks on a real phone (iPhone and Android if both are used): the input and key row stay above the keyboard.

## Comments
