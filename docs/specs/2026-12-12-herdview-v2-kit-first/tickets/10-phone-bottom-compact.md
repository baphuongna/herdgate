# 10 — Phone: bottom bars as small as v1's

**Status:** ready-for-agent. **Wave:** 6. **Blocked by:** –. **Blocks:** –.

Owner, 2026-12-13, after the deploy of 5eb9f892: on the phone the bottom bars take too much room; make
them as small as possible or put them behind "…" as v1 does. Today the Workbench stacks four layers
(key row, 1/2/3 + Shell/Text/Key, input, bottom tabs ≈ 200 px of 844). v1 has one key row (≈ 45 px) with
a ⌨ button that opens the input, and everything else in the top "⋯".

This changes the phone part of K10 and `sketches/phones.jpg`; desktop is unchanged.

## Acceptance

- [ ] Phone Workbench, idle: one bottom row only — the key row (scrolls sideways, 1/2/3 joined into the
      same scroll) and a ⌨ button at its end. Height ≤ v1's row (compare `frame-v1-390-dark.png`).
- [ ] ⌨ opens the input above the row (and the soft keyboard); it closes on send-and-empty, on ⌨ again,
      or on Esc. Shell / Text / Key moves into the input's "⋯" menu, with the current mode visible as a
      small label in the input.
- [ ] The bottom tab bar (Panes · Needs you · Machines · Settings) is gone on every page at phone size.
      The top-left drawer button carries the Needs-you count badge; the drawer already lists Needs you,
      machines, Activity and Settings. Needs you, Machines, Activity, Settings stay one tap from the
      drawer and from the top "⋯".
- [ ] Chat view on phone: the same — one compact input row, no tab bar.
- [ ] FrameKeyRow, TerminalView, use-terminal-mount and session.ts stay unchanged (Q6): wrap, do not edit.
- [ ] The terminal gets the freed height (rows go up; assert rows ≥ v1's at 390×844).
- [ ] Shots at 390 dark and light (Workbench idle, input open, Chat, Needs you, drawer open), next to v1;
      suites updated for the removed tab bar; npm test, typecheck, kit-usage and verify --real pass.

## Comments
