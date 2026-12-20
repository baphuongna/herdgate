# Herdview v2 in the npm package — packed as v1 was

Asked on 2026-12-20: *"đóng gói v2 tương tự như đã làm v1"* — put Herdview v2 into `@bom0792/herdgate` the way
Herdview v1 was packed until 0.19.3: built ahead of time, shipped by `files`, run by node from an npm install
with no checkout and no build tool at run time, served by `herdgate view`. Everything below was measured that
day on `main` @ `81ae49c4`, then on the branch merged with `main` @ `17bb0993`. Nothing is merged, pushed,
released or published by this spec on its own: those are the owner's word — given the same day as "1 + 2":
merged and released as **0.21.0** (the last sections).

## What v1 did [Đ] (`git show v0.19.3:package.json`)

- `build:view`: `npm --prefix herdview run build` (vite → `herdview/dist/`), then `tsc -p tsconfig.view.json`
  → `dist/view-runtime/`. `prepack` = `build:cloud && build:view`, so `npm publish` built it.
- `files`: `dist/view-runtime/**/*.js`, `herdview/dist/**`, `herdview/adapter/**/*.ts`,
  `herdview/src/lib/protocol/*.ts` — of `herdview/`, only what the server read at run time.
- 0.19.2's tarball: 2,917 files, 4,970,456 B. 0.20.0 dropped v1 whole: 1,933 files, 2,149,587 B, and `herdgate
  view` served v2 from a checkout only (TypeScript through Next, Node ≥ 22.18).

## What v2 needed [Đ]

- Next 16.5.1, React 19.3.1. No route handler, no middleware: every page prerenders. The Gateway's static
  export already existed (`HERDVIEW_V2_EXPORT=1` → `out-next/`, `herdview_v2/next.config.ts`).
- The server side imports, outside `node:*`: `ws` (one file) and `next` (one file, `server/app-handler.ts`).
- The Gateway's path → file mapping was already a module (`src/cloud/static.ts`: `resolveStatic`,
  `sendStatic` — `realpath` under one root, no dotfile, no traversal, pretty URLs).

## The shape

| Where | What it is |
| --- | --- |
| `herdview_v2/next.config.ts:10–14` | `HERDVIEW_V2_PACKAGE=1`: a second static build beside the Gateway's, into `out-pkg/`, with the local bridge left in (no `NEXT_PUBLIC_HV_GATEWAY`: the page dials `/ws`). |
| `herdview_v2/scripts/build-package.ts` (`build:package`) | Runs `npm run build` with the flag — its prebuild and postbuild belong to the build — then writes `lang-boot.js` and `csp-hashes.json` into `out-pkg/` and copies ticket 11's `shell.json` and `sw.js` from `.next/shell`. A stale `out-pkg/` goes first (`:17`). |
| `herdview_v2/server/app-policy.ts` (47 lines) | What `app-handler.ts` decided from a request path, now without `next`: the CSP per document (`cspForPath` `:36`), `/machines/<id>` → the `/machines/_` document, a 404 carrying `/_not-found`'s hashes (`documentRoute` `:28`), v1's three cache tiers (`cacheTier` `:44`). `app-handler.ts` re-exports it: both servers answer by the same rules. |
| `herdview_v2/server/static-app.ts` (101 lines) | `HERDVIEW_V2_STATIC` names the directory. The mapping is the Gateway's (`:67`); the headers are the Gate's policy. `/shell.json` and `/sw.js` always revalidated (ticket 11); 405 with `Allow` (`:84`); a directory without a well-formed hash record is refused at the start (`readStaticHashes` `:37`) — under the base policy alone every page would come up blank, which is worse than not starting. |
| `herdview_v2/server/main.ts:46–47` | One of the two is loaded, never both: the static server when `HERDVIEW_V2_STATIC` is set, else `app-handler.ts`. `--dev` with a static directory is refused (`:39`). |
| `herdview_v2/adapter/quota.ts:38–43` | The usage read is looked up in the checkout's place (`../../plugin/server/quota.mjs`), then four levels up — the package's, where `tsconfig.view.json` puts the compiled adapter (`dist/view-v2/herdview_v2/adapter/`). The URL becomes a path with `fileURLToPath`, not `URL.pathname`: a user name with a space or an accent must not arrive percent-encoded (the old line did that; from a Windows per-user install it is now reachable). |
| `herdview_v2/.npmignore` | `.gitignore`'s rules, anchored — a bare `csp-hashes.json` also matched the one the build writes into `out-pkg/` and the server reads. |
| root `package.json:18,24,87–88`, `scripts/build-view.mjs`, `tsconfig.view.json` | `build:view` = `herdview_v2`'s `build:package`, then the server as plain JS (NodeNext, ES2024, `noEmitOnError`) → `dist/view-v2/`, replaced whole. `prepack` = `build:cloud && build:view`. `files` += `dist/view-v2/**/*.js`, `herdview_v2/out-pkg/**`. `scripts/build-release.sh` runs `build:view` too, so the release set carries it. |
| `src/host/view.mjs:114–138` | Two places to serve from. A checkout (`HERDVIEW_V2_DIR`, or the one beside the package) as before. An npm install, where there is no `herdview_v2/` source: the package's build — the compiled server with `HERDVIEW_V2_STATIC`, its own directory as cwd; `ws` must resolve; `--dev` is refused there. A checkout beside the command wins. `HERDVIEW_V2_STATIC` is the command's to set: it is dropped from what a server inherits (`startServer`), so one left in a shell cannot turn a checkout's server away from Next. |
| `windows/install-cli.mjs:42–49` | The per-user CLI stages `dist/view-v2/**/*.js` and `herdview_v2/out-pkg/` — both or neither; the six files the server needs are checked before anything is staged. |

Nothing of it loads Next at run time: `test/server-static.test.ts` starts `server/main.ts` with a static
directory behind a resolve hook that throws on `next` (`test/fixtures/refuse-next.mjs`).

## What a user sees

- `npx --yes @bom0792/herdgate@latest view` — and the Windows per-user `herdgate view` — from an install:
  `Herdview v2: <package>/herdview_v2/out-pkg` on loopback 7475, the local bridge at `/ws`, the full
  terminal. No checkout, no `next`; the package's `engines` (Node ≥ 22.20.0) is the only requirement.
- `--dev` says it needs a checkout; so does a change to the app's sources.
- The pages are what the checkout's server build serves — same sources, same CSP per document — minus the
  Catalog's request-time route (`*.live.ts`), which no static build has.

## Measured [Đ]

- `build:view` on this machine: 50 s — the export build (Next compiles in 25.8 s, then 295 pages on 3
  workers) and the server's `tsc` (67 files, 0.67 MB under `dist/view-v2/`).
- The package (`npm pack --dry-run --json` after `build:view`, `ecc07855`): **4,094 files, 64.15 MB unpacked,
  15.03 MB as a tarball** — 0.20.0 was 1,933 files and 2.15 MB. Of `herdview_v2/` only `out-pkg/` ships
  (2,106 files, 56.5 MB): 296 documents (21.1 MB), 882 RSC payloads for client navigation (20.7 MB), 649
  static assets (13.3 MB), 279 other files (1.5 MB). `dist/view-v2/` is 67 files, all `.js`. Evidence:
  `evidence/pack-composition.txt`.
- An install of the real tarball (`/tmp/hv-pkg-install`, no `next` anywhere under it): up in ~500 ms;
  `/` 200 with `script-src 'self' 'sha256-…'` and `no-cache`; hashed assets `immutable`; `/machines/one`
  the `/machines/_` document with its hashes; a traversal, a dotfile and an unknown path → 404 with the
  `/_not-found` document (9 hashes); POST → 405; `/ws` → 101; 69/69 assets, 10/10 documents, 3/3 icons.

## The build that failed in a copy — two copies of `next` [Đ]

`test/npm-pack-boot.test.ts` packs the real tarball from a **copy** of the tree (Bài học C34: what a pack
builds must not land in the checkout). In the copy `herdview_v2`'s build failed at prerender, every run:

```
Error occurred prerendering page "/_global-error"
TypeError: Cannot read properties of null (reading 'useContext') at LangStart (src/ui/route/LangStart.tsx:8:8)
Error occurred prerendering page "/base/components/memory-panel"
TypeError: Cannot read properties of null (reading 'useEffect') …
Export encountered an error on /_global-error/page: /_global-error, exiting the build.
```

What the error is: module 84947 — `react` for the pages — is `require("next/dist/compiled/next-server/
app-page-turbo.runtime.prod.js").vendored["react-ssr"].React` in the built chunk, and it was `null` in the
workers. What it was not (each ruled out by a build of the same tree, ~30 s): the copy's bytes
(`diff -rq` of sources and of all 13,117 files and 6 links of `node_modules`: nothing), the copy's place
(a hardlink clone of the same tree built clean), git, the root's `node_modules`, `dist/`, `out-pkg/`,
`tsconfig.tsbuildinfo`, the page cache (13,117 files read before the build: no change), directory mtimes,
sub-second file mtimes, modes, owners, xattrs.

What it was: **`.bin/next` in the copy was an absolute link into the checkout.** `cp -r` (and `cpSync`
with its default `verbatimSymlinks: false`) turns the relative `.bin/*` links into absolute ones. So
`npm run build` started **the checkout's** `next`, while the chunks it built `require("next/…")` from
**the copy's** `node_modules` — two copies of Next in one build, and the parent's and the workers' React
did not know each other.

| Same tree, one thing changed | Result |
| --- | --- |
| copy, `.bin/*` absolute into the checkout | exit 1, 3 pages (`evidence/prerender-fails-in-the-copy.log.txt`) |
| the clone that built clean, given the copy's `node_modules` | exit 1, 3 pages |
| the clone again with the original `node_modules` (hardlinks, relative links) | exit 0 |
| the copy with `--debug-prerender` (one process, one `next`) | exit 0 |
| **the copy, its six `.bin/*` links made relative again** | **exit 0, 295/295** (`evidence/same-copy-builds-after-the-links.log.txt`) |

- The fix is in the test's copy: `cpSync(…, { recursive: true, preserveTimestamps: true, verbatimSymlinks: true })`
  (`test/npm-pack-boot.test.ts:48`). A release build was never at risk: `npm ci`, `npm publish` and
  `build-release.sh` all build where `npm` installed `node_modules`, whose links are relative.
- GitHub issue vercel/next.js#82366 is the same symptom ("Cannot read properties of null (reading
  'useContext')" in a prerender worker, Next 15.4.x); there `npm dedupe` and a canary made it go away, and
  duplicate Reacts were suspected. Next does not say "two copies of me" — it says a hook is missing.

