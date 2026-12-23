package main

import (
	"database/sql"
	"path/filepath"
	"testing"
)

func TestReviewedPreviewIsBoundedAndCountIsSeparate(t *testing.T) {
	c := Connection{Engine: "sqlite", Database: filepath.Join(t.TempDir(), "preview.sqlite")}
	db, err := sql.Open("sqlite", c.Database)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := db.Exec(`CREATE TABLE books (id INTEGER PRIMARY KEY, title TEXT);
		WITH RECURSIVE nums(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM nums WHERE n<112)
		INSERT INTO books SELECT n,'Moon' FROM nums`); err != nil {
		t.Fatal(err)
	}
	q := Request{Conn: c, Action: "run", SQL: "UPDATE books SET title='Sun' WHERE id>=2"}
	call := func() Result {
		t.Helper()
		r, err := execute(t.Context(), q)
		if err != nil {
			t.Fatalf("%s: %v", q.Action, err)
		}
		return r
	}
	q.Confirm = call().Token
	q.Action = "preview-write"
	if r := call(); len(r.Rows) != 100 || !r.More || r.Total != nil || r.Token != "" || r.Write != "" || r.Rows[0][1] != "Moon" {
		t.Fatalf("preview: %d rows, more=%t, total=%v, returned a review=%t", len(r.Rows), r.More, r.Total, r.Token != "" || r.Write != "")
	}
	q.Action = "count-preview"
	if r := call(); r.Total == nil || *r.Total != 111 || r.Columns != nil || r.Token != "" {
		t.Fatalf("count: %+v", r)
	}
	q.Confirm = "not-the-reviewed-token"
	if _, err := execute(t.Context(), q); err == nil {
		t.Fatal("count opened a different review")
	}
	q.Action, q.SQL = "run", "DELETE FROM books WHERE id>=13"
	q.Confirm = call().Token
	q.Action = "preview-write"
	if r := call(); len(r.Rows) != 100 || r.More {
		t.Fatalf("exactly 100 matches must not be flagged as limited: %d rows, more=%t", len(r.Rows), r.More)
	}
	q.SQL = "DELETE FROM books WHERE id>=11"
	if _, err := execute(t.Context(), q); err == nil {
		t.Fatal("preview accepted a token for a different statement")
	}
	var n int
	if err := db.QueryRow("SELECT count(*) FROM books WHERE title='Moon'").Scan(&n); err != nil || n != 112 {
		t.Fatalf("preview or count executed a write: rows=%d, err=%v", n, err)
	}
}
