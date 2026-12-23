package main

import (
	"context"
	"database/sql"
	"path/filepath"
	"strings"
	"testing"
)

func TestReadSQLKeepsQuotedTextAndIgnoresOrdinaryComments(t *testing.T) {
	c := Connection{Engine: "sqlite", Database: filepath.Join(t.TempDir(), "quoted.sqlite")}
	db, err := sql.Open("sqlite", c.Database)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := db.Exec("CREATE TABLE fixture (id INTEGER)"); err != nil {
		t.Fatal(err)
	}

	const text = "update; north--south /* literal */"
	sql := "-- report\nSELECT '" + text + "' AS \"delete\" /* column label */; -- end"
	for _, action := range []string{"validate", "run"} {
		r, err := execute(context.Background(), Request{Conn: c, Action: action, SQL: sql})
		if err != nil {
			t.Fatal(action, err)
		}
		if action == "run" && (len(r.Rows) != 1 || r.Columns[0] != "delete" || r.Rows[0][0] != text) {
			t.Fatalf("did not round-trip the query: %+v", r)
		}
	}
	// The function belongs to the read expression, not a REPLACE write.
	const replace = "SELECT REPLACE /* scalar */ ('Moon', 'M', 'N') AS title"
	for _, action := range []string{"validate", "explain", "run", "export-select"} {
		r, err := execute(t.Context(), Request{Conn: c, Action: action, SQL: replace, Folder: t.TempDir()})
		if err != nil || r.Write != "" {
			t.Fatalf("%s scalar function: %+v, %v", action, r, err)
		}
		if action == "run" && (len(r.Rows) != 1 || r.Rows[0][0] != "Noon") {
			t.Fatalf("wrong scalar result: %+v", r)
		}
	}
	for _, sql := range []string{"SELECT 1; SELECT 2", "SELECT 1;;", "-- no statement", "SELECT 'unfinished", "SELECT 1 /* unfinished", "REPLACE INTO fixture VALUES (1)"} {
		if _, err := execute(context.Background(), Request{Conn: c, Action: "run", SQL: sql}); err == nil {
			t.Fatalf("accepted %q", sql)
		}
	}
}

func TestStatementClassificationWithDialectQuoting(t *testing.T) {
	for engine, query := range map[string]string{
		"postgres": "/* outer /* inner */ outer */ SELECT $$update;$$, E'back\\\\slash'",
		"oracle":   "SELECT q'[update; -- this is text]', NQ'!delete!' FROM dual",
		"mysql":    "# report\nSELECT 'update; -- this is text' AS `delete`",
		"mariadb":  "SELECT 'insert; # this is text' AS `update`",
		"sqlite":   "SELECT 'delete' AS [update]",
	} {
		r, err := classify(Request{Conn: Connection{Engine: engine}, SQL: query})
		if err != nil || r.Write != "" {
			t.Errorf("%s read: %+v: %v", engine, r, err)
		}
	}
	for query, want := range map[string]string{
		"UPDATE books SET title='where' /* WHERE id=2 */":             "No WHERE",
		"UPDATE books SET title=(SELECT title FROM other WHERE id=1)": "No WHERE",
		"UPDATE books /* note */ SET title='Sun' WHERE id=1":          "Check the filter",
	} {
		r, err := classify(Request{Conn: Connection{Engine: "sqlite"}, SQL: query})
		if err != nil || !strings.Contains(r.Warning, want) {
			t.Errorf("%q: %+v: %v", query, r, err)
		}
	}
}
