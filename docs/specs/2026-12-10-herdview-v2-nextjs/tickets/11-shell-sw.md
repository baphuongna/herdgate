# 11 — Shell, Explorer, service worker, and the update that never arrived

**Status:** claimed. **Wave:** 4b — parallel with 08, 09, 10. **Blocked by:** 02, 05, 07 (the Explorer opens panes into the Workbench). **Blocks:** 12.

## The bug this ticket exists to fix

On 10/12 a deploy at 17:47 was reported as **"I don't see any UI change."** It was deployed correctly:
`dist` hashes equalled a fresh build.

Root cause **[M]**: `public/sw.js:17,188` — the replacement worker stays in `waiting` until the page
posts `hv-skip-waiting`, and the only sender is `reloadForUpdate()` (`BackLayers.tsx:92`), i.e. the
user pressing the button. A tab that never presses it serves the old shell from the
`herdview-shell-*` cache indefinitely.

That is not a UI decision, it is a wire that was never connected. **It gets connected here.**

## What to build

1. **`scripts/postbuild-shell.mjs`** — list the client files from what `next build` actually writes
   (which manifest names them is **[?]**; do not assume `app-build-manifest.json`), compose the same
   shape the old Vite plugin wrote:

   ```
   { version: sha256(assets.join("\n")).slice(0,12), assets: [...] }
   ```

   write it where the server serves it, and append `/* shell <version> */` to the served copy of
   `sw.js`.

2. **`sw.js`: one required change, one possible.** Required: `isLive()` passes through any request
   with an `RSC` header or `_rsc` query, and cache-first applies only to `/_next/static/` and the
   files `shell.json` lists — otherwise App Router navigations are cached by pathname and served
   stale forever (`sw.js:125-150`, `03-architecture.md` §7). Possible: O5's navigation fallback.
   Precaching `shell.json` at install and respecting `no-store` stay as they are.

3. **The page-side wire** — listen for `updatefound` on the registration; when the new worker
   reaches `installed` while one is active, post `hv-skip-waiting`. A check made once at boot misses
   a worker that installs later, which is the common case. On `controllerchange`, reload **only at a
   safe moment** — the next time the page is hidden, or the next route change — never while the
   composer holds an unsent draft or a key reached a terminal in the last few seconds. Until then the
   old chunks stay in the old cache and the page keeps working. The explicit update button stays, for
   a user who wants it now.

4. **Offline navigation (O5).** Today a failed navigation gets the cached `/index.html`; Next has
   none. Decided (O5): candidate (b) — each route's document is cached on visit. Measure (a) only as the
   fallback if (b) cannot keep a cached document and its CSP header together: (a) serve the
   `/` document at `/index.html` and list it in `shell.json` — `sw.js` stays byte-identical, offline
   every URL opens on Workspaces; (b) cache the document per route — a named change to `sw.js`.

## Acceptance

- [ ] `postbuild` writes `shell.json` with the `{ version, assets[] }` shape
- [ ] version changes **if and only if** a file in the list changed — unit test both directions
      (change one byte → version changes; touch nothing → version identical)
- [ ] unit test: every path in `shell.json` is served by the built app (200, not 404)
- [ ] `sw.js` diff against v1 shows only the named changes (RSC pass-through, cache-first scope,
      and O5's choice if it touches `sw.js`), plus the appended stamp
- [ ] in Firefox, navigate `/` → `/agents` → `/machines` → `/agents` with the worker active: no RSC
      response is in any `herdview-shell-*` cache, and the second `/agents` shows fresh data
- [ ] **O7 built:** if ticket 01 kept the Gateway path, the export build runs under the Gateway's CSP
      in the `cloud` row; otherwise the gap is written in `docs/`
- [ ] O5 (b) built and proved; offline, `/agents` and `/machines/<id>` each open
      something readable, shots in the commit
- [ ] install the PWA, go offline, reopen: the app loads
- [ ] **the update proof, by hand, twice:** deploy a changed build, open a tab on the old shell,
      **do not press anything**, and observe the new shell arrive. Once with the tab open *before*
      the deploy (the worker installs after boot), once opened after. Shots before and after
- [ ] an unsent composer draft survives the update: type, deploy, wait — the reload waits, the
      draft is still there afterwards
- [ ] the update button still works when a new shell is present
- [ ] `sw.test.ts` green on the new pipeline
- [ ] shell/chrome jobs from `05-screens.md` §10 all reachable: view switch, palette, tab strip,
      status bar, toasts, dialog stack, phone chrome, New… dialog, deep-link chooser, tips panel,
      install row, and a render error that is caught (throw in one view: the rest keeps working,
      a report is offered)
- [ ] the palette lists the actions 08 and 09 registered — it is turned after both merge

## The Explorer (`05-screens.md` §2, nine jobs)

The tree of hosts → spaces → panes is chrome: it sits beside every view, so it is built with the
shell rather than as a screen of its own.

- [ ] every host and its spaces; a host expands to 10 spaces, then "more"
- [ ] keyboard through the tree; touch-sized rows at 390 px
- [ ] move a pane between spaces without a mouse — **carry the `28ed3b02` fix**: the tree is open
      before the first click
- [ ] add a machine / connect over SSH; Herdr's saved SSH machines in their own section
- [ ] activity: recent changes, reorderable; pin / hide a space, remembered across reload
- [ ] open a pane from the tree into the Workbench
- [ ] shots: Explorer open, 1440×900 and 390×844

## Matrix rows

`s8-shell`, `fit`, `ux-frame`, `ux-overlay`, `ux-views`, `palette`, `keybindings`, `new-dialog`,
`feedback`, `deeplink`, `cloud` — the shell group — plus `explorer-activity` and `s6-explorer-move`
for the Explorer. Thirteen rows. (`guide` → 09, `credentials` → 06, `s2-reading` → 07: each now sits
with the ticket that owns its job.)

## Notes

- `fit` is the load-bearing one and it is easy to fake: it asserts nothing is clipped or unreachable at
  every preset size, fine and coarse. Assert `scrollWidth ≤ clientWidth` and that every interactive
  element's box is inside the viewport. Do not assert on a screenshot.
- The shell group is where the base's chrome components get exercised hardest. If the base has no
  status-bar idiom, say so in the commit rather than inventing one quietly — that is a T2 gap worth
  recording.

## Palette registry (first commit; read by 08 and 09)

`herdview_v2/src/lib/client/palette-registry.ts`, tested by `test/palette-registry.test.ts`.

```ts
registerPaletteActions(name: string, source: PaletteAction[] | (() => PaletteAction[]), opts?): () => void
interface PaletteAction { id: string; group: "go"|"pane"|"agents"|"machines"|"settings"|"app";
  labelKey: MessageKey; keywords?: string[]; hint?: string; when?: () => boolean; run: () => void }
```

Words are i18n keys, never text (the palette translates). `id` is unique across sources (`agents.open`).
Re-registering a name replaces it; the returned function removes only that registration. 08 and 09 export an
**array** of `PaletteAction` from their own module (`agentsPaletteActions`, `settingsPaletteActions`); they do not
import the registry and the palette never imports a screen. Wiring is a follow-up pass after both merge (see Comments).
