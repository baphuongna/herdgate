import test from "node:test";
import assert from "node:assert/strict";
import {
  COLUMN,
  cellClipboard,
  cellRuleDraft,
  cellText,
  columnFilterKey,
  columnOperators,
  columnWidths,
  completionAt,
  completionItems,
  connection,
  describe,
  exportPage,
  inspect,
  layoutsFrom,
  layoutsText,
  numeric,
  panelPath,
  pathShown,
  PORTS,
  rangeText,
  secretOf,
  selection,
  SESSION,
  sessionFrom,
  sessionOf,
  shownTable,
  tableLayoutKey,
  unclaimed,
} from "./model.js";

test("schema completion replaces the word at the caret and quotes catalog names", () => {
  const sql = "SELECT SALES.BOOKS.TitLe, id";
  const caret = sql.indexOf("Le");
  const query = completionAt({ value: () => sql, selected_range: () => ({ start: caret, end: caret }) }, "oracle");
  assert.equal(query.Table, "BOOKS");
  assert.equal(query.Schema, "SALES");
  assert.equal(query.prefix, "Tit");
  assert.equal(sql.slice(query.start, query.end), "TitLe");
  assert.deepEqual(completionItems({ Columns: ['Title"New', "id"] }, query, "oracle"), [
    { label: 'Title"New', insert: '"Title""New"' },
  ]);
  assert.deepEqual(completionItems({ Rows: [["shop", "sales`2027", "TABLE"]] }, { prefix: "sal" }, "mysql"), [
    { label: "shop.sales`2027", insert: "`shop`.`sales``2027`" },
  ]);
  const line = "SELECT title\n";
  const atEnd = completionAt({ value: () => line, selected_range: () => ({ start: line.length, end: line.length }) }, "sqlite");
  assert.equal(atEnd.prefix, "");
  assert.equal(atEnd.start, line.length);
});

test("a deferred cell is not copied or silently exported as a value", () => {
  const value = { encoding: "deferred", bytes: 420000, binary: true, token: "fixture" };
  assert.equal(cellText(value), "BLOB · 420000 B · not loaded");
  assert.equal(cellClipboard(value), null);
  for (const json of [true, false]) assert.equal(exportPage({ Columns: ["x"], Rows: [[value]] }, json), null);
});

test("only a saved password has a keyring entry to delete", () => {
  assert.equal(secretOf({ Secret: "space-1" }), "space-1");
  for (const c of [{ Secret: "ddev" }, { Secret: "" }, {}, null]) assert.equal(secretOf(c), "");
});

test("a noted keyring entry no saved connection of its space owns is left to delete", () => {
  const saved = { s1: [{ Secret: "s1-a" }, { Secret: "ddev" }], s2: [{ Secret: "s2-a" }] };
  const notes = [
    { space: "s1", entry: "s1-a" },
    { space: "s1", entry: "s1-lost" },
    { space: "s2", entry: "s1-a" },
    { space: "gone", entry: "gone-a" },
  ];
  assert.deepEqual(
    unclaimed(notes, (space) => saved[space] ?? []).map((n) => n.entry),
    ["s1-lost", "s1-a", "gone-a"],
  );
  assert.deepEqual(unclaimed([], () => []), []);
});

test("an edit uses a new entry only when a password is typed", () => {
  const mint = () => "new";
  const saved = { Engine: "mysql", Source: "Host", Database: "old", User: "u", Port: 3306, Secret: "kept" };
  assert.deepEqual(connection(saved, ["10.0.0.5", "shop", "app", "3307", ""], mint), {
    ...saved,
    Host: "10.0.0.5",
    Database: "shop",
    User: "app",
    Port: 3307,
  });
  assert.equal(connection(saved, [" 10.0.0.5 ", "shop", "app", "3307", ""], mint).Host, "10.0.0.5");
  assert.equal(connection(saved, ["[::1]", "shop", "app", "3307", ""], mint).Host, "::1");
  assert.equal(connection(saved, ["127.0.0.1", "shop", "app", "3307", "typed"], mint).Secret, "new");
  assert.equal(connection({ ...saved, Secret: "" }, ["127.0.0.1", "shop", "app", "3307", "typed"], mint).Secret, "new");
  const retired = { ...saved, Source: "retired", Secret: "ddev" };
  const manual = connection(retired, ["db.internal", "shop", "app", "3307", ""], mint);
  assert.equal(manual.Source, "Host");
  assert.equal(manual.Host, "db.internal");
  assert.equal(manual.Secret, "");
  assert.equal(connection(retired, ["db.internal", "shop", "app", "3307", "typed"], mint).Secret, "new");
  assert.equal(connection({ Engine: "postgres", Source: "Host" }, ["127.0.0.1", "shop", "app", "5432", ""], mint).Secret, "");
  for (const bad of [
    ["", "shop", "app", "3306", ""],
    ["127.0.0.1", "", "app", "3306", ""],
    ["127.0.0.1", "shop", "", "3306", ""],
    ["127.0.0.1", "shop", "app", "0", ""],
    ["127.0.0.1", "shop", "app", "x", ""],
  ])
    assert.throws(() => connection(saved, bad, mint), /Enter host, database, user and port/);
});

