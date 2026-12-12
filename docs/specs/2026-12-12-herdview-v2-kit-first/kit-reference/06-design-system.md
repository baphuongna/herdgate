# 06 – TavrixUI design-system rules, kit metadata, shared screen infrastructure, and where herdview_v2 breaks them

Sources read (read-only): `herdview_v2/vendor/design-system/` (overview + 9 pages, `dsx.css`, `layout.tsx`, `[slug]/page.tsx`),
`herdview/vendor/tavrix/catalog.json`, `docs.json`, `code/{components,screens,blocks}`, `herdview_v2/src/app/{tokens,globals}.css`,
`herdview_v2/src/components/**`, and `docs/specs/2026-12-12-herdview-v2-kit-first/README.md`.

The DS pages are pre-rendered TSX with the values inlined. Where a page gives no value (for example type sizes), the
"observed in the kit" figures below come from counting values across all 163 components, 51 screens and 16 blocks.

---

## 1. Design-system rules

### 1.1 Theming mechanism
- Every kit item themes itself through `--aui-*` custom properties, with a light fallback inside every `var()`.
- **Dark mode** switches when an ancestor (usually `<html>`) has the class `dark` **or** `data-theme="dark"`. Kit CSS
  uses `:where(.dark, [data-theme="dark"]) .ui-xx { … }` to flip its **local** variables. No kit file uses `prefers-color-scheme`.
  Light is the default (no selector). Only one item (`agent-crew`) has a light-specific selector.
- Screens keep their colours as local variables on the shell root `.ui-as` ("colors are CSS variables on .ui-as", per docs.json).

### 1.2 Colour roles (28 tokens on the Colors page)

| Role | Token | Kit light | Kit dark | v2 light | v2 dark |
|---|---|---|---|---|---|
| Text | `--aui-ink` | rgba(0,0,0,.88) | rgba(255,255,255,.9) | same | same |
| Text | `--aui-muted` | rgba(0,0,0,**.45**) | rgba(255,255,255,**.46**) | **.61** | **.68** |
| Text | `--aui-placeholder` | rgba(0,0,0,**.30**) | rgba(255,255,255,**.30**) | **.58** | **.58** |
| Surface | `--aui-surface` | #ffffff | #1c1c1e | same | same |
| Surface | `--aui-subtle` | rgba(0,0,0,.03) | rgba(255,255,255,.04) | .04 | **.06** |
| Surface | `--aui-overlay` | #ffffff | #1f1f22 | #ffffff | **#232326** |
| Border | `--aui-border` | rgba(0,0,0,.08) | rgba(255,255,255,.14) | **.06** | **.08** |
| Border | `--aui-border-strong` | rgba(0,0,0,.13) | rgba(255,255,255,.20) | **.10** | **.16** |
| Action | `--aui-primary` | rgba(0,0,0,.88) | rgba(255,255,255,.9) | same | same |
| Action | `--aui-on-primary` | #ffffff | #161618 | #fcfcfc | same |
| Action | `--aui-focus` | rgba(0,96,226,.7) | rgba(77,141,255,.8) | same | same |
| Status | `--aui-danger` / `-soft` | #c4320a / rgba(240,68,56,.10) | #ff8a7a / rgba(255,107,95,.14) | #b52f0a / mix 12 % | #ff8a7a / mix 14 % |
| Status | `--aui-warning` / `-soft` | #b25e00 / rgba(242,138,46,.12) | #ffb35c / rgba(242,161,92,.14) | #954d00 / mix 12 % | same hue / mix 14 % |
| Status | `--aui-success` / `-soft` | #1e8a4f / rgba(95,200,138,.14) | #7dcf9f / rgba(125,207,159,.14) | #166f41 / mix 12 % | same / mix 14 % |
| Status | `--aui-info` / `-soft` | #0070d6 / rgba(1,144,254,.10) | #4fb0fe / rgba(79,176,254,.14) | #005fb8 / mix 12 % | same / mix 14 % |
| Palette | `--aui-blue green amber orange red pink purple teal cyan` | #0190fe #5fc88a #e8b000 #f28a2e #f04438 #ee3e9e #a651f0 #13b3a0 #14b3f0 | #4fb0fe #7dcf9f #e6c24d #f2a15c #ff6b5f #f06db5 #b98af0 #4fc3b4 #5cc6ee | all darkened to ≥4.9:1 (e.g. blue #0058b0) | same as kit |

Rules that follow from the page:
- Three text tiers only: **ink → muted → placeholder** (.88 / .45 / .30). Hierarchy comes from alpha, not from extra greys.
- Monochrome primary (`--aui-primary` is ink). Blue appears only as the **focus ring** and as **info**. There is no brand accent.
- A status colour always has a `-soft` tint for its background. Hues go in charts, avatars and agent marks, not on chrome.
- Tokens the DS page does **not** define but the kit reads (all have fallbacks): `--aui-text` (1 reader), `--aui-radius-md`,
  `--aui-indigo`, `--aui-violet`, `--aui-mono`. v2 also adds `--aui-page`, `--aui-scrim` and `--aui-signal-on`, which no kit item reads.

