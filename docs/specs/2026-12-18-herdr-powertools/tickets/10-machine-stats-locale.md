# 10 — `machine-stats` under a comma locale

**Status:** ready-for-agent. **Wave:** 3. **Blocked by:** nothing. **Blocks:** nothing.

Spec: [README](../README.md) Q3 (found while measuring, report §2.1).

## What

Under `LC_NUMERIC=vi_VN` the Linux script's numbers come back with a comma and the mod reads them wrong; the suite
only passes with `LC_ALL=C`. Either run the script with `LC_ALL=C` in its environment (`SH`), or make `num()`
accept a comma — and add a test that sets the locale.

## Acceptance

- [ ] `node --test packages/machine-stats/mods/machine-stats/*.test.mjs` passes **without** `LC_ALL=C` on this machine.
- [ ] `docs/machine-stats.md` names the behaviour in one sentence.
- [ ] The note in the report's §2.1 and the `LC_ALL=C` in the commands (§6, §7.4) are updated.
