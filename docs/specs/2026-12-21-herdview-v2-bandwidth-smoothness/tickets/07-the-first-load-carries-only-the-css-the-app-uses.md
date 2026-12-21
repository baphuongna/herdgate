# 07 — The first load carries only the CSS the app uses

**Status:** claimed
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

- [ ] `scripts/css-report.mjs` prints the numbers above for any build directory.
- [ ] Baseline and final numbers are in the answer: stylesheets (count, raw, brotli), the largest one's rules; the ratio.
- [ ] Every class token used under the scanned trees is in the built CSS (the check prints none missing), or the restriction is reverted and the missing classes are listed.
- [ ] A report of the first-load scripts: sizes, and for the five largest which library or dictionary each mostly holds.
- [ ] `npm run typecheck` clean; `test/tokens.test.ts`, `test/kit-conventions.test.ts`, `test/kit-lint.test.ts`, `test/i18n-leak.test.ts` green. The browser gates are the lead's, on integration.

## Comments

- 2026-12-22 00:12 ICT — claimed: worker `bf31920c` on branch `bw-07-css`, model `chiase/deepseek-v4.1-flash`, thinking max (brief `briefs/07-the-first-load-carries-only-the-css-the-app-uses.md` beside this ticket). Sent when worker 01's pane was retired: the parent pane holds six workers at a time.
