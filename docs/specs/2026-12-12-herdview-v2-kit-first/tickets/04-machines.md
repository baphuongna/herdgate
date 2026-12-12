# 04 — Machines

**Status:** ready-for-human: built on branch herdview-v2-kit-first (aa8a2551, 00d629de), owner review pending. **Wave:** 2. **Blocked by:** 01. **Blocks:** 08.

Re-cut on 2026-12-12 to sketch A (K10–K12); the owner approved the sketch and ticket 01. Same frame as 01: the left sidebar stays, the page fills the centre. Use the kit components and look already in place from 01; no kit SaaS screen; no kit sample data. Data herdview does not have is left out and listed under Comments, never invented. Shots at 1440 and 390, dark and light, under `01-shots/`-style folder `NN-shots/`; `npm test` and the page's verify suites pass.

## Acceptance

Picture: [`sketches/a-m.jpg`](../sketches/a-m.jpg).
- [ ] Table: status dot, name + address, herdr version, panes, agents waiting, latency p50 with a 1 h sparkline (only if the data exists), last seen; filter All / Online / Offline; Add machine.
- [ ] Offline machines stay listed, dimmed, marked stale, with last seen when known.
- [ ] Right panel for the selected machine: address (copy), health per source with p50/p95 and Check again, spaces with pane and waiting counts, paired devices with Pair a device, Rename, Remove (asks twice).
- [ ] Every action that exists today (add, rename, remove, pair, health check) keeps working.

## Comments

- 2026-12-12, parent's check of aa8a2551 against `sketches/a-m.jpg`:
  - The old sections "herdr-core machines" and "SSH machines saved in Herdr" still sit under the table
    in the old style. Fold them into the table (a source column or filter) or the right panel.
  - The right panel's health table is cramped: four narrow columns wrapping to 10 lines per row, and a
    white bar at its end. Use the sketch's one-line-per-source bars (p50/p95) and put detail behind a click.
  - Phone 390: a white strip on the right edge (horizontal overflow).
  - "1 panes" (plural), and Version shows "–" for the local host.
- 2026-12-12, redo 00d629de, parent's check: one table (sources local/gate/hc/ssh with a source filter),
  pairings in the right panel, health one line per source with Details, no overflow at 390 (asserted),
  "1 pane", version shown. typecheck clean; npm test 1415/1 (cloud-gateway env); 12 suites pass.
  Not seen in shots: the fixture has one machine, so offline rows and hc/ssh rows are proven by the
  suites only.
