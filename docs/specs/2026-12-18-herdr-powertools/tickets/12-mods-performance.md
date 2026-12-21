# 12 — The layout's steady cost: measured live, each mod reads less per draw

**Status:** done. **Wave:** 3. **Blocked by:** nothing. **Blocks:** nothing.

Spec: [README](../README.md) Q3 (measured numbers only). Report: §8 of the
[evaluation](../../../research/2026-12-18-herdr-powertools/README.md).

## What

The owner asked (2026-12-21): *"review kỹ các phần mods hiện tại, đánh giá hiệu năng của chúng, cải thiện từng
mods một"*. Eight reviewer agents (read-only, scratch under `/tmp/hg-review/`) reviewed the packages in groups
against a brief of measured host-call costs; the layout was run live on Herdr 0.1.21 (Xvfb, `HERDR_APP_BENCH`)
with one package removed at a time and with one mod's `render()` stubbed at a time.

## What was found

- Steady state is bursts: any `setShared()` redraws every mod in the window; 8–9 bursts a minute of 13–16
  scripts (16–23 ms), nothing in between. `machine-stats` caused about half (every read whose figures moved),
  `quick-actions`' 20 s sign and `agent-usage`'s poll most of the rest.
- Per draw: `spaces-sidebar` ≈ 3.3 ms, `mark-agents-unread` ≈ 5 ms, `agent-usage` glance ≈ 3.5 ms,
  `file-editor` ≈ 3.5 ms; many mods read `keys()` (238 µs) or `layout()` (190 µs) per row.

## Acceptance

- [x] Every mod reviewed against measured numbers; P0/P1 findings triaged (report §8.2–8.3).
- [x] Each mod with a finding changed one at a time, with its test and `herdr-app check` green (report §8.2).
- [x] Before/after measured in the same conditions: 218 → 161 ms of script a minute (−26%), bursts −16%.
- [x] Notes updated per package (`herdapp/docs/agents/*.md`); shared files the same (`check-shared.py`).

## Left open (measured, in report §8.3)

Fewer bursts still (hysteresis on `machine-stats` beyond 2 points, `agent-usage` publishing unchanged
sources), `spaces-sidebar`'s `arrange()` saving the model on every draw, the task reader's ~6 child processes
per agent per tick, the per-draw costs of `mark-agents-unread` and `agent-usage`'s glance.

## Comments

**2026-12-21 — done.** `LC_ALL=C node --test packages/*/mods/*/*.test.mjs` in `herdapp/`: 903+ tests, 0 fail
(new: `hint`, `fieldkeys`, `frame`, `place`, `shortcut`, `look`, `hints`, `store`, `row`, `collector` cases);
`python3 docs/check-shared.py` 0; `docs/gallery.py --check` 0 stale; `herdr-app check` (0.1.21) passed for
every changed mod; `node --test test/mods.test.ts` 13/13; `tsc` clean.