### 1.3 Typography
- `--aui-font`: `Inter, InterVariable, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`.
- `--aui-font-mono`: `ui-monospace, "SF Mono", Menlo, Consolas, monospace`.
- The DS page defines **no type scale**. Counted across the kit:
  - **Sizes:** 12px (1188 uses), **13px** (956), 11px (338), 10px (175), 12.5px (174), 11.5px (106), 15px (88), 14px (69),
    16px (29, touch fields only), 18/20/24px (page titles and figures). The working scale is 11 / 12 / 13 / 15, with 20–24 for titles.
    Body and rows are 13px and meta is 12px. **14px is rare.**
  - **Weights:** 500 dominates (~1550 uses), then 400 (~260) and 600 (56). 700 is almost never used.
  - **Line heights:** 16px (≈990 uses), 20px (≈620), 18px (234), 22px and 24px.
  - **Tabular numbers:** `font-variant-numeric: tabular-nums` (≈350 uses) on every count, time and metric.
  - **Tracking:** uppercase micro-labels use +0.5px; display text uses −0.02em to −0.5px (the DS title is 24/32, weight 600, −0.5px).
- Touch rule (Spacing page): under `pointer: coarse`, a field's text becomes **16px** so iOS does not zoom.

### 1.4 Spacing (2px grid)

| Step | rem | Use |
|---|---|---|
| 2px | .125 | Inside a pair: a count next to its icon, a title over its second line |
| 4px | .25 | Icon to label in chips and badges; between rows in a menu |
| 6px | .375 | Icon to label in buttons and list rows; between segments |
| 8px | .5 | **Default gap between controls in a row** |
| 12px | .75 | Padding inside rows and fields; between groups in a card |
| 16px | 1 | **Padding of cards and panels** |
| 24px | 1.5 | Between sections of a page or a dialog |

- "Most gaps are 4, 6 or 8; padding is 12 or 16. Odd steps (5, 7) only where an edge would look off by a pixel."
  Observed gaps: 8px (675), 6px (651), 4px (335), 12px (321), 10px (321), 2px (286). 10px is common in practice, though the page does not list it.
- **Control heights:** sm **24px** (toolbars, chips, dense tables), md **28px** (default button and field), lg **32px**
  (forms and dialogs). Buttons, fields, selects and segmented controls share these heights so a row lines up.
  On coarse pointers controls grow to **32–40px** (screens say 36px touch targets).
- Breakpoints used by screens: 560px (most common), 760px, 600/640px, 420/480/520px. Screens respond to **their own width** as well as the viewport.

### 1.5 Radius
`--aui-radius-sm` **5px**, `--aui-radius` **7px**, `--aui-radius-lg` **10px**. These are the only three on the page.
Observed: 6px (218), 8px (153), 5px, 4px, 10px. The app-shell panel is `calc(--aui-radius-lg + 2px)` = 12px. Pills use 999px.
v2 adds `--aui-radius-md: 8px` and maps Tailwind `rounded-md` to it. It is not a DS step.

### 1.6 Shadows / elevation
Two levels, and every shadow carries a 0.5px ring that serves as the edge (a card has no separate border):

| Token | Light | Dark |
|---|---|---|
| `--aui-shadow-card` | `0 0 0 .5px rgba(0,0,0,.06), 0 1px 1px -1px rgba(0,0,0,.1), 0 1px 2px 0 rgba(0,0,0,.05)` | `0 0 0 .5px rgba(255,255,255,.1), 0 1px 2px 0 rgba(0,0,0,.4)` |
| `--aui-shadow-popover` | `0 0 0 .5px rgba(0,0,0,.08), 0 8px 24px -6px rgba(0,0,0,.14), 0 2px 6px -2px rgba(0,0,0,.06)` | `0 0 0 .5px rgba(255,255,255,.12), 0 12px 32px -8px rgba(0,0,0,.6)` |

v2 matches the card shadow. Its popover shadow differs in both themes (`0 12px 28px -10px …`).

### 1.7 Focus
- One ring everywhere: `outline: 2px solid var(--aui-focus)`, shown **only on `:focus-visible`**, never on a click or tap.
- `outline-offset: 2px` outside (buttons, links, switches, cards) is the default. Use `-2px` inside for rows and options in a
  scroller, segments flush in a track, and cells. Observed counts: 285 outside, 184 inside.
- **Text fields, text areas, composers and search fields get no ring.** At rest they show a `--aui-border` hairline, and on
  focus only the edge firms to `--aui-border-strong`. Buttons inside a field (clear, show, copy) still get the ring.
- Components scope the ring colour locally (`--ui-as-focus: var(--aui-focus, …)`).

### 1.8 Iconography
- **Hugeicons Free** (MIT): rounded, **1.5px stroke**. Each icon is inlined into the item as a small SVG
  (`code/screens/app-shell/hugeicons.tsx` re-implements `HugeiconsIcon`), so no icon package is needed at runtime.
- **Sizes:** 12px (chevrons, carets, icons in small text), 14px (small buttons, menu rows, chips), **16px default** (buttons,
  fields, list rows, toolbars), 20px (empty states, card tiles).
- **Colour:** `--aui-muted` at rest, `--aui-ink` on hover, press or on. A state colour (`--aui-warning` and so on) only inside a badge or notice, **never on a plain button**.
- **Agents:** an AI agent is always its **pixel mark**: a 3×3 grid of 3px squares in a 16px box, mirrored and derived from the
  agent's id, with at least 5 squares, in the agent's colour. It twinkles (opacity 1 → .2, diagonal wave) while working. A person next
  to an agent is all 9 squares in ink. **Never sparkles, a robot or a magic wand.**
- Icon-only buttons need `aria-label`, and the icon is `aria-hidden` (Button docs).

### 1.9 Layers (no z-index war)

| Layer | Mechanism |
|---|---|
| Modal | native `<dialog>` + `showModal()`, `::backdrop`; the page behind is inert |
| Overlays (menus, popovers, tooltips, hover cards, pickers) | `popover` attribute → **top layer**; never clipped |
| Toasts | `position: fixed` in a corner, above the page, below an open dialog |
| Inside a component | `z-index: 1–6` (sticky heads, line numbers, a dragged thumb) |
| Page | **no z-index** (`auto`) |

