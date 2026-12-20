# Remove the old Herdview — one web client, the one that is served

Asked for on 2026-12-20: *"Xóa sạch herdview cũ"*. Everything below was measured that day on `main` @ `afc1206e`
(code = 0.19.2). Nothing is merged, pushed or released by this spec on its own: the merge is the owner's word.

## What "the old Herdview" is

`herdview/` — the first web client (Vite + React + xterm PWA, `herdview/README.md`), 604 files of its own plus
`herdview/vendor/` (4,444 files: the vendored component catalogs). The public site serves Herdview v2
(`herdview_v2/`, Next.js) from two user units; v1 has not been served there since the cutover. But v1 was not dead:

| Kind of dependant | Where | What breaks if `herdview/` is simply deleted |
| --- | --- | --- |
| The npm package | `package.json` `files`: `herdview/dist/**`, `herdview/adapter/**/*.ts`, `herdview/src/lib/protocol/*.ts`, `dist/view-runtime/**`; `build:view`, `prepack` | `prepack` fails (`build:view` looks for `herdview/node_modules/vite`) |
| The CLI | `herdgate view` (`bin/herdgate.mjs:642` → `src/host/view.mjs` → `dist/view-runtime`, built from `tsconfig.view.json`) | the command has nothing to run — so it was **replaced**, not dropped (correction below) |
| The publisher | `src/host/herdview.ts` (the `HERDGATE_HOST_ADAPTER=herdview` adapter) and `plugin/server/herdview-relay.mjs` (answers a paired v1 page's `hv` frames; imported at `plugin/server/index.mjs:30`) | the import fails — the publisher does not start |
| Herdview v2 itself | `src/lib/catalog.ts` imports `herdview/vendor/catalogs.json` and `tavrix/catalog.json`; `scripts/codegen-tavrix.mjs` (prebuild) reads `herdview/vendor/tavrix`; `vendor-catalog.ts` and `src/app/herdview/vendor/[...path]/route.live.ts` read `../herdview/vendor`; seven probe scripts import `herdview/test/ui/firefox.mjs` and `herdview/test/perf/chrome.mjs` | **the v2 build fails** |
| Root tests | `test/herdview-relay.test.ts`, `test/view-command.test.ts`, and the shape assertions in `test/cloud-release.test.ts`, `test/npm-pack-boot.test.ts`, `test/release-shape.test.ts`, the `DIRS` list of `test/background-windows-hide.test.ts` | red |

## The shape after the removal

- `herdview/vendor/**` moves to `herdview_v2/vendor/**` unchanged (a rename, byte-identical), so v2's Catalog,
  its source route and the tavrix codegen keep working on the same files; the paths that named `../herdview/vendor`
  name `../vendor` instead. v2 already has a `vendor/` (`design-system`, 16 files).
- The seven v2 probe scripts import v2's own helpers (`herdview_v2/test/ui/firefox.mjs` has the same exports;
  `herdview_v2/test/perf/chrome.mjs` is byte-identical to the old one, 527 lines, diff 0).
- Everything that existed to serve or answer v1 goes: `herdview/`, `src/host/herdview.ts`, the v1
  `src/host/view.*`, `plugin/server/herdview-relay.*`, `tsconfig.view.json`, `build:view`, the view-runtime.
  The `view` command stays, rewritten around Herdview v2 (correction below).
- The npm tarball loses `herdview/dist` (902 files), `herdview/adapter` + `herdview/src/lib/protocol` and
  `dist/view-runtime`, and gains the one file `src/host/view.mjs` (19.5 kB); the cloud runtime and the
  plugins are unchanged. Measured on the branch: 1,920 files, 2.1 MB packed / 7.2 MB unpacked.

## What the owner sees change

- `herdgate view` serves Herdview v2, with v1's command contract (port 7475 instead of 7474). From a checkout
  it is the local web client again. From npm it has nothing to serve — the package carries no Herdview v2 — and
  the command says so in one line, with the build to run (correction below).
- A host on the new version no longer answers a v1 page paired into the room. Hosts on ≤ 0.19.2 still do.

