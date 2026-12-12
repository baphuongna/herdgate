# 12 — Parity, gates, side-by-side deploy, and the decision

**Status:** done. **Wave:** 5 — alone. **Blocked by:** 07, 08, 09, 10, 11. **Blocks:** nothing.

## What "parity" means here

Not "the old suites are green" — the old UI is gone and they cannot be. Parity is two measured
conditions, and nothing else counts:

1. **`07-behaviour-matrix.md` is decided, 46 rows: 38 ok, 1 dropped, 7 todo** — every row `ok` with a command and shots, or `dropped` with
   a reason specific enough to argue with. The 7 `todo` rows are environmental or owner-gated, each with its exact command.
2. **v2's own verify run all green** (D25) — every suite in `herdview_v2/test/ui/manifest.json`, the
   real-fixture ones with `--real`. The old **43/0/0/0/3** at `2f471ce5` (540 s, quiet machine) is
   reported beside it as a reference, not as a comparison. Load-sensitive suites run alone first,
   and their solo results are the ones reported.

## Acceptance

### Matrix and suites

- [x] 46 rows decided (38 ok, 1 dropped, 7 todo with commands); count of `ok` and `dropped` stated with the dropped list
- [ ] matrix row `share` turned here: the same app at loopback and behind authenticated HTTPS,
      Catalog/Source, Lab, pairing, the PWA, and no private asset cached (it needs 06, 09, 10 and 11)
      — OPEN (device): the real HTTPS tunnel and the phone are missing; see the spec README, "What is still open"
- [x] every `ok` row has a rerunnable command in its commit
- [x] the seven load-sensitive suites were each run **alone**, and those results are what is reported
- [x] the three real-fixture suites ran against real herdr / hc, and `ime` ran in Chrome (real suites: Linux, 2026-12-11, see Comments)
- [x] `verify` result printed with its duration; if any suite is red, it is named and explained, not
      averaged away

### Code health

- [x] `tsc --noEmit` clean
- [x] unit tests on the copied `lib/`: pass count, plus each failure named
- [x] i18n parity: English and Vietnamese key sets equal
- [x] `scripts/alive-keys.mjs` reports **zero** keys reachable from nowhere: of the 2 112 declared, the
      1 977 not reachable from `src/lib` (1 809 read only by v1's dead components, 168 read by
      nothing — D22) are each either used by a v2 screen or deleted
- [ ] no `--aui-*` defined and no `#rrggbb` outside `app/tokens.css`, no `legacy/`, no commented-out old
      code anywhere under `herdview_v2/` — OPEN: `--aui-*` and `legacy/` clean; ~30 hex literals that need a literal
      (xterm theme, find colours, favicon, `theme-color`, sample portraits) to record as exceptions; comment sweep not done
- [x] dependency list matches D26 — and nothing else. Justify any addition.

### Performance, as a floor not a goal

- [x] INP gate (`test/perf/fleet-inp.mjs`) run; numbers beside the v1 baseline — done 2026-12-11 on Linux, Chrome, fleet
      4×250 (1 000 panes), 30 samples × 3 sessions, 27/27 integrity gates: every p75 under the 200 ms budget, 0 samples
      over 200 ms. Table and raw path in the 2026-12-11 "fleet INP measured" entry below
- [x] heap/PSS gate run — `test/perf/chrome.mjs` `page.heap()` for the page (there is no
      `heap.mjs`), `PSS` from `/proc/<pid>/smaps_rollup` for the server; memory of the custom server with Next inside written down [O2]
      — done 2026-12-11 (Linux): page heap in the 2026-12-11 heap entry; server PSS measured v1 against v2 on the same
      machine with `test/perf/pss.mjs`. **O2 for the server is missed**: 2.02–2.17× v1 over three valid runs, stop line 2×
- [ ] **O2 budget held:** per-route first-load JS, LCP, INP and page heap each no worse than v1's
      numbers in `tickets/01-budget.md`; server `PSS` under 2× v1 — OPEN: INP holds on every interaction (below);
      first-load JS holds on 3 routes, heap is over on repeat visits by design (the 2026-12-11 heap entry),
      server PSS is over: 2.02–2.17× v1 against the 2× stop line (the 2026-12-11 server PSS entry)
- [x] initial JS transferred, ours vs theirs; a >15 % regression is a finding, not a rounding error
- [x] build wall-clock, both bundlers, both numbers in the commit

### Deploy

- [x] v2 deployed to **its own port and its own systemd unit** — not 7847, not the operator's port — done
      2026-12-11 as a review deploy: user unit `herdview-v2.service` on 127.0.0.1:7475, see the entry below; the staged,
      sha-pinned `deploy.mjs` (next box) is still the way it should be deployed for good