test("only the selected SQL runs", () => {
  assert.equal(
    selection({ selected_range: () => ({ start: 0, end: 8 }), value: () => "SELECT 1; DELETE FROM books" }),
    "SELECT 1",
  );
});

test("inspect nested serialized PHP values with UTF-8 byte lengths", () => {
  assert.deepEqual(JSON.parse(inspect('a:1:{s:2:"é";a:1:{i:0;b:1;}}')), { é: { 0: true } });
  assert.equal(inspect("plain"), "plain");
});

test("numbers are told from text by the type each engine names", () => {
  const numbers = [
    ...["INTEGER", "INT", "REAL", "decimal(8,2)", "DOUBLE PRECISION", "UNSIGNED BIG INT", "tinyint(1)"],
    ...["INT2", "INT4", "INT8", "FLOAT4", "FLOAT8", "NUMERIC", "MONEY", "OID"],
    ...["TINYINT", "UNSIGNED INT", "UNSIGNED BIGINT", "MEDIUMINT", "DECIMAL", "DOUBLE", "FLOAT", "YEAR"],
    ...["NUMBER", "BFLOAT", "BDOUBLE"], // Oracle, as its driver names them
  ];
  for (const type of numbers) assert.equal(numeric(type), true, type);
  const other = [
    ...["", null, undefined, "TEXT", "VARCHAR(20)", "BLOB", "DATETIME", "BOOLEAN", "BOOL", "BIT", "JSON"],
    ...["_INT4", "INT4RANGE", "INTERVAL", "POINT", "TIMESTAMPTZ", "UUID", "ENUM", "PRINT", "DECIMALS", "VARCHAR", "TIMESTAMPDTY"],
  ];
  for (const type of other) assert.equal(numeric(type), false, String(type));
});

test("a cell draws the first line of its value, cut short", () => {
  assert.equal(cellText(null), "NULL");
  assert.equal(cellText(""), "");
  assert.equal(cellText("plain"), "plain");
  assert.equal(cellText("first\nsecond"), "first…");
  assert.equal(cellText("first\r\nsecond"), "first…");
  assert.equal(cellText("x".repeat(500)), "x".repeat(120) + "…");
  assert.equal(cellText("x".repeat(120)), "x".repeat(120));
});

test("a column fits its heading and its page, between a minimum and a cap", () => {
  const rows = [
    ["1", "Paper Moon", null, "x".repeat(400), "a\n" + "y".repeat(400)],
    ["20", "The Last Station", null, "", "b"],
  ];
  const [id, title, empty, long, lines] = columnWidths(["id", "title", "n", "body", "notes"], rows, [
    "integer",
    "text",
    "",
    "text",
    "text",
  ]);
  assert.equal(id, columnWidths(["id"], [], ["integer"])[0], "a short value leaves the heading's width");
  assert.ok(empty > COLUMN.min && empty < 60, "NULL is drawn, and fits: " + empty);
  assert.equal(long, COLUMN.max);
  assert.ok(id < 80 && id >= COLUMN.min, "id " + id);
  assert.ok(title > id && title < COLUMN.max, "title " + title);
  assert.ok(lines < 80, "only the first line counts: " + lines);
  // A long name or type widens the column by itself, and so does the key's mark.
  const named = columnWidths(["is_administrator_account", "n", "n", "id"], [["0", "0", "0", "0"]], [
    "",
    "timestamp with time zone",
    "",
    "integer",
  ]);
  assert.ok(named[0] > 150 && named[1] > 100 && named[2] === COLUMN.min, String(named));
  assert.ok(columnWidths(["id"], [], ["integer"], ["id"])[0] > columnWidths(["id"], [], ["integer"])[0]);
  // A wider value in a later row still counts, and no row is needed.
  assert.ok(columnWidths(["a"], [["x"], ["x".repeat(20)]])[0] > columnWidths(["a"], [["x"]])[0]);
  assert.deepEqual(columnWidths([], [[]]), []);
});

