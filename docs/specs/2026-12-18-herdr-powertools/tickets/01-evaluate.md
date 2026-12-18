# 01 — Evaluate every module of Herdr Power Tools

**Status:** done. **Wave:** 0. **Blocked by:** nothing. **Blocks:** 02, 03, 04, 05.

Spec: [README](../README.md) Q3. Result: [`docs/research/2026-12-18-herdr-powertools/README.md`](../../../research/2026-12-18-herdr-powertools/README.md) §1–§6.

## What

Vendor upstream at `herdapp/` (Q1), then measure — not guess — what each package costs and gives: load and render
cost of the heavy mods (collector, machine-stats, file-explorer, keys, layouts), memory, the Herdr version each mod
loads on, and a keep / consider / drop verdict per module with the numbers behind it.

## Acceptance

- [x] `herdapp/` holds the tree at `5b698f57` with no `.git` and the generated `*.d.ts` / `jsconfig.json` gone.
- [x] Every number in the report names the command and the context; anything not measured is marked.
- [x] `herdr-app check` on all mods against the installed Herdr, with the reason of each failure.
- [x] A keep / consider / drop list the owner can act on, and the open items written down (§5).

## Comments

Baseline suite on the vendored tree: `LC_ALL=C node --test packages/*/mods/*/*.test.mjs` → 906 tests, 887 pass,
0 fail, 19 skip. **Closing commit:** `3548a987` (the tree as upstream has it) — the evaluation itself is the report, committed with the docs.
`herdr-app check` on 0.1.16 → 7 OK / 15 FAIL at the time (hide-names became OK after ticket 04).
