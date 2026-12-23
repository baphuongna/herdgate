package main

import (
	"bytes"
	"context"
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

func TestProjectedPageDoesNotEvaluateOmittedColumn(t *testing.T) {
	c, _ := browseFixture(t, `CREATE TABLE notes (id INTEGER PRIMARY KEY, title TEXT, rating INT, payload BLOB);
		INSERT INTO notes VALUES (1,'Moon',11,zeroblob(128000)), (2,'Sun',10,zeroblob(128000)), (3,'Land',1,zeroblob(128000));
		CREATE VIEW evaluated AS SELECT id,title,rating,json_extract('invalid json', '$') AS expensive FROM notes;`)
	q := Request{Conn: c, Action: "data", Schema: "main", Table: "evaluated", Columns: []string{"title"},
		Rules: []columnRule{{Column: "rating", Op: "gte", Value: "10"}}, SortBy: &columnSort{Column: "rating", Desc: true}}
	r := executeBrowse(t, q)
	if !reflect.DeepEqual(r.Columns, []string{"title"}) || !reflect.DeepEqual(r.AvailableColumns, []string{"id", "title", "rating", "expensive"}) ||
		!reflect.DeepEqual(r.Rows, [][]any{{"Moon"}, {"Sun"}}) || len(r.RowKeys) != 0 {
		t.Fatalf("projection must not evaluate hidden columns, but must allow hidden typed filters and sort: %+v", r)
	}
	q.Action = "count"
	if n := executeBrowse(t, q).Total; n == nil || *n != 2 {
		t.Fatal("projection changed the filter total", n)
	}
	q.Action, q.Columns = "data", nil
	if _, err := execute(context.Background(), q); err == nil || !strings.Contains(err.Error(), "malformed JSON") {
		t.Fatal("the omitted column should only be evaluated when selected", err)
	}
}

func TestProjectedPageRetainsPrivateKeyForDeferredCell(t *testing.T) {
	c, _ := browseFixture(t, `CREATE TABLE notes (id INTEGER PRIMARY KEY, payload BLOB, title TEXT);
		INSERT INTO notes VALUES (42,zeroblob(68000),'Moon'); CREATE VIEW no_key AS SELECT id,payload,title FROM notes;`)
	q := Request{Conn: c, Action: "data", Schema: "main", Table: "notes", Columns: []string{"payload"}}
	r := executeBrowse(t, q)
	if len(r.Columns) != 1 || len(r.Rows[0]) != 1 || len(r.RowKeys) != 1 || len(r.RowKeys[0]) != 1 || r.RowKeys[0][0].Value != "42" {
		t.Fatalf("hidden key should be available as a locator, never as a visible field: %+v", r)
	}
	q.Action, q.ColumnName, q.RowKey, q.CellToken = "cell", "payload", r.RowKeys[0], r.Rows[0][0].(deferredCell).Token
	if v, ok := executeBrowse(t, q).Cell.(binaryCell); !ok || v.Bytes != 68000 {
		t.Fatal("keyed projected read did not reopen the cell", ok)
	}
	q.Action, q.Table, q.RowKey = "data", "no_key", nil
	r = executeBrowse(t, q)
	if len(r.RowKeys) != 0 {
		t.Fatal("view must not acquire a fake primary key")
	}
	q.Action, q.CellToken = "cell", r.Rows[0][0].(deferredCell).Token
	if v, ok := executeBrowse(t, q).Cell.(binaryCell); !ok || v.Bytes != 68000 {
		t.Fatal("keyless projected read should use the same displayed column order", ok)
	}
}

func TestProjectedExportSavesOnlyRequestedColumns(t *testing.T) {
	c, _ := browseFixture(t, `CREATE TABLE notes (id INTEGER PRIMARY KEY, title TEXT, payload BLOB);
		INSERT INTO notes VALUES(1,'Moon',zeroblob(420000)),(2,'Sun',X'FF');`)
	q := Request{Conn: c, Action: "export-columns", Schema: "main", Table: "notes", Columns: []string{"title"},
		Format: "jsonl", Filtered: true, Rules: []columnRule{{Column: "id", Op: "eq", Value: "2"}}, Folder: t.TempDir()}
	r := executeBrowse(t, q)
	data, err := os.ReadFile(r.File)
	if err != nil || string(data) != "{\"title\":\"Sun\"}\n" {
		t.Fatalf("filtered file should contain only the requested column: %q %v", data, err)
	}
	q.Filtered = false
	r = executeBrowse(t, q)
	data, err = os.ReadFile(r.File)
	if err != nil || strings.Contains(string(data), "payload") || len(strings.Split(strings.TrimSpace(string(data)), "\n")) != 2 {
		t.Fatal("all rows and selected columns must be independent", err)
	}
	for _, columns := range [][]string{nil, {}, {"missing"}, {"title", "title"}} {
		q.Columns = columns
		if _, err = execute(context.Background(), q); err == nil {
			t.Fatalf("invalid export selection %v silently widened the output", columns)
		}
	}
	q.Action, q.Columns = "export-rows", []string{"title"}
	if _, err = execute(context.Background(), q); err == nil {
		t.Fatal("legacy export action must not accept a column projection")
	}
}

func TestSaveCurrentLargeValueIsKeyedAndRaw(t *testing.T) {
	c, db := browseFixture(t, `CREATE TABLE notes (id INTEGER PRIMARY KEY, payload BLOB);
		INSERT INTO notes VALUES(9,zeroblob(1200000));`)
	q := Request{Conn: c, Action: "data", Schema: "main", Table: "notes", Columns: []string{"payload"}}
	r := executeBrowse(t, q)
	if len(r.RowKeys) != 1 || r.Rows[0][0].(deferredCell).Token != "" {
		t.Fatal("a value beyond the preview limit should still have a row key")
	}
	want := bytes.Repeat([]byte{0, 255, 7}, 400000)
	if _, err := db.Exec("INSERT INTO notes VALUES(1,X'AA'); UPDATE notes SET payload=? WHERE id=9", want); err != nil {
		t.Fatal(err)
	}
	q.Action, q.ColumnName, q.RowKey, q.Folder = "save-cell", "payload", r.RowKeys[0], t.TempDir()
	var progress []exportProgress
	q.progress = func(p exportProgress) { progress = append(progress, p) }
	saved := executeBrowse(t, q)
	got, err := os.ReadFile(saved.File)
	if err != nil || filepath.Ext(saved.File) != ".bin" || !bytes.Equal(got, want) {
		t.Fatal("file must contain the current, raw bytes of the keyed cell", len(got), err)
	}
	if last := progress[len(progress)-1]; last.Rows != 1 || last.Bytes != len(want) {
		t.Fatal("wrong file progress", last)
	}
	q.RowKey = nil
	if _, err := execute(context.Background(), q); err == nil || !strings.Contains(err.Error(), "primary key") {
		t.Fatal("save must reject positional fallback", err)
	}
	q.RowKey, q.Folder = r.RowKeys[0], t.TempDir()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	q.progress = func(exportProgress) { cancel() }
	if r, err := execute(ctx, q); r.File != "" || !errors.Is(err, context.Canceled) {
		t.Fatal("canceled transfer should not publish a file", r, err)
	}
	if files, err := os.ReadDir(q.Folder); err != nil || len(files) != 0 {
		t.Fatal("normal cancellation should remove partial files", files, err)
	}
}

func TestSaveCurrentTextValue(t *testing.T) {
	c, _ := browseFixture(t, `CREATE TABLE notes (id INTEGER PRIMARY KEY, note TEXT);
		INSERT INTO notes VALUES(4,replace(hex(zeroblob(35000)),'0','x'));`)
	q := Request{Conn: c, Action: "data", Schema: "main", Table: "notes", Columns: []string{"note"}}
	r := executeBrowse(t, q)
	q.Action, q.ColumnName, q.RowKey, q.Folder = "save-cell", "note", r.RowKeys[0], t.TempDir()
	saved := executeBrowse(t, q)
	got, err := os.ReadFile(saved.File)
	if err != nil || filepath.Ext(saved.File) != ".txt" || string(got) != strings.Repeat("x", 70000) {
		t.Fatal("save text must not wrap or encode the value", err)
	}
}
