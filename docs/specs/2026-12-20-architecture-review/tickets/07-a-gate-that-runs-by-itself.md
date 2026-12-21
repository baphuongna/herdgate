# 07 — A gate that runs without being asked

**Status:** done
**Wave:** 1
**Blocked by:** —
**Blocks:** —

There is no CI configuration and no git hook; the gates (cold typecheck, 1,121 + 1,996 tests, mutants,
the browser suites) run when a worker runs them, which is why the "cold typecheck" and "clean build"
laws exist as habits.

- [x] `.github/workflows/ci.yml`: on push and pull request, at the root `npm ci --ignore-scripts`,
      `npm run check`, `npm test`; under `herdview_v2` `npm ci --ignore-scripts`, `typecheck`, `test`.
- [x] `.githooks/pre-push` runs the same root gate for the refs being pushed; `git config core.hooksPath
      .githooks` turns it on (README says so, under "Before you push").
- [x] The hook is measured: how long it takes on this machine is written here.

## Closing — 2026-12-21

Commit `4b00645c`.

- `.github/workflows/ci.yml`: on push and pull request, root `npm ci --ignore-scripts`, `npm run check`,
  `npm test`; under `herdview_v2` `npm ci --ignore-scripts`, `typecheck`, `test`. Not run yet — it first
  runs on the push the owner allows.
- `.githooks/pre-push`: the same root gate for the refs being pushed, plus `herdview_v2` typecheck and
  test when its tree is in the pushed range; `git config core.hooksPath .githooks` turns it on (README,
  "Before you push"); `HERDGATE_SKIP_HOOK=1` or `--no-verify` skips one push.
- Measured on this machine, on the branch tip, for a new branch ref (root gate only — the branch does not
  touch `herdview_v2/`): check 8 s, npm test 680 s — the gate passed in 688 s (11.5 min); 1,138 tests, 1,120 pass, 0 fail, 18 skipped (each skip names the environment it needs: TEST_HERDR_BIN / TEST_PI_BIN, or a built herdview_v2/).

## Comments — 2026-12-21, the first real runs

- CI's first run (50701639875, the branch's first push, tip `85597fca`): the `herdview-v2` job failed in
  `herdview_v2/test/device-store.test.ts` — two tests read `lines[0]` after `writeFileSync` had made their
  fixture group-readable under umask 0002 (this machine, and the runner); fixed in `65a91fbe` (the fixtures
  are written with mode 0600; 7 / 7 under umask 0002, 0022 and 0077). The `root` job passed 1,105 tests in 6
  minutes and then printed nothing for 54 minutes, until the job's budget cancelled it.
  `99c15f84` gave CI's tests a default timeout of 5 minutes; run 50710569995 then ended and showed the cause —
  not a hang, or not known to be one: the two long files, `test/agents-plugin.test.ts` (652 s alone on the
  workstation; it starts real Pi processes) and `test/web-pairing.test.ts`, were cancelled at 300 s, their
  tests' results hidden with them (1,116 reported: 1,091 pass, 0 fail, 2 cancelled). `e48da9bb` gives the job
  two hours and a file fifty minutes; the run after it measures how long the two take on a runner.
  The `herdview-v2` job had a second cause, found in its log: `test/cloud-gateway.test.ts` and
  `test/fs-old-adapter.test.ts` import the root's `src/cloud/gateway.ts`, and the job installed only
  `herdview_v2`'s dependencies — both files failed whole with `ERR_MODULE_NOT_FOUND: Cannot find package 'ws'`.
  `13d68062` makes that job install the root's too.
- The hook, on a real push (`65a91fbe`, 803 s): it ran and refused — 15 red, every one a test that builds its
  own git repository. Cause: I had turned it on for that one push with `git -c core.hooksPath=.githooks`, and
  a `-c` reaches every git under the suite through `GIT_CONFIG_PARAMETERS`, so those temporary repositories
  got this repo's hook — an artifact of how I invoked it, not of the tree (the same tree: 1,120 pass, 0 fail
  by hand). In a clone where `core.hooksPath` is set in the config nothing propagates. This repo's linked
  worktrees share one config with the live checkout, so the hook is off in mine; there the gate runs by hand,
  the same commands, logged — as before the push of `99c15f84` (at `9d910281`).