test("the paging says which rows are shown and how many there are", () => {
  assert.equal(rangeText(0, 100, true), "1–100");
  assert.equal(rangeText(0, 100, true, null), "1–100");
  assert.equal(rangeText(0, 100, true, 2340), "1–100 of 2,340");
  assert.equal(rangeText(23, 40, false), "2,301–2,340 of 2,340");
  assert.equal(rangeText(12, 100, true, 1234567), "1,201–1,300 of 1,234,567");
  assert.equal(rangeText(1, 100, true, 401, true), "101–200 · last count 401");
  assert.equal(rangeText(1, 20, false, 401, true), "101–120 of 120");
  assert.equal(rangeText(0, 7, false), "1–7 of 7");
  // The last page knows the total itself: a count taken before rows were deleted is not shown.
  assert.equal(rangeText(1, 30, false, 500), "101–130 of 130");
  // More rows follow than the count says: it is stale, and left out.
  assert.equal(rangeText(1, 100, true, 200), "101–200");
  assert.equal(rangeText(1, 100, true, 201), "101–200 of 201");
  assert.equal(rangeText(0, 0, false), "No rows");
  assert.equal(rangeText(2, 0, false, 250), "No more rows");
});

test("the panel is found in a layout, and the pane's copies are not taken for it", () => {
  const panel = { id: "database", hidden: true, content: { mod: "database-explorer" } };
  const stack = { id: "panel-body", type: "stack", children: [{ id: "files", content: { mod: "file-explorer" } }, panel] };
  const root = { id: "root", children: [{ id: "work" }, { id: "panel", hidden: true, children: [stack] }] };
  assert.deepEqual(
    panelPath(root).map((n) => n.id),
    ["root", "panel", "panel-body", "database"],
  );
  assert.equal(panelPath({ id: "root", children: [{ content: { mod: "database-explorer", props: { tab: "t" } } }] }), null);
  assert.equal(panelPath({ id: "root", children: [{ content: { tab: "active" } }] }), null);
  assert.equal(panelPath(null), null);
  for (const props of [{}, { bare: true }, { bare: false }]) {
    const custom = { content: { mod: "database-explorer", props } };
    assert.deepEqual(panelPath(custom), [custom]);
  }
  for (const props of [{ menu: {} }, { overlay: "o1" }, { confirm: {} }, { tab: "t", bare: true }])
    assert.equal(panelPath({ content: { mod: "database-explorer", props } }), null);
});

const sqlite = { Engine: "sqlite", Database: "/data/catalog.sqlite", Source: "File" };
const server = { Source: "Host", Port: 3306, Engine: "mysql", Database: "shop", User: "app", Secret: "space-1" };

