# 05 — Core, routes, and the copy origination

**Status:** done. **Wave:** 1 — parallel with 03; its **first commit** (the verbatim `src/lib` copy) unblocks 02. **Blocked by:** 01. **Blocks:** 02, 04, 06, 08–11.

## What to build

Three things, all cheap and all load-bearing:

1. `src/lib/` — the copy of `herdview/src/lib/**` at the same depth, plus 29 of the 32 logic files from
   `src/components/` into `src/ui/` (D2, D6), and
   the test harness (D28)
2. real routes — generated from `route.ts`, with legacy hash links redirecting onto them
3. the copy origination: the 135 surviving keys, and a script that keeps the dictionary honest

## 1. The copy (D5, D6)

**[M]** 101 files, 24 468 lines, in three tiers: 69 pure (12 757 lines), 21 DOM-no-React (6 857), 11
React hooks (4 854).

- [x] `herdview_v2/src/lib/` (minus `src/ui/`) is a copy of `herdview/src/lib/**` — prove it: compare
      `sha256sum` of both trees; the diff is **exactly** `catalog.ts` and `client/hosts.ts`, each one
      import line, whose types moved to `src/ui/types.ts` (D6). Put the diff in the commit
- [x] `src/ui/` holds 29 of the 32 logic files listed in `01-inventory.md` §3b; `git diff --no-index`
      against their sources shows **specifier lines only** (`@/components/<area>/` → `@/ui/<area>/`).
      Put that diff in the commit. The 3 that import the old kit's `toast`/`RowState` wait for the new
      kit (ticket 04)
- [x] `src/lib/catalog.ts` is **not** copied here: it imports Vite virtual modules and rewrites in
      ticket 10 (D6). Until then a stub exporting the same names, marked as such
- [x] **no** `"use client"` added to any `lib/` file — the boundary goes in the component that
      calls a hook (D6)
- [x] **list, by filename, every other file that needed a change to run under Next.** The target is 0;
      a non-empty list is debt recorded now, not discovered later (D6)
- [x] unit tests, per `01-inventory.md` §8: the 103 run unchanged, the 14 run with only their import
      path rewritten; report pass/fail counts and, for each failure, whether it is the copy or the
      environment. The 13 that test the dead kit and views are not copied — list them. The 11 that
      read a build artefact are copied as each owning ticket re-points them; list which ticket owns which

## 1b. The harness (D28)

- [x] copied once into `herdview_v2/`: `test/helpers.ts`; `test/ui/firefox.mjs`, `chrome.mjs`,
      `ime-chrome.mjs`, `presets.ts` and what they import; `test/fixtures/**` (`cloud-local.ts`,
      `fake-herdr.mjs`, `hc-fake.ts`, `tui-snapshot.ts`); `test/perf/{chrome,fleet-inp}.mjs`;
      `scripts/verify.mjs`; and `test/ui/manifest.json` with **zero** suites. `share-firefox.mjs`'s
      import of `src/dev/edge-sim.ts` (repo root) keeps its path at the same depth. `verify` runs
      green on the empty manifest
- [x] the two changes, and only these: the manifest's `builds` become `next build` (one `web`
      build; `kit` is ticket 04's page, not a build), and `test/helpers.ts` gains `startApp({ fixture })`
      — prepare `next({ dev: false, dir })`, hand its handler to `createBridge` (D9), return the URL
      and a `close()`. A one-line suite proves it serves `/` and accepts `/ws`
- [x] `scripts/testids.ts` created empty, with the import shape a TSX screen and a `.mjs` suite both
      use (D24)
- [x] each later ticket adds its own rows to the manifest; none runs a suite out of `herdview/test/`

## 2. Routes (D7, D8)

`lib/client/route.ts` defines the views: `workspaces | agents | machines | insights | catalog`, plus
`machines/<id>`. It is pure and unit-tested — it **stays the source of truth**.

- [x] `app/` tree written by hand, one page per view: `/`, `/w`, `/agents`, `/machines`,
      `/machines/[id]`, `/insights`, `/catalog` — nothing else. (Not generated: `route.ts`'s
      `SEGMENT`/`SLUG` tables are private (`:20-21`) and `formatRoute` returns `#/…`; exporting them
      would be an edit D6 does not allow.) Git and Files are pane tools and
      Settings is a layer (`03-architecture.md` §3); a catalog item is view state
- [x] a unit test that fails if a `RouteView` exists with no route, or a route with no `RouteView`:
      for every `app/**/page.tsx`, map its path `/x` to `#/x`, run it through `parseRoute`, and check
      the set of views reached equals the `RouteView` union
