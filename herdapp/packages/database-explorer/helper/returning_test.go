package main

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestSQLiteReturning(t *testing.T) {
	c := Connection{Engine: "sqlite", Database: filepath.Join(t.TempDir(), "returning.db")}
	if err := os.WriteFile(c.Database, nil, 0600); err != nil {
		t.Fatal(err)
	}
	db, err := c.open(true)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	for _, text := range []string{
		`CREATE TABLE items (id INTEGER PRIMARY KEY, n INTEGER NOT NULL)`,
		`CREATE TABLE changes (id INTEGER)`,
		`CREATE TRIGGER log_change AFTER UPDATE ON items BEGIN INSERT INTO changes VALUES (new.id); END`,
		`WITH RECURSIVE ids(x) AS (VALUES (1) UNION ALL SELECT x+1 FROM ids WHERE x<111) INSERT INTO items SELECT x,0 FROM ids`,
		`CREATE TABLE children (id INTEGER REFERENCES items(id) DEFERRABLE INITIALLY DEFERRED)`,
		`INSERT INTO children VALUES (1)`,
	} {
		if _, err := db.Exec(text); err != nil {
			t.Fatal(err)
		}
	}
	call := func(q Request) Result {
		t.Helper()
		r, err := execute(context.Background(), q)
		if err != nil {
			t.Fatalf("%s %q: %v", q.Action, q.SQL, err)
		}
		return r
	}
	verify := func(s string, want int) {
		t.Helper()
		var n int
		if err := db.QueryRow(s).Scan(&n); err != nil || n != want {
			t.Fatalf("%s = %d, %v; want %d", s, n, err, want)
		}
	}
	q := Request{Conn: c, SQL: "UPDATE items SET n=n+1 WHERE id>0 /* returning ignored */ RETURNING id,n"}
	q.Action = "validate"
	call(q)
	q.Action = "run"
	preview := call(q)
	if preview.Write != "UPDATE" || preview.Token == "" || len(preview.Rows) != 0 || !strings.HasPrefix(preview.Warning, "Check the filter") {
		t.Fatalf("review: %+v", preview)
	}
	verify("SELECT count(*) FROM changes", 0)
	q.Action = "apply"
	if _, err := execute(context.Background(), q); err == nil {
		t.Fatal("unconfirmed write")
	}
	q.Confirm = preview.Token
	if r := call(q); !r.More || len(r.Rows) != 100 || r.Rows[0][1] != "1" || !strings.Contains(r.Message, "111 affected") {
		t.Fatalf("returning preview: %d rows, more=%t, %s", len(r.Rows), r.More, r.Message)
	}
	verify("SELECT count(*) FROM changes", 111)
	verify("SELECT sum(n) FROM items", 111)

	for _, tc := range []struct {
		text string
		n    int
		more bool
	}{
		{"DELETE FROM items WHERE id=-1 RETURNING n", 0, false},
		{"INSERT INTO items VALUES (112,1) RETURNING hex(zeroblob(1024*1024))", 1, true},
	} {
		q.SQL, q.Action = tc.text, "run"
		q.Confirm = call(q).Token
		q.Action = "apply"
		if r := call(q); r.More != tc.more || len(r.Columns) != 1 || len(r.Rows) != 0 || !strings.Contains(r.Message, fmt.Sprintf("%d affected", tc.n)) {
			t.Fatalf("%s: %+v", q.SQL, r)
		}
	}
	verify("SELECT count(*) FROM items WHERE id=112", 1)

	q.SQL, q.Action = "DELETE FROM items WHERE id=1 RETURNING id", "run"
	q.Confirm = call(q).Token
	q.Action = "apply"
	if r, err := execute(context.Background(), q); err == nil || r.Columns != nil {
		t.Fatalf("a failed commit cannot publish returned rows: %+v, %v", r, err)
	}
	verify("SELECT count(*) FROM items WHERE id=1", 1)
}

func TestReturningClassification(t *testing.T) {
	for _, tc := range []struct {
		engine, text string
		returns      bool
		unsupported  bool
	}{
		{"sqlite", `UPDATE t SET data='RETURNING' WHERE id = 1 /* RETURNING */`, false, false},
		{"sqlite", `UPDATE t SET "returning"=(SELECT "returning" FROM other) WHERE id=2`, false, false},
		{"postgres", `DELETE FROM t WHERE data=$q$RETURNING$q$ RETURNING id`, true, false},
		{"mariadb", "INSERT INTO t VALUES(1) RETURNING `id`", true, false},
		{"mariadb", `UPDATE t SET n=2 RETURNING id`, false, true},
		{"mysql", `UPDATE t SET returning=2 WHERE returning=1`, false, false},
		{"oracle", `UPDATE t SET returning=2 WHERE return=1`, false, false},
		{"oracle", `UPDATE t SET n=2 RETURNING n INTO /* output */ :out`, false, true},
		{"oracle", `DELETE FROM t WHERE n=q'[RETURNING]' RETURN n INTO :out`, false, true},
	} {
		r, err := classify(Request{Action: "run", Conn: Connection{Engine: tc.engine}, SQL: tc.text})
		if r.returning != tc.returns || (err != nil) != tc.unsupported || (err != nil && !strings.Contains(err.Error(), "RETURNING")) {
			t.Errorf("%s: %q: %+v, %v", tc.engine, tc.text, r, err)
		}
	}
}
