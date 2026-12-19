# 01 — An observed Herdr pane keeps its rows

**Status:** done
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
   when its row count changes. A scroll the user made is kept while the box resizes (the rows being read stay put: the
   box keeps its place from the top of the grid; a box at its end stays at its end). The wheel scrolls the box as long as the box can scroll that way, without a lease; past its end the wheel
   goes to Herdr's scrollback and leases, as now.
4. **The box's range is the grid's.** Nothing of xterm's that keeps the last render's measures through a re-fit —
   its hidden textarea at the cursor's row, its scrollbar track — widens it: xterm's scrollable element is clipped to
   the screen (`attach.ts`, `clipXtermLayers`). Measured 2026-12-19 [Đ]: on a real pane, 546 px of range for a 351 px
   grid and the box pinned 195 px under its last row after the window was made shorter; in the fixture, in the frame
   of the shrink, 643 px of range for a grid of 272 px — and with the element clipped, 272.
5. **A lease goes on as now.** On focus the pane takes the browser's grid at the reading font *before* the
   controller is asked for, so the PTY never sees the observed grid; on release the pane returns to 1–3.
6. **A frame is shown at the grid asked last only.** A client resizes its terminal before it asks for a grid, so a
   frame from a session at another grid — the observer before a swap, a controller still opening, the observer between
   a release and the pane's rows — is never shown; it is credited where it stands, and an observer that could not be
   opened is tried again when the client asks its grid once more (`adapter/tui-terminal.ts`, `#atAskedGrid`). Measured
   2026-12-19 on the real fixture (`terminal-real`): a 39-row frame in the terminal's 24, and xterm's own TypeError
   on the row beyond it (`InputHandler.ts`, `lineFeed`).
7. **Columns — not in this ticket.** Herdr reports no column count, so the box's columns are asked as today: a
   pane wider than the box still loses its right part while observed. The follow-up is an adaptive width (the frame
   grows while content reaches its right edge), or a column count from Herdr.

## Words

No new strings: the pane's own box scrolls, the Jump-to-bottom button (`pane.jumpBottom`) already exists.

## Tests

- `test/observe-grid.test.ts` — the pure decisions: which rows, which font, where a wheel goes.
- `test/tui-lease.test.ts` — the fake Herdr redraws (`FAKE_HERDR_TICK`) and pads its frames
  (`FAKE_HERDR_FRAME_BYTES`): a frame at another grid never reaches the client (an observer's, the observer's before a
  controller, a controller's first frame at the grid before, the observer between a release and the pane's rows); the
  frames dropped are credited (a session kept at another grid by a refused swap renders again when its grid is asked);
  a refused observer is tried again on the next ask of its grid.