Observed: z-index 1–6 makes up 97 % of uses. A handful of 10s and 1000s sit inside demos.

### 1.10 Motion
- Easing `--aui-ease: cubic-bezier(0.22, 1, 0.36, 1)`. **Spring** `cubic-bezier(0.34, 1.56, 0.64, 1)` is only for a pop, never for movement across the screen.
- Durations: **Instant 120ms** (hover and press colours, a button's dip), **Quick 160ms** (fades, a chevron, a tooltip), **Standard 220ms**
  (menus and popovers opening, a highlight gliding, a branch folding), **Calm 320ms** (a card moving, a panel resizing), **Slow 420ms**
  (whole-list entrances, staggered 30–60ms per item). Anything a person waits on stays under 250ms. Exits run a little faster than entrances.
  Observed: 140ms (592) and 160ms (572) dominate.
- Patterns: **Rise** (fade in from 4px below), **Pop** (scale .86 → 1), **Glide** (a highlight moves rather than jumps), **Sheen**
  (skeleton loading sweep), **Twinkle** (agent working). **At most one eye-catching motion per component.**
- `prefers-reduced-motion: reduce` turns movement off and keeps only the change of state, a fade at most. 198 kit CSS files implement it.
- Button: press scales to 97%. Loading swaps the icon for a spinner and keeps focus with `aria-busy` rather than becoming disabled.

### 1.11 Composition rules ("do / don't")
These are stated on the DS pages or repeated across `docs.json` (`whenToUse` / `whenNotToUse` / `notesForAi`):
- Use one focus ring, and only for the keyboard. Fields get no ring.
- Keep icons quiet. Colour is reserved for state, and agents use the pixel mark.
- Don't use z-index for overlays; use the top layer and native `<dialog>`.
- Every screen ships **loading** (skeletons in the shape of the real content, inside the same cards), **empty** (one
  `EmptyState`: a title, one line and one action), and usually an `error` state, all through props (`loading`, `empty`).
- Make a "live" change visible in place first, then move it (for example, a card changes state, then glides to its new column).
- Badges hold one or two words, never something clickable (use Button or Tag Input). Use a Switch for a setting that applies at once and a Checkbox for one that waits for submit.
- Data and callbacks come in as props, and sample data is only a default (`onNavigate(label)`, `onApprove`, …).
- Responsiveness is built in: phone layouts below 560–760px, 16px field text and 36px targets on touch.

---

## 2. Catalog and docs metadata, and the dependency table

### 2.1 `catalog.json` (269 items)
Each item has exactly these fields: `id`, `name`, `section` (components 163 / screens 51 / blocks 16 / illustrations 31 / motion 8),
`codePath`, `stylePath`, `access` (`free` | `pro`), `status` (`ready` | `done` | `waiting` | `pending`), `description`, `sourceFiles[]`.
**No categories, tags or dependency fields.** Screens: 46 `waiting`, 4 `pending`, 1 `ready`, all `pro`, with empty descriptions.
Blocks: 9 `pending`, 5 `waiting`, 2 `free/ready`.

### 2.2 `docs.json` (269 entries keyed `section/id`)
Fields: `whenToUse[]`, `whenNotToUse[]` (`{text, link?{label,href}}`), `usage` (an import example), `props[]` (`{name, type, default, description}`),
`keyboard[]`, `accessibility[]`, `motion[]`, `responsive[]`, `requirements[]`, `related[]` (ids, 202 entries), `notesForAi[]` (104 entries).
- `requirements` is the only dependency statement, and it is prose: `"React 19"`, `"@hugeicons/react"`, `"@hugeicons/core-free-icons"`,
  `"App Shell, Stat Card, Trend Chart and Button (installed with it)"`, `"Related: …"`. The Hugeicons packages are listed, but the
  code inlines its icons (`hugeicons.tsx` + `icons.ts` icon arrays), so they are **not** needed at runtime.
- `screens/*` `usage` imports from `@/components/ui/<id>`. In v2 the path is `@tavrix/screens/<id>` (the codegen knows the `screens` section,
  but `.tavrix/screens/` does not exist yet because nothing imports a screen).
- `next/navigation` is imported only by the screens' `demo.tsx`, never by `index.tsx`, so importing a screen does not pull in the Next router.

### 2.3 Dependency table: what each screen and block imports
Derived from `import … from` in every non-demo `.ts/.tsx` of each item. The shell's own icon modules (`app-shell/icons`,
`app-shell/hugeicons`) are omitted because nearly every screen uses them. **app-shell** itself pulls in command-menu, dropdown-menu,
empty-state, filter-menu, icon-button, popover, setup-guide, skeleton, spinner and text-field. Components that import other components:
`dialog→button`, `empty-state→button`, `stat-card→trend-chart`, `tooltip→icon-button`. Every other component stands alone.

**Key finding:** screens draw most of their UI with their **own local markup** plus app-shell helpers, not with kit components.
`button` is used by 23 screens, `text-field` by 11, `switch` by 9, `trend-chart` and `chat-composer` by 7 each, and `segmented-control`
and `select` by 6 each. Everything else is used by 0–2 screens. `agent-inbox-board`, `agent-activity`, `agent-usage`, `agent-run-detail`,
`agents` and `agent-schedules` import **no** kit component at all. Importing the screen is therefore the only way to get its look.
Composing from components "following the screen" will not reproduce it.

