# 10 — Catalog: 269/269, and the workspace the whole batch is built in

**Status:** ready-for-agent. **Wave:** 4b — parallel with 08, 09, 11. **Blocked by:** 03, 04, 05 (harness, `/catalog` route). **Blocks:** 12.

## Why this is not a shop window

Two reasons it matters more than a gallery:

1. **It is the reason the batch exists.** 51 screens are unreachable today because the host is Vite and
   they import `next/navigation`. Under Next they become reachable. That is the measurable payoff of
   the framework change.
2. **It is the team's own reference.** Every screen in 06–09 credits which base components it used.
   Those components are read here.

## Acceptance

- [ ] **`src/lib/catalog.ts` rewritten for Next (D6):** its three Vite virtual modules
      (`virtual:tavrix-docs-url`, `virtual:herdview-catalog-index`, `virtual:tavrix-docs-index`) become
      files ticket 03's codegen writes under `.tavrix/`; `../catalog.css` is not imported. The diff
      against v1 is in the commit and touches nothing but those imports and their loading
- [ ] browse 269 items by section (components 163, screens 51, illustrations 31, blocks 16, motion 8)
- [ ] the companion libraries beside TavrixUI (`catalog.ts:64`, `vendor/catalogs.json`) browse and
      preview as they do today
- [ ] preview an item live
- [ ] read its source (the old app served vendor files through a dev middleware; v2 needs a route
      handler with a path check — reuse the containment logic from `vite.config.ts:33-41`: resolve,
      then verify the result is inside `vendorRoot`)
- [ ] read its docs (`docs.json` is 1 489 901 B — split into per-item assets, as the old
      `tavrixDocsPlugin` did, rather than shipping one file)
- [ ] **count the items that render**: expect 269, up from 216. Record the number and the method.
- [ ] for the 51 previously-blocked screens: a scripted render check opens **all 51** — non-empty
      content, no console error — and 10 are screenshotted by hand. `tsc` green proves nothing here
      [O4]. One that fails is not shown, and listed with its reason beside `BROKEN.json`
- [ ] any item still failing is listed with its **real** reason (not "unsupported")
- [ ] shots: catalog index, an item's preview, an item's source — 1440×900 and 390×844
- [ ] INP of the catalog page recorded and compared to the old baseline (89 ms p50 / 138 ms p95)
- [ ] **D14 measured:** time-to-first-text of `/catalog` server-rendered versus client-rendered,
      both numbers in the commit. **If server rendering is not measurably sooner, drop it** and say
      so — then no route in v2 is RSC, and that is a fine answer

## Matrix rows

`catalog` — one row. (`kit` moved to 04, which owns the kit gallery; `share` moved to 12, because
it needs pairing, Lab and the PWA.)

## Notes

- Do not edit `BROKEN.json`. Ticket 03's codegen takes a local deny-list; this ticket reports how much
  of the 51 it could empty and why.
- If a screen renders but only with vendor demo data that fights herdview's own data, that is fine —
  the catalog shows the vendor's demo on purpose. The rule that matters (T3) is that no route imports
  it.
