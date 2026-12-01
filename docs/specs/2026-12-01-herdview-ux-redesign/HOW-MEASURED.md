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
