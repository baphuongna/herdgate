package main

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

var (
	destructive = regexp.MustCompile("(?i)^(DROP|TRUNCATE)\\s+(?:TABLE\\s+)?([a-z_][a-z_0-9]*)$")
	// Only preview single-table changes with literal assignments and simple predicates.
	literal = `(?:-?[0-9]+(?:[.][0-9]+)?|'(?:[^'\\]|'')*'|NULL|TRUE|FALSE)`
	ident   = `[a-z_][a-z_0-9]*`
	simple  = regexp.MustCompile(`(?i)^(?:UPDATE\s+(` + ident + `)\s+SET\s+` + ident + `\s*=\s*` + literal + `|DELETE\s+FROM\s+(` + ident + `))(\s+WHERE\s+` + ident + `\s*(?:=|<>|!=|<=|>=|<|>)\s*` + literal + `)?$`)
)

type classifiedStatement struct {
	Result
	sql         string
	previewFrom string
	returning   bool
	bindings    queryParameters
}

// Restrict the input before asking the connected engine to compile it.
// Never run batches or client commands. Quoted data is not SQL policy input.
func classify(q Request) (classifiedStatement, error) {
	p, err := scanStatement(q.Conn.Engine, q.SQL)
	if err != nil {
		return classifiedStatement{}, err
	}
	return classifyParts(q, p)
}

func classifyParts(q Request, p statementParts) (classifiedStatement, error) {
	r := classifiedStatement{sql: p.text}
	op := p.op
	// Exports and bound reads share the narrower SELECT policy. Parameter values
	// never participate in classification and cannot turn a read into a write.
	readSelect := p.outerSelect && (op == "SELECT" || op == "WITH") &&
		!(op == "WITH" && (p.words["FUNCTION"] || p.words["PROCEDURE"])) &&
		!(p.words["FOR"] && p.words["SHARE"])
	if !readSelect {
		switch q.Action {
		case "describe-select", "export-select", "export-select-bound":
			return r, errors.New("file export requires one read-only SELECT")
		case "run-bound":
			return r, errors.New("parameters require one read-only SELECT")
		}
	}
	switch op {
	case "SELECT", "WITH":
		for _, keyword := range []string{"INTO", "INSERT", "DELETE", "UPDATE", "REPLACE", "MERGE", "LOAD_FILE", "COPY", "LOCK"} {
			if p.words[keyword] {
				return r, errors.New("unsupported read or nested write")
			}
		}
		if len(p.markers) != 0 || p.unsupportedBind {
			if !readSelect {
				return r, errors.New("parameters require one read-only SELECT")
			}
			bindings, err := parameterPlan(q.Conn.Engine, p.markers, p.unsupportedBind)
			if err != nil {
				return r, err
			}
			r.bindings = bindings
		}
		return r, nil
	case "UPDATE", "DELETE", "INSERT":
		if p.outerReturning {
			switch q.Conn.Engine {
			case "sqlite", "postgres":
				r.returning = true
			case "mariadb":
				if op == "UPDATE" {
					return r, errors.New("UPDATE RETURNING is unsupported on MariaDB")
				}
				r.returning = true
			default:
				return r, errors.New("RETURNING is unsupported on this engine")
			}
		}
		if op != "INSERT" {
			r.Warning = "Check the filter before applying changes."
			if !p.outerWhere {
				r.Warning = "No WHERE clause. This may affect every row."
			}
			if m := simple.FindStringSubmatch(p.withoutComments); m != nil {
				r.previewFrom = " FROM " + m[1] + m[2] + m[3]
				r.Preview = "SELECT *" + r.previewFrom + previewLimit(q.Conn.Engine, 100)
			}
		}
	case "DROP", "TRUNCATE":
		m := destructive.FindStringSubmatch(p.withoutComments)
		if m == nil || op == "DROP" && len(strings.Fields(p.withoutComments)) != 3 {
			return r, errors.New("only simple DROP TABLE or TRUNCATE statements are supported")
		}
		r.Target = m[2]
		r.Warning = "This may permanently remove all data."
	default:
		return r, errors.New("unsupported statement")
	}
	if len(p.markers) != 0 || p.unsupportedBind {
		return r, errors.New("parameters are not supported for writes")
	}
	r.Write = op
	return r, nil
}

func previewLimit(engine string, rows int) string {
	if engine == "oracle" {
		return fmt.Sprintf(" OFFSET 0 ROWS FETCH FIRST %d ROWS ONLY", rows)
	}
	return " LIMIT " + strconv.Itoa(rows)
}

type querier interface {
	QueryRowContext(context.Context, string, ...any) *sql.Row
}

// How far apart two readings of a MySQL or MariaDB start time may be and still be one start.
const startSlack = 3

