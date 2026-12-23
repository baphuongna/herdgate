package main

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
)

func TestServerQueryParameters(t *testing.T) {
	for _, engine := range []string{"postgres", "mysql", "mariadb", "oracle"} {
		t.Run(engine, func(t *testing.T) {
			port, _ := strconv.Atoi(os.Getenv("HERDR_DB_TEST_" + engine))
			if port == 0 {
				t.Skip("no disposable server")
			}
			c := Connection{Engine: engine, Port: port, Database: "books", User: "root"}
			text := "SELECT ? AS label, '?' AS literal, CAST(? AS SIGNED) AS n, ? AS missing /* ? */"
			labels := "?1,?2,?3"
			args := []queryBinding{{Kind: "text", Value: "O'Reilly; Québec"}, {Kind: "integer", Value: "7"}, {Kind: "null"}}
			wantLiteral := "?"
			switch engine {
			case "postgres":
				c.User = "postgres"
				text = "SELECT $2::text AS label, $$ $4 $$ AS literal, $1::integer AS n, $3::text AS missing, $2::text AS repeated"
				labels, wantLiteral = "$1,$2,$3", " $4 "
				args[0], args[1] = args[1], args[0]
			case "oracle":
				c = oracleFixture(t)
				text = "SELECT CAST(:Title AS VARCHAR2(64)), q'[not :another or '' ]', CAST(:N AS NUMBER), CAST(:missing AS VARCHAR2(64)), CAST(:TITLE AS VARCHAR2(64)) FROM dual"
				labels, wantLiteral = ":title,:n,:missing", "not :another or '' "
			}
			q := Request{Conn: c, Action: "run", SQL: text}
			r, err := execute(t.Context(), q)
			if err != nil || strings.Join(r.Parameters, ",") != labels || r.Rows != nil {
				t.Fatalf("parameter list for %s: %+v, %v", text, r, err)
			}
			q.Action, q.Bindings = "run-bound", args
			r, err = execute(t.Context(), q)
			if err != nil || len(r.Rows) != 1 || len(r.Rows[0]) < 4 || r.Rows[0][0] != "O'Reilly; Québec" || r.Rows[0][1] != wantLiteral || r.Rows[0][2] != "7" || r.Rows[0][3] != nil {
				t.Fatalf("bound result: %+v, %v", r, err)
			}
			if len(r.Rows[0]) == 5 && r.Rows[0][4] != r.Rows[0][0] {
				t.Fatal("repeated parameter returned a different value", r.Rows)
			}
			q.Action, q.Folder, q.Format = "export-select-bound", t.TempDir(), "jsonl"
			if r, err := execute(t.Context(), q); err != nil || r.File == "" || r.Message != "Exported 1 rows" {
				t.Fatalf("bound export: %+v, %v", r, err)
			}
			q.Action, q.Bindings, q.SQL = "run", nil, "SELECT REPLACE('Moon', 'M', 'N')"
			if engine == "oracle" {
				q.SQL += " FROM dual"
			}
			if r, err := execute(t.Context(), q); err != nil || fmt.Sprint(r.Rows) != "[[Noon]]" {
				t.Fatalf("scalar REPLACE: %+v, %v", r, err)
			}
		})
	}
}

func TestSQLiteQueryParameters(t *testing.T) {
	c := Connection{Engine: "sqlite", Database: filepath.Join(t.TempDir(), "bound.sqlite")}
	db, err := sql.Open("sqlite", c.Database)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := db.Exec("CREATE TABLE books(id INTEGER PRIMARY KEY, title TEXT); INSERT INTO books VALUES (1, 'Moon')"); err != nil {
		t.Fatal(err)
	}
	q := Request{Conn: c, SQL: "WITH chosen AS (SELECT title FROM books WHERE id=?) SELECT title, '?' AS literal, ? AS empty, ? AS missing FROM chosen /* ? */"}
	for _, action := range []string{"run", "describe-select"} {
		q.Action = action
		r, err := execute(t.Context(), q)
		if err != nil || strings.Join(r.Parameters, ",") != "?1,?2,?3" || r.Rows != nil || r.Token != "" {
			t.Fatalf("%s should list parameters without running: %+v, %v", action, r, err)
		}
	}
	q.Action = "validate"
	if r, err := execute(t.Context(), q); err != nil || !strings.Contains(r.Message, "parameter") {
		t.Fatalf("validate: %+v, %v", r, err)
	}
	q.Action = "run-bound"
	q.Bindings = []queryBinding{{Kind: "integer", Value: "1"}, {Kind: "text"}, {Kind: "null"}}
	r, err := execute(t.Context(), q)
	if err != nil || len(r.Rows) != 1 || r.Rows[0][0] != "Moon" || r.Rows[0][1] != "?" || r.Rows[0][2] != "" || r.Rows[0][3] != nil {
		t.Fatalf("bound grid: %+v, %v", r, err)
	}
	q.Action, q.Folder, q.Format = "export-select-bound", t.TempDir(), "jsonl"
	r, err = execute(t.Context(), q)
	if err != nil || r.File == "" {
		t.Fatalf("bound export: %+v, %v", r, err)
	}
	data, err := os.ReadFile(r.File)
	if err != nil || !strings.Contains(string(data), `"empty":""`) || !strings.Contains(string(data), `"missing":null`) || !strings.Contains(string(data), `"title":"Moon"`) {
		t.Fatalf("bound file %q: %v", data, err)
	}
	q.Action, q.SQL, q.Bindings = "run-bound", "SELECT ?, ?", []queryBinding{{Kind: "text", Value: "O'Reilly; Québec"}, {Kind: "integer", Value: "9007199254740993"}}
	r, err = execute(t.Context(), q)
	if err != nil || len(r.Rows) != 1 || r.Rows[0][0] != "O'Reilly; Québec" || r.Rows[0][1] != "9007199254740993" {
		t.Fatalf("bound values did not round trip: %+v, %v", r, err)
	}

	for _, tc := range []struct {
		action, text string
		args         []queryBinding
	}{
		{"run-bound", "SELECT ?", nil},
		{"run-bound", "SELECT ?", []queryBinding{{Kind: "integer", Value: "99999999999999999999999"}}},
		{"run-bound", "SELECT ?1, ?", q.Bindings},
		{"run-bound", "SELECT :name", q.Bindings[:1]},
		{"run-bound", "SELECT ?; SELECT 1", q.Bindings[:1]},
		{"run-bound", "UPDATE books SET title=?", q.Bindings[:1]},
		{"export-select-bound", "DELETE FROM books WHERE id=?", q.Bindings[:1]},
		{"run", "UPDATE books SET title=?", nil},
		{"apply", "UPDATE books SET title=?", q.Bindings[:1]},
	} {
		if r, err := execute(t.Context(), Request{Conn: c, Action: tc.action, SQL: tc.text, Bindings: tc.args, Folder: q.Folder}); err == nil || r.Token != "" || r.File != "" {
			t.Errorf("invalid %s %q: %+v, %v", tc.action, tc.text, r, err)
		}
	}
	var title string
	if err := db.QueryRow("SELECT title FROM books").Scan(&title); err != nil || title != "Moon" {
		t.Fatalf("parameter validation changed the database: title=%q, %v", title, err)
	}
}