- [ ] deployed with `herdview_v2/scripts/deploy.mjs --resident` — the copy of today's script that
      stages `.next/` + `public/` where today's stages `dist/` (D27) — dry-run first, checkout by sha,
      never under `env -i` — OPEN (owner's go-ahead): installs a service on the owner's machine
- [x] **the switch costed, not done (D27):** for each of the six consumers of `herdview/dist`
      (root `package.json` `build:view` and `files`, `tsconfig.view.json` + `src/host/view.mjs`,
      `windows/install-cli.mjs`, `scripts/build-release.sh`, `herdview/scripts/deploy.mjs`), what
      changes at the switch; and the measured size of what v2 needs at run time (`.next/` plus `next`
      and its dependencies in `node_modules`) against today's `herdview/dist`
- [x] the old app still serves 7847 untouched, so the owner can flip back by changing one port
- [x] a written rollback line: exact command, exact file
- [x] `docs/` note: what changed, what to look at, how to go back

### The owner's pass

- [ ] the owner has used v2 on a real device — phone at 390, desktop at 1440
- [ ] their feedback is recorded verbatim in the commit or in a doc, not paraphrased into approval — OPEN (owner)

### The decision

- [x] a stated recommendation: keep both running, switch, or drop v2 — with the evidence that supports
      it
- [x] **do not delete `herdview/` here.** That is a separate commit, made after the owner says switch.

## Notes

- The temptation at this stage is to report a number that looks like the baseline. The baseline was
  measured on a quiet machine; if this run is under load, rerun it and report the quiet number, saying
  so. A dishonest green here wastes the whole batch.
- Every `dropped` row is a small hole in the product. List them together, in one place, so the owner
  can see the price of Q4 in a single paragraph rather than scattered across twelve commits.

## Comments

### 2026-12-11 — implementer report (branch `ticket/12-parity-gates`, code head `f804ee6f`)

Unticked boxes and why (each is environmental or the owner's, none is hidden):

- 46 rows decided and `share`: 7 rows stay `todo`, each with its exact command in the matrix: `terminal-real`,
  `terminal-native`, `terminal-pi` (need Linux and a real Herdr/hc), `fleet` (a second paired host),
  `cloud` (the Gateway change, O7 below), `share` (PWA on a real device, real HTTPS tunnel) and
  `feedback` (the away notice has no consumer in v2; owner decision).
- Real-fixture suites: Windows has no `/proc` and no real Herdr. `ime` ran in Chrome and is green.
- `#rrggbb` outside tokens: `src/lib/client/{attach,back-layers,find}.ts` keep the frozen terminal-frame
  colours (Q6) and `server/operator.ts` still embeds the amber operator login page.
- Fleet INP and server PSS: Linux only (`test/perf/fleet-inp.mjs`, `/proc/<pid>/smaps_rollup`).
- O2 budget: not held, see the table.
- Deploy to its own systemd unit: needs a Linux host with systemd. The script and its unit, port, share and
  run script are unit tested (`test/deploy.test.ts`, 8 tests); the dry-run prints the whole plan
  (`node scripts/deploy.mjs --resident --checkout . --sha abcdef1 --dry-run`); the staged tree was served
  and answered 200 on /, /agents, /machines, /catalog, /shell.json, /manifest.webmanifest, /sw.js, /offline.html.
  v2 also ran beside v1 on 7475 (v1 on 7474, 7847 never touched).
- Owner pass on a real device and recorded feedback: the owner's.

Parity result: 46 rows = 38 ok, 1 dropped (`s0-quick-wins`, it measured a refactor), 7 todo.

Commands and results (Windows host, Firefox 155.0.1, Chrome, 4 cores, one suite at a time):

| Gate | Command | Result |
|---|---|---|
| verify, all 31 suites | `npm run verify -- --out <dir> --concurrency 1` | 30 pass, 1 fail (`sw`), 448 s. The seven load-sensitive suites each passed alone |
| `sw` | `node test/ui/sw-firefox.mjs` | steps 1-6 pass; the offline navigation step times out in Firefox on this host. The same failure on a clean checkout of the integration tip, so not caused by this ticket. Rerun on Linux |
| typecheck | `npm run typecheck` | clean |
| unit | `npm test` | 1378 tests, 1337 pass, 36 fail, 5 skipped. All 36 are Windows: AF_UNIX listen EACCES, symlink EPERM, POSIX path assertions, a missing spawn. Rerun on Linux |
| i18n | `alive-keys src` | 1316 declared, 1316 reachable, 0 unreachable (961 dead keys deleted, EN and VI) |
| CSP | `node --test test/csp.test.ts` | 5 pass, not loosened |
| contrast | `kit`, `s6-contrast`, `shell-contrast`, `insights-screen`, `tools`, `workbench-chat` | no failure on a real screen in either theme (lowest 5.7 light, 10.15 dark) |
| catalog render | `render-check.mjs --contrast` | 269/269 render in both themes (was 216). Vendor demo items under AA: 121/269 light, 62/269 dark, none on a shell screen |
| catalog INP | `node test/perf/catalog-inp.mjs http://127.0.0.1:7475 20` | p95 40 ms (baseline 138, ticket 10 176) |
| budget | `scripts/budget.mjs`, median of 5 | see below |

Budget against v1 (v1 on 7474, v2 on 7475, same machine, backends empty):

| Metric | v1 | v2 | Outcome |
|---|---|---|---|
| First-load JS, gzip | 324.1 KB | 400.5 KB (+23.6 %) | over O2 and over the 15 % finding line |
| LCP | 188 ms | 192 ms | holds |
| Click event | 16 ms | 24 ms | worse, small |
| Page heap | 3.3 MB | 5.84 MB (+77 %) | over O2 |
| Server working set | 83.3 MB | 126.2 MB (1.51x) | under 2x (working set, not PSS) |
| Server Pss, 60 s idle, no backend (Linux, 3 runs) | 51.2–55.1 MiB | 108.5–111.1 MiB | **2.02–2.17× — over O2** (2026-12-11 server PSS entry) |
| Build | 9.6 s | 32.5 s | recorded |

First-load JS was 400.5 KB on /agents, /catalog, /insights and /workbench. The lead that "xterm is in the initial scripts" was
wrong: the xterm library (98 KB gzip) is a separate chunk that only `mountXterm`'s dynamic import fetches, when a terminal pane mounts.
The extra weight was Next prefetching the other routes' chunks from the nav `<Link>`s. Fix: `prefetch={false}` on the nav links in
`ShellHeader` and `ShellMenu`. Re-measured (`scripts/budget.mjs`, median of 5, v2 on 7475, same machine):

| Route | First-load JS gzip | Page heap |
|---|---|---|
| /agents | 292.5 KB (v1 324.1) | 4.6 MB (v1 3.3) |
| /catalog | 309.8 KB | 6.2 MB |
| /insights | 286.2 KB | 4.6 MB |
| / (workbench, mounts a terminal) | 395.9 KB, of which 98 KB is xterm | 6.0 MB |

First-load JS is now under v1's on three routes. The workbench route stays above it because it draws a terminal. Page heap is still
above v1's (+39 % on /agents); O2 for heap stays open. LCP 144-164 ms on the three non-terminal routes (v1 188), 240 ms on /.

Defects fixed here: three base catalog items no longer throw (sample props); amber leaked into theme-color, the manifest,
offline.html and the New dialog error text; 961 dead i18n keys deleted; the i18n-lazy test spawned a non-executable `.bin/tsc`
on Windows; the lang-boot marker pointed at a deleted key; coarse-pointer bar targets in ShellFrame, Explorer and Workbench
were 44 high but 27 wide (vendor `min-width: 0` beat the utility); deploy now stages without `.next/cache` (126 of 240 MB),
links `node_modules`, and probes `/shell.json` `version`. Added: `scripts/deploy.mjs`, `scripts/operator-run.sh`, the
v2 section of `DEPLOY.md`, new assertions in `shell-firefox.mjs` and `tools-firefox.mjs`.

### Owner decision memo (the owner decides; nothing here merges to main or deletes `herdview/`)

1. **Parity.** 38 of 46 rows are ok, one is dropped with a reason, seven are todo for environmental or owner reasons listed above.
   Nothing was lost silently, but real-terminal behaviour (`terminal-real`, `-native`, `-pi`) is unproven on this branch.
2. **O2 budget is missed**: first-load JS +23.6 % and page heap +77 % against v1. LCP holds and catalog INP is far better.
3. **O7, the Gateway change (from ticket 11).** The static export is not served by the Gateway as is. It needs a change in
   `src/cloud/static.ts`: map extensionless paths to `.html` and `/machines/<id>` to `/machines/_.html`; add per-document
   sha256 inline-script hashes to the Gateway CSP `script-src`; keep `manifest-src 'self'`. This touches code outside v2 and
   is yours to approve.
4. **Brand.** `public/icon-*.png` and `apple-touch-icon.png` are still v1's amber icons, and the operator login page in
   `server/operator.ts` is amber. Both are brand decisions.
5. **`herdview/` cannot be deleted yet.** v2 imports `herdview/vendor/tavrix`. Deleting v1 would break v2.
6. **The switch, costed (D27), not done.** Six consumers of `herdview/dist` change: root `package.json` (`build:view`, `files`);
   `tsconfig.view.json` and `src/host/view.mjs` (`HERDGATE_VIEW_DIST`, required index.html, manifest, shell.json, sw.js,
   offline.html); `windows/install-cli.mjs` (viewDist and its required files); `scripts/build-release.sh`;
   `herdview/scripts/deploy.mjs` (`swapDist`). v2 needs a Node runtime tree, not a folder of static files: staged `.next`
   about 114 MB (without cache), `public` 1.9 MB, `node_modules/next` 207 MB, against 11 MB for v1's `dist`.
7. **Away notice.** Wire `use-away-summary` into a v2 component, or drop the row with a reason.
8. **Rollback line.** `systemctl --user disable --now herdview-v2-operator.service`. v1 was never stopped; its unit, port and
   share are untouched. Detail in `DEPLOY.md`, section "Herdview v2 beside v1".
9. **Recommendation (yours to take).** Keep both running. Do not switch until the budget misses are addressed (first-load JS is done, see the budget
   table; page heap is left), the Linux todos are closed (real-terminal suites, `sw`, fleet INP, PSS, unit rerun) and you have
   used v2 on a phone at 390 and a desktop at 1440. Then re-run this ticket's gates.

### Open items at the close of the implementation (2026-12-11)

State: all 12 tickets merged, code review and its fixes done, first-load JS under v1 on `/agents`, `/catalog`, `/insights`.
Final run: build and typecheck pass, 31 web suites pass, 1341 of 1380 unit tests pass (34 fail on Windows only: AF_UNIX
sockets, symlink EPERM, POSIX paths, `node.exe` spawn, no native Herdr; names not diffed against an earlier baseline).

**Owner decisions**
- O7 Gateway: `src/cloud/static.ts` (about 100-150 lines plus tests): extensionless paths to `.html`, `/machines/<id>` to
  `/machines/_.html`, per-document script hashes in the CSP `script-src`, keep `manifest-src 'self'`. Unblocks the `cloud` row.
- Brand: `public/icon-*.png`, `apple-touch-icon.png` and the login page in `server/operator.ts` are still v1 amber.
- Switch v1 to v2: not recommended yet (see memo item 6 and 9). `herdview/` stays: v2 imports `herdview/vendor/tavrix`.
- `feedback` row: wire `use-away-summary` into a v2 component, or drop the row with a reason.
- Push: nothing has been pushed.

**Needs another environment**
- Linux plus real Herdr: `terminal-real`, `terminal-native`, `terminal-pi`; rerun `sw` and the unit tests there.
- Second paired host: `fleet`. Real device plus real HTTPS tunnel: `share`. Real device: PWA install and offline reopen.

**Technical, small**
- O2 page heap: `/agents` 4.6 MB against v1 3.3 MB (+39 %); cause not investigated. (2026-12-11: cause found, Chrome full code cache from the install-time precache; see the comment of that date.)
- Nav links no longer prefetch (`prefetch={false}`); first navigation cost on a slow link is not measured. (2026-12-11: measured, about 0.6 s against 0.05 s at 150 ms and 200 KB/s; see the comment of that date.)
- Splitting long functions can reset small state (`SubagentDetail` fold/brief, `DecisionPanel` own, `TerminalView` find query)
  in rare mount/unmount cases.
- Unticked boxes with reasons: ticket 08 diff-proof dirty/changed/full states have no browser assertion; ticket 09 Overview
  and Activity were checked on the fake fixture only, and the D14 skeleton/stale frames have no catching suite.
- Housekeeping: delete `.claude/worktrees/agent-a44a5b3a04c69dbe9` and `npmci.log` by hand once released; the merged
  `ticket/*` and `review-fixes` branches can go.

### 2026-12-11 — brand: TavrixUI tokens replace v1 amber (memo item 4)

Owner decision: use TavrixUI's own `--aui-*` colours. Done for the icons and the operator login page.

**Icons** (`public/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`, same sizes as before).
Redrawn with v1's geometry (prompt chevron `>` plus cursor bar, rounded square of radius 96/512, maskable at 0.776 scale
full bleed). Background: radial gradient from `--aui-surface` `#1c1c1e` to `--aui-page` `#111113`. Chevron: `--aui-blue`
(= `--aui-info`) `#4fb0fe`, 8.06:1 on the page, 7.27:1 on the surface. Cursor: `--aui-primary` (white at 0.9 over the
page = `#e7e7e7`), 15.25:1 on the page. Nothing records icon digests in the repo: `postbuild-shell.mjs` hashes the bytes into
the `shell.json` version at build time, so the next build gets a new version on its own; `sw.js` lists the icons by name only.
The manifest, `offline.html` and `theme-color` were already on `--aui-page` (`test/theme-color.test.ts`).

**Operator login page** (`server/operator.ts`). The inline `<style>` defines the `--aui-*` tokens it reads, with the values
of `src/app/tokens.css`, dark by default and light under `prefers-color-scheme: light` (v1's page was dark only); the rules
use `var(--aui-*)` only. The CSP is unchanged and still valid: inline style is allowed by `style-src 'self'
'unsafe-inline'`, and the page has no script. Added a `:focus-visible` outline in `--aui-focus`. New
`test/operator-brand.test.ts` fails if a copied value drifts from tokens.css, if a rule uses a colour literal, or if a v1 amber
hex comes back.

WCAG contrast (alpha tokens composited over their background):

| Pair | Dark | Light |
|---|---|---|
| `--aui-ink` text on `--aui-surface` (heading, label) | 13.93:1 | 16.56:1 |
| `--aui-muted` text on `--aui-surface` (paragraph) | 8.43:1 | 5.97:1 |
| `--aui-ink` input text on `--aui-page` (input field) | 15.28:1 | 15.63:1 |
| `--aui-on-primary` on `--aui-primary` (button) | 14.79:1 | 16.14:1 |
| input border `--aui-placeholder` against the card (non-text, needs 3:1) | 6.48:1 | 5.32:1 |
| focus ring `--aui-focus` against the card (non-text, needs 3:1) | 3.87:1 | 3.24:1 |

The input border uses `--aui-placeholder`, not `--aui-border-strong`. The vendor text-field uses `--aui-border-strong`,
which is 1.65:1 against the dark card, below WCAG 1.4.11's 3:1 for a control boundary. The card's own border stays
`--aui-border-strong` because it is decoration.

Tests: `npm test` 1384 tests, 1369 pass, 0 fail, 15 skipped; `npm run typecheck` passes. No browser suite was run.
Open: no browser look at the login page yet (only the CSS and tokens were checked), and no install test of the new icons
on a device.
### 2026-12-11 — O7 built: the Gateway serves the static export (owner approved, memo item 3)

Changed: `src/cloud/static.ts`, new `test/static-export.test.ts`. Nothing in `herdview/` or in `herdview_v2/` code.

- **Pretty URLs.** When the exact file is missing, an extensionless path is tried as `<path>.html` (`/insights` →
  `insights.html`, also `/insights/`), and `/machines/<one segment>` as `machines/_.html`. Both candidates are built from
  the already-checked segments and pass the same realpath, dotfile and containment checks. This is on only when the root is a
  Next static export (it holds `_next/`) or `pretty: true` is passed: `src/web` keeps "no alias, no file: a 404" (the
  existing `/admin` test in `test/web-admin.test.ts` asserts exactly that).
- **CSP per document.** An `.html` response gets `script-src 'self'` plus that document's own inline-script sha256 hashes,
  nothing else moves (`manifest-src 'self'` kept, no `'unsafe-inline'`, no host). If the root has `csp-hashes.json`
  (the O9 format, `{ route: hashes }`) it is read and wins; a route missing from it gets the bare policy, and a malformed
  record fails closed. Only `'sha256-<43 base64>='` entries are accepted, so a record cannot loosen the policy. With no
  record the hashes are computed from the document (cached by mtime and size). A document without inline scripts, which
  is every document of `src/web` (asserted by a test) and of v1's built `herdview/dist` (checked read-only against the
  main checkout's dist: `/`, `/offline.html`, `/sw.js`, `/manifest.webmanifest` 200 with the old CSP, `/offline` and
  `/machines/abc` still 404 because it has no `_next/`), gets the old CSP byte for byte.
- **Proof.** `node --test test/static-export.test.ts test/web.test.ts test/web-admin.test.ts`: 35 of 35 pass (9 new tests:
  each mapping, traversal and dotfile refusal through the new candidates, per-document CSP computed and from a record, a
  hostile record, the `src/web` fallback). Against the real export: a scratch script starts `startCloud` with
  `webRoot = herdview_v2/out-next` and fetches `/`, `/insights`, `/machines/abc`, `/machines`, `/agents`, `/catalog`: all 200,
  `text/html`, each CSP equals the base CSP with exactly the hashes of the served body's inline scripts (7 or 8 each);
  `/machines/abc` is byte-identical to `/machines/_.html`; `manifest.webmanifest`, `sw.js`, `lang-boot.js` 200; raw
  `/..%2fpackage.json`, `/machines/abc%2f..%2f..%2f..%2fpackage.json`, `/machines/abc/x`, `/.secret` 404; `/healthz` still
  answers first.

Left open:
- `node scripts/build-export.ts` **fails at this head**: `src/app/herdview/vendor/[...path]/route.ts` (ticket 10, `dynamic =
  "force-dynamic"`) cannot be part of `output: "export"`. The evidence export was built with `src/app/herdview` moved out of
  the tree for the build and put back (the tree is clean). Fix belongs to herdview_v2 (exclude the route from the export
  build, e.g. by a page-extension or a build-time guard); the Gateway would then have no `/herdview/vendor/` source route.
- The export does not write `csp-hashes.json` (only `npm run build`'s postbuild writes `.next/csp-hashes.json`), so the
  Gateway hashes at request time. Writing the record into `out-next/` from `build-export.ts` would make the record path live.
- Every export document carries `style="..."` attributes (one on most pages, 27 on `/design-system`, 11 on `/kit`). The
  Gateway CSP has `style-src 'self'`, so the browser drops them. Not loosened; owner's call (v2's own server sends
  `style-src 'self' 'unsafe-inline'`).
- Unknown paths get the Gateway's plain 404, not `404.html`. Client navigation into `/machines/<id>` asks for RSC files that
  do not exist for that id; Next then falls back to a full load (not verified in a browser).
- The `cloud` row stays `todo`: pairing and cloud terminals through the Gateway in a browser were not run (no browser suite
  on this machine for this job).

### 2026-12-11 — the three real-fixture suites on Linux (`terminal-real`, `terminal-native`, `terminal-pi`)

Written for v2 against its own DOM (`scripts/testids.ts` keys, xterm's own rows, the frozen attach layer's
`data-native-lease`), with nothing taken from v1's suites but the jobs: `test/ui/terminal-real-firefox.mjs`,
`terminal-native-firefox.mjs`, `terminal-pi-firefox.mjs`, three `fixture: "real"` rows in `test/ui/manifest.json`, and
`startRealApp` in `test/helpers.ts` (the `startApp` wiring with `buildCore` over the fixture's sockets, nothing discovered;
the suites point `XDG_*` at the fixture so the adapter's own `herdr` reads never see the user's config).

Run: `cd herdview_v2 && FIREFOX_BIN=/usr/bin/firefox HV_HC_BIN=hc node scripts/verify.mjs --out <dir> --real --only
terminal-real,terminal-native,terminal-pi --concurrency 1`. Linux, Herdr 0.9.5, hc 0.1.21, pi-tui 1.9.0, Firefox 152.0.3.
Three runs in a row, all PASS, each fixture stopped with 0 leftover tabs:

| suite | status | time |
|---|---|---|
| terminal-real | pass | 33 s |
| terminal-native | pass | 12-17 s |
| terminal-pi | pass | 8 s |

What each proves is in the matrix rows. No product bug was found. Findings, each written into its row rather than faked:
- v2 has no rename control for a pane or a tab (`renameLevel` exists in the session; no screen calls it). Not proven.
- v2 draws Herdr's split at 390 px as at 1440 (v1 showed one pane on a phone).
- Pressing the divider takes the focus to it (a focusable separator for the arrow keys), so the leased pane is observed
  after a drag until the user clicks it again.
- Closing the selected pane of a split selects Herdr's focused pane, which can be in another tab (frozen `session.ts`,
  identical to v1); the suite goes back to the tab as a user would.
