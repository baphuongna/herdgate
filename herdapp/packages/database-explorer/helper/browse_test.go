package main

import (
	"context"
	"database/sql"
	"fmt"
	"path/filepath"
	"strings"
	"testing"

	"github.com/zalando/go-keyring"
)

func TestTablesQueryBindsFilter(t *testing.T) {
	const filter = "x' OR 1=1 --"
	tails := map[string]string{"sqlite": " ORDER BY 1,2 LIMIT 101 OFFSET 200", "mysql": " ORDER BY 1,2 LIMIT 101 OFFSET 200", "mariadb": " ORDER BY 1,2 LIMIT 101 OFFSET 200",
		"postgres": " ORDER BY 1,2 LIMIT 101 OFFSET 200", "oracle": " ORDER BY 1,2 OFFSET 200 ROWS FETCH NEXT 101 ROWS ONLY"}
	for engine, mark := range map[string]string{"sqlite": "?", "mysql": "?", "mariadb": "?", "postgres": "$1", "oracle": ":1"} {
		s, args := tablesQuery(engine, filter, 2)
		if strings.Contains(s, "1=1") || !strings.Contains(s, "LIKE LOWER("+mark+") ESCAPE '!'") || !strings.HasSuffix(s, tails[engine]) {
			t.Fatalf("%s: %s", engine, s)
		}
		if len(args) != 1 || args[0] != "%"+filter+"%" {
			t.Fatalf("%s: %v", engine, args)
		}
		if s, args = tablesQuery(engine, "", 0); len(args) != 0 || strings.Contains(s, "LIKE") {
			t.Fatalf("%s without filter: %s", engine, s)
		}
	}
	if _, args := tablesQuery("mysql", "50%_!", 0); args[0] != "%50!%!_!!%" {
		t.Fatalf("wildcards: %v", args)
	}
	if s, _ := tablesQuery("postgres", "a", 0); !strings.Contains(s, "table_schema || '.' || table_name") {
		t.Fatalf("postgres matches schema.table: %s", s)
	}
	// The session's own schema, its tables and views, paged as Oracle pages.
	if s, args := tablesQuery("oracle", "a", 0); len(args) != 1 || !strings.Contains(s, "all_tables WHERE owner=SYS_CONTEXT('USERENV','CURRENT_SCHEMA')") ||
		!strings.Contains(s, "UNION ALL SELECT owner,view_name,'VIEW' FROM all_views") || !strings.HasSuffix(s, "FETCH NEXT 101 ROWS ONLY") {
		t.Fatal("oracle tables:", s, args)
	}
}

// Oracle catalog statements use bound owner and table names, and write
// previews use the driver's paging dialect.
func TestOracleStatements(t *testing.T) {
	for action, wants := range map[string][]string{
		"structure": {"FROM all_tab_columns WHERE owner=:1 AND table_name=:2", "THEN 'YES' ELSE 'NO' END AS is_nullable"},
		"indexes":   {"FROM all_indexes", "all_ind_columns", "ic.column_position", "ic.descend"},
	} {
		s := oracleCatalog(action)
		for _, want := range wants {
			if !strings.Contains(s, want) || strings.Contains(s, ";") {
				t.Fatalf("%s lacks %q: %s", action, want, s)
			}
		}
	}
	for incoming, owner := range map[bool]string{false: "c", true: "r"} {
		s := relationQuery("oracle", incoming)
		if !strings.Contains(s, owner+".owner=:1 AND "+owner+".table_name=:2") || !strings.Contains(s, "rc.position=cc.position") {
			t.Fatalf("Oracle FK relation %v: %s", incoming, s)
		}
	}
	c := Connection{Engine: "oracle", Database: "XEPDB1", User: "scott", Port: 1521}
	if r, err := classify(Request{Conn: c, SQL: "DELETE FROM SAMPLE_BOOKS WHERE ID = 1"}); err != nil || r.Preview != "SELECT * FROM SAMPLE_BOOKS WHERE ID = 1 OFFSET 0 ROWS FETCH FIRST 100 ROWS ONLY" {
		t.Fatal("oracle preview:", r.Preview, err)
	}
	if r, err := classify(Request{Conn: c, SQL: "DROP TABLE sample_books"}); err != nil || r.Target != "sample_books" || r.Write != "DROP" {
		t.Fatal("oracle drop:", r.Target, r.Write, err)
	}
	if r, err := classify(Request{Conn: c, SQL: "SELECT * FROM sample_books FOR UPDATE"}); err == nil || r.Write != "" {
		t.Fatal("a locking read passes:", r.Write)
	}
	db, err := c.open(false)
	if err != nil || db == nil {
		t.Fatal("oracle open:", err)
	}
	db.Close()
	// A page's order: a table without a key by its orderable columns, each by its position.
	for want, got := range map[string]string{
		" ORDER BY 1,3":           oraOrder(0, nil, []string{"NUMBER", "OCICLOBLOCATOR", "VARCHAR"}),
		" ORDER BY 2 DESC,\"ID\"": oraOrder(-2, []string{"ID"}, nil),
		"":                        oraOrder(0, nil, []string{"OCIBLOBLOCATOR", "LONG"}),
	} {
		if got != want {
			t.Fatalf("%q != %q", got, want)
		}
	}
}

