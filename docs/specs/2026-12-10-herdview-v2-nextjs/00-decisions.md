# 00 — Decisions

Every numbering here is fixed for the whole batch. A ticket cites `D7`; it never restates it.

**Legend.** **[M]** measured on checkout `5c9e97897a31` — rerun the command beside it. **[R]** read
from the named source at `file:line`. **[P]** proposed, not run. **[?]** not measured, with the
method to measure it.

Owner's answers, 10/12, verbatim in effect:

| # | Question | Answer |
|---|---|---|
| **Q1** | How does `src/lib` cross into v2? | **Copy.** Verbatim. |
| **Q2** | How much RSC? | **Follow the proposal** — server draws the frame, client owns live data (D14). *Narrowed on review, 10/12: the server can draw only Catalog's content; see D14.* |
| **Q3** | Does CSP block Next? | **Follow the proposal** — ticket 01 answers it before anything else is built. |
| **Q4** | Old UI, or rebuilt? | **Rebuilt completely.** No UI/UX carried over. Logic may be reused; UI/UX absolutely not. |
| **Q5** | Default language? | **English is default.** Vietnamese is a translation of it, not the source. |

---

## Scope

| D# | Decision | Evidence |
|---|---|---|
| **D1** | `herdview_v2/` sits beside `herdview/`, in the same repo. `herdview/` is not edited during this batch; it keeps serving and is the comparison baseline on its own port. | **[M]** Repo root has `herdview/` as a workspace app beside `src/`, `plugin/`, `bin/`. Deleting it is a separate commit, after parity. |
| **D2** | **Logic crosses into v2; UI does not.** Crossing: `src/lib/**` (101 files, 24 468 lines); **32 logic files that sit under `src/components/` today** (3 533 lines — 15 pure models, 14 hooks, 3 that touch the old kit), landing in `lib/ui/<area>/` (list: `01-inventory.md` §3b); `server/` + `adapter/` (22 + 7 files, 5 633 lines); `vendor/tavrix/`. **Dying: the other 155 files of `src/components/**` (24 494 lines — views, the kit, and 7 kit/catalog `.ts` files), `src/**/*.css` (32 files, 9 734 lines), `App.tsx`, `main.tsx`, `index.html`.** | **[M]** `find src/components -name '*.ts'` → 39 (2 of them `.d.ts`), 4 081 lines; a file crosses when it imports no `.tsx` and no stylesheet and is not the kit — 32 do. 27 of the 141 unit tests import `src/components`; 14 of those test a file that crosses. Rest of the folder: 187 files / 28 027 lines. |
| **D3** | **Nothing from the old UI/UX is reused — not a component, not a stylesheet, not a token, not a class name, not a layout.** The only things that cross are logic modules and the i18n *keys* (D21). | Q4. This is the test every review applies: if a diff into `herdview_v2/` contains a file from `herdview/src/components` or `herdview/src/styles`, it is wrong. |
| **D4** | The old UI is **deleted**, not left behind. `herdview_v2/` must not contain a `legacy/`, `old/`, `_bak`, or commented-out copy of anything. `herdview/` stays only until the parity commit. | Q4. A rebuild with the old file sitting in the tree is a rebuild with a fallback, and the fallback always wins. |

## Core

