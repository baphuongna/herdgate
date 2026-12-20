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
| The CLI | `herdgate view` (`bin/herdgate.mjs:642` → `src/host/view.mjs` → `dist/view-runtime`, built from `tsconfig.view.json`) | the command has nothing to run |
| The publisher | `src/host/herdview.ts` (the `HERDGATE_HOST_ADAPTER=herdview` adapter) and `plugin/server/herdview-relay.mjs` (answers a paired v1 page's `hv` frames; imported at `plugin/server/index.mjs:30`) | the import fails — the publisher does not start |
| Herdview v2 itself | `src/lib/catalog.ts` imports `herdview/vendor/catalogs.json` and `tavrix/catalog.json`; `scripts/codegen-tavrix.mjs` (prebuild) reads `herdview/vendor/tavrix`; `vendor-catalog.ts` and `src/app/herdview/vendor/[...path]/route.live.ts` read `../herdview/vendor`; seven probe scripts import `herdview/test/ui/firefox.mjs` and `herdview/test/perf/chrome.mjs` | **the v2 build fails** |
| Root tests | `test/herdview-relay.test.ts`, `test/view-command.test.ts`, and the shape assertions in `test/cloud-release.test.ts`, `test/npm-pack-boot.test.ts`, `test/release-shape.test.ts`, the `DIRS` list of `test/background-windows-hide.test.ts` | red |

## The shape after the removal

- `herdview/vendor/**` moves to `herdview_v2/vendor/**` unchanged (a rename, byte-identical), so v2's Catalog,
  its source route and the tavrix codegen keep working on the same files; the paths that named `../herdview/vendor`
  name `../vendor` instead. v2 already has a `vendor/` (`design-system`, 16 files).
- The seven v2 probe scripts import v2's own helpers (`herdview_v2/test/ui/firefox.mjs` has the same exports;
  `herdview_v2/test/perf/chrome.mjs` is byte-identical to the old one, 527 lines, diff 0).
- Everything that existed to serve or answer v1 goes: `herdview/`, `src/host/herdview.ts`, `src/host/view.*`,
  `plugin/server/herdview-relay.*`, `tsconfig.view.json`, `build:view`, the view-runtime, the `view` command.
- The npm tarball loses `herdview/dist` (902 files), `herdview/adapter` + `herdview/src/lib/protocol` and
  `dist/view-runtime`; the cloud runtime and the plugins are unchanged.

## What the owner sees change

- `herdgate view` is gone. v1 was the only web client the package shipped; v2 is not in the package. Machines that
  used `herdgate view` locally have no local web client until v2 ships (not this spec).
- A host on the new version no longer answers a v1 page paired into the room. Hosts on ≤ 0.19.2 still do.

Three things the first map did not see, found with an exhaustive grep while doing it (ticket 01, items 5–10):
v2's cloud suites stood their host on v1's `src/host/herdview.ts` (the class now lives in
`herdview_v2/test/fixtures/host-adapter.ts`); the suite `workbench-frame` compared v1 and v2 side by side and was
the only consumer of the `v1` build (gone with its manifest entry); and the first-run screen told a person to run
`herdgate view` (it now says `npm --prefix herdview_v2 start`).

## Result — branch `remove-old-herdview` @ `4f563086`, 2026-12-20 [Đ]

613 deletions, 4,444 renames at 100 %, 62 edits, 3 additions; +425 / −127,276 lines. Gates: root cold tsc 0, root
test 1,140 = 1,124 pass / 0 fail / 16 skipped; v2 cold typecheck 0, unit 1,994 = 1,993 / 0 / 1, clean build 34 s,
`verify` 62 = 58 pass / 0 fail / 4 skipped; the three shape tests green. No conflict with `gate-data-plane`
(`git merge-tree`). Not merged, not pushed.

## Tickets

- `tickets/01-remove-herdview-v1-and-its-view-relay.md` — the removal, the move and the gates.

## Out of scope, named so it is not lost

- Deploy leftovers on the serving machine, the owner's word each: the stale, ignored `herdview/dist`,
  `herdview/node_modules` and `dist/view-runtime` in the live checkout, and v1's share directory
  `~/.local/share/herdview-operator/` (`run.sh`, `smoke-public.mjs`; unused since 2026-12-15). Not a leftover:
  `herdview-tunnel.service` — despite the name it is the cloudflared unit in front of **v2's** operator window
  (7848), and `~/.local/state/herdgate/view/devices.json` is v2's remembered-pairings file too.
- `docs/DEV-LOOP.md` line 9 still names the loop plugin as the driver; that belongs to the loop evaluation, not here.
