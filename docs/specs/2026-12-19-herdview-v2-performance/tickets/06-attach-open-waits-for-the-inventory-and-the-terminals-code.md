# 06 — `attach.open` waits for the inventory and for the terminal's code (the half second before the mount)

**Status:** needs-triage
**Wave:** 1
**Blocked by:** —
**Blocks:** —

What ticket 05 left on purpose (its target 3: the half second before `attach.open` "is left to a ticket of its own"),
measured on 2026-12-20 on ticket 05's build (`928e74bc`, the worktree's second bridge 7483) and taken apart: a
commit, a wait, a render, a download, an evaluation — each with a name and a size. Nothing is built here. One
decision is the owner's: whether these 0.4–0.5 s are worth a build, and which of the four levers.

## Today, measured 2026-12-20 [Đ]

Cold visit of `/w#pane=tui:w8:p1`, pane `w8:p1` (89 rows), 1440×900, loopback, a fresh profile each time.

- **`hello` at 582 / 506 / 611 ms; `attach.open` at 1,115 / 958 / 1,110 ms — 533 / 452 / 499 ms between**
  (`ws-timeline.mjs`, three runs). The first terminal text after it: 1,361 / 1,224 / 1,246 ms (ticket 05).
- **The first three reads.** Right after `hello` the page asks `terminal.list` (hc), `session.snapshot` (tui) and
  `doc.get` (hc) together, and sets the inventory — the panes there are the ones it draws — when all three have
  answered (`src/lib/client/session.ts:804–808`, `Promise.all`). `terminal.list` and `doc.get` answer in 5–87 ms;
  **`session.snapshot` in 226 / 123 / 180 ms** after it was sent. It goes straight to Herdr's socket
  (`adapter/tui-backend.ts:335`): the bridge adds nothing that was measured — the time is Herdr's.
- **The pane's rows are the snapshot's.** An observed pane is opened at its own rows (`attach.open 274x89 obs=true`),
  and the rows come from the inventory (`src/lib/model.ts:568`, the pane's `scroll.viewport_rows`;
  `use-terminal-mount.ts:92`). A pane drawn before the snapshot would open at another grid, or wait for it anyway.

## The window, part by part

The cold runs above, read with their long tasks; the names are Chrome's own trace of the main thread
(`t06-gap-trace.mjs`, three runs, the page's clock anchored on its marks) and the V8 profiler's samples
(`t06-gap-attrib.mjs`, three runs).

| Part | What the main thread does | Cold runs 1 / 2 / 3 (ms) |
|---|---|---|
| A | A React commit when `hello` lands — react-dom 55–67 of it, layout 10–16, style 8–9 (the trace's 75 / 72 / 61; under 50 in the cold runs, where no long task sits there) | under 50 |
| B | **Nothing that was measured**: it waits for `session.snapshot`'s answer — 228 / 125 / 183 ms from `hello`, no long task between; the profiler saw the main thread `(idle)` for 106 of 135 ms in one such stretch | 228 / 125 / 183, A included |
| C | The render from the inventory — react-dom 92–101, layout 25–29; **the pane's DOM appears at its end** | 131 / 122 / 122 |
| D | Paint and small tasks while the terminal's chunk (377 KB), asked by the pane's own mount (`use-terminal-mount.ts:110`, a dynamic import), downloads — 40–90 ms on loopback | 44 / 43 / 79 |
| E | `EvaluateScript` of that chunk: V8 compiles xterm's functions as each first runs (38–48 ms), style recalculation 21–23, xterm created and opened, its `_measure` 25–31, the first fit — **`attach.open` leaves at the task's end** | 130 / 163 / 117 |

Run 2 adds up: 125 + 122 + 43 + 163 = 453, the 452 measured.

- **What it is not.** Not a long task over 163 ms (ticket 05 took those: the fits); not the bridge (its
  `attach.ready` is 25–45 ms, ticket 05); not the fit (E holds one, searched).
- **How the cold runs and the traced ones differ.** In the traced runs the snapshot's answer came 72–91 ms after
  `hello` and B all but vanished (10–16 ms of small tasks); A, C and E kept their sizes. The cold runs are the condition.

## Probe notes, kept

- The profiler's rough clock (`startedWall − timeOrigin`, the CDP call's latency) was **112–116 ms off**: its
  samples were anchored on an 8 ms busy loop of a named function at document start (13–14 marks, spread 0.1–0.2 ms).
  The first cut of the probe had the terminal chunk running before it had downloaded.
- These two probes visit `/icon.png` on the origin first, so the profiler and the tracer survive the navigation:
  their absolute times are 100–200 ms under a cold visit's. They are for the parts' names and sizes; the cold
  totals are `ws-timeline.mjs`'s.
- The trace's "xterm DOM" mark is the pane's container, which React draws with the pane — not xterm's own element.

## The four levers, as bounds — nothing built

| Lever | At most | What it touches |
|---|---|---|
| The snapshot | B: 0.08–0.23 s | Herdr's answer (its own project), or the session's first sync. The deep link already names the pane; its rows do not come before the snapshot. |
| The terminal's code, run while B is idle | E's compile and most of its work: about 0.1 s | The mount path. Ticket 04 asked for this chunk with the route and closed `wontfix` — on a slow link the earlier ask costs more than it gains. Evaluating it in the idle window is another mechanism, with the same bandwidth question. |
| Two renders in one | A: under 0.07 s | The shell's render at `hello` and the render from the inventory. |
| The chunk's download | D: 0.04 s on loopback, more on a slow link | Ticket 04's subject, closed. |

All four together are bounded by the window itself; no number here is a promise of what a build would get.

## The question

*Are these 0.4–0.5 s before `attach.open` worth a build — and if so, which lever: the snapshot, the terminal's code
in the idle window, or the two renders? Or is this anatomy the record, and the ticket `wontfix`?*

## If built — tests

Written with the decision. A Chrome lane on the fake pane would hold the order it asks for and its time;
`session.test.ts` for any change to the first sync.

## Acceptance

- [ ] After the decision: cold `/w#pane=tui:w8:p1` under the bound the chosen lever names, three runs; the lanes of
      tickets 01, 02 and 05 green; no long task before the first text over 150 ms.

## Comments
