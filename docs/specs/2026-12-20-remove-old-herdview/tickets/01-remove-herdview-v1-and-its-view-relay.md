# 01 — Remove Herdview v1, its view command and its relay; move the vendor catalogs to v2

**Status:** claimed
**Wave:** 1
**Blocked by:** —
**Blocks:** —

Scope and numbers: `../README.md`. One integration branch, `remove-old-herdview`, from `main` @ `afc1206e`;
merged only on the owner's word.

## What changes

1. `git mv herdview/vendor/* herdview_v2/vendor/` — a rename; the 4,444 files stay byte-identical.
2. `git rm -r herdview` (what is left: 604 files), `src/host/herdview.ts`, `src/host/view.mjs`, `src/host/view.d.mts`,
   `plugin/server/herdview-relay.mjs`, `plugin/server/herdview-relay.d.mts`, `tsconfig.view.json`,
   `test/herdview-relay.test.ts`, `test/view-command.test.ts`.
3. Edits: `package.json` (`files`, `build:view`, `prepack`), `scripts/build-release.sh`, `bin/herdgate.mjs`
   (`view` dispatch + help), `src/host/main.ts` (the adapter choice), `plugin/server/index.mjs` (the relay),
   `test/background-windows-hide.test.ts` (`DIRS`), the three shape tests, `.gitignore`, README.md, DEPLOY.md,
   `plugin/agents/README.md`, `bin/release-proof.mjs` (a comment that cites `herdview/server/device-store.ts`).
4. v2 path edits: `src/lib/catalog.ts`, `src/app/base/_ui/vendor-catalog.ts`,
   `src/app/herdview/vendor/[...path]/route.live.ts`, `scripts/codegen-tavrix.mjs`, `scripts/fetch-design-system.mjs`,
   `scripts/render-check.mjs`, `scripts/operator-run.sh`; the seven probe scripts' helper imports.

## Acceptance

- [ ] `herdview/` is gone from the tree; `git log --follow` on a moved file shows the rename; a sample of 40 moved
      files is byte-identical to `afc1206e`'s `herdview/vendor` (sha256).
- [ ] Herdview v2: cold typecheck 0 src errors, `tsc -p tsconfig.test.json` at its baseline (75),
      `npm test` green, `rm -rf .next && npm run build` exit 0 — the build is the proof the codegen finds the vendor.
- [ ] Root: cold `npm run typecheck` 0; `npm run check` clean; `npm test` green with the two v1 tests gone and the
      three shape tests rewritten; `tsc -p tsconfig.test.json` reports no error that is not in the baseline.
- [ ] `npm pack` (through the rewritten shape tests): no `herdview/dist`, no `herdview/adapter`, no
      `dist/view-runtime`; `dist/cloud-runtime` and `plugin/server` still there.
- [ ] No live reference to `herdview/` (the old path), `herdview-relay`, `host/herdview`, `herdgate view`,
      `build:view` or `view-runtime` outside `docs/specs/**` history and `docs/DEV-LOOP.md`.
- [ ] README.md, DEPLOY.md, `plugin/agents/README.md`, `dist-readme.md` no longer offer v1.

## Not this ticket

Merge, push, release, the deploy leftovers on the serving machine (README, "Out of scope").
