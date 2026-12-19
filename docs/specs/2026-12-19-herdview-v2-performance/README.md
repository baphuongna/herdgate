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

- `01-one-poll-and-a-failed-poll-waits.md` — one list per host session whatever is mounted; a failed poll waits longer.
- `02-agents-list-comes-in-pages.md` — the list fits a frame again: pages under a byte budget, cursors followed.
- `03-a-workers-model-is-read-once-per-change.md` — the plugin remembers what it read while the file stays the same,
  and lets the thread run between workers. Reaches live only after `herdgate agents install` and a restart.
- `04-the-terminals-code-is-asked-for-with-the-route.md` — xterm is asked for with the route's scripts, not when the
  first pane mounts; and the budget record, with two claims of the first report corrected.

Code on `herdview-v2-performance`; merge, push, the plugin's install and the deploy are the owner's word.

## Looked at and left alone

- **`worktree.list`, seven times per page load.** Seven folders, one read each per minute (`herdview_v2/src/components/
  shell/branch-cache.ts`, `TTL_MS`), with an in-flight read shared. That is the design; not a defect.
- **`i18n.vi`** is already a lazy import (`herdview_v2/src/lib/i18n.ts:2260`); the 29.5 KB chunk every route loads is the
  English table.
- **Heap.** Grows with the code that is loaded; no single owner was found today (ticket 04 says what was measured).

## Not measured

- INP on a large fleet (`test/perf/fleet-inp.mjs`, last run Dec 11), a real phone, terminal throughput on a pane that
  is streaming, the public path behind a sign-in, memory drift over hours.
