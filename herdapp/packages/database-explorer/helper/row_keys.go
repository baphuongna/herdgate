package main

import (
	"errors"
	"math"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"
)

const rowKeyBytes = 1024
const rowKeyParts = 16

type rowKeyPart struct {
	Column, Type, Kind, Value string
}

type keyColumn struct {
	name, typ string
	index     int
}

func keyColumns(keys, names, types []string) []keyColumn {
	if len(keys) == 0 || len(keys) > rowKeyParts {
		return nil
	}
	specs := make([]keyColumn, 0, len(keys))
	for _, key := range keys {
		i := slices.Index(names, key)
		if i < 0 {
			return nil
		}
		specs = append(specs, keyColumn{key, types[i], i})
	}
	return specs
}

func exactNumberType(typ string) bool {
	switch strings.TrimPrefix(typ, "UNSIGNED ") {
	case "NUMBER", "NUMERIC", "DECIMAL":
		return true
	}
	return false
}

// Do not guess key values from displayed strings. Round-trip only driver values
// we can bind without losing precision; NULL and unsupported types use offset.
func rowKey(engine string, cols []keyColumn, names []string, values []any) []rowKeyPart {
	var key []rowKeyPart
	budget := rowKeyBytes
	for _, col := range cols {
		if col.index >= len(names) || names[col.index] != col.name {
			return nil
		}
		part := rowKeyPart{Column: col.name, Type: col.typ}
		switch x := values[col.index].(type) {
		case int64:
			part.Kind, part.Value = "int", strconv.FormatInt(x, 10)
		case uint64:
			if x > math.MaxInt64 {
				return nil
			}
			part.Kind, part.Value = "int", strconv.FormatUint(x, 10)
		case bool:
			part.Kind, part.Value = "bool", strconv.FormatBool(x)
		case string:
			part.Kind, part.Value = "text", x
		case []byte:
			if engine == "sqlite" || len(x) > budget {
				return nil
			}
			part.Kind, part.Value = "text", string(x)
		default:
			return nil
		}
		if part.Kind == "text" {
			if !utf8.ValidString(part.Value) {
				return nil
			}
			if engine != "sqlite" && exactNumberType(col.typ) {
				if _, _, err := ruleOperand(engine, "number", part.Value, ""); err != nil {
					return nil
				}
				part.Kind = "decimal"
			} else if engine != "sqlite" && columnKind(engine, col.typ) != "text" && col.typ != "UUID" {
				return nil
			}
		}
		budget -= len(part.Value) + len(part.Column) + len(part.Type)
		if budget < 0 {
			return nil
		}
		key = append(key, part)
	}
	return key
}

func appendRowKey(engine, where string, args []any, key []rowKeyPart, cols []keyColumn, quote func(string) string) (string, []any, error) {
	stale := errors.New("the row key changed; refresh the Data page")
	if len(key) == 0 || len(key) != len(cols) {
		return "", nil, stale
	}
	budget := rowKeyBytes
	var parts []string
	for i, part := range key {
		if part.Column != cols[i].name || part.Type != cols[i].typ {
			return "", nil, stale
		}
		budget -= len(part.Value) + len(part.Column) + len(part.Type)
		if budget < 0 {
			return "", nil, stale
		}
		var value any
		var err error
		mark := bind(engine, len(args)+1)
		switch part.Kind {
		case "int":
			value, err = strconv.ParseInt(part.Value, 10, 64)
		case "bool":
			value, err = strconv.ParseBool(part.Value)
		case "decimal":
			if !exactNumberType(part.Type) || engine == "sqlite" {
				return "", nil, stale
			}
			mark, value, err = ruleOperand(engine, "number", part.Value, mark)
		case "text":
			if engine != "sqlite" && columnKind(engine, part.Type) != "text" && part.Type != "UUID" {
				return "", nil, stale
			}
			value = part.Value
		default:
			return "", nil, stale
		}
		if err != nil {
			return "", nil, stale
		}
		parts = append(parts, quote(cols[i].name)+" = "+mark)
		args = append(args, value)
	}
	return andWhere(where, strings.Join(parts, " AND ")), args, nil
}