- Coming back to a hidden tab whose terminal still has the keyboard leases the pane again (frozen `attach.ts`'s
  `visibilitychange` rule, identical to v1; v1's suite asserted the opposite and passed only because its focus had moved).
- Test pacing, not product: BiDi presses keys far faster than a person, and each key into a native pane is an input frame
  plus the acks of its echo. Unpaced, a 40-character line tripped the bridge's 60 msg/s gate (`1008 rate`) and the page
  reconnected as a new device. The suites type at 60 ms a key. Whether a held key's auto-repeat (about 30 a second, so
  about 60 messages a second with acks) can reach the gate on a real device was not measured.

### 2026-12-11 — open items revisited on Linux (branch `hv2/backlog`)

Where each line of "Open items at the close of the implementation" stands now. Every claim is a command run on this
Linux host (Herdr 0.9.5, hc 0.1.21, pi-tui 1.9.0, Firefox 152).

- **Unit tests on Linux:** the 34 "Windows only" failures do not reproduce. The one failure seen on a clean checkout was
  real: `npm test` did not run the Tavrix codegen, so `catalog-docs.test.ts` could not find `.tavrix/docs-url`. Fixed with
  a `pretest` step. `npm test` (after `npm run build`): 1383 pass, 0 fail, 1 skipped. `npm run typecheck`: clean.
- **Browser suites:** `node scripts/verify.mjs --real --concurrency 3`: **35 pass, 0 fail** (31 earlier suites, `away`, and
  the three real ones), `sw` included.
- **O7 Gateway:** done (comment above). The export build was broken at this head by the Catalog's request-time
  vendor route; it is now `route.live.ts`, a page extension only the server build reads (`next.config.ts`), and
  `build-export.ts` writes `out-next/csp-hashes.json`, which the Gateway reads first. Re-checked against the real
  Gateway: all routes 200 with exact per-document hashes, traversal refused.
- **Brand:** done (comment above); login page looked at in Firefox at 390 px.
- **`feedback`:** wired: `AwayNotice` on base `notification-stack`, `away-firefox.mjs` 8/8. Row `ok`.
- **Real-terminal rows:** `terminal-real`, `terminal-native`, `terminal-pi` written for v2 and `ok` (comment above).
- **Housekeeping:** the worktree, `npmci.log` and the `ticket/*` branches are not on this host; nothing to delete here.

Still open:
- **Gateway `style-src`:** export pages carry `style="…"` attributes (toaster, design-system pages) that the Gateway's
  `style-src 'self'` blocks; v2's own server allows `'unsafe-inline'` for styles. Loosening is the owner's call.
- **`cloud` row:** pairing and cloud terminals through the Gateway in a browser are not run.
- **No rename control:** v2 has no screen that renames a pane or a tab (the session code can); `terminal-real` records it.
  *(Closed 2026-12-11: see "rename a pane, tab or space" below.)*
- **Input rate:** unpaced typing from the driver tripped the bridge's 60 msg/s limit (close 1008 "rate"); whether a held
  key on a real device can do the same is not measured.
- **Unchanged:** `fleet` (second host), `share` and PWA install (real device), O2 page heap, prefetch cost, the small
  state-reset cases and the unticked boxes listed above. Switching v1 to v2 is still not recommended (memo item 9).
- **Push:** nothing pushed.

### 2026-12-11 — rename a pane, tab or space (open item "No rename control")

What was missing: the session had `renameLevel` / `renameTerminal`, no screen called them, and v1's job ("Rename
terminal…" in the pane menu, proven by v1's `terminal-real`) had no v2 counterpart. `05-screens.md` §1 does not list
rename as a Workbench job (the nearest is "Open the pane menu; copy; paste"); it is carried here as v1 parity.

