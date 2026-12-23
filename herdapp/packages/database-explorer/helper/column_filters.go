package main

import (
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"

	go_ora "github.com/sijms/go-ora/v2"
)

type columnRule struct {
	Column, Op, Value string
}

type columnSort struct {
	Column string
	Desc   bool
}

const maxColumnRules = 5

func columnKind(engine, typ string) string {
	typ, _, _ = strings.Cut(typ, "(")
	typ = strings.TrimSpace(strings.TrimPrefix(typ, "UNSIGNED "))
	switch typ {
	case "INT", "INTEGER", "TINYINT", "SMALLINT", "MEDIUMINT", "BIGINT", "INT2", "INT4", "INT8", "YEAR":
		return "integer"
	case "DECIMAL", "NUMERIC", "DEC", "NUMBER", "FLOAT", "REAL", "DOUBLE", "DOUBLE PRECISION", "FLOAT4", "FLOAT8", "IBFLOAT", "IBDOUBLE", "BFLOAT", "BDOUBLE":
		return "number"
	case "DATE":
		if engine == "oracle" {
			return "datetime" // Oracle DATE also stores a time of day.
		}
		return "date"
	case "DATETIME", "TIMESTAMP", "TIMESTAMPDTY":
		return "datetime"
	case "CHAR", "NCHAR", "VARCHAR", "VARCHAR2", "NVARCHAR", "NVARCHAR2", "CHARACTER", "CHARACTER VARYING", "BPCHAR", "TEXT", "TINYTEXT", "MEDIUMTEXT", "LONGTEXT", "CITEXT", "NAME":
		return "text"
	}
	if engine == "sqlite" && (strings.Contains(typ, "CHAR") || strings.Contains(typ, "TEXT")) {
		return "text"
	}
	return "null"
}

func sqliteTemporal(engine, kind string) bool {
	return engine == "sqlite" && (kind == "date" || kind == "datetime")
}

func bind(engine string, n int) string {
	switch engine {
	case "postgres":
		return "$" + strconv.Itoa(n)
	case "oracle":
		return ":" + strconv.Itoa(n)
	default:
		return "?"
	}
}

func andWhere(where, and string) string {
	if where == "" {
		return " WHERE " + and
	}
	return where + " AND " + and
}

var decimal = regexp.MustCompile(`^[+-]?[0-9]+(\.[0-9]+)?$`)

// Compare the native column to a typed parameter, rather than casting every row to text.
func ruleOperand(engine, kind, value, mark string) (string, any, error) {
	switch kind {
	case "text":
		return mark, value, nil
	case "integer":
		if len(value) > 68 || !decimal.MatchString(value) || strings.Contains(value, ".") {
			return "", nil, errors.New("enter a whole number")
		}
		fallthrough
	case "number":
		if len(value) > 68 || !decimal.MatchString(value) {
			return "", nil, errors.New("enter a decimal number")
		}
		value = strings.TrimPrefix(value, "+")
		switch engine {
		case "sqlite":
			return "CAST(" + mark + " AS NUMERIC)", value, nil
		case "oracle":
			digits := strings.ReplaceAll(strings.TrimPrefix(value, "-"), ".", "")
			if len(strings.Trim(digits, "0")) > 38 {
				return "", nil, errors.New("number is outside the Oracle NUMBER precision")
			}
			n, err := go_ora.NewNumberFromString(value)
			return mark, n, err
		case "mysql", "mariadb":
			whole, fraction, _ := strings.Cut(strings.TrimPrefix(value, "-"), ".")
			precision := max(1, len(strings.TrimLeft(whole, "0"))+len(fraction))
			scale := len(fraction)
			maxScale := 30
			if engine == "mariadb" {
				maxScale = 38
			}
			if precision > 65 || scale > maxScale {
				return "", nil, errors.New("number is outside the database decimal range")
			}
			return fmt.Sprintf("CAST(%s AS DECIMAL(%d,%d))", mark, precision, scale), value, nil
		default:
			return mark, value, nil
		}
	case "date", "datetime":
		layout := "2006-01-02"
		value = strings.Replace(value, "T", " ", 1)
		if kind == "datetime" && len(value) > len(layout) {
			layout += " 15:04:05"
		}
		parsed, err := time.Parse(layout, value)
		if err != nil || parsed.Format(layout) != value {
			return "", nil, errors.New("use YYYY-MM-DD or, for a timestamp, YYYY-MM-DD HH:MM:SS")
		}
		if engine == "oracle" {
			if len(value) == len("2006-01-02") {
				return "TO_DATE(" + mark + ", 'YYYY-MM-DD')", value, nil
			}
			return "TO_TIMESTAMP(" + mark + ", 'YYYY-MM-DD HH24:MI:SS')", value, nil
		}
		if engine == "mysql" || engine == "mariadb" {
			cast := "DATE"
			if kind == "datetime" {
				cast = "DATETIME"
			}
			return "CAST(" + mark + " AS " + cast + ")", value, nil
		}
		if engine == "sqlite" && kind == "datetime" && len(value) == len("2006-01-02") {
			value += " 00:00:00"
		}
		return mark, value, nil
	}
	return "", nil, errors.New("column only supports NULL checks")
}

