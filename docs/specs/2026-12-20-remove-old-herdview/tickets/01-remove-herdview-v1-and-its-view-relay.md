# 01 — Remove Herdview v1 and its relay; `herdgate view` serves v2; move the vendor catalogs to v2

**Status:** done
**Wave:** 1
**Blocked by:** —
**Blocks:** —

Scope and numbers: `../README.md`. One integration branch, `remove-old-herdview`, from `main` @ `bd72036f`;
the code is two commits: `4f563086` (the removal) and `3238b438` (`herdgate view` → Herdview v2, the owner's
correction to the first). Merged on the owner's word.

## What changes

1. `git mv herdview/vendor/* herdview_v2/vendor/` — a rename; the 4,444 files stay byte-identical.
2. `git rm -r herdview` (what is left: 604 files), `src/host/herdview.ts`, the v1 `src/host/view.mjs` and
   `view.d.mts` (replaced by new files of the same names in `3238b438`), `plugin/server/herdview-relay.mjs`,
   `plugin/server/herdview-relay.d.mts`, `tsconfig.view.json`, `test/herdview-relay.test.ts`, the v1
   `test/view-command.test.ts` (written anew, same name, in `3238b438`).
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

The owner's correction, in `3238b438` — *"herdgate view phải thay bằng herdview_v2 chứ sao lại bỏ"* (README,
"Correction from the owner"):

11. `src/host/view.mjs` (new, 359 lines) and `src/host/view.d.mts`: the supervisor around
    `herdview_v2/server/main.ts`, with v1's command contract; default port 7475; `--dev`.
12. `bin/herdgate.mjs`: `view` is a known command again (help text, dispatch).
13. `herdview_v2/server/main.ts`: a listen error ends the start (exit 1).
14. `windows/install-cli.mjs` stages `src/host/view.mjs` for the per-user command.
15. Docs back in step with the code: README.md ("Web clients": from a checkout, from npm), DEPLOY.md,
    `dist-readme.md`, the comments in `scripts/build-release.sh` and `src/host/main.ts`.
16. Tests: `test/view-command.test.ts` (11) and `herdview_v2/test/server-main.test.ts` (1).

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
- [x] README.md, DEPLOY.md, `plugin/agents/README.md`, `dist-readme.md` no longer offer v1; README and DEPLOY
      say what `herdgate view` serves now and where it works from.
- [x] `herdgate view` on the second commit: starts Herdview v2 in the background on `--port 0` (996 ms to
      ready, measured by hand, then by the test), `/` and `/shell.json` answer 200, `/herdview/health` says
      `ok` with `hc` and `tui`, `status` repeats the four lines, `stop` ends in "Herdview stopped" and the run
      directory is gone; a missing `herdview_v2/`, a missing build, missing dependencies, `--port 70000`,
      `--scope read`, an unknown flag, words after `status` are each refused in one line; a taken port is
      refused in 941 ms (was: 30 s and the wrong words).
- [x] Eighteen mutants of `src/host/view.mjs` and one of `herdview_v2/server/main.ts` (the listen-error
      handler removed) each turn at least one test red, run against `3238b438`; the one that survived on
      purpose — `SIGINT` for `SIGTERM` — is equivalent (both end a Node process by default).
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

2026-12-20, the correction — committed `3238b438` in the same worktree. Logs in `/tmp/hv-perf/`:
`gate-view-{root-check,v2-typecheck,v2-tc-test,v2-unit,v2-clean-build}.log` (the v2 gates; the v2 code did not
change after them), `gate-view2-{root-check,shape,v2-verify,root-test}.log` (the final tree: check 0, verify
62 / 58 / 0 / 4 in 606 s, root test 1,151 / 1,135 / 0 / 16 in 831 s); mutants through `mut-run.sh`.

Mistakes of mine on the way, none reaching a commit: `pkill -f <pattern>` twice killed the shell running it
because the pattern was also in that shell's own command line (a bracket in the pattern, then an explicit pid
list, fixed it) — leftover servers from mutant runs were found with `ps` and killed by pid; three stale
assertions of mine failed before the code did (a log read before the stop, a fake `herdr` that had moved, a
"not found" case where the machine's real `herdr` was still on PATH); the busy-port stub exited 0 by itself
because nothing kept its loop alive, which hid a surviving mutant until the stub kept an interval like Next
keeps its handles; and `assert.throws(fn, /…/)` matches `String(error)`, not `message` — the matcher is
`{ message: /…/ }`. The verify suites rewrote 220 screenshots under `docs/specs/**` once more: restored
before the commit (0 docs files in it).

## Closing — 2026-12-20

Merged `a14dc5e9` ("Merge remove-old-herdview"); pushed with the stacked loop branch, `origin/main`
`afc1206e` → `a8700aa3`. The merged code is byte-identical to `3238b438` outside `docs/specs`. Every box
above is ticked.

Not this ticket: the release that carries it; the deploy leftovers on the serving machine (README, "Out of
scope" — they outlive the live checkout's move to `main`, since `herdview/` will be gone from the tree and
the ignored directories will not); and whether Herdview v2 should ever ship inside the npm package (README,
the correction's last two bullets) — still the owner's decision, asked again on 2026-12-20.
