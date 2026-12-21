# 10 — Tests assert through the interface, not on the source text

**Status:** done
**Wave:** 2
**Blocked by:** —
**Blocks:** —

85 of the root suite's 137 test files read a source file with `readFileSync`; 46 of them assert on the
text — `assert.match(src, /MAX_ATTACHMENTS\b/, "the cap constant exists")` — a count by heuristic over
the files that both read a source and match a regex or `includes` on it. A test that has to change when
the implementation changes is testing past the interface.

- [x] Each of the 46 files is triaged in this ticket's closing comment: for every textual assertion either
      a behavioural assertion of the same fact exists in the suite (the textual one is deleted) or the
      assertion is rewritten to observe behaviour.
- [x] The count after: written here.
- [x] Root suite 0 fail.

## Closing — 2026-12-21

Commit `8e152378`. Counted by a rule that can be re-run, `../evidence/test-on-source.mjs`: a test reads
source text when a `readFileSync()` in it is given a path into this package's own code (from the repo
root, directly or through an upper-case constant; a literal naming a code file or a code directory joined
onto such a path — a fixture repository's own `src` is not), and asserts on it when an `assert.…()`
statement names the variable that holds the read (not a property of the same name) or the read itself.
Reading a file the code under test wrote, a declarative interface (`package.json`, a `herdr-plugin.toml`)
or a fixture under `test/` is not counted.

- Before, on `main` by that rule: 137 test files, 20 reading source text, **16 asserting on it, 85
  assertions** — 5 of them false positives of the rule in 4 files (`frame-shapes` 2, `mods` 1,
  `pi-pipeline` 1, `agents-milestone-index` 1: a tarball listing and files the code had written). The
  review's "85 reading / 46 asserting" was a looser count that also counted reads of files the code under
  test had written (keys, logs, installed skills); under the rule those ~30 files are not source reads.
- After, on the branch: 141 files, 14 reading, **1 file asserting, 65 assertions** (+ the same 5 false
  positives, now in 3 files: `frame-shapes` 2, `mods` 1, `pi-pipeline` 1; `package-shape` reads
  `package.json` through a variable and is one more).
- What became behaviour: the `herdgate agents` text renderer, a private function in `delegate.mjs`, is
  `plugin/agents/server/render.mjs` (exported `text`, a `.d.mts` beside it, listed in `install.mjs`'s
  assets); `test/agents-pane-turn.test.ts` calls it — 10 textual assertions became 8 behavioural ones
  (the status line names a request typed in the pane and does not label a CLI one; history's request
  line carries the label after its phase; `status` prints the reason as its own line, `ls` does not).
- What was deleted: five markers in `web-enrich.test.ts` whose facts the fence test in the same file
  already drives (`receipt-detail`, `enrichRows`, `contextTokens`, `usageTotal`, `lastTs`).
- What moved, verbatim, into `test/source-lint.test.ts` — 22 tests, 65 assertions, each group with the
  reason it cannot be driven here: forbidden APIs in the PWA (`innerHTML`, `document.write`, a token in a
  URL, `sendBeacon`); the PWA's DOM, CSS and wording (no browser harness in the root suite; the VM stubs
  of web-pwa3/web-enrich cover the units they reach); `app-mod/herdgate/main.js` (a Herdr mod's runtime —
  imports, Node globals, `umask 077`, the token's path); the publisher's `withTimeout` tripwires and the
  attachment cap; `git-safe` wiring (`gitRead`, `scrubEnv()`, no raw `execFile("git"`); the two e2e
  copies' byte-identity; `index.mjs`'s command allow-lists against the renderer's cases and
  `TEAM_COMMANDS`; `control.mjs`'s error-and-reason clearing sites (the file's own comment says why: a
  successful re-dispatch needs a whole Herdr).
- Open for the owner, not a box: the 65 lints are honest about being lints, but the PWA's roster, review
  chips, pairing refusals and push settings still have no behavioural test. A browser harness for the
  PWA (the herdview_v2 tree has Firefox ones) would turn most of the 40 PWA lines into behaviour; that is
  a decision and a ticket of its own.
- Root gate on the branch tip `8e152378`: `npm run check` 0 errors; `npm test` — 1,138 tests, 1,120 pass,
  0 fail, 18 skipped (690 s). On `main` at the release it was 1,121 / 1,104 / 17. The first full run
  of the branch (`a3ed4873`) had 2 red: `test/env-doc.test.ts` (the CLI's modules had moved under
  `src/host/`, so the names they read were filed under the wrong area — fixed in `544b4d64`) and one
  snapshot test in `agents-plugin.test.ts` that passes alone (106 / 106) and in the final run.
- The open line, answered on the owner's word — a browser harness for the PWA (`a6a9ffce`, on
  `architecture-review`): `test/web-browser.test.ts` drives one headless Firefox (herdview_v2's BiDi driver)
  over the real `src/web/app.js` as a real loopback gate serves it, with Node as the machine's agent socket, a
  device that walks off and the phones that propose. Ten steps, each a behavioural twin of a lint in
  `test/source-lint.test.ts`: a refused token signs out (status "signed out", token forgotten, no second
  socket); the Machines row says "host online" and the build line names the gate's build; the owner's roster
  reads "publisher test · host · host connected" and "last seen web Ns ago"; Settings states the notification
  truth and offers the one tap (a real pointer: a scripted `click()` is refused by Firefox — "may only be
  requested from inside a short running user-generated event handler"), and a sign-in key is created and
  attached; the offer dialog shows a proposal with name, room and scope, Deny answers `pair.denied`, Approve
  with the code grants; "Forget token" ends the session; a token the gate no longer knows (4001) signs out
  without a retry; a machine that hangs up reads "host offline" in the row and the room, and "The host is not
  connected" in the view. It runs under `npm test` only where `FIREFOX_BIN` names a Firefox (13 s, Firefox
  152.0.3, 3 / 3 green here), and is skipped otherwise, naming that. Measured in the headless profile: after
  the tap the permission stays "default" and the line reads "Notifications: off." — the grant needs a browser
  that answers. Still lints, by nature: "client: renders text only" (forbidden APIs, the op allowlist), the
  review chips (`review.send`'s lifecycle needs a host that runs a worker), and the PWA DOM/CSS markers of
  pwa2, pwa3 and w4.
