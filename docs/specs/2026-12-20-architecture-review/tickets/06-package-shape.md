# 06 — The package's shape is decided and recorded

**Status:** ready-for-agent
**Wave:** 1
**Blocked by:** —
**Blocks:** —

The three plugin manifests say 0.13.1 / 0.13.3 / 0.13.3 while the package is 0.21.0 (the host plugin's
manifest was last bumped on 2026-11-24). The tarball ships `src/**/*.ts` and the two tsconfigs; the one
documented runner of a `.ts` file from an install is the standalone Mobile TUI publisher
(`src/host/mobile-tui.ts` — README, DEPLOY). `package.json` has no `exports`; nothing imports the package
as a library (the Quickstart uses `npx … cloud serve`).

- [ ] `scripts/sync-plugin-versions.mjs` writes `package.json`'s version into the three plugin manifests;
      npm's `version` script runs it and stages the manifests, so `npm version` cannot leave them behind;
      `prepack` and `build-release.sh` run it; a test holds the manifests equal to the package version.
- [ ] `tsconfig.host.json` compiles `src/host`, `src/agent` and `src/protocol` to `dist/host-runtime/`;
      `build:host` is part of `prepack` and `build-release.sh`; README and DEPLOY name the compiled entry
      for the Mobile TUI publisher.
- [ ] `files` no longer ships `src/**/*.ts` or the tsconfigs, and ships `dist/host-runtime/**/*.js`; the
      release-shape tests say so.
- [ ] `docs/adr/0004-one-npm-package.md` and `docs/adr/0005-what-form-code-ships-in.md` record the two
      decisions (one package whose interface is the `herdgate` command; plugins stay plain `.mjs`, the
      TypeScript is compiled before it ships).
- [ ] `npm-pack-boot` and `cloud-release` green on a real tarball.
