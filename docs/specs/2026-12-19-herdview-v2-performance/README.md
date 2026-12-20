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
- `05-the-first-text-waits-behind-the-fits-measures.md` — **done** (`928e74bc`, 2026-12-20; merged `a45fdcdf`, deployed in
  0.19.2): the fit is a search, not a walk; a fit that reads nothing new measures nothing; the open's grid is the
  settled one. Cold first text 2.59 → 1.25 s, no long task over 107 ms.
- `06-attach-open-waits-for-the-inventory-and-the-terminals-code.md` — **needs-triage**: the half second before
  `attach.open`, taken apart on ticket 05's build — a commit, the wait for Herdr's `session.snapshot` (123–226 ms), the
  render from the inventory, the terminal chunk's download and evaluation; four levers as bounds, nothing built. The
  owner's decision: build one, or close it with the anatomy as the record.

Code on `herdview-v2-performance` (`4f6c9520`, `f906a5a1`, `e434f2bd`, `5e9bcd25`, `d63ce8d0`). On the owner's word,
2026-12-19: merged into `main` (`1e7951bf`), released as 0.19.1 (`9b5db571`, tag `v0.19.1`, pushed), the plugin installed,
deployed — "Deployed" below.

Ticket 05's code (`928e74bc`) went with the observed pane's ticket 02 (`a910b80a`, `a5491a2e`). On the owner's word,
2026-12-20: both merged into `main` (`a0a069ab`, `a45fdcdf`), released as 0.19.2 (`b0d11d37`, tag `v0.19.2`, pushed),
deployed — "Deployed, 2026-12-20" below. `npm publish` was not run: this machine is not signed in to npm.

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

## Deployed, 2026-12-20 [Đ]

On the owner's word ("commit, merge push, bump > npm, redeploy"), in this order.

**Gated as one tree first.** The two branches share only `test/ui/manifest.json` (one line each) and merge clean, but each
was gated alone. So both were merged `--no-ff` into an integration branch in a worktree (`000da8c7`, `832ae958`), and that
tree was gated whole: clean build; cold typecheck 0 / 75; unit 1,994 pass, 0 fail, 1 skipped; root `npm run check` clean,
root `npm test` 1,138 pass, 0 fail, 16 skipped; every browser suite of the manifest through `scripts/verify.mjs` — 63
jobs, 58 pass, 1 fail, 4 skipped (the real-fixture suites). The one failure is `chat-sync`, a lane of neither branch:
under three suites at once its fixture can be late with a read, and the lane calls `held.resolve()` on null
(`test/ui/chat-sync-firefox.mjs:153`); alone it passes (`verify --only chat-sync`: 1 pass, 41 s). Reports:
`/tmp/hv-perf/t05-int-verify/report.json` (sha256 `456fc16a063e…`, head `832ae958`, clean tree) and
`t05-int-verify-chat-sync/report.json` (`12218426cada…`).

**Release.** In the live checkout the same two merges with the same messages (`a0a069ab`, `a45fdcdf`); the resulting tree
`fd7697f141a4…` is the gated one's, to the byte. No feature and two fixes (ticket 02 of the observed pane, ticket 05 here), so
0.19.1 → **0.19.2**: the three version strings of the root `package.json` and `package-lock.json`, as 0.19.1's bump did,
the annotated tag `v0.19.2` (`b0d11d37`); `main` (`57c81fbe..b0d11d37`, nine commits) and the tag pushed.

**The plugin.** Nothing to install: `plugin/` has not changed since 0.19.1's `9b5db571`; the active bundle `3e13edc8…`
differs from the tree's `plugin/agents` in `herdr-plugin.toml` alone (the installer's absolute node path).

