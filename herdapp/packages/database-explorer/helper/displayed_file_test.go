package main

import (
	"context"
	"encoding/csv"
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

func displayedFixture(t *testing.T, folder, snapshot string) string {
	t.Helper()
	path, err := newDisplayed(folder)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { discardDisplayed(path) })
	for i, part := range []string{snapshot[:len(snapshot)/2], snapshot[len(snapshot)/2:]} {
		if err := os.WriteFile(displayedPart(path, i), []byte(part), 0600); err != nil {
			t.Fatal(err)
		}
	}
	return path
}

func TestDisplayedFileDoesNotConnectAndPreservesWireValues(t *testing.T) {
	const snapshot = `{"Columns":["id","id","blank","missing","payload"],"Rows":[["old"," =2","",null,{"encoding":"base64","data":"/wA=","bytes":2}]]}`
	for _, format := range []string{"jsonl", "csv"} {
		t.Run(format, func(t *testing.T) {
			folder := t.TempDir()
			path := displayedFixture(t, folder, snapshot)
			// There is no valid connection and the chosen folder comes from staging, not SQL.
			q := Request{Format: format, Folder: "ignored", DisplayedParts: 2, Conn: Connection{Engine: "invalid"}, SQL: "not executable"}
			r, err := exportDisplayed(t.Context(), q, path)
			if err != nil || filepath.Dir(r.File) != folder || r.Message != "Exported 1 rows" {
				t.Fatalf("export: %+v, %v", r, err)
			}
			discardDisplayed(path)
			entries, err := os.ReadDir(folder)
			if err != nil || len(entries) != 1 || entries[0].Name() != filepath.Base(r.File) {
				t.Fatalf("only the finished output should remain: %v, %v", entries, err)
			}
			file, err := os.Open(r.File)
			if err != nil {
				t.Fatal(err)
			}
			defer file.Close()
			if format == "csv" {
				rows, err := csv.NewReader(file).ReadAll()
				want := [][]string{{"id", "id_2", "blank", "missing", "payload"}, {"old", "' =2", "", "", "base64:/wA="}}
				if err != nil || !reflect.DeepEqual(rows, want) {
					t.Fatalf("CSV contents: %q, %v", rows, err)
				}
				return
			}
			var row map[string]any
			dec := json.NewDecoder(file)
			err = dec.Decode(&row)
			bin := map[string]any{"encoding": "base64", "data": "/wA=", "bytes": float64(2)}
			want := map[string]any{"id": "old", "id_2": " =2", "blank": "", "missing": nil, "payload": bin}
			if err != nil || !reflect.DeepEqual(row, want) || dec.Decode(&row) != io.EOF {
				t.Fatalf("JSON Lines contents: %#v, %v", row, err)
			}
		})
	}
}

func TestDisplayedExportDoesNotPublishInvalidOrCancelledRows(t *testing.T) {
	for _, tc := range []struct {
		name, snapshot string
		cancel         bool
	}{
		{"deferred", `{"Columns":["n"],"Rows":[["good"],[{"encoding":"deferred"}]]}`, false},
		{"shape", `{"Columns":["n"],"Rows":[["good"],[]]}`, false},
		{"malformed binary", `{"Columns":["n"],"Rows":[[{"encoding":"base64","data":"/wA=","bytes":3}]]}`, false},
		{"many rows", `{"Columns":["n"],"Rows":[` + strings.Repeat(`["x"],`, 100) + `["last"]]}`, false},
		{"cancel", `{"Columns":["n"],"Rows":[["good"]]}`, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			folder := t.TempDir()
			path := displayedFixture(t, folder, tc.snapshot)
			ctx, cancel := context.WithCancel(t.Context())
			defer cancel()
			if tc.cancel {
				cancel()
			}
			if r, err := exportDisplayed(ctx, Request{Format: "jsonl", DisplayedParts: 2}, path); r.File != "" || err == nil {
				t.Fatalf("invalid/cancelled export: %+v, %v", r, err)
			}
			discardDisplayed(path)
			entries, err := os.ReadDir(folder)
			if err != nil || len(entries) != 0 {
				t.Fatalf("left a partial file: %v, %v", entries, err)
			}
		})
	}
}
