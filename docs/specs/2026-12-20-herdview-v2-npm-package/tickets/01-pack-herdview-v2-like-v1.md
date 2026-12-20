# 01 — Pack Herdview v2 as v1 was: a static build and its server in the npm package, served by `herdgate view`

**Status:** done
**Wave:** 1
**Blocked by:** —
**Blocks:** —

Scope and numbers: `../README.md`. One integration branch, `package-herdview-v2`, from `main` @ `81ae49c4`;
the code is seven commits and the merge with `main` @ `17bb0993`:

| Commit | What |
| --- | --- |
| `48f05dbe` | herdview_v2: the `HERDVIEW_V2_PACKAGE` static build (`scripts/build-package.ts`), `server/app-policy.ts`, `server/static-app.ts`, `server/main.ts`'s two ways, `adapter/quota.ts`'s two places, `.npmignore`; tests 8 + 3 |
| `2bf3df5c` | the package: `build:view`, `prepack`, `files`, `tsconfig.view.json`, `build-release.sh`; `src/host/view.mjs`'s second place; `windows/install-cli.mjs`; tests `view-command` +2, `release-shape`, `npm-pack-boot` |
| `e7e2cde5` | README, DEPLOY, dist-readme: the package carries v2 |
| `d24cbe50` | test: the staged release carries v2 whole or not at all |
| `b044ca7d` | merge: main (gate-data-plane) into the branch — `package.json` only, different lines |
| `db5eb77a` | test: the release set builds in a copy that has `herdview_v2`'s dependencies (`test/util2.ts` `exportTree` copies them); README, DEPLOY: the release worktree's second `npm ci` |
| `80e82353` | `herdgate view`'s help line names the third place; `windows/install-cli.d.mts` |
| `ecc07855` | view: `HERDVIEW_V2_STATIC` is the command's to set — one in the environment does not reach a checkout's server; `view-command` +1 |

## What the user gets

`npx --yes @bom0792/herdgate@latest view` — and the Windows per-user `herdgate view` — serve Herdview v2
from an install: no checkout, no `next`, Node ≥ 22.20.0 (the package's `engines`). `--dev` and changes to
the app's sources still need a checkout, and a checkout beside the command is served in preference.

## Acceptance

- [x] From an install of the **real tarball** (packed from a copy of the tree with its lifecycle scripts),
      laid out like a registry install, `herdgate view` runs from outside the package and serves v2: a
      document with its own hashes, `/machines/<id>`, `shell.json`, a 404; it names the package's
      `out-pkg/`; nothing says "requires Node.js 22.18" or "is TypeScript" — `test/npm-pack-boot.test.ts`, 1/1.
- [x] The compiled server finds the package's usage read (`plugin/server/quota.mjs`, four levels up) —
      `loadQuotaModule()` from the install, `npm-pack-boot`.
- [x] Of `herdview_v2/` only `out-pkg/` ships; nothing of v1 or `view-runtime` comes back through a glob —
      `npm-pack-boot`, `test/release-shape.test.ts` on the built tarball.
- [x] The static server never loads `next` — `herdview_v2/test/server-static.test.ts` (a resolve hook
      that refuses it), and a directory without a hash record is refused in the words of what is missing.
- [x] Documents with their hashes, the machine document, immutable assets, `/shell.json` and `/sw.js`
      revalidated, traversal/dotfile/unknown → the `_not-found` document, POST → 405 —
      `herdview_v2/test/static-app.test.ts`, 8.
- [x] A checkout is still served as before; the package's build only when there is none; half of it is
      refused; `HERDVIEW_V2_STATIC` from the environment reaches no checkout's server — `test/view-command.test.ts`, 14.
- [x] The Windows per-user CLI stages it whole or refuses naming the file — `test/windows-cli.test.ts`.
- [x] Root `npm run check` cold: 0 errors. `herdview_v2` `typecheck`: 0 errors. `typecheck:test`: the
      branch adds no error to `main`'s 66 (file + code + message).
- [x] `herdview_v2` suite on the merged tree: 1,996 — 1,993 pass, 2 fail, 1 skipped; the two fail on
      `main` too (`test/device-store.test.ts:138,159` under `umask 0002`: "… is readable by others").
- [x] Root suite on the merged tree (`ecc07855`): 1,121 — 1,105 pass, 0 fail, 16 skipped (the e2e tests
      that want a real Pi or Herdr binary), 814 s.
- [x] Merged into `main` (`23192061`), released and published as 0.21.0 (`422ebdfc`, `v0.21.0`) — on the
      owner's "1 + 2" (README, "Merged and released").

## Comments

- 2026-12-20 — the build in the test's copy failed at prerender through a dozen tries; the cause was
  two copies of `next` in one build (`.bin/*` links made absolute by the copy). The whole path is in
  `../README.md`, "The build that failed in a copy". Fixed by `verbatimSymlinks: true` in the test's copy;
  no product code changed for it.
- 2026-12-20 — `npm pack --json` stopped parsing once `prepack` built Next (foreground scripts); the test
  packs with `--foreground-scripts=false`.
- 2026-12-20 — gates, commands and logs: `../README.md`, "Gates"; logs under `../evidence/`.

## Closing — 2026-12-20

- Commits: `48f05dbe`, `2bf3df5c`, `e7e2cde5`, `d24cbe50`, `b044ca7d` (merge of `main`), `db5eb77a`,
  `80e82353`, `ecc07855` — the branch `package-herdview-v2`, pushed; merged into `main` as `23192061`
  (`--no-ff`). Released as 0.21.0: bump `422ebdfc`, tag `v0.21.0`, published 22:04:54; record
  `rel_422ebdf_0.21.0` — bump, tag, package, registry pass.
- Commands, on the merged tree (`ecc07855`) and again on the tag in a fresh worktree (`422ebdfc`):
  `npm run check` — 0 errors both times; `npm test` — 1,121: 1,105 pass / 16 skipped, then 1,104 pass /
  17 skipped (a clean tree has no `herdview_v2/.next` for the one test that wants it), 0 fail both times;
  `npm --prefix herdview_v2 run typecheck` 0 errors, `typecheck:test` 66 = `main`'s 66, `npm --prefix
  herdview_v2 test` 1,996 — 1,993 pass, 2 fail (`test/device-store.test.ts:138,159`, red on `main` too
  under `umask 0002`), 1 skipped; `npm run build:release` 47 s, `SHA256SUMS` 3/3; the tarball audited
  whole (`../evidence/release-0.21.0.log.txt`); an install from the registry and `herdgate view` from it.
- Left open, not this ticket's: the laptop (Node 22.14.0 against the package's ≥ 22.20.0); the two
  device-store tests under `umask 0002`; `typecheck:test`'s 66-error baseline.