- `test/ui/observed-pane-firefox.mjs` — fake backends and a fake Herdr that renders like the real one (only the rows
  asked for): the bottom row of a 43-row pane is in view in a 23-row box; the grid asked of Herdr; the lease; step 2d,
  in the frame of a re-fit that shrinks the cell (Herdr's frame for the new grid held back, as on a still pane), the
  box's range is the grid's and xterm's scrollable element is clipped, not a scroll container.
- `test/ui/terminal-native-firefox.mjs` (real fixture) — an observed pane's grid has the PTY's rows; a leased one
  the browser's; a box far shorter than the pane rests on the prompt's row of a known screen (a marker on row 33, the
  prompt under it, blank rows to the bottom).
- `test/frame-gate.test.ts` — FrameGate: a chunk tagged at another grid is dropped; a change of grid waits while the
  queue holds unparsed frames and runs once, from the last one's parse; a change applied without waiting cancels the one
  that waited.
- `test/whole-screen.test.ts` — `resizeWithRoom` (the room is one line per row per wrap, given back after; a terminal
  that already has the room is resized as before), `guardQueue` (a frame xterm cannot parse is reported, its callback
  still runs, the frames after it still parse), `guardTerminal`, `frameLoss` (every loss counted, at most three asks in
  ten seconds).
- `test/ui/whole-screen-firefox.mjs` — the shipped xterm (pinned to 6.0.0), no app code: both laws below, plain against
  guarded, with the app's own functions injected.
- `test/core.test.ts`, `test/session.test.ts`, `test/tui-lease.test.ts`, `test/hv.test.ts` — `attach.repaint` end to
  end: the payload, the dispatch before the act gate (a device that only watches may ask), the controller's ask while
  its stream is current and never after it ended, the terminal control's re-ask (one full frame, no new session), an
  observer reopened, nothing asked while a session is opening, closed or being replaced.
- `test/observe-grid.test.ts` — `browserCutTheRoom`: a box at the box's end with its pin beyond it was put there by the
  browser; a box the user moved, a box not at the end, a box wheeled down past a pin above the end were not.
- `test/ui/observed-pane-firefox.mjs`, steps 2e and 2f — the scroll event held by hand: a re-fit, a frame and a page's
  shrink land in the window between the browser's clamp and its scroll event, and the box is back on its pin with no
  event to mend it. Step 4: after a narrower box, row 1 is the pane's first line again. The fake leaves the cursor on
  the app's input line, as a real frame does (below).

## Acceptance

- [x] A 43-row pane observed in a box of 23 rows shows its row 43, inside the visible box. (`observed-pane` step 1;
      the real fixture `terminal-native`: a 39-row pane in a 1200×430 page, 118 px of overflow at 7 px, the prompt's
      row in view — `2026-12-10-herdview-v2-nextjs/tickets/12-shots/terminal-native-tall.png`.)
- [x] The grid asked of Herdr for an observed pane is the box's columns × the pane's rows. (`observed-pane` step 2;
      the real fixture: "an observed pane's grid has the PTY's rows".)
- [x] A click leases as before: the controller is asked for after the grid is the browser's; the PTY takes it.
      (`observed-pane` step 5; the real fixture: "click left -> 41x51".)
- [x] On release the pane shows its own rows again, pinned to the bottom. (Steps 6–7 and 13.)
- [x] The font never goes below the floor; a pane too tall for the floor scrolls instead. (Steps 8–9: 75 rows at
      7 px and at 9 px; the phone's 89 rows at 9 px.)
- [x] The wheel scrolls the box first and leases only past the box's end. (Step 3.)
- [x] In the frame of a re-fit the box's range is the grid's: no scroll range under the pane that is not rows.
      (Step 2d: 272 px of range for a grid of 272 px.)
- [x] No console error on a lease or a resize of an observed pane (`terminal-real`, real fixture): a frame of another
      grid is never shown. (And no frame lost: the `data-frames-lost` invariant on the four terminal suites.)
- [x] Gates: cold typecheck 0 / typecheck:test 75; `npm test` after the build; the whole verify at
      `--concurrency 2`; the real `terminal-native` suite; mutants dead by a named assertion — all but three lines
      of the guard's wiring, for the reason under "Mutants".
- [x] Measured on live through a second bridge, observe only: at 1440×900 the input box's borders of the pane are
      in the frame and in view. The pane had 50 rows on 2026-12-19, not the 75 of the report (numbers below).

## Comments

### 2026-12-19 — done on `herdview-v2-observed-pane` (`50119d41`, `a6a5fb07`, `723216c3`, `996a934c`) [Đ]

**Rounds 1–3** (`50119d41`, `a6a5fb07`, `723216c3`): the observed pane at its own rows (`observe-grid.ts`: rows, font,
pin, wheel), the lease before and after, the box's range clipped to the grid, the adapter's frame-grid law
(`adapter/tui-terminal.ts`, `#atAskedGrid`).

**Round 4 — six bugs, each measured before it was touched (`996a934c`).**

1. The browser's clamp read as the user's scroll. A taller page clamps the box at once; the event a frame later left
   the box off its pin for good (`onBoxScroll` tells the two apart by the sign: a box at the box's end while its pin
   lies beyond that end was put there by the browser).
2. A fit that shrank the rows cut the pane's top lines out of xterm for good (a native pane keeps no scrollback):
   75 rows after a mount, the last four blank. Each size is proposed (`fit.proposeDimensions()`), never applied;
   `resizeWithRoom` applies the one chosen.
3. `keptScrollTop`: a box the user moved keeps its place from the top of the grid across a resize (measured: a page
   made 100 px shorter moved a box that kept its distance from the end by those 100 px, off the rows it was reading).
4. xterm's helper textarea and scrollbar track kept the last render's measures through a re-fit: on a real pane 546
   px of range for a 351 px grid; in the fixture 643 px for 272. `clipXtermLayers` clips the scrollable element:
   272 for 272.
5. Adapter frame-grid law: a frame drawn for another grid is dropped where it stands and credited (a session kept at
   another grid by a refused swap renders again when its grid is asked); an observer that could not open is tried
   again on the next ask.
6. A frame names its grid end to end: Herdr prints `width`/`height` on every `terminal.frame`
   (`protocol/wire.rs:573`); the pump tags each chunk with one grid (`attach.data.grid`, chunks of two grids never
   merged); the client's FrameGate (`src/lib/client/frame-gate.ts`) drops a chunk tagged at another grid and defers
   a change of grid while xterm's queue holds unparsed frames — the change runs once, from the last one's parse.

**Round 5 — the dark pane: two laws of xterm 6.0.0.** Proven on a standalone xterm first, no app code
(`/tmp/hv-xterm-probe/`), then pinned by `test/ui/whole-screen-firefox.mjs` to the version, so an upgrade measures
them again.

- *Reflow law.* The normal buffer's `_hasScrollback` is set when it is built (always true), so reflow runs with
  `scrollback: 0`, and the `reflow: false` option is never read (`common/buffer/Buffer.ts:298`). A narrower grid on
  full-width rows wraps a row out of the screen for good whenever the frame leaves the cursor off the last row.
  Measured, 75 rows: the cursor on row 75 — clean, 75 rows visible; on row 74, 60 or 6 — `baseY 1`, 74 visible, and
  Herdr's next full frame shows the pane's last row first, then rows 1–74. With the real frame (193×40 → 104×9):
  `length 9, baseY 1, cursorY 8`; grown back 193×40: `length 39` of 40 — the next full frame addresses row 40,
  `lines.get(39)` is undefined, `TypeError: can't access property "setCellFromCodepoint"`. The trigger is content
  width, six rows of 192 characters are enough (bisected); plain resizes on a healthy buffer never break it (1440
  single-step cases, 0 bad).
- *Write-loop law.* `_innerWrite` calls the action with no try/catch (`common/input/WriteBuffer.ts`, ~:164): one
  exception leaves the offset unadvanced and no timer set — every later `write()` never calls its callback, nothing
  parses, while `resize` still moves the grid. Measured: a throwing CSI handler, then ten line feeds — the cursor
  stays, one page error; with the guard: callbacks `["lost", "after"]`, the frame after it drawn, no error.
- *The fix* (`src/lib/client/whole-screen.ts`). `resizeWithRoom(term, cols, rows)`: the reflow is given room —
  `rows × (ceil(cols_before / cols) − 1)` lines, through the public `scrollback` option — the grid is resized, and
  the room is given back; xterm itself then cuts from the top and keeps every line at the grid's own width (the
  first attempt, a private `_hasScrollback = false`, left stale line tails and broke step 5). `guardQueue` /
  `guardTerminal`: a frame xterm cannot parse is lost and reported, its callback still runs, the frames after it
  still parse. `frameLoss`: every loss is counted (`data-frames-lost`) and the screen is asked for again at most
  three times in ten seconds. `attach.repaint` end to end — the payload (`hv.ts`), the controller's ask (it needs
  no act scope: a device that only watches may ask), the dispatch before the act gate (`adapter/core.ts:400`), the
  terminal control's re-ask of its grid (`adapter/tui-terminal.ts:332`): Herdr resets its baseline on every client
  resize (`server/headless.rs:2848` → `render_stream.rs:31`) and sends a full frame; an observer is reopened, its
  first frame full. Nothing is asked while a session is opening, closed or being replaced.
