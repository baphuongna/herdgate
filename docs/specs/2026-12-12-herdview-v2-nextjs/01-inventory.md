# 01 — What is there, measured

Everything below was run on `5c9e97897a31`. Rerun any line to check it. No estimates.

## 1. Size

| Area | Files | Lines | What it is |
|---|---|---|---|
| `src/**` TS+TSX | **290** | **53 385** | the whole frontend |
| ├ `src/lib/**/*.ts` | **101** | **24 468** | client core, protocol, state — **survives** |
| ├ `src/components/**` | **187** | **28 027** | views, kit, hooks — **dies** |
| └ `App.tsx` + `main.tsx` | 2 | 890 | shell + entry — **dies** |
| `src/**/*.css` | **32** | **9 734** | hand-written styles — **dies** |
| `server/` | 7 | 926 | HTTP, WS, auth, static — **survives** |
| `adapter/` | 22 | 4 707 | process spawn, protocol — **survives** |
| `vendor/tavrix/` | **537** | **208 663** + 64 495 CSS | the base UI — **is the base** |
| TS unit tests | 141 | — | `node --test`, covers `src/lib` + server |
| Browser suites | 46 | — | `test/ui/manifest.json` |

**The split that decides the whole batch:** 24 468 + 5 633 lines of logic survive; 37 761 lines of
UI and CSS are thrown away. The discard is 1.5× the keep.

## 2. `src/lib` — the three tiers

Classified by two greps: `from "react"`, and `\b(document|window|localStorage|indexedDB|navigator)\b`.

| Tier | Files | Lines | On arrival in v2 |
|---|---|---|---|
| Pure (0 React, 0 DOM) | **69** | **12 757** | `cp`, zero edits |
| DOM, no React | **21** | 6 857 | `cp`; the `typeof window` guards already in them stay |
| React hooks | **11** | 4 854 | `cp` + `"use client"` |

The pure third is the expensive third: `session.ts` (1 360), `client/attach.ts` is DOM, but
`protocol/**` is all pure — `subagents.ts` 986, `milestones.ts` 572, `series.ts` 405, `hv.ts` 473,
`release.ts` 517, `git.ts` 488. Plus `telex.ts` (the Vietnamese input engine), `local-echo.ts`,
`input-queue.ts`, `explorer-model.ts` (509), `machines.ts` (573), `insights-map.ts` (479).

**The hardest part of herdview — the wire protocol and the session state machine — is not touched.**

## 3. What the old UI is made of

`src/components/` by area, files and lines:

