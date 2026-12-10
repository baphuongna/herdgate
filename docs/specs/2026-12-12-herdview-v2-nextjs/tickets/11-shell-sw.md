# 11 — Shell, service worker, and the update that never arrived

**Wave:** 4b — parallel with 08, 09, 10. **Blocked by:** 02, 05. **Blocks:** 12.

## The bug this ticket exists to fix

On 10/12 a deploy at 17:47 was reported as **"I don't see any UI change."** It was deployed correctly:
`dist` hashes equalled a fresh build.

Root cause **[M]**: `public/sw.js:17,188` — the replacement worker stays in `waiting` until the page
posts `hv-skip-waiting`, and the only sender is `reloadForUpdate()` (`BackLayers.tsx:92`), i.e. the
user pressing the button. A tab that never presses it serves the old shell from the
`herdview-shell-*` cache indefinitely.

That is not a UI decision, it is a wire that was never connected. **It gets connected here.**

## What to build

1. **`scripts/postbuild-shell.mjs`** — read Next's build manifests, compose the same shape the old
   Vite plugin wrote:

   ```
   { version: sha256(assets.join("\n")).slice(0,12), assets: [...] }
   ```

   write it where the server serves it, and append `/* shell <version> */` to the served copy of
   `sw.js`.

2. **`sw.js` unchanged.** It is already correct: precache `shell.json`'s list at install, respect
   `no-store` on an authenticated origin. Not one line of it changes.

3. **The page-side wire** — on boot, if the active worker's shell version differs from the document's
   `shell.json` version, post `hv-skip-waiting`. The new shell lands without a button press. The
   explicit update button stays, for a user who wants to force it.

## Acceptance

- [ ] `postbuild` writes `shell.json` with the `{ version, assets[] }` shape
- [ ] version changes **if and only if** a file in the list changed — unit test both directions
      (change one byte → version changes; touch nothing → version identical)
- [ ] `sw.js` byte-identical to the pre-existing file apart from the appended stamp — prove with
      `sha256sum` before and after stripping the last line
- [ ] install the PWA, go offline, reopen: the app loads
- [ ] **the update proof, by hand, twice:** deploy a changed build, open a tab on the old shell,
      **do not press anything**, and observe the new shell arrive. Shots before and after, in the
      commit.
- [ ] the update button still works when a new shell is present
- [ ] `sw.test.ts` green on the new pipeline
- [ ] shell/chrome jobs from `05-screens.md` §10 all reachable: view switch, palette, tab strip,
      status bar, toasts, dialog stack, phone chrome

## Matrix rows

`s8-shell`, `fit`, `ux-frame`, `ux-overlay`, `ux-views`, `palette`, `keybindings`, `new-dialog`,
`guide`, `feedback`, `deeplink`, `cloud`, `credentials`, `s2-reading` — the shell group.

## Notes

- `fit` is the load-bearing one and it is easy to fake: it asserts nothing is clipped or unreachable at
  every preset size, fine and coarse. Assert `scrollWidth ≤ clientWidth` and that every interactive
  element's box is inside the viewport. Do not assert on a screenshot.
- The shell group is where the base's chrome components get exercised hardest. If the base has no
  status-bar idiom, say so in the commit rather than inventing one quietly — that is a T2 gap worth
  recording.
