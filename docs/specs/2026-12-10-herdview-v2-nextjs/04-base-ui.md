# 04 — The base: TavrixUI, in three tiers

TavrixUI is not a reference library here. It **is** the UI. This file says what that means
mechanically, and where the boundary sits.

## 1. What is vendored

`vendor/tavrix/` — 537 TS/TSX files, **208 663 lines**, plus **64 495 lines** of CSS. Fetched by
`herdview/vendor/tools/fetch-tavrix.mjs` at PIN_SHA `7a8b51195f37babeda61cd55e07f9706f8a549fd`. Read-only.

**269 catalog items, five sections:**

| Section | Count | State today |
|---|---|---|
| components | **163** | all usable |
| screens | **51** | 40 blocked by a direct `next/navigation` import, 10 via `screens/app-shell`, 1 (`agent-skills`) by `react-dom` |
| illustrations | 31 | all usable |
| blocks | **16** | 14 usable, 2 are captured shims (`agent-overview`, `app-directory`) |
| motion | 8 | all usable |
| **total** | **269** | **216 usable today as Vite, 269 once the host is Next** |

**[M]** Every component, block and motion item already carries `"use client"`: 163/163, 16/16, 8/8.
108 of them also self-import `./index.css`. Under Next they need **zero edits** — they arrived
pre-shaped for the thing we are moving to.

Sample of what is on the shelf, by the names a herdview screen would want: `card`, `dialog`,
`dropdown-menu`, `context-menu`, `command-menu`, `resizable`, `scroll-area`, `segmented-control`,
`select`, `combobox`, `switch`, `toggle-group`, `tag-input`, `text-field`, `number-input`,
`date-range-picker`, `data-table`, `tree-view`, `skeleton`, `spinner`, `toaster`,
`notification-stack`, `stat-card`, `kpi-chart`, `trend-chart`, `diff-timeline`, `inline-diff`,
`commit-trail`, `empty-state`, `setup-guide`, `tips-panel`, `decision-card`, `decision-inbox`,
`approval-card`, `toaster`, `progress-tracker`, `hover-card`, `popover`, `tooltip`, `separator`,
`badge`, `avatar`, `kbd`, `pagination`, `breadcrumb`, `form-field`, `dropzone`, `chat-composer`,
`message-actions`, `response-stream`, `reasoning-summary`, `tool-call-card`, `agent-inbox`,
`agent-fleet`, `running-now`, `run-controls`, `critical-path`, `cost-waterfall`.

For herdview's own vocabulary the shelf is thinner: pane, tab strip, split divider, terminal
viewport, workspace tree, host picker. Those are kit territory (§4).

## 2. The three tiers, and the rule for each

### T1 — token

**Defined once, read everywhere.** Source of truth: the 67 `--aui-*` custom properties the vendor's
components read (D17), defined in one file, `app/tokens.css` (dark `:root`, light
`html[data-theme="light"]`), plus what `@theme inline` exposes as Tailwind names.

Rule: app CSS contains no colour literal. Every surface, border, text tone, and accent is one of
those tokens, reached through a utility class or `var(--aui-…)`.

Consequence to state out loud: **there is no amber.** The old app had a second palette
("Herdview amber", 179 lines in `styles.css` + `themes.css`) selectable beside the Tavrix look. Q4
removes it. If an amber identity is wanted later it is a second value set for the same `--aui-*` names,
not a parallel table.

### T2 — component

**Never edit vendor. Adjust in `kit/`.** 163 components, 16 blocks, 8 motion items.

The kit exists for exactly one reason: the base has no concept of a pane, a host, an agent request,
or a milestone. Where the base *does* have the concept, the kit must not restate it. Concretely, a
kit file is legitimate only if it either (a) binds a real herdview type to a base component, or
(b) expresses a herdview convention the base cannot know. "It was easier than reading the base's
props" is not legitimate.

### T3 — screen

**Borrow layout. Never import into a route.** 51 screens.

A vendor screen assumes the vendor's demo data. Wrapping it wholesale wraps the fake data with it,
and then the screen is a mock with a WebSocket taped to the side. What is taken instead is the
*skeleton*: the grid, the rhythm, the order of blocks, the density, the responsive behaviour, the
empty and loading shapes. Then it is rebuilt from T2 with real adapter data.

