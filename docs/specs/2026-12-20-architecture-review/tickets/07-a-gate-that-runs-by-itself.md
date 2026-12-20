# 07 — A gate that runs without being asked

**Status:** ready-for-agent
**Wave:** 1
**Blocked by:** —
**Blocks:** —

There is no CI configuration and no git hook; the gates (cold typecheck, 1,121 + 1,996 tests, mutants,
the browser suites) run when a worker runs them, which is why the "cold typecheck" and "clean build"
laws exist as habits.

- [ ] `.github/workflows/ci.yml`: on push and pull request, at the root `npm ci --ignore-scripts`,
      `npm run check`, `npm test`; under `herdview_v2` `npm ci --ignore-scripts`, `typecheck`, `test`.
- [ ] `.githooks/pre-push` runs the same root gate for the refs being pushed; `git config core.hooksPath
      .githooks` turns it on (README says so, under "Before you push").
- [ ] The hook is measured: how long it takes on this machine is written here.
