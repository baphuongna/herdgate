# 09 — The operator window can run from the package

**Status:** ready-for-human
**Wave:** —
**Blocked by:** —
**Blocks:** —

Found while doing ticket 01: `tsconfig.view.json` compiles `herdview_v2/server/main.ts` only, so the npm
package carries the local bridge but not the operator window — the public share behind a Cloudflare
Tunnel — which is why that unit has to run from a checkout. Ticket 01 pins it to a clean build of the tag
instead; this ticket is the step after.

- [x] `herdview_v2/server/operator-main.ts` is compiled into `dist/view-v2/` and serves the static build
      (the password gate, the resident window and the expiry unchanged).
- [x] `windows/install-cli.mjs` stages it with the rest; the release-shape tests say so.
- [ ] The operator unit on this machine runs it from a pinned release.

Needs the owner's triage: it changes the package again (a release).

## Comments — 2026-12-21

Not done; two facts measured while ticket 01 was prepared, so the next estimate is shorter:

- `herdview_v2/server/operator.ts:58` — `createOperator({ core, handler, … })` already takes the Next
  `handler` as a parameter, and `operator-main.ts:30` builds it with `app.handler` from the same
  `buildCore()` the main server uses. Packaging the operator is therefore an entry-point and staging
  change, not a redesign.
- `tsconfig.view.json` compiles `herdview_v2/server/main.ts` only; `windows/install-cli.mjs` `inputs()`
  stages `dist/view-v2/herdview_v2/server/main.js` only. The path: add `operator-main.ts` to that
  tsconfig and to the staging manifest (with the main.js the operator imports beside it), extend the
  release-shape test, and repoint the operator unit as ticket 01 did for the main one. Half a day with
  its gate; it changes the Windows staging list, so it gets its own full run.
- Until then the operator unit runs the tag's TypeScript from the worktree (ticket 01).

## Closing — 2026-12-21

On `architecture-review` (`cadee3bd`, pushed with the branch):

- `herdview_v2/server/served-app.ts` is the one choice of what serves the pages — `HERDVIEW_V2_STATIC` names a
  static build (`static-app.ts`, no `next` loaded), else Next's production build of a checkout; `server/main.ts`
  and `server/operator-main.ts` both go through it. The operator reads `HERDVIEW_V2_STATIC`; `.next/BUILD_ID` is
  required only without it. `tsconfig.view.json` compiles `operator-main.ts` into `dist/view-v2/` with the bridge
  (11 → 14 files).
- `windows/install-cli.mjs` refuses an install whose compiled server lacks `operator-main.js`, by name;
  `test/release-shape.test.ts` expects `operator-main.js` and `served-app.js` in the built tarball;
  `test/windows-cli.test.ts` stages both from a hand-built install and proves the refusal (`9d910281`).
- Driven: `herdview_v2/test/operator-main.test.ts` — the entry serves a static build from a directory with no
  `.next` anywhere (password page 200, 401 for the build's asset before the sign-in, 303 at the sign-in, the
  document and its 404 behind the session), and still refuses a checkout that has no build;
  `test/npm-pack-boot.test.ts` — from the real tarball,
  `node <install>/dist/view-v2/herdview_v2/server/operator-main.js` with
  `HERDVIEW_V2_STATIC=<install>/herdview_v2/out-pkg` does the same, and serves the package's document with its
  CSP hashes (1 / 1).
- Gates on the branch tip `9d910281`: root `npm run check` 0 errors, `npm test` 1,139 — 1,120 pass, 0 fail,
  0 cancelled, 19 skipped (696 s); herdview_v2 typecheck 0, its suite 1,997 — 1,981 pass, 0 fail, 16 skipped
  (at `65a91fbe`; the two commits after it touch no file under `herdview_v2/`).
- `docs/ENVIRONMENT.md` and `DEPLOY.md` say the variable and the install shape.

Not ticked — the third box, which is a release: the operator unit may run only released code (ticket 01), so it
keeps the tag's worktree until a release that carries `cadee3bd` exists. Then, five minutes on this machine:
unpack the published tarball to `~/apps/herdgate-release/<version>/` (as `v0.21.0/` is), and drop
`zz-pinned-release.conf` into `herdview-v2-operator.service.d/` with
`WorkingDirectory=%h/apps/herdgate-release/<version>`, an `ExecStart=` reset and
`ExecStart=<node> --disable-warning=ExperimentalWarning %h/apps/herdgate-release/<version>/dist/view-v2/herdview_v2/server/operator-main.js`,
and `Environment=HERDVIEW_V2_STATIC=%h/apps/herdgate-release/<version>/herdview_v2/out-pkg`; restart; probe 7848
with the tunnel's headers (password page 200), then the public URL (302 to Access, as before). The loopback unit
(7475) can move to the same tree with the same two lines and `main.js`.
