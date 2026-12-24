// Each invocation owns one request and one connection. No pooled write sessions.
package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/go-sql-driver/mysql"
	_ "github.com/lib/pq"
	go_ora "github.com/sijms/go-ora/v2"
	"github.com/zalando/go-keyring"
	_ "modernc.org/sqlite"
)

type Connection struct {
	Engine, Database, User, Source, Secret, Host string
	Port                                         int
}

// The server address to dial: what the person entered, or this computer for
// descriptors saved before Host was part of a connection.
func hostOf(c Connection) string {
	h := strings.TrimSpace(c.Host)
	if strings.HasPrefix(h, "[") && strings.HasSuffix(h, "]") {
		h = h[1 : len(h)-1]
	}
	if h == "" {
		return "127.0.0.1"
	}
	return h
}

// Accept an IP literal or a host name, never a URL, a host:port pair or a path.
func validHost(host string) bool {
	if len(host) == 0 || len(host) > 255 {
		return false
	}
	if net.ParseIP(host) != nil {
		return true
	}
	for _, r := range host {
		if !(r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || r == '.' || r == '-' || r == '_') {
			return false
		}
	}
	return true
}

type Request struct {
	Conn                                               Connection
	Action, SQL, Confirm, Typed, Table, Schema, Filter string
	Page, Sort, Row, Column, DisplayedParts            int
	Caret                                              *int // UTF-16 offset from the SQL editor.
	CellToken, ColumnName, Folder, Format              string
	Filtered                                           bool
	progress                                           func(exportProgress)
	SortBy                                             *columnSort
	Columns                                            []string
	Rules                                              []columnRule
	RowKey                                             []rowKeyPart
	Password                                           *string // Override a saved credential only for the test action.
	Bindings                                           []queryBinding
}

// Types has each column's database type as the driver names it, in upper case,
// or "" when it names none. Keys are a table's primary key columns, on a page of
// its rows. Total answers a count and is absent from every other result.
type Result struct {
	Columns, Types, Keys                                   []string
	AvailableColumns                                       []string       `json:",omitempty"`
	Parameters                                             []string       `json:",omitempty"`
	Related                                                []tableLink    `json:",omitempty"`
	MetadataPage                                           bool           `json:",omitempty"`
	Sortable                                               []bool         `json:",omitempty"`
	ColumnKinds                                            []string       `json:",omitempty"`
	RowKeys                                                [][]rowKeyPart `json:",omitempty"`
	SortCleared                                            bool           `json:",omitempty"`
	Cell                                                   any            `json:",omitempty"`
	Text, File, Statement                                  string         `json:",omitempty"`
	Rows                                                   [][]any
	More, Deleted                                          bool
	Total                                                  *int64
	Message, Error, Write, Token, Target, Warning, Preview string
}

func (c Connection) open(write bool) (*sql.DB, error) {
	return c.openWithPassword(write, nil)
}

func (c Connection) openWithPassword(write bool, password *string) (*sql.DB, error) {
	if c.Engine == "sqlite" {
		if !filepath.IsAbs(c.Database) {
			return nil, errors.New("choose an existing SQLite file")
		}
		path := filepath.ToSlash(c.Database)
		if !strings.HasPrefix(path, "/") {
			path = "/" + path
		}
		u := url.URL{Scheme: "file", Path: path, RawQuery: "mode=ro&_pragma=query_only(1)"}
		// SQLite enforces foreign keys only on a connection that asks: without it a
		// confirmed DELETE could leave rows pointing at nothing, and no cascade would run.
		if write {
			u.RawQuery = "mode=rw&_pragma=foreign_keys(1)"
		}
		return sql.Open("sqlite", u.String())
	}
	if c.Port < 1 || c.Port > 65535 {
		return nil, errors.New("invalid port")
	}
	pass := ""
	if c.Secret == "ddev" {
		return nil, errors.New("automatic credentials are no longer supported; add the server manually and reopen the tab")
	}
	if password != nil {
		pass = *password
	} else if c.Secret != "" {
		var err error
		pass, err = keyring.Get("herdr-db", c.Secret)
		if err != nil {
			return nil, errors.New("password missing from system keyring")
		}
	}
	host := hostOf(c)
	if !validHost(host) {
		return nil, errors.New("invalid server address")
	}
	addr := net.JoinHostPort(host, fmt.Sprintf("%d", c.Port))
	switch c.Engine {
	case "postgres":
		u := url.URL{Scheme: "postgres", Host: addr, User: url.UserPassword(c.User, pass), Path: "/" + c.Database, RawQuery: "sslmode=disable&connect_timeout=4"}
		return sql.Open("postgres", u.String())
	case "mysql", "mariadb":
		cfg := mysql.NewConfig()
		cfg.Net = "tcp"
		cfg.Addr = addr
		cfg.User = c.User
		cfg.Passwd = pass
		cfg.DBName = c.Database
		driver, err := mysql.NewConnector(cfg)
		if err != nil {
			return nil, err
		}
		return sql.OpenDB(driver), nil
	case "oracle":
		// Pure Go: no Oracle client to install. The database is the service name (ORCL, XEPDB1).
		return sql.Open("oracle", go_ora.BuildUrl(host, c.Port, c.Database, c.User, pass, map[string]string{"CONNECTION TIMEOUT": "4"}))
	}
	return nil, errors.New("unsupported database")
}

