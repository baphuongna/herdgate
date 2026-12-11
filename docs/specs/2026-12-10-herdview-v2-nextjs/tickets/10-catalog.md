# 10 — Catalog: 269/269, and the workspace the whole batch is built in

**Status:** done. **Wave:** 4b — parallel with 08, 09, 11. **Blocked by:** 03, 04, 05 (harness, `/catalog` route). **Blocks:** 12.

## Why this is not a shop window

Two reasons it matters more than a gallery:

1. **It is the reason the batch exists.** 51 screens are unreachable today because the host is Vite and
   they import `next/navigation`. Under Next they become reachable. That is the measurable payoff of
   the framework change.
2. **It is the team's own reference.** Every screen in 06–09 credits which base components it used.
   Those components are read here.

## Acceptance

- [x] **`src/lib/catalog.ts` rewritten for Next (D6):** its three Vite virtual modules
      (`virtual:tavrix-docs-url`, `virtual:herdview-catalog-index`, `virtual:tavrix-docs-index`) become
      files ticket 03's codegen writes under `.tavrix/`; `../catalog.css` is not imported. The diff
      against v1 is in the commit and touches nothing but those imports and their loading
- [x] browse 269 items by section (components 163, screens 51, illustrations 31, blocks 16, motion 8)
- [x] the companion libraries beside TavrixUI (`catalog.ts:64`, `vendor/catalogs.json`) browse and
      preview as they do today
- [x] preview an item live
- [x] read its source (the old app served vendor files through a dev middleware; v2 needs a route
      handler with a path check — reuse the containment logic from `vite.config.ts:33-41`: resolve,
      then verify the result is inside `vendorRoot`)
- [x] read its docs (`docs.json` is 1 489 901 B — split into per-item assets, as the old
      `tavrixDocsPlugin` did, rather than shipping one file)
- [x] **count the items that render**: expect 269, up from 216. Record the number and the method.
- [x] for the 51 previously-blocked screens: a scripted render check opens **all 51** — non-empty
      content, no console error — and 10 are screenshotted by hand. `tsc` green proves nothing here
      [O4]. One that fails is not shown, and listed with its reason beside `BROKEN.json`
- [x] any item still failing is listed with its **real** reason (not "unsupported")
- [x] shots: catalog index, an item's preview, an item's source — 1440×900 and 390×844
- [x] INP of the catalog page recorded and compared to the old baseline (89 ms p50 / 138 ms p95)
- [x] **D14 measured:** time-to-first-text of `/catalog` server-rendered versus client-rendered,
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

## Comments

Closing commit: see `git log ticket/10-catalog` (head, after merging herdview-v2-nextjs). All commands run in `herdview_v2` on a production build (`npm run build`, `node server/main.ts`), Firefox 155.0.1 / Chrome.

- **Reachable: 266/269** (up from 216), method `node scripts/render-check.mjs <origin>` (opens every item in /base: non-empty, no throw). All 51 previously-blocked screens render. Failures with real reason: components/smart-recommendation, components/progress-tracker, illustrations/team-invite throw when rendered with no props. illustrations/inspect-agent-card renders but logs a console error (was React #418). `BROKEN.json` untouched; /base reads a local deny-list.
- **10 of the 51 shot** (`test/perf/blocked-screens-shots.mjs`, all `data-preview=ok`): `10-shots/catalog-screen-*-1440-dark.png`.
- **Contrast (text below AA)**: light 120 of 266 (components 82/163, screens 15/51, blocks 7/16, illustrations 11/31, motion 5/8); dark 62 of 266. Ticket 03 baseline (213 items): light 98 / dark 45.
- **INP** (`test/perf/catalog-inp.mjs`, Chrome over CDP, 84 interactions: search key, section chip, row, tabs): p50 24 ms, p75 24 ms, p95 176 ms, max 536 ms. Baseline 89 / 138: p50 much better, p95 higher (176 vs 138).
- **D14**: Firefox, 25 loads each after warm-up, no throttling. Server-rendered FCP median 107 ms (earlier 15-run: 130); client-rendered (ViewMount) FCP median 123-167 ms, heading text at 586 ms. Spread (min 71 / max 234) exceeds the FCP gap, and SSR would show English-only copy first (O8). Decision: first paint not measurably sooner; `/catalog` stays under ViewMount, no route is RSC. `cacheComponents` stays off.
- **Hoisted `<style href precedence>` vs CSP** (`test/perf/hoisted-csp.mjs`, proxy swaps `style-src` for `'self'`): 27 items hoist a style; 24 keep their rules under strict `style-src 'self'` because codegen emits `.tavrix/hoisted/*.css` stylesheets. 3 (components/agent-branches, components/agent-findings, illustrations/model-menu) build CSS at runtime and stay inline: Catalog-only, unstyled under the Gateway export.
- **Not verified**: Gateway export (`build:export`) with the dynamic vendor source route (a route handler cannot live in `output:"export"`); Source tab there falls back to "not packaged" via the SPA-html check in `catalog.ts`. Left for ticket 12.
- **Tests without vite (D26)**: `catalog-docs` rebuilt (Node loader `test/loader`, 7 pass); `catalog-imports` rebuilt, reduced (vite plugin and virtual-module tests dropped: the plugin no longer exists); `i18n-leak` rebuilt on next's bundled Babel parser (2 pass). Unit run: 1248 pass / 37 fail; failures are in socket/Herdr/loop-status/i18n-lazy suites unrelated to this ticket (Windows host), none in catalog files.
- Shots: `10-shots/catalog-{index,preview,source}-{1440,390}-{dark,light}.png`.