| Kind | Id | status | Kit components imported | Shared parts from other screens | docs `requirements` says installed with it |
|---|---|---|---|---|---|
| screen | `agent-activity` | pending | – | **app-shell** | App Shell |
| screen | `agent-analytics` | ready | trend-chart | agent-run/icons, **app-shell**, prompt-explorer/icons, settings-profile/icons | App Shell and Trend Chart |
| screen | `agent-chat` | waiting | button, chat-composer, switch, thinking-state | **app-shell** | App Shell, AI Chat / Start (for its chat thread), Chat Composer, Thinking State and Button |
| screen | `agent-chat-progress` | waiting | button, chat-composer, tool-call-card | **app-shell** | App Shell, Chat Composer and Tool Call Card |
| screen | `agent-chat-rail` | waiting | button, chat-composer | **app-shell** | App Shell and Agent / Thread |
| screen | `agent-handoffs` | waiting | handoff-swimlanes | agent-analytics/icons, agent-permissions/icons, agent-run/icons, **app-shell**, prompt-explorer/icons | App Shell and Handoff Swimlanes |
| screen | `agent-inbox-board` | waiting | – | agent-chat-rail/icons, **app-shell**, settings-general/settings-icons | App Shell |
| screen | `agent-memory` | pending | – | agent-activity/agent-layout, agent-activity/icons, agent-chat/icons, **app-shell**, evals/icons | App Shell |
| screen | `agent-orchestration` | waiting | context-map | agent-activity/icons, agent-analytics/icons, agent-chat-rail/icons, agent-chat/icons, agent-permissions/icons, agent-run/icons, agents/icons, **app-shell**, brand-regions/icons, evals/icons, workflow-builder/icons | App Shell |
| screen | `agent-permissions` | waiting | button, dropdown-menu | agent-activity/agent-layout, agent-activity/icons, **app-shell** | App Shell |
| screen | `agent-run` | waiting | agent-plan, button, inline-diff, thinking-loader, tool-call-card | **app-shell** | App Shell Inset, Agent Plan, Tool Call Card, Approval Card, Inline Diff, Thinking Loader and Button |
| screen | `agent-run-detail` | waiting | – | agent-activity/agent-layout, agent-inbox-board/icons, agent-run/icons, **app-shell**, evals/icons | App Shell |
| screen | `agent-schedules` | waiting | – | agent-activity/agent-layout, agent-activity/icons, agents/icons, **app-shell**, evals/icons, workflow-builder/icons | App Shell |
| screen | `agent-skills` | waiting | – | agent-activity/icons, agent-inbox-board/icons, **app-shell**, settings-preferences/icons | App Shell |
| screen | `agent-tasks` | waiting | – | agent-activity/agent-layout, agent-chat-rail/icons, **app-shell**, evals/icons, inbox/data | App Shell |
| screen | `agent-thread` | waiting | – | agent-chat-rail, agent-chat-rail/index.css, agent-chat-rail/thread | App Shell and Chat Composer – installed with it |
| screen | `agent-tool-calls` | waiting | integration-picker | agent-analytics/icons, agent-chat/icons, agents/icons, **app-shell**, workflow-builder/icons | App Shell |
| screen | `agent-usage` | waiting | – | agent-activity/agent-layout, **app-shell** | App Shell |
| screen | `agents` | pending | – | agent-activity/agent-layout, agent-activity/icons, agent-inbox-board/icons, **app-shell**, evals/icons, settings-preferences/icons | App Shell |
| screen | `ai-chat-agents` | waiting | chat-composer | agent-chat/chat, **app-shell** | App Shell, Assistant Home and Chat Composer |
| screen | `ai-chat-revenue` | waiting | chat-composer, model-usage, trend-chart | agent-chat/chat, **app-shell**, crm/icons | App Shell, Assistant Home, Chat Composer, Trend Chart and Model Usage |
| screen | `ai-chat-spend` | waiting | trend-chart | ai-chat-revenue/ai-chat | App Shell, Assistant Home, Chat Composer, Trend Chart and Model Usage |
| screen | `analytics` | waiting | button, stat-card, trend-chart | **app-shell** | App Shell, Stat Card, Trend Chart and Button |
| screen | `app-shell` | waiting | command-menu, dropdown-menu, empty-state, filter-menu, icon-button, popover, setup-guide, skeleton, spinner, text-field | – | – |
| screen | `app-shell-flat` | waiting | – | **app-shell** | App Shell Inset |
| screen | `assistant-home` | waiting | chat-composer | agent-chat/chat, **app-shell** | App Shell, Chat Composer and Thinking State |
| screen | `assistant-overview` | waiting | button | agent-chat/chat, **app-shell**, assistant-home | App Shell, AI Chat / Start and Button |
| screen | `brand-regions` | waiting | dropdown-menu | **app-shell**, prompt-explorer/ai-search | App Shell |
| screen | `crm` | waiting | button, data-table | **app-shell** | App Shell, Data Table and Button |
| screen | `evals` | waiting | button, inline-diff, kpi-chart, segmented-control | **app-shell** | App Shell Inset, KPI Chart, Inline Diff, Segmented Control and Button |
| screen | `files` | waiting | button, filter-menu | **app-shell** | App Shell |
| screen | `folder` | waiting | button | **app-shell**, files/folders | App Shell Inset |
| screen | `inbox` | pending | button | agent-chat-rail/icons, agent-chat/icons, **app-shell** | App Shell |
| screen | `integrations` | waiting | button, text-field | **app-shell** | App Shell |
| screen | `kanban` | waiting | button, switch, text-area, text-field | agent-chat-rail/icons, agent-chat/icons, **app-shell** | App Shell and Button |
| screen | `onboarding` | waiting | button, segmented-control, switch, tag-input, text-field | analytics/icons, **app-shell**, assistant-home/icons | App Shell, Segmented Control and Button |
| screen | `onboarding-brand` | waiting | – | onboarding-website/icons, onboarding-website/onboarding-flow | Onboarding / Website (installed with it – frame, field and dashboard come from there) |
| screen | `onboarding-ready` | waiting | – | onboarding-website/onboarding-flow | Onboarding / Website (installed with it – frame, dashboard and agent mark come from there) |
| screen | `onboarding-tone` | waiting | – | onboarding-website/onboarding-flow | Onboarding / Website (installed with it – frame and dashboard come from there) |
| screen | `onboarding-website` | waiting | – | – | – |
| screen | `prompt-explorer` | waiting | – | agent-chat-rail/icons, **app-shell**, crm/icons, settings-profile/icons | App Shell |
| screen | `settings-general` | waiting | button, text-area, text-field | **app-shell** | App Shell, Settings / Profile (its sidebar) and Button |
| screen | `settings-members` | waiting | button, checkbox, filter-menu, text-field | **app-shell**, crm/icons, kanban/icons, settings-general/settings-icons, settings-profile/settings-rows, settings-security/focus | App Shell, Settings / Profile (its sidebar), Filter Menu and Button |
| screen | `settings-models` | waiting | button, segmented-control, select, switch, text-field | ../illustrations, agent-chat/icons, **app-shell**, evals/icons, settings-general/index.css, settings-general/settings-icons, settings-profile/settings-rows, settings-security, settings-security/focus, settings-security/index.css | App Shell, Settings / Profile (its sidebar), Settings / General and Settings / Security (their rows and switches), the Model Wheel illustration, Button and Segmented Control |
| screen | `settings-notifications` | waiting | select, switch | **app-shell**, kanban/icons, settings-general/index.css, settings-general/settings-layout, settings-security/index.css | – |
| screen | `settings-preferences` | waiting | button, segmented-control, select, switch, text-area | agent-chat/icons, **app-shell**, settings-general/index.css, settings-general/settings-layout, settings-models, settings-models/index.css, settings-security/focus, settings-security/index.css | App Shell, Settings / Profile (its sidebar), Settings / General, Settings / Security and Settings / Models (their rows, switches and model pickers), the Model Wheel illustration, Button and Segmented Control |
| screen | `settings-privacy` | waiting | button, segmented-control, switch | **app-shell**, settings-general/index.css, settings-general/settings-layout, settings-notifications/icons, settings-security/focus, settings-security/icons, settings-security/index.css | App Shell, Settings / Profile (its sidebar), Settings / General and Settings / Security (their rows, switches and badges), Button and Segmented Control |
| screen | `settings-profile` | waiting | button, select, text-area, text-field | **app-shell**, settings-general/settings-icons, settings-general/settings-layout | App Shell and Button |
| screen | `settings-security` | waiting | button, select, switch, text-field | **app-shell**, settings-general/index.css, settings-general/settings-layout | App Shell, Settings / Profile (its sidebar), Settings / General (its rows) and Button |
| screen | `settings-subscription` | waiting | button, segmented-control, text-field | agent-chat/icons, analytics/icons, **app-shell**, assistant-home/icons, settings-profile/settings-rows, settings-security/focus | App Shell, Settings / Profile (its sidebar), Segmented Control and Button |
| screen | `workflow-builder` | waiting | select, switch, text-area, text-field | **app-shell** | App Shell |
| block | `agent-gallery` | pending | – | – | – |
| block | `agent-overview` | pending | – | – | – |
| block | `app-directory` | pending | – | – | – |
| block | `client-context` | pending | – | – | – |
| block | `invoice-credit` | pending | – | – | – |
| block | `kpi-board` | pending | trend-chart | – | – |
| block | `live-session` | pending | agent-steering, collaboration-stream, context-window | – | – |
| block | `logo-marquee` | ready | – | – | – |
| block | `metrics-dashboard` | pending | trend-chart | – | – |
| block | `mission-control` | waiting | agent-fleet, agent-inbox, agent-recap | – | – |
| block | `mission-timeline` | waiting | agent-fleet, agent-inbox, agent-lanes, agent-recap | mission-control | – |
| block | `pricing-plans` | waiting | – | – | – |
| block | `revenue-chat` | pending | chat-composer, empty-state, model-usage, skeleton, trend-chart | – | Chat Composer, Trend Chart, Model Usage, Empty State and Skeleton |
| block | `run-inspector` | waiting | agent-tree | – | – |
| block | `task-board` | waiting | – | – | – |
| block | `testimonial-wall` | ready | – | – | – |

