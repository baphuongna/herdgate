package main

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"os"
	"slices"
	"strconv"
	"strings"
	"testing"

	"github.com/zalando/go-keyring"
)

// Use only disposable local fixtures with an empty database named books. Oracle: a service on the
// port (HERDR_DB_TEST_oracle_service, else XE), a user (HERDR_DB_TEST_oracle_user, else books)
// and its password (HERDR_DB_TEST_oracle_password), which the helper reads from the keyring,
// mocked here; the user's own schema is the schema. Oracle write tests require
// the fixture user to be able to SELECT SYS.V_$INSTANCE.
func oracleFixture(t *testing.T) Connection {
	t.Helper()
	port, _ := strconv.Atoi(os.Getenv("HERDR_DB_TEST_oracle"))
	if port == 0 {
		t.Skip("no disposable Oracle server")
	}
	c := Connection{Engine: "oracle", Port: port, Database: os.Getenv("HERDR_DB_TEST_oracle_service"), User: os.Getenv("HERDR_DB_TEST_oracle_user"), Secret: "oracle-test"}
	if c.Database == "" {
		c.Database = "XE"
	}
	if c.User == "" {
		c.User = "books"
	}
	keyring.MockInit()
	if err := keyring.Set("herdr-db", c.Secret, os.Getenv("HERDR_DB_TEST_oracle_password")); err != nil {
		t.Fatal(err)
	}
	return c
}

func TestOracleValidatesAgainstServerWithoutExecuting(t *testing.T) {
	c := oracleFixture(t)
	db, err := c.open(true)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := db.Exec("CREATE TABLE hg_validate_books (id INTEGER PRIMARY KEY)"); err != nil {
		t.Fatal(err)
	}
	defer db.Exec("DROP TABLE hg_validate_books")
	if _, err := db.Exec("INSERT INTO hg_validate_books VALUES (1)"); err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	for _, text := range []string{"SELECT nonexistent FROM hg_validate_books", "UPDATE hg_validate_books SET nonexistent=2"} {
		for _, action := range []string{"validate", "run"} {
			if _, err := execute(ctx, Request{Conn: c, Action: action, SQL: text}); err == nil {
				t.Errorf("%s accepted invalid SQL: %s", action, text)
			}
		}
	}
	for _, text := range []string{"SELECT id FROM hg_validate_books", "UPDATE hg_validate_books SET id=2", "DROP TABLE hg_validate_books"} {
		r, err := execute(ctx, Request{Conn: c, Action: "validate", SQL: text})
		if err != nil || r.Message == "" {
			t.Errorf("validate %s: %+v, %v", text, r, err)
		}
	}
	var id int
	if err := db.QueryRow("SELECT id FROM hg_validate_books").Scan(&id); err != nil || id != 1 {
		t.Fatalf("validate executed the statement: id=%d, error=%v", id, err)
	}
}

