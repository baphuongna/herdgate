# Verifying local Herdr support

Use Node 22.20+ and run from the repository root. Don't install a test package globally, link a development checkout into the live registry, or stop an existing server.

| Check | What it proves |
|---|---|
| `npm ci --ignore-scripts` then `npm run check` | Reproducible dependencies without skills setup; type checks for test callers. |
| `npm test` | Combined TAP for `root-unit`, including `test/*.test.ts` and all `herdapp/packages/*/mods/*/*.test.mjs`. Environment-dependent tests can skip. |
| `npm run test:agents` / `npm run test:mods` | Focused runs, not replacements for `root-unit`. |
| `(cd herdapp && python3 docs/check-shared.py)` | Shared Desktop helper copies agree. |
| `(cd herdapp/packages/database-explorer/helper && go test ./...)` | Go helper behavior; distinct from cross-compiling the binaries. |

## Test the actual npm artifact on Linux

`npm run build:release` needs Go 1.24+ and produces a fresh folder. The shell below also verifies that the per-user install doesn't have to resolve the original npm tree. It doesn't run npm lifecycle hooks at installation. Set `TEST_HERDGATE_CLI` to the absolute `.mjs` entry, not a `.cmd` launcher.

```sh
set -eu
scratch=$(mktemp -d)
npm run build:release -- "$scratch/release"
(cd "$scratch/release" && sha256sum -c SHA256SUMS)
npm install --ignore-scripts --no-audit --no-fund --prefix "$scratch/npm" "$scratch/release/"*.tgz
HERDGATE_NO_SKILLS=1 HERDGATE_NO_PI_SKILLS=1 \
  "$scratch/npm/node_modules/.bin/herdgate" install --root "$scratch/cli"
mv "$scratch/npm" "$scratch/not-on-path"
export TEST_HERDGATE_CLI="$scratch/cli/command/bin/herdgate.mjs"
node scripts/smoke-herdr.mjs "$TEST_HERDGATE_CLI"
```

The smoke harness needs `herdr`, `herdr-app`, `hc`, `xvfb-run`, `xauth`, `dbus-run-session` and a working Linux renderer. It builds a private home, registry, runtime directory, TUI server and display. Quota checks start disabled. It verifies 18 packages, 20 mod checks (including the link handler without `main.js`), an App workspace, **both** the status bar's open-worker read and the Workers panel's history read, and Go To. No Pi or model is needed. This does not exercise real account credentials, data sources or Windows junctions.

For the live worker flows, install `tmux` and a compatible Pi CLI. These use an offline fixture provider, not a provider account. They start new temporary servers and process their own callbacks. Run separately from CPU-heavy builds so TTY deadlines remain meaningful:

```sh
TEST_HERDR_BIN="$(command -v herdr)" TEST_PI_BIN="$(command -v pi)" \
  node --test --test-concurrency=1 test/herdr-isolated-env.test.ts test/agents-plugin-e2e.test.ts
```

Check that the three worker scenarios ran rather than skipped: cross-Space delivery and crash recovery, resuming the same conversation after provider failure, and a Lead/Peer run through acceptance and merge in a temporary repository. Remove only the new scratch directory when finished. A pass is not a publication, deployment, or proof of other platforms.
