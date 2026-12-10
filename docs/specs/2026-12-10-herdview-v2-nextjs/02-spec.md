# herdview_v2 — spec

## Problem Statement

Herdview is herdgate's web terminal: panes, agents, machines, git, on a phone and a desktop, behind a
password-protected listener. It works. It is built with Vite 8 + React 19, and that choice puts three
measured limits on it:

1. **The base UI cannot be used.** 53 of 269 vendored TavrixUI items are unreachable, because 51 of
   them are screens that import `next/navigation` — a module that does not exist outside Next.
   `vendor/tavrix/BROKEN.json` records exactly 53 entries.
2. **There are no real routes.** Navigation is a hash: `#/agents`, `#/machines/<id>`
   (`src/lib/client/route.ts`). No prefetch, no server rendering, back button only by accident.
3. **The UI was built beside the base, not on it.** The kit's 43 files already wrap the vendor — but
   beside them sit **187 hand-written component files / 28 027 lines** and **32 stylesheets / 9 734
   lines**, plus two colour styles (the vendor's neutral one and a warm amber one) defined over the
   `--aui-*` names the vendor reads. Two palettes, two radius scales, two spacing idioms.

The owner's direction, 10/12, is not "make it look like TavrixUI". It is:

> Use Next.js itself. Rebuild into a new `herdview_v2`. TavrixUI is the main base UI. Default is
> English. Rebuild completely fresh — no patching UI/UX from the old one. Logic features can cross
> over; UI/UX absolutely not.

## Solution

A new Next.js app on the latest stable release (16.5.1 on 10/12, D12), `herdview_v2/`, **running inside the existing custom Node server**, with its
UI written from scratch on TavrixUI.

- **Carried verbatim:** `src/lib/**` (101 files, 24 468 lines — the protocol, the session state
  machine, Telex, input queue, the models; named edits only — two type imports, and `catalog.ts`
  rewritten for Next, D6), the **32 logic files under
  `src/components/`** (3 533 lines — the workbench split model, health and evidence models, the git,
  files, insights and fleet hooks; import paths only, D2), `server/` + `adapter/` (29 files, 5 633 lines — HTTP, auth,
  WebSocket, process spawning), `vendor/tavrix/` (537 files, 208 663 lines — the base).
- **Thrown away:** the rest of `src/components/**` (155 files, 24 494 lines), `src/**/*.css` (32
  files, 9 734 lines), `App.tsx`, `main.tsx`, `index.html`, and the amber colour style. The `--aui-*` definitions of the
  vendor's own neutral style cross as the one token block (D17).
- **Rewritten:** 45 browser suites, each proving the same job the old one proved.

What a user sees: the same herdview, the same URLs, the same hundred and five jobs — but with real routes,
a UI drawn from one token table and one component library, and a catalog that reaches 269/269.

## User Stories

1. As a herdview user on a phone, I want to open `/agents` from a link someone pasted, so a shared link lands where it says.
2. As a herdview user, I want the browser's back button to return me to the previous screen, so I cannot get stuck inside a pane.
3. As a herdview user, I want to reload mid-attach and land back on the same pane, so I do not lose my place.
4. As a herdview user, I want every job I do today — attach, type, split, switch tabs — to work afterwards.
5. As a herdview user, I want my keystrokes to arrive in order and exactly once, so I do not retype a command.
6. As a herdview user, I want paste to not append Enter, so a paste does not run the command.
7. As a Vietnamese speaker, I want Telex typing to work exactly as before, so I do not relearn anything.
8. As a phone user, I want my soft keyboard's composition to reach the pane once, so I do not get doubled letters.
9. As a reader of terminal output, I want find over scrollback, so I can locate a line.
10. As a herdview user, I want the key bar and every shortcut unchanged, so muscle memory survives.
11. As a herdview user, I want dark, light, and follow-system themes, so the screen matches my room.
12. As a herdview user, I want errors and connection state to be legible without guessing, so I know what broke.
13. As a herdview user on a slow network, I want the Machines screen to show what this browser last knew — marked stale — before the live data lands, so it is never blank.
14. As a herdview user on a slow network, I want Insights to show a skeleton at once and the cached fleet before live data, so it is not blank for three seconds.
15. As a herdview user, I want to open `/machines/<id>` directly, so a link to one machine works.
16. As a herdview user, I want old hash links still to work, so a bookmark from last month is not dead.
17. As a herdview user, I want a deployed update to appear without pressing a button, so I am not looking at yesterday's shell.
18. As a herdview user, I want the update button still available, so I can force a refresh.
19. As a PWA user, I want the app to open offline, so I can see what I last knew.
20. As a herdview user, I want offline state to be marked as stale rather than shown as fresh, so I do not act on old data.
21. As a herdview user, I want to log in with the same password and expiry as before, so nothing new is required of me.
22. As a herdview user, I want 269 catalog items to open and run, so I can choose by seeing rather than by reading.
23. As someone building on the base, I want the design-system pages available, so decisions have an authority to cite.
24. As someone building on the base, I want `import ... from "@tavrix/…"` to just work, so I never touch vendor paths.
25. As someone building on the base, I want one token table, so "where does this colour come from" has one answer.
26. As someone building on the base, I want the kit to contain only what the base lacks, so I am not maintaining a second library.
27. As a reviewer, I want each screen to state which tokens and components it used, so I can spot hand-rolling.
28. As a reviewer, I want a diff that touches the old UI to be visibly wrong, so the rebuild does not quietly become a port.
29. As a developer, I want edits to hot-reload fast, so I keep today's working rhythm.
30. As a developer, I want `tsc --noEmit` clean, so types remain a net.
31. As a developer, I want the copied core to be byte-identical to the original apart from named edits, so a bug is not introduced by a silent edit.
32. As a developer, I want every deviation from byte-identical listed by name, so divergence is tracked, not discovered.
33. As a developer, I want routes defined in one pure module, so a new view cannot exist without its route.
34. As a developer, I want one testid vocabulary shared by screens and suites, so the two lists cannot drift.
35. As a developer, I want the build to emit `shell.json` from real manifests, so the service worker precaches truth.
36. As an operator, I want v2 deployed the way herdview is today — one script, `--resident`, dry-run first, checkout by sha — so the process does not need relearning.
37. As an operator, I want to roll back to the old app by changing one port, so the framework change is reversible.
38. As an operator, I want v2 measured against a stated baseline, so "not worse" is a number, not an opinion.
39. As an operator, I want each rebuilt suite to keep its original claim, so "nothing was lost" is verifiable.
40. As the owner, I want the price of the rebuild stated plainly — dropped rows, rewritten tests, lost theme — so I am not surprised later.

## Implementation Decisions

**D1** `herdview_v2/` sits beside `herdview/`; the old app is frozen, keeps serving, and is the
comparison baseline until a separate commit after the owner says switch.

**D3/D4** Nothing from the old UI is reused — no component, stylesheet, token, class name, testid
string, or layout. The old UI is deleted, not parked: no `legacy/`, no commented-out copies.

**D5/D6** `src/lib` is copied (Q1), not extracted. Every file that must change to run under Next is
named in its commit; target zero.

**D7/D8** `src/lib/client/route.ts` stays the single source of routes; the App Router tree is
generated from it. Legacy hash links redirect client-side, query preserved.

**D9/D10/D11** The custom Node server stays; Next runs inside it. `createBridge()` gains one option,
`handler`, called where `serveStatic` is today; **`access.http` and `access.upgrade` change zero lines**. WebSocket stays on
`ws`.

**D12** The latest stable `next` (16.5.1 on 10/12) + `react` 19.3.1, pinned exactly; ticket 01
re-checks npm the day it starts and proves the vendor still renders on it.

**D13** Tailwind 4 via `@tailwindcss/turbopack`, as the vendor does it.

**D14** RSC only for Catalog, whose content is static on disk. Machines and Insights are
client-rendered — the server cannot draw rows that come from each host's own session and from this
browser's cache. Catalog keeps RSC only if it measurably arrives sooner.

**D15** `@tavrix/*` by codegen into a gitignored `.tavrix/`, not a resolve alias: both `tsc` and
Turbopack read real files.

**D16/D17/D18** TavrixUI in three tiers — token read-only, component never edited, screen layout
borrowed but never imported. One token table — the 67 `--aui-*` names the vendor reads — no hex
literal in app CSS outside it, the
design-system pages as the ratchet.

**D19–D22** English is the source and default; `lang-boot` stays a separate `'self'` script, generated
after the build so it can preload the hashed Vietnamese chunk; the **135 keys `src/lib` reads cross verbatim** with their Vietnamese; the ~1 800 keys
only the dead UI read die with it; new copy is written for the new screens, not lifted from the old
dictionary.

**D23–D25** The behaviour matrix is the acceptance list: 45 rebuilt, 1 dropped with a reason, a row
`ok` only with a command and shots. One testid vocabulary. Parity = matrix 45/45 plus v2's own verify run
all green; the old **43/0/0/0/3** at `2f471ce5` is a reference, not a comparison.

**D27/D28** v2 ships from a checkout on its own port; the npm package, `herdgate view`, the Windows
installer and the release script keep shipping v1 until the switch. The harness is copied into
`herdview_v2/test/` once; 103 unit tests cross unchanged, 14 with a path rewrite, 13 die, 11 are
re-pointed.

**D26** No new dependency beyond `next` and `@tailwindcss/turbopack`; Vite and its two plugins leave.

## Testing Decisions

A good test here observes **only what a user or a browser can see**. It does not assert on module
names, call counts, or component tree shape. The existing suites already have this shape — open a real
page, click, type, read the DOM, screenshot — which is why they are worth rewriting rather than
discarding.

**One seam: HTTP + the DOM of the real build.** It already exists (`test/ui/manifest.json`, 46 suites;
harness `firefox.mjs` 290 lines); its shape does not change, it is copied into `herdview_v2/test/`
(D28). What changes is the *content* of 45 suites,
because the UI is new — Q4 makes the old assertions unusable by construction, not by choice.

| What | How | Prior art |
|---|---|---|
| 105 user jobs | 45 rebuilt suites, per `07-behaviour-matrix.md` | `test/ui/*-firefox.mjs` |
| Codegen `@tavrix` | unit: id set equals catalog minus deny-list, idempotent | `test/catalog-imports.test.ts` |
| Route table | unit: every `RouteView` has a route and vice versa; round-trip | `route.ts`'s existing test |
| `shell.json` | unit: version changes iff a listed file changed, both directions | `test/sw.test.ts` |
| Copied logic | **117** existing TS tests on the copy: 103 unchanged, 14 with the import path rewritten | `test/*.test.ts` |
| Server, WS, auth | the existing tests, unchanged | `test/operator.test.ts`, `test/bridge-server.test.ts` |
| Tokens | lint: no `#rrggbb` outside the token block, no `--aui-*` *defined* outside it, no `!important` in app CSS | new, ticket 03 |

**Unit tests are added only for what is new in this batch** — the codegen, the postbuild shell, the
route adapter, the token lint, the lang-boot postbuild. The copied logic gets no new tests: its code
does not change, and 117 tests already cover it.

**Seven suites run alone**, because they have been measured to fail under load and pass in isolation:
`s5-workbench`, `fleet-health`, `s4-agents`, `review-queue`, `decision-card`, `insights-trends`,
`insights-milestones`. **Three need a real fixture** (`fixture: "real"`): `terminal-real`, `terminal-native`,
`terminal-pi`. `ime` needs **Chrome** (its own IME pipeline), not Firefox; `s6c-machines` runs on the fake fixture.

**Done means:** 45/45 matrix rows decided, each `ok` row carrying a rerunnable command and shots at
1440×900 and 390×844, plus v2's verify run all green.

## Out of Scope

- Editing `herdview/`. It is frozen for the whole batch.
- Changing the `hv` wire protocol. v2 uses today's contract verbatim.
- Rewriting `server/` or `adapter/`. Copied as-is.
- Keeping any old UI artefact, including the amber theme option.
- Dependencies beyond `next`, `@tailwindcss/turbopack` and the ones already in use (D26).
- Re-pointing the npm package, `herdgate view`, the Windows installer or the release script at v2.
  They keep shipping v1 until the switch commit (D27).
- Telex and key-bar **logic** — untouched; only their presentation is new.
- A performance *target*. Gates run to prove no regression, not to set a new bar.
- Cloudflare Tunnel, Zero Trust, DNS, certificates.
- The public hostname. `herdview.ph...` keeps being served by the old app until v2 is accepted.
- Rewriting the Vietnamese translation. The 135 surviving keys keep their existing strings character
  for character.

## Further Notes

**The largest risk is evidence, not code.** Thirty-eight thousand lines of UI are replaced, and nothing
structurally guarantees the new screens do what the old ones did. The behaviour matrix is the only
fence, and it must exist before the first screen is built — not after. That is why it is file 07 and
ticket 01 is not a screen.

**The second risk is CSP.** Next injects an inline bootstrap payload into every document. The
operator build serves herdview under `script-src 'self'` (`server/operator.ts:111`). If that blocks Next, everything is red at ticket 01. The measurement is
cheap; skipping it is expensive.

**The third risk is the copy of `src/lib`.** Two copies diverge from the first commit, with no
mechanism that catches it. It is accepted deliberately (Q1) and repaid at parity by extracting a
package.

**The fourth risk is the light theme.** The light block (`html[data-theme="light"]`) exists. Nobody has checked what
163 components do under them. Ticket 03 measures and reports; it does not quietly drop light mode.

**What is genuinely gained, measured:** 269/269 catalog items instead of 216, real routes, one token
table instead of two, and a UI whose 187 files are written against the library instead of beside it.
That is the trade — not a newer framework.
