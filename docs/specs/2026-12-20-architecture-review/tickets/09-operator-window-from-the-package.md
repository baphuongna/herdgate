# 09 — The operator window can run from the package

**Status:** done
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
- [x] The operator unit on this machine runs it from a pinned release.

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

The third box, with release 0.22.0 (2026-12-21, the owner's word "làm 1 2 và 3"). `main` took the branch at `d01ce3b8`;
the release commit is `6536dbaa`, tag `v0.22.0` (CI on `d01ce3b8`: green in both jobs, the root job 6 min 39 s). Built
from a clean export of `6536dbaa` (`git archive`, both `npm ci --ignore-scripts`, `npm run build:release`, 48 s):
`bom0792-herdgate-0.22.0.tgz`, 15.75 MB, 4,112 files, sha1 `01eabe0a…`, `SHA256SUMS` 3 / 3; it carries
`operator-main.js` and `served-app.js`, and the plugin manifests say 0.22.0. Audited as a user meets it, from the tarball
alone (`npm i` into an empty prefix): `herdgate --version` 0.22.0; `herdgate view` serves the package's build (document
200 with its CSP hashes, 404 elsewhere); the operator from the install is ready, answers the password page 200 through
the tunnel's headers, 401 for the build before the password, 303 at the sign-in, the hashed document and a 404 behind
the session — 11 / 11. Published at 12:12 (`npm publish <tgz> --access public`; npm's shasum equals the local
tarball's). The registry had it at 12:20:54 (`latest` 0.22.0; the tarball fetched back from it has the same
sha1 and size, so what is unpacked below is the published byte). Record `rel_6536dba_0.22.0`: bump, tag, package
and registry pass; deploy and probe skipped, since `prove deploy` reads a pinned cloud release and this unit is
not the gate.

On this machine: `~/apps/herdgate-release/v0.22.0/` is the tarball unpacked, then `npm install --omit=dev
--ignore-scripts` (14 packages), as `v0.21.0/` is. `herdview-v2-operator.service.d/zz-pinned-release.conf` sets
`WorkingDirectory`, the `ExecStart=` reset to `node --disable-warning=ExperimentalWarning
…/v0.22.0/dist/view-v2/herdview_v2/server/operator-main.js`, and
`Environment=HERDVIEW_V2_STATIC=…/v0.22.0/herdview_v2/out-pkg` — absolute paths, as the gate units' drop-ins are.
The unit's own file is unchanged; the drop-in that comes last wins. Before the switch the same entry was booted from
that directory on a free port, with a fixture password of its own (ready; password page 200; the build's asset 401;
a bare request 421), and the device store was measured to be absolute
(`~/.local/state/herdgate/view/devices.json` — `device-store.ts`, `viewStateDir`), so the move keeps the pairings.
Restarted 12:17:37: pid 2726279, `cwd` the release dir, `NRestarts=0`; the journal: "Herdview operator ready on
127.0.0.1:7848; resident; pairings remembered in …/devices.json". 7848 through the tunnel's headers: password page
200, `/index.html` 401, no headers 421; the public URL: 302 to Access, as before. Rollback (30 s): remove the
drop-in, `systemctl --user daemon-reload`, restart; the unit as it was is in
`~/.local/state/herdgate/unit-backups/herdview-v2-operator.service.before-0.22.0`, its `.d/` beside it.

Not moved — not on the owner's list: the loopback unit (7475) and the gate units still run 0.21.0. The loopback unit
runs from the tag's worktree (`~/apps/herdview-v2-v0.21.0`), which therefore stays until that unit moves with the same
two lines and `main.js`.
