# 05 — The first text waits behind the fit's measures

**Status:** done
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

- [x] `observedFont`: same answers; at most `⌈log₂ n⌉ + 3` sizes asked for `n` on the grid (measured in the unit) — `fontSearchCalls(13)` = 7;
      the same answers as the walk for seven reading/floor pairs over rows 1–90.
- [x] A re-fired box with nothing changed: no second stepping, no `attach.resize` (unit and lane) — no second stepping, measured in both;
      the `attach.resize` **is still sent**, on purpose: a repeated ask with the same grid is how the adapter retries an observer it
      could not open (`adapter/tui-terminal.ts`, `resize`), so the wire keeps its words. Target 2's second half is corrected in
      the Comments; the lane asserts the grid is still told.
- [x] Cold `/w#pane=tui:w8:p1`, three runs on a second bridge: first text under 1.5 s; longest long task before it
      under 300 ms — 1,361 / 1,224 / 1,246 ms (median 1,246); longest long task 100 / 105 / 107 ms.
- [x] Gates: cold typecheck 0 / 75; unit green; lanes `observed-pane`, `whole-screen`, `workbench` and the new one
      green; mutants die — 13 of 13 and 8 of 9; the ninth is equivalent (written below).

## Comments

**2026-12-20 — done on the branch.** Code `928e74bc` on `herdview-v2-performance` (the branch recreated from `e92711e0`),
worktree `/tmp/hv-perf-05`. The merge, the release and the deploy wait for the owner's word; it merges cleanly beside
`herdview-v2-observed-pane` (`a5491a2e`: `git merge-tree` names no conflict — the two share `test/ui/manifest.json`,
one line each). Shot: `05-shots/fit-once-1440x900.png` (the lane's, the pane at rest).

### What changed

- **Searched, not walked** — `observedFont` (`src/lib/client/observe-grid.ts`). A cell never gets shorter as its font
  grows, so the sizes whose grid holds the pane's rows are one run from the floor up: the reading size is measured
  first (it fits: one measure), the floor second (it does not: two, `fits: false`), then halving between. At most
  `fontSearchCalls(n) = ⌈log₂ n⌉ + 3` measures for `n` sizes on the grid — 13 sizes: 7 (the walk: 14). The chosen
  size is measured once more at the end, so the terminal is left on it and its measure gives the columns.
- **A fit that reads nothing new measures nothing** — `fitGrid` (`src/lib/client/attach.ts`) keeps the key of its
  last fit (`fitKey`: the lease, the pane's rows, the reading size, the floor, the font family and line height, the
  room by its fraction of a pixel). Same key: no measure, no layout; the box is where the fit left it. The grid is
  still told. Before, every preference written on the page ran two full fits (`use-terminal-mount.ts:196–198`), and
  the box's observer one each time the layout settled.
- **The scrollbar comes with the answer.** An observed pane taller than its box scrolls, and a classic scrollbar
  takes room off the columns. The rows are measured with the box's overflow hidden (a scrollbar takes no height),
  and if they do not fit, the columns are measured with `overflow-y: scroll` — the scrollbar the result brings.
  Before, the mount's grid was two columns wide of the box's (`276x89` for `274x89`): the open asked for that one,
  and the pane's first frame was dropped on arrival for a grid the terminal had already left.

### Two things the `observed-pane` lane caught, both kept by it

- **A real fit still tells Herdr at once.** A first cut left the tell to `term.onResize`'s settled one, 90 ms later.
  On the lane's tall page the suite holds its frames right after the pane fits, before that tell — so the pane's
  frame at the new grid never came, and xterm's helper textarea was never moved to the tall page's cell: it stayed
  at 666px (the short page's 74 rows × 9 px) where 74 × 14 = 1,036 was due, and 2d's sample — which needs the
  textarea still under the grid it was at — read 666px. `fitGrid` tells the controller at its end again, as before
  the ticket.
- **The key takes the room by its fraction of a pixel** (`getBoundingClientRect`, never the rounded `clientWidth`).
  The fit addon truncates the computed width (`parseInt`), so a box 655.9 px wide holds a column less than one
  656.0 px wide. The shell's grid transition (420 ms, `src/screens/app-shell/index.css:158`) runs through both under
  one rounded width: a fit between its frames asked `155x75` for a box whose settled `156x75` an earlier fit had
  found, and — keyed by the rounded width — the settled layout was never fitted again (3b's "back at 1280" timed
  out; `154x75`, `155x75` in the fake's log). With the fraction in the key every layout frame of a transition is
  fitted again, as before the ticket — only cheaper.

### Measured on the final code, 2026-12-20 [Đ]

Second bridge 7483 of the worktree (`restart-t05-bridge.sh`, restarted on the final build), pane `w8:p1`, 1440×900,
loopback, a cold visit each time.

- **First text 1,361 / 1,224 / 1,246 ms** (`first-frame.mjs`, three runs; median 1,246 — from 2,589).
- **Long tasks** (`longtask-attrib.mjs`, three runs over 6.16 s; start + length in ms): run 1 — 177+63, 376+79,
  497+100, 626+60, 702+62, 800+60, 1034+95; run 2 — 180+59, 315+77, 436+105, 563+61, 634+82, 731+62, 953+98;
  run 3 — 178+62, 375+79, 527+107, 653+62, 728+57, 804+62, 1030+96. Seven of 50 ms or more in each run, **the longest
  107 ms** (from 816 / 1,054 / 410 and five of ~180); the last ends at 1,126 ms, before the first text of every run.
- **Slow link** (`thr-frames.mjs 7483 3 150 1.6` — 150 ms, 1.6 Mbit/s): first text 6,367 / 6,193 / 6,108 ms (from
  7,066); **one data frame of 41 KB in each run** (from two of 83 KB); every tell the open's grid — `open 193x89`,
  then four `resize 193x89`.
- **The fits themselves** (a temporary `window.__fitLog`, not committed, on the first cut of the fix): before — nine
  fits before the first text, fourteen measures each, 160–235 ms a fit, and two after it (943 and 829 ms); after —
  four real fits of 20 / 46 / 44 / 33 ms, every repeat skipped in about 1 ms. The final cut was not traced again:
  the fraction in the key makes a fit of each layout frame of a transition, as many as the observer fires.
- **The lane `fit-once`** (Chrome, classic scrollbars, fake Herdr of 89 rows, desk 1440×900): 1. open `274x89`, every
  tell after it `274x89`, scrollbar 10 px; 2. the scrollback preference `600 -> 2000 (stored 2000)`: **0 character
  measures**, `attach.resize` told 2 times (the page's own two writes before it skipped the same way); 3. the viewport
  widened to 1500: **3 measures** (bound 7); 4. leased — 41 rows at 13 px, scrollbar 0; let go — **one grid,
  `288x89`** (3 frames), scrollbar 10 px, grid 1,210 px in a box of 1,225.
- **Red on `main`'s client**, the same lane with the first three checks' assertions turned into prints so the fourth
  is reached: 1. open `276x89`, then told `274x89`; 2. 26 measures for the write; 3. 14 measures; 4. let go —
  **`291x89`, then `288x89`**: two grids, the first three columns wide.

### Tests

- `test/observe-grid.test.ts`, 26 green: "perf 05 font" — the same answer as the walk for seven reading/floor pairs
  over rows 1–90; the chosen size measured last; nothing fits = 2 measures; the reading size fits = 1; a reading
  size off the grid; the bound. "perf 05 key" — the same reads are one key and each read alone is another; `null`
  rows and `0` rows are two keys, and so are reads a plain concatenation would merge; a fraction of a pixel is
  another key.
- Mutants (`/tmp/hv-perf/t05-mut-og.py`, `t05-mut-key.py`): `observedFont` **13 of 13 die**; `fitKey` **8 of 9 die** —
  the ninth (`String(reads.rows)` in the key) is equivalent: `null` becomes `"null"`, still not `"0"`; recorded,
  not forced.
- The lane `test/ui/fit-once-chrome.mjs` (manifest: `fit-once`, `browser: chrome`); `test/ui/chrome.mjs` learns
  `scrollbars` (without `--hide-scrollbars`) for it. A measure is counted on
  `OffscreenCanvasRenderingContext2D.prototype.measureText` — xterm 6.0.0 in headless Chrome measures its characters
  there, where a DOM or style observer sees nothing.
- The Tests section asked the lane for "no long task over 300 ms before the first text" and "one `attach.resize` for
  a box that only re-fired". It counts what the tasks are made of — character measures (0 for a re-fired box, 3 for a
  real search), a signal with no threshold to tune — and asserts the grid is still told, not told once (the adapter's
  retry). The long tasks before the first text are the probe's to measure: 107 ms at most, above. The key's tests live
  in `test/observe-grid.test.ts` beside `fitKey`, not in a file of the mount's.

### Gates on `928e74bc` [Đ]

Cold typecheck 0 src / 75 test (the baseline, none in this ticket's files); unit 1,992 tests — 1,991 pass, 0 fail,
1 skipped; lanes green: `observed-pane`, `whole-screen`, `workbench`, `fit-once`, and beside them `tools` (31 jobs),
`agents-poll`, `attach-chunk`, `input-rate` (38.8 Hz, 320/320 keys), `ime`, `workbench-ime`. Not run: `terminal-native`
(wants a real Herdr binary and a disposable fixture directory) and `workbench-frame` (wants a v1 build beside) —
neither is this ticket's. Shingles (`shingles-fast.py`): the two docs of this commit 0; the new lane's ten runs are the
harness's own idioms (its imports, the `until` helper's timeout, a change event), as in every suite.

### Probe notes, kept

- A worktree's bridge must be restarted after `rm -rf .next && npm run build`: the old process serves the manifest it
  loaded. Three runs read "first text 0 ms, 0 rows" before that.
- A probe that replaces `WebSocket` by a subclass and then wraps `WebSocket.prototype.send` counts nothing of what
  the subclass's instances send. The lane's recorder wraps the prototype only (its first "told 0" was that artefact).
- The lane's lease click is aimed at the box that scrolls: xterm's own element is the pane's 89 rows tall and
  scrolled up out of the box, so its centre lands in the tabs strip (the first run timed out at "the pane is leased").
- The lanes rewrite other tickets' shots under `docs/specs/` (37 PNGs after this run): restored with `git checkout`,
  not committed.

### Left

- The half second between `hello` (~510 ms) and `attach.open` (~1,050 ms) — the mark of 1 s is not reachable from the
  mount alone; not this ticket's (see Target 3).
- Merge, release, deploy — done 2026-12-20, the entry below.

### 2026-12-20 09:58 — deployed in 0.19.2 [Đ]

Merged `a45fdcdf`, released `b0d11d37` (tag `v0.19.2`, pushed), deployed: shell `24c2b54cd42d`. Read on the deployed unit
against the client before this ticket (the observed pane's branch `a5491a2e` on a second bridge), interleaved, three
rounds, the pane at its 52 rows of today: character measures by the first text 68 / 68 / 68 → 40 / 33 / 33 (in 6 s:
82 / 82 / 82 → 40 / 33 / 33); first text 2,391 / 1,983 / 2,126 → 1,605 / 1,565 / 1,807 ms; the longest long task 754 and
797 → 210 and 284 ms. Under today's load (four cores at 2.4–6.8) — not the acceptance's quiet-machine numbers, which
stand as read at 04:00. The whole record: the README's "Deployed, 2026-12-20".
