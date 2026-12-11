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

**As of 2026-12-11, on `main` at `2cf21dd3`:** tickets 01–12 are `done`; the code is built, tested and merged. The batch's
own app (`herdview_v2/`) runs beside v1; v1 still serves 7847. Last full run: `verify.mjs --real` 40 pass, 0 fail
(report `sha256:d9a34959…`), v2 `npm test` 1392 pass, v1 `npm test` 1375 pass, root Gateway tests 35 pass.

### What is still open, and who owns it

The matrix has one row not `ok` (`share`; `s0-quick-wins` is dropped on purpose). Every unticked box in the tickets is
listed here, with the reason it is open.

**Can be done here (Linux, no device needed):**

| Box | Where | What is missing |
|---|---|---|
| INP gate | ticket 12, Performance | `test/perf/fleet-inp.mjs` has never been run: the earlier budget runs were on Windows. Run it for v1 and v2 and put the numbers beside v1's in `tickets/01-budget.md`. |
| heap/PSS gate | ticket 12, Performance | Page heap is measured (`/agents` first visit 3.69 MB against v1 3.33 MB, prefetch on intent). Server PSS from `/proc/<pid>/smaps_rollup` has not been measured; there are only Windows working-set numbers (v2 126.2 MB against v1 83.3 MB, 1.51×, under the 2× line). |
| O2 budget held | ticket 12, Performance | Rolls up the two above. First-load JS (297 KB gzip), LCP and first-visit heap are measured and close to v1. It closes once INP and PSS are in. |
| no `#rrggbb` outside `tokens.css`, no commented-out old code | ticket 12, Clean-up | No `--aui-*` is defined outside `app/tokens.css`, and there is no `legacy/`. About 30 hex literals remain, each needing a literal: xterm's theme (`src/lib/client/attach.ts`, frozen by Q6) and its find colours (`find.ts`), the generated favicon in `back-layers.ts` (`src/lib`, verbatim from v1), `theme-color` meta in `app/layout.tsx`, and sample portraits in `app/base/_ui/sample-props.ts`. Either record these as exceptions in the box, or move them behind constants generated from `tokens.css`. The commented-out-code sweep has not been done. |

**The owner decides:**

| Box | Where | Decision |
|---|---|---|
| render count 213/216 | ticket 03 | 3 base components throw when rendered with no props. The box was left open on purpose ("stop and report", vendor not patched). Keep it as is, or allow sample props so all 216 render. |

**Needs the owner's machine or device:**

| Box | Where | What to do |
|---|---|---|
| deploy on its own port and systemd unit, with `deploy.mjs --resident` | ticket 12, Deploy | Dry-run first, checkout by sha, never under `env -i` (see DEPLOY.md "Herdview v2 beside v1"). It installs a service, so it is run only with the owner's go-ahead. |
| matrix row `share` | ticket 12 and `07-behaviour-matrix.md` | Proven: Catalog/Source, Lab, operator HTTPS auth and no-cache headers, CSP. Missing: the app behind a real HTTPS tunnel (Cloudflare named tunnel after the deploy above), opened from a phone. |
| install the PWA, go offline, reopen | ticket 11 | On a real phone: Add to Home Screen, airplane mode, reopen. |
| owner's pass | ticket 12 | The owner uses v2 at 390 (phone) and 1440 (desktop); their feedback recorded verbatim. |

**Known small gaps (not boxes):**
- The Local Bridge address typed into the form is not kept across a reload (on the Gateway the local host stays idle
  after a reload).
- One v2 unit test failed once right after a heavy verify run and passed five idle reruns. Not identified.
- In Settings, the Machines section's cached-item count does not count the Insights fleet cache (D14); its clear button
  does remove it.
- Other `min-w-*` utilities on kit components may be overridden by the kit's `min-width: 0`, as the Agents search
  field was. Not swept.