test("a session keeps the tabs and their SQL, and nothing a request answered", () => {
  const live = [
    {
      Conn: sqlite,
      Schema: "main",
      Table: "books",
      mode: "structure",
      SortBy: { Column: "title", Desc: true },
      Filter: "moon",
      title: "books",
      Rules: [{ Column: "title", Op: "eq", Value: "private cell value" }],
      // What a live tab also holds, and must never be written.
      Page: 4,
      grid: { Columns: ["id"], Rows: [["1"]] },
      at: { row: 0, col: 0 },
      total: { Filter: "", n: 20 },
      error: "no such table",
      message: "20 rows",
    },
    {
      Conn: server,
      title: "Query 2",
      SQL: "DELETE FROM books WHERE id = 1",
      mode: "run",
      pending: { Write: "DELETE", Token: "secret-token", sql: "DELETE FROM books WHERE id = 1" },
      grid: { Columns: ["title"], Rows: [["Paper Moon"]] },
    },
  ];
  const history = [{ Conn: server, SQL: "SELECT 1", Rows: [["1"]] }];
  const kept = sessionOf(live, 1, 2, history);
  assert.deepEqual(kept, {
    v: 1,
    tabs: [
      { Conn: sqlite, Schema: "main", Table: "books", mode: "structure", SortBy: { Column: "title", Desc: true }, Filter: "moon" },
      { Conn: server, title: "Query 2", SQL: "DELETE FROM books WHERE id = 1" },
    ],
    current: 1,
    count: 2,
    history: [{ Conn: server, SQL: "SELECT 1" }],
  });
  const stored = JSON.stringify(kept);
  for (const leak of ["Paper Moon", "secret-token", "pending", "grid", "Rows", "no such table", "Page", "private cell value", "Rules"])
    assert.ok(!stored.includes(leak), leak);
  // What comes back is what was kept, and a connection reads the same as the panel's own.
  assert.deepEqual(sessionFrom(stored), kept);
  assert.equal(JSON.stringify(sessionFrom(stored).tabs[1].Conn), JSON.stringify(server));
});

test("column layouts are isolated by table and endpoint, not by a password entry", () => {
  const table = { Conn: server, Schema: "shop", Table: "books" };
  const original = tableLayoutKey(table);
  const rotated = tableLayoutKey({ ...table, Conn: { ...server, Secret: "replacement" } });
  const otherSchema = tableLayoutKey({ ...table, Schema: "archive" });
  const otherPort = tableLayoutKey({ ...table, Conn: { ...server, Port: 4306 } });
  const otherHost = tableLayoutKey({ ...table, Conn: { ...server, Host: "db.internal" } });
  assert.equal(rotated, original);
  assert.notEqual(otherSchema, original);
  assert.notEqual(otherPort, original);
  assert.notEqual(otherHost, original);
  assert.equal(tableLayoutKey({ ...table, Conn: { ...server, Host: "127.0.0.1" } }), original);
  const json = layoutsText(new Map([[original, ["title"]], [otherSchema, ["author"]], ["invalid", []]]));
  assert.deepEqual([...layoutsFrom(json)], [[original, ["title"]], [otherSchema, ["author"]]]);
  assert.doesNotMatch(json, /space-1|replacement/);
  assert.equal(layoutsFrom("broken JSON").size, 0);
  assert.equal(layoutsFrom(layoutsText(Array.from({ length: 60 }, (_, i) => [String(i), ["id"]]))).size, 48);
});

test("a session keeps the entered host and accepts old connections without one", () => {
  const remote = { ...server, Host: "db.internal" };
  const [tab] = sessionOf([{ Conn: remote, title: "Query 1", SQL: "SELECT 1" }], 0, 1, []).tabs;
  assert.deepEqual(tab.Conn, remote);
  assert.equal(JSON.stringify(sessionFrom(JSON.stringify(sessionOf([{ Conn: server, title: "Query 1", SQL: "" }], 0, 1, []))).tabs[0].Conn), JSON.stringify(server));
  assert.deepEqual(sessionOf([{ Conn: { ...remote, Host: 7 }, title: "Query 1", SQL: "" }], 0, 1, []).tabs, []);
});

test("legacy tabs survive but their positional sort is not restored", () => {
  const old = { v: 1, tabs: [{ Conn: sqlite, Table: "books", Sort: -2 }], current: 0 };
  assert.deepEqual(sessionFrom(JSON.stringify(old)).tabs, [{ Conn: sqlite, Table: "books", mode: "data", Filter: "" }]);
});

test("column filters distinguish NULL, empty text and unavailable cell values", () => {
  assert.deepEqual(cellRuleDraft("name", "text", ""), { Column: "name", Op: "eq", Value: "" });
  assert.deepEqual(cellRuleDraft("name", "text", null), { Column: "name", Op: "null", Value: "" });
  assert.equal(cellRuleDraft("blob", "null", { encoding: "deferred" }), null);
  const stored = "2025-01-02T10:00:00.001";
  assert.deepEqual(cellRuleDraft("at", "datetime", stored, "sqlite"), { Column: "at", Op: "stored-eq", Value: stored });
  assert.ok(columnOperators("datetime", "sqlite").some(([op]) => op === "stored-eq"));
  assert.ok(!columnOperators("datetime", "postgres").some(([op]) => op === "stored-eq"));
  assert.ok(columnOperators("number").some(([op]) => op === "gte"));
  assert.ok(!columnOperators("number").some(([op]) => op === "contains"));
  assert.notEqual(columnFilterKey("a", [{ Column: "name", Op: "null", Value: "" }]), columnFilterKey("a", []));
});