- *Fixture truth: where the frame leaves the cursor.* The suite's fake used to leave it at the end of the last row,
  where the law never shows. It now leaves it on the app's input line, the row above the last (step 2d alone puts it
  on the last row: what sits under the grid is that frame's subject). With the truthful fixture the mutant of the
  observed branch (`term.resize` instead of `resizeWithRoom`) died at once; before, it survived.

**Round 6 — found under load by the mutation work.** The five-suite selection at `--concurrency 2` failed
`observed-pane` at "2d. back at the short page, the box on its pin" twice in three runs, and standalone under four
CPU burners twice in five. Sampled in the page: the page grew at 0 ms, the box was clamped at 18 ms (`272 → 0`), the
button was offered at 33 ms and stayed offered through the shrink (`scrollTop 272 = end`). The cause: a frame or a
re-fit parsed between the browser's clamp and its scroll event read the clamp as the user's scroll (`follow()`,
`atPin` in `fitGrid()`) and `pinned` was false for good. A live pane redraws all the time, so the window is real.
Fix: `browserCutTheRoom(pinned, scrollTop, pinSet, end)` (`observe-grid.ts`, pure), used by `follow()`, `fitGrid()`
and `onBoxScroll()`. Steps 2e (a re-fit and a frame in the window, the page shrunk again with the event still held)
and 2f (a frame in the window with no re-fit in it) hold the scroll event by hand, so each site is red without it.
Under the same burners after the fix: six of six pass.

