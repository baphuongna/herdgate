# 08 — Plan: order, parallelism, and what gates what

Twelve tickets. The order is not aesthetic — it is what blocks what.

## 1. Dependency graph

```
                          ┌──────────────────────────────┐
                          │ 01 skeleton + CSP answer     │  ← can stop the batch
                          └───────────┬──────────────────┘
                     ┌────────────────┼────────────────┐
                     ▼                ▼                ▼
            ┌─────────────┐  ┌──────────────┐  ┌─────────────┐
            │ 02 bridge+WS│  │ 03 base+tok  │  │ 05 lib+route│
            └──────┬──────┘  └──────┬───────┘  └──────┬──────┘
                   │                │                 │
                   │                ▼                 │
                   │        ┌──────────────┐          │
                   │        │ 04 kit+gal   │          │
                   │        └──────┬───────┘          │
                   │               │                  │
                   └───────────────┼──────────────────┘
                                   ▼
                   ┌───────────────────────────────┐
                   │ 06 Machines (first screen)    │
                   └───────────────┬───────────────┘
                                   ▼
                   ┌───────────────────────────────┐
                   │ 07 Workbench / terminal       │  ← hardest
                   └───────────────┬───────────────┘
                     ┌─────────────┼─────────────┬────────────┐
                     ▼             ▼             ▼            ▼
              ┌──────────┐  ┌───────────┐ ┌──────────┐ ┌──────────┐
              │08 Agents │  │09 Insights│ │10 Catalog│ │11 Shell  │
              └────┬─────┘  └─────┬─────┘ └────┬─────┘ └────┬─────┘
                   └──────────────┴────────────┴────────────┘
                                   ▼
                        ┌────────────────────────┐
                        │ 12 Parity + deploy     │
                        └────────────────────────┘
```

## 2. Waves, and why they are shaped this way

### Wave 0 — one ticket, alone

**01.** Nothing runs beside it. It answers whether the batch is possible at all: does
`script-src 'self'` block Next's inline hydrate payload? If it does, per-route hashes (O9) must be
proved here; if neither hashes nor a nonce work, the plan changes shape before any screen work starts. A day of parallel work
thrown away on a bad assumption is the failure mode this wave prevents.

### Wave 1 — three tickets, disjoint trees

**03 and 05** run in parallel; **02** starts once 05's first commit (the verbatim `src/lib` copy) lands,
because `server/bridge.ts:6` and `adapter/core.ts:16-19` import `../src/lib/protocol/`. They touch
different files:

| Ticket | Owns | Never touches |
|---|---|---|
| 02 | `server/`, `app/providers/`, WS wiring | `.tavrix/`, `lib/`, `components/` |
| 03 | `scripts/codegen-tavrix.mjs`, `app/globals.css`, `app/base/` | `server/`, `lib/`, real screens |
| 05 | `src/lib/` (the copy), `src/ui/` (29 of 32 files), `app/(routes)`, route adapter, `scripts/postbuild-lang-boot.mjs`, `scripts/testids.ts`, the harness (`test/`, `scripts/verify.mjs`) | `server/`, `.tavrix/`, screens |

Shared surfaces, each with one owner who commits it first; the others add to it after rebasing:

| File | Owner | Also edited by |
|---|---|---|
| `app/layout.tsx` | 05 | 02, 03 |
| `tsconfig.json` (`@/*`, `@tavrix/*` paths) | 01 | 03, 05 |
| `package.json` scripts, `next.config.ts` | 01 | 02, 03, 05 |
| `test/ui/manifest.json`, `scripts/testids.ts` | 05 | every screen ticket (append-only rows) |
| `src/lib/i18n.ts`, `i18n.vi.ts` | 05 | every screen ticket (new keys appended; never reorder) |
| `07-behaviour-matrix.md` | — | each ticket edits only its own rows |
| the palette's action registry | 11 | 08, 09 register actions; 11 turns `palette` last |

In wave 4b the append-only files conflict textually but never semantically: rebase, keep both.

### Wave 2 — 04, behind 03

Kit on the base, gallery page. Needs the codegen to import `@tavrix/*` at all, so it waits for 03 and
nothing else. Runs alone in this wave; it is the vocabulary the screens then speak.