- **Built:** `src/components/workbench/RenameDialog.tsx`, on base `dialog` + `text-field` + `button` (nothing from v1's
  UI: no component, class or testid). The field starts on the current name, focused and selected; Enter saves (not
  while an IME composes), Escape and Cancel close with no write; an empty name is refused with the reason; an unchanged
  name closes with no write; a refused write stays in the dialog in the backend's own words (`role=alert`), the typed
  name kept. Opened from the pane menu ("Rename…", disabled without `act`, like Close pane) and from the Explorer's row
  actions for a pane, a tab and a space of a connected Herdr host (the row-actions dialog closes first, the 2f471ce5
  rule). The kit `TabStrip` has no per-tab actions, so tabs and spaces are renamed from the Explorer.
- **Q6:** the frame is not touched: one menu entry and a layer over it. Before/after on this host (hv2/backlog built in
  a scratch worktree vs this branch, the same `workbench-firefox.mjs`): `workbench-{1440,390}-light` and
  `workbench-split-1440-dark` pixel-identical; `workbench-{1440,390}-dark` differ only by the blinking cursor and a
  button's hover shade (≈100 px). `workbench-frame` passes.
- **Copy:** `space.rename`, `rename.{paneTitle,tabTitle,spaceTitle,field,hint,save,empty,refused}` appended to
  `i18n.ts` and `i18n.vi.ts`; reused `pane.rename`, `tab.rename`, `common.cancel`, `common.close`. Testids: new group
  `TESTID.rename` appended to `scripts/testids.ts`.
- **Proof:** new suite `test/ui/rename-firefox.mjs` (manifest `rename`, fake Herdr TUI): 8/8. `terminal-real` renames a
  real Herdr pane (pane menu) and tab (Explorer) and reads both labels back from Herdr's `session.snapshot`; its
  "not proven" note is gone. `FIREFOX_BIN=/usr/bin/firefox HV_HC_BIN=hc node scripts/verify.mjs --real --only
  terminal-real,workbench,workbench-frame,rename --concurrency 1`: 4 pass, 0 fail (first run). `explorer` and
  `workbench-chat` re-run after the Explorer change: pass. `npm test` 1383 pass, 0 fail; `npm run typecheck` clean.
- **Not done:** the hc-terminal rename path (`terminal.label`) is wired through the same dialog but not driven in a
  browser; renaming from the tab strip itself (no per-tab menu in the kit); rename is not added to `05-screens.md`.
### 2026-12-11 — `cloud` and `fleet` rows: the browser suites through the Gateway's export

New: `herdview_v2/test/ui/cloud-firefox.mjs`, `fleet-firefox.mjs`, two manifest rows, and an `export` build lane in
`test/ui/manifest.json` (`next build` with `HERDVIEW_V2_EXPORT=1`, then `scripts/build-export.ts --no-build` for lang-boot
and `csp-hashes.json`), so verify builds the export each suite loads. Only the jobs came from v1's suites; selectors are
`scripts/testids.ts` and v2's own DOM.

Run: `cd herdview_v2 && FIREFOX_BIN=/usr/bin/firefox node scripts/verify.mjs --out <dir> --only cloud,fleet --concurrency 1`
(Linux, Firefox 152): `cloud` pass 13 s, `fleet` pass 12 s; again after cherry-picking the owner's 7a7918f3
(`style-src-attr 'unsafe-inline'` for an export root): `cloud` pass 12 s, `fleet` pass 11 s, report
`sha256:452b2595bf02fe386a4713c2da9e8803ca97d82c4dfbcbb4dd296de294edac92`.

- **cloud.** The page is loaded from the real Gateway (`startCloud`, `webRoot` = `out-next`), and the suite checks that
  the response carries the Gateway's CSP. Pairing goes through the connection dialog against a loopback Gate. The host is
  a real `HerdGateAgent` whose room was created from a join code the owner approved, with the real `HerdviewCore` over a
  fake hc behind it. The dialog steps are: owner token, Load hosts, Read and act, Remember, Pair device. The owner token
  is found in no text, field or storage. After pairing, the machine shows as connected on Machines and as `Synthetic TUI ·
  Interactive` in the status bar. The Workbench attaches the host's terminal through the Gate. Pushed bytes are drawn,
  and `echo hi` typed in the page reaches the backend once and in order. A 390 tab boots the remembered device and
  attaches the terminal again.
- **fleet.** Both hosts are real. The local host is the real v2 bridge (`server/bridge.ts`) on its own port, with the
  Gateway's origin as its dev origin and its address set in the dialog's Local Bridge form (the Gateway has no `/ws`).
  The second host is paired for real on the Gate. Real pairing works offline, so the two-`startApp` fallback was not
  used. Results:
  - Both hosts are online at once (2/2).
  - One Agents board shows 3 + 2 cards, and each card names its host.
  - The waiting count is the sum (2) in the stat card and in the status bar.
  - The host switch narrows the board to one host and back.
  - A card's Open moves the Workbench to that card's host and attaches there, with no new local session.
  - The card writes `#host=<fp>&pane=hc%3A<key>`, and the fingerprint matches the one the suite computes from the
    device id.
  - Both hosts hold a pane with the key `shared`. A link for it opens the pane only on the host it names, and again after
    a fresh load.

**Bug found and fixed (v2):** `src/lib/client/notify.ts` never got a toast sink (v1's `App.tsx` called
`setToastSink`; nothing in v2 did). Every `notifyOk` and `notifyError` was a no-op: "Paired …", a failed pair, a failed
health check, explorer and device-store failures. `src/ui/fleet/AppShell.tsx` now sets the sink to the kit toast. The
`cloud` suite fails if the "Paired" toast does not show.

**Gateway CSP, measured.** Before 7a7918f3, one `cloud` run logged 34 `style-src 'self'` violations:
- 2 style-src-attr: the toaster's `style="…;position:fixed;bottom:24px;right:24px"`, one per document load. Measured
  per document from the Gateway: 1 on `/`, `/agents`, `/machines`, `/insights`, `/catalog`, `/machines/abc`; 11 on
  `/kit`; 27 on `/design-system`, matching the `style="` attributes in each file.
- 32 style-src-elem: xterm's DOM renderer adds three `<style>` sheets per terminal, and each rewrite is blocked again.

What this breaks on screen:
- Toaster: it loses `position:fixed`, so a toast is drawn in the page flow at the top-left and pushes the whole shell
  down 64 px while it shows (`12-shots/cloud-toast-1440.png`).
- xterm: none of its sheets applies, so ANSI colour falls back to plain ink (red measured as the plain colour), the
  block cursor has no fill, and the theme's foreground and scrollbar colours are lost (`cloud-terminal-1440.png`). Text
  and row height still render.
- Allowing only `style-src-attr` fixes the toaster but not xterm, because xterm's sheets are `<style>` elements. Unless
  the elements are also allowed, or xterm is given its sheets another way, the 32 elem violations and the missing colour
  and cursor stay.
- The suite ties each effect to its block (toaster fixed exactly when no attr block, xterm's sheets apply exactly when no
  elem block), so it holds before and after a CSP change. It asserts zero attr violations once the Gateway's CSP carries
  `style-src-attr 'unsafe-inline'`.
- **With 7a7918f3 (cherry-picked):** 32 violations, all of them style-src-elem; style-src-attr is 0. The toast now floats
  bottom-right (top 813, right 25 at 1440x900), and the shell no longer moves. xterm is unchanged: 3 of 3 sheets
  blocked, no ANSI colour, no cursor fill. Zero violations is not reachable on the Workbench while `<style>` elements stay
  blocked, so the suite asserts zero style-src-attr, not zero overall. The pages measured as 0 (`/kit`, `/design-system`,
  `/catalog`, `/machines`) have no terminal. `12-shots/cloud-toast-1440.png` shows the state after the change.

Also seen, not fixed:
- The Gateway page still dials `ws://<gateway>/ws` for the local host (4-5 refused connections per run).
- At 390 with a classic scrollbar, the Agents content is 4 px wider than its scroller (382/378), so a horizontal
  scrollbar shows. The document itself does not scroll sideways.
- Headless tabs opened in the background are not painted: transitions and the stat cards' rolling digits stop mid-way.
  The suites bring the tab to the front before a shot, because the Gateway's CSP also blocks the harness's usual injected
  "no transitions" `<style>`.

Tests: herdview_v2 `npm run build`, `npm run typecheck` clean, `npm test` 1384 tests, 1383 pass, 0 fail, 1 skipped; root
`node --test test/static-export.test.ts test/web.test.ts test/web-admin.test.ts` 35 of 35 with 7a7918f3. Nothing pushed.

### 2026-12-11 — O2 page heap and prefetch cost measured (Linux, Chrome 150)

Setup: v1 `vite build` served by `herdview/test/perf/serve-build.mjs` on 17474, v2 `npm run build` served by
`server/main.ts` on 17475, both `HERDVIEW_BACKENDS=""` (the fixture the budget table used). One measurement at a time;
the host was shared (load average 4-18 during the runs).

**Heap, re-measured the old way** (`scripts/budget.mjs`, median of 7 cold-profile loads in one Chrome):

| Page | heap median (MB) | first run (MB) | spread of runs 2-7 |
|---|---|---|---|
| v1 `/` | 3.28 | 3.31 | 3.28-3.28 |
| v1 `/#/agents` | 3.33 | 3.37 | 3.33-3.34 |
| v2 `/agents` | 4.62 | 3.65 | 4.62-4.62 |
| v2 `/insights` | 4.55 | 3.61 | 4.55-4.55 |
| v2 `/catalog` | 6.20 | 5.08 | 6.17-6.20 |
| v2 `/` | 4.59 | 3.51 | 4.59-4.59 |

The Windows numbers reproduce (4.6 vs 3.3). Heap is not noisy: runs 2-7 agree within 0.03 MB in every row, and the
same holds on a second session of 7. The one pattern is that v2's first run is about 1 MB lower than every later run;
v1 has no such step.