---

## 3. Shared infrastructure across screens

### 3.1 `screens/app-shell` (index.tsx 248 lines → shell.tsx 9 892 lines, index.css 4 429 lines, icons.ts 989 lines)
`index.tsx` re-exports the compiled implementation with types:
- **Frame:** `AppShell` (`AppShellProps`: `nav`, `groups`, `active`, `onNavigate`, `header {title, actions}|false`, `workArea`, `back`, `rail`, …),
  `ShellMenu`, `ShellPopover`, `useWorkArea`, `useShellWorkArea`, `WorkspacePanel`, `ArtifactChips`.
- **Types:** `ShellNavItem {label, icon, count?}`, `ShellNavGroup {label, items, empty?}`, `ShellChat`, `ShellUser`, `ShellWidth`, `ShellSetupGroup`,
  `ShellArtifact`, `ShellFile`, `WorkAreaTab`, `WorkspaceTool`, `WorkspaceSource`, `WorkAreaOptions`, `WorkArea`, `HugeIcon`, `IconProps`.
- **Building blocks used by every screen:** `Icon {icon,size,stroke,color}`, `SectionHead {title,count,left,right}`, `Tabs {items,value,onChange,controls}`,
  `SearchField`, `SortButton`, `ViewToggle (grid|list)`, `FilterButton (groups/value)`, `MenuSelect`, `BarPick`, `EmptyState {title,text,action,icon,bare}`,
  `Spinner`, `Skeleton {width,height,radius}`, `Loading`, `TemplateCard`, `Wireframe`, `Flag`, `useToast()` → `[node, show(text)]`, `rovingKey()` (arrow-key roving),
  `fileGlyph`, `fileKinds`.
