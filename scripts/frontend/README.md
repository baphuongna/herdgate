# Ovis vendor image and offline build

Use Linux with Node 22, Bash, Git, GNU userland, `flock`, Python 3 and `bwrap`
with network/PID namespaces enabled. The local toolchain is
`$HOME/.cache/herdgate-console-toolchain` (override with
`HERDGATE_FRONTEND_TOOLCHAIN`). It must already contain `ovis-pin.git`,
`bun-bin/bun` (1.4.4), `registry-stub.py` and `local-registry/`. These scripts
never fetch the mirror or registry assets. The offline Bun install itself is
the dependency preflight; a missing tarball is an error, not an online fallback.

```sh
scripts/frontend/vendor-import.sh                       # no-op if identical; preserves local build outputs
scripts/frontend/build-frontend.sh                     # frontend/ovis/dist/ (the patched image, upstream app)
scripts/frontend/build-frontend.sh --check             # compare every file with the committed SHA-256 manifest
scripts/frontend/build-frontend.sh --fork --out DIR    # F3: the fork's app bundle and worker (see "Two lanes")
scripts/frontend/build-frontend.sh --fork --check --out DIR
scripts/frontend/build-frontend.sh --reference --out /tmp/ovis-reference-dist
HERDGATE_FRONTEND_BUILD=1 node --test test/frontend-build.test.ts
node --test test/frontend-vendor.test.ts test/main-fork.test.ts   # the series on the pin, the fork's gate and build id
HERDGATE_FRONTEND_TEST_FORK_DIST=/tmp/fork-dist node --test test/main-fork.test.ts   # + the fork dist's stamped build id
HERDGATE_FRONTEND_TEST_OVIS_DIR=$PWD/frontend/ovis TEST_HERDR_BIN=/path/to/herdr \
  node --test test/frontend-fork-profile.test.ts     # the server under both proxy roles; the bridge entry's refusal
scripts/frontend/smoke-frontend.sh "$HERDR_SOCKET_PATH"   # the fork's server refuses without its marker, then /api/health and /
node scripts/frontend/acceptance.mjs                     # F2c: Chrome over CDP on two private Herdr fixtures
node scripts/frontend/inventory.mjs                      # F2c: private filesystem, REST/RPC, CSP, PTY and systemd probes
node scripts/frontend/f3-browser.mjs                     # F3: the fork's app in Chrome, both roles, and the worker upgrade
node scripts/frontend/f3-legacy-state.mjs                # F3: the server alone under strace on seeded legacy canaries
node scripts/frontend/f3-projection.mjs                  # F3: the image without relay/ and site/ boots and serves
node scripts/frontend/f3-evidence.mjs                    # F3: counts-only index of the above into f3-cloud-cut.json
node scripts/frontend/f4b-browser.mjs                     # F4b: the fork's app in Chrome under the usage vendor lock
TEST_HERDR_BIN=/absolute/path/to/herdr node scripts/frontend/machine-tree-browser.mjs  # F6a: native saved catalog and sidebar tree
```

## The usage vendor lock (F4b)

`HERDGATE_FRONTEND_USAGE_VENDORS` = `off` (default) | `on` is the Herdgate supervisor's
setting (`src/frontend/config.ts`): `on` puts exactly `HERDGATE_FORK_USAGE_VENDORS=1` into
the Ovis child's env, `off` never does, anything else refuses to start the frontend. The
fork server latches it once at boot (`server/fork.ts`): locked builds no provider, no Hub
client and no sign-in service, answers the eight vendor routes `403 usage_vendors_locked`
for every method before auth, and reports `{ providers: [], vendors: "locked" }` on
`/api/usage`; the app learns the state from `GET /api/herdgate/fork` and renders no vendor
control while it is not `unlocked`. `herdgate frontend status --json` reports
`usage_vendors: "off" | "on"`. `node scripts/frontend/f4b-browser.mjs` audits the app's
gating in Chrome (spec E8).

## Native remote TUI (F6b prototype)

Both grants are unset by default. See [the F6b spec](../../docs/specs/2026-11-27-herdgate-native-remote.md)
for the supervisor settings and gates. The web TUI runs Herdr's own `herdr --remote`
client, so the remote machine's publisher is unchanged. The test uses a private Linux
publisher, a simulated Windows publisher, Gate, SSH key, saved profile and named Herdr
session, and drives the real Herdr client through both.
It writes only to the fixture pane. Do not point it at a live endpoint. Build
with `--fork` first; use Node 22, Herdr 0.9.5, `tmux`, OpenSSH, `bwrap` and Chrome.

