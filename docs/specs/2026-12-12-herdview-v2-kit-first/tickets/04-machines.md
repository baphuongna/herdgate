# 04 — Machines

**Status:** ready-for-agent. **Wave:** 2. **Blocked by:** 01. **Blocks:** 08.

Re-cut on 2026-12-12 to sketch A (K10–K12); the owner approved the sketch and ticket 01. Same frame as 01: the left sidebar stays, the page fills the centre. Use the kit components and look already in place from 01; no kit SaaS screen; no kit sample data. Data herdview does not have is left out and listed under Comments, never invented. Shots at 1440 and 390, dark and light, under `01-shots/`-style folder `NN-shots/`; `npm test` and the page's verify suites pass.

## Acceptance

Picture: [`sketches/a-m.jpg`](../sketches/a-m.jpg).
- [ ] Table: status dot, name + address, herdr version, panes, agents waiting, latency p50 with a 1 h sparkline (only if the data exists), last seen; filter All / Online / Offline; Add machine.
- [ ] Offline machines stay listed, dimmed, marked stale, with last seen when known.
- [ ] Right panel for the selected machine: address (copy), health per source with p50/p95 and Check again, spaces with pane and waiting counts, paired devices with Pair a device, Rename, Remove (asks twice).
- [ ] Every action that exists today (add, rename, remove, pair, health check) keeps working.

## Comments