- **Sample data (defaults only):** `defaultProjects`, `sampleArtifacts`, `sampleSources`.
- **Icons:** `AnalyticsIcon`, `ChatsIcon`, `SettingsIcon`, `ComputerIcon`, `FilterIcon`, `ArrowLeft01Icon`, … plus `app-shell/icons.ts`
  (Hugeicons arrays) and `app-shell/hugeicons.tsx` (`HugeiconsIcon`, default size 24, `strokeWidth` optional).
- Note: the shell exports its own **`Tabs`**. v2's `TabStrip` header says "the base has no tabs item", but the kit's frame provides tabs and work-area tabs.

### 3.2 Shared layout modules (cross-screen imports)

| Module | Exports | Used by |
|---|---|---|
| `agent-activity/agent-layout.tsx` | `AgentShell` (AppShell + agent nav), `agentNav(inbox)`, `agentGroups()`, `AgentPage`, `agentApps`, `AgentApp` | agent-memory, agent-permissions, agent-run-detail, agent-schedules, agent-tasks, agent-usage, agents |
| `settings-general/settings-layout.tsx` (+ `.css`) | `SettingsShell`, `settingsGroups`, `SettingsPage`, `SettingsSkeletonCard/Row/Line/Control/Switch/Ghost/Area`, icons | settings-notifications, -preferences, -privacy, -profile, -security |
| `settings-profile/settings-rows.tsx` | `SettingsCard`, `SettingsRow`, `SettingsLabel`, `SettingsControl`, `SettingsHead`, `SettingsSelect` | settings-members, -models, -subscription |
| `settings-security/focus.ts` | `focusAfterRemove()`, `useReturnFocus()` | settings-members, -models, -preferences, -privacy, -subscription |
| **CSS coupling** `settings-general/index.css`, `settings-security/index.css`, `settings-models/index.css` | imported as stylesheets by sibling screens | settings-models, -notifications, -preferences, -privacy, -security |
| `onboarding-website/onboarding-flow.tsx` | `OnboardingLayout`, `OnboardingSteps`, `ChipField`, `AgentMark`, `AgentPreview`, `ObwIcon`, `Monogram` | onboarding-brand, -ready, -tone |
| `agent-chat/chat.tsx` | `useChat`, `ChatMessages`, `ChatMessage`, `sampleChats` | ai-chat-agents, ai-chat-revenue, assistant-home, assistant-overview |
| `agent-chat-rail/thread` (+ index.css) | the thread view | agent-thread |
| `*/icons.ts` | Hugeicons arrays | shared freely (agent-run, evals, agent-chat, agents, workflow-builder, …) |

So a fork of one settings or agent screen pulls in its siblings' TS **and CSS**. Fork the shared module once, not once per screen.

### 3.3 Local CSS variables and how they map onto `--aui-*` (`.ui-as` in app-shell/index.css)

| Local var | Maps to | Light fallback | Dark fallback (`:where(.dark,[data-theme=dark]) .ui-as`) |
|---|---|---|---|
| `--card`, `--panel` | `--aui-surface` | #fff | #1b1b1e / #141416 |
| `--page`, `--side-tint`, `--chip`, `--subtle` | **`--aui-subtle`** (translucent) | #f8f8f8 … | #0e0e10 … |
| `--line`, `--line-soft` | `--aui-border` | .06 / .04 | .08 / .05 |
| `--line-strong`, `--edge-active` | `--aui-border-strong` | .10 / .14 | .14 / .18 |
| `--ink`, `--strong` | `--aui-ink` | .88 / #000 | .9 / #fff |
| `--text`, `--muted` | **both `--aui-muted`** | .61 / .45 | .62 / .45 |
| `--faint`, `--placeholder` | `--aui-placeholder` | .27 | .28 |
| `--accent` | `--aui-info` | #0070d6 | #4fb0fe |
| `--ui-as-focus` | `--aui-focus` | | |
| `--button` | `--aui-primary` | | |
| `--card-shadow` | `--aui-shadow-card` | | |
| `--radius-panel` | `--aui-radius-lg` + 2px | 12px | |
| `--ease`, `--font` | `--aui-ease`, `--aui-font` | | |
| **Hard-coded, no `--aui-*`:** `--tray`, `--chip-hover`, `--hover`, `--button-hover`, `--accent-soft`, `--frame`, `--disabled`, `--on-ink`, `--ink-hover`, `--select`, `--toggle-off`, `--switch-on`, `--logo-bg`, `--shadow`, `--card-shadow-hover`, `--frame-gap: 8px`, `--as-head-h: 48px` | – | #f4f4f4, rgba(0,0,0,.06), .03, … | #1d1d20, rgba(255,255,255,.09), .05, … |

