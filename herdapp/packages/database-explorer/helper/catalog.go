package main

import (
	"context"
	"database/sql"
	"errors"
	"strings"
)

type tableLink struct {
	Schema, Table string
}

func metadataPage(ctx context.Context, tx *sql.Tx, q Request, qualified string) (Result, error) {
	if q.Page < 0 || q.Page > 10_000 {
		return Result{}, errors.New("invalid metadata page")
	}
	if q.Action == "relations" {
		return relationPage(ctx, tx, q)
	}
	var query string
	args := []any{q.Schema, q.Table}
	switch q.Conn.Engine {
	case "sqlite":
		args = []any{q.Table}
		if q.Action == "structure" {
			query = "SELECT * FROM pragma_table_xinfo(?, 'main') WHERE hidden != 1 ORDER BY cid"
		} else {
			// One row per index. index_xinfo includes auxiliary columns on some
			// table layouts; only true index keys belong in the displayed list.
			query = `SELECT i.name AS index_name, i."unique" AS is_unique, i.origin, i.partial,
				(SELECT group_concat(key_part, ', ') FROM (
					SELECT CASE x.cid WHEN -2 THEN '(expression)' WHEN -1 THEN 'rowid' ELSE x.name END ||
						CASE x."desc" WHEN 1 THEN ' DESC' ELSE ' ASC' END AS key_part
					FROM pragma_index_xinfo(i.name, 'main') x WHERE x."key" = 1 ORDER BY x.seqno
				)) AS key_columns, obj.sql AS definition
				FROM pragma_index_list(?, 'main') i
				LEFT JOIN main.sqlite_schema obj ON obj.type='index' AND obj.name=i.name
				ORDER BY i.name`
		}
	case "postgres":
		if q.Action == "structure" {
			query = "SELECT column_name,data_type,is_nullable,column_default FROM information_schema.columns WHERE table_schema=$1 AND table_name=$2 ORDER BY ordinal_position"
		} else {
			query = "SELECT indexname,indexdef FROM pg_indexes WHERE schemaname=$1 AND tablename=$2 ORDER BY indexname"
		}
	case "oracle":
		query = oracleCatalog(q.Action)
	default:
		if q.Action == "structure" {
			query = "SELECT column_name,column_type AS data_type,is_nullable,column_default FROM information_schema.columns WHERE table_schema=? AND table_name=? ORDER BY ordinal_position"
		} else {
			query, args = "SHOW INDEX FROM "+qualified, nil
		}
	}
	rows, err := tx.QueryContext(ctx, query, args...)
	// Skip the earlier ordered rows via the driver. This also works for SHOW
	// INDEX and Oracle LONG defaults, which don't accept uniform LIMIT syntax.
	r, err := readGrid(q.Conn, rows, err, gridOptions{skip: 100 * q.Page})
	r.MetadataPage = true
	return r, err
}

func oracleCatalog(action string) string {
	if action == "structure" {
		return "SELECT column_name,data_type || CASE WHEN data_type IN ('CHAR','NCHAR','VARCHAR2','NVARCHAR2','RAW') THEN '(' || data_length || ')'" +
			" WHEN data_type='NUMBER' AND data_precision IS NOT NULL THEN '(' || data_precision || CASE WHEN data_scale>0 THEN ',' || data_scale ELSE '' END || ')' ELSE '' END AS data_type," +
			" CASE WHEN nullable='Y' THEN 'YES' ELSE 'NO' END AS is_nullable,data_default FROM all_tab_columns WHERE owner=:1 AND table_name=:2 ORDER BY column_id"
	}
	return "SELECT i.index_name,i.uniqueness,ic.column_position,ic.column_name,ic.descend AS direction,i.index_type FROM all_indexes i" +
		" JOIN all_ind_columns ic ON ic.index_owner=i.owner AND ic.index_name=i.index_name WHERE i.owner=:1 AND i.table_name=:2 ORDER BY i.index_name,ic.column_position"
}