```sh
bwrap --die-with-parent --unshare-net --ro-bind / / --dev /dev --proc /proc --bind /tmp /tmp \
  --unsetenv HERDR_TEST_LIVE --setenv TEST_HERDR_BIN /absolute/path/to/herdr --setenv TEST_HERDR_BROWSER 1 \
  --chdir "$PWD" -- node --test test/herdr-tui-e2e.test.ts test/herdr-bridge.test.ts test/frontend-service-proxy.test.ts test/frontend-remote-tree.test.ts
```

The Windows bootstrap case is simulated with the real Herdr client. It does not
establish laptop, phone or production readiness.

## Two lanes (F3)

The vendor image carries patches `frontend/patches/0001`–`0010` (`frontend/ovis/UPSTREAM.md`;
0004 and 0005 came out of review round 1: the app's gate and sign-in capture, and a
test-only environment for one upstream bridge test; 0006 out of review round 2: the build id
covering the worker and riding in index.html, and the hosted relay shell retired whole;
0007 the usage vendor lock of F4b above; 0008 the Herdgate web identity and always-visible local machine header; 0009 the saved Herdr machine tree; 0010 the remote tree and native TUI entry).
**Pristine/reference lane**: `--reference` builds the untouched pin and checks
`frontend/DIST-MANIFEST.sha256`; the vendor build without `--fork` is the patched
*server* with the upstream app, checked against `frontend/PATCHED-DIST-MANIFEST.sha256`.
Upstream's own tests run unpatched behavior with `OVIS_FORK_TESTS_PRISTINE=1`
(`server/seen-shutdown.test.ts` passes it to its own bridge subprocess: patch 0005,
test-only; the fork lane refuses that entry's options, measured in
`test/frontend-fork-profile.test.ts`).
**Fork lane**: `--fork` sets `HERDGATE_FORK_BUILD=1` in the sandbox alone, which the
vendor's `vite.config.ts` and `public/sw.js` read as the build-time flag (the app's
cloud entrypoints left out, the hooks that asked retired routes off, the worker
without push handlers and with the identity handshake). Its dist is checked against
`frontend/FORK-DIST-MANIFEST.sha256`. The fork's *server* is decided at run time by
the supervisor's child environment alone (`HERDGATE_FORK=ovis-local-only`, fail closed:
`scripts/frontend/smoke-frontend.sh` shows both refusals). `--fork` never combines with
`--reference`, and `--out` must be outside the image. Record a fork dist once with
`node scripts/frontend/vendor-manifest.mjs manifest DIR > frontend/FORK-DIST-MANIFEST.sha256`.

`--out DIR` copies the result to a new or empty directory outside the vendor
image. `--reference` builds a full, untouched `git archive` of the pin in a
temporary directory. Without `--out`, its output is discarded at exit (after
`--check`, if requested). To compare per-file hashes or review a new reference
manifest, use `node scripts/frontend/vendor-manifest.mjs manifest DIR`.
`--check --reference` always checks the pristine `frontend/DIST-MANIFEST.sha256`.
Once `frontend/PATCHED-FILES.txt` declares patches, the vendor build's `--check`
uses `frontend/PATCHED-DIST-MANIFEST.sha256` instead (never overwrite the baseline).
A patched source differs from the pin, so its dist differs too: record the patched
build once in `PATCHED-DIST-MANIFEST.sha256`. `vendor-patches.mjs` accepts a source
delta only when reversing the patch series on the working tree recovers the pinned
hashes and re-applying it to the pinned bytes reproduces the working tree exactly.

`$T/ovis-build.git` (`$T` = toolchain directory) is disposable metadata: the
builder recreates it from the local mirror when absent. Do not remove it while
building. Only the build cache's Git index, sparse patterns and excludes are
adjusted; sparse checkout never runs against the actual build source. In a
vendor build the original `.gitignore` paths are excluded **only** when their
renamed equivalents match the pinned Git blobs. Other source changes, including
a change to a renamed `.gitignore`, stay visible to upstream `git status` and
produce `dirty:true` in `dist/build.json`. Administrative files and generated
outputs are ignored for this status, not for Herdgate's vendor checks.

Bun and its loopback registry run in the same unshared network namespace during
install. Build also runs without network access, with no Node executable on the
sandbox PATH. Bun dotenv loading is disabled and root `.env*` is rejected so Vite
cannot read checkout-specific flags. Source and toolchain are read-only mounts;
only `node_modules/`, `dist/` and disposable `HOME`, `BUN_INSTALL`, `TMPDIR` are
writable. On cancellation the builder stops and reaps the sandbox before removing
partial outputs. Delete a stale `node_modules/` to trigger the pinned reinstall.