### Wave 3 — 06, the first real screen

Alone, and deliberately. Machines is chosen because it is the smallest screen with a real data type
(`client/machines.ts`, `protocol/health.ts`) and no terminal: its live data is per-host session state
and the Gate roster, not a PTY stream. It is where the "screen built on base"
pattern gets decided, and that pattern is copied nine more times. Getting it right once is cheaper
than getting ten variations.

06 also produces the pattern note that 07–11 read: how a screen declares its tokens, how it binds
testids (D24), how its suite is shaped.

### Wave 4 — 07 alone, then 08–11 in parallel

**07** is the hardest screen and gets two things a parallel wave cannot give it: a quiet machine (the
terminal suites are load-sensitive) and undivided attention. It is also where the WebSocket work from
02 meets a real UI for the first time.

**08, 09, 10, 11** then run in parallel — four disjoint screens plus one build script:

| Ticket | Owns |
|---|---|
| 08 | `app/agents/**`, `components/agents/**` |
| 09 | `app/insights/**`, `components/insights/**`, `components/pane-tools/**` (Git, Files — into the tab slot 07 leaves), `components/settings/**` (the layer) |
| 10 | `app/catalog/**`, the docs splitter, the vendor-source route |
| 11 | `scripts/postbuild-shell.mjs`, `public/sw.js` integration, `app/providers/update.ts`, the shell chrome and the Explorer (`components/shell/**`, `components/explorer/**`) |

Concurrency limit: this machine has 4 cores and 15 GB. Four parallel workers plus the parent is the
ceiling; five has been measured to make the load-sensitive suites lie.

### Wave 5 — 12, alone

Parity, gates, side-by-side deploy, the owner's real-device pass, and the decision. Nothing runs
beside it because it is the only ticket that measures the whole.

## 3. What each wave must leave behind

| Wave | Green to advance |
|---|---|
| 0 | `/` serves under the real CSP, console clean, build time and output size recorded |
| 1 | WS round-trip counted; 216 `@tavrix/*` imports compile; `lib/` copy builds; routes resolve and legacy hashes redirect |
| 2 | `/kit` renders every kit file; `/base` renders 216; no colour literal in app CSS |
| 3 | Machines works on real adapter data at 1440 and 390, with its suite green |
| 4 | all 45 matrix rows `ok` or `dropped` with reasons |
| 5 | matrix 45/45, v2's verify all green, perf gates at or better than v1, v2 live on its own port, owner has used it |

## 4. The honest cost

| Item | Number |
|---|---|
| Files written new | ~187 screen/kit files, ~32 stylesheets replaced by utilities |
| Lines written new | ~28 000 (the old UI's size, on a different base) |
| Suites rewritten | 45, ~19 000 lines |
| Lines carried verbatim | 24 468 (`lib`) + 5 633 (`server`/`adapter`) |
| Lines deleted | 37 761 |

The rebuild is not cheaper than the port it replaces. It costs more, and it buys a UI that is *of* the
base rather than next to it. That trade was made deliberately (Q4); the matrix is what keeps it
honest.

## 5. Things that will go wrong, and what to do

| Likely | Response |
|---|---|
| CSP blocks Next in wave 0 | per-route sha256 hashes from `postbuild` (O9); a nonce for a route that cannot be static; if both fail, stop and report — do not loosen the policy |
| 51 screens compile but render blank | count honestly; `BROKEN`-by-another-name is still broken (O4) |
| `.light` breaks components | report the count; do not silently ship dark-only |
| Turbopack much slower than Vite | record it; if dev HMR degrades badly, say so and let the owner decide |
| A `lib` file needs edits | list it by name in the commit; it is a debt, not a footnote |
| A screen can't reach a job in the matrix | `dropped` with the reason, at the time it is discovered — not at the end |
| Kit starts absorbing base work | stop, re-read `04-base-ui.md` §4, delete the kit file |

## 6. Two rules for the whole batch

**One.** A screen is not done when it renders. It is done when the jobs in `05-screens.md` for it are
reachable, its matrix rows are `ok`, and its shots exist.

**Two.** Nothing is reported as working because it compiled. Every claim in a commit is a command
with output, a shot, or a number.