func TestTablesFilterFindsEveryTable(t *testing.T) {
	c := Connection{Engine: "sqlite", Database: filepath.Join(t.TempDir(), "many.db")}
	db, e := sql.Open("sqlite", c.Database)
	if e != nil {
		t.Fatal(e)
	}
	defer db.Close()
	for i := range 120 {
		if _, e = db.Exec(fmt.Sprintf("CREATE TABLE t%03d(id INTEGER)", i)); e != nil {
			t.Fatal(e)
		}
	}
	if _, e = db.Exec("CREATE TABLE zeta_Items(id INTEGER); CREATE TABLE zetaXitems(id INTEGER)"); e != nil {
		t.Fatal(e)
	}
	tables := func(filter string, page int) Result {
		r, e := execute(context.Background(), Request{Conn: c, Action: "tables", Filter: filter, Page: page})
		if e != nil {
			t.Fatalf("%q: %v", filter, e)
		}
		return r
	}
	if r := tables("", 0); len(r.Rows) != 100 || !r.More {
		t.Fatal("first page", len(r.Rows), r.More)
	}
	if r := tables("", 1); len(r.Rows) != 22 || r.More {
		t.Fatal("second page", len(r.Rows), r.More)
	}
	// Both sort after the first page of 100, where a filter over that page never saw them.
	if r := tables("ZETA_", 0); len(r.Rows) != 1 || r.Rows[0][1] != "zeta_Items" {
		t.Fatal("literal underscore, any case", r.Rows)
	}
	if r := tables("T11", 0); len(r.Rows) != 10 || r.More {
		t.Fatal("past the first page", r.Rows)
	}
	for _, filter := range []string{"missing", "%", "' OR 1=1 --"} {
		if r := tables(filter, 0); len(r.Rows) != 0 {
			t.Fatal(filter, r.Rows)
		}
	}
}

func TestCountMatchesThePages(t *testing.T) {
	c := Connection{Engine: "sqlite", Database: filepath.Join(t.TempDir(), "count.db")}
	db, e := sql.Open("sqlite", c.Database)
	if e != nil {
		t.Fatal(e)
	}
	defer db.Close()
	if _, e = db.Exec("CREATE TABLE \"odd \"\"name\" (id INTEGER PRIMARY KEY, label TEXT)"); e != nil {
		t.Fatal(e)
	}
	for i := range 250 {
		if _, e = db.Exec("INSERT INTO \"odd \"\"name\" VALUES(?,?)", i+1, fmt.Sprintf("row %d", i+1)); e != nil {
			t.Fatal(e)
		}
	}
	q := Request{Conn: c, Schema: "main", Table: "odd \"name"}
	count := func(filter string) int64 {
		q.Action, q.Filter = "count", filter
		r, e := execute(context.Background(), q)
		if e != nil {
			t.Fatalf("count %q: %v", filter, e)
		}
		if r.Total == nil || r.Columns != nil || r.Rows != nil {
			t.Fatalf("count %q answered %+v", filter, r)
		}
		return *r.Total
	}
	// The total is of the rows the pages show, whatever the filter.
	for _, filter := range []string{"", "row 2", "5", "missing", "' OR 1=1 --"} {
		pages := 0
		for q.Page = 0; ; q.Page++ {
			q.Action, q.Filter = "data", filter
			r, e := execute(context.Background(), q)
			if e != nil {
				t.Fatalf("data %q: %v", filter, e)
			}
			pages += len(r.Rows)
			if !r.More {
				break
			}
		}
		q.Page = 0
		if n := count(filter); n != int64(pages) {
			t.Fatalf("filter %q: counted %d, paged %d", filter, n, pages)
		}
	}
	// row 2, row 20 to 29 and row 200 to 250.
	if count("") != 250 || count("row 2") != 62 || count("' OR 1=1 --") != 0 {
		t.Fatal("totals")
	}
	q.Action, q.Filter, q.Table = "count", "", "missing"
	if _, e = execute(context.Background(), q); e == nil {
		t.Fatal("counted a missing table")
	}
}

