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
      code anywhere under `herdview_v2/`
- [x] dependency list matches D26 — and nothing else. Justify any addition.

### Performance, as a floor not a goal

- [ ] INP gate (`test/perf/fleet-inp.mjs`) run; numbers beside the v1 baseline
- [ ] heap/PSS gate run — `test/perf/chrome.mjs` `page.heap()` for the page (there is no
      `heap.mjs`), `PSS` from `/proc/<pid>/smaps_rollup` for the server; memory of the custom server with Next inside written down [O2]
- [ ] **O2 budget held:** per-route first-load JS, LCP, INP and page heap each no worse than v1's
      numbers in `tickets/01-budget.md`; server `PSS` under 2× v1
- [x] initial JS transferred, ours vs theirs; a >15 % regression is a finding, not a rounding error
- [x] build wall-clock, both bundlers, both numbers in the commit

### Deploy

- [ ] v2 deployed to **its own port and its own systemd unit** — not 7847, not the operator's port
- [ ] deployed with `herdview_v2/scripts/deploy.mjs --resident` — the copy of today's script that
      stages `.next/` + `public/` where today's stages `dist/` (D27) — dry-run first, checkout by sha,
      never under `env -i`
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
- [ ] their feedback is recorded verbatim in the commit or in a doc, not paraphrased into approval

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
- O2 page heap: `/agents` 4.6 MB against v1 3.3 MB (+39 %); cause not investigated.
- Nav links no longer prefetch (`prefetch={false}`); first navigation cost on a slow link is not measured.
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
- **Input rate:** unpaced typing from the driver tripped the bridge's 60 msg/s limit (close 1008 "rate"); whether a held
  key on a real device can do the same is not measured.
- **Unchanged:** `fleet` (second host), `share` and PWA install (real device), O2 page heap, prefetch cost, the small
  state-reset cases and the unticked boxes listed above. Switching v1 to v2 is still not recommended (memo item 9).
- **Push:** nothing pushed.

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