| D# | Decision | Evidence |
|---|---|---|
| **D5** | `src/lib` is **copied**, not extracted to a package (Q1). Debt named: two copies diverge from the first commit. Repaid once, by extracting `packages/hv-core`, after v2 reaches parity. | **[M]** 69 of 101 files are pure (0 React, 0 DOM) — 12 757 lines. Copying is `cp`, not a port. |
| **D6** | Any `lib/` file that must change to run under Next is listed by name in the commit that changes it. A silent edit is a defect. **Known before the first commit, and named here so nobody discovers them:** `src/lib/catalog.ts:4` imports types from `@/components/kit` and `src/lib/client/hosts.ts:26` imports `Drafts` from `components/terminal/shared.tsx`; those types move to `lib/ui/types.ts` and the two import lines change. The 32 files of `lib/ui/` change **only** import specifiers (`@/components/<area>/` → `@/lib/ui/<area>/`, and `toast`/`RowState` onto the new kit). Beyond those, the target is zero. **No `"use client"` is added to `lib/`:** the client boundary is declared in the component that calls a hook — a module imported from a client module is already client. | **[M]** `grep -rn '@/components\|components/' src/lib` → those 2 lines. Follows D5: a changed file is a divergence with no record. |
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
| **D14** | **RSC only for Catalog.** Its content is the vendored catalog — static on disk, the same for every visitor — so the server can draw it whole. **Machines and Insights are client-rendered**: a skeleton at once, then what the browser knows (its cached last-known state, marked stale), then live data. Q2's proposal is narrowed, not ignored: the server cannot draw their content. Catalog keeps RSC only if ticket 10 measures it arriving sooner; otherwise it is dropped too and the commit says so. | **[R]** `src/lib/client/machines.ts:1-14` — a row comes from each host's own session (some through the Cloud Gate), from `s6.cachedHosts` in this browser's storage, or from the Gate roster; the server knows only its local bridge. The same file's trust rule forbids showing a host "Online" from a cache. Insights reads the same fleet (`useInsights` → `useFleetStates`). |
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
| **D19** | **English is the source and the default.** `lang-boot` stays a separate `'self'` script that runs before the app, and **starts the Vietnamese chunk fetch with a preload**, not an import: a file served from `public/` is not bundled, so it cannot `import()` a chunk whose name Turbopack hashes. `scripts/postbuild-lang-boot.mjs` finds the one emitted chunk that holds `i18n.vi` and writes its URL into the generated `public/lang-boot.js` (gitignored); the app's own `loadLang()` then gets that response from the cache instead of fetching it twice. | **[R]** `lang-boot.ts:39` — `import("./src/lib/i18n.vi.ts")`, which works only because Vite bundles `lang-boot` as an entry of its own and rewrites that import to the hashed chunk (`vite.config.ts:57-64`). `src/lib/i18n.ts:2236-2260` is the mechanism the app keeps. |
| **D20** | **New copy, written for the new UI.** The old dictionary is not a spec for the new screens. Where a key's meaning survives unchanged it is reused; where the new screen says something else it gets a new key. | Q4 + Q5. A screen designed fresh, worded from an old screen, is the old screen wearing new paint. |
| **D21** | **A measured core survives whole.** `src/lib` reads 135 keys (25 of them through template families like `` t(`agents5.phase.${p}`) ``). Those keys and their Vietnamese are **carried over verbatim** — they are the logic's words, not the UI's. | **[M]** 135 keys reachable from `src/lib/**`; see `06-copy.md` §2 for the list and the derivation. |
| **D22** | The **1 809 keys read only by the dead components die** with the components. They arrive with the byte-identical copy of `i18n.ts` / `i18n.vi.ts` (D5) and **leave in ticket 12's sweep**, once every screen exists. Until then a screen may read one only where its meaning survives unchanged (D20), and the screen's commit names every such key. | **[M]** 1 828 keys reachable from `src/components/**`, of which 19 are also read by `src/lib`. 168 keys are read by nothing at all. |

## Proof

| D# | Decision | Evidence |
|---|---|---|
| **D23** | **The behaviour matrix is the acceptance list.** 45 old suites rebuilt against the new UI, 1 dropped with a stated reason. A row turns `ok` only with a screenshot **and** a rerunnable command in the commit. | **[M]** `test/ui/manifest.json` — 46 suites, 3 with `fixture: "real"`, 2 with their own `serves`. |
| **D24** | The `data-testid` vocabulary is **invented once, in one file**, and both sides read it: the screen and the suite. No testid string is typed twice. The file is **`scripts/testids.ts`** — a TSX screen imports it, and a `.mjs` suite imports it too, as today's suites already import `adapter/*.ts` under Node's type stripping. | **[M]** 340 distinct testids in the current components; the suites bind to 284 of them plus visible copy. Two hand-kept lists is how they drift. |
| **D25** | "Nothing was lost" is proved by the matrix at 45/45 plus **v2's own verify run: every suite in `herdview_v2/test/ui/manifest.json` green, the 3 real-fixture ones with `--real`.** The old 43/0/0/0/3 is the reference the old app stays at — it is not a number the new suites can be compared with, because they are different suites. Any row that cannot be done becomes `dropped: <specific reason>` — never silence. | **[M]** Old baseline: full verify **43/0/0/0/3** at `2f471ce5`, 540 s, clean machine. |
| **D26** | No new dependency beyond **`next` and `@tailwindcss/turbopack`**. Runtime: `next`, `react`, `react-dom`, `ws`, `@xterm/xterm` + its 3 addons, and `lucide-react` only if a screen still uses it. Build: `tailwindcss`, `typescript`, `@types/node`, `@types/react`, `@types/react-dom`, `@types/ws`. Leaving with Vite: `vite`, `@vitejs/plugin-react`, `@tailwindcss/vite`. No state library, no CSS-in-JS, no second router, no animation package, no test framework. | **[M]** `herdview/package.json` today; vendor code imports only `react`, `react-dom`, `next/navigation` (`@hugeicons/*` appears in comments only — `screens/app-shell/hugeicons.tsx` draws the icons inline). |

