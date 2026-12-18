# 05 — `herdgate mods`: one live list

**Status:** done. **Wave:** 2. **Blocked by:** 01 (done). **Blocks:** 06, 11.

Spec: [README](../README.md) Q7. Result: report §7.6.

## What

`bin/mods.mjs` (+ `.d.mts`), `mods.manifest.json`, dispatch in `bin/herdgate.mjs`, the `herdapp/` runtime in the
npm `files`. In a terminal: the packages with their state, a cursor, a mark per row (install / remove), the
switches `l` (layout + the mods it needs) and `k` (keys), `↵` applies and shows `herdr-app check` under the list.
Outside a terminal: `list` (table, `--json`), `installed`, `install`, `uninstall`, `check`, `layout`.

## Acceptance

- [x] A mod name means its package; a number is a row; `all` is every package; unknown names list the valid ones.
- [x] Only shipped files are copied (no `*.test.mjs`, `*.d.ts`, `jsconfig.json`); a changed copy is reported.
- [x] Keys merge key by key, keeps a binding that is set, keeps `keys.json.bak-powertools` once.
- [x] Herdr's own mods (`installed.json`) are never removed; a layout that loses a block mod is named.
- [x] A mod that cannot load is installed and reported, exit 1; `--no-check` skips the check.
- [x] The npm tarball carries `herdapp/` without tests or stubs; `release-shape` stays green.
- [x] `test/mods.test.ts` with a fake `herdr-app` on PATH (no dependence on the machine); the TTY loop checked by hand
      through `script` (three scenarios in the report).

## Comments

First cut split `list` / `install` / `uninstall`; the owner asked for one screen with state and selection, and the
second cut is that. `test/mods.test.ts` 13/13, `tsc` clean, full suite 1152 / 1136 pass / 0 fail / 16 skip (636 s).
Tarball: 2917 files, 16.6 MB unpacked.

**Closing commit:** `00dd39e7` (`bin/mods.mjs`, `bin/mods.d.mts`, `mods.manifest.json`, `package.json`, `test/mods.test.ts`, README, dist-readme).
