# 06 — The package's shape is decided and recorded

**Status:** done
**Wave:** 1
**Blocked by:** —
**Blocks:** —

The three plugin manifests say 0.13.1 / 0.13.3 / 0.13.3 while the package is 0.21.0 (the host plugin's
manifest was last bumped on 2026-11-24). The tarball ships `src/**/*.ts` and the two tsconfigs; the one
documented runner of a `.ts` file from an install is the standalone Mobile TUI publisher
(`src/host/mobile-tui.ts` — README, DEPLOY). `package.json` has no `exports`; nothing imports the package
as a library (the Quickstart uses `npx … cloud serve`).

- [x] `scripts/sync-plugin-versions.mjs` writes `package.json`'s version into the three plugin manifests;
      npm's `version` script runs it and stages the manifests, so `npm version` cannot leave them behind;
      `prepack` and `build-release.sh` run it; a test holds the manifests equal to the package version.
- [x] `tsconfig.host.json` compiles `src/host`, `src/agent` and `src/protocol` to `dist/host-runtime/`;
      `build:host` is part of `prepack` and `build-release.sh`; README and DEPLOY name the compiled entry
      for the Mobile TUI publisher.
- [x] `files` no longer ships `src/**/*.ts` or the tsconfigs, and ships `dist/host-runtime/**/*.js`; the
      release-shape tests say so.
- [x] `docs/adr/0004-one-npm-package.md` and `docs/adr/0005-what-form-code-ships-in.md` record the two
      decisions (one package whose interface is the `herdgate` command; plugins stay plain `.mjs`, the
      TypeScript is compiled before it ships).
- [x] `npm-pack-boot` and `cloud-release` green on a real tarball.

## Closing — 2026-12-21

Commit `accabbdb`.

- `scripts/sync-plugin-versions.mjs` wrote `package.json`'s 0.21.0 into the three manifests (they said
  0.13.3, 0.13.1, 0.13.3); it runs from npm's `version` script and stages the manifests, from `prepack`
  and from `build-release.sh`; `--check` for a test. `test/package-shape.test.ts` holds them equal.
- `tsconfig.host.json` + `scripts/build-host.mjs` compile `src/host`, `src/agent`, `src/protocol` to
  `dist/host-runtime/` (11 files; a specifier that reaches `plugin/server/ssh.mjs` is re-pointed, the
  rest is relative); `build:host` is in `prepack` and `build-release.sh`; README and DEPLOY name
  `dist/host-runtime/host/main.js` as the Mobile TUI publisher's compiled entry.
- `files` no longer ships `src/**/*.ts` or the tsconfigs; it ships `dist/host-runtime/**/*.js`. The
  release-shape and package-shape tests say so; `npm-pack-boot` (a real tarball) and `cloud-release`
  were green in the 48-test run of the package tests (0 fail). One narrowing: `npm-pack-boot` excludes
  `.ts` under `herdapp/` (vendored mod packages ship their source by design).
- ADRs `docs/adr/0004-one-npm-package.md` and `0005-what-form-code-ships-in.md`.
- Not in this ticket, found by it: `herdview_v2/` is still built into the tarball from a working tree's
  `.next`/`out-pkg` (`build-package.ts`), and the operator is not in the package (ticket 09).
- Root gate on the branch tip `8e152378`: `npm run check` 0 errors; `npm test` — 1,138 tests, 1,120 pass,
  0 fail, 18 skipped (690 s). On `main` at the release it was 1,121 / 1,104 / 17. The first full run
  of the branch (`a3ed4873`) had 2 red: `test/env-doc.test.ts` (the CLI's modules had moved under
  `src/host/`, so the names they read were filed under the wrong area — fixed in `544b4d64`) and one
  snapshot test in `agents-plugin.test.ts` that passes alone (106 / 106) and in the final run.
