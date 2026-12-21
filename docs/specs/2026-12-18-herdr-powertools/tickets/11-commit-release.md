# 11 — Commit and release

**Status:** needs-triage. **Wave:** 4. **Blocked by:** nothing. **Blocks:** nothing.

Spec: [README](../README.md) Q1, Q7.

## What

The commit is done (four commits on `main`, see Comments). What the owner still decides: the version bump (a new
CLI subcommand and 3.9 MB of mods in the npm package is a minor), the release, and whether the host ZIP
(`scripts/build-host-bundle.sh`) should carry `bin/herdgate.mjs` + `herdapp/` too — today it carries neither, so
`herdgate mods` exists only in the npm package and in a checkout.

## Comments

**Committed 2026-12-18, four commits on `main`, not pushed:** `3548a987` chore(herdapp) — the tree as upstream has it
at `5b698f57`, so the next commit is the diff of ours; `0de22e00` feat(herdapp) — Pi, Oracle, no spotify-mini; `00dd39e7`
feat(mods) — `herdgate mods`; then the docs commit (this folder, ADR 0003, GLOSSARY, the report).

Before committing: `LC_ALL=C node --test herdapp/packages/*/mods/*/*.test.mjs` → 888 / 869 pass / 0 fail / 19 skip;
`python3 docs/check-shared.py` → 0; `python3 docs/gallery.py --check` → 17 packages, 0 stale; `node --test test/*.test.ts` →
1152 / 1136 pass / 0 fail / 16 skip (764 s); `npx tsc -p tsconfig.json` → 0; `release-shape` 5/5; no `*.d.ts`,
`jsconfig.json` or `__pycache__` staged (1896 files in the first commit = the pristine tree).

Still open here: the version bump and the release, and whether the host ZIP should carry `bin/herdgate.mjs` + `herdapp/`.

**Follow-up (same day, owner: "check sao chạy báo lỗi nhỉ"):** an installed Windows CLI release
(`%LOCALAPPDATA%\Herdgate\cli\releases\tui-…`, staged by `windows/install-cli.mjs` `inputs()`) carried `bin/`
but neither `herdapp/` nor `mods.manifest.json`, so `herdgate mods` said "no Herdr mods under …". `inputs()` now
stages the same set as the npm `files` (1675 files: mods runtime, layouts, keys, `docs/*.md`, `docs/agents/*.md`,
helper Go sources — no tests, stubs, images or screenshots), guarded for bundles made before this; the missing-tree
error names the fix; `test/windows-cli.test.ts` has a test that stages a release and runs `mods list --json`
from inside it. Releases already installed stay without the tree until reinstalled from a newer package.

## Acceptance

- [ ] Before any commit: `LC_ALL=C node --test herdapp/packages/*/mods/*/*.test.mjs` (888 / 869 / 0 / 19),
      `python3 docs/check-shared.py`, `python3 docs/gallery.py --check` in `herdapp/`;
      `node --test test/*.test.ts` and `npx tsc -p tsconfig.json` at the root (1152 / 1136 / 0 / 16).
- [ ] No generated `*.d.ts` / `jsconfig.json` in the commit (`herdapp/.gitignore` covers them; check anyway).
- [x] The owner's go for the commit ("commit", 2026-12-18); never pushed without the owner's word.
- [ ] The ZIP question answered in this ticket and in `dist-readme.md`.
