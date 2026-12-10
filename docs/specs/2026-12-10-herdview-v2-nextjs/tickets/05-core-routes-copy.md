# 05 — Core, routes, and the copy origination

**Wave:** 1 — parallel with 02, 03. **Blocked by:** 01. **Blocks:** 06, 08–11.

## What to build

Three things, all cheap and all load-bearing:

1. `lib/` — the copy of `herdview/src/lib/**` plus the 32 logic files from `src/components/` (D2), and
   the test harness (D28)
2. real routes — generated from `route.ts`, with legacy hash links redirecting onto them
3. the copy origination: the 135 surviving keys, and a script that keeps the dictionary honest

## 1. The copy (D5, D6)

**[M]** 101 files, 24 468 lines, in three tiers: 69 pure (12 757 lines), 21 DOM-no-React (6 857), 11
React hooks (4 854).

- [ ] `herdview_v2/lib/` (minus `lib/ui/`) is a copy of `herdview/src/lib/**` — prove it: compare
      `sha256sum` of both trees; the diff is **exactly** `catalog.ts` and `client/hosts.ts`, each one
      import line, whose types moved to `lib/ui/types.ts` (D6). Put the diff in the commit
- [ ] `lib/ui/` holds the 32 logic files listed in `01-inventory.md` §3b; `git diff --no-index`
      against their sources shows **import lines only** (`@/components/<area>/` → `@/lib/ui/<area>/`;
      `toast`, `dismissToast`, `RowState` onto the new kit). Put that diff in the commit
- [ ] **no** `"use client"` added to any `lib/` file — the boundary goes in the component that
      calls a hook (D6)
- [ ] **list, by filename, every other file that needed a change to run under Next.** The target is 0;
      a non-empty list is debt recorded now, not discovered later (D6)
- [ ] unit tests, per `01-inventory.md` §8: the 103 run unchanged, the 14 run with only their import
      path rewritten; report pass/fail counts and, for each failure, whether it is the copy or the
      environment. The 13 that test the dead kit and views are not copied — list them. The 11 that
      read a build artefact are copied as each owning ticket re-points them; list which ticket owns which

## 1b. The harness (D28)

- [ ] copied once into `herdview_v2/`: `test/helpers.ts`, `test/ui/firefox.mjs` and the modules it
      imports, `scripts/verify.mjs`, and `test/ui/manifest.json` with **zero** suites; `verify` runs
      green on the empty manifest
- [ ] `scripts/testids.ts` created empty, with the import shape a TSX screen and a `.mjs` suite both
      use (D24)
- [ ] each later ticket adds its own rows to the manifest; none runs a suite out of `herdview/test/`

## 2. Routes (D7, D8)

`lib/client/route.ts` defines the views: `workspaces | agents | machines | insights | catalog`, plus
`machines/<id>`. It is pure and unit-tested — it **stays the source of truth**.

- [ ] `app/` tree generated from that file: `/`, `/w`, `/agents`, `/machines`,
      `/machines/[id]`, `/insights`, `/catalog` — nothing else. Git and Files are pane tools and
      Settings is a layer (`03-architecture.md` §3); a catalog item is view state
- [ ] a unit test that fails if a `RouteView` exists with no route, or a route with no `RouteView`
- [ ] `parseRoute`/`formatRoute` round-trip test still passes unchanged
- [ ] legacy links redirect client-side, query preserved: `#/agents` → `/agents`,
      `#/machines/<id>` → `/machines/<id>`, `#pane=<key>` opens the pane over `/`,
      `#settings/<section>` opens the settings layer
- [ ] browser back from `/machines/<id>` lands on `/machines`; refresh on any route keeps it
- [ ] `app/layout.tsx` is owned here: it is the one file waves 1–2 share (see `08-plan.md` §2)

## 3. Copy origination (D19–D22, `06-copy.md`)

- [ ] `scripts/alive-keys.mjs`: resolves literals **and** template families
      (`` t(`agents5.phase.${p}`) ``) and prints keys reachable from a given tree
- [ ] run it against `herdview_v2/lib/**` and confirm **135** (25 of them family-only). If the number
      differs, report the actual number and the difference — do not adjust the expectation to fit
- [ ] confirm those 135 keys and their Vietnamese arrived **verbatim** — they did by construction:
      `i18n.ts` and `i18n.vi.ts` cross byte-identical, all 2 112 keys included. The dead ones leave in ticket 12's sweep
      (D22), not here
- [ ] `scripts/postbuild-lang-boot.mjs` (D19): finds the one emitted chunk holding `i18n.vi` — zero or
      two matches fail the build — and writes the gitignored `public/lang-boot.js` with that URL;
      `bootLang()`'s decision is unchanged. Unit test: the written URL is a file the build emitted
- [ ] in Firefox with Vietnamese stored: the chunk request starts **before** the entry runs and is
      made **once** (the preload is reused by `loadLang()`); with English: no request for it. Network
      log in the commit
- [ ] the parity test from v1 (English and Vietnamese key sets equal, `Record<MessageKey, string>`
      satisfied) green at the new size
- [ ] recorded: declared and reachable key counts, and the exact command that produced them

## Notes

- Do not prune the 168 unreachable keys here. They belong to no screen yet; the final sweep is
  ticket 12, after every screen exists (a key that looks dead today may be exactly what screen 08
  needs).
- Do not add `"use client"` to any `lib/` file, hooks included. It costs nothing at runtime, but it
  breaks the copy proof and misleads the next reader about where the boundary is.
- `@herdgate/*` alias: **[M]** 0 files import it today, so do not create the alias.
