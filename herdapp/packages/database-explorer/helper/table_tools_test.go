package main

import (
	"bufio"
	"context"
	"database/sql"
	"encoding/csv"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestFilteredExportIgnoresPagingAndPreservesNullAndBinary(t *testing.T) {
	c, _ := browseFixture(t, `CREATE TABLE books(id INTEGER PRIMARY KEY, title TEXT, note TEXT, cover BLOB);
		INSERT INTO books VALUES (1,'Moon',NULL,X'FF'),(2,'Moon','',X'00'),(3,'Sun','else',NULL),(4,'Moon',NULL,NULL);`)
	q := Request{Conn: c, Schema: "main", Table: "books", Action: "export-rows", Filtered: true,
		Filter: "Moon", Rules: []columnRule{{Column: "id", Op: "lte", Value: "3"}}, Page: 10, Folder: t.TempDir()}
	for _, format := range []string{"csv", "jsonl"} {
		q.Format = format
		var counts []exportProgress
		q.progress = func(state exportProgress) { counts = append(counts, state) }
		r := executeBrowse(t, q)
		if r.Message != "Exported 2 rows" || filepath.Ext(r.File) != "."+format {
			t.Fatal("wrong scope or format", r)
		}
		file, err := os.Open(r.File)
		if err != nil {
			t.Fatal(err)
		}
		defer file.Close()
		st, err := file.Stat()
		if err != nil || len(counts) < 2 || counts[0].Rows != 1 || counts[len(counts)-1] != (exportProgress{Rows: 2, Bytes: int(st.Size())}) {
			t.Fatal("export must report intermediate and final counts", counts, err)
		}
		if format == "csv" {
			rows, err := csv.NewReader(file).ReadAll()
			if err != nil || len(rows) != 3 || rows[1][0] != "1" || rows[2][0] != "2" || rows[1][3] != "base64:/w==" {
				t.Fatal("filtered CSV", rows, err)
			}
			continue
		}
		got := make(map[string]map[string]any)
		scan := bufio.NewScanner(file)
		for scan.Scan() {
			var row map[string]any
			if err := json.Unmarshal(scan.Bytes(), &row); err != nil {
				t.Fatal(err)
			}
			got[row["id"].(string)] = row
		}
		if scan.Err() != nil || len(got) != 2 || got["1"]["note"] != nil || got["2"]["note"] != "" {
			t.Fatal("JSON Lines must distinguish NULL and empty text", got, scan.Err())
		}
		if b, ok := got["1"]["cover"].(map[string]any); !ok || b["encoding"] != "base64" || b["data"] != "/w==" {
			t.Fatal("JSON Lines must preserve binary data", got["1"]["cover"])
		}
	}
}

func TestCanceledExportPublishesNoFile(t *testing.T) {
	c, _ := browseFixture(t, `CREATE TABLE books(id INTEGER); INSERT INTO books VALUES (1),(2),(3)`)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	q := Request{Conn: c, Schema: "main", Table: "books", Action: "export-rows", Format: "jsonl", Folder: t.TempDir(),
		progress: func(p exportProgress) {
			if p.Rows > 0 {
				cancel()
			}
		}}
	r, err := execute(ctx, q)
	if !errors.Is(err, context.Canceled) || r.File != "" {
		t.Fatal("cancel should interrupt export", r, err)
	}
	files, err := os.ReadDir(q.Folder)
	if err != nil || len(files) != 0 {
		t.Fatal("cancel must not leave CSV, JSONL or .part files", files, err)
	}
}

func TestWholeTableExportAndDefinition(t *testing.T) {
	c := Connection{Engine: "sqlite", Database: filepath.Join(t.TempDir(), "test.db")}
	db, err := sql.Open("sqlite", c.Database)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	const table = `sample "books"`
	if _, err = db.Exec(`CREATE TABLE "sample ""books""" (id INTEGER PRIMARY KEY, note TEXT, derived INT AS (id + 10), payload BLOB);
		WITH RECURSIVE nums(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM nums WHERE n < 116)
		INSERT INTO "sample ""books""" (id, note, payload) SELECT n, ' =formula', CASE WHEN n=1 THEN zeroblob(420000) ELSE X'FF' END FROM nums;`); err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	q := Request{Conn: c, Schema: "main", Table: table, Action: "ddl"}
	definition, err := execute(ctx, q)
	if err != nil || !strings.Contains(definition.Text, `"sample ""books"""`) || !strings.Contains(definition.Text, "derived INT AS (id + 10)") {
		t.Fatalf("definition lost catalog SQL: %q (%v)", definition.Text, err)
	}
	q.Action, q.Folder, q.Filter, q.Page = "export", t.TempDir(), "not present", 1
	prior := filepath.Join(q.Folder, "herdr-db-export-existing.csv")
	if err = os.WriteFile(prior, []byte("unchanged"), 0600); err != nil {
		t.Fatal(err)
	}
	r, err := execute(ctx, q)
	if err != nil {
		t.Fatal(err)
	}
	if filepath.Dir(r.File) != q.Folder || r.File == prior || r.Message != "Exported 116 rows" {
		t.Fatalf("export did not span the whole table: %+v", r)
	}
	file, err := os.Open(r.File)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	rows, err := csv.NewReader(file).ReadAll()
	if err != nil || len(rows) != 117 || strings.Join(rows[0], ",") != "id,note,derived,payload" {
		t.Fatalf("invalid exported CSV (%d rows): %v", len(rows), err)
	}
	for _, row := range rows[1:] {
		if row[0] == "1" && (row[1] != "' =formula" || row[2] != "11" || row[3] != "base64:"+strings.Repeat("A", 560000)) {
			t.Fatal("export changed the generated column, formula escape or binary value")
		}
	}
	if previous, err := os.ReadFile(prior); err != nil || string(previous) != "unchanged" {
		t.Fatal("export replaced existing file", err)
	}
	files, err := os.ReadDir(q.Folder)
	if err != nil || len(files) != 2 {
		t.Fatal("leftover export files", files, err)
	}
	q.Action, q.Schema = "suggest", ""
	if r, err = execute(ctx, q); err != nil || strings.Join(r.Columns, ",") != "id,note,derived,payload" {
		t.Fatal("schema names for completion", r.Columns, err)
	}
}