Other screens follow the same pattern with prefixed names (`--ui-<prefix>-focus` in 52 places, `-c-blue/-c-green/...` chart hues mapped to
`--aui-blue…`, `-wait-bg/-run-bg/-ok-bg/-warn-bg` mapped to the status `-soft` tokens, `-edge`, `-tip`, `-row-h`).

### 3.4 Does v2's `tokens.css` give the screens what they need?
- **Every `--aui-*` name the kit reads is defined in both themes** (a script compared all `var(--aui-…)` uses in components, screens
  and blocks, excluding the 26 runtime `--aui-tw-*`, with tokens.css). Nothing is missing by name.
- `<html data-theme="dark">` is set in `src/app/layout.tsx:56` and by `public/lang-boot.js:25`, so the kit's `:where(.dark,[data-theme=dark])`
  blocks fire in dark. In light (`data-theme="light"`) the kit falls back to its light values. That is correct. **Never drop the
  attribute in dark**, because `:root` alone would give v2's dark `--aui-*` values combined with the kit's light hard-coded locals (`--hover`, `--tray`, `--disabled`, …).
- **Values that will make imported screens look wrong or different from the kit:**
  1. `--aui-placeholder` is .58 in both themes, against the kit's .30. It sits almost on top of muted (.61/.68), so the third text tier
     (faint, placeholder, disabled hints) disappears. Screens use `--faint` for timestamps and secondary meta.
  2. `--aui-muted` is .61/.68, against the kit's .45/.46. Screens map **both** `--text` and `--muted` to it, so muted text is much louder than the kit intends.
     This was raised for 11px contrast; the kit's answer is 12–13px text in muted.
  3. Dark `--aui-subtle` .06 (kit .04) feeds the shell's `--page` and `--side-tint`. Over `--aui-page` #111113 this composites to ≈#1f1f21,
     which is **lighter than `--aui-surface` #1c1c1e**, so the inset card can read darker than the page around it. Check at 1440, dark.
  4. Borders are lighter than the kit's: dark `--aui-border` .08 against .14 and strong .16 against .20; light .06/.10 against .08/.13. Cards rely on the
     0.5px ring, so dark mode edges will be faint.
  5. `--aui-shadow-popover` differs in both themes. `--aui-overlay` dark is #232326, against the kit's #1f1f22.
  6. Light hues are darkened to ≥4.9:1, so charts in imported screens (trend-chart, model-usage, kpi-chart) read darker than the kit's light theme. This is intentional, but it is a visible difference.
  7. `--aui-font` puts Pretendard after Inter, and `--aui-font-mono` puts JetBrains Mono first, where the kit uses system mono. Harmless, but a difference.
- **Tokens worth adding**, so herdview's own code stops reaching for literals: a 2px-grid spacing scale (`--aui-space-{2,4,6,8,12,16,24}`
  or Tailwind `--spacing: 2px`), the control heights (`--aui-control-sm/md/lg: 24/28/32px`), the type sizes (`--aui-text-11/12/13/15`),
  the durations (`--aui-dur-instant 120ms / quick 160ms / standard 220ms / calm 320ms / slow 420ms`), `--aui-spring`, and a **terminal palette
  for both themes** (today it is hard-coded amber, see 4.1).

---

## 4. Where herdview_v2 breaks these rules today

### 4.1 Ad-hoc colours (outside tokens.css)
- `src/lib/client/attach.ts:117-137`: the xterm theme is hard-coded **amber/brown** (`background #151310`, `cursor #f0a830`, ANSI set). That is the
  v1 "herdview" style, which tokens.css explicitly says was not carried (Q4). It ignores light theme and the kit's neutral `#1c1c1e`.
- `src/lib/client/find.ts:18-23`: the find-match colours are amber literals.
- `src/lib/client/back-layers.ts:696`: the favicon SVG uses `#12100e` / `#f0a830`.
- `src/app/layout.tsx:39-40`: the theme-colour literals duplicate `--aui-page`. This one is acceptable.

### 4.2 Iconography: none
`src/components/**` contains **no icons at all**: no `<svg>`, no Hugeicons, no `Icon`. Text glyphs are used instead: `components/kit/TabStrip.tsx:66` (`×`),
`components/workbench/TerminalView.tsx:69` (a button whose only content is `×`), `components/machines/ConnectionPanes.tsx:45` (`✓`). This breaks the
Hugeicons 1.5px / 16px rule and the "icon-only button has an aria-label" rule, and agents have no pixel mark anywhere.

### 4.3 Type scale
- `text-sm` (14px/20) is used **161×** and `text-xs` (12px) **162×**. The kit's body size of **13px** does not exist in v2's Tailwind theme. Most rows and
  descriptions are therefore one step larger than the kit's, and the app is visibly less dense than imported screens will be.
- `body` in `globals.css` sets no font-size (16px default), so un-classed text is 16px. The kit's micro-label (11px, +0.5px tracking, weight 500) and
  `tabular-nums` on counts are not applied consistently.
- `globals.css:79-83` **overrides kit internals** (`.ui-cmc__label`, `.ui-segc[data-size=sm] .ui-segc__count`) to 11px. This is reasonable as a floor, but it is a patch on vendor classes that the kit-first rules should record.

### 4.4 Spacing, radius, layers, motion
- Off-grid spacing is rare: `gap-5` ×11, `gap-8` ×6, `p-8` ×3, `pl-5`/`pb-5`, `mt-10`, with 486 on-scale uses. It is concentrated in `components/machines/*` and `components/shell/*`.
  Arbitrary values: `inset-y-[0.8125rem]` (`workbench/FrameKeyRow.tsx:29`), `text-[0.7rem]`, and 8× `border-[var(--aui-border)]`.