// Saves or deletes one password in the OS keyring. Empty IDs and the retired
// automatic-login marker do not name keyring entries.
// A missing entry is fine for Forget. For an interrupted save, only an actual
// deletion proves that the keyring write has already landed.
func secret(q Request) (Result, error) {
	if q.Conn.Secret == "" || q.Conn.Secret == "ddev" {
		return Result{}, errors.New("invalid keyring entry")
	}
	if q.Action == "save" {
		return Result{}, keyring.Set("herdr-db", q.Conn.Secret, q.SQL)
	}
	err := keyring.Delete("herdr-db", q.Conn.Secret)
	if errors.Is(err, keyring.ErrNotFound) {
		return Result{}, nil
	}
	return Result{Deleted: err == nil}, err
}

func main() {
	if len(os.Args) == 3 {
		switch os.Args[1] {
		case "new-displayed":
			path, err := newDisplayed(os.Args[2])
			if err != nil {
				fmt.Fprintln(os.Stderr, err)
				os.Exit(1)
			}
			fmt.Print(path)
			return
		case "discard-displayed":
			discardDisplayed(os.Args[2])
			return
		}
	}
	if len(os.Args) == 2 && os.Args[1] == "new" {
		d, err := os.MkdirTemp("", "herdr-db-")
		if err != nil {
			panic(err)
		}
		fmt.Print(filepath.Join(d, "request"))
		return
	}
	if len(os.Args) != 2 {
		fmt.Println("herdr-db expects a request file")
		return
	}
	p := os.Args[1]
	displayed := isDisplayedRequest(p)
	if !displayed && (filepath.Base(p) != "request" || !strings.HasPrefix(filepath.Base(filepath.Dir(p)), "herdr-db-")) {
		return
	}
	if displayed {
		defer discardDisplayed(p)
	}
	b, err := os.ReadFile(p)
	if err != nil {
		return
	}
	os.Remove(p)
	defer os.Remove(filepath.Dir(p))
	defer os.Remove(p + ".cancel")
	if _, err := os.Stat(p + ".cancel"); err == nil {
		os.Remove(p + ".cancel")
		json.NewEncoder(os.Stdout).Encode(Result{Error: "Cancelled"})
		return
	}
	var q Request
	if err = json.Unmarshal(b, &q); err != nil {
		json.NewEncoder(os.Stdout).Encode(Result{Error: err.Error()})
		return
	}
	if displayed != (q.Action == "export-displayed") {
		json.NewEncoder(os.Stdout).Encode(Result{Error: "wrong request directory for this action"})
		return
	}
	timeout := 15 * time.Second
	transferring := fileTransferAction(q.Action)
	if transferring {
		timeout = 2 * time.Minute
		path := p + ".progress"
		q.progress = func(progress exportProgress) { writeExportProgress(path, progress) }
		defer os.Remove(path)
		defer os.Remove(path + ".next")
	}
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()
	go func() {
		tick := time.NewTicker(150 * time.Millisecond)
		defer tick.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-tick.C:
				if _, err := os.Stat(p + ".cancel"); err == nil {
					os.Remove(p + ".cancel")
					cancel()
					return
				}
			}
		}
	}()
	var r Result
	switch q.Action {
	case "save", "forget":
		r, err = secret(q)
	case "export-displayed":
		r, err = exportDisplayed(ctx, q, p)
	default:
		r, err = execute(ctx, q)
	}
	if err != nil {
		r = Result{Error: err.Error()}
		if transferring {
			switch ctx.Err() {
			case context.Canceled:
				r.Error = "Cancelled"
			case context.DeadlineExceeded:
				r.Error = "File transfer timed out after 2 minutes"
			}
		}
	}
	json.NewEncoder(os.Stdout).Encode(r)
}
