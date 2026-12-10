# 05 — Core, routes, and the copy origination

**Wave:** 1 — parallel with 02, 03. **Blocked by:** 01. **Blocks:** 06, 08–11.

## What to build

Three things, all cheap and all load-bearing:

1. `lib/` — the copy of `herdview/src/lib/**`, unmodified
2. real routes — generated from `route.ts`, with legacy hash links redirecting onto them
3. the copy origination: the 135 surviving keys, and a script that keeps the dictionary honest

## 1. The copy (D5, D6)

**[M]** 101 files, 24 468 lines, in three tiers: 69 pure (12 757 lines), 21 DOM-no-React (6 857), 11
React hooks (4 854).

- [ ] `herdview_v2/lib/` is a byte-identical copy of `herdview/src/lib/**` — prove it: compare
      `sha256sum` of both trees, put the diff result (expected: none) in the commit
- [ ] `"use client"` added to exactly the 11 hook files, nothing else
- [ ] import paths rewritten only where they must be (`@/lib/...` stays `@/lib/...`)
- [ ] **list, by filename, every file that needed a change to run under Next.** The target is 0; a
      non-empty list is debt recorded now, not discovered later (D6)
- [ ] the 141 existing unit tests run against the copy: report pass/fail counts and, for each
      failure, whether it is the copy or the environment

## 2. Routes (D7, D8)

`lib/client/route.ts` defines the views: `workspaces | agents | machines | insights | catalog`, plus
`machines/<id>`. It is pure and unit-tested — it **stays the source of truth**.

- [ ] `app/` tree generated from that file: `/`, `/w`, `/agents`, `/machines`,
      `/machines/[id]`, `/insights`, `/catalog`, `/catalog/[section]/[id]`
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
- [ ] carry those 135 keys and their Vietnamese strings **verbatim** into `lib/i18n.ts` /
      `lib/i18n.vi.ts`; character-for-character, no retyping
- [ ] `lang-boot` shipped as `public/lang-boot.js`, loaded `beforeInteractive`; English asks for
      nothing, Vietnamese starts its chunk fetch in parallel
- [ ] the parity test from v1 (English and Vietnamese key sets equal, `Record<MessageKey, string>`
      satisfied) green at the new size
- [ ] recorded: before → after key counts, and the exact command that produced them

## Notes

- Do not prune the 168 unreachable keys here. They belong to no screen yet; the final sweep is
  ticket 12, after every screen exists (a key that looks dead today may be exactly what screen 08
  needs).
- Do not add a `"use client"` to a pure file. It costs nothing at runtime but it misleads the next
  reader about where the boundary is.
- `@herdgate/*` alias: **[M]** 0 files import it today, so do not create the alias.
