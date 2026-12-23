package main

import (
	"context"
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func browseFixture(t *testing.T, setup string) (Connection, *sql.DB) {
	t.Helper()
	c := Connection{Engine: "sqlite", Database: filepath.Join(t.TempDir(), "books.db")}
	db, err := sql.Open("sqlite", c.Database)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	if _, err := db.Exec(setup); err != nil {
		t.Fatal(err)
	}
	return c, db
}

func executeBrowse(t *testing.T, q Request) Result {
	t.Helper()
	r, err := execute(context.Background(), q)
	if err != nil {
		t.Fatalf("%s: %v", q.Action, err)
	}
	return r
}

func TestNamedSortSurvivesColumnReordering(t *testing.T) {
	c, db := browseFixture(t, `CREATE TABLE books (id INTEGER PRIMARY KEY, title TEXT, rating INTEGER);
		INSERT INTO books VALUES (10,'Z',1),(20,'A',9)`)
	q := Request{Conn: c, Action: "data", Schema: "main", Table: "books", SortBy: &columnSort{Column: "title"}}
	assertSorted := func() {
		t.Helper()
		r := executeBrowse(t, q)
		if r.SortCleared || len(r.Rows) != 2 || r.Rows[0][0] != "20" {
			t.Fatalf("expected ascending title sort: %v", r.Rows)
		}
	}
	assertSorted()
	if _, err := db.Exec(`ALTER TABLE books RENAME TO original; CREATE TABLE books(id INTEGER PRIMARY KEY, rating INTEGER, title TEXT);
		INSERT INTO books SELECT id,rating,title FROM original`); err != nil {
		t.Fatal(err)
	}
	assertSorted()
	if _, err := db.Exec("ALTER TABLE books DROP COLUMN title"); err != nil {
		t.Fatal(err)
	}
	if r := executeBrowse(t, q); !r.SortCleared || len(r.Rows) != 2 || r.Rows[0][0] != "10" {
		t.Fatalf("removing the sort column should restore primary key order: %+v", r)
	}
}

func TestColumnRulesSharePageCountAndLiteralMatching(t *testing.T) {
	c, _ := browseFixture(t, `CREATE TABLE books(id INTEGER PRIMARY KEY,"odd ""title" TEXT, rating INTEGER, published DATE, note TEXT);
		INSERT INTO books VALUES (1,'Moon 50%_!',10,'2025-02-03',NULL), (2,'Moon 50x_!',11,'2025-02-03',NULL),
		(3,'Moon 50%_!',2,'2025-02-03',NULL), (4,'Sun 50%_!',14,'2025-02-03',NULL),
		(5,'Moon 50%_!',10,'2024-02-03',NULL), (6,'Moon 50%_!',10,'2025-02-03','present')`)
	q := Request{Conn: c, Action: "data", Schema: "main", Table: "books", Filter: "Moon", Rules: []columnRule{
		{Column: `odd "title`, Op: "contains", Value: "50%_!"},
		{Column: "rating", Op: "gte", Value: "9"},
		{Column: "published", Op: "gte", Value: "2025-01-01"},
		{Column: "note", Op: "null"},
	}}
	if r := executeBrowse(t, q); len(r.Rows) != 1 || r.Rows[0][0] != "1" || fmt.Sprint(r.ColumnKinds) != "[integer text integer date text]" {
		t.Fatalf("typed filters did not return the expected row: %+v", r)
	}
	q.Action = "count"
	if n := executeBrowse(t, q).Total; n == nil || *n != 1 {
		t.Fatal("count must match the filtered page", n)
	}
	q.Rules[1].Value = "not a number"
	if _, err := execute(context.Background(), q); err == nil || !strings.Contains(err.Error(), "whole number") {
		t.Fatal("invalid numeric input accepted", err)
	}
	q.Rules = []columnRule{{Column: "missing", Op: "eq", Value: "x"}}
	if _, err := execute(context.Background(), q); err == nil || !strings.Contains(err.Error(), "no longer exists") {
		t.Fatal("unknown column accepted", err)
	}
}

func TestSQLiteTimestampCellKeepsItsExactStoredText(t *testing.T) {
	c, _ := browseFixture(t, `CREATE TABLE event(id INTEGER PRIMARY KEY, at DATETIME);
		INSERT INTO event VALUES (1,'2025-01-02 10:00:00'),(2,'2025-01-02T10:00:00'),
		(3,'2025-01-02T10:00:00.005'),(4,'2025-01-02T11:00:00'),(5,'2025-01-02')`)
	q := Request{Conn: c, Action: "data", Schema: "main", Table: "event", SortBy: &columnSort{Column: "at"}}
	r := executeBrowse(t, q)
	var chosen string
	for _, row := range r.Rows {
		if row[0] == "2" {
			chosen, _ = row[1].(string)
		}
	}
	if chosen != "2025-01-02T10:00:00" || r.ColumnKinds[1] != "datetime" || r.Types[1] != "DATETIME" {
		t.Fatalf("the stored text or its declared type was lost: %q, %v, %v", chosen, r.ColumnKinds, r.Types)
	}
	q.Rules = []columnRule{{Column: "at", Op: "stored-eq", Value: chosen}}
	if r := executeBrowse(t, q); len(r.Rows) != 1 || r.Rows[0][0] != "2" {
		t.Fatalf("the cell's rule must match its own representation: %v", r.Rows)
	}
	q.Rules = []columnRule{{Column: "at", Op: "gte", Value: "2025-01-02 10:00:00"}, {Column: "at", Op: "lte", Value: "2025-01-02T10:00:00"}}
	if r := executeBrowse(t, q); len(r.Rows) != 3 || r.Rows[0][0] != "1" {
		t.Fatalf("manual range should match both separators at second precision: %v", r.Rows)
	}
}

// Reuse the test server fixtures across drivers. A decimal, a date and a text
// rule also verify that the three numbered Oracle/Postgres binds stay aligned.
func testServerKeyedBrowse(t *testing.T, db *sql.DB, c Connection, schema string) {
	t.Helper()
	typ, payload, date := "TEXT", "REPEAT('x', 68000)", "'2025-04-05'"
	table, id, code, score, published, field := "hg_keyed_cells", "id", "code", "score", "published", "payload"
	switch c.Engine {
	case "mysql", "mariadb":
		typ = "MEDIUMTEXT"
	case "oracle":
		typ, date = "CLOB", "DATE '2025-04-05'"
		payload = "TO_CLOB(RPAD('x', 4000, 'x'))" + strings.Repeat(" || RPAD('x', 4000, 'x')", 16)
		table, id, code, score, published, field = "HG_KEYED_CELLS", "ID", "CODE", "SCORE", "PUBLISHED", "PAYLOAD"
	}
	if _, err := db.Exec("CREATE TABLE hg_keyed_cells (id INTEGER, code VARCHAR(20), score DECIMAL(10,2), published DATE, payload " + typ + ", PRIMARY KEY (id, code))"); err != nil {
		t.Fatal(err)
	}
	defer db.Exec("DROP TABLE hg_keyed_cells")
	if _, err := db.Exec("INSERT INTO hg_keyed_cells VALUES(10, 'Moon', 9.25, " + date + ", " + payload + ")"); err != nil {
		t.Fatal(err)
	}
	q := Request{Conn: c, Action: "data", Schema: schema, Table: table, Columns: []string{field}, SortBy: &columnSort{Column: id}, Rules: []columnRule{
		{Column: code, Op: "contains", Value: "oo"}, {Column: score, Op: "gte", Value: "9.2"}, {Column: published, Op: "gte", Value: "2025-04-04"},
	}}
	r := executeBrowse(t, q)
	if len(r.Columns) != 1 || len(r.Rows) != 1 || len(r.RowKeys) != 1 || len(r.RowKeys[0]) != 2 {
		t.Fatalf("missing rule match or driver composite key: rows=%d, keys=%v", len(r.Rows), r.RowKeys)
	}
	v, ok := r.Rows[0][0].(deferredCell)
	if !ok || v.Token == "" {
		t.Fatal("server value was not deferred")
	}
	q.Action = "count"
	if total := executeBrowse(t, q).Total; total == nil || *total != 1 {
		t.Fatal("count disagreed with the server page")
	}
	if _, err := db.Exec("INSERT INTO hg_keyed_cells VALUES(1, 'Moon', 9.25, " + date + ", 'not the original')"); err != nil {
		t.Fatal(err)
	}
	q.Action, q.ColumnName, q.RowKey, q.CellToken = "cell", field, r.RowKeys[0], v.Token
	if r := executeBrowse(t, q); r.Cell != strings.Repeat("x", 68000) {
		t.Fatalf("wrong server cell after the row moved (%T)", r.Cell)
	}
	q.Action, q.Folder = "save-cell", t.TempDir()
	saved := executeBrowse(t, q)
	if data, err := os.ReadFile(saved.File); err != nil || filepath.Ext(saved.File) != ".txt" || string(data) != strings.Repeat("x", 68000) {
		t.Fatalf("save of the current keyed value: %v", err)
	}
	q.Action, q.Columns, q.Format, q.Filtered = "export-columns", []string{code}, "jsonl", true
	exported := executeBrowse(t, q)
	if data, err := os.ReadFile(exported.File); err != nil || strings.TrimSpace(string(data)) != fmt.Sprintf("{%q:\"Moon\"}\n{%q:\"Moon\"}", code, code) {
		t.Fatalf("export should only include the selected text column: %.120s %v", data, err)
	}
}

func TestKeyedCellSurvivesAPageShiftButNotAChangedValue(t *testing.T) {
	c, db := browseFixture(t, `CREATE TABLE books (shop TEXT, id INTEGER, payload BLOB, PRIMARY KEY(shop,id));
		INSERT INTO books VALUES ('X',2,zeroblob(68000)), ('X',NULL,zeroblob(68002));
		CREATE VIEW only_payload AS SELECT payload FROM books;`)
	q := Request{Conn: c, Action: "data", Schema: "main", Table: "books", SortBy: &columnSort{Column: "id", Desc: true}, Rules: []columnRule{{Column: "shop", Op: "eq", Value: "X"}}}
	r := executeBrowse(t, q)
	if len(r.Rows) != 2 || len(r.RowKeys) != 2 || len(r.RowKeys[0]) != 2 || r.RowKeys[1] != nil {
		t.Fatalf("only the non-null composite key should be usable: %+v", r.RowKeys)
	}
	if _, err := db.Exec("INSERT INTO books VALUES ('X',3,zeroblob(68001))"); err != nil {
		t.Fatal(err)
	}
	q.Action, q.ColumnName, q.CellToken, q.RowKey = "cell", "payload", r.Rows[0][2].(deferredCell).Token, r.RowKeys[0]
	got, ok := executeBrowse(t, q).Cell.(binaryCell)
	if !ok || got.Bytes != 68000 {
		t.Fatal("did not locate the original row by its composite key", ok)
	}
	q.RowKey = nil
	if _, err := execute(context.Background(), q); err == nil || !strings.Contains(err.Error(), "refresh") {
		t.Fatal("offset fallback should detect the moved row", err)
	}
	q.RowKey = r.RowKeys[0]
	if _, err := db.Exec("UPDATE books SET payload = X'FF' WHERE shop = 'X' AND id = 2"); err != nil {
		t.Fatal(err)
	}
	if _, err := execute(context.Background(), q); err == nil || !strings.Contains(err.Error(), "refresh") {
		t.Fatal("changed value accepted even though its key matched", err)
	}
	q.Action, q.Table, q.RowKey, q.Rules, q.SortBy = "data", "only_payload", nil, nil, nil
	if r := executeBrowse(t, q); len(r.RowKeys) != 0 {
		t.Fatal("view without a key should fall back to offset", r.RowKeys)
	}
}
