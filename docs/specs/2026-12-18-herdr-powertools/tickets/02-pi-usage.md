# 02 — Pi as a source in Agent Usage

**Status:** done. **Wave:** 1. **Blocked by:** 01 (done). **Blocks:** 07.

Spec: [README](../README.md) Q4. Result: report §7.1 (measurements and design), §7.3 (the cache proposal), §7.4 (commands).

## What

Pi session transcripts under `~/.pi/agent/sessions` become a **usage-only** source: tokens, cache read/write, the
cost the session reported. No quota source, no window. The collector (`collect.mjs`) gains the scan, the
registry (`usage-agents.js`, kept byte-identical in `powertools-settings`) the entry, the docs the paragraph.

## Acceptance

- [x] `collect.mjs` scans Pi with `rg`, falls back to the plain reader without it, and `--no-pi` turns it off.
- [x] Pi entry ids are 8 hex characters: counted per file, never deduplicated across files; `.bak-*.jsonl` and
      `.tmp` copies excluded by name.
- [x] Zero-usage entries (a 429 retry, `stopReason: "error"`) are not replies; a reported cost of 0 is "no price".
- [x] Memory: the whole corpus (314k entries) fits under `--max-old-space-size=64` (flat number array per entry).
- [x] `pi.test.mjs`, `switches`, `settings`, `opencode` tests updated; `docs/check-shared.py` clean.
- [x] Docs: `docs/usage.md`, `README.md`, `RECIPE.md`, `docs/agents/usage.md`.

## Comments

Measured (§7.1): corpus 8,850 files / 3.15 GB, 340,044 matched lines; rg wall 9.8 s, user 10.8 s, maxrss 208–226 MB;
all six agents 10.4 s / 235 MB; only 3 files changed in 24 h (2.63 GB idle) → cache proposal §7.3, not built.
`pi-quotas.js` contract unchanged.

**Closing commit:** `0de22e00` (`collect.mjs` +123, `pi.test.mjs` +146, registry, tests, docs).
