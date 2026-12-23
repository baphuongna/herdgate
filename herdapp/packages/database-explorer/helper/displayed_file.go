package main

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

const (
	displayedPrefix    = ".herdr-db-displayed-"
	displayedPartLimit = 512 * 1024
	displayedMaxParts  = 64
	displayedWireLimit = 8 * 1024 * 1024
)

var invalidDisplayed = errors.New("invalid displayed result")

// Staging is private and inside the chosen destination, not in session storage
// or the request directory used for SQL. An old helper must not open this path.
func newDisplayed(folder string) (string, error) {
	if !filepath.IsAbs(folder) {
		return "", errors.New("choose a local export folder")
	}
	dir, err := os.MkdirTemp(folder, displayedPrefix)
	if err != nil {
		return "", err
	}
	return filepath.Join(dir, "request"), nil
}

func isDisplayedRequest(path string) bool {
	if !filepath.IsAbs(path) || filepath.Base(path) != "request" ||
		!strings.HasPrefix(filepath.Base(filepath.Dir(path)), displayedPrefix) {
		return false
	}
	info, err := os.Lstat(filepath.Dir(path))
	return err == nil && info.IsDir()
}

func displayedPart(path string, i int) string { return path + ".rows-" + strconv.Itoa(i) }

// Only remove files that belong to this protocol, never a directory tree.
func discardDisplayed(path string) {
	if !isDisplayedRequest(path) {
		return
	}
	for i := 0; i < displayedMaxParts; i++ {
		_ = os.Remove(displayedPart(path, i))
	}
	for _, suffix := range []string{"", ".cancel", ".progress", ".progress.next"} {
		_ = os.Remove(path + suffix)
	}
	_ = os.Remove(filepath.Dir(path))
}

func readDisplayedPart(path string) ([]byte, error) {
	file, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer file.Close()
	return io.ReadAll(io.LimitReader(file, displayedPartLimit+1))
}

func exportDisplayed(ctx context.Context, q Request, path string) (Result, error) {
	q.Folder = filepath.Dir(filepath.Dir(path))
	format, err := exportFormat(q)
	if err != nil {
		return Result{}, err
	}
	if q.DisplayedParts < 1 || q.DisplayedParts > displayedMaxParts {
		return Result{}, invalidDisplayed
	}
	var wire bytes.Buffer
	for i := 0; i < q.DisplayedParts; i++ {
		if err := ctx.Err(); err != nil {
			return Result{}, err
		}
		part := displayedPart(path, i)
		data, err := readDisplayedPart(part)
		if err != nil || len(data) > displayedPartLimit || wire.Len()+len(data) > displayedWireLimit {
			return Result{}, invalidDisplayed
		}
		if err := os.Remove(part); err != nil {
			return Result{}, fmt.Errorf("could not remove export staging data: %w", err)
		}
		wire.Write(data)
	}
	var snapshot struct {
		Columns []string
		Rows    [][]json.RawMessage
	}
	if json.Unmarshal(wire.Bytes(), &snapshot) != nil || len(snapshot.Columns) == 0 || snapshot.Rows == nil || len(snapshot.Rows) > 100 {
		return Result{}, invalidDisplayed
	}
	return writeExport(ctx, q, format, "herdr-db-displayed-*."+format, snapshot.Columns, func(emit func([]any) error) error {
		budget := pageBudget
		values := make([]any, len(snapshot.Columns))
		for _, row := range snapshot.Rows {
			if len(row) != len(values) {
				return invalidDisplayed
			}
			for i, raw := range row {
				switch raw[0] { // RawMessage contains one complete JSON value.
				case 'n':
					values[i] = nil
				case '"':
					var text string
					if json.Unmarshal(raw, &text) != nil {
						return invalidDisplayed
					}
					budget -= len(text)
					values[i] = text
				case '{':
					var bin binaryCell
					if json.Unmarshal(raw, &bin) != nil || bin.Encoding != "base64" {
						return invalidDisplayed
					}
					decoded, err := base64.StdEncoding.DecodeString(bin.Data)
					if err != nil || len(decoded) != bin.Bytes {
						return invalidDisplayed
					}
					budget -= len(bin.Data)
					values[i] = bin
				default:
					return invalidDisplayed
				}
				if budget < 0 {
					return invalidDisplayed
				}
			}
			if err := emit(values); err != nil {
				return err
			}
		}
		return nil
	})
}
