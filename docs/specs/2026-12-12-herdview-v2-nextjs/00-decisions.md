# 00 — Decisions

Every numbering here is fixed for the whole batch. A ticket cites `D7`; it never restates it.

**Legend.** **[M]** measured on checkout `5c9e97897a31` — rerun the command beside it. **[R]** read
from the named source at `file:line`. **[P]** proposed, not run. **[?]** not measured, with the
method to measure it.

Owner's answers, 12/12, verbatim in effect:

| # | Question | Answer |
|---|---|---|
| **Q1** | How does `src/lib` cross into v2? | **Copy.** Verbatim. |
| **Q2** | How much RSC? | **Follow the proposal** — server draws the frame, client owns live data (D14). |
| **Q3** | Does CSP block Next? | **Follow the proposal** — ticket 01 answers it before anything else is built. |
| **Q4** | Old UI, or rebuilt? | **Rebuilt completely.** No UI/UX carried over. Logic may be reused; UI/UX absolutely not. |
| **Q5** | Default language? | **English is default.** Vietnamese is a translation of it, not the source. |

---

## Scope

| D# | Decision | Evidence |
|---|---|---|
| **D1** | `herdview_v2/` sits beside `herdview/`, in the same repo. `herdview/` is not edited during this batch; it keeps serving and is the comparison baseline on its own port. | **[M]** Repo root has `herdview/` as a workspace app beside `src/`, `plugin/`, `bin/`. Deleting it is a separate commit, after parity. |
| **D2** | **Only `src/lib/**` crosses into v2** (101 files, 24 468 lines), plus `server/` + `adapter/` (22 + 7 files, 5 633 lines) and `vendor/tavrix/`. **`src/components/**` (187 files, 28 027 lines), `src/**/*.css` (32 files, 9 734 lines), `App.tsx`, `main.tsx`, `index.html` die with the old UI.** | **[M]** `find src/components -type f \( -name '*.ts' -o -name '*.tsx' \) \| wc -l` → 187; `-exec cat {} + \| wc -l` → 28 027. CSS 32 / 9 734. `src/lib` 101 / 24 468. |
| **D3** | **Nothing from the old UI/UX is reused — not a component, not a stylesheet, not a token, not a class name, not a layout.** The only things that cross are logic modules and the i18n *keys* (D18). | Q4. This is the test every review applies: if a diff into `herdview_v2/` contains a file from `herdview/src/components` or `herdview/src/styles`, it is wrong. |
| **D4** | The old UI is **deleted**, not left behind. `herdview_v2/` must not contain a `legacy/`, `old/`, `_bak`, or commented-out copy of anything. `herdview/` stays only until the parity commit. | Q4. A rebuild with the old file sitting in the tree is a rebuild with a fallback, and the fallback always wins. |

## Core

| D# | Decision | Evidence |
|---|---|---|
| **D5** | `src/lib` is **copied**, not extracted to a package (Q1). Debt named: two copies diverge from the first commit. Repaid once, by extracting `packages/hv-core`, after v2 reaches parity. | **[M]** 69 of 101 files are pure (0 React, 0 DOM) — 12 757 lines. Copying is `cp`, not a port. |
| **D6** | Any `src/lib` file that must change to run under Next is listed by name in the commit that changes it. The target is zero. A silent edit is a defect. | Follows D5: a changed file is a divergence with no record. |
| **D7** | `src/lib/client/route.ts` (2 693 B, pure, DOM-free) is the **one** place a route is defined. Next routes are generated from it, not declared beside it. | **[R]** `src/lib/client/route.ts:1-10` — six route views, `parseRoute`/`formatRoute`/`sameRoute`, "Pure and DOM-free so node:test covers it". |
| **D8** | Old hash links (`#/agents`, `#/machines/<id>`, `#pane=<key>`, `#settings/<section>`) **keep working** — client-side redirect onto the real route, query preserved. | Link rot is a measurable regression, not a cosmetic one. |

## Server

| D# | Decision | Evidence |
|---|---|---|
| **D9** | **Keep the custom Node server.** Next runs *inside* it. `createBridge()` unchanged; `access.http(req,res,serve)` becomes `nextHandler(req,res)`; **`access.upgrade(req)` changes zero lines.** | **[R]** `server/operator.ts:186-196` — the two hooks already exist and split HTTP from upgrade. |
| **D10** | `server/` and `adapter/` are **not rewritten**. They spawn processes and own the WebSocket; Next replaces neither. | **[M]** `adapter/tui-terminal.ts` 296, `adapter/hc/connection.ts` 494, `server/bridge.ts` 326 — WS + PTY spawn. |
| **D11** | WebSocket stays on `ws`. Next has no first-class WS API; the custom server owns `upgrade`. | **[R]** Upgrade gate checks `host`, `req.url === "/ws"`, `origin`, `secure(req)`, then the lease. |

## Build