func TestServers(t *testing.T) {
	for _, engine := range []string{"postgres", "mysql", "mariadb", "oracle"} {
		t.Run(engine, func(t *testing.T) {
			port, _ := strconv.Atoi(os.Getenv("HERDR_DB_TEST_" + engine))
			if port == 0 {
				t.Skip("no disposable server")
			}
			c := Connection{Engine: engine, Database: "books", User: "root", Port: port}
			schema := "books"
			drop := "DROP TABLE IF EXISTS sample_books"
			switch engine {
			case "postgres":
				schema = "public"
				c.User = "postgres"
			case "oracle":
				c = oracleFixture(t)
				drop = "DROP TABLE sample_books"
			}
			db, err := c.open(true)
			if err != nil {
				t.Fatal(err)
			}
			defer db.Close()
			if engine == "oracle" {
				if err = db.QueryRow("SELECT SYS_CONTEXT('USERENV','CURRENT_SCHEMA') FROM dual").Scan(&schema); err != nil {
					t.Fatal(err)
				}
			}
			_, err = db.Exec("CREATE TABLE sample_books (id INTEGER PRIMARY KEY, title VARCHAR(50))")
			if err != nil {
				t.Fatal(err)
			}
			defer db.Exec(drop)
			table, key := "sample_books", "id"
			if engine == "oracle" {
				// The viewer passes the exact catalog names to the quoted browse queries.
				table, key = "SAMPLE_BOOKS", "ID"
			}
			q := Request{Conn: c, Schema: schema, Table: table}
			check := func(action string) Result {
				q.Action = action
				r, err := execute(context.Background(), q)
				if err != nil {
					t.Fatalf("%s: %v", action, err)
				}
				return r
			}
			for _, action := range []string{"test", "tables", "structure", "relations", "indexes"} {
				check(action)
			}
			testServerRelations(t, db, c, schema)
			if r := check("ddl"); !strings.Contains(strings.ToUpper(r.Text), "CREATE TABLE") || !strings.Contains(strings.ToUpper(r.Text), "SAMPLE_BOOKS") {
				t.Fatal("missing table definition", r.Text)
			}
			// As the panel shows it: schema.table on PostgreSQL, any case, wildcards literal.
			for filter, n := range map[string]int{"SAMPLE_b": 1, schema + ".sample": map[bool]int{true: 1}[engine == "postgres"], "sample%": 0, "' OR 1=1 --": 0} {
				q.Filter = filter
				if len(check("tables").Rows) != n {
					t.Fatalf("tables filter %q", filter)
				}
			}
			q.Filter = ""
			q.SQL = "INSERT INTO sample_books VALUES(1,'Moon')"
			q.Confirm = check("run").Token
			if len(check("data").Rows) != 0 {
				t.Fatal("unconfirmed insert")
			}
			check("apply")
			// The driver's names: the grid right-aligns the first and marks it as the key.
			types := map[string]string{"postgres": "[INT4 VARCHAR]", "oracle": "[NUMBER NCHAR]"}[engine]
			if types == "" {
				types = "[INT VARCHAR]"
			}
			if r := check("data"); fmt.Sprint(r.Types) != types || fmt.Sprint(r.Keys) != "["+key+"]" || fmt.Sprint(r.Sortable) != "[true true]" {
				t.Fatal("types, keys and sortable columns", r.Types, r.Keys, r.Sortable)
			}
			q.Sort = -2
			if r := check("data"); len(r.Rows) != 1 || r.Rows[0][1] != "Moon" {
				t.Fatal("expected sortable text column", r.Rows)
			}
			q.Sort = 0
			testServerKeyedBrowse(t, db, c, schema)
			if r := check("suggest"); len(r.Columns) != 2 || r.Columns[0] != key {
				t.Fatal("schema completion missed table columns", r.Columns)
			}
			q.Folder = t.TempDir()
			if r := check("export"); r.File == "" || r.Message != "Exported 1 rows" {
				t.Fatal("whole-table export", r)
			}
			q.Filtered, q.Format, q.Filter = true, "jsonl", "Moo"
			q.Rules = []columnRule{{Column: key, Op: "lte", Value: "0"}}
			if r := check("export-rows"); r.File == "" || r.Message != "Exported 0 rows" {
				t.Fatal("filtered export must apply both filters", r)
			}
			q.Filtered, q.Format, q.Filter, q.Rules = false, "", "", nil
			for filter, n := range map[string]int{"": 1, "Moo": 1, "moon and more": 0, "' OR 1=1 --": 0} {
				q.Filter = filter
				if r := check("count"); r.Total == nil || *r.Total != int64(n) || len(check("data").Rows) != n {
					t.Fatalf("count with filter %q: %v", filter, r.Total)
				}
			}
			q.Filter = "Moo"
			if len(check("data").Rows) != 1 {
				t.Fatal("filter")
			}
			q.SQL = "UPDATE sample_books SET title='Sun' WHERE id=1"
			check("validate")
			check("explain")
			r := check("run")
			q.Confirm = r.Token
			if r.Preview == "" {
				t.Fatal("missing preview")
			}
			// Only the generated read runs, paged as the engine pages, under the token Run issued.
			// Neither answer carries a review: Execute needs a fresh Run of the statement.
			if p := check("preview-write"); len(p.Rows) != 1 || p.Rows[0][1] != "Moon" || p.More || p.Token != "" || p.Write != "" || p.Total != nil {
				t.Fatal("preview", p.Rows, p.More)
			}
			if n := check("count-preview").Total; n == nil || *n != 1 {
				t.Fatal("count", n)
			}
			q.SQL = "UPDATE sample_books SET title='Sun' WHERE id<>1"
			for _, action := range []string{"preview-write", "count-preview"} {
				if _, err := execute(context.Background(), Request{Conn: c, Action: action, SQL: q.SQL, Confirm: r.Token}); err == nil {
					t.Fatalf("%s accepted the token of another statement", action)
				}
			}
			q.SQL = "UPDATE sample_books SET title='Sun' WHERE id=1"
			check("apply")
			q.SQL = "SELECT title FROM sample_books"
			if check("run").Rows[0][0] != "Sun" {
				t.Fatal("update")
			}
			q.Format = "jsonl"
			if r := check("export-select"); r.Message != "Exported 1 rows" || r.File == "" {
				t.Fatal("SQL export", r)
			} else if contents, err := os.ReadFile(r.File); err != nil || !strings.Contains(string(contents), `:"Sun"`) {
				t.Fatal("SQL export did not contain the query result", err)
			}
			q.Format = ""
			if engine == "postgres" {
				// pg_catalog is on the implicit search path, not in current_schema().
				r := executeBrowse(t, Request{Conn: c, Table: "pg_class", Action: "suggest"})
				if !slices.Contains(r.Columns, "relname") {
					t.Fatal("alias lookup ignored PostgreSQL search_path")
				}
			}
			q.SQL = "SELECT COUNT(*) AS n, 1.5 AS f, title FROM sample_books GROUP BY title"
			want := map[string]string{"postgres": "[INT8 NUMERIC VARCHAR]", "oracle": "[NUMBER NUMBER NCHAR]"}[engine]
			if want == "" {
				want = "[BIGINT DECIMAL VARCHAR]"
			}
			if r := check("run"); fmt.Sprint(r.Types) != want || r.Keys != nil {
				t.Fatal("expression types", r.Types, r.Keys)
			}
			q.SQL = map[string]string{"postgres": "SELECT decode('ff00fe', 'hex') AS payload", "oracle": "SELECT HEXTORAW('FF00FE') AS payload FROM dual"}[engine]
			if q.SQL == "" {
				q.SQL = "SELECT X'FF00FE' AS payload"
			}
			wantBlob := binaryCell{Encoding: "base64", Data: "/wD+", Bytes: 3}
			if r := check("run"); len(r.Rows) != 1 || r.Rows[0][0] != wantBlob {
				t.Fatal("binary query did not preserve the original bytes", r)
			}
			if engine == "oracle" {
				q.SQL = "SELECT TO_BLOB(HEXTORAW('FF00FE')) AS payload FROM dual"
				if r := check("run"); len(r.Rows) != 1 || r.Rows[0][0] != wantBlob {
					t.Fatal("Oracle LOB did not preserve the original bytes", r)
				}
				if _, err := db.Exec("CREATE TABLE hg_blobs (payload BLOB)"); err != nil {
					t.Fatal(err)
				}
				defer db.Exec("DROP TABLE hg_blobs")
				if _, err := db.Exec("INSERT INTO hg_blobs VALUES(TO_BLOB(HEXTORAW('FF00FE')))"); err != nil {
					t.Fatal(err)
				}
				q.Table, q.Filter = "HG_BLOBS", ""
				if r := check("data"); fmt.Sprint(r.Sortable) != "[false]" || len(r.Rows) != 1 {
					t.Fatal("LOB should be readable but not sortable", r)
				}
				q.Filter = "anything"
				if n := check("count").Total; n == nil || *n != 0 || len(check("data").Rows) != 0 {
					t.Fatal("filter over only a LOB should match no rows")
				}
				bad := "not-the-fixture-password"
				if _, err := execute(context.Background(), Request{Conn: c, Action: "test", Password: &bad}); err == nil {
					t.Fatal("test connection used the saved credential instead of the draft")
				}
				q.Table, q.Filter = table, "Moo"
			}
			q.SQL = "-- report\nSELECT 'update; -- literal' AS label"
			if engine == "oracle" {
				q.SQL = "-- report\nSELECT q'[update; -- literal]' AS label FROM dual"
			}
			q.SQL += "; /* done */"
			if r := check("run"); len(r.Rows) != 1 || r.Rows[0][0] != "update; -- literal" {
				t.Fatal("quoted text or ordinary comments were changed", r)
			}
			q.SQL = "SELECT nonexistent FROM sample_books"
			q.Action = "validate"
			if _, err := execute(context.Background(), q); err == nil {
				t.Fatal("invalid column accepted")
			}
			// A token from another database, or one taken after a restart, is refused.
			q.SQL = "DELETE FROM sample_books WHERE id=1"
			r = check("run")
			b, _ := json.Marshal([]any{q.Conn, q.SQL, "another server"})
			q.Confirm = fmt.Sprintf("%x", sha256.Sum256(b))
			q.Action = "apply"
			if _, err := execute(context.Background(), q); err == nil {
				t.Fatal("applied with another database's token")
			}
			q.Confirm = r.Token
			check("apply")
			q.Filter = ""
			if engine == "mysql" || engine == "oracle" {
				q.Action, q.SQL = "run", "INSERT INTO sample_books VALUES (3,'New') RETURNING id"
				if engine == "oracle" {
					q.SQL += " INTO :out"
				}
				if _, err := execute(context.Background(), q); err == nil || len(check("data").Rows) != 0 {
					t.Fatal("unsupported RETURNING reached a write review or changed rows", err)
				}
			}
			if engine == "postgres" || engine == "mariadb" {
				writes := []string{"INSERT INTO sample_books VALUES (3,'New') RETURNING id,title"}
				if engine == "postgres" {
					writes = append(writes, "UPDATE sample_books SET title='New' WHERE id=3 RETURNING id,title")
				}
				writes = append(writes, "DELETE FROM sample_books WHERE id=3 RETURNING id,title")
				for _, text := range writes {
					q.SQL = text
					q.Confirm = check("run").Token
					if r := check("apply"); fmt.Sprint(r.Rows) != "[[3 New]]" || !strings.Contains(r.Message, "1 affected") {
						t.Fatalf("%s: %+v", text, r)
					}
				}
				if len(check("data").Rows) != 0 {
					t.Fatal("confirmed DELETE RETURNING did not commit")
				}
			}
			if engine != "postgres" {
				return
			}
			if _, err = db.Exec(`CREATE TABLE hg_json_sort (id int, payload json); INSERT INTO hg_json_sort VALUES (1, '{"title":"Moon"}')`); err != nil {
				t.Fatal(err)
			}
			defer db.Exec("DROP TABLE hg_json_sort")
			q.Table, q.Filter = "hg_json_sort", "Moon"
			if r := check("data"); fmt.Sprint(r.Sortable) != "[true false]" || len(r.Rows) != 1 {
				t.Fatal("JSON should be searchable but not sortable", r)
			}
			q.Sort = 2
			if _, err = execute(context.Background(), q); err == nil || !strings.Contains(err.Error(), "cannot sort") {
				t.Fatal("JSON sort accepted", err)
			}
			q.Sort = 0
			// The key's INCLUDE columns are not the key. INCLUDE came with PostgreSQL 11.
			var version int
			if err = db.QueryRow("SELECT current_setting('server_version_num')::int").Scan(&version); err != nil {
				t.Fatal(err)
			}
			if version < 110000 {
				return
			}
			if _, err = db.Exec("CREATE TABLE covered (id INTEGER, part INTEGER, note TEXT, PRIMARY KEY (part, id) INCLUDE (note))"); err != nil {
				t.Fatal(err)
			}
			defer db.Exec("DROP TABLE IF EXISTS covered")
			q.Table, q.SQL, q.Filter = "covered", "", ""
			if r := check("data"); fmt.Sprint(r.Keys) != "[part id]" {
				t.Fatal("keys", r.Keys)
			}
		})
	}
}
