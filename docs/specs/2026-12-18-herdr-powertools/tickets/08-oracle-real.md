# 08 — Run the Oracle statements for real

**Status:** ready-for-agent. **Wave:** 3. **Blocked by:** nothing. **Blocks:** nothing.

Spec: [README](../README.md) Q5.

## What

Start an Oracle server in Docker (`gvenzl/oracle-free`, image ~2–3 GB), then run the helper's `TestServers` with
`HERDR_DB_TEST_oracle=1`, `_oracle_service`, `_user`, `_password` so `open()`, `grid()`, `oracleIdentities()`
(`DBMS_UTILITY.GET_TIME`), the catalog queries and `EXPLAIN PLAN FOR` + `DBMS_XPLAN.DISPLAY()` execute for real.

## Acceptance

- [ ] `GOFLAGS=-mod=mod go test ./... -run TestServers` in `packages/database-explorer/helper` runs the `oracle`
      case (not skipped) and passes; any statement that was wrong is fixed here, with the error it gave.
- [ ] The caveat "shape-checked only" leaves `docs/database-explorer.md`, `RECIPE.md` and
      `docs/agents/database-explorer.md` — or stays, with what still was not run.
- [ ] Report §7.2 updated with the run (image tag, time to start, durations).
