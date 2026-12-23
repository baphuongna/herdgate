package main

import (
	"strings"
	"testing"
	"unicode/utf16"
)

func TestStatementAtReturnsOneDialectAwareStatement(t *testing.T) {
	for _, tc := range []struct {
		engine, draft, focus, want string
	}{
		{"sqlite", "SELECT '🙂ế; notes'; -- another ;\nSELECT " + `? AS "second; column"; SELECT 3`, "column", `SELECT ? AS "second; column"`},
		{"postgres", "SELECT $comment$à🙂; detail$comment$; /* nested /* ; */ end */\nSELECT $1::text", "$1", "SELECT $1::text"},
		{"mysql", "# one;\nSELECT 'x;y'; # next;\nSELECT 2 AS `b;b`;", "b;b", "SELECT 2 AS `b;b`"},
		{"mariadb", "SELECT 'a;b'; -- comment;\nSELECT 2", "comment", ""},
		{"oracle", "SELECT q'[🙂; x]' FROM dual;\nSELECT :label FROM dual;", ":label", "SELECT :label FROM dual"},
		{"sqlite", "SELECT 1;\nUPDATE books SET title='Sun' WHERE id=1;", "UPDATE", "UPDATE books SET title='Sun' WHERE id=1"},
		{"sqlite", "SELECT 1;\nSELECT 'unfinished", "SELECT 1", "SELECT 1"},
	} {
		t.Run(tc.engine+"/"+tc.focus, func(t *testing.T) {
			i := strings.Index(tc.draft, tc.focus)
			caret := len(utf16.Encode([]rune(tc.draft[:i])))
			r, err := execute(t.Context(), Request{Action: "statement-at", Conn: Connection{Engine: tc.engine}, SQL: tc.draft, Caret: &caret})
			if r.Statement != tc.want || (err != nil) != (tc.want == "") || r.Write != "" || r.Token != "" || r.Rows != nil {
				t.Fatalf("%s: %+v, %v; want %q", tc.draft, r, err, tc.want)
			}
		})
	}
	const single = "SELECT 1;"
	caret := len(single)
	if r, err := execute(t.Context(), Request{Action: "statement-at", SQL: single, Caret: &caret, Conn: Connection{Engine: "sqlite"}}); err != nil || r.Statement != "SELECT 1" {
		t.Fatalf("caret just after the last semicolon: %+v, %v", r, err)
	}
}

func TestStatementAtDoesNotGuessAtUnsupportedDraftBoundaries(t *testing.T) {
	for _, tc := range []struct{ engine, draft string }{
		{"sqlite", "BEGIN; SELECT 1; COMMIT;"},
		{"sqlite", "SELECT (0; SELECT 1;"},
		{"sqlite", "SELECT ‘🙂’;   SELECT 1;"},
		{"mysql", "DELIMITER //\nSELECT 1;"},
		{"oracle", "BEGIN\n  NULL;\n  SELECT 1 FROM dual;\nEND;"},
	} {
		caret := len(utf16.Encode([]rune(tc.draft[:strings.Index(tc.draft, "SELECT 1")])))
		if tc.engine == "sqlite" && strings.Contains(tc.draft, "🙂") {
			caret = len(utf16.Encode([]rune(tc.draft[:strings.Index(tc.draft, "🙂")]))) + 1
		}
		if r, err := execute(t.Context(), Request{Action: "statement-at", Conn: Connection{Engine: tc.engine}, SQL: tc.draft, Caret: &caret}); err == nil || r.Statement != "" {
			t.Errorf("guessed %q in %q: %v", r.Statement, tc.draft, err)
		}
	}
	gap := len("SELECT 1; ")
	if _, err := statementAt("sqlite", "SELECT 1;   SELECT 2", gap); err == nil {
		t.Fatal("guessed a statement for a caret between two statements")
	}
}
