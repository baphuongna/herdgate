package main

import (
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	pageBudget   = 512 * 1024
	inlineCell   = 64 * 1024
	inspectLimit = 1024 * 1024
	maxDeferred  = 2048 // Bound placeholder overhead even in extremely wide tables.
)

type binaryCell struct {
	Encoding string `json:"encoding"`
	Data     string `json:"data"`
	Bytes    int    `json:"bytes"`
}

type deferredCell struct {
	Encoding string `json:"encoding"`
	Bytes    int    `json:"bytes"`
	Binary   bool   `json:"binary"`
	Token    string `json:"token,omitempty"`
}

func binaryColumn(engine, typ string) bool {
	// SQLite distinguishes text and binary by storage class, not declared type.
	if engine == "sqlite" {
		return true
	}
	switch typ {
	case "BINARY", "VARBINARY", "BLOB", "TINYBLOB", "MEDIUMBLOB", "LONGBLOB", "BYTEA", "RAW", "LONGRAW", "LONGVARRAW", "VARRAW", "OCIBLOBLOCATOR", "OCIFILELOCATOR", "BIT":
		return true
	}
	return false
}

type cellValue struct {
	text string
	raw  []byte
	bin  bool
}

func readCell(c Connection, typ string, value any) cellValue {
	var v cellValue
	switch x := value.(type) {
	case []byte:
		if binaryColumn(c.Engine, typ) || !utf8.Valid(x) {
			return cellValue{raw: x, bin: true}
		}
		v.text = string(x)
	case float64:
		v.text = strconv.FormatFloat(x, 'f', -1, 64)
	case time.Time:
		if c.Engine == "oracle" {
			v.text = x.Format("2006-01-02 15:04:05.999999999")
		} else {
			v.text = fmt.Sprint(x)
		}
	default:
		v.text = fmt.Sprint(x)
	}
	if !utf8.ValidString(v.text) {
		return cellValue{raw: []byte(v.text), bin: true}
	}
	return v
}

func (v cellValue) size() int {
	if v.bin {
		return base64.StdEncoding.EncodedLen(len(v.raw))
	}
	return len(v.text)
}

func (v cellValue) wire() any {
	if v.bin {
		return binaryCell{Encoding: "base64", Data: base64.StdEncoding.EncodeToString(v.raw), Bytes: len(v.raw)}
	}
	return v.text
}

// Verify the value at the clicked position is unchanged when re-reading a page.
// A sort tie or a concurrent insert may have put another row there in the meantime.
func (v cellValue) token() string {
	if v.size() >= inspectLimit {
		return ""
	}
	prefix, raw := "b", v.raw
	if !v.bin {
		prefix, raw = "t", []byte(v.text)
	}
	sum := sha256.Sum256(raw)
	return prefix + hex.EncodeToString(sum[:])
}

func (v cellValue) deferred() deferredCell {
	n := len(v.text)
	if v.bin {
		n = len(v.raw)
	}
	return deferredCell{Encoding: "deferred", Bytes: n, Binary: v.bin, Token: v.token()}
}

func scanRow(rows *sql.Rows, count int) ([]any, error) {
	values := make([]any, count)
	ptr := make([]any, count)
	for i := range values {
		ptr[i] = &values[i]
	}
	return values, rows.Scan(ptr...)
}

func grid(c Connection, rows *sql.Rows, err error) (Result, error) {
	return readGrid(c, rows, err, gridOptions{})
}

type gridOptions struct {
	deferLarge bool
	keys       []keyColumn
	types      []string // The declared types when SQLite projects untranslated date/time values.
	hiddenKeys int      // Locator-only fields trail the displayed projection.
	skip       int      // Offset for ordered catalog results without portable SQL paging.
	returned   *int64   // A confirmed RETURNING write must drain and count its entire result set.
}