// Relation queries yield one row per paired key column, sorted so the page
// can group composite foreign keys without parsing vendor DDL in the mod.
func relationQuery(engine string, incoming bool) string {
	switch engine {
	case "sqlite":
		if incoming {
			return `SELECT 'FK ' || f.id, 'main', src.name,
				COALESCE(NULLIF(f."to", ''), (SELECT p.name FROM pragma_table_info(f."table", 'main') p WHERE p.pk=f.seq+1)),
				f."from", f.on_update, f.on_delete
				FROM main.sqlite_schema src JOIN pragma_foreign_key_list(src.name, 'main') f
				WHERE src.type='table' AND f."table"=? COLLATE NOCASE ORDER BY src.name,f.id,f.seq`
		}
		return `SELECT 'FK ' || f.id, 'main', COALESCE(dst.name, f."table"), f."from",
			COALESCE(NULLIF(f."to", ''), (SELECT p.name FROM pragma_table_info(f."table", 'main') p WHERE p.pk=f.seq+1)),
			f.on_update, f.on_delete
			FROM pragma_foreign_key_list(?, 'main') f LEFT JOIN main.sqlite_schema dst ON dst.type='table' AND dst.name=f."table" COLLATE NOCASE
			ORDER BY f.id,f.seq`
	case "postgres":
		own, other, localColumn, remoteColumn := "src", "dst", "a", "b"
		if incoming {
			own, other, localColumn, remoteColumn = "dst", "src", "b", "a"
		}
		return strings.NewReplacer("{own}", own, "{other}", other, "{here}", localColumn, "{there}", remoteColumn).Replace(`
			SELECT f.conname, {other}_ns.nspname, {other}.relname, {here}.attname, {there}.attname,
				f.confupdtype::text, f.confdeltype::text
			FROM pg_constraint f
			JOIN pg_class src ON src.oid=f.conrelid JOIN pg_namespace src_ns ON src_ns.oid=src.relnamespace
			JOIN pg_class dst ON dst.oid=f.confrelid JOIN pg_namespace dst_ns ON dst_ns.oid=dst.relnamespace
			CROSS JOIN LATERAL unnest(f.conkey, f.confkey) WITH ORDINALITY AS pair(src_col, dst_col, position)
			JOIN pg_attribute a ON a.attrelid=src.oid AND a.attnum=pair.src_col
			JOIN pg_attribute b ON b.attrelid=dst.oid AND b.attnum=pair.dst_col
			WHERE f.contype='f' AND {own}_ns.nspname=$1 AND {own}.relname=$2
			ORDER BY {other}_ns.nspname,{other}.relname,f.conname,f.oid,pair.position`)
	case "oracle":
		own, other, localColumn, remoteColumn := "c", "r", "cc", "rc"
		if incoming {
			own, other, localColumn, remoteColumn = "r", "c", "rc", "cc"
		}
		return strings.NewReplacer("{own}", own, "{other}", other, "{here}", localColumn, "{there}", remoteColumn).Replace(`
			SELECT c.constraint_name, {other}.owner, {other}.table_name, {here}.column_name, {there}.column_name,
				NULL, c.delete_rule
			FROM all_constraints c
			JOIN all_cons_columns cc ON cc.owner=c.owner AND cc.constraint_name=c.constraint_name
			JOIN all_constraints r ON r.owner=c.r_owner AND r.constraint_name=c.r_constraint_name
			JOIN all_cons_columns rc ON rc.owner=r.owner AND rc.constraint_name=r.constraint_name AND rc.position=cc.position
			WHERE c.constraint_type='R' AND {own}.owner=:1 AND {own}.table_name=:2
			ORDER BY {other}.owner,{other}.table_name,c.constraint_name,cc.position`)
	default:
		ownPrefix, otherPrefix, localColumn, remoteColumn := "", "referenced_", "column_name", "referenced_column_name"
		if incoming {
			ownPrefix, otherPrefix, localColumn, remoteColumn = "referenced_", "", "referenced_column_name", "column_name"
		}
		return strings.NewReplacer("{own}", ownPrefix, "{other}", otherPrefix, "{here}", localColumn, "{there}", remoteColumn).Replace(`
			SELECT k.constraint_name, k.{other}table_schema, k.{other}table_name, k.{here}, k.{there}, r.update_rule, r.delete_rule
			FROM information_schema.key_column_usage k
			JOIN information_schema.referential_constraints r ON r.constraint_schema=k.constraint_schema
				AND r.constraint_name=k.constraint_name AND r.table_name=k.table_name
			WHERE k.referenced_table_name IS NOT NULL AND k.{own}table_schema=? AND k.{own}table_name=?
			ORDER BY k.{other}table_schema,k.{other}table_name,k.constraint_name,k.ordinal_position`)
	}
}