**Cause.** V8 heap snapshots (`scripts/heap-snapshot.mjs`, `--warm 1` for a repeat visit) of v2 `/agents`, first visit
against repeat visit: +1.0 MB, all of it compiled code (`BytecodeArray` 1,437 -> 4,908 objects, +508 KB; `ScopeInfo`
+161 KB; constant pools +114 KB; feedback metadata +86 KB; boilerplates +73 KB). Strings, objects and DOM do not move.
On a repeat visit V8 holds bytecode for about 3,500 more functions than the page ran.
- Not the service worker serving the files: with the worker bypassed (`Network.setBypassServiceWorker`) a repeat visit
  stays at 3.60-3.62 MB.
- It is what the worker precaches during `install`. With `.next/shell/shell.json` edited to list no `.js`, so the chunks
  are cached at run time by `asset()` and not at install, repeat visits stay at 3.62-3.63 MB (3 sessions of 9 loads).
  Chrome compiles every function of a classic script that a service worker stores in Cache Storage during `install`
  and keeps that full code cache. Later loads served from that cache deserialize all of it.
- v1 precaches its chunks the same way (`/assets/index-*.js` is in its `shell.json`) and gets no step. Its chunks are
  ES modules; Turbopack's are classic scripts. That is the likely reason (not checked further).
