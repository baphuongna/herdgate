# 01 — Production runs released code, not the working checkout

**Status:** done
**Wave:** 0
**Blocked by:** —
**Blocks:** —

On the owner's word of 2026-12-20 ("chạy toàn bộ findings"). Numbers: `../README.md`, `../evidence/measurements.log.txt`.

- [x] A worktree of tag `v0.21.0` under `~/apps/`, with `npm --prefix herdview_v2 ci --ignore-scripts` and a
      clean `npm run build` (no `.next` carried over), is the code the two Herdview v2 units run.
- [x] Before the switch: that build serves on a temporary port — `/` 200 with the CSP hashes,
      `/shell.json` `no-cache`, a hashed chunk `immutable`.
- [x] The switch: `herdview-v2.service` and `herdview-v2-operator.service` point at the worktree;
      `daemon-reload`, restart; the journal shows no error; `127.0.0.1:7475` is 200, `127.0.0.1:7848`
      answers the password page, the public URL answers 302 to it.
- [x] `herdgate-gate-backup.service` and `herdgate-gate-push.service` run `scripts/gate-backup.mjs` and
      `scripts/gate-push.mjs` from the pinned release `~/apps/herdgate-release/v0.21.0/`, which ships them.
- [x] `herdgate-frontend.service` (a command removed on 2026-12-01) is stopped and disabled; its unit file
      is moved aside, not deleted.
- [x] The live checkout is not touched: same HEAD, 0 status entries.
- [x] Evidence of before and after in `../evidence/`.

## Closing — 2026-12-21

Executed on this machine 01:38–01:46 (+07), on the owner's word of 2026-12-20. Every number is in
`../evidence/production-runs-released-code.log.txt`; the gist:

- The two Herdview v2 units now run from a worktree of tag `v0.21.0`, `/home/bom/apps/herdview-v2-v0.21.0`
  (`422ebdfc`, 0 status entries), with `npm ci --ignore-scripts` and a clean `npm run build` (28 s).
  Before the switch the build served on 17475: `/` 200 with the CSP, `/shell.json` `no-cache`, a hashed
  chunk `immutable`. After: `herdview-v2` (pid 1546024) and `herdview-v2-operator` (pid 1546031) active
  from the worktree's `herdview_v2/`, journal 0 error lines, `7475 /` 200 (8 CSP hashes), `7848` the
  password page when asked with cloudflared's headers (200, 2,047 bytes; without them 308 to its origin,
  as `operator.ts:94` says), the public URL 302 to Cloudflare Access as before.
- `herdgate-gate-backup` and `herdgate-gate-push` run from the pinned release `~/apps/herdgate-release/v0.21.0`
  through a new drop-in each (`zz-pinned-release.conf`); the two scripts there are byte-equal to the tag's.
  The backup was started once by hand: `Result: success`, `backup OK: … (5/6 entries, keep 14)`. The push
  job was not (it may notify paired devices); its timer's next run is 04:45.
- `herdgate-frontend.service` is stopped, disabled, and its unit and drop-in moved to
  `~/.config/systemd/user/disabled-2026-12-21/` (not deleted); `list-units` no longer shows it.
- The live checkout was not touched: `gate-data-plane` @ `3f44605e`, 0 status entries, before and after.
- Two mistakes on the way, both caught by a check and corrected within a minute: the first drop-in was
  named so that the existing one still won (`90-` sorts before `pin-node.conf`), and a shell substitution
  stripped one word from the script names (`scripts/backup.mjs`) — that backup run exited 1 before
  touching anything.
- Not changed: the units still run TypeScript sources, now of the released tag; the operator is not in
  the package (ticket 09). Disk: 14G free after the 1.1G worktree.
