# Ovis upstream source

- Repository: https://github.com/devswha/ovis
- Commit: `fe3058a39947f73fdcca3ef50aaacb55dc5f326b`
- Commit date: `2026-11-26T11:49:40+09:00`
- Version: `0.5.9`
- License: [MIT](LICENSE)
- Excluded: `docs/`, `relay/`, `site/`, `.github/`, `app/`
- Herdgate patches: none (F2a).

Generated with `scripts/frontend/vendor-import.sh` using `git archive` from the
local bare mirror. [SOURCE-MANIFEST.txt](SOURCE-MANIFEST.txt) hashes the unpatched
image after the following renames, so upstream ignore rules do not apply in Herdgate.

| Upstream path | Image path | SHA-256 of the original |
| --- | --- | --- |
| `.gitignore` | `.gitignore.upstream` | `237c980e2507fe671d7fb5ad6b46e734d9370274f1aa84eab5bd1ea40216d150` |
| `crates/acp-keeper/.gitignore` | `crates/acp-keeper/.gitignore.upstream` | `306fd52e74fca6746e12acc750f232de15e71da917756a1270d74c91f5eb7368` |
| `crates/ovis-tui/.gitignore` | `crates/ovis-tui/.gitignore.upstream` | `f722ddd9da7ac5cae5a4b9a93ecd0fa8b2c4b3021e24975b73836b5c57222c58` |
| `crates/pty-sidecar/.gitignore` | `crates/pty-sidecar/.gitignore.upstream` | `306fd52e74fca6746e12acc750f232de15e71da917756a1270d74c91f5eb7368` |

## Re-pin and patch

Update the local bare mirror and the pin in `scripts/frontend/ovis-common.sh`.
Preserve the old image before re-importing: the importer will not overwrite a
non-identical tree. Keep the generated manifest for the pristine image. Record
any Herdgate changes as `frontend/patches/000N-*.patch` (outside this image),
apply them with `git apply --3way`, update this patch list and list the affected
paths in `frontend/PATCHED-FILES.txt`. Review and re-run vendor and build checks
on each re-pin. Do not put Herdgate patches in Ovis's own `patches/` directory.