- `rounded-md` (8px, not a DS step) ×18, next to `rounded-lg` ×21.
- z-index on the page: `shell/AwayNotice.tsx:75` (`fixed … z-40`, a toast should be the notification-stack's own fixed corner, not z-40),
  `pane-tools/PaneToolHost.tsx:38` (`absolute inset-0 z-20`, an overlay done by stacking instead of a dialog or popover),
  `workbench/SplitDivider.tsx:95` (`z-10`), `app/kit/page.tsx:12` (sticky `z-10`).
- **No `motion-reduce:` anywhere and no durations.** The hand-written UI has no kit motion (no rise, glide or sheen), so imported screens will feel alive next to static herdview parts.
- Focus: `focus-visible:outline-2` with `outline-focus` is right, but `focus-visible:outline-offset-1` appears in one place (the kit uses 2 or −2) and there is no rule for fields.

### 4.5 Hand-made components that duplicate kit ones (kit-first breaks)
- **Frame:** `components/shell/ShellFrame.tsx`, `ShellHeader.tsx`, `ShellMenu.tsx`, `StatusBar.tsx` replace `screens/app-shell` (K3). `ShellMenu` duplicates `AppShell`'s `ShellMenu` and `profile-menu`.
- **`components/kit/TabStrip.tsx`** ("NEW, base has no tabs"): the kit has app-shell `Tabs` and work-area tabs.
- **`components/workbench/SplitDivider.tsx`** (0 kit imports) is what `PaneArea.tsx:19` uses. The kit adapter `components/kit/SplitPane.tsx` (over
  `resizable`) is exported but **not used** by the Workbench.
- **`components/workbench/FrameKeyRow.tsx`** (0 kit imports) is used instead of `components/kit/KeyBar.tsx`. Its header gives a reason (the owner froze the terminal frame, Q6), so it complies with K4, but `KeyBar` is now used only by the `/kit` gallery.
- **Explorer:** `components/explorer/ExplorerPanel.tsx` imports no kit component (it relies on `WorkspaceTree`). The reference is app-shell's project sidebar.
- **Agents:** `agents/AgentsScreen.tsx`, `InboxPanel.tsx`, `DecisionPanel.tsx`, `SubagentsPanel.tsx`, `ReviewPanel.tsx`, `ReleasePanel.tsx`, `EvidencePanel.tsx` and `DiffProof.tsx`
  are hand-built "borrowing the idea" of `agent-inbox`, `decision-card`, `agent-tree`, `review-center`, `approval-gates` and `inline-diff`, none of which are imported.
- **Insights:** `insights/TrendsTab.tsx`, `ActivityTab.tsx`, `MilestonesTab.tsx`, `NotesTab.tsx` and `OverviewTab.tsx` hand-build trend-chart, data-table,
  agent-time-split, comment-thread and agent-fleet layouts. Only `stat-card` is imported.
- **Machines:** `machines/MachineRow.tsx`, `FleetParts.tsx`, `HealthParts.tsx`, `HerdrSection.tsx` (0 kit imports), `PairingsSection.tsx`, and `MachineDetailScreen.tsx`
  ("borrowed from agent-detail") should come from `integrations`, `data-table` and `agent-monitor`.
- **Settings:** `settings/SettingsLayer.tsx` and the `*Sections.tsx` files re-draw `settings-general`'s layout ("T3, read, not imported"). The
  kit's `SettingsShell`, `SettingsCard` and `SettingsRow` are unused. `settings/GuideTips.tsx` wraps setup-guide and tips-panel (fine).
- **Pane tools:** `pane-tools/FilesTool.tsx` (0 kit imports; `tree-view` and `code-block` exist), and `GitChanges.tsx`, `GitBranches.tsx`, `GitRemote.tsx`
  ("borrowed from diff-viewer / branch-switcher") where `change-summary`, `inline-diff`, `commit-trail` and `agent-branches` exist.
- **Workbench chat:** `workbench/ChatSections.tsx`, `ChatSheet.tsx` and `ComposerExtras.tsx` (338 lines) hand-build what `chat-composer`, `message-actions` and
  `thinking-state` give, and what `agent-chat-rail` / `agent-thread` lay out.
- `components/kit/*` adapters that are fine to keep: `StatusPill` (Badge plus lane mapping), `toast.ts` (Toaster), `HostPicker` (Select), `ConfirmGate` (AlertDialog),
  `WorkspaceTree` (tree-view). `concepts.ts` is the audit ledger. Note that it marks decision-card, agent-inbox and commit-trail as "base", yet none of them is imported.

### 4.6 Worst offenders, ranked
1. **Zero screens imported.** The kit's look lives in the screens' own markup, not in components (see 2.3), so no amount of component reuse reproduces it.
2. **No icons and no agent pixel mark** anywhere in the UI.
3. **Token drift that changes the look of anything imported:** placeholder .58 and muted .61/.68 collapse the text hierarchy, borders are fainter, and dark `--aui-subtle` makes the shell page lighter than its cards.
4. **14px body (`text-sm`) instead of 13px.** This, plus 16px defaults, makes the app less dense than the kit.
5. **Amber hard-coded terminal and find colours** (`lib/client/attach.ts`, `find.ts`) in an otherwise neutral, dual-theme system.
6. **Hand-made duplicates** where a kit adapter already exists (`SplitDivider` against `SplitPane`, `TabStrip` against app-shell `Tabs`; `FrameKeyRow` against `KeyBar` is at least documented), plus page z-index, and no reduced-motion or motion in herdview's own code.
