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
- `05-the-first-text-waits-behind-the-fits-measures.md` — **done** on the branch (`928e74bc`, 2026-12-20; it waits for the
  owner's word): the fit is a search, not a walk; a fit that reads nothing new measures nothing; the open's grid is the
  settled one. Cold first text 2.59 → 1.25 s, no long task over 107 ms.
- `06-attach-open-waits-for-the-inventory-and-the-terminals-code.md` — **needs-triage**: the half second before
  `attach.open`, taken apart on ticket 05's build — a commit, the wait for Herdr's `session.snapshot` (123–226 ms), the
  render from the inventory, the terminal chunk's download and evaluation; four levers as bounds, nothing built. The
  owner's decision: build one, or close it with the anatomy as the record.

Code on `herdview-v2-performance` (`4f6c9520`, `f906a5a1`, `e434f2bd`, `5e9bcd25`, `d63ce8d0`). On the owner's word,
2026-12-19: merged into `main` (`1e7951bf`), released as 0.19.1 (`9b5db571`, tag `v0.19.1`, pushed), the plugin installed,
deployed — "Deployed" below.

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
Measured again on 2026-12-20 (ticket 05): the attach was not the wait — the bridge answers `attach.ready` in 25–45 ms;
the page's character measures were (nine fits before the first text, fourteen measures each). On the branch the first
text is 1,361 / 1,224 / 1,246 ms cold and no long task over 107 ms. The half second between `hello` (~510 ms) and
`attach.open` (~1,050 ms) is ticket 06's: measured, waiting for the owner's decision.

## Deployed, 2026-12-19 [Đ]

On the owner's word, in this order.

**Release.** `herdview-v2-performance` merged into `main` with `--no-ff` (`1e7951bf`; `herdview_v2/` byte-identical to
the branch). Gates run again in the live checkout before the build: cold typecheck 0 / 75; unit 1982 pass, 0 fail,
1 skipped; root `npm run check` clean. No feature and three fixes shipped, so 0.19.0 → **0.19.1**: the three version strings
of the root `package.json` and `package-lock.json`, as 0.19.0's bump did (`9b5db571`), the annotated tag `v0.19.1`; `main`
and the tag pushed. `main` moved on after that (`bbd5bd10`, another worker, 23:46: `docs/herdr-skills/probes/` and
`experiments/` only — nothing served).

**The plugin.** `node bin/herdgate.mjs agents install`: the active bundle `74fe8f…` → `3e13edc8…`, enabled; its
`control.mjs` and `transcript.mjs` byte-identical to the repo, the fix markers present (`REFRESH_SLICE_MS`, `endsSlice`,
`MODEL_CACHE_MAX`, `modelCache`); the Pi-inbox loader left as it was (the install keeps a previous one).

**The deploy** is DEPLOY.md's live shape. The old `.next` kept at `/tmp/hv-next-bak-310da961145f`; then `rm -rf .next &&
npm run build` in `herdview_v2/` (33.1 s, exit 0, the manifest at `.next/shell/shell.json`) and `systemctl --user restart
herdview-v2.service herdview-v2-operator.service`. The first answer from 7475 came 0.95 s after the restart, 34.5 s after the
build began. Shell `310da961145f` → **`5569afad6785`**, the shell id of the branch's last build — so "Result on the branch"
above is the deployed build's result too. 8 chunk names are new; the poller's message "the workers list did not end" is in
1 served chunk and in 0 of the old build. Each unit holds one process, the node server, cwd the checkout, both active since
22:29:51 — the second the manifest was written, by one clock (`ActiveEnterTimestamp` against the manifest's mtime). The
tunnel unit was not touched (active since Dec 17) and the public URL answers 302, as before.

**The operator window (7848) was not read for its shell id.** Its `/shell.json` is behind the operator session (401 with
Cloudflare's two headers, 308 without them) and no probe used the owner's password. What is known: its unit restarted in
the same command, 0.4 s after the 7475 one by one clock, from the same checkout.

**Measured on the deployed build, 2026-12-20 00:04–00:35 [Đ].** The live unit 7475, read-only over its socket: its first
`agents.list` after the restart — 2 pages, 311 workers, 302,301 bytes, 1,776 + 58 ms (cold: the plugin's first read of
every file); idle pings 0.5–0.8 ms. `/activity#subagents` in a headless Chrome against 7475 draws **311 worker rows**
(0.19.0: the error state). Then the whole run on a second bridge of the deployed checkout on `127.0.0.1:7479` — the
installed bundle, no shim — with `fix-stall.mjs` (ping every 25 ms), stopped with SIGINT after, its cwd checked first:

| | 0.19.0, 2026-12-19 | deployed 0.19.1, 2026-12-20 |
|---|---|---|
| the bridge's first `agents.list` | refused after 1,467 ms, each try | 2 pages, 311 workers, 1,921 ms; ping p50 10, p95 37, **max 88 ms** |
| the next four, 1 s apart | 1,290–1,325 ms each | 407 / 771 / 664 / 667 ms; ping max 44 ms |
| three at the page's 5 s cadence | — | 343 / 553 / 269 ms; ping max 45 ms |
| an old client's call (no cursor) | refused after 1,467 ms | refused `frame_too_large` after 296 ms |
| idle | p50 1.1 ms | p50 0, p95 1, max 3 ms |

88 ms against 66–72 on the worktree's bridges: another worker's headless Chrome ran on the machine during this one. All
under the 100 ms of ticket 03's second box. Logs `/tmp/hv-perf/live-after-7475.log`, `live-stall-7479.log`,
`live-agents-page-7475.log`.

**Two probe mistakes, kept in the record.** A light probe for the live unit sent its RPC outside the `frame` envelope and
waited for an answer the bridge never gives; and the second bridge's starter was run through a pipe, so its line never
came and that bridge died with the aborted command — a wrong timeout (hours, meant for a minute) let it sit. Neither
touched the deployed units: 7475 answered `/shell.json` with 200 throughout, and the bridge was started again, detached.

## Looked at and left alone

- **`worktree.list`, seven times per page load.** Seven folders, one read each per minute (`herdview_v2/src/components/
  shell/branch-cache.ts`, `TTL_MS`), with an in-flight read shared. That is the design; not a defect.
- **`i18n.vi`** is already a lazy import (`herdview_v2/src/lib/i18n.ts:2260`); the 29.5 KB chunk every route loads is the
  English table.
- **Heap.** Grows with the code that is loaded; no single owner was found today (ticket 04 says what was measured).

## Not measured

- INP on a large fleet (`test/perf/fleet-inp.mjs`, last run Dec 11), a real phone, terminal throughput on a pane that
  is streaming, the public path behind a sign-in, memory drift over hours.
- The operator's own window (7848) and the public URL behind the sign-in: no probe used the owner's password. The live
  unit 7475 and a second bridge of the deployed checkout were measured instead ("Deployed").
- Nothing of ticket 06's levers: the half second before `attach.open` is measured there (ticket 05 closed the rest of
  the mount's 1.6 s), not built.