## `npm pack --json` and the foreground

With `prepack` building Next, `JSON.parse(npm pack --json)` failed: npm ≥ 9 runs lifecycle scripts in
the foreground, and `next build`'s stdout landed beside the JSON document. The test packs with
`--foreground-scripts=false` (`test/npm-pack-boot.test.ts:83`): npm holds the scripts' output and prints
it on stderr only when one fails.

## Gates — `package-herdview-v2` @ `ecc07855`, merged with `main` @ `17bb0993` [Đ]

- Root `npm run check`, cold: 0 errors (8 s).
- Root suite (`npm test`): **1,121 — 1,105 pass, 0 fail, 16 skipped** (814 s). The 16 are the e2e tests
  that want a real Pi or Herdr binary (`TEST_PI_BIN`, `TEST_HERDR_BIN`); `main` skips the same. Among the
  rest: `npm-pack-boot` (the real tarball from a copy with its lifecycle scripts, installed, `cloud serve`
  a gate, `herdgate view` serving v2 from it, the compiled server finding the package's usage read),
  `cloud-release` (the release set built in a clean copy, Herdview v2 included), `view-command` 14/14,
  the Windows staging, and the real `herdview_v2/` of the checkout served as before. That is four more
  than the 1,117 the gate-data-plane record counts at `3f44605e` — the four tests this work adds.
- `herdview_v2/`: `typecheck` 0 errors; `typecheck:test` 66 = `main`'s 66 (file + code + message, both
  sides sorted under `LC_ALL=C`); the suite 1,996 — 1,993 pass, 2 fail, 1 skipped (56 s). The two are
  `test/device-store.test.ts:138` and `:159`, red on `main` in this shell too (`umask 0002`). The tree
  under `herdview_v2/` is unchanged since that run (`git diff --stat b044ca7d ecc07855 -- herdview_v2`
  is empty), so it stands for `ecc07855` by bytes.
