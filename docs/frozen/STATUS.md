# Frozen after 0.24.17 (`44dc1c7e`)

The old [README](README.md) and [publisher manifest](publisher.toml) are historical snapshots, not installation instructions. For a complete old distribution use the matching revision, not an old build script against current sources.

| Frozen | Source kept for reference |
|---|---|
| Gate, protocol, relay SDK, PWA and admin | `src/cloud/`, `src/protocol/`, `src/agent/`, `src/dev/`, `src/web/` |
| SSH, Mobile, publisher, remote CLI, host panel and mirror | `src/host/` remote commands and TS publisher, `plugin/server/` publisher and transports, `plugin/mirror/`, `app-mod/`, `templates/`, Windows publisher utilities |
| Full Herdview, including PTY, both backends, bridge, operator and web workbench | `herdview_v2/`, `src/host/view.mjs`, `scripts/build-view.mjs` |

Active: `src/cli/main.mjs` lists the local CLI; `package.json#files` controls npm and local installer assets. `src/install/windows.mjs` only switches the command junction. Wake hooks, quota and Pi helpers remain independent of the archived publisher. Herdr App's **18 Desktop packages (20 mods)** under `herdapp/` are separate from the web workbench.

`npm test` runs `test/*.test.ts` and the Desktop Mods tests. `npm run check` type-checks `test/`. See [local integration checks](../local-checks.md). `test-frozen/` holds historical remote tests and fixtures, not a runnable suite against the new distribution. The root lock no longer includes SSH, WebSocket or QR code packages. To reproduce an old remote build or run its tests, use the full revision `44dc1c7e` and its lockfile in a separate checkout. No credentials, services, or installed copies are deleted by this change.