// Which database a statement reaches: the SQLite file itself (not its path), or the
// server and database answering on the port, since it last started. A write's token
// holds it, so a write reviewed on one database is refused on another that took its
// place: a file replaced at the same path, another server or a restart on the port.
// Rows changing don't alter it. The first is the reading; the others count as the same
// database too (a MySQL or MariaDB start time is known to a second or two).
func identities(ctx context.Context, db querier, c Connection) ([]string, error) {
	switch c.Engine {
	case "sqlite":
		id, err := fileID(c.Database)
		return []string{id}, err
	case "postgres":
		var s string
		err := db.QueryRowContext(ctx, "SELECT CAST(pg_postmaster_start_time() AS TEXT) || ' ' || CAST(oid AS TEXT) FROM pg_database WHERE datname=current_database()").Scan(&s)
		return []string{s}, err
	case "oracle":
		return oracleIdentities(ctx, db)
	}
	// MySQL and MariaDB keep no start time: it is now less the uptime, both in whole
	// seconds and read one after the other.
	var name, uptime, host, dir, version string
	var now int64
	if err := db.QueryRowContext(ctx, "SHOW GLOBAL STATUS LIKE 'Uptime'").Scan(&name, &uptime); err != nil {
		return nil, err
	}
	if err := db.QueryRowContext(ctx, "SELECT @@hostname, @@datadir, @@version, UNIX_TIMESTAMP()").Scan(&host, &dir, &version, &now); err != nil {
		return nil, err
	}
	up, err := strconv.ParseInt(uptime, 10, 64)
	if err != nil {
		return nil, fmt.Errorf("server uptime %q: %w", uptime, err)
	}
	// MySQL's own id for the server. MariaDB has none: it answers with an error, which
	// a transaction there survives.
	var uuid string
	if db.QueryRowContext(ctx, "SELECT @@server_uuid").Scan(&uuid) != nil {
		uuid = ""
	}
	ids := []string{}
	for _, d := range []int64{0, -1, 1, -2, 2, -startSlack, startSlack} {
		ids = append(ids, fmt.Sprintf("%s %s %s %s %d", host, dir, version, uuid, now-up+d))
	}
	return ids, nil
}

// The running Oracle instance and pluggable database. GET_TIME measures elapsed
// time; it does not identify the instance's startup. If the account cannot read
// the actual startup time, refuse to issue or accept a write review.
func oracleIdentities(ctx context.Context, db querier) ([]string, error) {
	var id string
	const q = "SELECT SYS_CONTEXT('USERENV','DB_UNIQUE_NAME') || ' ' || SYS_CONTEXT('USERENV','CON_NAME') || ' ' || " +
		"instance_name || ' ' || host_name || ' ' || TO_CHAR(startup_time, 'YYYYMMDDHH24MISS') FROM v$instance"
	if err := db.QueryRowContext(ctx, q).Scan(&id); err != nil {
		if strings.Contains(err.Error(), "ORA-00942") || strings.Contains(err.Error(), "ORA-01031") {
			return nil, fmt.Errorf("Oracle write review requires read access to SYS.V_$INSTANCE: %w", err)
		}
		return nil, err
	}
	return []string{id}, nil
}

// go-ora's PrepareContext only creates a client-side statement. Parse reads and
// DML on the server without executing them. DBMS_SQL.PARSE can execute DDL, so
// the supported DDL goes through a catalog check instead, never through PARSE.
func oracleValidate(ctx context.Context, tx *sql.Tx, q Request, r *Result) error {
	switch r.Write {
	case "DROP", "TRUNCATE":
		var found int
		err := tx.QueryRowContext(ctx, "SELECT 1 FROM all_tables WHERE owner=SYS_CONTEXT('USERENV','CURRENT_SCHEMA') AND table_name=UPPER(:1)", r.Target).Scan(&found)
		if errors.Is(err, sql.ErrNoRows) {
			return fmt.Errorf("table %s was not found in the current schema", r.Target)
		}
		if err != nil {
			return err
		}
		r.Message = "Target found; Oracle checks this DDL on execution"
		return nil
	case "", "INSERT", "UPDATE", "DELETE":
		const parse = `DECLARE
  cursor_id INTEGER := DBMS_SQL.OPEN_CURSOR;
BEGIN
  DBMS_SQL.PARSE(cursor_id, :1, DBMS_SQL.NATIVE);
  DBMS_SQL.CLOSE_CURSOR(cursor_id);
EXCEPTION WHEN OTHERS THEN
  IF DBMS_SQL.IS_OPEN(cursor_id) THEN DBMS_SQL.CLOSE_CURSOR(cursor_id); END IF;
  RAISE;
END;`
		if _, err := tx.ExecContext(ctx, parse, q.SQL); err != nil {
			return err
		}
		r.Message = "Statement parsed by Oracle"
		return nil
	default:
		return errors.New("unsupported Oracle validation")
	}
}