Both F2c scripts use unique private fixture roots and verify ownership of their
Herdr sockets. They ignore inherited Herdr routing; `TEST_HERDR_BIN` optionally
selects the executable. Acceptance uses separate `watch` and `drive` fixtures
and Chrome's DevTools pipe (no debugging port). It exits nonzero if a required
row, service health, or cleanup fails, and writes only filtered results and the
17-row matrix to `experiments/ovis-fork/evidence/f2c-acceptance.json`. No live
watch run is part of this script; that measurement requires controller review.
Inventory records the cold boot's legacy config footprint in a disposable home,
REST/RPC worktrees, proxied vs direct CSP, and actual Node and offline-built Rust
PTY hosts on the same 253×78 pane. Transient `systemd-run --user` probes check
property enforcement without modifying a service. Results go to
`experiments/ovis-fork/evidence/f2c-inventory.json`.

The smoke boots the vendored server with disposable HOME/state and no network
other than its private loopback. It first boots it twice without its marker (absent,
and empty) and requires a nonzero exit before any listener, then boots it with
`HERDGATE_FORK=ovis-local-only`, gets `/api/health` and `/`, reports only their
status, the Herdr protocol and the two refusal exit codes, then checks that the port
closed.

The F3 browser audit serves the image's own `dist` (build it with `--fork` and copy it
to `frontend/ovis/dist`) through the real supervisor and proxy on a private Herdr
fixture, in a fresh headless Chrome over the DevTools pipe, per role (watch, drive):
mount, Herdgate brand and machine header (desktop and phone-width drawer), every Settings page, stale cloud data in localStorage, 30 s of use, a warm
reload, a server restart, and the worker's behavior on synthetic `push`,
`pushsubscriptionchange` and `notificationclick` events fired inside it. Once, the
upgrade boundary: the same origin serves the pristine build (its worker installs;
IndexedDB and localStorage are seeded), then the fork's app; the page must draw only
under the fork's worker. It writes counts and route names only to
`experiments/ovis-fork/evidence/f3-browser.json` and exits nonzero on any request to a
retired route, any non-origin request, any uncaught exception, any defect line, a page
not drawn, or a failed cleanup. `HERDGATE_FRONTEND_TEST_PRISTINE_DIST` names the
pristine dist for the upgrade (default `/tmp/hg-f3/pristine-dist`). The audit serves
the fork's dist from `frontend/ovis/dist` (build `--fork --out DIR`, copy it there,
restore the vendor dist afterwards). It also checks that every handshake it observes
carries the served worker's own `BUILD` and the page's `herdgate-fork-build` meta id
(mount, warm reload and the upgrade), counts
the cloud chunks the fork page loads (`SignInReturn-*.js`, `boot-*.js`, `shell-*.js`:
zero), and runs once from an insecure origin (`http://f3-insecure.test:<port>`, a
name Chrome maps to loopback: no secure context, no service worker container), where
the page must show the gate's secure-context message, draw nothing and ask nothing.
The verdict is `passed` only when the insecure-origin run and the upgrade both ran (a
phase not run leaves it `incomplete`, exit nonzero).

The legacy-state proof boots the fork's server alone, the way the supervisor
starts it, under `strace -f` (`%file,read,execve,connect,listen`, `-s 0`: paths
and counts, never data) with a disposable state and HOME seeded with 42 canary
records under their upstream names (devices, account-*, relay identity, join
notices, tailnet nodes, push, telemetry, `~/.ovis`, `~/.ssh/config`). It hashes
the tree before, after 60 s, and after the stop; every `read` is attributed to
its path through the `openat` descriptor table per process. It exits nonzero on
any canary open or read, any legacy helper (`tailscale`, `ssh*`, updater,
remote entry), any non-loopback `connect`, any changed seeded file, or an added
file outside the local product records and Bun's own cache. The projection
proof copies the image without `relay/` and `site/` (their `node_modules` and
`dist` linked), checks that no file under `server/`, `shared/` or `src/` imports
either, and boots the fork's server from the copy. Both write counts to
`experiments/ovis-fork/evidence/f3-{legacy-state,projection}.json`; the Herdr
socket is a private fixture's (`HERDR_TEST_LIVE=1` is refused). Run the legacy-state
proof offline, in a network namespace of its own (the JSON records what procfs shows
it: interfaces and routes, `netns.offline`):

```
bwrap --unshare-net --ro-bind / / --dev /dev --proc /proc --bind /tmp /tmp \
  --bind "$PWD/experiments/ovis-fork/evidence" "$PWD/experiments/ovis-fork/evidence" \
  --setenv TEST_HERDR_BIN /path/to/herdr --chdir "$PWD" \
  node scripts/frontend/f3-legacy-state.mjs
```