- [x] `parseRoute`/`formatRoute` round-trip test still passes unchanged
- [x] legacy links redirect client-side, query preserved: `#/agents` → `/agents`,
      `#/machines/<id>` → `/machines/<id>`. `#pane=<key>` and `#settings/<section>` are handed on
      untouched — the pane is ticket 07's acceptance and the Settings layer ticket 09's
- [x] browser back from `/machines/<id>` lands on `/machines`; refresh on any route keeps it
- [x] `app/layout.tsx` is owned here: it is the one file waves 1–2 share (see `08-plan.md` §2)

## 2b. What Next needs that v1's `index.html` and Vite gave for free

- [x] `<head>`: title, description, `theme-color`, manifest link, icons — the same values as
      `herdview/index.html:4-19`, through the App Router `metadata`/`viewport` exports; `public/`
      (manifest, icons, `offline.html`, `sw.js`) copied
- [x] fonts self-hosted as today (Inter, JetBrains Mono; `vendor/tavrix/inter.woff2`), preloaded, no
      request to a font CDN (the CSP forbids it)
- [x] the build version: `__HV_VERSION__` (`vite.config.ts:180`) becomes a value `next.config.ts`
      injects at build time; ticket 09's About reads it
- [x] theme before first paint: `lang-boot.js` (D19) also sets `data-theme` from the stored
      preference — an external script under `script-src 'self'`, so no flash and no inline script.
      Ticket 09 proves it visually
- [x] `app/not-found.tsx` and `app/error.tsx`: English copy through `t()`, back to Workspaces
- [x] **O8 measured:** first paint with Vietnamese stored — English flash or not, hydration warnings
      or not; the result and the fix in the commit

## 3. Copy origination (D19–D22, `06-copy.md`)

- [x] `scripts/alive-keys.mjs`: resolves literals **and** template families
      (`` t(`agents5.phase.${p}`) ``) and prints keys reachable from a given tree
- [x] run it against `herdview_v2/src/lib/**` and confirm **135** (25 of them family-only). If the number
      differs, report the actual number and the difference — do not adjust the expectation to fit
- [x] confirm those 135 keys and their Vietnamese arrived **verbatim** — they did by construction:
      `i18n.ts` and `i18n.vi.ts` cross byte-identical, all 2 112 keys included. The dead ones leave in ticket 12's sweep
      (D22), not here
- [x] `scripts/postbuild-csp-hashes.mjs` (O9): for each prerendered document, the sha256 of every
      inline script, written to one JSON file the bridge handler (02) and the Gateway export (O7,
      ticket 11) both read; a unit test hashes a fixture document
- [x] every view but Catalog mounts under a client-only boundary (O8): the server HTML holds a
      skeleton and no copy
- [x] `scripts/postbuild-lang-boot.mjs` (D19): finds the one emitted chunk holding `i18n.vi` — zero or
      two matches fail the build — and writes the gitignored `public/lang-boot.js` with that URL;
      `bootLang()`'s decision is unchanged. Unit test: the written URL is a file the build emitted
- [x] in Firefox with Vietnamese stored: the chunk request starts **before** the entry runs and is
      made **once** (the preload is reused by `loadLang()`); with English: no request for it. Network
      log in the commit
- [x] the parity test from v1 (English and Vietnamese key sets equal, `Record<MessageKey, string>`
      satisfied) green at the new size
- [x] recorded: declared and reachable key counts, and the exact command that produced them

## Notes

- Do not prune the 168 unreachable keys here. They belong to no screen yet; the final sweep is
  ticket 12, after every screen exists (a key that looks dead today may be exactly what screen 08
  needs).
- Do not add `"use client"` to any `lib/` file, hooks included. It costs nothing at runtime, but it
  breaks the copy proof and misleads the next reader about where the boundary is.
- `@herdgate/*` alias: **[M]** 0 files import it today, so do not create the alias.

## Comments

**Closing commit:** see `git log` on `ticket/05-core-routes-copy`: first commit `e110f012` (the verbatim `src/lib` copy), work commit `26f0790e`. Integration tip merged: `18bb87d3` (already up to date).

**Unticked, with the reason**

