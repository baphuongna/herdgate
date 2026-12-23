package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"slices"
	"strconv"
	"strings"
)

var likeEscape = strings.NewReplacer("!", "!!", "%", "!%", "_", "!_")

// One page of tables whose name, as the panel shows it, contains the filter.
// The filter is a bound value with its LIKE wildcards escaped, never SQL.
func tablesQuery(engine, filter string, page int) (string, []any) {
	s, name, mark := "SELECT table_schema,table_name,table_type FROM information_schema.tables WHERE table_schema=DATABASE()", "table_name", "?"
	and, tail := " AND ", fmt.Sprintf(" ORDER BY 1,2 LIMIT 101 OFFSET %d", 100*max(page, 0))
	switch engine {
	case "postgres":
		s = "SELECT table_schema,table_name,table_type FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema')"
		name, mark = "table_schema || '.' || table_name", "$1"
	case "sqlite":
		s, name = "SELECT 'main',name,type FROM sqlite_schema WHERE type IN ('table','view')", "name"
	case "oracle":
		// The session's own schema. Its unquoted names are upper case, as the catalog keeps them.
		s = "SELECT * FROM (SELECT owner,table_name,'TABLE' AS table_type FROM all_tables WHERE owner=SYS_CONTEXT('USERENV','CURRENT_SCHEMA')" +
			" UNION ALL SELECT owner,view_name,'VIEW' FROM all_views WHERE owner=SYS_CONTEXT('USERENV','CURRENT_SCHEMA'))"
		name, mark, and, tail = "table_name", ":1", " WHERE ", fmt.Sprintf(" ORDER BY 1,2 OFFSET %d ROWS FETCH NEXT 101 ROWS ONLY", 100*max(page, 0))
	}
	var args []any
	if filter != "" {
		s += and + "LOWER(" + name + ") LIKE LOWER(" + mark + ") ESCAPE '!'"
		args = append(args, "%"+likeEscape.Replace(filter)+"%")
	}
	return s + tail, args
}

// A table's primary key columns in the key's order, read from the catalog before its
// page: one lookup per engine. A failure leaves the headers unmarked and the page in
// the order of every column (rowOrder()).
func primaryKey(ctx context.Context, tx *sql.Tx, q Request, name string) []string {
	s := "SELECT column_name FROM information_schema.key_column_usage WHERE constraint_name='PRIMARY' AND table_schema=? AND table_name=? ORDER BY ordinal_position"
	args := []any{q.Schema, q.Table}
	switch q.Conn.Engine {
	case "postgres":
		// indkey also lists a key's INCLUDE columns, after its own: only the first
		// indnkeyatts are the key. Read through to_jsonb, that column is null before
		// PostgreSQL 11, which has no INCLUDE, and the lookup still runs there.
		s = "SELECT a.attname FROM pg_index i CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY AS k(attnum, n) JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.attnum WHERE i.indisprimary AND i.indrelid=to_regclass($1) AND k.n <= COALESCE((to_jsonb(i)->>'indnkeyatts')::int, i.indnatts) ORDER BY k.n"
		args = []any{name}
		// An error ends a PostgreSQL transaction, and the page comes after this: a
		// savepoint keeps it going.
		if _, err := tx.ExecContext(ctx, "SAVEPOINT primary_key"); err != nil {
			return nil
		}
		keys, err := readKeys(ctx, tx, s, args)
		if err != nil {
			tx.ExecContext(ctx, "ROLLBACK TO SAVEPOINT primary_key")
			return nil
		}
		tx.ExecContext(ctx, "RELEASE SAVEPOINT primary_key")
		return keys
	case "sqlite":
		s, args = "SELECT name FROM pragma_table_info(?) WHERE pk>0 ORDER BY pk", []any{q.Table}
	case "oracle":
		s = "SELECT cc.column_name FROM all_constraints c JOIN all_cons_columns cc ON cc.owner=c.owner AND cc.constraint_name=c.constraint_name WHERE c.constraint_type='P' AND c.owner=:1 AND c.table_name=:2 ORDER BY cc.position"
		args = []any{q.Schema, q.Table}
	}
	keys, _ := readKeys(ctx, tx, s, args)
	return keys
}

