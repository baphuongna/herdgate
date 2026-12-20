# 01 — Production runs released code, not the working checkout

**Status:** ready-for-agent
**Wave:** 0
**Blocked by:** —
**Blocks:** —

On the owner's word of 2026-12-20 ("chạy toàn bộ findings"). Numbers: `../README.md`, `../evidence/measurements.log.txt`.

- [ ] A worktree of tag `v0.21.0` under `~/apps/`, with `npm --prefix herdview_v2 ci --ignore-scripts` and a
      clean `npm run build` (no `.next` carried over), is the code the two Herdview v2 units run.
- [ ] Before the switch: that build serves on a temporary port — `/` 200 with the CSP hashes,
      `/shell.json` `no-cache`, a hashed chunk `immutable`.
- [ ] The switch: `herdview-v2.service` and `herdview-v2-operator.service` point at the worktree;
      `daemon-reload`, restart; the journal shows no error; `127.0.0.1:7475` is 200, `127.0.0.1:7848`
      answers the password page, the public URL answers 302 to it.
- [ ] `herdgate-gate-backup.service` and `herdgate-gate-push.service` run `scripts/gate-backup.mjs` and
      `scripts/gate-push.mjs` from the pinned release `~/apps/herdgate-release/v0.21.0/`, which ships them.
- [ ] `herdgate-frontend.service` (a command removed on 2026-12-01) is stopped and disabled; its unit file
      is moved aside, not deleted.
- [ ] The live checkout is not touched: same HEAD, 0 status entries.
- [ ] Evidence of before and after in `../evidence/`.