**Suite determinism, fixed on the way.** `terminal-native`'s tall-box step slept 600 ms for the shell's prompt and
read row 33 under load: it waits for the prompt now. Its phone step read the grid once, after the lease's flag, and
got the observed grid while the PTY had the phone's 45×57 (a frame queued in xterm is parsed before the lease's fit
— FrameGate): it reads the grid as it is drawn, each time it reads the PTY's size.

**Gates on `996a934c`.** Cold typecheck 0 / 75. Unit: 1964 pass, 0 fail, 1 skipped (1965 tests). Clean build, then
`whole-screen`, `observed-pane`, `terminal-native`, `terminal-pi`, `terminal-real` with the real Herdr: at
`--concurrency 1` five of five; at `--concurrency 2` twice, five of five each (147 s, 146 s). The whole verify at
`--concurrency 2`: 59 pass, 0 fail, 0 timeout, 0 refused (733 s). Outputs: `/tmp/hv-obs-verify-r9-{1,2a,2b,whole}`.
Five runs before the determinism fixes are recorded as they failed, not rerun into passes: `r7-2a`, `r7-2b`
and `r8-1` (the tall-box step twice, the phone step once), `r8-2b` and `r8-whole` (the pin, round 6).

**Mutants.**

- Unit, 36 of 36 dead (`/tmp/hv-obs-mutants-unit-ws.log`, `…-ws-bc.log`): `whole-screen.ts` WS1–18 (the room not
  given, not given back, one line instead of a wrap's worth, the old rows, the grid swapped, the guard rethrowing,
  silent, dropping the parse's return or the flag, asking on success), `tui-terminal.ts` RP1–5, `core.ts` CR1–2,
  `session.ts` SE1–5, `observe-grid.ts` BC1–5. BC4's first survival was a wrong test (three calls without `end`);
  the test was corrected, not the code.
- Client, built and run by `scripts/verify.mjs` (`/tmp/hv-obs-mutants-ui-ws*.log`): UM1 (`refit` with a plain
  resize) dead — "no frame was lost to xterm"; UM2 (the observed branch with a plain resize) dead — step 4; UM6, UM7
  (the cut not seen at one or both of `follow`/`fitGrid`) dead — step 2e; UM8 (not seen in `follow`) dead — step 2f.
- **Survivors, recorded:** UM3 (`guardTerminal` never installed), UM4 (the ask not gated on a native pane), UM5 (the
  counter never counted). No suite can trigger them: on a healthy pane nothing is known to make xterm's parse throw
  once the reflow has its room. What covers them: the path itself on the shipped build (`whole-screen-firefox.mjs`
  calls `guardTerminal` on a real xterm), the rate limit (`frameLoss`, unit), and a mirror backend has no
  `repaintAttach` to answer UM4's message with. Two false kills were re-run unchanged and survived: UM4 on
  `terminal-native` (run while seventeen unit mutants loaded the machine) and UM3 on `terminal-native` (the phone
  step's own race).
- Earlier tables: U1–U17, A1–A6, P1–P6 (unit, round 3), C21–C40 (client, rounds 1–3).

**Workers** (Herdr `herdr-handoff`, on copies; replies taken as claims and checked).

- W1 (`8ac2f6a5`), the native flake: its finding — "after the viewport change only frame → xterm events, never a
  parsed one; the queue never exits" — holds in its own log (`/tmp/hv-obs-w1-verify-7/logs/terminal-native-web.log`,
  event 8 ×10, no event 9). The cause is the write-loop law above. Not checked: its instrumented diff (left in its
  copy).
- W2 (`fab6fa90`), seventeen mutants on FrameGate and the grid tag: its table holds on a copy of this tree under
  its standard — twelve dead by an assertion, five (M9, M10, M13, M14, M16) by a wait's timeout only. Its test
  patch was not taken: the one new assertion repeats `core.test.ts:414–420`, and `arrived()` only names the
  timeout.

**Live, observe only** (a second bridge from this tree on `127.0.0.1:7479`, a fresh browser profile, no key, click
or wheel; stopped after). The workbench's pane was `w8:p1`, PTY 50×73.

| view | xterm rows | font | box | overflow | lease | input box borders (rows) |
|---|---|---|---|---|---|---|
| 1440×900 | 50 | 11 px | 711 px | 0 | observe | 44 and 46, both in view |
| 1280×600 | 50 | 7 px (the floor) | 411 px | 47 px, at the bottom | observe | 44 and 46, both in view |
| 390×844 | 50 | 11 px | 754 px | 0 | observe | 44 and 46, both in view |

**Not done here.** Columns: Herdr reports none (target 7). Seen in traces and not classified: repeated read-scope
`wait`/`resize` pairs at about 500 ms on observed panes, harmless. The live service still runs `9ac68569`: deploy
is the owner's word. `agents.list` refused as `frame_too_large` on live has no ticket yet.

### 2026-12-19 — deployed: `main` `0a1a5edd`, release 0.19.0 [Đ]

On the owner's word. `herdview-v2-observed-pane` merged into `main` (`7d83a263`), the version bumped 0.18.0 → 0.19.0
and tagged `v0.19.0` (`0a1a5edd`); `main` and the tag pushed. What carries the gates over: `herdview_v2/` on `main`
is byte-identical to `996a934c` (empty `git diff`), and the live checkout's `node_modules` carries the same hidden
lockfile as the tree the r9 gates ran on. Run again in the live checkout at `0a1a5edd`, before the build: cold
typecheck 0 / 75; unit 1964 pass, 0 fail, 1 skipped.

The deploy is DEPLOY.md's live shape: `rm -rf .next && npm run build` in `herdview_v2/` (25 s), then
`systemctl --user restart herdview-v2.service herdview-v2-operator.service`. Shell `1a2c2c0affcd` → `310da961145f`;
3 client chunks replaced; `framesLost`, a name only the new client has, is in 2 served chunks and in 0 of the old build
(the old `.next` is kept at `/tmp/hv-next-bak-1a2c2c0affcd`). Each unit held one process, the node server, so the
restart ended nothing else. The tunnel unit was not touched; the public URL answers as before (302 to Access).

**One stumble, kept in the record.** The first build of the deploy was good (exit 0) but the success check looked
for `.next/shell.json`, which does not exist — the manifest is `.next/shell/shell.json`. The script took the good
build for a bad one, put the old build back and restarted both units; the second build, 26 s from its start to the
restart, is the one serving. About a minute down in two windows instead of one, and the owner signed in twice.
The check was written from an assumption, not from a look.

**On the deployed build**, the same checkout through a second bridge on `127.0.0.1:7479`, observe only, stopped after.
Pane `w8:p1`, PTY 52×73 today (50 yesterday): 52 xterm rows at 1440×900 (10 px, overflow 0), 1280×600 (7 px, the
floor; 65 px overflow, at the bottom) and 390×844 (11 px, overflow 0); the last row with text (51) is in view in
all three. Pane `wR:p1`, same PTY: the input box's two borders (rows 46 and 48) in view in all three.

**Beside it, the old build** (`9ac68569` with the saved `.next`, on port 7477, same moment, same deep link, three
loads each): 41 xterm rows at 1440×900 and 23 at 1280×600 — the crop this ticket is about — against 52 and 52 on the
new build.

**Seen once, not reproduced, not classified:** on a phone viewport the deep link `#pane=tui:wR:p1` showed `hc:t8`
instead of the pane — 1 of 5 loads of the new build (the first), 0 of 4 of the old. Not this ticket's subject; a
ticket of its own if the owner sees it again.

Still true after the deploy: `127.0.0.1:7475` shows no pane (ticket 02; its unit is unchanged).
