# 01 — An observed Herdr pane keeps its rows

**Status:** claimed
**Wave:** 1
**Blocked by:** —
**Blocks:** —

## Today, measured 2026-12-18 [Đ]

- **What the owner sees.** In a pane that is not focused, the lower part of the screen is missing — the app's input
  line with it. Typing still works (a click leases the pane, or the composer sends the line), but the input cannot
  be seen.
- **Why.** Herdr renders an observer's frame *at the size asked for*, as the top-left part of the pane's real
  screen: asked `80×24`, `105×41`, `144×75`, `200×100`, `400×200` of one live pane (PTY 75×144), every frame
  reported the asked `width`/`height`. v2 asks for the browser's box — `attach.ts:800, 812, 896` send
  `term.cols × term.rows` and xterm is fitted to the box — so a pane whose screen has more rows than the box loses
  its bottom. Nothing scrolls: a native pane's scrollback is 0 and the box is `overflow-hidden`.
- **How big the screens are.** The PTYs of all eight live panes were 75–89 rows × 144–324 columns (a browser on a
  large screen had leased them), against a Herdr TUI of 120×40. On `wR:p1` and `wR:p5P` (PTY 75×144), observed
  through a second bridge on loopback with no key, click or wheel: at a box of 76 or 82 rows the input box's borders
  were at rows 68 and 70; at 41, 25, 23 and 12 rows they were not in the frame.
- **What Herdr tells a client.** `session.snapshot` carries each pane's `scroll.viewport_rows` (its real row
  count; 75 where `stty` said 75). Herdr 0.9.5 reports **no column count** in any method (`herdr api schema
  --json`: `viewport_row`, `viewport_rows`, and the layout rect's `width` only). `TerminalMeta.viewportRows` already
  read it; nothing used it.
- **Older than checkpoint 2.** The sizing code (`attach.ts`, `tui-terminal.ts`, `TerminalView.tsx`) is not among the
  files that deploy changed. v1 met the same Herdr behaviour with a mirror at the pane's own grid, a font scaled to
  fit, and a scroller pinned to the bottom (`herdview/src/components/terminal/TuiTerminalView.tsx:346`, `:455`);
  v2 draws natively and dropped it.

## Target

1. **Rows.** An observed pane is drawn with its own rows — Herdr's `viewport_rows`, the box's rows when Herdr
   reports none — and the box's columns (unchanged). Herdr is asked for that grid.
2. **Font.** The font steps down by half a pixel, from the reading size, so the rows fit the box; never below the
   screen's floor (`fontMinFor`: 7 px on a desk, 8 on a tablet, 9 on a phone). Below the floor the box scrolls.
3. **Pinned to the bottom.** The pane's last row is in view when the pane opens, when it is observed again and
   when its row count changes. A scroll the user made is kept while the box resizes (the distance to the bottom is
   kept). The wheel scrolls the box as long as the box can scroll that way, without a lease; past its end the wheel
   goes to Herdr's scrollback and leases, as now.
4. **A lease goes on as now.** On focus the pane takes the browser's grid at the reading font *before* the
   controller is asked for, so the PTY never sees the observed grid; on release the pane returns to 1–3.
5. **Columns — not in this ticket.** Herdr reports no column count, so the box's columns are asked as today: a
   pane wider than the box still loses its right part while observed. The follow-up is an adaptive width (the frame
   grows while content reaches its right edge), or a column count from Herdr.

## Words

No new strings: the pane's own box scrolls, the Jump-to-bottom button (`pane.jumpBottom`) already exists.

## Tests

- `test/observe-grid.test.ts` — the pure decisions: which rows, which font, where a wheel goes.
- `test/ui/observed-pane-firefox.mjs` — fake backends and a fake Herdr that renders like the real one (only the rows
  asked for): the bottom row of a 43-row pane is in view in a 23-row box; the grid asked of Herdr; the lease.
- `test/ui/terminal-native-firefox.mjs` (real fixture) — an observed pane's grid has the PTY's rows; a leased one
  the browser's.

## Acceptance

- [ ] A 43-row pane observed in a box of 23 rows shows its row 43, inside the visible box.
- [ ] The grid asked of Herdr for an observed pane is the box's columns × the pane's rows.
- [ ] A click leases as before: the controller is asked for after the grid is the browser's; the PTY takes it.
- [ ] On release the pane shows its own rows again, pinned to the bottom.
- [ ] The font never goes below the floor; a pane too tall for the floor scrolls instead.
- [ ] The wheel scrolls the box first and leases only past the box's end.
- [ ] Gates: cold typecheck 0 / typecheck:test 75; `npm test` after the build; the whole verify at
  `--concurrency 2`; the real `terminal-native` suite; mutants dead by a named assertion.
- [ ] Measured on live through a second bridge, observe only: at 1440×900 the input box's borders of a 75-row
      pane are in the frame and in view.

## Comments