| D# | Decision | Evidence |
|---|---|---|
| **D12** | Pin **`next 16.4.6` + `react 19.3.0`** — exactly what the vendored TavrixUI is read with. Do not bump React to 19.3.1 in the same wave. | **[M]** `vendor/tavrix` package pins next 16.4.6 / react 19.3.0; herdview today pins react ^19.3.1. |
| **D13** | Tailwind 4 through **`@tailwindcss/turbopack`**, exactly as the vendor does it. No PostCSS plugin. | **[R]** `vendor/tavrix/next.config.ts:22-28`. |
| **D14** | **RSC only for read-only screens**: Machines, Insights, Catalog. Server draws the frame; *one* live data path stays client over the WebSocket. If the frame does not measurably arrive sooner, **drop RSC** and say so. | Q2. Ticket 09 owns the measurement. |
| **D15** | **Codegen `@tavrix/*`, not a resolve alias.** `prebuild` emits `.tavrix/<section>/<id>.tsx` re-exporting `vendor/tavrix/code/…`, skipping the ids in `BROKEN.json`; the directory is gitignored. | **[M]** 269 catalog ids across 5 sections; 53 blocked. `BROKEN.json` is a 53-key object. |

## Design system

| D# | Decision | Evidence |
|---|---|---|
| **D16** | **TavrixUI is the base UI, in three tiers.** T1 token: read, never write. T2 component: never edit vendor, adjustments live in `kit/`. T3 screen: borrow layout, **never import a screen into a route** — vendor screens assume demo data. | **[M]** 537 files / 208 663 lines + 64 495 CSS; 163 components, 51 screens, 16 blocks, 31 illustrations, 8 motion = 269. |
| **D17** | **One token table, Tavrix's.** No `--aui-*` namespace in v2, no hex literal in app CSS. Eleven tokens: `--shell --canvas --surface --raised --stage --line --ink --muted --accent --accent-ink --primary`. | **[R]** `globals.css` `:root` block: those 11, plus `.light` with the same 11. **[M]** old app: 179 lines of `--aui-*` across `styles.css` + `themes.css`. |
| **D18** | **The design-system pages are the ratchet.** Before a screen is called done, it answers which T1 tokens and which T2 components it uses. | **[R]** `src/app/(catalog)/design-system/` — 10 pages. Not vendored today: vendor has `code/`, `catalog.json`, `docs.json` only. Ticket 03 brings them in. |

## Copy and language

| D# | Decision | Evidence |
|---|---|---|
| **D19** | **English is the source and the default.** `lang-boot` ships as a static asset (`public/lang-boot.js` + `next/script strategy="beforeInteractive"`) — never inline, because CSP forbids inline script. | **[R]** `index.html:26-31` says exactly this; `src/lib/i18n.ts:2236-2260` is the mechanism. |
| **D20** | **New copy, written for the new UI.** The old dictionary is not a spec for the new screens. Where a key's meaning survives unchanged it is reused; where the new screen says something else it gets a new key. | Q4 + Q5. A screen designed fresh, worded from an old screen, is the old screen wearing new paint. |
| **D21** | **A measured core survives whole.** `src/lib` reads 135 keys (25 of them through template families like `` t(`agents5.phase.${p}`) ``). Those keys and their Vietnamese are **carried over verbatim** — they are the logic's words, not the UI's. | **[M]** 135 keys reachable from `src/lib/**`; see `06-copy.md` §2 for the list and the derivation. |
| **D22** | The **1 809 keys read only by the dead components die** with the components. They are not carried into v2 "just in case". | **[M]** 1 828 keys reachable from `src/components/**`, of which 19 are also read by `src/lib`. 168 keys are read by nothing at all. |

## Proof

| D# | Decision | Evidence |
|---|---|---|
| **D23** | **The behaviour matrix is the acceptance list.** 45 old suites rebuilt against the new UI, 1 dropped with a stated reason. A row turns `ok` only with a screenshot **and** a rerunnable command in the commit. | **[M]** `test/ui/manifest.json` — 46 suites, 3 with `fixture: "real"`, 2 with their own `serves`. |
| **D24** | The `data-testid` vocabulary is **invented once, in one file**, and both sides read it: the screen and the suite. No testid string is typed twice. | **[M]** 340 distinct testids in the current components; the suites bind to 284 of them plus visible copy. Two hand-kept lists is how they drift. |
| **D25** | "Nothing was lost" is proved by the matrix at 45/45 plus a `verify` run **at or better than** the baseline. Any row that cannot be done becomes `dropped: <specific reason>` — never silence. | **[M]** Baseline: full verify **43/0/0/0/3** at `2f471ce5`, 540 s, clean machine. |
| **D26** | No new dependency beyond `next`. No state library, no CSS-in-JS, no second router, no animation package. | Standing rule; restated because a rebuild is where dependency creep happens. |

## Open

| # | Question | Owner | Status |
|---|---|---|---|
| **O1** | Light theme across 163 components — the `.light` block exists, nobody has checked what the components do under it. | ticket 03 | **[?]** Measure by rendering `/base` under `.light` and reading the shots. Report breakage; do not quietly drop light mode. |
| **O2** | Turbopack build time and `next start` RAM under systemd, versus Vite 8 + static. | ticket 01 | **[?]** `time npm run build` both sides; `PSS` via `test/perf/heap.mjs`. |
| **O3** | Does `@tailwindcss/turbopack` compile the vendor's `@apply` identically to Vite? | ticket 03 | **[?]** Build both, sha the emitted CSS. |
| **O4** | Do the 51 previously-blocked screens *render*, not merely build? | ticket 10 | **[?]** Open 10 of them by eye, shots in the commit. `tsc` green proves nothing here. |
