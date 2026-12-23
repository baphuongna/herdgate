package main

import (
	"context"
	"database/sql"
	"errors"
	"io"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const cellFileLimit = 64 * 1024 * 1024

// Save the current value of one keyed row from one SELECT, not an old preview
// or a sequence of separately re-read chunks. Drivers may materialize the
// selected value; the write to the file is bounded, cancellable and raw.
func saveCellFile(ctx context.Context, tx *sql.Tx, q Request, query string, args []any) (Result, error) {
	if !filepath.IsAbs(q.Folder) {
		return Result{}, errors.New("choose a local folder for the value")
	}
	rows, err := tx.QueryContext(ctx, query, args...)
	if err != nil {
		return Result{}, err
	}
	defer rows.Close()
	cols, err := rows.ColumnTypes()
	if err != nil {
		return Result{}, err
	}
	missing := errors.New("the keyed row is no longer available; refresh the Data page")
	if !rows.Next() {
		if err := rows.Err(); err != nil {
			return Result{}, err
		}
		return Result{}, missing
	}
	var value any
	if err := rows.Scan(&value); err != nil {
		return Result{}, err
	}
	if rows.Next() {
		return Result{}, missing
	}
	if err := rows.Err(); err != nil {
		return Result{}, err
	}
	if value == nil {
		return Result{}, errors.New("the current value is NULL; refresh the Data page")
	}
	v := readCell(q.Conn, strings.ToUpper(cols[0].DatabaseTypeName()), value)
	size, ext := len(v.text), ".txt"
	if v.bin {
		size, ext = len(v.raw), ".bin"
	}
	if size > cellFileLimit {
		return Result{}, errors.New("cell exceeds the 64 MiB file limit")
	}
	part, err := os.CreateTemp(q.Folder, ".herdr-db-*.part")
	if err != nil {
		return Result{}, err
	}
	defer os.Remove(part.Name())
	defer part.Close()
	nextReport := time.Now()
	for at := 0; at < size; {
		if err := ctx.Err(); err != nil {
			return Result{}, err
		}
		end := min(size, at+256*1024)
		if v.bin {
			_, err = part.Write(v.raw[at:end])
		} else {
			_, err = io.WriteString(part, v.text[at:end])
		}
		if err != nil {
			return Result{}, err
		}
		at = end
		if q.progress != nil && !time.Now().Before(nextReport) {
			q.progress(exportProgress{Bytes: at})
			nextReport = time.Now().Add(250 * time.Millisecond)
		}
	}
	if q.progress != nil {
		q.progress(exportProgress{Rows: 1, Bytes: size})
	}
	path, err := publishFile(ctx, part, q.Folder, "herdr-db-value-*"+ext)
	if err != nil {
		return Result{}, err
	}
	return Result{File: path, Message: "Saved current value"}, nil
}