| Area | Files | Lines |
|---|---|---|
| agents (incl. `evidence/`, `handoffs/`, `review/`) | 26 | 2 944 |
| kit | 43 | 4 255 |
| chat | 11 | 2 285 |
| terminal | 8 | 2 262 |
| machines | 12 | 2 192 |
| insights | 11 | 1 805 |
| settings | 13 | 1 226 |
| git | 9 | 1 072 |
| workbench-ops | 4 | 784 |
| files | 9 | 718 |
| workbench | 5 | 707 |
| explorer | 6 | 706 |
| catalog | 6 | 584 |
| release | 3 | 389 |
| pane-tools | 1 | 206 |
| feedback | 2 | 74 |
| (top-level files: `App`'s satellites, dialogs, palette) | 18 | 5 818 |

Read by where they import from: of the 38 kit `.tsx` files, **32 import `@tavrix/*`**, 6 do not
(`Crumbs`, `Keys`, `Sheet` render markup with no base component behind them; the others are barrels
and helpers). Either way the conclusion holds: **the base was already in place, under a hand-built
shell** — the kit was mostly an adapter on TavrixUI, which is why the 187 files and 32 stylesheets
around it are what this batch replaces.

CSS, top files: `kit.css` 1 488, `s5.css` 1 258, `s6.css` 672, `s7.css` 622, `s8.css` 551,
`insights.css` 408, `explorer4.css` 405, `styles.css` 359, `agents4.css` 357, `s3.css` 330.

## 4. The base: TavrixUI as vendored

**269 catalog items, 5 sections:** components 163, screens 51, illustrations 31, blocks 16, motion 8.

| Fact | Number | Why it matters |
|---|---|---|
| Components already `"use client"` | **163 / 163** | under Next they need zero edits |
| Blocks already `"use client"` | 16 / 16 | same |
| Motion already `"use client"` | 8 / 8 | same |
| Blocked today by `BROKEN.json` | **53** | 51 screens import `next/navigation`; 2 blocks are captured shims |
| Vendored today | 216 / 269 | the block is the framework, nothing else |
| Tokens | **11**, plus a `.light` block with the same 11 | one table, no second palette |
| Catalog/screens that import a screen from `app-shell` | 11 | of the 51 blocked; the other 40 import `next/navigation` directly |

The `BROKEN.json` reasons, verbatim: `screens/agent-activity → "demo.tsx: unsupported import
next/navigation (only the react package is allowed)"`, `screens/agent-chat → "Depends on blocked
catalog item screens/app-shell"`, `blocks/agent-overview → "cards/jsx-shim.js: captured demo shim"`.

**This is the whole technical reason to move to Next:** 51 screens and 163 components are already
Next-shaped, and only the host app is not.

## 5. Vite coupling — every plugin and its fate

**[R]** `vite.config.ts` registers eight plugins. None of them survives as-is.

| Plugin | Does | Under Next |
|---|---|---|
| `react()` | JSX + Fast Refresh | built in |
| `tailwindcss()` | Tailwind 4 via Vite | `@tailwindcss/turbopack` |
| `catalogIndexPlugin` | builds the catalog index + the `@tavrix/*` alias from `vendor/` | **D15 codegen** |
| `tavrixDocsPlugin` | splits `docs.json` (1 489 901 B) into per-item assets | static emitter, ticket 10 |
| `vendorHoistedStylePlugin` | maps `/vendor/...` URLs so vendor CSS resolves | drop — Turbopack resolves |
| `vendorSourcePlugin` | serves `/herdview/vendor/*` as text for the Catalog's Source tab | route handler, ticket 10 |
| `langBootPlugin()` | re-points `index.html`'s `lang-boot` tag at its hashed chunk | drop — D19 ships it from `public/` |
| `shellPlugin()` | hashes asset names into `shell.json`, stamps `sw.js` | **`postbuild`, ticket 11** |

Non-plugin coupling: the `resolve.alias` force-maps `react` into `vendor/` (`vite.config.ts:158`)
and `define.__HV_VERSION__` injects the build version (`:180`). The version becomes a Next env
value; the react alias disappears because there is one `node_modules`.

## 6. Entry, CSP, and the language boot

**[R]** `index.html:26-31` — *"Nothing runs inline here: the Gateway and the operator build both serve
this document under `script-src 'self'`, which blocks inline script."* Not a preference; a Gateway
policy.

Two module scripts, in document order: `/lang-boot.ts` first, `/src/main.tsx` second. The boot exists
so a device asking for Vietnamese starts fetching the dictionary chunk **in parallel** with the
entry, instead of after the first render.

Next injects an inline hydrate payload into every page it serves. **Whether the current policy blocks
it is the first thing that gets measured** (ticket 01). Three ways out if it does: a nonce minted in
`access.http`, a hash regenerated at `postbuild`, or a loosened policy — the last one is not
acceptable, it weakens the thing protecting the listener.

## 7. App shell and service worker

`shellPlugin()` writes `shell.json` = `{ version, assets[] }` from the entry chunks, then appends
`/* shell <version> */` to a copy of `public/sw.js`. The worker precaches that list at install.

Next emits `.next/` + `public/`, not a flat `dist/`. The idea ports: a `postbuild` reads Next's
manifests, writes the same shape, stamps the worker. `sw.js` itself does not change.

**And one measured bug gets fixed here.** On 10/12 a deploy at 17:47 was reported as "no change".
Root cause **[M]**: the new worker stays in `waiting` until the page posts `hv-skip-waiting`
(`public/sw.js:17,188`), and the only sender is `reloadForUpdate()` — the button press. A user who
never presses it keeps the old shell indefinitely. That is ticket 11's real deliverable.

## 8. The test surface

46 suites in `test/ui/manifest.json` (`v:1`). Each declares `serves`, `fixture`, `inputs`, `devices`,
`proves`.

- **3 use `fixture: "real"`** — `terminal-real`, `terminal-native`, `terminal-pi`. They spawn a real
  herdr and a real PTY.
- **2 declare their own `serves`** — `catalog` (preview server) and `kit` (a separate Vite build).
- `defaults`: `timeoutSec 900`, `concurrency 3`.
- Harness: `test/ui/firefox.mjs` 290 lines, `presets.ts` 21, `chrome.mjs` 135.

Suites drive **HTTP + DOM**; they import nothing from the app. That is the reason a rebuild is
testable at all — but they also bind to visible **copy** (e.g. `evidence` has 121 testid refs and 44
role/text refs), so Q4 makes every one of them a rewrite. See `07-behaviour-matrix.md`.

## 9. Copy, and how much of it is really alive

`src/lib/i18n.ts` = 2 339 lines, 2 112 keys; `src/lib/i18n.vi.ts` = 2 191 lines, 2 112 keys.
English is the source (`EN` object at `:20`, `translate()` at `:2245`), Vietnamese is a lazily
imported chunk.

**[M]** Reachability, resolving literals *and* template families (`` t(`agents5.phase.${p}`) ``):

| Reached from | Keys |
|---|---|
| `src/lib/**` (survives) | **135** — 25 of them via families |
| `src/components/**` (dies) | 1 828 — 19 of which are shared with `src/lib` |
| `App.tsx` / `main.tsx` (dies) | 56 |
| **read by nothing at all** | **168** |

So the logic's own vocabulary is **135 keys**, and it arrives in v2 **verbatim** — those are words
`session.ts`, `notify.ts`, `back-layers.ts`, `pane-lane.ts` and friends produce, not words the UI
chooses. The other ~1 800 are the dead UI's words and go with it (D22), except where a new screen
happens to mean the same thing (D20).

Vietnamese leaks into 39 `src/lib` files — but **[M]** only 23 non-comment lines, and of those
almost all are (a) comments in Vietnamese, which is the project's house style, (b) the Telex
character tables (`telex.ts:40-46`), (c) three developer-facing notes (`MODEL_NOTE`,
`NO_TRANSCRIPT`, `ATTACH_NOTE`) that are technical text, not UI copy. No UI string is hard-coded
Vietnamese.

## 10. Versions

| | herdview today | TavrixUI (vendored, `7a8b511`) |
|---|---|---|
| React | ^19.3.1 | 19.3.0 |
| TypeScript | ^7.0.2 | — |
| Bundler | vite ^8.4.0 | next 16.4.6 (Turbopack) |
| Tailwind | ^4.3.5 | 4.x via `@tailwindcss/turbopack` |
| `next` | **absent** | 16.4.6 |

Node v22.23.5, root package `@bom0792/herdgate 0.16.11`, `engines.node >= 22.20.0`.

## 11. Not measured

| Thing | How |
|---|---|
| Turbopack build time for 187 components | `time npm run build` both sides — ticket 01 |
| `next start` RSS/PSS under systemd vs static Node | `test/perf/heap.mjs` — ticket 01 |
| Whether CSP blocks Next's inline payload | ticket 01, and it may stop the batch |
| Whether `.light` holds across 163 components | ticket 03, by eye on shots |
| Whether the 51 unblocked screens actually render | ticket 10, by eye on 10 of them |
| Turbopack's `@apply` output vs Vite's | ticket 03, sha compare |
