# Herdview kit — the 12 recipes

One file per recipe in `src/components/kit/`, every recipe wraps **Confluence Free** items only
(`vendor/confluence/catalog.json` `access: "free"`; the `kit-conventions` test gates any Pro
import against the catalog). Screens compose recipes, not primitives. Import `src/styles/kit.css`
after vendor styles. For copy, translate caller-supplied labels and use `t("kit.*")`
for shared labels (`src/lib/i18n.ts`, en + vi). No existing screen uses the kit yet.

| # | Recipe (file) | Free base (`@confluence/components/…`) | Used by (from wave S1+ on) |
|---|---|---|---|
| 1 | `Row.tsx` (+`RowAction`) | `button` | Explorer, Agents, Machines, palette, Settings index |
| 2 | `SectionHeader.tsx` | `separator` | every list |
| 3 | `StatusPill.tsx` | `badge` | header pill, dock chip, tab dot |
| 4 | `Segmented.tsx` | `segmented-control` | view switch, Viewport/History/Live, Agents filter |
| 5 | `Menu.tsx` (`Menu`, `ContextMenu`, `orderMenuItems`) | `dropdown-menu`, `context-menu` | tab ⋯, pane ⋯, rail ⋯, header ⋯ |
| 6 | `Dialog.tsx` | `dialog` | New…, Connection, Diagnostics, Settings (400/560/900) |
| 7 | `Sheet.tsx` | `dialog` | every dialog on ≤ 560 px frames (70dvh, grab handle) |
| 8 | `Composer.tsx` | `text-area`, `kbd`, `button`, `spinner` | the one write box, Terminal + chat |
| 9 | `DecisionCard.tsx` | `badge`, `button` (Free `decision-inbox` pattern) | reply surface, header pill entry |
| 10 | `Peek.tsx` | `hover-card`, `popover` | pane/agent peek |
| 11 | `Toaster.tsx` (`useToast`) | `button` (Free `notification-stack` pattern) | every non-blocking result + Undo |
| 12 | `Feedback.tsx` (`Empty`, `ErrorState`, `Loading`, `Spinner`) | `empty-state`, `skeleton`, `spinner` | every list and async surface |

For coarse rows, reserve a 4 px gap between rows so the 40 px row's extended hit area does
not collide with its neighbours. A `Row` may be wrapped in `ContextMenu`; listbox rows should
use that menu rather than sibling actions. Choose `Sheet` at ≤ 560 px; it shares `Dialog` props.

Rules baked in: glossary Space › Tab › Pane, "Needs you"/"Cần bạn"; labels verb-first, sentence
case, no "·", no host:port or machine paths in labels; icon actions name themselves (`RowAction`
makes `label` a required prop); overlays focus their first control and Escape returns the focus;
density comes from `--hv-row`/`--hv-row-touch` through `--hv-kit-*` switches in `kit.css`
(`(pointer: coarse)` and the `data-touch="1"` hook the harness/app can force).

Tests: `test/kit-menu.test.ts` (orderMenuItems), `test/kit-conventions.test.ts` (Pro gate +
primitive-import report), `test/ui/kit-firefox.mjs` (measured checks in Firefox at 1440×900 and
390×740 against the static page in `test/ui/kit/`).