func readKeys(ctx context.Context, tx *sql.Tx, s string, args []any) ([]string, error) {
	rows, err := tx.QueryContext(ctx, s, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var keys []string
	for rows.Next() {
		var key string
		if err = rows.Scan(&key); err != nil {
			return nil, err
		}
		keys = append(keys, key)
	}
	if err = rows.Err(); err != nil {
		return nil, err
	}
	return keys, nil
}

// The order of a table's pages, which must be unique: without one, LIMIT and OFFSET may
// show a row twice and another never. `sort` is a column's number, negative for
// descending, 0 for none. Then come the primary key's columns or, in a table without
// one, every column: PostgreSQL's as text, since some of its types have no order.
func rowOrder(sort int, keys, names []string, pg bool, quote func(string) string) string {
	var by []string
	if sort != 0 {
		dir := " ASC"
		if sort < 0 {
			sort, dir = -sort, " DESC"
		}
		by = append(by, fmt.Sprintf("%d%s", sort, dir))
	}
	for _, k := range keys {
		by = append(by, quote(k))
	}
	if len(keys) == 0 {
		for i, col := range names {
			if pg {
				by = append(by, "CAST("+quote(col)+" AS TEXT)")
			} else {
				by = append(by, fmt.Sprint(i+1))
			}
		}
	}
	if len(by) == 0 {
		return ""
	}
	return " ORDER BY " + strings.Join(by, ",")
}

// Use native ordering only for types known to support it. An unfamiliar PostgreSQL
// type may have a user-defined operator class, but a failed ORDER BY must not hide the grid.
func sortableColumn(engine, typ string) bool {
	switch engine {
	case "postgres":
		switch typ {
		case "INT2", "INT4", "INT8", "FLOAT4", "FLOAT8", "NUMERIC", "TEXT", "NAME", "VARCHAR", "BPCHAR", "CHAR", "BOOL",
			"DATE", "TIME", "TIMETZ", "TIMESTAMP", "TIMESTAMPTZ", "INTERVAL", "UUID", "INET", "CIDR", "MACADDR", "MACADDR8",
			"MONEY", "BIT", "VARBIT", "BYTEA", "OID", "JSONB":
			return true
		}
		return false
	case "oracle":
		switch typ {
		case "CHAR", "NCHAR", "VARCHAR", "VARCHAR2", "NVARCHAR2", "NUMBER", "FLOAT", "IBFLOAT", "IBDOUBLE", "BFLOAT", "BDOUBLE", "RAW",
			"DATE", "TIMESTAMP", "TIMESTAMPDTY", "TIMESTAMPTZ", "TIMESTAMPTZ_DTY", "TIMESTAMPLTZ", "TIMESTAMPLTZ_DTY", "TIMETZ",
			"INTERVALYM_DTY", "INTERVALDS_DTY", "ROWID", "UROWID":
			return true
		}
		return false
	case "mysql", "mariadb":
		return typ != "GEOMETRY"
	default:
		return true
	}
}

func filterExpression(engine, col, typ string) string {
	if engine != "sqlite" && binaryColumn(engine, typ) {
		return ""
	}
	switch engine {
	case "oracle":
		switch typ {
		case "CLOB", "NCLOB", "OCICLOBLOCATOR":
			return "DBMS_LOB.SUBSTR(" + col + ", 1000, 1)"
		case "DATE", "TIMESTAMP", "TIMESTAMPDTY", "TIMESTAMPTZ", "TIMESTAMPTZ_DTY", "TIMESTAMPLTZ", "TIMESTAMPLTZ_DTY", "TIMETZ":
			return "TO_CHAR(" + col + ", 'YYYY-MM-DD HH24:MI:SS')"
		case "CHAR", "NCHAR", "VARCHAR", "VARCHAR2", "NVARCHAR2", "NUMBER", "FLOAT", "IBFLOAT", "IBDOUBLE", "BFLOAT", "BDOUBLE":
			return "CAST(" + col + " AS VARCHAR2(4000))"
		}
		return ""
	case "mysql", "mariadb":
		if typ == "GEOMETRY" {
			return ""
		}
		return "CAST(" + col + " AS CHAR)"
	default:
		return "CAST(" + col + " AS TEXT)"
	}
}

// A page, its count and a deferred cell use the same filter and binding order.
func tableFilter(engine, filter string, names, types []string, quote func(string) string) (string, []any) {
	if filter == "" {
		return "", nil
	}
	var parts []string
	var args []any
	for i, col := range names {
		expr := filterExpression(engine, quote(col), types[i])
		if expr == "" {
			continue
		}
		parts = append(parts, expr+" LIKE "+bind(engine, len(args)+1))
		args = append(args, "%"+filter+"%")
	}
	if len(parts) == 0 {
		return " WHERE 1=0", nil
	}
	return " WHERE (" + strings.Join(parts, " OR ") + ")", args
}

func pageClause(oracle bool, offset, limit int) string {
	if oracle {
		return fmt.Sprintf(" OFFSET %d ROWS FETCH NEXT %d ROWS ONLY", offset, limit)
	}
	return fmt.Sprintf(" LIMIT %d OFFSET %d", limit, offset)
}

func browse(ctx context.Context, tx *sql.Tx, q Request) (Result, error) {
	pg := q.Conn.Engine == "postgres"
	lite := q.Conn.Engine == "sqlite"
	ora := q.Conn.Engine == "oracle"
	run := func(s string, args ...any) (Result, error) {
		rows, e := tx.QueryContext(ctx, s, args...)
		return grid(q.Conn, rows, e)
	}
	if q.Action == "tables" || q.Action == "suggest" && q.Table == "" {
		s, args := tablesQuery(q.Conn.Engine, q.Filter, q.Page)
		return run(s, args...)
	}
	delim := "\x60"
	if pg || lite || ora {
		delim = "\x22"
	}
	quote := func(s string) string { return delim + strings.ReplaceAll(s, delim, delim+delim) + delim }
	name := quote(q.Schema) + "." + quote(q.Table)
	if q.Action == "suggest" && q.Schema == "" {
		// Resolve unqualified aliases through the engine's search path, just as
		// the FROM item does (current_schema can hide a later schema).
		name = quote(q.Table)
	}
	if q.Action == "ddl" {
		return tableDDL(ctx, tx, q, name)
	}
	exporting := tableExportAction(q.Action)
	if q.Action == "export-columns" && len(q.Columns) == 0 {
		return Result{}, errors.New("choose columns for the export")
	}
	if exporting && q.Action != "export-columns" && q.Columns != nil {
		return Result{}, errors.New("selected export columns require the export-columns action")
	}
	if q.Action == "export" {
		// Legacy requests are whole-table CSV only. New clients use a new action
		// so older engines cannot silently export all rows for a filtered request.
		q.Filtered, q.Format = false, "csv"
	}
	if exporting && !q.Filtered {
		q.Filter, q.Rules = "", nil
	}
	// A table's columns and, from the same statement, the driver's names of their types.
	empty := " LIMIT 0"
	if ora {
		empty = " WHERE 1=0"
	}
	columns := func() ([]string, []string, error) {
		cols, e := tx.QueryContext(ctx, "SELECT * FROM "+name+empty)
		if e != nil {
			return nil, nil, e
		}
		defer cols.Close()
		ct, e := cols.ColumnTypes()
		if e != nil {
			return nil, nil, e
		}
		names, types := make([]string, len(ct)), make([]string, len(ct))
		for i, t := range ct {
			names[i], types[i] = t.Name(), strings.ToUpper(t.DatabaseTypeName())
		}
		return names, types, nil
	}
	if q.Action == "suggest" {
		names, _, err := columns()
		return Result{Columns: names}, err
	}
	saving := q.Action == "save-cell"
	if q.Action == "data" || q.Action == "count" || q.Action == "cell" || saving || exporting {
		var names, types []string
		var e error
		if q.Action == "data" || q.Action == "cell" || saving || q.Columns != nil || exporting && lite || q.Filter != "" || len(q.Rules) != 0 {
			if names, types, e = columns(); e != nil {
				return Result{}, e
			}
		}
		kinds := make([]string, len(types))
		for i, typ := range types {
			kinds[i] = columnKind(q.Conn.Engine, typ)
		}
		where, args := tableFilter(q.Conn.Engine, q.Filter, names, types, quote)
		where, args, e = appendColumnRules(q.Conn.Engine, where, args, q.Rules, names, kinds, quote)
		if e != nil {
			return Result{}, e
		}
		if q.Action == "count" {
			var n int64
			if e = tx.QueryRowContext(ctx, "SELECT COUNT(*) FROM "+name+where, args...).Scan(&n); e != nil {
				return Result{}, e
			}
			return Result{Total: &n}, nil
		}
		// SQLite's driver converts a declared DATE/DATETIME to time.Time, merging
		// distinct stored strings. Unary + preserves the value and clears its declared
		// type for the driver. Keep the declared type separately for the grid header.
		visible, e := selectedColumns(q.Columns, names)
		if e != nil {
			return Result{}, e
		}
		orderQuote := quote
		cellProjection := func(i int) string { return quote(names[i]) }
		rawTemporal := lite && slices.ContainsFunc(kinds, func(kind string) bool { return sqliteTemporal(q.Conn.Engine, kind) })
		if rawTemporal {
			orderQuote = func(s string) string { return name + "." + quote(s) }
			cellProjection = func(i int) string {
				col := orderQuote(names[i])
				if sqliteTemporal(q.Conn.Engine, kinds[i]) {
					return "+" + col + " AS " + quote(names[i])
				}
				return col
			}
		}
		if exporting {
			return exportQueryRows(ctx, tx, q, "SELECT "+projectionSQL(names, visible, cellProjection)+" FROM "+name+where, args)
		}
		if q.Page < 0 || q.Page > 10_000_000 {
			return Result{}, errors.New("invalid page")
		}
		sortable := make([]bool, len(types))
		for i, typ := range types {
			sortable[i] = sortableColumn(q.Conn.Engine, typ)
		}
		keys := primaryKey(ctx, tx, q, name)
		keyCols := keyColumns(keys, names, types)
		col := -1
		if q.Action == "cell" || saving {
			if q.ColumnName != "" {
				col = slices.Index(names, q.ColumnName)
			} else if !saving && q.Column > 0 && q.Column <= len(visible) {
				col = visible[q.Column-1]
			}
			if saving && len(q.RowKey) == 0 {
				return Result{}, errors.New("saving a value requires a usable primary key")
			}
			if col < 0 || !saving && (q.Row < 0 || q.Row >= 100 || len(q.CellToken) != 65) {
				return Result{}, errors.New("invalid cell selection; refresh the Data page")
			}
			if len(q.RowKey) != 0 {
				where, args, e = appendRowKey(q.Conn.Engine, where, args, q.RowKey, keyCols, quote)
				if e != nil {
					return Result{}, e
				}
				s := "SELECT " + cellProjection(col) + " FROM " + name + where + pageClause(ora, 0, 2)
				if saving {
					return saveCellFile(ctx, tx, q, s, args)
				}
				rows, e := tx.QueryContext(ctx, s, args...)
				return readDeferredCell(q, rows, e, 0, true)
			}
		}
		sort, cleared := q.Sort, false
		first := ""
		if q.SortBy != nil {
			sort = 0
			i := slices.Index(names, q.SortBy.Column)
			if i < 0 || !sortable[i] {
				if q.Action == "cell" {
					return Result{}, errors.New("the page sort changed; refresh the Data page")
				}
				cleared = true
			} else {
				first = orderQuote(names[i]) + " ASC"
				if q.SortBy.Desc {
					first = orderQuote(names[i]) + " DESC"
				}
			}
		} else if sort != 0 {
			if n := max(sort, -sort); n < 1 || n > len(visible) || !sortable[visible[n-1]] {
				return Result{}, errors.New("cannot sort by this column")
			}
		}
		shownNames, shownTypes := projected(names, visible), projected(types, visible)
		order := rowOrder(sort, keys, shownNames, pg, orderQuote)
		if ora {
			order = oraOrder(sort, keys, shownTypes)
		}
		if first != "" {
			if order == "" {
				order = " ORDER BY " + first
			} else {
				order = " ORDER BY " + first + "," + strings.TrimPrefix(order, " ORDER BY ")
			}
		}
		offset := 100 * q.Page
		if q.Action == "cell" {
			index := slices.Index(visible, col)
			if index < 0 {
				return Result{}, errors.New("cell is not in the current projection; refresh the Data page")
			}
			s := "SELECT " + projectionSQL(names, visible, cellProjection) + " FROM " + name + where + order
			rows, e := tx.QueryContext(ctx, s+pageClause(ora, offset+q.Row, 1), args...)
			return readDeferredCell(q, rows, e, index, false)
		}
		selected := withLocatorColumns(visible, keyCols, kinds)
		selectedTypes := projected(types, selected)
		options := gridOptions{deferLarge: true, hiddenKeys: len(selected) - len(visible),
			keys: keyColumns(keys, projected(names, selected), selectedTypes)}
		if rawTemporal {
			options.types = selectedTypes
		}
		s := "SELECT " + projectionSQL(names, selected, cellProjection) + " FROM " + name + where + order
		rows, e := tx.QueryContext(ctx, s+pageClause(ora, offset, 101), args...)
		r, e := readGrid(q.Conn, rows, e, options)
		r.AvailableColumns = names
		r.Keys, r.Sortable, r.ColumnKinds, r.SortCleared = keys, projected(sortable, visible), projected(kinds, visible), cleared
		return r, e
	}
	return metadataPage(ctx, tx, q, name)
}

// The order of an Oracle page: the sorted column, then the key's columns; a table without a
// key by its columns that have an order, each by its position (a LOB, a LONG or an XML value
// has none, and sorting on one is an error there; a column left out keeps its position).
func oraOrder(sort int, keys, types []string) string {
	var by []string
	if sort != 0 {
		dir := " ASC"
		if sort < 0 {
			sort, dir = -sort, " DESC"
		}
		by = append(by, fmt.Sprintf("%d%s", sort, dir))
	}
	for _, k := range keys {
		by = append(by, "\x22"+strings.ReplaceAll(k, "\x22", "\x22\x22")+"\x22")
	}
	if len(keys) == 0 {
		for i, t := range types {
			if sortableColumn("oracle", t) {
				by = append(by, strconv.Itoa(i+1))
			}
		}
	}
	if len(by) == 0 {
		return ""
	}
	return " ORDER BY " + strings.Join(by, ",")
}
