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
scripts/frontend/build-frontend.sh                     # frontend/ovis/dist/
scripts/frontend/build-frontend.sh --check             # compare every file with the committed SHA-256 manifest
scripts/frontend/build-frontend.sh --reference --out /tmp/ovis-reference-dist
HERDGATE_FRONTEND_BUILD=1 node --test test/frontend-build.test.ts
scripts/frontend/smoke-frontend.sh "$HERDR_SOCKET_PATH"   # only /api/health and / on an isolated loopback port
```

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

The smoke boots the vendored server with disposable HOME/state and no network
other than its private loopback. It gets `/api/health` and `/`, reports only their
status and the Herdr protocol, then checks that the port closed.