## Shipping and tests (added on review, 10/12)

| D# | Decision | Evidence |
|---|---|---|
| **D27** | **Inside this batch v2 ships from a checkout only** — its own port, its own systemd unit, `herdview_v2/scripts/deploy.mjs` (a copy of today's, staging `.next/` + `public/` where today's stages `dist/`; same `--resident`, dry-run first, checkout by sha). Everything that ships herdview **to someone else** keeps shipping v1 until the switch commit, which re-points them all at once: the npm package, `herdgate view`, the Windows installer, the release script. Ticket 12 measures what that switch costs. | **[M]** six consumers of a static `herdview/dist`: root `package.json:16` (`build:view`) and `:56` (`files`), `tsconfig.view.json` + `src/host/view.mjs`, `windows/install-cli.mjs:34-39` (checks `index.html`, `shell.json`, `sw.js`…), `scripts/build-release.sh:46-50`, `herdview/scripts/deploy.mjs:59` (`swapDist`). Next needs `.next/` **and** its runtime in `node_modules` at run time; a flat `dist/` was neither. |
| **D28** | **The test harness is copied into `herdview_v2/test/`, once, by ticket 05** — `test/helpers.ts`, `test/ui/firefox.mjs` and its helpers, `scripts/verify.mjs`, and a `manifest.json` that starts with zero suites. Each screen ticket adds its rows. D1 freezes `herdview/test/`; v2 never runs a suite out of it. Unit tests: 103 of the 141 cross unchanged, 14 cross with only their import path rewritten (D2), 13 die with the kit and views they test, and 11 that read a build artefact, `index.html` or a stylesheet are re-pointed by the ticket that owns that artefact or retired with a named reason. | **[M]** `grep -l src/components test/*.test.ts` → 27; `grep -lE 'src/styles\|index\.html\|vite\.config\|App\.tsx\|main\.tsx\|lang-boot\|public/sw\|dist/'` on the rest → 11. The lists are in `01-inventory.md` §8. |

## Open

| # | Question | Owner | Status |
|---|---|---|---|
| **O1** | Light theme across 163 components — the `.light` block exists, nobody has checked what the components do under it. | ticket 03 | **[?]** Measure by rendering `/base` under `.light` and reading the shots. Report breakage; do not quietly drop light mode. |
| **O2** | Turbopack build time, and the memory of the custom server with Next inside it under systemd, versus Vite 8 + static. | ticket 01 | **[?]** `time npm run build` both sides; `PSS` via `test/perf/heap.mjs`. (There is no `next start` here — D9.) |
| **O3** | Does `@tailwindcss/turbopack` compile the vendor's `@apply` identically to Vite? | ticket 03 | **[?]** Build both, sha the emitted CSS. |
| **O4** | Do the 51 previously-blocked screens *render*, not merely build? | ticket 10 | **[?]** Open 10 of them by eye, shots in the commit. `tsc` green proves nothing here. |
| **O5** | What a navigation **offline** returns. Today `sw.js` answers any failed navigation with the cached `/index.html` (`public/sw.js:161-185`); Next has no `index.html`, and each route's document is rendered — with its own nonce, if ticket 01 needs one. | ticket 11 | **[?]** Two candidates, measured, not assumed: (a) the server answers `/index.html` with the `/` document and `shell.json` lists it — `sw.js` stays byte-identical, and offline every URL opens on Workspaces; (b) `sw.js` caches the document per route — a named change to `sw.js`. A cached response replays its own CSP header, so a nonce inside it still matches. |
| **O6** | Does `<Script strategy="beforeInteractive" src>` in the App Router emit any inline script of its own? | ticket 01 | **[?]** Read the served HTML. If it does, the root layout uses a plain `<script src="/lang-boot.js">` in `<head>` instead. |