test("a connection keeps only its own fields, and never a password", () => {
  const typed = { ...server, Password: "hunter2", password: "hunter2", extra: { deep: true } };
  const [tab] = sessionOf([{ Conn: typed, title: "Query 1", SQL: "" }], 0, 1, []).tabs;
  assert.deepEqual(tab.Conn, server);
  for (const bad of [
    null,
    "mysql",
    [],
    { ...server, Engine: "oracles" },
    { ...server, Port: "3306" },
    { ...server, Port: 70000 },
    { ...server, Database: "" },
    { ...server, Secret: 7 },
    { Engine: "sqlite" },
  ])
    assert.deepEqual(sessionOf([{ Conn: bad, title: "Query 1", SQL: "SELECT 1" }], 0, 1, []).tabs, [], JSON.stringify(bad));
});

test("SQL over the cap is left out and its tab is kept, and the history is capped", () => {
  const long = "x".repeat(SESSION.sql + 1);
  const most = "y".repeat(SESSION.sql);
  const kept = sessionOf(
    [
      { Conn: sqlite, title: "Query 1", SQL: long },
      { Conn: sqlite, title: "Query 2", SQL: most },
      { Conn: sqlite, Table: "books", Filter: "f".repeat(SESSION.filter + 1), Sort: 1.5, mode: "run" },
    ],
    2,
    2,
    [{ Conn: sqlite, SQL: long }, ...Array.from({ length: 30 }, (_, i) => ({ Conn: sqlite, SQL: "SELECT " + i }))],
  );
  assert.deepEqual(
    kept.tabs.map((t) => t.SQL?.length),
    [0, SESSION.sql, undefined],
  );
  assert.deepEqual(kept.tabs[2], { Conn: sqlite, Table: "books", mode: "data", Filter: "" });
  assert.equal(kept.history.length, SESSION.history);
  assert.equal(kept.history[0].SQL, "SELECT 0");
  assert.equal(kept.history.at(-1).SQL, "SELECT 19");
});

test("all the SQL together has a cap: the shown tab's goes first, the history's last", () => {
  const big = (c) => c.repeat(60 * 1024);
  const tabs = ["a", "b", "c", "d", "e"].map((c, i) => ({ Conn: sqlite, title: "Query " + (i + 1), SQL: big(c) }));
  const kept = sessionOf(tabs, 4, 5, [{ Conn: sqlite, SQL: big("h") }, { Conn: sqlite, SQL: "SELECT 1" }]);
  assert.deepEqual(
    kept.tabs.map((t) => t.SQL[0] ?? ""),
    ["a", "b", "", "", "e"],
  );
  assert.equal(kept.tabs.length, 5);
  // What is left of the room goes to the queries that fit.
  assert.deepEqual(
    kept.history.map((h) => h.SQL),
    ["SELECT 1"],
  );
  assert.deepEqual(sessionFrom(JSON.stringify(kept)), kept);
});

test("the stored session stays under Herdr's 1 MiB a value, whatever the text", () => {
  // As Herdr measures it: the value, a string, encoded as JSON.
  const stored = (kept) => Buffer.byteLength(JSON.stringify(JSON.stringify(kept)));
  for (const c of ['"', "\\", "\n", "\u0001", "é", "漢", "😀", "x"]) {
    const sql = c.repeat(Math.floor(SESSION.sql / c.length));
    const conn = { Engine: "sqlite", Database: "/" + "漢".repeat(1023), Source: "é".repeat(256) };
    const tabs = [
      ...Array.from({ length: 6 }, (_, i) => ({ Conn: conn, title: "Query " + i, SQL: sql })),
      ...Array.from({ length: 6 }, () => ({ Conn: conn, Schema: "漢".repeat(512), Table: "漢".repeat(512), Filter: "漢".repeat(1024) })),
    ];
    const history = Array.from({ length: 30 }, () => ({ Conn: conn, SQL: sql }));
    const kept = sessionOf(tabs, 0, 6, history);
    assert.equal(kept.tabs.length, SESSION.tabs);
    assert.ok(stored(kept) < 1024 * 1024, JSON.stringify(c) + " " + stored(kept));
  }
});

