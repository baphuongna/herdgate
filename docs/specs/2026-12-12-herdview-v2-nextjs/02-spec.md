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
   lines**, plus a 179-line second token namespace (`--aui-*`) running parallel to TavrixUI's own
   palette. Two palettes, two radius scales, two spacing idioms.

The owner's direction, 12/12, is not "make it look like TavrixUI". It is:

> Use Next.js itself. Rebuild into a new `herdview_v2`. TavrixUI is the main base UI. Default is
> English. Rebuild completely fresh — no patching UI/UX from the old one. Logic features can cross
> over; UI/UX absolutely not.

## Solution

A new Next.js 16.4.6 app, `herdview_v2/`, **running inside the existing custom Node server**, with its
UI written from scratch on TavrixUI.

- **Carried verbatim:** `src/lib/**` (101 files, 24 468 lines — the protocol, the session state
  machine, Telex, input queue, the models), `server/` + `adapter/` (29 files, 5 633 lines — HTTP, auth,
  WebSocket, process spawning), `vendor/tavrix/` (537 files, 208 663 lines — the base).
- **Thrown away:** `src/components/**` (187 files, 28 027 lines), `src/**/*.css` (32 files, 9 734
  lines), `App.tsx`, `main.tsx`, `index.html`, and the 179 lines of `--aui-*` tokens.
- **Rewritten:** 45 browser suites, each proving the same job the old one proved.

What a user sees: the same herdview, the same URLs, the same one hundred jobs — but with real routes,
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
13. As a herdview user on a slow network, I want the Machines screen to show text before the JS lands, so I know the fleet is up.
14. As a herdview user on a slow network, I want Insights to render its frame on the server, so it is not blank for three seconds.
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
31. As a developer, I want the copied core to be byte-identical to the original, so a bug is not introduced by a silent edit.
32. As a developer, I want every deviation from byte-identical listed by name, so divergence is tracked, not discovered.
33. As a developer, I want routes defined in one pure module, so a new view cannot exist without its route.
34. As a developer, I want one testid vocabulary shared by screens and suites, so the two lists cannot drift.
35. As a developer, I want the build to emit `shell.json` from real manifests, so the service worker precaches truth.
36. As an operator, I want the deploy command unchanged, so the process does not need relearning.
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

**D9/D10/D11** The custom Node server stays; Next runs inside it. `createBridge()` unchanged,
`access.http` becomes the Next handler, **`access.upgrade` changes zero lines**. WebSocket stays on
`ws`.

**D12** Pin `next 16.4.6` + `react 19.3.0` — exactly what the vendored base is read with. Do not bump
React in the same wave.

**D13** Tailwind 4 via `@tailwindcss/turbopack`, as the vendor does it.

**D14** RSC only for Machines, Insights, Catalog: the server draws the frame, the client owns live
data over the WebSocket — one data path. If the frame is not measurably sooner, drop RSC.

**D15** `@tavrix/*` by codegen into a gitignored `.tavrix/`, not a resolve alias: both `tsc` and
Turbopack read real files.

**D16/D17/D18** TavrixUI in three tiers — token read-only, component never edited, screen layout
borrowed but never imported. One token table, eleven properties, no hex literal in app CSS, the
design-system pages as the ratchet.

**D19–D22** English is the source and default; `lang-boot` ships as a static asset because CSP forbids
inline script; the **135 keys `src/lib` reads cross verbatim** with their Vietnamese; the ~1 800 keys
only the dead UI read die with it; new copy is written for the new screens, not lifted from the old
dictionary.

**D23–D25** The behaviour matrix is the acceptance list: 45 rebuilt, 1 dropped with a reason, a row
`ok` only with a command and shots. One testid vocabulary. Parity = matrix 45/45 plus a verify run at
or better than the **43/0/0/0/3** baseline at `2f471ce5`.

