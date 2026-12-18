# 04 — Remove `spotify-mini`

**Status:** done. **Wave:** 1. **Blocked by:** 01 (done). **Blocks:** nothing.

Spec: [README](../README.md) Q6. Result: report §7.5.

## What

Delete the package and every trace: the layout block, the 7 `ctrl-cmd-*` keys, the switch and the card in
`powertools-settings`, the block and `noteSpotifySwitch()` in `hide-names`, the gallery card and screenshot steps,
the `NOTICE` paragraph, every list that named it. No dead switches.

## Acceptance

- [x] `grep -rIil spotify herdapp` → 0.
- [x] JSON files still valid; `python3 docs/check-shared.py` and `python3 docs/gallery.py --check` clean.
- [x] Suite: 888 tests, 869 pass, 0 fail, 19 skip (was 908 / 889: the 20 spotify tests).
- [x] Side effect recorded: `hide-names` no longer imports `layoutOptions`, so it loads on Herdr 0.1.16.

## Comments

Now 17 packages / 22 mods.

**Closing commit:** `0de22e00` (24 files deleted, 61 changed).