// The confirmation digests of a write: the connection, the statement and the database it
// reaches, one for each reading of that database (identities()). The first is the token.
func tokens(q Request, ids []string) []string {
	var out []string
	for _, id := range ids {
		b, _ := json.Marshal([]any{q.Conn, q.SQL, id})
		out = append(out, fmt.Sprintf("%x", sha256.Sum256(b)))
	}
	return out
}

func execute(ctx context.Context, q Request) (result Result, err error) {
	var r Result
	q.Conn.Host = hostOf(q.Conn)
	if q.Password != nil {
		if q.Action != "test" {
			return r, errors.New("draft passwords are only accepted by Test connection")
		}
		// Never return a draft password in a driver message.
		defer func() {
			if err != nil && *q.Password != "" {
				err = errors.New(strings.ReplaceAll(err.Error(), *q.Password, "[redacted]"))
			}
		}()
	}
	bound := q.Action == "run-bound" || q.Action == "export-select-bound"
	if !bound && q.Bindings != nil {
		return r, errors.New("parameter values are accepted only for bound SELECT actions")
	}
	var args []any
	custom, returning := false, false
	preview := q.Action == "preview-write" || q.Action == "count-preview"
	var previewFrom string
	switch q.Action {
	case "statement-at":
		if q.Caret == nil {
			return r, errors.New("place the caret in a SQL statement")
		}
		text, err := statementAt(q.Conn.Engine, q.SQL, *q.Caret)
		return Result{Statement: text}, err
	case "validate", "run", "explain", "apply", "describe-select", "export-select", "run-bound", "export-select-bound", "preview-write", "count-preview":
		custom = true
		statement, err := classify(q)
		if err != nil {
			return Result{}, err
		}
		r, q.SQL, returning = statement.Result, statement.sql, statement.returning
		if preview {
			previewFrom = statement.previewFrom
			if previewFrom == "" {
				return Result{}, errors.New("no read-only preview for this statement")
			}
		}
		params := statement.bindings
		switch {
		case bound:
			args, err = params.bind(q.Bindings)
			if err != nil {
				return Result{}, err
			}
			q.Action = strings.TrimSuffix(q.Action, "-bound")
		case q.Action == "describe-select", q.Action == "run" && len(params.labels) > 0:
			// Discovery never opens a connection or issues a review token.
			return Result{Parameters: params.labels}, nil
		case len(params.labels) > 0:
			if q.Action == "validate" {
				return Result{Message: "Enter parameter values with Run or Run to file"}, nil
			}
			return Result{}, errors.New("parameter values are supported through Run and Run to file")
		}
	case "test":
		// Use the same read-only catalog query that opening a connection needs.
		q.Action, q.SQL, q.Page = "tables", "", 0
	case "tables", "data", "count", "structure", "indexes", "relations", "cell", "ddl", "export", "export-rows", "export-columns", "save-cell", "suggest":
		q.SQL = ""
	default:
		return r, errors.New("unknown action")
	}
	write := q.Action == "apply"
	again := errors.New("review the statement and connection again")
	if (write || preview) && (r.Write == "" || q.Confirm == "" || r.Target != q.Typed) {
		return Result{}, again
	}
	db, err := q.Conn.openWithPassword(write, q.Password)
	if err != nil {
		return Result{}, err
	}
	defer db.Close()
	sqlite := q.Conn.Engine == "sqlite"
	// go-ora rejects the ReadOnly flag. An Oracle read runs in an ordinary
	// transaction, which is rolled back when the request ends.
	oracle := q.Conn.Engine == "oracle"
	// MySQL and MariaDB reject even COM_STMT_PREPARE for DML in a
	// read-only transaction. Compile and immediately close the handle.
	// No execute command is sent on this path.
	mysql := q.Conn.Engine == "mysql" || q.Conn.Engine == "mariadb"
	if mysql && !write && !preview && r.Write != "" {
		ids, err := identities(ctx, db, q.Conn)
		if err != nil {
			return Result{}, err
		}
		r.Token = tokens(q, ids)[0]
		stmt, err := db.PrepareContext(ctx, q.SQL)
		if err != nil {
			return Result{}, err
		}
		r.Message = "Statement prepared successfully"
		if err = stmt.Close(); err != nil {
			return Result{}, err
		}
		if q.Action != "explain" {
			return r, nil
		}
		if r.Preview == "" {
			return Result{}, errors.New("no read-only plan for this write")
		}
		q.SQL = r.Preview
	}
	// A SQLite file is read by its path both before the transaction opens it and after:
	// one replaced in between could be what a token names, and not what was read.
	before := ""
	if sqlite && r.Write != "" {
		if before, err = fileID(q.Conn.Database); err != nil {
			return Result{}, err
		}
	}
	tx, err := db.BeginTx(ctx, &sql.TxOptions{ReadOnly: !write && !sqlite && !oracle})
	if err != nil {
		return Result{}, err
	}
	defer tx.Rollback()
	if !custom {
		return browse(ctx, tx, q)
	}
	if q.Action == "export-select" {
		return exportQueryRows(ctx, tx, q, q.SQL, args)
	}
	if oracle && (q.Action == "validate" || q.Action == "run" && r.Write != "") {
		if err := oracleValidate(ctx, tx, q, &r); err != nil {
			return Result{}, err
		}
		if q.Action == "validate" {
			return r, nil
		}
	}
	// Taken once the transaction holds the connection: what it reaches is what the write changes.
	if r.Write != "" && !(oracle && q.Action == "explain") {
		ids, err := identities(ctx, tx, q.Conn)
		if err != nil {
			return Result{}, err
		}
		if sqlite && ids[0] != before {
			return Result{}, errors.New("the database file changed while it was read: run the statement again")
		}
		t := tokens(q, ids)
		r.Token = t[0]
		if (write || preview) && !slices.Contains(t, q.Confirm) {
			return Result{}, again
		}
		if oracle && q.Action == "run" {
			return r, nil
		}
	}
	// Only the generated reads run here. One extra row tells the grid whether the
	// matching set exceeds the preview; a count is a separate, optional snapshot.
	if preview {
		if q.Action == "count-preview" {
			var total int64
			if err := tx.QueryRowContext(ctx, "SELECT COUNT(*)"+previewFrom).Scan(&total); err != nil {
				return Result{}, err
			}
			return Result{Total: &total}, nil
		}
		rows, err := tx.QueryContext(ctx, "SELECT *"+previewFrom+previewLimit(q.Conn.Engine, 101))
		return grid(q.Conn, rows, err)
	}
	// SQLite's driver prepares lazily. EXPLAIN forces compilation without stepping the original.
	if sqlite {
		rows, e := tx.QueryContext(ctx, "EXPLAIN "+q.SQL, args...)
		if e != nil {
			return Result{}, e
		}
		rows.Close()
	}
	if q.Action == "explain" {
		if r.Target != "" {
			return Result{}, errors.New("no plan available for this statement")
		}
		prefix := "EXPLAIN "
		if sqlite {
			prefix = "EXPLAIN QUERY PLAN "
		}
		if oracle {
			// EXPLAIN PLAN writes the statement's plan into PLAN_TABLE; DBMS_XPLAN reads it.
			if _, err = tx.ExecContext(ctx, "EXPLAIN PLAN FOR "+q.SQL); err != nil {
				return Result{}, err
			}
			rows, e := tx.QueryContext(ctx, "SELECT plan_table_output FROM TABLE(DBMS_XPLAN.DISPLAY())")
			return grid(q.Conn, rows, e)
		}
		planRows, e := tx.QueryContext(ctx, prefix+q.SQL)
		plan, err := grid(q.Conn, planRows, e)
		if mysql && r.Write != "" {
			plan.Message = "Plan for preview SELECT only"
		}
		return plan, err
	}
	stmt, err := tx.PrepareContext(ctx, q.SQL)
	if err != nil {
		return Result{}, err
	}
	defer stmt.Close()
	if write {
		var out Result
		message := r.Write + " complete"
		if returning {
			var n int64
			rows, e := stmt.QueryContext(ctx)
			out, err = readGrid(q.Conn, rows, e, gridOptions{returned: &n})
			if err != nil {
				return Result{}, err
			}
			if len(out.Columns) == 0 {
				return Result{}, errors.New("RETURNING did not produce a result set")
			}
			message += fmt.Sprintf(" · %d affected", n)
			if out.More {
				message += fmt.Sprintf(" · showing %d returned", len(out.Rows))
			}
		} else {
			result, e := stmt.ExecContext(ctx)
			if e != nil {
				return Result{}, e
			}
			if n, e := result.RowsAffected(); e == nil {
				message += fmt.Sprintf(" · %d affected", n)
			} else {
				message += " · affected row count unavailable"
			}
		}
		if err = tx.Commit(); err != nil {
			return Result{}, err
		}
		out.Message = message
		return out, nil
	}
	if r.Write != "" || q.Action == "validate" {
		r.Message = "Statement prepared successfully"
		return r, nil
	}
	rows, e := stmt.QueryContext(ctx, args...)
	return grid(q.Conn, rows, e)
}