- A mutant: `HERDVIEW_V2_STATIC`'s drop removed → the new `view-command` test is red (the server answers
  with the directory).
- Logs: `evidence/gates.log.txt`, `evidence/pack-composition.txt`; the full runs under `/tmp/hv-perf/
  gate6-*.log`, `gate2-*.log` (not in the tree).

## Found on the way, not changed here

- `herdview_v2/test/device-store.test.ts:138` and `:159` fail under `umask 0002` — on `main` @ `17bb0993`
  too, same two, same words ("… is readable by others; the next change rewrites it with mode 0600"). The
  tests assume a file the store creates is not group-readable; this shell's umask makes it 0664.
- `herdview_v2`'s `typecheck:test` has a 66-error baseline on `main` (exit 1) — test files' env literals
  without `NODE_ENV`, partial `Terminal` fixtures and the like. The branch adds none (file + code +
  message, both sides sorted under `LC_ALL=C`: 66 = 66).
- The laptop's Node is 22.14.0 and the package's `engines` is ≥ 22.20.0: `herdgate update` there has been
  below the package's requirement since before this work.

## What the owner decided — 2026-12-20, "1 + 2"

1. **Merge**: done — `23192061`, below.
2. **Release as it is**: done — 0.21.0, below. The 15 MB was taken as the price of a UI in the package, not
   split into a package of its own. (0.21.0 is also the number the gate-data-plane tickets waited for.)
