# 03 — Oracle as an engine in Database Explorer

**Status:** done. **Wave:** 1. **Blocked by:** 01 (done). **Blocks:** 08.

Spec: [README](../README.md) Q5. Result: report §7.2.

## What

The Go helper (`packages/database-explorer/helper`) speaks to Oracle through pure-Go `go-ora/v2` (no client
install): the connection string, `OFFSET … FETCH NEXT` paging, the catalog queries over `all_*` views, per-type
filter casts (CLOB, dates), `EXPLAIN PLAN FOR` + `DBMS_XPLAN`, and write review against `DBMS_UTILITY.GET_TIME`.
The mod JS gets the engine, its default port 1521 and the service-name hint.

## Acceptance

- [x] `go vet`, `gofmt`, `go test ./...` pass (`TestOracleStatements`, `TestTablesQueryBindsFilter` extended).
- [x] `TestServers` has an `oracle` case behind `HERDR_DB_TEST_oracle` (skips without a server).
- [x] JS: `ENGINES` + `PORTS` exported from `model.js`; 35/35 tests.
- [x] Docs: `docs/database-explorer.md`, `README.md`, `RECIPE.md`, `docs/agents/database-explorer.md` say that the
      Oracle statements were shape-checked only.

## Comments

Helper binary 29.9 MB vs 15.4 MB upstream (+14.5 MB; go-ora is the only added module). No Oracle server on this
machine: `EXPLAIN PLAN`, `DBMS_XPLAN`, `oracleIdentities` never ran for real (ticket 08). If they are wrong, writes
are refused — reads are unaffected.

**Closing commit:** `0de22e00` (`browse.go` +130, `sql.go`, `main.go`, `go.mod`/`go.sum`, tests, mod JS, docs).