**D26** No dependency beyond `next` (+ Tailwind's plugin, `ws`, `@xterm/*`, `lucide-react`).

## Testing Decisions

A good test here observes **only what a user or a browser can see**. It does not assert on module
names, call counts, or component tree shape. The existing suites already have this shape — open a real
page, click, type, read the DOM, screenshot — which is why they are worth rewriting rather than
discarding.

**One seam: HTTP + the DOM of the real build.** It already exists (`test/ui/manifest.json`, 46 suites;
harness `firefox.mjs` 290 lines) and it does not move. What changes is the *content* of 45 suites,
because the UI is new — Q4 makes the old assertions unusable by construction, not by choice.

| What | How | Prior art |
|---|---|---|
| 100 user jobs | 45 rebuilt suites, per `07-behaviour-matrix.md` | `test/ui/*-firefox.mjs` |
| Codegen `@tavrix` | unit: id set equals catalog minus deny-list, idempotent | `test/catalog-imports.test.ts` |
| Route table | unit: every `RouteView` has a route and vice versa; round-trip | `route.ts`'s existing test |
| `shell.json` | unit: version changes iff a listed file changed, both directions | `test/sw.test.ts` |
| Copied `src/lib` | the **141 existing** TS tests, unchanged, on the copy | `test/*.test.ts` |
| Server, WS, auth | the existing tests, unchanged | `test/operator.test.ts`, `test/bridge-server.test.ts` |
| Tokens | lint: no `#rrggbb`, no `--aui-`, no `!important` in app CSS | new, ticket 03 |

**Unit tests are added only for what is new in this batch** — the codegen, the postbuild shell, the
route adapter, the token lint. `src/lib` gets no new tests: its code does not change, and its 141
files already exist.

**Seven suites run alone**, because they have been measured to fail under load and pass in isolation:
`s5-workbench`, `fleet-health`, `s4-agents`, `review-queue`, `decision-card`, `insights-trends`,
`insights-milestones`. **Five need a real fixture**: `terminal-real`, `terminal-native`,
`terminal-pi`, `ime`, `s6c-machines`.

**Done means:** 45/45 matrix rows decided, each `ok` row carrying a rerunnable command and shots at
1440×900 and 390×844, plus a verify run at or better than baseline.

## Out of Scope

- Editing `herdview/`. It is frozen for the whole batch.
- Changing the `hv` wire protocol. v2 uses today's contract verbatim.
- Rewriting `server/` or `adapter/`. Copied as-is.
- Keeping any old UI artefact, including the amber theme option.
- Dependencies beyond `next` and the ones already in use.
- Telex and key-bar **logic** — untouched; only their presentation is new.
- A performance *target*. Gates run to prove no regression, not to set a new bar.
- Cloudflare Tunnel, Zero Trust, DNS, certificates.
- The public hostname. `herdview.ph...` keeps being served by the old app until v2 is accepted.
- Rewriting the Vietnamese translation. The 135 surviving keys keep their existing strings character
  for character.

## Further Notes

**The largest risk is evidence, not code.** Thirty-eight thousand lines of UI are replaced, and nothing
structurally guarantees the new screens do what the old ones did. The behaviour matrix is the only
fence, and it must exist before the first screen is built — not after. That is why it is file 06 and
ticket 01 is not a screen.

**The second risk is CSP.** Next injects an inline bootstrap payload into every document. The Gateway
enforces `script-src 'self'`. If that blocks Next, everything is red at ticket 01. The measurement is
cheap; skipping it is expensive.

**The third risk is the copy of `src/lib`.** Two copies diverge from the first commit, with no
mechanism that catches it. It is accepted deliberately (Q1) and repaid at parity by extracting a
package.

**The fourth risk is the light theme.** The base ships eleven `.light` tokens. Nobody has checked what
163 components do under them. Ticket 03 measures and reports; it does not quietly drop light mode.

**What is genuinely gained, measured:** 269/269 catalog items instead of 216, real routes, one token
table instead of two, and a UI whose 187 files are written against the library instead of beside it.
That is the trade — not a newer framework.