test("over the tab cap the oldest tabs go, never the shown one", () => {
  const tabs = Array.from({ length: SESSION.tabs + 3 }, (_, i) => ({ Conn: sqlite, title: "Query " + (i + 1), SQL: "" }));
  const kept = sessionOf(tabs, 1, tabs.length, []);
  assert.equal(kept.tabs.length, SESSION.tabs);
  assert.equal(kept.tabs[kept.current].title, "Query 2");
  assert.equal(kept.tabs[0].title, "Query 2");
  assert.equal(kept.tabs.at(-1).title, "Query " + tabs.length);
  // No tab shown: the newest stay.
  assert.equal(sessionOf(tabs, -1, 0, []).tabs[0].title, "Query 4");
});

test("stored text that is not a session of this version is an empty pane", () => {
  const empty = { v: 1, tabs: [], current: -1, count: 0, history: [] };
  const good = JSON.stringify(sessionOf([{ Conn: sqlite, title: "Query 1", SQL: "SELECT 1" }], 0, 1, []));
  for (const stored of [
    null,
    undefined,
    "",
    "{",
    "null",
    "7",
    '"tabs"',
    "[]",
    "{}",
    good.replace('"v":1', '"v":2'),
    good.replace('"v":1', '"v":"1"'),
    '{"v":1,"tabs":{"0":{}}}',
    '{"v":1,"tabs":"all"}',
  ])
    assert.deepEqual(sessionFrom(stored), empty, String(stored));
  // What is damaged inside a session is dropped by itself.
  const mixed = sessionFrom(
    JSON.stringify({
      v: 1,
      tabs: [null, 7, "x", [], {}, { Conn: sqlite }, { Conn: sqlite, Table: 9 }, { Conn: sqlite, Table: "books", Schema: 3 }, { Conn: sqlite, Table: "books" }],
      current: "last",
      count: -4,
      history: [null, { Conn: sqlite }, { Conn: sqlite, SQL: 5 }, { Conn: sqlite, SQL: "" }, { SQL: "SELECT 1" }, { Conn: sqlite, SQL: "SELECT 2" }],
    }),
  );
  assert.deepEqual(mixed, {
    v: 1,
    tabs: [
      { Conn: sqlite, title: "Query", SQL: "" },
      { Conn: sqlite, Table: "books", mode: "data", Filter: "" },
    ],
    current: -1,
    count: 0,
    history: [{ Conn: sqlite, SQL: "SELECT 2" }],
  });
  assert.deepEqual(sessionFrom('{"v":1,"tabs":[],"history":"none","current":{}}'), empty);
});

test("clipboard export preserves null and escapes quotes", () => {
  const grid = { Columns: ["x", "y"], Rows: [[null, 'a"b']] };
  assert.deepEqual(JSON.parse(exportPage(grid, true)).rows, grid.Rows);
  assert.equal(exportPage(grid, false), '"x","y"\r\n,"a""b"');
});

test("binary cells are distinguishable and export without replacing any byte", () => {
  const blob = { encoding: "base64", data: "/wD+", bytes: 3 };
  const grid = { Columns: ["payload", "text"], Rows: [[blob, "literal base64:/wD+"]] };
  assert.equal(cellText(blob), "BLOB · 3 B");
  assert.equal(inspect(blob), "/wD+");
  assert.equal(exportPage(grid, false), '"payload","text"\r\n"base64:/wD+","literal base64:/wD+"');
  assert.deepEqual(JSON.parse(exportPage(grid, true)).rows, grid.Rows);
});