**The deploy** is DEPLOY.md's live shape. The old `.next` kept at `/tmp/hv-next-bak-5569afad6785` (233 MB); then
`rm -rf .next && npm run build` in `herdview_v2/` — 34.2 s, exit 0, compiled in 17.3 s, 295 static pages, the three
Turbopack warnings of every build since 0.19.1's ("Dynamic filesystem access causes tracing of the whole project") and no
other — and `systemctl --user restart herdview-v2.service herdview-v2-operator.service` at +35.4 s; the first answer
from 7475 came 1.15 s later, so the window was down for about 37 s. Shell `5569afad6785` → **`24c2b54cd42d`**, which is
also the shell id of the integration worktree's build of the same tree: the gated build is the deployed build. Two shell
assets were renamed (`0upolu1hazsm4.js`, `28k72llupb66g.js` → `3a4nw22-dp_9s.js`, `3bnzqq-4hr5-f.js`); of the 357 js
chunks that keep their name, all 357 keep their bytes. The terminal chunk is `15gbgtok5o_pk.js` (386,010 bytes; 0.19.1's
`23q72g69q5071.js`: 385,274) — the extra `getBoundingClientRect` in it is the fit's key. Both units active since 09:58:03,
the second the manifest was written (one clock), one node process each, cwd the checkout, node v22.23.5; 7475 answers 200;
the journal since the restart has no error line. The server half of ticket 02 needs no build: the units run
`node server/main.ts` from the checkout, whose `adapter/tui-backend.ts` (mtime 09:40:04) was loaded at the start.

**The operator window (7848).** With Cloudflare's two headers: `/` 200 (the password page, 2,047 bytes), `/shell.json`
401 "Sign in required.", an empty `POST /__operator/login` 403; with the Host alone 308, without it 421. Its shell id was
not read — no probe used the owner's password. The public URL answers 302, as before.

**Measured on the deployed build, 10:05–10:45.** Three cold readings first, 7475 alone: 2,246 / 1,921 / 2,110 ms — not
comparable with ticket 05's 1,224–1,361: four headless Chrome of another project (`video-factory`) were running, and
the pane `tui:w8:p1` has 52 rows today (Herdr's own `session.snapshot` through 7475 says 52; 89 at 04:00). So a
before and after under one load, interleaved, three rounds each — before on a second bridge of the observed pane's
branch `a5491a2e` (ticket 02 in, ticket 05 out; its own clean build, shell `02c534289a44`, `127.0.0.1:7479`), after on
the live unit 7475; `first-frame-mt.mjs`, which is `first-frame.mjs` plus a count of `measureText` from document start:

| | before, 7479 | deployed 0.19.2, 7475 |
|---|---|---|
| first text, cold `/w#pane=tui:w8:p1`, 52 rows | 2,391 / 1,983 / 2,126 ms | 1,605 / 1,565 / 1,807 ms |
| character measures by the first text | 68 / 68 / 68 | 40 / 33 / 33 |
| character measures in the first 6 s | 82 / 82 / 82 | 40 / 33 / 33 |
| the longest long task in 6 s (two runs) | 754 and 797 ms — 12 tasks over 50 ms a run | 210 and 284 ms — 10 tasks |
| FCP | 356–484 ms | 288–376 ms |

The count is the load-free half of the proof: the same 68 measures every time before, 33 or 40 after. The times are
today's machine — four cores at load 2.4–6.8 (another worker's `test/cloud-release.test.ts` and a `vite build` at 150 %
and 129 % CPU, `herdr server` at 55 %) — and are not the 04:00 numbers of "Result on the branch"; at 04:00, quiet, 89 rows,
the same pair read 2,589 → 1,246 ms and 1,054 → 107 ms. The same code on a fresh bridge of the integration worktree
(`127.0.0.1:7483`, shell `24c2b54cd42d`) read 1,756 / 1,517 / 1,803 against 7475's 1,556 / 1,520 / 1,745 in the same
minutes: the unit is not the difference. Gates again in the live checkout after the deploy: `npm run typecheck` 0 errors;
the test project's `tsc -p tsconfig.test.json` 75, the same 75 as before the merges (four of them in
`test/session.test.ts`, on lines of Dec 10–11); unit 1,995 tests, 1,994 pass, 0 fail, 1 skipped.

**Probe mistakes, kept in the record.** The second bridge's starter was piped again — the law of 0.19.1's record — so the
tool hung for its 120 s and the bridge died with the aborted command; started again detached. A marker was guessed in
`i18n.ts` (`HERDVIEW_HERDR_BIN`): the ended bar's words are `HERDR_BIN_MISSING` at `session.ts:116`, in a route chunk the
shell's asset list does not name. A chunk comparison ran from the repo root instead of `herdview_v2/` and read "ABSENT"
four times. `pgrep -f -- '--headless'` counted the probing shell itself. None touched the deployed units.