func pgRelationAction(v string) string {
	return map[string]string{"a": "NO ACTION", "r": "RESTRICT", "c": "CASCADE", "n": "SET NULL", "d": "SET DEFAULT"}[v]
}

type relationGroup struct {
	constraint string
	link       tableLink
	local      []string
	remote     []string
	update     string
	delete     string
}

func relationPage(ctx context.Context, tx *sql.Tx, q Request) (Result, error) {
	r := Result{Columns: []string{"direction", "constraint_name", "local_columns", "related_schema", "related_table", "related_columns", "on_update", "on_delete"}, MetadataPage: true}
	args := []any{q.Schema, q.Table}
	if q.Conn.Engine == "sqlite" {
		args = []any{q.Table}
	}
	skip, budget := q.Page*100, pageBudget
	for _, incoming := range []bool{false, true} {
		direction := "References"
		if incoming {
			direction = "Referenced by"
		}
		rows, err := tx.QueryContext(ctx, relationQuery(q.Conn.Engine, incoming), args...)
		if err != nil {
			return Result{}, err
		}
		err = readRelations(rows, q.Conn.Engine, func(group relationGroup) error {
			if skip > 0 {
				skip--
				return nil
			}
			if len(r.Rows) == 100 {
				r.More = true
				return errRelationPageFull
			}
			fields := []string{direction, group.constraint, strings.Join(group.local, ", "), group.link.Schema, group.link.Table,
				strings.Join(group.remote, ", "), group.update, group.delete}
			values := make([]any, len(fields))
			for i, field := range fields {
				budget -= len(field)
				values[i] = field
			}
			if budget < 0 {
				return errors.New("relation page exceeds 512 KiB")
			}
			r.Rows = append(r.Rows, values)
			r.Related = append(r.Related, group.link)
			return nil
		})
		if errors.Is(err, errRelationPageFull) {
			return r, nil
		}
		if err != nil {
			return Result{}, err
		}
	}
	return r, nil
}

var errRelationPageFull = errors.New("relation page full")

func readRelations(rows *sql.Rows, engine string, emit func(relationGroup) error) error {
	defer rows.Close()
	var current relationGroup
	for rows.Next() {
		var row relationGroup
		var from, to, up, del sql.NullString
		if err := rows.Scan(&row.constraint, &row.link.Schema, &row.link.Table, &from, &to, &up, &del); err != nil {
			return err
		}
		if len(current.local) == 0 || current.constraint != row.constraint || current.link != row.link {
			if len(current.local) != 0 {
				if err := emit(current); err != nil {
					return err
				}
			}
			current = row
			if engine == "postgres" {
				current.update, current.delete = pgRelationAction(up.String), pgRelationAction(del.String)
			} else {
				current.update, current.delete = up.String, del.String
			}
		}
		if !from.Valid {
			from.String = "(unavailable)"
		}
		if !to.Valid {
			to.String = "(unavailable)"
		}
		current.local = append(current.local, from.String)
		current.remote = append(current.remote, to.String)
	}
	if err := rows.Err(); err != nil {
		return err
	}
	if len(current.local) != 0 {
		return emit(current)
	}
	return nil
}
