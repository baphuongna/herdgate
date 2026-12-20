# 01 — Remove Herdview v1, its view command and its relay; move the vendor catalogs to v2

**Status:** ready-for-human
**Wave:** 1
**Blocked by:** —
**Blocks:** —

Scope and numbers: `../README.md`. One integration branch, `remove-old-herdview`, from `main` @ `bd72036f`;
the code is one commit, `4f563086`. Merged only on the owner's word — that is the step left, hence the label.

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

Found while doing it, and done in the same commit (the first grep was cut off at 90 lines — the second was exhaustive):

5. v2's cloud suites stood their host on v1's `src/host/herdview.ts`: the class moved to
   `herdview_v2/test/fixtures/host-adapter.ts` (default core = v2's own); `test/fixtures/cloud-local.ts` and
   `test/host-adapter-retry.test.ts` import it from there.
6. `test/device-store.test.ts` compared its state-dir rules with v1's `src/host/view.mjs`; it now pins the rules
   itself. `test/deploy.test.ts` expects `$checkout/vendor` in `operator-run.sh`.
7. The suite `workbench-frame` compared v1 and v2 side by side and was the only consumer of the `v1` build: the
   file, its manifest entry and the `v1` build leave; the manifest holds 62 suites.
8. The first-run screen and the "no local bridge answered" message said `herdgate view`; they say
   `npm --prefix herdview_v2 start`; `first-run-firefox.mjs` asserts the new text.
9. `windows/install-cli.mjs` staged `ws` into a release only beside the view files; the publisher's loopback mode
   (`HERDGATE_AGENT_LOOPBACK_PORT`, `plugin/server/index.mjs:400`) still needs it — it is staged whenever it resolves.
10. `scripts/verify.mjs` no longer links `herdview/node_modules` into a `--at` checkout.

## Acceptance

- [x] `herdview/` is gone from the tree (613 deletions against `afc1206e`); `git diff -M100%` shows 4,444 renames
      at 100 %; 40 sampled moved files (every 111st) have the same sha256 as `afc1206e`'s `herdview/vendor`.
- [x] Herdview v2: cold typecheck 0 src errors; `tsc -p tsconfig.test.json` 73 = the baseline 75 minus the two
      errors that sat in v1's own `adapter/git-run.ts:46` and `adapter/tui-terminal.ts:31`, none new (diffed
      against the list saved from the deployed build's run); `npm test` 1,994 = 1,993 pass / 0 fail / 1 skipped
      (was 1,995 — the one gone is the lint against imports from v1's `src/components`); `rm -rf .next && npm run
      build` exit 0 in 34 s, 295 pages, the codegen re-exports from `../../vendor/tavrix/…`.
- [x] Root: cold `npm run check` 0; `npm test` 1,140 = 1,124 pass / 0 fail / 16 skipped (the 16 need a live Herdr
      or herd-core). One test (`agents-plugin` "a provider error is classed for the parent…") failed once while
      the suite shared the machine with `verify` — event order `model`/`request` — and passed alone and in the
      final run; it is untouched by this change.
- [x] Shape: `release-shape`, `npm-pack-boot` and `cloud-release` (which runs `scripts/build-release.sh` in a
      copy and `npm pack` with lifecycle scripts) are green: the tarball carries `dist/cloud-runtime/*`, no
      `herdview/**`, no `dist/view-runtime/**`.
- [x] No live reference left. The grep that remains finds only: the guard in `src/host/main.ts` that refuses
      `HERDGATE_HOST_ADAPTER=herdview` by name, the three negative asserts, the URL prefix of v2's own
      `/herdview/vendor` route, and comments that say "v1's … gone with v1". `docs/research/**` and
      `docs/specs/**` keep their history as written.
- [x] README.md, DEPLOY.md, `plugin/agents/README.md`, `dist-readme.md` no longer offer v1.
- [x] `npm --prefix herdview_v2 run verify`: 62 jobs = 58 pass / 0 fail / 4 skipped (the four real-fixture
      suites, as before), 646 s — `catalog`, `cloud`, `fleet` and `first-run` among them.
- [x] `git merge-tree gate-data-plane remove-old-herdview`: no conflict with the other worker's branch.

## Comments

2026-12-20 — claimed (`bd72036f`), built in the worktree `/tmp/hv-rm-v1`, committed `4f563086` on
`remove-old-herdview`. Commands and logs: root `npm run check` →
`/tmp/hv-perf/rm-v1-root-check.log` (0); root `npm test` → `rm-v1-root-test.log` (1,140 / 1,124 / 0 / 16, 16 min
under load); v2 typecheck `rm-v1-v2-typecheck.log` (0), `rm-v1-v2-tc-test.log` (73), unit `rm-v1-v2-unit.log`
(1,994 / 1,993 / 0 / 1), build `rm-v1-v2-build.log`, verify `rm-v1-v2-verify.log` + `/tmp/hv-rm-v1-verify`.

Mistakes of mine on the way, each caught by a gate before the commit: removing the `view` branch took the
`}` that closed the `version` block with it (`bin/herdgate.mjs` did not load — 89 CLI tests red, `node --check`
on every touched `.mjs` from then on); a backtick inside a template literal in `hosts.ts`; a TypeScript
annotation in the plain `.mjs` installer; and `git add -A` took 220 screenshots the verify suites rewrite under
`docs/specs/**` — restored to `main` before the commit (0 docs files differ).

Not this ticket: merge, push, release, the deploy leftovers on the serving machine (README, "Out of scope").
