# 05 — The first text waits behind the fit's measures

**Status:** claimed
**Wave:** 1
**Blocked by:** —
**Blocks:** —

The README's "What is left, and where it is" put about 1.6 s after the mount and blamed the attach: ten `attach.resize`
before `attach.ack`, `attach.ready` ~800 ms on a repeat. Measured again on 2026-12-20, on both sides with each side's
own clock: the attach is not the wait.

## Today, measured 2026-12-20 [Đ]

The deployed 0.19.1 on a second bridge of the live checkout, pane `w8:p1` (89 rows, 56 with text), 1440×900, loopback,
a cold visit each time.

- **First terminal text 2,589 ms** (2,575 / 2,589 / 2,634; `first-frame.mjs`, three runs).
- **The bridge answers at once.** Its own clock (`[DEBUG-t05]` lines in a copy of the adapter, three visits):
  `attach.open` received → the `herdr terminal session observe` child's first frame → `attach.ready` written to the
  socket in **45 / 25 / 30 ms**; `attach.data` 0 one to ten ms later; nothing queued behind either. By hand, that child
  answers its first frame 12–32 ms after its spawn (three runs, `herdr-first-frame.mjs`).
- **The page does not.** The same visits with a WebSocket recorder and a long-task observer in the page (the page's
  clock; `ws-timeline.mjs`): `attach.open` sent at 1,052 / 931 / 910 ms; 16–17 ms later a long task of **796 / 791 /
  794 ms**; `attach.ready`'s handler ran 865 / 1,307 / 1,144 ms after the bridge had written it (both read as wall
  clocks of one machine); first text 2,427–2,604 ms.
- **What the long tasks are.** The V8 profiler over the navigation, its samples placed on the page's clock and summed
  inside each task (`longtask-attrib.mjs`): xterm's character measure and what asks for it — `_measure`
  (CharSizeService: 563 ms of the first 796; 788 of a later 1,054), `proposeDimensions` (FitAddon: 114 / 97),
  `_injectCss` 59, `_updateDimensions` 39, `createRow` 21. The first 4.5 s of the page block its main thread for
  816 + 185 + 167 + 186 + 184 + 410 + 1,054 ms — about 3 s in all.
- **Why so many measures.** `fitGrid` (`src/lib/client/attach.ts:825`) keeps an observed pane's rows through the fit,
  and finds the font with `observedFont` (`src/lib/client/observe-grid.ts:36`): half a pixel down at a time from the
  reading size, the real fit at every size — `term.options.fontSize = size; fit.proposeDimensions()` — and every call
  is a new character measure, which is two forced synchronous layouts. A 14 px reading size over a 7 px floor is 15
  sizes: 16 measures in one task. **Then again.** `fitGrid` runs five times in the first 4.5 s, each ending in a
  `resize`: it starts the steps over from the reading size every time, and sends `attach.resize 193x89` four times
  more with the grid unchanged (what fires each run — the box's ResizeObserver, a lease, a font — was not measured).
  The bridge opens nothing for those: one re-observed grid in its log.
- **Not this ticket's.** About half a second between `hello` (~510 ms) and `attach.open` (~1,050 ms): the attach chunk
  is asked at 617 and done at ~660, the terminal mounts at ~1,050 (ticket 04 measured the chunk's timing and closed
  `wontfix`).
- **One probe mistake, kept.** The WebSocket recorder parses every frame a second time to describe it, itself included
  the workers list's two pages: a "1.8 s long task" seen with it is not on the page without it (the profiler's run has
  none) and is not claimed here.

## Target

1. One fit asks the terminal for a handful of sizes, not every half pixel: the largest size whose grid holds the pane's
   rows is found by a search over the same grid, and the answer is the same one.
2. A box that changed nothing the fit reads (its size, the pane's rows, the reading size, the floor, the lease) does not
   step again, and does not send `attach.resize` when the grid did not change.
3. On the cold `/w#pane=tui:w8:p1` above: first text under 1.5 s (from 2.59 s), and no long task over 300 ms before it
   (from ~800 ms). The mark of 1 s is not reachable from the mount alone — `attach.open` leaves at ~1,050 ms — so the
   half second before it is left to a ticket of its own.

## Tests

- `test/observe-grid.test.ts` — the answers stay; the sizes asked are counted (at most `⌈log₂ n⌉ + 3` for `n` sizes on
  the grid, from `n + 1`); the last size measured is still the one returned; never below the floor; a reading size off
  the grid; a reading size under the floor.
- `test/fit-once.test.ts` (or the file the mount's pure decisions live in) — the fit's key: same box, rows, reading
  size, floor and lease → no second stepping, no `resize` sent; any one of them changed → one.
- A Chrome lane (long tasks are a Chrome API; `longtask-attrib.mjs` is its probe) on a fake Herdr pane of 89 rows: no
  long task over 300 ms before the first text; one `attach.resize` for a box that only re-fired.
- The lanes that pin the fit stay green: `observed-pane`, `whole-screen`, `workbench`.

## Acceptance

- [ ] `observedFont`: same answers; at most `⌈log₂ n⌉ + 3` sizes asked for `n` on the grid (measured in the unit).
- [ ] A re-fired box with nothing changed: no second stepping, no `attach.resize` (unit and lane).
- [ ] Cold `/w#pane=tui:w8:p1`, three runs on a second bridge: first text under 1.5 s; longest long task before it
      under 300 ms.
- [ ] Gates: cold typecheck 0 / 75; unit green; lanes `observed-pane`, `whole-screen`, `workbench` and the new one
      green; mutants die.

## Comments
