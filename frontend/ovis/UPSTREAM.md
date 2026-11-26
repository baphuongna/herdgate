# Ovis upstream source

- Repository: https://github.com/devswha/ovis
- Commit: `fe3058a39947f73fdcca3ef50aaacb55dc5f326b`
- Commit date: `2026-11-26T11:49:40+09:00`
- Version: `0.5.9`
- License: [MIT](LICENSE)
- Excluded: `docs/`, `.github/`, `app/`
- Herdgate patches: `frontend/patches/0001-herdgate-access.patch`

Generated with `scripts/frontend/vendor-import.sh` using `git archive` from the
local bare mirror. [SOURCE-MANIFEST.txt](SOURCE-MANIFEST.txt) hashes the unpatched
image after the following renames, so upstream ignore rules do not apply in Herdgate.

| Upstream path | Image path | SHA-256 of the original |
| --- | --- | --- |
| `.gitignore` | `.gitignore.upstream` | `237c980e2507fe671d7fb5ad6b46e734d9370274f1aa84eab5bd1ea40216d150` |
| `crates/acp-keeper/.gitignore` | `crates/acp-keeper/.gitignore.upstream` | `306fd52e74fca6746e12acc750f232de15e71da917756a1270d74c91f5eb7368` |
| `crates/ovis-tui/.gitignore` | `crates/ovis-tui/.gitignore.upstream` | `f722ddd9da7ac5cae5a4b9a93ecd0fa8b2c4b3021e24975b73836b5c57222c58` |
| `crates/pty-sidecar/.gitignore` | `crates/pty-sidecar/.gitignore.upstream` | `306fd52e74fca6746e12acc750f232de15e71da917756a1270d74c91f5eb7368` |

## Build expectations

`frontend/DIST-MANIFEST.sha256` records the SHA-256 of every file in the
pristine dist. Keep it for the reference build; a patched image uses the separate
`frontend/PATCHED-DIST-MANIFEST.sha256`. `$T/ovis-build.git` is disposable
Git metadata, not source: delete it when no build is running and the next build
will recreate it from the mirror.

## Typecheck baseline

This image keeps `relay/` and `site/` for imports by upstream tests. Upstream
typecheck passes on the full pin. With `app/` excluded there are four measured
diagnostics from missing `app/electron` imports in `scripts/plugin.ts`,
`src/components/UpdateControls.test.tsx`, `server/herdr-core/install.test.ts`
and `server/updater-plugin-binary.test.ts`. Run the upstream typecheck in a
disposable tree: it emits vendor declarations.

## Re-pin and patch

Update the local bare mirror and the pin in `scripts/frontend/ovis-common.sh`.
Preserve the old image before re-importing: the importer will not overwrite a
non-identical tree. Keep the generated manifest for the pristine image. Record
any Herdgate changes as `frontend/patches/000N-*.patch` (outside this image),
apply them with `git apply --3way` from the repository root. Replace `none.`
in the patch list above with comma-separated, backtick-quoted repo-relative patch
paths in application order. List the affected paths (relative to `frontend/ovis`,
one per line) in `frontend/PATCHED-FILES.txt`. Review and re-run vendor and build checks
on each re-pin. Do not put Herdgate patches in Ovis's own `patches/` directory.

### Patch 0001: Herdgate access

`0001-herdgate-access.patch` is `git diff HEAD` of the paths in
`frontend/PATCHED-FILES.txt`, taken with the build cache's Git metadata
(`GIT_DIR=$T/ovis-build.git GIT_WORK_TREE=frontend/ovis`), so its base is the pin.
It lets the server recognize Herdgate's proxy. The supervisor creates a unique `0600`
handoff file per spawn in its `0700` state directory and passes only its path in
`HERDGATE_PROXY_SECRET_FILE`. `server/access.ts` validates the file, unlinks it and
loads exactly 64 hex characters into memory once at startup. A configured invalid
handoff aborts startup; without a handoff, standalone access is unchanged. The
supervisor removes any remaining file on readiness or teardown. The server believes
`x-herdgate-proxy` (compared in constant time) together with `x-herdgate-access:
drive|watch` from a loopback peer only; `decideAccess`
grants that before every credential of Ovis's own, `server/dispatch.ts` asks for it,
and `shared/access.ts` adds `herdgate` to `AccessVia`. Four files outside that list
are forced by upstream checks: `src/components/DevicesPanel.tsx` (`VIA` is a
`Record<AccessVia, string>`: the typecheck fails without `herdgate`) and
`src/lib/i18n/devices.{ko,ja,zh}.ts` (`src/lib/i18n.test.ts` requires every `VIA`
label in each dictionary). Upstream's typecheck of the patched image shows the four
baseline diagnostics above and nothing else.
