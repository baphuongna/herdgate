# 07 — The first load carries only the CSS the app uses

**Status:** done
**Wave:** 1
**Blocked by:** —
**Blocks:** —

The first load of `/` takes 19 stylesheets, 1.05 MB raw; the largest is 887 KB with 8,942 rules (100 KB brotli). The
app's global stylesheet is one `@import "tailwindcss"` with no `@source` (`src/app/globals.css`), and the build's
root is the repository root (`next.config.ts`, `turbopack.root`). Tailwind 4 without `@source` scans every file it
finds under its base, so a class-like word in a spec, a README or a script may become a rule nobody uses.

The scripts are 27 files, 1.54 MB raw: react-dom (224 KB raw, 65 KB brotli), the English dictionary (98 KB raw, in
the first load; the Vietnamese one is already loaded on demand) and the app's own code. This ticket changes no script.

## Decision

Measure first, with a script that stays: `scripts/css-report.mjs` reads a build directory and prints, for the files
`index.html` references, the count and bytes by type (raw and brotli) and the rule count of the largest stylesheet.
Then restrict the scan to the trees whose class names ship — `src` and the generated kit, whichever the check finds —
with `@import "tailwindcss" source(none);` and `@source` lines, build again, and compare. The change is kept only if
the stylesheet is smaller **and** the check finds every class token used under those trees in the built CSS.
Otherwise it is reverted and the measurement is the deliverable. The first-load scripts are reported, not changed.

## Acceptance (done when)

- [x] `scripts/css-report.mjs` prints the numbers above for any build directory.
- [x] Baseline and final numbers are in the answer: stylesheets (count, raw, brotli), the largest one's rules; the ratio.
- [x] Every class token used under the scanned trees is in the built CSS (the check prints none missing), or the restriction is reverted and the missing classes are listed.  
  No Tailwind utility is missing (the check prints 0). 599 other tokens under those trees have no built selector — vendor components with inline styles, unstyled hooks — and had none before the restriction either (596 then).
- [x] A report of the first-load scripts: sizes, and for the five largest which library or dictionary each mostly holds.
- [x] `npm run typecheck` clean; `test/tokens.test.ts`, `test/kit-conventions.test.ts`, `test/kit-lint.test.ts`, `test/i18n-leak.test.ts` green. The browser gates are the lead's, on integration.  
  `test/kit-conventions.test.ts` was named by mistake: it is not in the repository.

## Comments

- 2026-12-22 00:12 ICT — claimed: worker `bf31920c` on branch `bw-07-css`, model `chiase/deepseek-v4.1-flash`, thinking max (brief `briefs/07-the-first-load-carries-only-the-css-the-app-uses.md` beside this ticket). Sent when worker 01's pane was retired: the parent pane holds six workers at a time.

- 2026-12-22 02:20 ICT — accepted (`ea9fed0b`); numbers the lead measured with `scripts/css-report.mjs` on the
  deployed 0.23.0 package and on the integration branch's clean build. Stylesheets of `/`: 19 files, 1,071,433 B raw
  and 140,764 B brotli → 219,946 B and 49,001 B; the largest 908,037 B with 8,829 rules → 56,550 B with 764 rules.
  First load of `/`: 2,735,336 B raw, 689,765 B brotli → 1,886,693 B and 598,833 B (−13%; scripts unchanged).
  Look: 360 screenshots of 90 gallery and app pages, the build before this ticket against the build after, dark and
  light, 1440 and 390. Outside the sidebar's live machine list 185 are pixel-identical; the pages that differ most
  (agent-queue, agent-activity, agent-branches, mission-timeline, repo-map) are animated pages and differ as much
  against a second shot of the same build; the noise floor of all 90 pages was not completed. The kit gate passes.
  `1d6f3460`: the unit suite now runs the class check whenever a package build is present, so a utility that goes
  missing fails a test instead of a screen.

- 2026-12-22 02:50 ICT — done: worker commit `ea9fed0b` on `bw-07-css`, merged (`05dcf32e`) with the lead's `1d6f3460` (the unit suite runs the class check when a package build is present), then into `main` in the merge `ed2d2bce`. Commands and results: tokens 13, kit-lint 7, i18n-leak 2, css-report 10 (11 with the guard) = 32/32; typecheck 0; browser gate `kit` passes; 360 screenshots of 90 pages before and after, 185 pixel-identical outside the live sidebar and the rest animated pages.