func TestSQLiteStructureIncludesGeneratedColumns(t *testing.T) {
	c := Connection{Engine: "sqlite", Database: filepath.Join(t.TempDir(), "generated.db")}
	db, err := sql.Open("sqlite", c.Database)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err = db.Exec("CREATE TABLE items (id INTEGER, derived INTEGER GENERATED ALWAYS AS (id * 2) STORED)"); err != nil {
		t.Fatal(err)
	}
	q := Request{Conn: c, Schema: "main", Table: "items", Action: "structure"}
	r, err := execute(context.Background(), q)
	if err != nil || len(r.Rows) != 2 || r.Rows[1][1] != "derived" {
		t.Fatalf("missing generated column: %v (%v)", r.Rows, err)
	}
	q.Action, q.Sort = "data", 3
	if _, err = execute(context.Background(), q); err == nil || !strings.Contains(err.Error(), "cannot sort") {
		t.Fatalf("out-of-range sort: %v", err)
	}
}

func TestDataPageCanOpenAnOversizedValueWithoutShowingChangedData(t *testing.T) {
	c := Connection{Engine: "sqlite", Database: filepath.Join(t.TempDir(), "large.db")}
	db, err := sql.Open("sqlite", c.Database)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err = db.Exec("CREATE TABLE items (id INTEGER PRIMARY KEY, payload BLOB); INSERT INTO items VALUES (1, zeroblob(420000)), (2, X'AA')"); err != nil {
		t.Fatal(err)
	}
	q := Request{Conn: c, Schema: "main", Table: "items", Action: "data", Sort: -1}
	r, err := execute(context.Background(), q)
	if err != nil {
		t.Fatal(err)
	}
	if len(r.Rows) != 2 || r.Rows[0][0] != "2" || r.Rows[1][0] != "1" {
		t.Fatalf("ordinary cells lost from the page: %v", r.Rows)
	}
	v, ok := r.Rows[1][1].(deferredCell)
	if !ok || !v.Binary || v.Bytes != 420000 || v.Token == "" {
		t.Fatalf("large value not deferred: %v", r.Rows[1][1])
	}
	q.Action, q.Row, q.Column, q.CellToken = "cell", 1, 2, v.Token
	r, err = execute(context.Background(), q)
	opened, ok := r.Cell.(binaryCell)
	if err != nil || !ok || opened.Bytes != 420000 || opened.Data != strings.Repeat("A", 560000) {
		t.Fatalf("large value not read back losslessly: %v", err)
	}
	if _, err = db.Exec("UPDATE items SET payload = X'FF' WHERE id = 1"); err != nil {
		t.Fatal(err)
	}
	if _, err = execute(context.Background(), q); err == nil || !strings.Contains(err.Error(), "refresh") {
		t.Fatalf("a different value was returned in place of the one clicked: %v", err)
	}
}

func TestGridNamesTypesAndKeys(t *testing.T) {
	c := Connection{Engine: "sqlite", Database: filepath.Join(t.TempDir(), "types.db")}
	db, e := sql.Open("sqlite", c.Database)
	if e != nil {
		t.Fatal(e)
	}
	defer db.Close()
	_, e = db.Exec("CREATE TABLE lines (shop integer, sku varchar(20), qty INT, price decimal(8,2), note, PRIMARY KEY (sku, shop));" +
		"INSERT INTO lines VALUES(1,'a-1',3,9.5,NULL);CREATE VIEW cheap AS SELECT * FROM lines;CREATE TABLE loose (a, b)")
	if e != nil {
		t.Fatal(e)
	}
	q := Request{Conn: c, Schema: "main", Table: "lines", Action: "data"}
	call := func() Result {
		r, e := execute(context.Background(), q)
		if e != nil {
			t.Fatalf("%s %s %q: %v", q.Action, q.Table, q.SQL, e)
		}
		if len(r.Types) != len(r.Columns) {
			t.Fatalf("%d types for %d columns", len(r.Types), len(r.Columns))
		}
		return r
	}
	r := call()
	if fmt.Sprint(r.Types) != "[INTEGER VARCHAR(20) INT DECIMAL(8,2) ]" {
		t.Fatal("declared types", r.Types)
	}
	// In the key's own order, not the table's.
	if fmt.Sprint(r.Keys) != "[sku shop]" {
		t.Fatal("keys", r.Keys)
	}
	for _, q.Table = range []string{"cheap", "loose"} {
		if r = call(); len(r.Keys) != 0 {
			t.Fatal(q.Table, "has no primary key", r.Keys)
		}
	}
	// An expression has no declared type: the value's storage class stands in, and text gets none.
	q.Action, q.SQL = "run", "SELECT count(*) AS n, 1.5 AS f, 'x' AS s, NULL AS z, qty FROM lines"
	if r = call(); fmt.Sprint(r.Types) != "[INTEGER REAL   INT]" || r.Keys != nil {
		t.Fatal("expression types", r.Types, r.Keys)
	}
	q.SQL = "SELECT qty FROM lines WHERE qty > 100"
	if r = call(); fmt.Sprint(r.Types) != "[INT]" || len(r.Rows) != 0 {
		t.Fatal("types without rows", r.Types)
	}
}