Three things the first map did not see, found with an exhaustive grep while doing it (ticket 01, items 5–10):
v2's cloud suites stood their host on v1's `src/host/herdview.ts` (the class now lives in
`herdview_v2/test/fixtures/host-adapter.ts`); the suite `workbench-frame` compared v1 and v2 side by side and was
the only consumer of the `v1` build (gone with its manifest entry); and the first-run screen told a person to run
`herdgate view` (it now says `npm --prefix herdview_v2 start`).

## Correction from the owner — `herdgate view` is replaced, not dropped

On seeing the first commit: *"herdgate view phải thay bằng herdview_v2 chứ sao lại bỏ"*. The command v1 had
came back as new code (`src/host/view.mjs`, 359 lines) around Herdview v2's own server — nothing of the app
lives in it:

- **The contract is v1's**, read off the old file (`git show main:src/host/view.mjs`, 311 lines): one instance
  per state directory (`HERDGATE_VIEW_STATE` moves it; where the pairings are remembered), foreground or
  background (`--foreground|--background`; the background instance outlives its launcher through a detached
  supervisor and an IPC handshake), `status | stop | log`, `--no-open`, `--port <0..65535>` (`0` = a temporary
  port), `--scope` refused (the local view always has full access), a private state directory (owner, mode
  `077` = 0), the Herdr lookup (`HERDVIEW_HERDR_BIN` / `HERDGATE_HERDR_BIN` → the newest HerdrPilot on
  Windows → PATH) told to the server, the `Herdr:` and `Pairings …` lines. Two differences: the default port
  is **7475** (v2's own; 7474 was v1's) and there is **`--dev`** (`next dev`, no build needed).
- **What it does**: finds `herdview_v2/` (`HERDVIEW_V2_DIR`, else the one beside the package), names the one
  thing missing — no server, no build (says `npm --prefix herdview_v2 ci && … run build`, or `--dev`), no
  dependencies, a Node that cannot run the server's TypeScript (below 22.18: measured, `node
  --no-experimental-strip-types` on the entry is `ERR_UNKNOWN_FILE_EXTENSION`; the laptop had 22.14.0 on
  2026-12-20) — starts `node server/main.ts [--dev]` on `127.0.0.1:<port>`, settles when the server prints its
  own `listening on http://127.0.0.1:<port>` line (30 s at most), and stops it through a per-run stop file
  (SIGTERM, SIGKILL after 5 s). A server that dies on its own ends the view and says so in the log.
- **A taken port fails in under a second** (941 ms measured). It needed two fixes: Herdview v2's server
  logged `EADDRINUSE` and stayed alive — Next keeps a process alive after an uncaught error — so
  `herdview_v2/server/main.ts` now ends the start on a listen error (exit 1), and the supervisor also reads
  the word for an older `herdview_v2/`. Before, `view` on a busy port waited its whole 30 s and so did
  `npm --prefix herdview_v2 start`.
- **From npm the command has nothing to serve.** The package does not carry Herdview v2, and could not
  cheaply: its build is 92 MB in 3,402 files (`.next` without its cache, measured) beside at least 211 MB of
  runtime dependencies (`next`, `react`, `@xterm/*`, `@codemirror/*`, `ws`, top-level only), against a
  package of 2.1 MB / 1,920 files. On a machine without a checkout — the laptop's per-user command, for one
  — `herdgate view` says what is missing and how to build it. **Shipping v2 in the package is a decision for
  the owner** (a second, much larger package, or a build artifact downloaded on demand); not done here.
- Windows: `windows/install-cli.mjs` stages `src/host/view.mjs` for the per-user command.

## Result — branch `remove-old-herdview` @ `3238b438`, 2026-12-20 [Đ]

