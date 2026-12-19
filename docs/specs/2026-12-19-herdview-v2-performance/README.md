# Herdview v2 — performance, measured on the deployed 0.19.0

Asked for on 2026-12-19, the day 0.19.0 went live: *"đánh giá hiệu năng của herdview"*, then *"fix hết"*. Everything
below was measured that evening on the deployed build (shell `310da961145f`), most of it through a second bridge from
the same checkout on `127.0.0.1:7479` (own process, stopped after); the probes and their logs are in `/tmp/hv-perf/`.
Nothing here was inferred: a number without a probe behind it is left out.

## What was found

| | Measured [Đ] | The project's own mark |
|---|---|---|
| First-load JS, gzip | `/`, `/w` 536 KB (27 files, 1.79 MB raw); `/agents` 388; `/machines` 400; `/insights` 403 | v1 324 KB; v2 on Dec 11: 297 KB |
| LCP | first visit 444–736 ms; a repeat visit 200–410 ms | v1 196 ms; Dec 11: 144–240 ms |
| Page heap after GC | first visit 5.0–7.0 MB; repeat 6.3–8.7 MB | v1 3.3 MB; Dec 11: 3.65–4.6 MB |
| Bridge idle | ping p50 1.1 ms; `session.snapshot` 10–19 ms; `team.board` 204 ms; `ports.list` 213 ms; PSS 103 MiB (v1: 51–55) | O2: at most 2× v1 |
| Bridge during one visit of `/w` | ping p50 117 ms, p95 1,317 ms, max 1,467 ms | — |
| First text in the terminal, cold `/w` | 3.8–4.1 s after navigation | — |

The O2 budget is missed on all three of its axes, and the largest defect is not in the budget at all:

**A request that can never be answered is retried every five seconds, and each try stops the bridge for 1.4 s.**
`agents.list` answers 302,186 bytes, over the 262,144-byte frame limit, so the adapter refuses it (`frame_too_large`).
`useSubagents` polls it every `POLL_MS` with no backoff, and each mounted consumer starts a poll of its own, so one
open Workbench asks four times per ten seconds, for as long as the tab is open. Each ask runs the plugin's `refresh`,
which reads the saved conversation of every Pi worker of this Herdr session — 311 workers, 312 MiB — synchronously
on the bridge's one thread: 1.29–1.33 s per call. Measured as ping stalls with a tab open: blocks of ~1.45 s, two per
4.9 s cycle, about half of the bridge's time. Everything else queues behind them: `session.snapshot` 10 ms → 1.0–1.2 s,
`ports.list` 1.9 s, the terminal's `attach.ready` 0.12–0.84 s → 1.4–1.6 s.

## The tickets

- `01-one-poll-and-a-failed-poll-waits.md` — **done** (`f906a5a1`): one list per host session whatever is mounted; a failed
  poll waits 10, 20, 40, 60, 60 s.
- `02-agents-list-comes-in-pages.md` — **done** (`4f6c9520`, `d63ce8d0`): the list fits a frame again — pages under a byte
  budget, cursors followed; 311 workers in 2 pages.
- `03-a-workers-model-is-read-once-per-change.md` — **done** (`e434f2bd`): the plugin remembers what it read while the file
  stays the same, and lets the thread run between slices. Reaches live only after `herdgate agents install` and a restart.
- `04-the-terminals-code-is-asked-for-with-the-route.md` — **wontfix**: built both ways and measured; the first terminal text
  does not wait for that chunk, and on a slow link the earlier ask costs more than it gains. Its guard stays.

Code on `herdview-v2-performance` (`4f6c9520`, `f906a5a1`, `e434f2bd`, `5e9bcd25`, `d63ce8d0`); merge, push, the plugin's
install and the deploy are the owner's word.

## Result on the branch, 2026-12-19 [Đ]

Measured the same evening, the deployed build against the branch, each on a second bridge of its own (stopped after); the
bridge of the branch hosts the fixed plugin through a shim that answers `herdr plugin list` with the worktree's root.

| | deployed 0.19.0 | the branch (01–03) |
|---|---|---|
| `agents.list` from the page | `frame_too_large`, every time | 311 workers in 2 pages (193 + 118), 302 KB on the wire |
| asks per 10 s with two screens on the list | 4, in pairs 2 ms apart | 2, one per `POLL_MS`; after a failure 10 s |
| `sessionModel` over every Pi worker | 1,290–1,325 ms each call | 1,295–1,297 ms once, then 10–12 ms |
| the bridge's longest ping during `agents.list` | 1,467 ms | 66 and 72 ms on a bridge's first call (two fresh bridges); 11–38 ms after |
| ping p50 / p95 while a tab is open | 117 / 1,317 ms | 1 / 1–2 ms idle, 9–10 / 41 during the first call |
| first text in the terminal, cold `/w#pane=tui:w8:p1` | 3,899 ms | 1,946 ms |
| the same on a throttled link (150 ms, 5 Mbit/s) | 5,500 ms | 3,350 ms |
| Subagents page on this fleet | the error state | 311 rows |
| first-load JS, gzip | 536.1 KB / 27 files | 536.5 KB / 27 files |
| page heap after GC, `/` and `/w` | 9.2 MB | 10.1 MB — the 311-row list now reaches the page |

Gates on the branch: cold typecheck 0 / 75; unit 1,983 tests, 1,982 pass, 0 fail, 1 skipped; 13 browser lanes through
`scripts/verify.mjs`, 13 / 13; root `npm run check` clean, `npm test` 1,138 pass / 0 fail / 16 skipped.

**What is left, and where it is.** The first terminal text still takes 1.9 s on loopback once the storm is gone, and about
1.6 s of it is after the mount: `attach.open`, ten `attach.resize` before `attach.ack` on one open, and `attach.ready` at
120–135 ms cold but ~800 ms on an immediate repeat. That is the next thing to look at — not in this spec. And `scripts/budget.mjs`
reads LCP inside a 1.5 s window: on the deployed build the largest element (the terminal's first frame, 10,686 px²) arrived
at ~3.9 s, outside it, so the probe reported a shell element; on the branch it arrives at ~1.6–1.75 s and is reported. The
number moved from "~3.9 s, unseen" to "~1.6–1.75 s, seen" — the probe's medians are not a before and after.

## Looked at and left alone

- **`worktree.list`, seven times per page load.** Seven folders, one read each per minute (`herdview_v2/src/components/
  shell/branch-cache.ts`, `TTL_MS`), with an in-flight read shared. That is the design; not a defect.
- **`i18n.vi`** is already a lazy import (`herdview_v2/src/lib/i18n.ts:2260`); the 29.5 KB chunk every route loads is the
  English table.
- **Heap.** Grows with the code that is loaded; no single owner was found today (ticket 04 says what was measured).

## Not measured

- INP on a large fleet (`test/perf/fleet-inp.mjs`, last run Dec 11), a real phone, terminal throughput on a pane that
  is streaming, the public path behind a sign-in, memory drift over hours.
- The branch on live: everything in "Result" is a second bridge, until the owner's word for the merge, the plugin's
  install and the deploy. Ticket 03's second acceptance box waits for that.
- The 1.6 s between the mount and the first frame (above).