- *1b, the two changes, and only these:* the manifest (`builds.web` = `next build`, zero suites, no `kit` build) and `startApp({ fixture })` are written, and `verify` is PASS on the empty manifest (0 suites). The one-line suite (`test/start-app.test.ts`: serves `/`, accepts `/ws`) is written but **skips**: `createBridge`, its `handler` option and `adapter/` arrive with ticket 02. When 02 merges, `npm run build && node --test test/start-app.test.ts` is its proof. Also changed besides those two: `scripts/verify.mjs` paths `herdview` -> `herdview_v2` (it must find v2's suites).

**What was run, what it said**

- Proof of the copy: sha256 of `herdview/src/lib` vs `herdview_v2/src/lib`, 101 files each; differ in exactly `catalog.ts` (stub) and `client/hosts.ts` (one import line) at `e110f012`. Since then, `i18n.ts` / `i18n.vi.ts` gained 5 new keys (below).
- `src/ui`: 29 files, diff against sources = 7 specifier lines (`@/components/` -> `@/ui/`), 0 other (script output in the commit).
- **Files that needed a change to run under Next (debt, by name):** `src/lib/i18n.ts`, `src/lib/i18n.vi.ts` — new keys only (`view.workspaces`, `route.loading`, `notFound.title`, `notFound.desc`, `notFound.back`; 06-copy.md section 3 says new keys land in both files). **No other lib file.** Not edited but **excluded from `tsconfig.json`** (so `next build` type-checks) until their owners land: `src/lib/client/attach.ts`, `find.ts`, `ime-watch.ts` (import `@xterm/*`, a runtime dependency D26 allows, installed by ticket 07), `src/ui/insights/use-metric-series.ts`, `use-milestones.ts` (import `@/ui/settings/shared`, which is one of the 3 files waiting for ticket 04). `test/` is also out of `tsconfig.json` and checked by `tsconfig.test.json` (`npm run typecheck:test`): the copied tests import `adapter/` (ticket 02) and v1 tests were typed against `@types/node` 22 (v2 has 26).
- Unit tests, `node --test "test/*.test.ts"` in `herdview_v2`: 117 copied (103 unchanged, 14 with only `../src/components/` -> `../src/ui/`) + 5 new (route-pages, csp-hashes, lang-boot, alive-keys, start-app) = 122 files; **911 tests: 878 pass, 32 fail, 1 skipped.** The failures are 31 files that cannot load, plus 1 test. Every one is environment, none is the copy: 27 files import `adapter/*` or `server/device-store.ts` (ticket 02 copies them); 3 import `vite` (`catalog-docs`, `catalog-imports` -> ticket 10; `i18n-leak` -> ticket 12); `find` imports `@xterm/addon-search` (ticket 07); the 1 test is `i18n-lazy`'s "a Vietnamese key ... is a `tsc` error", which spawns `node_modules/.bin/tsc` (no `.cmd` on this Windows host; the type check itself is `npm run typecheck`, clean). The runtime parity subtests (same key space, same placeholders) pass.
- **Not copied, die with what they test (13):** dialog-host, explorer-order, explorer-ui, kit-conventions, kit-focus, kit-keys, kit-menu, kit-picker, kit-recipes, kit-recipes-r4, kit-recipes-r5, kit-recipes-r6, kit-settings-skeleton.
- **Not copied, read a build artefact (11), owner:** colour-style (03), deploy (12), lang-boot (**05**, replaced by `test/lang-boot.test.ts`), operator, operator-credentials, operator-resident (02/11), s7b-files (09), s8-shell (09/11), server (02), sw (11), verify-runner (05 re-points it as suites arrive: it pins the 46-suite manifest; ticket 12 at the latest).
- Typecheck: `npm run typecheck` clean; `npm run build` green, all 8 documents static (`/`, `/w`, `/agents`, `/machines`, `/machines/_`, `/insights`, `/catalog`, `/_not-found`).
- **135 keys:** `node scripts/alive-keys.mjs src/lib` -> declared 2118 (2113 of the copy + 5 new; the spec says 2112, the file has 2113), reachable **139**, via literal 118, family-only 21. **135 have a dotted name** and match 06-copy.md section 2 prefix by prefix (kb 30, agents5 25, ux 19, set4 13, pane 10, ...). The extra 4 are dotless keys `attach`, `outcome`, `replies`, `unverified`, reached because an unrelated string literal spells them. The script prints both numbers; it does not drop them. Command: `cd herdview_v2 && node scripts/alive-keys.mjs src/lib --list`.
- Verbatim: `i18n.ts` and `i18n.vi.ts` were byte-identical to v1 at `e110f012` (sha256 of the tree).
- O8 / D19, Firefox 155.0.1 headless, production build behind `server/main.ts` (a scratch copy of it mapped `/machines/<id>` and 404 to their hashes; not committed, see below): Vietnamese stored -> the first mounted view reads Vietnamese (`Đang tải …`), `<html lang="vi">`; the server HTML holds the skeleton and no copy (`data-skeleton`, no `<h1>`, no "Loading"); 0 console errors, 0 hydration warnings (React #412 appears only when CSP blocks the payload). The chunk `/_next/static/chunks/2ihn_j80wxdfn.js` is requested **once** (one resource entry, initiator `link` = the preload, 32 747 B, one `<script>` tag reusing it); five reloads, `requestStart`: 204, 77, 138, 69, 50 ms; `responseEnd` 208, 96, 145, 149, 65 ms. English stored: no request for it, `lang-boot.js` 1 108 B. Honest caveat: Next's own async chunks come before `<script src="/lang-boot.js">` in the head, so the preload is not guaranteed ahead of the entry's first request; what is guaranteed, and measured, is one request and no English flash because `ViewMount` waits for the language (`src/ui/route/lang-ready.ts`).
- Routes, same browser: `/?x=1#/agents` -> `/agents?x=1`; `/?a=b&c=d#/machines/host%201` -> `/machines/host%201?a=b&c=d`; `#pane=hc:1` and `#settings/general` untouched; `hashchange` on an open page redirects; refresh on `/`, `/w`, `/agents`, `/machines`, `/machines/abc`, `/insights`, `/catalog` keeps the route, 0 errors; back from `/machines/abc` lands on `/machines` (router push + history.back); an unknown path shows `Page not found` / `Không tìm thấy trang`; stored `light` theme is on `<html>` before paint (`/lang-boot.js`, no inline script).
- Fonts: Inter and JetBrains Mono `latin-vietnamese` woff2 from `herdview/src/assets/fonts` through `next/font/local` (preloaded, no CDN). `vendor/tavrix/inter.woff2` (the ticket's path) is not in v2 yet and is a different, larger file.

**What other tickets must know**

- **Ticket 02 (handler), two required mappings for CSP hashes** (`.next/csp-hashes.json`): (1) a request for `/machines/<any id>` is the document `/machines/_`: use `hashes["/machines/_"]`; (2) an unknown path is answered 404 with the document `/_not-found`, which now has an entry: send `hashes["/_not-found"]` with a 404. Without (1) a refresh on a machine does not hydrate (measured with `/_not-found`'s hashes sent instead: 4 CSP violations, React #412, stays on the skeleton); the content of those documents is byte-identical to the prerendered file (verified by hash). `next.config.ts` rewrites `/machines/:id` to `/machines/_` outside `output: export`; ticket 11 maps the same path in the Gateway's static handler.
- `startApp` calls `createBridge({ core, handler, scope, token, loopback })` with **no `dist`/`vendor`**: 02's `handler` option must make them optional.
- 03: shared files I touched, minimally: `package.json` (scripts only: `predev`, `prebuild`, `typecheck:test`, `verify`; no dependency), `tsconfig.json` (`exclude` only), `next.config.ts` (`env.NEXT_PUBLIC_HV_VERSION`, `rewrites`), `app/layout.tsx` (metadata, viewport, fonts, `LangStart`, `LegacyHashRedirect`), `.gitignore` (`public/lang-boot.js`), `scripts/postbuild.ts`, `public/` (icons, manifest, offline.html, sw.js). `src/app/page.tsx` is now the Workspaces placeholder: `scripts/hmr-probe.mjs` (ticket 01) looked for its old text.
- Views mount under `ViewMount` (`src/ui/route/`); a screen replaces `ViewPlaceholder` on its page. `MachineDetailPlaceholder` reads the id from `usePathname()`; one static document serves every id.
- The build version is `process.env.NEXT_PUBLIC_HV_VERSION` (from `HV_BUILD_VERSION`, default `0.0.1`).
- `public/lang-boot.js` is generated: `prebuild`/`predev` write a no-chunk version, `postbuild` the real one. A `output: export` build copies `public/` at build time: ticket 11 reruns `writeLangBoot` against `out-next`.
- D24: `scripts/testids.ts` exports `TESTID` (empty), `byTestId`, `allTestIds`.

**Update (ticket 02, branch `ticket/02-bridge-ws`):** the `startApp` proof now runs and passes: `npm run build && node --test test/start-app.test.ts` -> 1 test, 1 pass, 0 skipped (`startApp` now builds its handler with `createApp` from `server/app-handler.ts`, so the CSP and cache tiers are the ones `server/main.ts` serves). `server/`, `adapter/` and `createBridge({ handler })` exist; the 1b box is ticked. Of the 27 files that waited on `adapter/` and `server/`, all load now; their remaining failures are Windows-host (see ticket 02 Comments).