- Ruled out as the cause: both i18n languages loaded or dictionaries loaded twice (strings are 311 KB in v2 against
  348 KB in v1), the Tavrix docs index, React dev mode (the build is production), the explorer and fleet stores.
  No retained object group differs by more than 81 KB (the minified React fiber class, 797 nodes, against 76 KB for
  v1's).

**What the full code cache buys** (`/agents`, repeat visits, median of loads 2-9, 3 alternating sessions each):

| | heap | ScriptDuration | LCP |
|---|---|---|---|
| chunks precached at install (as shipped) | 4.61 MB | 65-72 ms | 240-304 ms |
| chunks cached at run time only | 3.63 MB | 122-141 ms | 308-364 ms |

An earlier pair taken at load average 15-18 had the same direction (215-254 against 452-520 ms of script).

**Verdict: no v2 defect, no code change.** The 1 MB is Chrome's code cache, bought with the offline precache, and it
halves script time on every repeat visit. Moving the JS precache out of `install` would meet the heap number and cost
about 60 ms of script and 60 ms of LCP on each repeat visit. It would also change the worker's offline promise. On a
first visit, with no code cache, v2 is 3.65 MB against v1's 3.33-3.37 MB on the same view (+0.3 MB, +8-10 %). That gap
is the base: no object group stands out, and it is spread over code, maps and Blink style data (v2 has *less* external
string and CSS rule data than v1). O2 for heap: missed on repeat visits by design, near v1 on a first visit. Owner's call
whether the budget is read as the first-visit number.

**Prefetch** (`scripts/slow-proxy.mjs` in front of v2: 150 ms per request, body paced to 200 KB/s; `scripts/nav-cost.mjs`:
fresh profile per sample, open `/agents`, wait for the screen and 3 s, close the first-visit guide dialog, click the nav
link, time click -> target screen's testid in the DOM). The `prefetch={true}` build is this tree with `prefetch={false}`
removed from `ShellHeader` and `ShellMenu`, built and measured, then reverted. Median of 5 (min-max), service worker
blocked (`--block /sw.js`):

| Target | prefetch off (shipped) | prefetch on |
|---|---|---|
| `/insights` | 586 ms (557-600), 6 requests, 26 KB | 77 ms (49-96), 2 requests, 0 KB |
| `/machines` | 639 ms (575-727), 7 requests, 32 KB | 85 ms (58-175) |
| `/catalog` | 623 ms (600-752), 6 requests, 48 KB | 74 ms (30-103) |
| `/w` | 669 ms (613-688), 7 requests, 42 KB | 45 ms (26-99) |
| wire bytes before the click (first load + prefetch) | 458 KB | 609 KB (+151 KB, +33 %) |

With the service worker on (3 runs each), the numbers are about the same: off 529-702 ms, on 40-68 ms. Its install
precache does not finish within 3 s at 200 KB/s, and flight (RSC) requests always go to the network. Unthrottled
(localhost, 3 runs): off 80-89 ms, on 29-44 ms. Noise: the slow-link runs have a 10-25 % spread inside a target and the
medians repeat between the runs with and without the worker. The link dominates, so host load matters little here.

Not changed. Prefetch makes the first move to another view about 0.55 s faster on a slow link and costs +151 KB on
every first load, which is the first-load JS line O2 gates (it was turned off to get under v1's 324 KB). Option for the
owner: prefetch on hover or intent instead of on viewport, which keeps the first load small. Not built here.

Added: `scripts/heap-snapshot.mjs`, `scripts/slow-proxy.mjs`, `scripts/nav-cost.mjs`. `scripts/budget.mjs` passes
`--password-store=basic` to Chrome. Without it, a Linux desktop session waits 25 s on the keyring (the D-Bus timeout)
before the first request and `Page.navigate` times out. It also reports `heapFirstMB`. `npm test` 1383 pass, 0 fail,
1 skipped; `npm run typecheck` clean. No `src/` change, so no browser suite was rerun.
### 2026-12-11 — the small state resets, the unticked boxes, and a verifier hole (branch `hv2/backlog`)

Closes two "Technical, small" open items. Linux, Herdr 0.9.5, hc 0.1.21, Firefox 152. Every suite named below was run
with `cd herdview_v2 && FIREFOX_BIN=/usr/bin/firefox HV_HC_BIN=hc node scripts/verify.mjs --out <dir> --only <suites>
--concurrency 1` (plus `--real` for the real ones).

**Verifier hole, found first and fixed (`test/helpers.ts`).** Next, loaded in the suite's own process by `createApp`,
installs `uncaughtException` and `unhandledRejection` listeners that log the error and keep the process alive. A suite's
failed top-level `assert` is exactly that error, so the suite printed the failure, closed its browser in `finally` and
exited 0, and `verify.mjs` reported **pass**. Seen first when the new assertions below failed on the unfixed code and
the report still said pass. `startApp` and `startRealApp` now add listeners that set `process.exitCode = 1`. Every
browser-suite "pass" recorded before this commit is therefore unproven. A full fake run after the fix
(`verify.mjs --concurrency 1`, all 32 fake suites): 30 pass, 2 fail, both failures pre-existing and hidden by the hole:
- `shell-contrast`: four `SPAN "0"` at 10 px in the shell frame, at 1440 in dark and light (below the 11 px floor).
  Not touched here.
- `workbench-frame`: needs v1's `herdview/dist` built (it compares v1 and v2 side by side), and this worktree has none.
  Environment, not a product failure.

**The state resets: each cause, fix and test.** Each test failed on the unfixed code (the failure printed below) and
passes with the fix.
- `TerminalView` find query. The split (73c91f04) moved `query` into `FindBar`, which mounts only while the bar is
  open (and not while the hello has no stream ids). Closing the bar with Escape or × and opening it again with Mod+F
  lost the query. Fix: `query` lives in `useFindToggle` (TerminalView), and the bar takes it as props. Test: `workbench`
  types "needle", Escape, Mod+F, and asserts the field still says "needle" (unfixed: `'' !== 'needle'`).
- `SubagentDetail` fold and brief. The split (ff44fa95) moved `fold` into `DetailFolds`, which mounts only while
  the worker has a request, and `brief` into `SendForm`, which mounts only while `send` is allowed (status idle or
  done, act scope). Between two requests, while a worker is busy with no request, both unmounted: the fold went back
  to Evidence and the typed brief was lost. Fix: both are `SubagentDetail` state passed down. Test: `s4-agents` step 5b
  opens Handoffs and types a brief, then the fake `agents.list` turns the worker `working` with `request: null` and back
  (the 5 s poll), and asserts both survive (unfixed: `{ brief: '', handoffsOpen: false }`).
- `DecisionPanel` own answer. The split (ff44fa95) moved `own` into `DecisionCard`. The real case is wider than the
  split: an hc resync (`events_lost`) empties the inbox for a moment, so `InboxBody` draws an empty state and the whole
  `DecisionPanel` unmounts, not only the card. Pre-split, `own` lived in the panel and was lost the same way. Fix: `own`
  lives in `AgentsScreen`, which stays mounted. Test: `decision-card` types an own answer, the fake hc's pane stops
  waiting and starts again, each time with `events_lost`, and asserts the text survives and nothing was sent (unfixed:
  `'' !== 'my own answer'`).

**Boxes.**
- Ticket 08, diff proof: the box was already ticked, with "only the head path has a browser assertion". `evidence`
  now asserts each state. Head: the pinned base and candidate are named, with no dirt and no cut said. Dirty: the
  report's `tree.dirtyAtEnd` is said (`agents-diff-dirty`) and the range is still drawn. Full: all 204 lines of a long
  patch are drawn in order, and the host's cut is said (`agents-diff-truncated`). Changed: the host answers for
  another pair, which is refused as an alert with no patch drawn. Testids appended: `agents.diffDirty`, `diffTruncated`,
  `diffLines`. Shot `08-shots/evidence-dirty-full-1440-dark.png`. `evidence`: pass.
- Ticket 09, Overview and Activity on a real fleet: **ticked**. New `insights-real` (`fixture: "real"`) runs over the
  `--real` fixture. It creates two Herdr panes and reports one `blocked` and one `working` with `herdr pane
  report-agent`. Overview's panes, needs-you and running equal what the Herdr and hc sockets hold. Activity lists one
  row per real pane id with its lane. Both follow a pane Herdr closes, without a reload. `insights-real`: pass, twice.
  **Product bug found and fixed on the way:** Herdr 0.9.5 pushes session events with an underscore (`pane_closed`,
  `workspace_created`, `layout_updated`), not the dotted names it is subscribed by. Neither the session's
  `STRUCTURAL.tui` nor the adapter's own `pane.created`/`pane.closed` check matched them, so **no change made outside
  the page re-listed the inventory**: a pane an agent or the TUI opened or closed stayed as it was until something
  else refreshed. v1's `session.ts` has the same regex, so v1 is most likely affected too (not checked). Fix:
  `adapter/tui-backend.ts` `dottedEventType`, with a unit test in `tui-backend.test.ts` using the line Herdr really
  sent. Re-run after the fix: `terminal-real`, `terminal-native`, `terminal-pi`, `insights-real` all pass
  (`terminal-native` failed once at load average about 7 and passed on its rerun and in the next full real run).
  `Stat` now carries `data-value`: the base card draws the number twice (visible and for screen readers), so its
  text reads "22" for 2.
- Ticket 09, D14: **not ticked**. `insights-screen` now catches each frame. The skeleton holds while the snapshot is
  held back. Live data replaces it. Losing the connection (the bridge cutting every reconnect) keeps the confirmed
  count under the `insights-stale` banner. The banner leaves when the connection is back. Not built: "the cached fleet"
  *before* live data on a fresh load. Nothing persists the Insights fleet, so a reload with no connection is a
  skeleton (spec story 14).
  Shot `09-shots/insights-stale-1440-dark.png`.

Tests: `npm test` 1385 tests, 1384 pass, 0 fail, 1 skipped. `npm run typecheck` passes. Regenerated pre-existing PNGs
were restored; only the four new shots are added.

Left open:
- `shell-contrast` 10 px "0" spans and the `workbench-frame` v1 build (above).
- On an `events_lost` resync the inbox drops every row for a moment (the cause of the decision-card reset). The text now
  survives, but the empty flash is still there.
- A WebSocket that never opens (Firefox holds a refused connection) ends in the transport's hello timeout, which is final
  `offline` with no retry. The page then needs a reload. Seen while writing the D14 test; not changed.
- D14's cached fleet on a fresh load (above). The O2 heap and the prefetch cost are unchanged.

### 2026-12-11 — closing run on Linux after every open-item branch merged (`hv2/backlog` at `e6c0dfe2`)

The verifier hole found above (a failed top-level assertion exited 0) means every earlier "pass" is re-proven only by
this run. Two things it exposed were fixed first: the `export` build lane cleared `.next` (`next build` for the export
does so even with distDir `out-next`), so verify now builds in the manifest's order with `export` before `web`; and
`shell-contrast` caught the Agents filter's count badge at 10px (base `.ui-segc` sm), now 11px.

- `node scripts/verify.mjs --real --concurrency 3`: **40 pass, 0 fail** (fake, export and the five real-fixture suites),
  report `sha256:f00a430306d6b129b67d65c80835f1aa4714cb3537ad8ada183d340d8de561e5`.
- `npm test`: 1384 pass, 0 fail, 1 skipped. `npm run typecheck`: clean. Root
  `node --test test/static-export.test.ts test/web.test.ts test/web-admin.test.ts`: 35 pass.
- Owner-approved this session: acks gathered in `session.ts` (Q6-frozen file; `input-rate` suite: 320/320 keys at
  ~35–40 Hz, ~80 acks instead of ~280), and `style-src-attr 'unsafe-inline'` for the export's documents only.

Still open, each needing a decision or a device:
- **xterm under the Gateway's CSP:** xterm's three run-time `<style>` sheets are blocked by `style-src 'self'` (no ANSI
  colour, no cursor fill through the Gateway). xterm has no nonce option and its sheets change, so no hash fits. The
  choices are `style-src-elem 'unsafe-inline'` on export documents (what v2's own server already allows) or accepting it.
  A script that mirrors inline `<style>` into adopted sheets was considered and rejected: it is that loosening, hidden.
- **O2 heap:** read the budget as first visit (v2 3.65 MB vs v1 3.33 MB) or repeat visit (+1.3 MB, the price of Chrome's
  install-time code cache, which halves repeat-visit script time).
- **Prefetch:** off saves 151 KB per first load; on saves ~0.55 s on the first move between views on a slow link.
- **`share`:** PWA install and the app behind a real HTTPS tunnel need a real device.
- **v1:** Herdr's underscored event names (`pane_closed` …) are likely missed by v1's same regex; v1 is not edited in
  this batch (D1).
- Minor: the inbox flashes empty on an `events_lost` resync; a WebSocket that never opens ends `offline` without retry;
  D14's cached fleet on a fresh load is not built; Agents content is 4 px wider than its scroller at 390 with a classic
  scrollbar; a Gateway-served page still dials `ws://<gateway>/ws` for the local host.

### 2026-12-11 — D14's cached fleet on a fresh load, built

The open item "D14's cached fleet on a fresh load is not built" is closed; ticket 09's D14 box is ticked.

- **What is kept:** the last fleet a host confirmed live, in the pref `insights.fleetCache` (`src/lib/client/insights-cache.ts`,
  pure; `src/ui/insights/use-fleet-cache.ts` reads and writes): the five counters plus panes/machines, and per pane only its
  name, lane and agent/host chip. No task line (the agent's own message), no ask, no pane key, no terminal text, no token.
  Bounded: 50 rows, 80 characters a name, 16 000 characters in all (larger is not written). The stamp is renewed every 30 s
  while live, so the age says when it was last confirmed. It is listed in `CACHE_PREF_KEYS`, so Settings' "clear cached
  data" clears it.
- **Where it may live:** written only where Insights notes are saved (consent on and a window known not to be shared). With
  "Save notes on this device" off nothing is written, the stored cache is removed and never drawn; a window known to be
  shared never draws it. A window not known yet, or unreadable for want of a network, may draw it: nothing is written there.
- **On screen:** read once as the screen mounts, so its first frame already has it. Overview draws the cached counters,
  Activity the cached pane rows (`data-cached`), under the banner `insights-stale` (`data-cached`): a `Cached` badge and
  "Cached on this device, last confirmed 5 min ago. Not live: waiting for a host to confirm." (VI in the same commit).
  The first confirmed snapshot replaces it. With no connection (`?offline`) it stays. Shot `09-shots/insights-cached-1440-dark.png`.
- **Proof:** `insights-screen` now also loads once live, ages the stored cache to five minutes, gives the host a second pane,
  and reloads with the snapshot held (a `wait: "none"` navigation, added to `firefox.mjs`, and a MutationObserver installed
  before the screen mounts): the first screen frame holds the cached count 1 and "5 min ago", no `insights-skeleton` ever
  enters the DOM, the Activity tab shows the cached row; on release live data (2 panes) replaces it and is persisted;
  `?offline` stays on 2 under the banner with no skeleton; with notes storage off the key is removed and a live visit
  writes nothing. With the cache drawing disabled the suite fails ("DOM timeout: the cached fleet").
  `FIREFOX_BIN=/usr/bin/firefox node scripts/verify.mjs --out <dir> --only insights-screen,insights-notes,insights-trends --concurrency 1`:
  **3 pass**. `npm test`: 1389 pass, 0 fail, 1 skipped (new `test/insights-cache.test.ts`). `npm run typecheck`: clean.
- Left as it was: the ViewMount boundary's copy-free skeleton still precedes the screen (O8, before the language is in
  memory); the Notes, Trends, Milestones and Lab tabs read their own sources and are not cached; time split, recap and
  events are this page's own watch and are not cached either.
### 2026-12-11 — the two Minor items from the `cloud` and `fleet` rows (branch `hv2/backlog`)

Linux, Firefox 152.

**Agents 4 px wider than its scroller at 390 with a classic scrollbar.** Reproduced in `fleet` only once the browser
draws classic scrollbars (`firefox({ classicScrollbars: true })` writes `ui.useOverlayScrollbars = 0` and
`widget.gtk.overlay-scrollbars.enabled = false` to the profile; headless GTK draws overlay ones, which take no room).
`shell-content` was 382 inside and 378 wide. The cause was the inbox toolbar's search field, not a fixed width, `100vw`
or a grid track. Its `min-w-40` never applied, because the kit's own `.ui-tfc { min-width: 0 }` wins over the utility
(computed min-width 0px). With two hosts the toolbar's second line holds the host switch, and the field was squeezed
beside it to 3 px. Its box (20 px, the input's padding) then poked out past the row. Without a scrollbar, the
view's 12 px right padding hid it. The field was unusable at 390 in any case.
- Fix: `AgentsScreen.tsx` gives the field `flex-[1_1_10rem]`, so it wraps onto a line of its own when 10rem does not fit.
  The page is the same in the v2 server and the Gateway export.
- Test: `fleet` (e) runs its browser with classic scrollbars. It asserts that the 390 board is taller than the phone,
  so the gutter is real, and that no scroller in the shell content is wider inside than it is (`sidewaysScrollers` in
  `agents-harness.mjs`). The kit's segmented-control track is left out because it scrolls sideways by design. This
  failed on the unfixed code (`scrollWidth 382/383, clientWidth 378`, widest box `ui-tfc__box 20px`) and passes with
  the fix.

**A page served by the Gateway dialled `ws://<gateway>/ws`.** `bootFleet` always passed `defaultUrl()` (the page's own
origin + `/ws`) as the local bridge. The Gateway serves no `/ws`, so each load ended in refused connections.
- Rule: the build knows which one it is. `next.config.ts` inlines `NEXT_PUBLIC_HV_GATEWAY = "1"` only with
  `HERDVIEW_V2_EXPORT=1`. On that build, `fleet-boot.ts` (`GATEWAY_BUILD`) starts the fleet with `localUrl: null`, and
  `Hosts.start` dials no local bridge.
- The Local Bridge form still connects the local host by hand (`hosts.local.connect`). A retry of the local host
  reopens the address the user last gave. With no address yet, the retry returns false and dials nothing.
- The v2 server build is unchanged: the variable is empty there, so it boots with `defaultUrl()` and retries as before.
  The local retry now passes the test-only `localOpener` too.
- Tests:
  - `cloud` asserts zero console lines naming a `ws(s)://…/ws` across the desktop and the 390 tab (0 now; 4–5
    before).
  - `fleet` no longer filters out refused default-bridge lines and asserts no page error beyond the CSP style blocks.
  - Unit test in `hosts.test.ts`: `localUrl: null` boots the saved hosts but not the local bridge, and a retry
    reopens the address given by hand.

Run: `FIREFOX_BIN=/usr/bin/firefox node scripts/verify.mjs --only s4-agents,cloud,fleet,s6-machines,shell
--concurrency 1`: 5 pass, 0 fail, report `sha256:939da1ad98eeec52299e80b27eec7f360a545ab90897783f262eb9fd8b223859`.
`fleet` also passed 4 more times standalone. `npm test` 1386 tests, 1385 pass, 0 fail, 1 skipped. `npm run typecheck`
clean. Regenerated PNGs were restored.

Not changed: `s4-agents` (one host) shows no host switch, so its toolbar never squeezed the field and it keeps overlay
scrollbars. The new check sits in `fleet`, where the bug was seen.
### 2026-12-11 — the two minor connection defects: the inbox's empty flash and a socket that never opens

- **The Agents inbox flashed empty on an hc `events_lost` resync.** Cause: not the session. `session.ts` keeps
  `terminals` through the resync and only flips `inventory.hc` to `stale` (uncertain) until the immediate re-read lands.
  `buildRoster` opens only `current` rows and re-checks only *blocked* rows of a `revalidating` source, so under `stale`
  no row was openable or re-checking, and `useBoardRows` dropped every one: the board read "no agents" until
  `terminal.list` answered (an ordinary structural event did the same to the running and done rows). Fix, in the screen
  layer only: `heldWhileRechecking` (`components/agents/agents-model.ts`) keeps a row of the last confirmed snapshot as
  re-checking while its source is `revalidating`, or `stale` with the connection still online, and not on an Offline
  machine. A held row is never openable or counted as waiting, keeps its lane (the clock's confirmed state), is on the
  board only if it was an agent row before, and a handled wait stays hidden. The row now carries `data-rechecking` and the
  word "Rechecking". A lost connection is still the offline state, not a held list. `session.ts`/`roster.ts` unchanged.
- **A WebSocket that never opened ended `offline` with no retry.** Cause: `transport.ts`'s hello deadline treated every
  timeout as a refusal (`refused`, final `offline`, close 4001), including a socket still `CONNECTING` (Firefox holds a
  refused connection pending). Fix: a timeout on a socket that never opened drops it and takes the same reconnect
  backoff as a closed socket (`reconnecting`, 1 s, 2 s, … 30 s). Each attempt already waits the 10 s deadline, so it is
  no tight loop. A socket that opened and got no adapter hello is still final `offline`, as before.
- Tests: `bridge-transport.test.ts` (a never-opened socket is retried on the backoff, a late `open` of the abandoned one
  cannot take over), `agents-model.test.ts` (`heldWhileRechecking`). `decision-card` now samples the inbox on every DOM
  change and frame across an `events_lost` resync whose `terminal.list` is held back 1.5 s: never zero rows or the empty
  state, all three rows marked re-checking meanwhile, the mark cleared after. `s6d-connection` step 6: a TCP front that
  accepts and never answers the upgrade, then answers. The page is never `offline`, dials again after the deadline
  (2–3 attempts in 12 s), and is online by itself. Both assertions fail on the previous code (93 empty samples;
  `reconnecting,offline`).
- Runs: `decision-card`, `s6d-connection`, `s4-agents`, `roster`, `away`, `shell-contrast`, `explorer`, `evidence`, `fleet`
  (export) pass. `shell` failed once at load average ~8 (overlay focus and the status-bar probe, nothing in this
  change) and passed alone on its rerun. `npm test` 1386 pass, 0 fail, 1 skipped. `npm run typecheck` is clean.
  Regenerated PNGs were restored.

Still open from the minor list: D14's cached fleet on a fresh load, the 4 px Agents overflow at 390, and the Gateway page
dialling `ws://<gateway>/ws`.

### 2026-12-11 — owner decisions on the closing list, and the minor items done

Owner's answers: (2) O2 heap is read as the **first visit**, close to v1; (3) **prefetch on**; the small items done.

- **(2) and (3) pull against each other**, measured on `/agents` (Chrome 150, median of 7): prefetch-on-sight gives
  4.09 MB first-visit heap and 414 KB gzip JS; with no prefetch 3.65 MB / 293 KB; v1 3.33 MB. So prefetch is **on
  intent** (`a461b2fb`): a nav link prefetches its view when the pointer or the focus reaches it, and opening the phone
  menu prefetches the views in it. Result: 3.69 MB / 297 KB on first visit. Slow link (150 ms, 200 KB/s, no SW), first
  move `/agents` → `/insights`: 593 ms without hover, 564 ms after a 250 ms hover, 294 ms after 600 ms, against 77 ms for
  prefetch-on-sight (`scripts/nav-cost.mjs --hover`). If the owner prefers the fastest first move over the heap, drop
  `prefetch={false}` and the intent handlers in `ShellHeader.tsx`.
- **Done:** v1's underscored Herdr events (`a5576cee`, D1 exception asked for by the owner; v1 `npm test` 1375 pass,
  v1 `terminal-real`/`terminal-native` pass); the inbox keeps its rows, marked re-checking, through an hc resync; a socket
  that never opens is retried with backoff; D14's cached fleet on a fresh load (ticket 09 box ticked); Agents fits at
  390 with a classic scrollbar; the Gateway build dials no local `/ws` by itself.
- **Closing run** (`hv2/backlog` at `73b6fe72`): `verify.mjs --real --concurrency 3` 40 pass, 0 fail, report
  `sha256:d9a3495975559b58e3258aad1d897edc2d6b66f3ff933fda0eb47f4323452e55`; v2 `npm test` 1392 pass (one run right after
  that verify showed 1 failure that five idle re-runs did not reproduce — a timing-sensitive unit test under load,
  not identified); typecheck clean; v1 `npm test` 1375 pass; root Gateway tests 35 pass.
- **Still open:** xterm's run-time `<style>` sheets under the Gateway's CSP (owner to choose `style-src-elem
  'unsafe-inline'` for export documents or accept it); `share` on a real device; the local-bridge address typed into the
  form is not kept across a reload.

### 2026-12-11 — inline styles allowed on the export's documents (owner decision)

The Gateway's CSP for a static-export root's HTML documents now reads `style-src 'self'; style-src-elem 'self'
'unsafe-inline'; style-src-attr 'unsafe-inline'`, the level herdview's own servers already run at (`style-src 'self'
'unsafe-inline'`). Reason: xterm draws its theme, ANSI colours, cursor and cell sizes through `<style>` elements it
creates and rewrites at run time; it has no nonce option and the content changes, so no hash fits. Unchanged:
`script-src` (self plus per-document hashes), `default-src`/`img-src`/`connect-src`, and `src/web`'s exact base policy;
so injected CSS can neither run code nor load from another origin. Root `node --test test/static-export.test.ts
test/web.test.ts test/web-admin.test.ts`: 35 pass. `verify.mjs --only cloud,fleet`: pass; `cloud` now asserts 0 CSP
violations, all three xterm sheets carrying rules, ANSI red drawn in colour (`rgb(255, 123, 112)` against the plain
`rgb(228, 220, 207)`) and a filled cursor, through the real Gateway. Shots `cloud-terminal-{1440,390}` retaken.

### 2026-12-11 — fleet INP measured on v2 (Linux, Chrome, 4×250, 27/27 gates)

`herdview_v2/test/perf/fleet-inp.mjs` was a byte copy of v1's lane, pointed at v1's DOM (`s5-tree`, `x4-machine-row`,
"Filter panes", "Primary view"), none of which v2 has. Rewritten for v2's DOM through `scripts/testids.ts`: four hosts ×
250 synthetic TUI panes behind one loopback Gate, the page loaded from the Gateway's own export (`out-next`), the
interactions (a) one character into the Agents search, (b) a lane button, (c) a pane row in the Explorer, (d) a view
switch through a real nav link, both directions. A sample is the largest `PerformanceEventTiming` duration among the
entries of one `interactionId`; a gesture with no entry is recorded 16 ms and counted apart, never as a fast input.
`--fleet 4x250 --samples 30 --sessions 3`, loadavg 0.75–1.39, Chrome `--password-store=basic`; raw `/tmp/hv2-inp-4x250/`.
Re-run at 18:31 on the committed file, after a one-line debug removal: 27/27, every p75 within 8 ms of the table
(lane 104, the rest identical); raw `/tmp/hv2-inp-4x250-final/`.

| Interaction | p50 / p75 / p95 (ms) | max | n | > 200 ms | v1 p75 (same lane, `/tmp/hv1-inp-4x250`) | budget p75 ≤ 200 ms |
|---|---|---|---|---|---|---|
| type 1 char (Agents search) | 40 / 48 / 56 | 104 | 90 | 0 | 72 | PASS |
| click a lane (Agents board) | 48 / 112 / 120 | 128 | 90 | 0 | — | PASS |
| click a pane row (Explorer) | 48 / 56 / 64 | 136 | 90 | 0 | 192 | PASS |
| Agents → Machines | 80 / 88 / 88 | 96 | 45 | 0 | 128 | PASS |
| Machines → Agents | 56 / 64 / 64 | 88 | 45 | 0 | **616 (missed)** | PASS |

Every interaction is under the budget and under v1's number. v1's one miss (Machines → Workbench, 616 ms p75) has no
counterpart in v2: the view switch costs 64–88 ms in both directions. Rail check, 10 s of 5 frames/s into the open pane,
155 pane mutations: **0 mutations outside the pane's own row**, in all three sessions, with the positive control
(collapse + reopen a host row) moving the counter 4–6 times each time. Longtask per session 4.5–4.8 s: that is the
initial draw of 1 000 tree rows and 1 000 agent cards, before any interaction, and is not part of an INP sample.

What the lane refuses to pass, and why each is a way a perf table can lie: a gesture whose events never reached the page
(`received = 0`) would score 16 ms and look like the fastest possible input; a rail whose log never reached the pane would
score zero mutations and look like a rail that never repaints; an observer that cannot see a host row collapse cannot
see anything. Each is a named gate (`inpChecks`); a failed run writes its raw file and exits 3.

Three findings on the way, each measured: (1) the core attaches a TUI pane only for an `act` device and only under the id
shape `tui:w…:p…` (`adapter/core.ts` attach.open, `core.ts:459`), the shape a real Herdr reports — a `read` device gets
`native_pane_unavailable`, so the fleet pairs as `act`; (2) the three "inline style" console errors every fleet run
showed came from the lane's own storage-priming page, not the app: it first loads `/icon-192.png` to write localStorage,
the Gateway gives a non-HTML response the base CSP (`src/cloud/static.ts:232` opens `style-src-attr` for `.html` only —
measured: `/agents` has it, `/icon-192.png` does not), and Chrome wraps a lone image in a document with inline styles.
The app's documents carry 0 violations (`cloud` asserts it). An earlier version of this entry blamed xterm under a
`read` device; that was written without checking and is retracted; (3) `data-mount`
counts mounts as a string, so `"0"` is truthy — the lane now waits for `> 0`.

Not verified: INP on a real device (phone), INP with a terminal streaming (frames during a click), and the catalog route.

### 2026-12-11 — server PSS measured, v1 against v2 on one machine (Linux): O2 missed at 2.02–2.17×

`herdview_v2/test/perf/pss.mjs`: both bridges started from the checkout with no backend (`HERDVIEW_BACKENDS=""`, as
`scripts/budget.mjs` does), v1 on 7474 and v2 on 7475, each answered `GET /` 200 before the clock, `Pss:` of
`/proc/<pid>/smaps_rollup` after 60 s idle, read twice 5 s apart. The Windows working set in the table above (80.0 MB)
is not this number and stays as what it is. 12 integrity gates: served, pid identified by cmdline **and cwd** (v1 and v2
share the cmdline `node server/main.ts`, so the cmdline alone cannot tell them apart), same pid twice, alive after the
reading, two readings within 1 MiB. The O2 verdict is a line in the report, not a gate, as v1's `heap.mjs` does it.

| Run (2026-12-11) | Window | v1 | v2 | v2 / v1 | usable |
|---|---|---|---|---|---|
| 17:59, 10 s idle | v1 + v2 | 53.1 | 109.5 | 2.06× | yes |
| 18:03, 60 s idle | v1 + v2 | 51.2 | 111.1 | 2.17× | yes |
| 18:10, 60 s idle | v1 + v2 + Next alone, concurrent | 55.1 | 98.9 | 1.79× | **no** — see below |
| 18:13, 60 s idle | v1 + v2, then Next alone after both exited | 53.6 | 108.5 | 2.02× | yes |

**O2 for the server: missed**, close to the line and consistent — every valid run is at or over 2×. Raw: `/tmp/hv2-pss/`.

**What the 60 MiB is.** `--next-only` starts the same Next build behind a bare `http.createServer` (no bridge, no
adapter, no CSP, no shell files): 75.1 MiB, **1.4× the whole of v1** with no herdgate code in it. v2 minus that is
33.4 MiB (31 % of v2): the bridge, the adapter core, the shell-file handling and the CSP. So about seven tenths of the
excess is the framework's runtime, three tenths ours.

**The 18:10 run is not evidence, and why the lane changed.** With Next alone present in the same window v2 read 98.9
and Next alone 62.4; alone in its own window Next alone read 75.1 and v2 108.5. PSS splits a shared page among its
sharers, so a second process mapping Next's files took a share of v2's pages — the decomposition was lowering the
number it was meant to explain. Next alone now runs only after v1 and v2 have exited. The same sharing is why the
absolute numbers depend on what else runs as node on the machine; the ratio does not, because v1 and v2 were always
measured together in one window.

Not verified: PSS with a backend connected and a pane open (v1's `heap.mjs` measures "with one pane"); anything on
Windows (`/proc` absent); whether a leaner Next output (`output: "standalone"`) changes the framework's share. Whether
a 2.0× server at idle is worth optimising, or the stop line should move for a framework that brings routing, SSR and the
export build with it, is the owner's call — this entry only puts the number down.

### 2026-12-11 — v2 deployed for review: its own user unit on 127.0.0.1:7475, operator untouched

Owner's word: "deploy herdview v2 lên tôi review xem". What went in, each line measured after `enable --now`:

- `~/.config/systemd/user/herdview-v2.service` — runs the checkout at `849c875f` (`WorkingDirectory` herdview_v2,
  `ExecStart` the absolute nvm Node 22.23.5, because the unit's PATH has `/usr/bin/node` 18 first and no nvm, the
  operator's run.sh measured that on 04/12), `HERDVIEW_V2_HOST=127.0.0.1`, `HERDVIEW_V2_PORT=7475`, `Restart=on-failure`,
  `WantedBy=default.target` (enabled: it comes back at login). No token, no password in it.
- `/herdview/health` answered 200 two seconds after start: `hc` online (0.1.21), `tui` online — through the default
  Herdr socket `~/.config/herdr/herdr.sock`, the one the running Herdr uses. `GET /` 200 with the bridge's CSP.
- MainPID 1122611, Pss 112.4 MiB with both backends connected (the lane's idle, no-backend number was 108.5–111.1).
- The operator is as it was: `herdview-operator.service` active, 7847 still pid 3476515, the tunnel untouched.

How to look: a browser on this machine, `http://127.0.0.1:7475/` — desktop at 1440 and a 390-wide window for the phone
layout. Backends are the real Herdr: real spaces, panes, agents, git, files.

What this deploy is not: it is loopback-only (no hostname, no tunnel — exposing an `act`-scope bridge beyond the
machine is a security decision, not a deploy step); it runs from the live checkout, so `scripts/build-export.ts`
(or a `verify.mjs` run with the `export` lane) clears `.next/csp-hashes.json` and the next restart fails until
`npm run build` has run again (`scripts/verify.mjs:359` says why); it is not pinned by sha — the unit's description
names the sha, nothing enforces it.

Rollback, exact: `systemctl --user disable --now herdview-v2.service && rm ~/.config/systemd/user/herdview-v2.service
&& systemctl --user daemon-reload`. Nothing else was changed.

Still open: the staged, sha-pinned `herdview_v2/scripts/deploy.mjs --resident` (next box), dry-run first; and the
owner's pass on a real device.

### 2026-12-12 — the switch: herdview.phuongnb.io.vn now serves v2's operator; v1 keeps 7847 for a one-line flip back

Owner's word: "hãy thay cho herdview v1 đang chạy lên domain herdview.phuongnb.io.vn". Done as D27 planned it — the
old app keeps its port, the tunnel's ingress points at the new one — and without loosening a single policy: the v2
**operator** (`herdview_v2/server/operator-main.ts`) went in, not the bare bridge of the 7475 review deploy, because
the bridge has no password and `act` scope.

What changed, all of it:
- `~/.config/systemd/user/herdview-v2-operator.service` (new, enabled): `server/operator-main.ts` from the checkout at
  `849c875f`, absolute nvm Node 22.23.5, `127.0.0.1:7848` (operator-main refuses 7474/7475), the **same**
  `HERDVIEW_OPERATOR_PASSWORD_FILE` (`%h/.config/herdview-operator/password`, mode 0600, 43 bytes), the same
  `HERDVIEW_OPERATOR_ORIGIN=https://herdview.phuongnb.io.vn`, `HERDVIEW_OPERATOR_RESIDENT=1`, `Restart=always`.
- `~/.cloudflared/herdview-operator.yml`: one line, `service: http://127.0.0.1:7847` → `7848`, plus its comment.
  Backup of the old file: `~/.cloudflared/herdview-operator.yml.bak-2026-12-11-v1`. `run.sh` only reads the file.
- `herdview-operator.service` restarted once, because `run.sh` is what starts the tunnel (≈3 s of public downtime;
  Cloudflare answered on the first probe). Nothing else: no Cloudflare Access change (the policy is on the hostname),
  no password change, no change to v1's unit, run.sh, pin or build.

The gate, proven on loopback with the two headers cloudflared sends (`X-Forwarded-Proto: https` and
`Cf-Visitor`; without both, operator.ts:86 answers 308 to the canonical URL — a first probe that lacked them read as
"a redirect", and meant nothing): `GET /` → the password page (`POST /__operator/login`, the same form as v1's),
0 app chunks; a made-up `__Host-herdview_operator` cookie → the same page; `/agents` → 401; `/ws` → 403; login POST
with a foreign `Origin` → 403. v1 on 7847 answers identically to every one of these.

That the tunnel carries the new ingress: `cloudflared tunnel --config … ingress validate` OK, `ingress rule
https://herdview.phuongnb.io.vn/` → `http://127.0.0.1:7848`; the connector pid 1160012 started 07:56:38 with
`--config` on that file, which was last written 07:56:38; it registered 4 connections (hkg11, hkg12, hkg01) at
00:56:39–41Z; `https://herdview.phuongnb.io.vn/` → 302 to the Access login (`dellred.cloudflareaccess.com`). This
cloudflared (2026.11.2) does not log the ingress it loaded, so the file→process chain above is the evidence.

Not verified from here: what is behind Access — no service token, so the last mile is the owner's browser. The
cookie from a v1 session is not valid for v2's process: the password page comes once, same password. The v2
operator runs from the live checkout like the review deploy (an export build clears `.next/csp-hashes.json` and the
next restart fails until `npm run build`; not pinned by sha).

Rollback, exact, one line and one restart, v1 needs nothing done to it:
`cp ~/.cloudflared/herdview-operator.yml.bak-2026-12-11-v1 ~/.cloudflared/herdview-operator.yml && systemctl --user
restart herdview-operator.service` — then, when sure, `systemctl --user disable --now herdview-v2-operator.service`.
The 7475 review unit (`herdview-v2.service`) is still up, loopback only; `systemctl --user disable --now
herdview-v2.service && rm ~/.config/systemd/user/herdview-v2.service && systemctl --user daemon-reload` removes it.