func TestSecretGuardsKeyring(t *testing.T) {
	keyring.MockInit()
	for _, name := range []string{"saved", "ddev"} {
		if e := keyring.Set("herdr-db", name, "pw"); e != nil {
			t.Fatal(e)
		}
	}
	for _, action := range []string{"save", "forget"} {
		for _, name := range []string{"", "ddev"} {
			if _, err := secret(Request{Action: action, SQL: "new", Conn: Connection{Secret: name}}); err == nil {
				t.Fatalf("%s accepted %q", action, name)
			}
		}
	}
	if pw, _ := keyring.Get("herdr-db", "ddev"); pw != "pw" {
		t.Fatal("ddev entry touched")
	}
	q := Request{Action: "save", SQL: "next", Conn: Connection{Secret: "saved"}}
	if _, e := secret(q); e != nil {
		t.Fatal(e)
	}
	if pw, _ := keyring.Get("herdr-db", "saved"); pw != "next" {
		t.Fatal("not replaced")
	}
	q.Action = "forget"
	// A second delete finds nothing, which is what forgetting wants.
	for _, want := range []bool{true, false} {
		got, err := secret(q)
		if err != nil || got.Deleted != want {
			t.Fatalf("forget: deleted=%v, want %v, error=%v", got.Deleted, want, err)
		}
	}
	if _, e := keyring.Get("herdr-db", "saved"); e != keyring.ErrNotFound {
		t.Fatal("still stored", e)
	}
}

func TestRowOrderIsUnique(t *testing.T) {
	quote := func(s string) string { return `"` + s + `"` }
	cases := []struct {
		sort  int
		keys  []string
		names []string
		pg    bool
		want  string
	}{
		{0, []string{"id"}, nil, false, ` ORDER BY "id"`},
		{-3, []string{"sku", "shop"}, nil, false, ` ORDER BY 3 DESC,"sku","shop"`},
		{2, nil, []string{"a", "b"}, false, ` ORDER BY 2 ASC,1,2`},
		{0, nil, []string{"a", "b"}, true, ` ORDER BY CAST("a" AS TEXT),CAST("b" AS TEXT)`},
		{0, nil, nil, false, ``},
	}
	for _, c := range cases {
		if got := rowOrder(c.sort, c.keys, c.names, c.pg, quote); got != c.want {
			t.Errorf("rowOrder(%d, %v, %v, %v) = %q, want %q", c.sort, c.keys, c.names, c.pg, got, c.want)
		}
	}
}

// Sorted by a column full of ties, the pages still show every row once.
func TestPagesShowEveryRowOnce(t *testing.T) {
	c := Connection{Engine: "sqlite", Database: filepath.Join(t.TempDir(), "pages.db")}
	db, e := sql.Open("sqlite", c.Database)
	if e != nil {
		t.Fatal(e)
	}
	defer db.Close()
	if _, e = db.Exec("CREATE TABLE keyed (id INTEGER PRIMARY KEY, tie INT); CREATE TABLE loose (n INT, tie INT)"); e != nil {
		t.Fatal(e)
	}
	for i := range 250 {
		if _, e = db.Exec("INSERT INTO keyed VALUES(?,?); INSERT INTO loose VALUES(?,?)", i, i%3, i, i%3); e != nil {
			t.Fatal(e)
		}
	}
	for _, table := range []string{"keyed", "loose"} {
		for _, sort := range []int{0, 2, -2} {
			q := Request{Conn: c, Schema: "main", Table: table, Action: "data", Sort: sort}
			seen := map[string]bool{}
			for q.Page = 0; ; q.Page++ {
				r, e := execute(context.Background(), q)
				if e != nil {
					t.Fatalf("%s sort %d: %v", table, sort, e)
				}
				for _, row := range r.Rows {
					if seen[fmt.Sprint(row[0])] {
						t.Fatalf("%s sort %d: row %v twice", table, sort, row[0])
					}
					seen[fmt.Sprint(row[0])] = true
				}
				if !r.More {
					break
				}
			}
			if len(seen) != 250 {
				t.Fatalf("%s sort %d: %d rows, want 250", table, sort, len(seen))
			}
		}
	}
}