**After the deploy the checkout moved on — not this release's doing.** At 10:20 the live checkout was on another worker's
branch `gate-data-plane` (`f8cca601`): `main` had gained their `a620a410` (the gate-data-plane spec, 12 files, docs only,
not pushed), the branch three commits more, and the tree their uncommitted edits (`plugin/server/*`, `src/web/app.js`,
the root `package.json` script `bench:gate`, `README.md`, new root tests). `herdview_v2/` there is `b0d11d37`'s, so the
units serve this release — and will load whatever `herdview_v2/` is checked out at their next restart. A root
`npm run check` in that tree reads 5 errors, all in their new `test/tunnel.helper.ts`, `test/tunnel-upload-frame.test.ts`
and `test/uploads.test.ts`; on the release's tree it was clean. This record was committed on `main` from a worktree of
its own, then pushed on the owner's word at 10:29 (`b0d11d37..f751d23f`) with `a620a410` riding along.

**Published, pushed, cleaned — on the owner's word ("làm luôn phần chưa làm"), 10:25–10:45 [Đ].**

`npm whoami` now answered `bom0792` (the preflight's E401 was gone), so the npm half of the release could run. Not
from the live checkout — it sat on `gate-data-plane` with that worker's uncommitted `plugin/server/*` and
`src/web/app.js`, and `files` ships both — but from a worktree of the tag (`/tmp/hv-release-0.19.2`, detached at
`v0.19.2`, clean; `npm ci` at the root and in `herdview/`, neither touching the user's skills: that script runs for a
global install only). `npm run build:release` — 19 s, the way 0.18.0's was built — gave `dist/0.19.2/`:
`bom0792-herdgate-0.19.2.tgz` (4,970,456 bytes, 2,917 files; 0.18.0's was 3.47 MB and 1,171 — `herdapp/` is 1,674 of
them), `herdgate-cloud-0.19.2.tar.gz` (675,690), `herdgate-host-0.19.2.zip` (522,811), `SHA256SUMS`. The tarball was
read whole before it went out: the three built outputs present (`dist/cloud-runtime` 17 files, `dist/view-runtime` 41,
`herdview/dist` 902), `plugin/agents/server` 47 of 47 files byte-identical to `b0d11d37`, no `.env`, key, database or
log file, and 0 secret patterns across every file; the two `/home/bom` paths in it are README examples that 0.17.2
shipped too. `npm publish` of that tgz (no scripts): 9 s, exit 0, no OTP asked. Then the wait DEV-LOOP step 8 speaks
of: `dist-tags.latest` still 0.17.2 and the tarball 404 for six minutes, the version in the packument at 10:35:11, the
tarball 200 by about 10:40; the registry's shasum `143721215873aca574a853ac7746979e06dd787f` is the tgz's sha1, 63
versions. A throwaway install from the registry (local, not global): 2,917 files, the three outputs,
`herdgate --version` → `0.19.2`. The release set copied to `dist/0.19.2/` of the checkout as the earlier ones were, the
worktree removed after.

**Release record `rel_b0d11d3_0.19.2`** (`herdgate release record`, which only reads): bump, tag, package and registry
pass; deploy and probe skipped — this host serves from source — and its three suites skipped, since nobody asked for
them: `prove package … --suites` would run root-unit, herdview-unit and verify-full again — verify-full alone took
562 s on this tree — for the sake of `approve`.

**Cleaned.** The worktrees `/tmp/hv-perf-05` and `/tmp/hv-obs` (nothing of their own: 226 lane-rewritten PNGs and one
untracked shot folder; their trees are on `main`), the branches `herdview-v2-observed-pane` (`a5491a2e`),
`herdview-v2-performance` (`928e74bc`) and the temporary `hv-int-0.19.2` (`832ae958`, its tree `a45fdcdf`'s), and the
`.next` of 0.19.1. The live checkout was not touched: still `gate-data-plane` at `f8cca601`, its 20 entries the other
worker's.

**Left.** The older builds `/tmp/hv-next-bak-1a2c2c0affcd` and `/tmp/hv-next-bak-310da961145f`; the worktrees of
earlier sessions (`/tmp/hv-learn-3`, `/tmp/hv-n5-gate`, `/tmp/hv-obs-live`, `/tmp/hv-s5-lead`, `herdview-wt-pane-turn` —
none holds a commit `main` lacks, two are dirty) — none of these were in the list the owner saw, so none was removed.
And the npm installs on other machines (the laptop) are not driven to 0.19.2: not asked.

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