Two corollaries:

- A screen is *read*, not copied. Its file never appears in the commit.
- When a screen and a herdview need disagree, herdview wins and the deviation is written down next
  to the code that makes it.

### The ratchet — `design-system`

The base ships **10 design-system pages**: colors, typography, spacing, radius, shadows, focus,
iconography, layers, motion, design-system. They live at `src/app/(catalog)/design-system/` in the
base repo and are **not** in today's vendor image (vendor carries `code/`, `catalog.json`,
`docs.json` only). Ticket 03 extends `vendor/tools/fetch-tavrix.mjs` to bring them in.

They are the only authority for "what does the system say about this". Before a screen is called
done, it answers: which tokens, which components, which spacing scale, which focus ring. If the
answer is "custom", the custom thing is a kit file with a written reason.

## 3. What the base does not have

Honest list, because this is where kit work actually lands:

| Need | Base? | Where it goes |
|---|---|---|
| terminal viewport, key bar, IME handling | no | kit — wraps `@xterm/xterm` 6.0.0, logic stays in `src/lib` |
| split pane geometry, drag dividers | partial (`resizable`) | kit on top of `resizable` |
| tab strip with live status badges | no | kit |
| workspace tree (host → space → pane) | partial (`tree-view`) | kit on top of `tree-view`, model from `explorer-model.ts` |
| host/machine picker | partial (`combobox`, `select`) | kit |
| command palette | `command-menu` | use it, feed it herdview actions |
| agent request inbox / evidence | `agent-inbox`, `decision-card`, `tool-call-card` | **screens T3 + components T2**, no kit rewrite |
| settings shell | `setup-guide`, `form-field`, `switch`, `select` | kit shell, base controls |
| toasts / notices | `toaster`, `notification-stack` | use it |
| skeleton / loading | `skeleton`, `spinner`, `thinking-loader` | use it |
| milestone / trend charts | `trend-chart`, `kpi-chart`, `stat-card` | use it |

Rule of thumb: if the answer in the table is "use it", the kit may not contain a wrapper that only
renames props.

## 4. Kit charter

`components/kit/` — new, written from scratch, no file carried over from the old `kit/`.

A kit file must:

1. state in a leading comment which base component(s) it adapts, or why the base has nothing
2. take herdview types (`HostId`, `PaneKey`, `Request`, …) at the boundary where helpful
3. contain no colour, radius, shadow or spacing literal
4. be registered in `kit/index.ts` and rendered in the `/kit` gallery page

A kit file must not:

1. re-implement a base component with a different name
2. hold a second copy of a base component's internals
3. exist without a screen that uses it — "might be useful" is not a use

## 5. Forbidden

- **Editing `vendor/tavrix/**`.** It is fetched by PIN_SHA; a hand edit loses the ability to update.
- **Importing a vendor screen into a route.** Borrow the layout, rebuild with T2.
- **A second palette.** No custom property namespace beside `--aui-*`, no hex literal outside
  `app/tokens.css`.
- **A kit that grows into a second tier.** If the kit starts looking like a component library,
  the base is being ignored.
- **`"use client"` on everything by reflex.** Client is for the socket and for interaction. What
  is static on disk — Catalog — stays server (D14).
- **Importing `vendor/tavrix/**` by path.** Always `@tavrix/<section>/<id>` through the codegen
  (D15), so blocked ids are blocked in one place.

## 6. What to check, and where

| Question | Method | Ticket |
|---|---|---|
| All 269 reachable, and how many render | `/base` gallery, count + shots | 03 |
| `.light` across 163 components | render `/base` under `.light`, read the shots | 03 |
| Vendor `@apply` compiles the same under Turbopack | sha the emitted CSS, compare to a Vite build | 03 |
| The 51 previously-blocked screens render | scripted render check of all 51, shots of 10 (O4) | 10 |
| Which tokens a screen uses | each screen's done-criteria names them | 04–09 |
| Kit has no re-implementations | review pass, kit charter §4 | 04 |
