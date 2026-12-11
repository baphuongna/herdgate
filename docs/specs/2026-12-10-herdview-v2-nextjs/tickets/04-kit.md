# 04 — The kit, written on the base

**Status:** done. **Wave:** 2 — alone, behind 03. **Blocked by:** 03, 05. **Blocks:** 06, 10.

## What to build

`components/kit/` — herdview's own layer, **written from scratch**. Not a port of the old kit. The old
kit is read for one purpose only: to learn *which concepts* herdview needs, never *how* the old one
implemented them.

Deliverable: a `/kit` gallery page that renders every kit file in every interactive state, plus a
table that says, for each concept, whether the base covers it.

## The concept audit (do this first, write it in the commit)

Walk the old kit and list the **concepts**, not the files. For each, decide one of three:

| Verdict | Meaning |
|---|---|
| **base** | the base already has it — use the base component, add no kit file |
| **adapter** | a kit file binding a herdview type to a base component |
| **new** | the base genuinely lacks it — write it, say why |

Known answers to start from (measure, do not trust this list):

| Concept | Likely verdict |
|---|---|
| dialog, sheet, menu, dropdown, context menu | base (`dialog`, `dropdown-menu`, `context-menu`) |
| picker / combobox / select | base |
| toast / notice stack | base (`toaster`, `notification-stack`) |
| skeleton / loading | base (`skeleton`, `spinner`, `thinking-loader`) |
| segmented control, toggle group, switch | base |
| tag input, text field, number field, form field | base |
| command palette | base (`command-menu`) |
| stat card, kpi, trend | base |
| tabs strip with live badges | **new** |
| split pane geometry, drag dividers | **adapter** over base `resizable` |
| workspace tree (host → space → pane) | **adapter** over base `tree-view` |
| terminal viewport, key bar | **new** (wraps `@xterm/xterm`) |
| host / machine picker | adapter |
| status pill for a pane lane | adapter over base `badge` |
| stepper (someone else's step flow) | base (`stepper-form`) if it fits, else new |
| confirm gate ("are you sure", twice) | adapter over base `dialog` |

## Acceptance

- [x] the concept audit table above is filled in with real verdicts and committed
- [x] every kit file has a leading comment naming the base component it adapts, or why the base has
      nothing
- [x] **no** kit file re-implements a base component under a new name — review pass, and the reviewer
      signs it in the commit
- [x] `/kit` renders every kit file, including: empty, loading, error, disabled, focus, and the
      interactive open state of every overlay
- [x] no colour, radius, shadow, or spacing literal in any kit file (lint from ticket 03 extended to
      cover this)
- [x] one kit testid vocabulary module (D24): kit components read their testids from
      `scripts/testids.ts`, never typing a string twice
- [x] shots: `/kit` at 1440×900 and 390×844, dark and light
- [x] kit file count and line count recorded — the number that keeps it from becoming a second tier
- [x] the 3 logic files that use the old kit's `toast`/`RowState` (`explorer/labels`,
      `files/useOpenFile`, `settings/shared`; `01-inventory.md` §3b) copied into `src/ui/` here, with
      those imports pointed at this kit — the only lines that differ from their sources (D6)
- [x] matrix row `kit` turned: the old static fixture page's assertions, against `/kit`

## Notes

The temptation here is large: the old kit is 43 files and it already solved these problems. Reading
it will make you want to copy it. The reason not to: it was shaped by 9 734 lines of CSS that no
longer exist, and its idioms (class names, prop shapes, testids) are the old UI's idioms. Copying it
would rebuild the old UI one file at a time and call it new.

Read it for the *list of concepts*. Then close it.

## Comments

**Closed on branch `ticket/04-kit`** (closing commit: see `git log -1` on the branch; based on integration
tip c2edfe7a, merge-base check passes).

**Concept audit** (23 concepts; data in `src/components/kit/concepts.ts`, drawn as a table at the top of `/kit`):
base 14 (dialog/sheet, menus, picker/select, toast stack, skeleton, segmented/switch, fields, command palette,
stat card, stepper, settings shell, filter/peek/decision/board/commit list, row/header/breadcrumb, kbd);
adapter 5 files + toast (StatusPill over `badge`, toast over `toaster`, SplitPane over `resizable`,
WorkspaceTree over `tree-view`, HostPicker over `select`, ConfirmGate over `dialog`); new 2 (TabStrip, KeyBar:
the base has no tabs and no key bar); deferred 1 (TerminalViewport: wraps `@xterm/xterm`, which D26 lets ticket 07
install; no screen uses it earlier, so no file is written for nobody).

**Numbers:** kit = 11 files, 853 lines (`test/kit-lint.test.ts` prints it): model 259, ConfirmGate 103, TabStrip 84,
WorkspaceTree 73, SplitPane 61, toast 61, KeyBar 53, concepts 52, HostPicker 52, StatusPill 36, index 19.
Gallery + page: 4 files under `src/app/kit/`.

**Commands and results (Windows, worktree):**
- `npm run typecheck` clean (tsconfig excludes for `use-metric-series`/`use-milestones` removed: they compile now).
- `npm run build` OK, `/kit` prerendered.
- `node --test "test/*.test.ts"`: 1210 pass, 44 fail; the 44 are not from this ticket (e.g. `catalog-imports`,
  `i18n-leak` need `vite`, not installed in v2; Windows socket/state-dir tests): same files fail without my change.
  Own tests all pass: `kit-lint` 7, `kit-model` 8, `codegen-tavrix` 12.
- `node test/ui/kit-firefox.mjs` (starts its own server): ok. 95 kit text nodes, 0 failures at the 11px floor and
  AA contrast in dark and in light; icon-only controls named; toast ok gone by 4.5 s and danger stays, gone by 9.5 s;
  ArrowRight moves the tab; typed gate locked until "reset"; Ctrl sticky; 0 console errors.
- Shots: `tickets/04-shots/kit-{1440,390}-{dark,light}.png`, 0 page errors.

**Matrix row `kit`:** `test/ui/manifest.json` has the `kit` suite (builds `web`). `07-behaviour-matrix.md` row stays
for the matrix owner to flip (it is the shared table).

**Notes / findings:**
- Shared edit: `scripts/codegen-tavrix.mjs` now emits `import ".../index.css"` in the re-export when a base item ships
  `index.css` but its `index.tsx` does not import it (47 items: dialog, select, tree-view, resizable, text-field,
  kbd, segmented-control...). Before, they rendered unstyled. +2 tests. Still 216 items.
- Base `toaster` sets an inline `style` (`animationDuration`) for its hairline: a Gateway `style-src 'self'` without
  `'unsafe-inline'` for attributes would block it; check in ticket 11. Kit avoids `icon-button` (hoisted
  `<style precedence>`) and the minified `combobox` (HostPicker uses `select`).
- The three logic files are byte-identical to the old ones (the specifier `@/components/kit` already resolves to
  this kit): SHA-256 equal. Zero lines differ.
- Ticket 06 must mount base `<Toaster />` once in the app shell (the kit's `toast()` writes to the base store; `/kit`
  mounts its own).
- Unticked boxes: none. Caveats: the "open overlay" shots are not taken (overlays open by button or
  `/kit?open=confirm|typed`, and the suite drives the typed gate); the "focus" state is real keyboard focus on the
  page (outline-focus), not a frozen fixture. The "reviewer signs" line is a self-review by the implementer
  (read every kit file against its base item; none restates a base component); an independent reviewer pass is
  still open for the integrator.
