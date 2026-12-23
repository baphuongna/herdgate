package main

import (
	"errors"
	"fmt"
	"slices"
	"strings"
)

// Names always resolve through the current catalog, including for exports. Nil
// means every column; an explicit empty or stale selection must not widen a read.
func selectedColumns(requested, catalog []string) ([]int, error) {
	if requested == nil {
		all := make([]int, len(catalog))
		for i := range all {
			all[i] = i
		}
		return all, nil
	}
	if len(requested) == 0 || len(requested) > 4096 {
		return nil, errors.New("select between one and 4096 available columns")
	}
	seen := make(map[int]bool, len(requested))
	selected := make([]int, 0, len(requested))
	for _, name := range requested {
		i := slices.Index(catalog, name)
		if i < 0 {
			return nil, fmt.Errorf("selected column %q no longer exists; choose columns again", name)
		}
		if seen[i] {
			return nil, errors.New("duplicate selected column; choose columns again")
		}
		selected = append(selected, i)
		seen[i] = true
	}
	return selected, nil
}

func projected[T any](values []T, selected []int) []T {
	result := make([]T, len(selected))
	for i, col := range selected {
		result[i] = values[col]
	}
	return result
}

func projectionSQL(catalog []string, columns []int, expression func(int) string) string {
	if len(catalog) == 0 {
		return "*"
	}
	parts := make([]string, len(columns))
	for i, col := range columns {
		parts[i] = expression(col)
	}
	return strings.Join(parts, ",")
}

// When omitted, project the smallest set of key columns needed to address a
// row later. Do not add a large or unrecognizable storage type just for a key.
// A declared type is a hint only; rowKey still checks the actual driver values.
func withLocatorColumns(visible []int, keys []keyColumn, kinds []string) []int {
	for _, key := range keys {
		kind := kinds[key.index]
		if !slices.Contains(visible, key.index) && kind != "integer" && kind != "text" &&
			!exactNumberType(key.typ) && key.typ != "UUID" && key.typ != "BOOL" && key.typ != "BOOLEAN" {
			return visible
		}
	}
	columns := slices.Clone(visible)
	for _, key := range keys {
		if !slices.Contains(visible, key.index) {
			columns = append(columns, key.index)
		}
	}
	return columns
}