3. **Laptop**: still open — Node first (22.14.0 against the package's ≥ 22.20.0), then the update.

## Merged and released — 0.21.0, 2026-12-20 [Đ]

- **Pushed and merged.** `package-herdview-v2` @ `ecc07855` pushed; merged `--no-ff` into `main` as
  `23192061` (parents `6304620b`, the spec, and `ecc07855`; the tree is the branch's plus the six spec files).
  Bumped as `422ebdfc` (the three version strings), annotated tag `v0.21.0`; `main` and the tag pushed.
- **Gates, fresh.** `/tmp/hv-release-0.21.0`, detached at the tag: `npm ci --ignore-scripts` (2 s) and
  `npm --prefix herdview_v2 ci --ignore-scripts` (7 s — that lock has no package with an install script);
  `npm run check` cold, 0 errors (9 s); the root suite **1,121 — 1,104 pass, 0 fail, 17 skipped** (748 s).
  The seventeenth skip is "view serves the real herdview_v2/ when it is built in this checkout": a clean
  tree has no build, as in 0.20.0's gate. `herdview_v2/` is `ecc07855`'s by bytes, so its gates stand.
- **The release set**, `build:release` from that clean tree (47 s; the export build compiles in 13.5 s):
  `bom0792-herdgate-0.21.0.tgz` 15,822,921 B / 4,111 files, `herdgate-cloud-0.21.0.tar.gz` 693,329 B,
  `herdgate-host-0.21.0.zip` 529,814 B, `SHA256SUMS` 3/3. The tarball read whole: `herdview_v2/out-pkg`
  2,106 files (56.54 MB), `dist/view-v2` 67 (all `.js`), `herdapp/` 1,674, `plugin/` 144; nothing of v1,
  `view-runtime` or `plugin/loop`, no `node_modules`, `.next`, `.env`, key, test, map or archive; `/home/bom`
  twice in README.md only; no key, JWT or token pattern. (`src/host/view.d.mts` is not shipped and never
  was — `files` has `src/host/*.mjs`; it is for the repo's typecheck.)
- **Published** 22:04:25 → 22:04:54, exit 0 — the audited tarball itself, so no lifecycle script ran again:
  the registry's shasum `114b15e67c8f53d492395e941d3781dd4e4d3a49` is the file's sha1, its integrity the
  file's sha512. A direct request for the version answered 200 at 22:13:16 (8 m 22 s after),
  `dist-tags.latest` = 0.21.0, 66 versions; this machine's `npm view`, behind its cache, first saw it at
  22:15:42.
- **An install from the registry** (a throwaway directory, a fresh npm cache, 18 s): `herdgate --version`
  0.21.0; no `next` anywhere under the install; 4,111 files in the package's directory.
- **`herdgate view` from that install** (port 0, no Herdr, the device store off): up in 256 ms, saying
  `Herdview v2: <package>/herdview_v2/out-pkg`; `/` 200, `no-cache`, `script-src 'self'` + 8 hashes;
  `/machines/one` with its 8; `/shell.json` `no-cache`; a hashed chunk `immutable`; `/nope` 404 as the
  `_not-found` document with 9 hashes; `/..%2f..%2fetc%2fpasswd` and `/.npmignore` 404; `POST /` 405 with
  `Allow: GET, HEAD`; `view stop` → `Herdview stopped`, exit 0.
- **Record** `rel_422ebdf_0.21.0`: bump, tag, package, registry **pass**; deploy and probe **skipped** —
  nothing on this machine runs the package: the two units still serve Herdview v2 from the live checkout's
  source (the 19:00 build of `gate-data-plane`'s tree, whose `herdview_v2/` has none of this branch's
  server until that checkout takes `main`).
- Evidence: `evidence/release-0.21.0.log.txt`.
- What 0.21.0 carries besides this work: everything on `main` since 0.20.0 — the gate's data plane
  (`17bb0993`).

## Tickets

- [01 — Pack Herdview v2 as v1 was](tickets/01-pack-herdview-v2-like-v1.md)
