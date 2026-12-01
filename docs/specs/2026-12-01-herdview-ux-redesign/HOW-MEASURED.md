# How these numbers were taken

No screenshot was viewed while writing the spec. Every figure in the SDD comes from a DOM read in
Firefox through `herdview/test/ui/firefox.mjs` (WebDriver BiDi), against the build of `a998a110`.

| Script | What it wrote |
|---|---|
| `/tmp/hv-ux-design/probe.mjs` | `measurements.json` → `before`: chrome budget, axis profile ("what is painted down the screen"), contrast of every text leaf, focus ring and hit target audit, z stack, font reality, plus each module opened and measured |
| `/tmp/hv-ux-design/measure-mock.mjs` | `mockup`: the same keys for `mockups/workbench.html`, dark and light |
| `/tmp/hv-ux-design/measure-overlays.mjs` | `overlays`: the same keys for `mockups/overlays.html` |
| `/tmp/hv-ux-design/rows.mjs` | row heights, chip heights, and which labels render uppercase with tracking |

`shots/` holds 17 of the 26 captures (downsampled to 128 colours to stay under 1 MB). The full-size set
stays at `/tmp/hv-ux-design/shots/before/`. The shots are for the operator to look at; the spec cites
the measurement, not the picture.

Two limits worth stating:

- The fixture is synthetic: 11 panes over 3 workspaces, one blocked agent, a screen of 44 rows. The
  operator's real session had 9–11 panes and 0 `hc`, which is the same shape.
- `elementFromPoint` sampling cannot see inside a shadow root or past an inert layer, so the axis
  profile stops at the topmost modal. That is why the "painted band" rows in the spec always name the
  layer they were read on.

## Round 2 (2026-12-01 20:30, build `4e01ae14`, operator variant)

Same harness, same fixture (11 panes / 3 workspaces / 6 tabs), plus: **screenshots were viewed**
this time (`shots/r2/`, 21 images quantised to 128 colours), so visual judgements in
[`../2026-12-01-herdview-ux-analysis-r2.md`](../2026-12-01-herdview-ux-analysis-r2.md) cite a picture by name.

| Script (in `probes/`) | What it wrote |
|---|---|
| `r1-probe.mjs` (unchanged, `HV_ROOT` pointed at the live repo) | `measurements-r2.json` — the round-1 keys on the current build, for the before/after table |
| `r2-shots.mjs <operator-dist>` | screenshots of every screen at 1440×900 and 390×740; chrome boxes, composer anatomy, keybar sizes, small-text histogram, middle-dot strings, picker/menu/sheet/palette/settings/dialog rects and word counts |
| `r2-probe.mjs <operator-dist> [wide]` | keyboard Tab walk with `:focus-visible`, Esc + focus return for settings/palette/sheet, "Prompt bar" rect, Agents view, phone scroll position, keybar groups, menu z-order, explorer sheet |
| `r2-probe3.mjs <operator-dist> [wide]` | scroll timeline on the phone (0–5.5 s), keybar scrollbar metrics, menu panel background → `measurements-r2-probe3.json` |

Run: `HV_ROOT=$PWD/herdview node probes/r2-shots.mjs /tmp/hv-ux-r2/build-operator` after
`VITE_HERDVIEW_OPERATOR=1 npm run build -- --outDir /tmp/hv-ux-r2/build-operator`.
Limits unchanged: synthetic fixture, headless Firefox, no native control in the fixture.

## Round 3 (2026-12-01 20:40, build `4e01ae14`, operator variant) — whole-app blueprint

Evidence for [`../2026-12-01-herdview-ux-blueprint.md`](../2026-12-01-herdview-ux-blueprint.md). The question changed from "which bugs" to
"how thin and incoherent is the app as a system", so the probe measures flows, palettes, menus and the vendor inventory rather than chrome boxes.

| Script (in `probes/`) | What it wrote |
|---|---|
| `r3-probe4.mjs <operator-dist>` (self-contained: harness + fixture + body; `FLOWS_ONLY=1` skips the viewport matrix) | `measurements-r3.json` — viewport matrix 1920×1080 → 360×640 (7 sizes: header/tabstrip/band/dock boxes, terminal share, every visible interactive target's height), phone 390×740 flows F1 reply / F2 switch / F4 machines / F6 new space / F8 find, settings index, palette line count, pane ⋯ menu items; `tui.rpc` write counter (0 writes in every read-only flow) |
| `strings.mjs` (extractor: JSX text, `label=`/`aria-label=`/`title=`/placeholder literals, excluding `t("…")`) | `strings-r3.txt` — 511 hardcoded strings, 437 unique, against 125 `i18n.ts` keys |
| `mock/desktop.html`, `mock/phone.html` served on loopback and screenshotted through the same Firefox harness | `shots/r3/mock-desktop-1440.png`, `shots/r3/mock-phone-390.png`; band heights read back from the DOM (desktop 44/28/40/32/22, terminal 732 px; phone 44/28/36/32/44, terminal 444 px with the decision card) |

Two probe faults are recorded, not hidden: `phone:settings-inventory:error` queried a testid that does not exist (`s8-settings-layer`;
the view is `s8-settings`) and `desktop:F8-find:error` passed an object to `querySelectorAll`. Neither is an app defect (Settings does open
on the phone — r2 measured the dialog). Fix both before the next round, and add a slash-menu probe inside an `hc` pane with
`s7b-templates` — unmeasured for the third time.

Inventory facts come from the tree, not a probe: `git ls-files herdview/vendor/confluence` (452, on the public `origin/herdview`),
`vendor/confluence/catalog.json` (268: free 75 / pro 193), `grep @confluence/components` over `src/` (212 imports, 24 distinct, all Free),
and `grep -l` over the operator build's 8 assets (no Pro component code shipped).
