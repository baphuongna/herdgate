# 17 — Settings as one long page, as the approved sketch

**Status:** ready-for-human: built on branch (2165863b), deployed 2026-12-13 15:25 on main (3fb51868, BUILD_ID p2qPA5k7); the owner's look on desktop and phone. **Wave:** 6. **Blocked by:** –. **Blocks:** –.

Owner, 2026-12-13: the Settings screen is hard to read; design it again. Of the two ways offered (A — one page as
sketch A; B — eight pages in a wider grid) the owner picked A.

## Finding

Ticket 05 shipped the sketch-A page as eight pages behind a menu. Measured on the built page, 1440 and 390:

- **Phone:** search and the eight-item menu took 380 px (45% of the screen) before the first setting (y = 448).
- **One section per click:** "Data" held two small cards; nothing could be seen at a glance, as the sketch shows it.
- **Desktop:** the 200 px menu and a 640 px column started at x = 264 and ended at 1281 — 550 px empty to their right.
- **Rows:** `flex-wrap` + `justify-between` let a switch and a segmented control land on different lines; on the
  phone "Density" was thrown to the right of its label.
- **Grid bug:** the menu column stretched to the body's height (1 509 px on Keys), so it never sat still.
- **No heading:** only an `sr-only` h1; scrolled into the page there was nothing to say which section you were in.

## Fix

`SettingsContent` has two shapes; the section components are untouched.

- **Page (`/settings`):** one long scroll, every section in turn under a heading (name + one line on what it holds),
  in sketch-A order. On the left (≥ 1 024 px) an index that stays in view and follows the scroll
  (`IntersectionObserver`, the heading nearest below the top wins); on the phone one 44 px row of chips that scrolls
  sideways and fades at its end. A click on either scrolls to the heading. The column is 760 px, centred in a
  1 080 px frame.
- **Layer (`#settings/<section>`):** one section at a time, so the five legacy links and the command palette still
  land on the one thing they named. Its menu is a chip row on the phone, the index on the desktop.
- **Rows:** `SettingRow` is a two-column grid (`minmax(0,1fr) auto`), so a long hint never pushes its control down and
  every control in a card lines up on the right edge. Under 640 px the control sits under the label.
- **Contrast scan:** the kit Select's placeholder (`[data-empty]`) is skipped as `aria-hidden` and `[disabled]` are.
  It was never scanned before: Keys did not show on the page's first screen.

## Acceptance

- [x] `npm test` 1429 (1428 pass, 1 skipped, 0 fail); `kit-usage` PASSED (`settings` 1 550 → 1 700, measured 1 609;
      total 15 700 → 15 850; reasons beside the thresholds).
- [x] `verify --real` 41/41 suites pass; the `tools` suite's ten Settings jobs (legacy links, search, every control
      persists) unchanged and green; contrast ≥ 4.54 over 276 texts at 1440/390 dark/light (was failing at 2.73 on the
      placeholder before the scan change).
- [x] Shots at 1440 and 390, dark and light, under `05-shots/` (page) and `09-shots/` (layer).
- [x] Measured after: first setting at y = 352 on the phone (was 448) with a heading and the chips in between; no
      sideways scroll at either width.
- [ ] Owner reads Settings on the phone and desktop after deploy.

## Open

The phone chip row ends in a fade; the last chip ("Machines & pairing") is cut there until scrolled. A scroll-snap
or a count badge was not tried.
