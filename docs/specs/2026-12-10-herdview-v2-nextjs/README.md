# herdview_v2 — rebuilt on Next.js, TavrixUI as the base UI

Owner's direction, 10/12/2026:

> *"I don't want it to look alike — I want to use Next.js itself. Rebuild into a new `herdview_v2`…
> TavrixUI as the main base UI to build herdview v2."*
>
> *"Default is English. Rebuild completely fresh, I need a finished new build, no patching UI/UX from
> the old one. Logic features can cross over — UI/UX absolutely not."*

This spec set is the whole plan. It is written to be executed without asking a question that is
already answered here.

## Read in this order

| # | File | What it settles |
|---|---|---|
| 1 | [`00-decisions.md`](00-decisions.md) | **D1–D28 + Q1–Q6, O1–O9.** The owner's answers (Q6: the terminal frame is kept), every decision, and the nine measured questions — each now decided, its measurement proving the path or triggering its fallback. If you read one file, read this. |
| 2 | [`01-inventory.md`](01-inventory.md) | What exists, measured on `5c9e97897a31`. Sizes, the three `lib` tiers, the Vite plugins and their fates, copy reachability, versions. |
| 3 | [`03-architecture.md`](03-architecture.md) | How Next sits inside the existing custom server, routing, codegen, tokens, CSP, the shell, the one live data path. |
| 4 | [`04-base-ui.md`](04-base-ui.md) | TavrixUI in three tiers, what it has (269 items), what it lacks, the kit charter, the forbidden list. |
| 5 | [`05-screens.md`](05-screens.md) | The **105 jobs**, per screen, each with the surviving logic module that already does it. |
| 6 | [`06-copy.md`](06-copy.md) | English default, the 135 keys that survive verbatim, what dies, and how new copy is written. |
| 7 | [`07-behaviour-matrix.md`](07-behaviour-matrix.md) | **The acceptance list.** 46 old suites → 45 rebuilt + 1 dropped. |
| 8 | [`08-plan.md`](08-plan.md) | Waves, what blocks what, concurrency ceiling, what goes wrong. |
| 9 | [`tickets/`](tickets/) | Twelve tickets, each in its wave. |

## The shape of the batch in one table

| | Files | Lines |
|---|---|---|
| **Carried verbatim** — `src/lib` | 101 | **24 468** |
| **Carried verbatim** — `server/` + `adapter/` | 29 | **5 633** |
| **Is the base** — `vendor/tavrix` | 537 | 208 663 (+64 495 CSS) |
| **Thrown away** — old `components/` | 187 | **28 027** |
| **Thrown away** — old CSS | 32 | **9 734** |
| **Written new** — screens + kit | ~187 | ~28 000 |
| **Rewritten** — browser suites | 45 | ~19 000 |

Thirty thousand lines of logic survive untouched. Thirty-eight thousand lines of UI die. The rebuild
is not cheaper than a port; it buys a UI that is *of* the base instead of beside it.

## Five owner answers, and what each changed

| | Answer | Consequence |
|---|---|---|
| **Q1** | Copy `src/lib` | Two copies diverge from commit one; repaid by extracting a package at parity |
| **Q2** | Follow the proposal | Server draws the frame for three read-only screens; one live data path; dropped if not measurably faster |
| **Q3** | Follow the proposal | Ticket 01 answers whether CSP blocks Next — before anything else is built |
| **Q4** | **Rebuild the UI completely** | the old UI is deleted, not kept beside the new (D4); the 46 suites die as evidence, the amber theme dies; the matrix replaces them. *`--aui-*` stays as the one token table, because the vendor's components read it (D17, corrected on review)* |
| **Q5** | **English default** | English is the source; Vietnamese is a translation with a type-level guarantee it cannot lag |

## What is not negotiable

- **Nothing from the old UI crosses.** Not a component, not a stylesheet, not a class name, not a
  testid string, not a token. A diff that contains `herdview/src/components` or `herdview/src/styles`
  is wrong on sight.
- **The 135 keys `src/lib` reads cross verbatim**, with their Vietnamese. They are the logic's words.
- **The matrix is the proof.** A screen is done when its rows are `ok` with a command and shots — not
  when it renders.
- **No new dependency beyond `next` and `@tailwindcss/turbopack`** (D26). No state library, no CSS-in-JS, no second router.

## Position

Nothing has been executed. No branch, no `herdview_v2/` directory, no ticket opened.

The first action is ticket 01, and it is the only one that can stop the batch: whether
`script-src 'self'` blocks the inline bootstrap payload Next injects into every document. If it does
and neither per-route hashes (O9) nor a nonce save it, the plan needs the owner's decision before a
line of screen work is written.