func appendColumnRules(engine, where string, args []any, rules []columnRule, names, kinds []string, quote func(string) string) (string, []any, error) {
	if len(rules) > maxColumnRules {
		return "", nil, errors.New("too many column filters")
	}
	for _, rule := range rules {
		i := slices.Index(names, rule.Column)
		if i < 0 {
			return "", nil, errors.New("filter column no longer exists; remove its rule")
		}
		col, kind := quote(names[i]), kinds[i]
		if len(rule.Value) > 4096 {
			return "", nil, errors.New("column filter value is too long")
		}
		mark := bind(engine, len(args)+1)
		switch rule.Op {
		case "null":
			where = andWhere(where, col+" IS NULL")
		case "not-null":
			where = andWhere(where, col+" IS NOT NULL")
		case "stored-eq":
			if !sqliteTemporal(engine, kind) {
				return "", nil, errors.New("stored-value equality is only available for SQLite dates and timestamps")
			}
			// A cell supplies its exact stored string, including the separator and precision.
			where = andWhere(where, "(typeof("+col+") = 'text' AND "+col+" COLLATE BINARY = "+mark+")")
			args = append(args, rule.Value)
		case "contains":
			if kind != "text" {
				return "", nil, errors.New("contains needs a text column")
			}
			where = andWhere(where, col+" LIKE "+mark+" ESCAPE '!'")
			args = append(args, "%"+likeEscape.Replace(rule.Value)+"%")
		case "eq", "gte", "lte":
			if rule.Op != "eq" && kind != "integer" && kind != "number" && kind != "date" && kind != "datetime" {
				return "", nil, errors.New("range needs a number or date column")
			}
			rhs, value, err := ruleOperand(engine, kind, rule.Value, mark)
			if err != nil {
				return "", nil, err
			}
			op := " = "
			if rule.Op == "gte" {
				op = " >= "
			} else if rule.Op == "lte" {
				op = " <= "
			}
			if sqliteTemporal(engine, kind) {
				// SQLite has no temporal storage class. Compare local ISO text to the
				// displayed second, regardless of separator. Date-only values are midnight.
				lhs := col
				if kind == "datetime" {
					lhs = "CASE length(" + col + ") WHEN 10 THEN " + col + " || ' 00:00:00' WHEN 16 THEN replace(" + col + ", 'T', ' ') || ':00' ELSE replace(substr(" + col + ", 1, 19), 'T', ' ') END"
				}
				where = andWhere(where, "(typeof("+col+") = 'text' AND "+lhs+op+rhs+")")
			} else {
				where = andWhere(where, col+op+rhs)
			}
			args = append(args, value)
		default:
			return "", nil, errors.New("unsupported column filter operator")
		}
	}
	return where, args, nil
}
