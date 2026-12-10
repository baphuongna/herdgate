# 04 — The kit, written on the base

**Status:** ready-for-agent. **Wave:** 2 — alone, behind 03. **Blocked by:** 03, 05. **Blocks:** 06, 10.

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

- [ ] the concept audit table above is filled in with real verdicts and committed
- [ ] every kit file has a leading comment naming the base component it adapts, or why the base has
      nothing
- [ ] **no** kit file re-implements a base component under a new name — review pass, and the reviewer
      signs it in the commit
- [ ] `/kit` renders every kit file, including: empty, loading, error, disabled, focus, and the
      interactive open state of every overlay
- [ ] no colour, radius, shadow, or spacing literal in any kit file (lint from ticket 03 extended to
      cover this)
- [ ] one kit testid vocabulary module (D24): kit components read their testids from
      `scripts/testids.ts`, never typing a string twice
- [ ] shots: `/kit` at 1440×900 and 390×844, dark and light
- [ ] kit file count and line count recorded — the number that keeps it from becoming a second tier
- [ ] the 3 logic files that use the old kit's `toast`/`RowState` (`explorer/labels`,
      `files/useOpenFile`, `settings/shared`; `01-inventory.md` §3b) copied into `src/ui/` here, with
      those imports pointed at this kit — the only lines that differ from their sources (D6)
- [ ] matrix row `kit` turned: the old static fixture page's assertions, against `/kit`

## Notes

The temptation here is large: the old kit is 43 files and it already solved these problems. Reading
it will make you want to copy it. The reason not to: it was shaped by 9 734 lines of CSS that no
longer exist, and its idioms (class names, prop shapes, testids) are the old UI's idioms. Copying it
would rebuild the old UI one file at a time and call it new.

Read it for the *list of concepts*. Then close it.
