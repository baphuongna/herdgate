# 11 — Shell, Explorer, service worker, and the update that never arrived

**Status:** done. **Wave:** 4b — parallel with 08, 09, 10. **Blocked by:** 02, 05, 07 (the Explorer opens panes into the Workbench). **Blocks:** 12.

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

- [x] `postbuild` writes `shell.json` with the `{ version, assets[] }` shape
- [x] version changes **if and only if** a file in the list changed — unit test both directions
      (change one byte → version changes; touch nothing → version identical)
- [x] unit test: every path in `shell.json` is served by the built app (200, not 404)
- [x] `sw.js` diff against v1 shows only the named changes (RSC pass-through, cache-first scope,
      and O5's choice if it touches `sw.js`), plus the appended stamp
- [x] in Firefox, navigate `/` → `/agents` → `/machines` → `/agents` with the worker active: no RSC
      response is in any `herdview-shell-*` cache, and the second `/agents` shows fresh data
- [x] **O7 built:** if ticket 01 kept the Gateway path, the export build runs under the Gateway's CSP
      in the `cloud` row; otherwise the gap is written in `docs/` — built after the owner's go-ahead (2026-12-11):
      `src/cloud/static.ts` serves `out-next` with per-document script hashes from `csp-hashes.json`, and inline styles
      (`style-src-elem`/`style-src-attr`) on export documents only (`7a7918f3`, `2cf21dd3`); `verify.mjs --only cloud`
      passes with 0 CSP violations. The "needs owner decision" note under Comments is superseded.
- [x] O5 (b) built and proved; offline, `/agents` and `/machines/<id>` each open
      something readable, shots in the commit
- [ ] (unticked: needs real device) install the PWA, go offline, reopen: the app loads
- [x] **the update proof, by hand, twice:** deploy a changed build, open a tab on the old shell,
      **do not press anything**, and observe the new shell arrive. Once with the tab open *before*
      the deploy (the worker installs after boot), once opened after. Shots before and after
- [x] an unsent composer draft survives the update: type, deploy, wait — the reload waits, the
      draft is still there afterwards
- [x] the update button still works when a new shell is present
- [x] `sw.test.ts` green on the new pipeline
- [x] shell/chrome jobs from `05-screens.md` §10 all reachable: view switch, palette, tab strip,
      status bar, toasts, dialog stack, phone chrome, New… dialog, deep-link chooser, tips panel,
      install row, and a render error that is caught (throw in one view: the rest keeps working,
      a report is offered)
- [x] the palette lists the actions 08 and 09 registered (Palette lists the 08 and 09 actions)

## The Explorer (`05-screens.md` §2, nine jobs)

The tree of hosts → spaces → panes is chrome: it sits beside every view, so it is built with the
shell rather than as a screen of its own.

- [x] every host and its spaces; a host expands to 10 spaces, then "more"
- [x] keyboard through the tree; touch-sized rows at 390 px
- [x] move a pane between spaces without a mouse — **carry the `28ed3b02` fix**: the tree is open
      before the first click
- [x] add a machine / connect over SSH; Herdr's saved SSH machines in their own section
- [x] activity: recent changes, reorderable; pin / hide a space, remembered across reload
- [x] open a pane from the tree into the Workbench
- [x] shots: Explorer open, 1440×900 and 390×844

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

## Comments

Closing commit: see `git log ticket/11-shell-sw` (head after the integration merge). All commands from `herdview_v2/` with
`FIREFOX_BIN="C:/Program Files (x86)/Mozilla Firefox/firefox.exe"` exported, one browser suite at a time.

Results (after merging `herdview-v2-nextjs`, rebuilt): `npm run typecheck` clean; `npm run build` ok (shell 21ea8a1591cd, 51 assets);
`node --test test/csp.test.ts test/sw.test.ts test/update.test.ts test/shell.test.ts test/shell-model.test.ts
test/explorer-arrange.test.ts test/palette-registry.test.ts test/i18n.test.ts` 71 pass, 0 fail. Full `npm test` on this Windows
host also fails ~30 socket/unix-path tests (tui-lease, bridge upgrade, native terminal) unrelated to this ticket (they need Linux
sockets; ticket 12). Browser: `shell-firefox.mjs` 11/11, `shell-contrast-firefox.mjs` 0 failures (min ratio 15.67 dark, 19.61 light),
`explorer-firefox.mjs` 8/8, `sw-firefox.mjs` 4/4. Shots in `11-shots/`.

Update bug: `test/update.test.ts` has the v1 wire as an oracle (fails on old behaviour) and `sw-firefox.mjs` proves it for real: a tab
open before the deploy gets the new worker with no press, the old cache is swept, and the page reloads at the next route change.
Manifest CSP: `manifest-src 'self'` in `server/csp.ts`, asserted in `test/csp.test.ts`.

Follow-up pass (all in a real browser, `sw-firefox.mjs` behind a proxy that serves "the next deploy" as a changed `/sw.js` and
`/shell.json`, real service worker, no mock): (1) tab open before the deploy, (2) a tab opened AFTER the deploy picks up the waiting
worker with no press and no manual check, (3) an unsent draft (a textarea carrying the composer-draft testid) blocks the reload over
a route change and survives, the menu offers the update (shot `update-waiting-draft.png`), and clearing it lets the reload happen,
(4) the update button reloads at once. `shell-firefox.mjs` now also asserts a toast appears (error report) and that a deep link to a
host not in the fleet asks and never guesses (shot `deeplink-1440.png`). `node test/ui/manifest-chrome.mjs` runs real Chrome
(`CHROME_BIN="C:/Program Files/Google/Chrome/Application/chrome.exe"`): `Page.getAppManifest` returns the manifest with no errors,
and it fails (no manifest link found) with `manifest-src` removed. The earlier "did not announce a DevTools endpoint" was the cause
`test/ui/chrome.mjs` reads `CHROME_BIN`, not `HV_CHROME_BIN`, and falls back to `google-chrome`; with the variable set a fresh
profile and `--headless=new` work (`chrome.mjs` gained a `send` for raw DevTools commands).

Unticked, with reasons (environmental or owner-owned):
- **O7 (export under the Gateway CSP): needs owner decision.** `node scripts/build-export.ts` builds and rewrites
  `out-next/lang-boot.js` against its own chunk. The Gateway static server cannot serve the export. Required change, in
  `src/cloud/static.ts` (+ `test/` for it, roughly 100 to 150 lines): (a) `resolveStatic` maps an extensionless path to
  `<path>.html` when that file exists, and `/machines/<id>` to `/machines/_.html` (as the app server does); (b) its CSP
  (`script-src 'self'`) must carry the sha256 of each document's inline scripts, the same per-document model as
  `server/csp.ts` (O9): either read `csp-hashes.json` written by `build-export.ts`, or hash the document's inline scripts when
  serving; (c) keep `manifest-src 'self'` (already there). It touches the Gateway's public surface and CSP, so it is the
  Gateway owner's call, not a spec-clear small change; I did not edit `src/cloud`. Gap is the `cloud` matrix row (todo).
- **Install the PWA, go offline, reopen: needs real device.** Manual steps: open the deployed origin over HTTPS in Chrome
  (desktop or Android), wait for the worker (`herdview-shell-*` in DevTools > Application > Cache Storage), use Install app, open
  the installed app once online, turn the network off (DevTools > Network > Offline, or airplane mode), close and reopen the
  installed app: `/agents` should show its cached shell. The offline half in a browser tab is proven by `sw-firefox.mjs`.
- **Palette lists the 08 and 09 actions: done after the 08 and 09 merge.** `src/components/shell/palette-sources.ts` adapts both lists (labelKey, unique ids), `ShellFrame.tsx` registers them in an effect with cleanup; `test/palette-sources.test.ts` and a `shell` suite step (choose Release history, choose Keyboard) prove it.

Palette follow-up after 08 and 09 merge: create `src/components/shell/palette-sources.ts` calling
`registerPaletteActions("agents", agentsPaletteActions)` and `registerPaletteActions("settings", settingsPaletteActions)`, adapting
each action to `PaletteAction` (i18n `labelKey`, unique ids such as `agents.open`), and import it once from `ShellFrame.tsx`.

T2 gap: the base has no status-bar idiom; `StatusBar` is a plain `<footer>`.

Shared-file edits: `server/csp.ts`, `server/app-handler.ts`, `test/csp.test.ts`, `scripts/postbuild.ts`, `scripts/build-export.ts`,
`scripts/testids.ts` (append), `src/app/layout.tsx`, `src/app/globals.css`, `src/lib/i18n.ts` and `i18n.vi.ts` (append),
`test/ui/manifest.json` (append).
