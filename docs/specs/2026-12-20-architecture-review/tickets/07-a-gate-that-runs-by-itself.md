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