func readGrid(c Connection, rows *sql.Rows, err error, options gridOptions) (Result, error) {
	var r Result
	if err != nil {
		return r, err
	}
	defer rows.Close()
	types, err := rows.ColumnTypes()
	if err != nil {
		return r, err
	}
	visible := len(types) - options.hiddenKeys
	if visible < 0 {
		return r, errors.New("table columns changed; refresh the Data page")
	}
	names := make([]string, len(types))
	declared := make([]string, len(types))
	for i, typ := range types {
		names[i], declared[i] = typ.Name(), strings.ToUpper(typ.DatabaseTypeName())
		if len(options.types) == len(types) {
			declared[i] = options.types[i]
		}
	}
	r.Columns, r.Types = names[:visible], append([]string{}, declared[:visible]...)
	budget, deferred := pageBudget, 0
	for i := 0; i < options.skip; i++ {
		if !rows.Next() {
			return r, rows.Err()
		}
	}
readRows:
	for rows.Next() {
		if options.returned != nil {
			(*options.returned)++
			if r.More {
				continue
			}
		}
		if len(r.Rows) == 100 {
			r.More = true
			if options.returned != nil {
				continue
			}
			break
		}
		values, err := scanRow(rows, len(types))
		if err != nil {
			return r, err
		}
		cells := make([]any, visible)
		canSave := false
		for i, value := range values[:visible] {
			if value == nil {
				continue
			}
			v := readCell(c, declared[i], value)
			// A SQLite expression has no declared type. Infer from the storage class.
			if r.Types[i] == "" {
				switch value.(type) {
				case int64:
					r.Types[i] = "INTEGER"
				case float64:
					r.Types[i] = "REAL"
				}
				if v.bin {
					r.Types[i] = "BLOB"
				}
			}
			size := v.size()
			if options.deferLarge && (size > inlineCell || size > budget) {
				deferred++
				if deferred > maxDeferred {
					return Result{}, errors.New("too many deferred values; use SQL to select fewer columns or rows")
				}
				canSave = true
				cells[i] = v.deferred()
				continue
			}
			budget -= size
			if budget < 0 {
				if options.returned != nil {
					r.More = true
					continue readRows
				}
				return Result{}, errors.New("page exceeds 512 KiB, select fewer columns or rows")
			}
			canSave = canSave || v.bin
			cells[i] = v.wire()
		}
		if canSave && len(options.keys) != 0 {
			if key := rowKey(c.Engine, options.keys, names, values); key != nil {
				if r.RowKeys == nil {
					r.RowKeys = make([][]rowKeyPart, 100)
				}
				r.RowKeys[len(r.Rows)] = key
			}
		}
		r.Rows = append(r.Rows, cells)
	}
	if r.RowKeys != nil {
		r.RowKeys = r.RowKeys[:len(r.Rows)]
	}
	if err := rows.Err(); err != nil {
		return r, err
	}
	return r, rows.Close()
}

func readDeferredCell(q Request, rows *sql.Rows, err error, i int, unique bool) (Result, error) {
	if err != nil {
		return Result{}, err
	}
	defer rows.Close()
	stale := errors.New("the cell changed or moved; refresh the Data page")
	types, err := rows.ColumnTypes()
	if err != nil {
		return Result{}, err
	}
	if i < 0 || i >= len(types) || !rows.Next() {
		if err = rows.Err(); err != nil {
			return Result{}, err
		}
		return Result{}, stale
	}
	values, err := scanRow(rows, len(types))
	if err != nil {
		return Result{}, err
	}
	if values[i] == nil {
		return Result{}, stale
	}
	v := readCell(q.Conn, strings.ToUpper(types[i].DatabaseTypeName()), values[i])
	if v.token() != q.CellToken {
		return Result{}, stale
	}
	if unique && rows.Next() {
		return Result{}, stale
	}
	if err := rows.Err(); err != nil {
		return Result{}, err
	}
	cell := v.wire()
	encoded, err := json.Marshal(cell)
	if err != nil {
		return Result{}, err
	}
	if len(encoded) > inspectLimit {
		return Result{}, errors.New("value too large to open; use SQL to select a smaller slice")
	}
	return Result{Cell: cell}, nil
}