Two commits on top of `main` @ `bd72036f`: `4f563086` (the removal, below) and `3238b438` (`herdgate view`
→ Herdview v2: 12 files, +745 / −23). Gates on the final tree: root cold `npm run check` 0; root `npm test`
**1,151 = 1,135 pass / 0 fail / 16 skipped** (831 s; +11 = `test/view-command.test.ts`); v2 cold typecheck 0,
`tsc -p tsconfig.test.json` 73 (the baseline), unit **1,995 = 1,994 / 0 / 1** (+1 = `test/server-main.test.ts`),
clean build 37 s, `verify` 62 = 58 pass / 0 fail / 4 skipped (606 s); the three shape tests green and the
tarball carries `src/host/view.mjs`. Eighteen mutants of `view.mjs` and one of `server/main.ts` are each caught
by a test, run against the committed tree (ticket 01).

**One textual conflict with `gate-data-plane` @ `dd974eb2`**, new since the first commit was checked: the
publisher's `hello` line in `plugin/server/index.mjs` — that branch appends `…(agentBinaryEnabled() ? {
binary: true } : {})`, this one drops `…(herdview ? ["herdview"] : [])`. The merged line is both changes; the
resolved file parses (`node --check`, 0 `herdview` left). `README.md` and `package.json` auto-merge.

### The first commit — `4f563086`

613 deletions, 4,444 renames at 100 %, 62 edits, 3 additions; +425 / −127,276 lines. Gates, then: root cold tsc 0, root
test 1,140 = 1,124 pass / 0 fail / 16 skipped; v2 cold typecheck 0, unit 1,994 = 1,993 / 0 / 1, clean build 34 s,
`verify` 62 = 58 pass / 0 fail / 4 skipped; the three shape tests green. No conflict with `gate-data-plane`
(`git merge-tree`). Not merged, not pushed.

## Merged and pushed — 2026-12-20, on the owner's "thực hiện tiếp" [Đ]

`a14dc5e9` (Merge remove-old-herdview: `4f563086` + `3238b438`), then — stacked on it — `a8700aa3` (Merge
retire-dev-loop). `origin/main` `afc1206e` → `a8700aa3`. The merged code is byte-identical to the gated tip
outside `docs/specs`. **Not released, not deployed**: npm still serves 0.19.2, which carries `herdview/` and
the v1 `herdgate view`; the public site still runs the live checkout, on the other worker's
`gate-data-plane`. So on this machine v1 is served from and present in that checkout until it moves to
`main` and the two units restart — and when it moves, `herdview/` will simply not be there: the ignored
`herdview/dist`, `herdview/node_modules` and `dist/view-runtime` named under "Out of scope" stay behind as
stray directories until the owner has them removed. The other worker's branch meets these merges in one
line (the publisher's `hello`), and three one-hunk conflicts in the stacked loop branch — merged forms in
that spec's ticket 01.

## Released — 2026-12-20 [Đ]

This removal and the dev-loop's are on npm as **0.20.0** (`2c9efc88`, tag `v0.20.0`): the package is 2,149,587 bytes and
1,933 files against 0.19.2's 4,970,456 and 2,917, with `src/host/view.mjs` in it and no `herdview/`. The record, the gates
and what is still not done (the deploy; the laptop's next update) are in one place:
[`../2026-12-20-retire-dev-loop/README.md`](../2026-12-20-retire-dev-loop/README.md#released-as-0200--2026-12-20-18161852-on-the-owners-làm-luôn-các-phần-chưa-làm-đ).

## Tickets

- `tickets/01-remove-herdview-v1-and-its-view-relay.md` — the removal, the move and the gates.

## Out of scope, named so it is not lost

- Deploy leftovers on the serving machine, the owner's word each: the stale, ignored `herdview/dist`,
  `herdview/node_modules` and `dist/view-runtime` in the live checkout, and v1's share directory
  `~/.local/share/herdview-operator/` (`run.sh`, `smoke-public.mjs`; unused since 2026-12-15). Not a leftover:
  `herdview-tunnel.service` — despite the name it is the cloudflared unit in front of **v2's** operator window
  (7848), and `~/.local/state/herdgate/view/devices.json` is v2's remembered-pairings file too.
- `docs/DEV-LOOP.md` line 9 still names the loop plugin as the driver; that belongs to the loop evaluation, not here.