test("a connection reads as its database, its engine by name and its port or file", () => {
  assert.deepEqual(describe({ Engine: "sqlite", Database: "/work/data/catalog.sqlite", Source: "File" }), {
    name: "catalog.sqlite",
    engine: "SQLite",
    where: "",
    full: "SQLite · /work/data/catalog.sqlite",
  });
  assert.equal(describe({ Engine: "sqlite", Database: "C:\\work\\catalog.db", Source: "File" }).name, "catalog.db");
  const saved = describe({ Engine: "mariadb", Source: "Host", Port: 3306, Database: "shop", User: "app", Secret: "s-1" });
  assert.deepEqual(saved, {
    name: "shop",
    engine: "MariaDB",
    where: "127.0.0.1:3306",
    full: "MariaDB · shop · 127.0.0.1:3306 · user app",
  });
  const legacy = describe({ Engine: "mysql", Source: "retired", Port: 32768, Database: "db", User: "db" });
  assert.equal(legacy.full, "MySQL · db · 127.0.0.1:32768 · user db");
  // Never a password or a keyring entry's name.
  assert.ok(!saved.full.includes("s-1"));
  // A server on an address the person entered reads and connects there.
  const remote = describe({ Engine: "postgres", Source: "Host", Host: "db.internal", Port: 5433, Database: "shop", User: "app" });
  assert.equal(remote.where, "db.internal:5433");
  assert.equal(remote.full, "PostgreSQL · shop · db.internal:5433 · user app");
  assert.equal(describe({ Engine: "oracle", Source: "Host", Host: "::1", Port: 1521, Database: "XEPDB1", User: "scott" }).where, "[::1]:1521");
  // Oracle: the database is the service name, kept as any server's connection is.
  const oracle = { Engine: "oracle", Source: "Host", Port: 1521, Database: "XEPDB1", User: "scott", Secret: "s-2" };
  assert.equal(describe(oracle).full, "Oracle · XEPDB1 · 127.0.0.1:1521 · user scott");
  assert.deepEqual(sessionOf([{ Conn: oracle, title: "Query 1", SQL: "SELECT 1" }], 0, 1, []).tabs[0].Conn, oracle);
  assert.deepEqual(PORTS, { mysql: "3306", mariadb: "3306", postgres: "5432", oracle: "1521" });
});

test("the panel marks the table the pane of the Herdr tab looked at shows, on that connection", () => {
  const conn = { Engine: "sqlite", Database: "/work/catalog.sqlite", Source: "File" };
  const shown = { space: "s1", tab: "t1", Conn: { ...conn }, Schema: "main", Table: "books" };
  const at = { space: "s1", tab: "t1", conn, pane: true };
  assert.deepEqual(shownTable(shown, at), ["main", "books"]);
  assert.deepEqual(shownTable({ ...shown, Schema: undefined }, at), ["", "books"]);
  // A query tab, an empty pane, or nothing said at all.
  assert.equal(shownTable({ space: "s1", tab: "t1", Conn: conn }, at), null);
  assert.equal(shownTable({ space: "s1", tab: "t1" }, at), null);
  assert.equal(shownTable(null, at), null);
  // Another Herdr tab or space is looked at, the pane is gone, or no connection is open.
  assert.equal(shownTable(shown, { ...at, tab: "t2" }), null);
  assert.equal(shownTable(shown, { ...at, space: "s2" }), null);
  assert.equal(shownTable(shown, { ...at, pane: false }), null);
  assert.equal(shownTable(shown, { ...at, conn: null }), null);
  // Another connection, though its table has the same name.
  assert.equal(shownTable(shown, { ...at, conn: { ...conn, Database: "/work/other.sqlite" } }), null);
});

test("a panel is on screen when no block above it is hidden and its stack shows it", () => {
  const block = { id: "database", content: { mod: "database-explorer" } };
  const stack = (active) => ({ id: "panel-body", active, children: [{ id: "files" }, block] });
  const column = (hidden, active) => ({ id: "panel", hidden, children: [stack(active)] });
  const root = (hidden, active) => ({ id: "root", children: [{ id: "sheet", children: [column(hidden, active)] }] });
  const path = (r) => panelPath(r);
  assert.equal(pathShown(path(root(false, "database"))), true);
  assert.equal(pathShown(path(root(false, "files"))), false, "the stack shows Files");
  assert.equal(pathShown(path(root(true, "database"))), false, "the column is folded");
  assert.equal(pathShown(null), false, "no panel in the layout");
});
