package main

import (
	"database/sql"
	"fmt"
	"slices"
	"strings"
	"testing"
)

func fieldOf(t *testing.T, r Result, row int, name string) any {
	t.Helper()
	i := slices.Index(r.Columns, name)
	if i < 0 || row >= len(r.Rows) {
		t.Fatalf("missing metadata %q at row %d: %+v", name, row, r)
	}
	return r.Rows[row][i]
}

func TestStructurePagesAWholeWideTable(t *testing.T) {
	columns := make([]string, 125)
	for i := range columns {
		columns[i] = fmt.Sprintf("field_%03d INTEGER", i+1)
	}
	c, _ := browseFixture(t, "CREATE TABLE wide("+strings.Join(columns, ",")+")")
	q := Request{Conn: c, Action: "structure", Schema: "main", Table: "wide"}
	if r := executeBrowse(t, q); !r.MetadataPage || !r.More || len(r.Rows) != 100 || fieldOf(t, r, 99, "name") != "field_100" {
		t.Fatal("first metadata page", len(r.Rows), r.More)
	}
	q.Page = 1
	if r := executeBrowse(t, q); r.More || len(r.Rows) != 25 || fieldOf(t, r, 0, "name") != "field_101" || fieldOf(t, r, 24, "name") != "field_125" {
		t.Fatal("last metadata page", len(r.Rows), r.More)
	}
}

func TestSQLiteIndexesShowKeysDirectionAndPartialDefinition(t *testing.T) {
	c, _ := browseFixture(t, `CREATE TABLE child (tenant TEXT, owner INTEGER);
		CREATE INDEX ix_child ON child(tenant DESC, owner) WHERE owner > 0;
		CREATE INDEX ix_expr ON child(lower(tenant) DESC);`)
	q := Request{Conn: c, Action: "indexes", Schema: "main", Table: "child"}
	r := executeBrowse(t, q)
	if fieldOf(t, r, 0, "index_name") != "ix_child" || fieldOf(t, r, 0, "key_columns") != "tenant DESC, owner ASC" ||
		!strings.Contains(fmt.Sprint(fieldOf(t, r, 0, "definition")), "WHERE owner > 0") || fieldOf(t, r, 1, "key_columns") != "(expression) DESC" {
		t.Fatalf("index keys or definition lost: %v", r.Rows)
	}
}

func TestSQLiteCompositeRelationsResolveImplicitColumnsAndPageIncoming(t *testing.T) {
	var setup strings.Builder
	setup.WriteString("CREATE TABLE Parent (tenant TEXT, id INTEGER, PRIMARY KEY(tenant,id));")
	for i := range 101 {
		fmt.Fprintf(&setup, `CREATE TABLE child_%03d (tenant TEXT, owner INTEGER,
			FOREIGN KEY(tenant,owner) REFERENCES PARENT ON UPDATE CASCADE ON DELETE SET NULL);`, i)
	}
	c, _ := browseFixture(t, setup.String())
	q := Request{Conn: c, Action: "relations", Schema: "main", Table: "child_100"}
	r := executeBrowse(t, q)
	assertRelation(t, r, "References", "main", "Parent", "tenant, owner", "tenant, id", "SET NULL")
	if fieldOf(t, r, 0, "on_update") != "CASCADE" {
		t.Fatal("foreign key update rule lost", r.Rows)
	}
	q.Table = "Parent"
	if r := executeBrowse(t, q); len(r.Rows) != 100 || !r.More || r.Related[99].Table != "child_099" {
		t.Fatal("expected a page of incoming foreign keys", len(r.Rows), r.More)
	}
	q.Page = 1
	r = executeBrowse(t, q)
	assertRelation(t, r, "Referenced by", "main", "child_100", "tenant, id", "tenant, owner", "SET NULL")
	if r.More {
		t.Fatal("there is no page after the last foreign key")
	}
}

func assertRelation(t *testing.T, r Result, direction, schema, table, local, remote, deletion string) {
	t.Helper()
	if !r.MetadataPage || len(r.Rows) != 1 || len(r.Related) != 1 || r.Related[0] != (tableLink{Schema: schema, Table: table}) {
		t.Fatalf("expected exactly one navigable foreign key: %+v", r)
	}
	for field, want := range map[string]string{
		"direction": direction, "related_schema": schema, "related_table": table,
		"local_columns": local, "related_columns": remote, "on_delete": deletion,
	} {
		if got := fieldOf(t, r, 0, field); got != want {
			t.Fatalf("relation field %s = %q, want %q", field, got, want)
		}
	}
}

func testServerRelations(t *testing.T, db *sql.DB, c Connection, schema string) {
	t.Helper()
	parent, child := "hg_fk_parent", "hg_fk_child"
	parentCols, childCols := "tenant, id", "tenant, owner_id"
	if c.Engine == "oracle" {
		parent, child = strings.ToUpper(parent), strings.ToUpper(child)
		parentCols, childCols = strings.ToUpper(parentCols), strings.ToUpper(childCols)
	}
	if _, err := db.Exec("CREATE TABLE hg_fk_parent (tenant INTEGER, id INTEGER, PRIMARY KEY(tenant,id))"); err != nil {
		t.Fatal(err)
	}
	defer db.Exec("DROP TABLE hg_fk_parent")
	if _, err := db.Exec(`CREATE TABLE hg_fk_child (tenant INTEGER, owner_id INTEGER,
		CONSTRAINT hg_fk_pair FOREIGN KEY(tenant,owner_id) REFERENCES hg_fk_parent(tenant,id) ON DELETE CASCADE)`); err != nil {
		t.Fatal(err)
	}
	defer db.Exec("DROP TABLE hg_fk_child")
	q := Request{Conn: c, Action: "relations", Schema: schema, Table: child}
	assertRelation(t, executeBrowse(t, q), "References", schema, parent, childCols, parentCols, "CASCADE")
	q.Table = parent
	assertRelation(t, executeBrowse(t, q), "Referenced by", schema, child, parentCols, childCols, "CASCADE")
}
