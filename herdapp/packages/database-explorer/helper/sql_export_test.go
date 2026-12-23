package main

import (
	"bufio"
	"context"
	"database/sql/driver"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
	"sync/atomic"
	"testing"

	"modernc.org/sqlite"
)

var exportFunctionSequence atomic.Int64

func TestExportSelectRunsOnceAndPreservesEveryResultColumn(t *testing.T) {
	var calls atomic.Int64
	name := fmt.Sprintf("herdr_export_seen_%d", exportFunctionSequence.Add(1))
	if err := sqlite.RegisterScalarFunction(name, 1, func(_ *sqlite.FunctionContext, args []driver.Value) (driver.Value, error) {
		calls.Add(1)
		return args[0], nil
	}); err != nil {
		t.Fatal(err)
	}
	c, _ := browseFixture(t, "CREATE TABLE witness (id INTEGER)")
	q := Request{Conn: c, Action: "export-select", Format: "jsonl", Folder: t.TempDir(), SQL: fmt.Sprintf(`
		WITH RECURSIVE nums(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM nums WHERE n<111)
		SELECT %s(n) AS id, n+1000 AS id, n+2000 AS id_2, NULL AS absent, '' AS empty, X'FF' AS payload
		FROM nums ORDER BY n; /* ordinary comment */`, name)}
	r := executeBrowse(t, q)
	if r.Message != "Exported 111 rows" || !strings.HasSuffix(r.File, ".jsonl") || calls.Load() != 111 {
		t.Fatalf("expected one read beyond the grid limit, got %+v and %d calls", r, calls.Load())
	}
	file, err := os.Open(r.File)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	scan := bufio.NewScanner(file)
	var row map[string]any
	if !scan.Scan() {
		t.Fatal("empty SQL export", scan.Err())
	}
	if err := json.Unmarshal(scan.Bytes(), &row); err != nil {
		t.Fatal(err)
	}
	if row["id"] != "1" || row["id_3"] != "1001" || row["id_2"] != "2001" || row["absent"] != nil || row["empty"] != "" {
		t.Fatal("duplicate names or scalar values were lost", row)
	}
	if blob, ok := row["payload"].(map[string]any); !ok || blob["encoding"] != "base64" || blob["data"] != "/w==" {
		t.Fatal("SQL export lost binary data", row["payload"])
	}
	count := 1
	for scan.Scan() {
		count++
	}
	if count != 111 || scan.Err() != nil {
		t.Fatal("SQL export was truncated", count, scan.Err())
	}
}

func TestExportSelectRefusesWritesAndOtherStatements(t *testing.T) {
	c, db := browseFixture(t, "CREATE TABLE witness (id INTEGER); INSERT INTO witness VALUES (1)")
	q := Request{Conn: c, Action: "export-select", Folder: t.TempDir()}
	for _, statement := range []string{
		"UPDATE witness SET id = 9", "DELETE FROM witness", "INSERT INTO witness VALUES (2)", "DROP TABLE witness",
		"WITH n AS (SELECT 2 AS id) INSERT INTO witness SELECT id FROM n",
		"WITH n AS (SELECT 1) VALUES(2)", "SELECT 1; SELECT 2", "EXPLAIN SELECT 1",
	} {
		q.SQL = statement
		if r, err := execute(context.Background(), q); err == nil || r.File != "" {
			t.Fatalf("invalid export was accepted: %s, %+v, %v", statement, r, err)
		}
	}
	var id, count int
	if err := db.QueryRow("SELECT min(id),count(*) FROM witness").Scan(&id, &count); err != nil || id != 1 || count != 1 {
		t.Fatal("export wrote to the database", id, count, err)
	}
	if files, err := os.ReadDir(q.Folder); err != nil || len(files) != 0 {
		t.Fatal("invalid export left a file", files, err)
	}
}

func TestCancelledSQLExportPublishesNoFile(t *testing.T) {
	c, _ := browseFixture(t, "CREATE TABLE witness (id INTEGER); INSERT INTO witness VALUES (1),(2)")
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	q := Request{Conn: c, Action: "export-select", Format: "csv", Folder: t.TempDir(), SQL: "SELECT id FROM witness",
		progress: func(p exportProgress) {
			if p.Rows > 0 {
				cancel()
			}
		}}
	if r, err := execute(ctx, q); r.File != "" || !errors.Is(err, context.Canceled) {
		t.Fatalf("canceled SQL export: %+v, %v", r, err)
	}
	if files, err := os.ReadDir(q.Folder); err != nil || len(files) != 0 {
		t.Fatal("cancel left a partial SQL export", files, err)
	}
}
