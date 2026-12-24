import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as privacy from "./privacy.js";
import * as model from "./model.js";

const { alias, privateCell, privateConnection, privateType, MASK } = privacy;
const Conn = { Engine: "postgres", Database: "private", Source: "private-service", User: "private-user", Port: 5432 };

test("labels match across views and omit the original word and connection details", () => {
  const d = privateConnection(Conn);
  assert.deepEqual(d, privateConnection({ ...Conn }));
  assert.doesNotMatch(JSON.stringify(d), /private|5432/);
  const hosted = privateConnection({ ...Conn, Host: "db.private.internal" });
  assert.doesNotMatch(JSON.stringify(hosted), /private|5432|internal/);
  assert.doesNotMatch(alias("table", "books"), /books/);
  assert.equal(privateCell("structure", "name", "title"), alias("column", "title"));
  assert.equal(privateCell("relations", "referenced_table_name", "books"), alias("table", "books"));
  assert.equal(privateCell("structure", "type", "VARCHAR(50)"), "varchar");
  assert.equal(privateType("private_type"), "");
  assert.equal(privateCell("structure", "type", "enum('private')"), MASK);
  assert.equal(privateCell("indexes", "indexdef", "private"), MASK);
  for (const mode of ["data", "run", "apply", "explain"])
    for (const v of ["", null, "private", "integer", "0"]) assert.equal(privateCell(mode, "type", v), "••••••");
});

// The view imports span several lines. Supply just the host calls exercised below.
function load(file, names, host) {
  const src = readFileSync(new URL("./" + file + ".js", import.meta.url), "utf8")
    .replace(/^import [^;]+;/gm, "")
    .replace(/^export (?:default )?/gm, "");
  return runInNewContext(src + "\n({" + names + "})", { ...model, ...privacy, ...host });
}

test("hiding an open query removes sensitive elements, blocks SQL and keeps real copies", () => {
  const drawn = [];
  const buttons = {};
  const el = new Proxy(
    {},
    {
      get:
        (_, method) =>
        (...args) => {
          if (method === "child" || method === "tooltip") drawn.push(...args.filter((x) => typeof x === "string"));
          return el;
        },
    },
  );
  const node = () => el;
  let hidden = true;
  const { Viewer, answer } = load("viewer", "Viewer, answer", {
    shared: (key) => hidden && key === "names.hidden",
    theme: () => ({}),
    h_flex: node,
    v_flex: node,
    div: node,
    CHROME: node,
    ICON: node,
    svg: node,
    bar: node,
    icon: node,
    tint: node,
    Scrollbar: { horizontal: node, vertical: node },
    button(id, label, action) {
      buttons[id] = action;
      return el;
    },
  });
  const grid = answer({ Columns: ["private_column"], Rows: [["private_value"]], Types: ["private_type"] }, "run", 0);
  grid.source = "private_executed_sql";
  const tab = {
    Conn,
    Schema: "private_schema",
    title: "private_title",
    n: 1,
    grid,
    result: grid,
    history: true,
    typing: true,
    error: "private_error",
    pending: { sql: "private_sql" },
    cell: {},
    at: { col: 0, row: 0 },
    editor: { value: () => "private_sql", selected_range: () => ({ start: 0, end: 0 }) },
  };
  const viewer = Object.assign(Object.create(Viewer.prototype), {
    props: {},
    active: () => true,
    show() {},
    current: tab,
    tabs: [tab],
  });
  viewer.draw(el, {});
  assert.equal(tab.pending, null);
  assert.ok(drawn.includes(MASK));
  assert.doesNotMatch(drawn.join(" "), /private|5432/);
  assert.equal(buttons["export-displayed"], undefined);
  viewer.run({});
  for (const action of ["run", "apply", "validate", "explain"]) viewer.load(tab, {}, action, "private_sql");
  assert.equal(tab.task, undefined);
  const copies = [];
  for (const id of ["raw", "CSV", "JSON"]) buttons[id]({ write_to_clipboard: (text) => copies.push(text) });
  assert.equal(copies[0], "private_value");
  assert.match(copies[1], /private_column/);
  assert.equal(JSON.parse(copies[2]).rows[0][0], "private_value");

  const blob = { encoding: "base64", data: "/wD+", bytes: 3 };
  tab.grid = answer({ Columns: ["private_column"], Rows: [[blob]], Types: ["BLOB"] }, "run", 0);
  drawn.length = 0;
  viewer.draw(el, {});
  assert.ok(drawn.includes(MASK));
  assert.doesNotMatch(drawn.join(" "), /\/wD\+|3 B|Base64/);
  for (const id of ["raw", "CSV", "JSON"]) buttons[id]({ write_to_clipboard: (text) => copies.push(text) });
  assert.equal(copies[3], blob.data);
  assert.match(copies[4], /base64:\/wD\+/);
  assert.deepEqual(JSON.parse(copies[5]).rows[0][0], blob);

  const deferred = { encoding: "deferred", bytes: 420000, binary: true, token: "private_token" };
  tab.grid = answer({ Columns: ["private_column"], Rows: [[deferred]], Types: ["BLOB"] }, "data", 0);
  tab.cellRead = { value: blob };
  drawn.length = 0;
  viewer.draw(el, {});
  assert.doesNotMatch(drawn.join(" "), /420000|not loaded|private_token|Base64/);
  assert.equal(viewer.copyCell(tab, { write_to_clipboard: () => assert.fail("copied deferred value in Hide Names") }), false);
  hidden = false;
  assert.equal(viewer.copyCell(tab, { write_to_clipboard: (text) => assert.equal(text, blob.data) }), true);
});

test("Run to file sends only the selected SQL, keeps the grid and never sends an Apply request", async () => {
  const jobs = [], calls = [];
  const cx = { notify() {}, spawn(fn) { jobs.push(fn(cx)); }, sleep: () => Promise.resolve() };
  const { Viewer } = load("viewer", "Viewer", {
    shared: () => false,
    async pickFolder() { return "/exports"; },
    async readExportProgress() { return null; },
    async request(payload) {
      calls.push(payload);
      return payload.Action === "describe-select" ? {} : { Message: "Exported 1 rows", File: "/exports/read.jsonl" };
    },
  });
  const selected = "SELECT 1";
  const grid = { Rows: [["previous result"]] };
  const tab = { Conn, grid, editor: { value: () => selected + "; DELETE FROM books", selected_range: () => ({ start: 0, end: selected.length }) } };
  const viewer = Object.assign(Object.create(Viewer.prototype), { current: tab, active: () => true });
  viewer.toggleSQLFile(tab);
  tab.sqlFileOptions.format = "jsonl";
  viewer.exportSQL(tab, tab.sqlFileOptions, cx);
  while (jobs.length) await jobs.shift();
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
    { Action: "describe-select", Conn: { Engine: "postgres" }, SQL: selected },
    { Action: "export-select", SQL: selected, Conn, Format: "jsonl", Folder: "/exports" },
  ]);
  assert.equal(tab.grid, grid);
  assert.equal(tab.message, "Exported 1 rows · /exports/read.jsonl");
  tab.pending = { sql: "DELETE FROM books" };
  viewer.exportSQL(tab, tab.sqlFileOptions, cx);
  assert.equal(calls.length, 2, "a pending write must not open file export");
});

test("SQL export rechecks editor selection and Hide Names after choosing a folder", async () => {
  for (const hide of [true, false]) {
    let hidden = false, sql = "SELECT 1";
    const jobs = [];
    const cx = { notify() {}, spawn(fn) { jobs.push(fn(cx)); } };
    const { Viewer } = load("viewer", "Viewer", {
      shared: (key) => hidden && key === "names.hidden",
      async pickFolder() {
        if (hide) hidden = true;
        else sql = "SELECT 2";
        return "/exports";
      },
      async request(q) { assert.equal(q.Action, "describe-select", "a no-longer-current SQL selection must not dispatch"); return {}; },
    });
    const tab = { Conn, editor: { value: () => sql, selected_range: () => ({ start: 0, end: 0 }) } };
    const viewer = Object.assign(Object.create(Viewer.prototype), { current: tab, active: () => true });
    viewer.toggleSQLFile(tab);
    viewer.exportSQL(tab, tab.sqlFileOptions, cx);
    await Promise.all(jobs);
    assert.equal(tab.task, null);
    if (!hide) assert.match(tab.error, /selection changed/);
  }
});

test("completion dispatches the catalog lookup for an alias, not for text inside a literal", async () => {
  const jobs = [], calls = [];
  let text = "SELECT 'b.ti' FROM catalog.books AS b", caret = text.indexOf("ti") + 2;
  const cx = { notify() {}, spawn(fn) { jobs.push(fn(cx)); } };
  const { Viewer } = load("viewer", "Viewer", {
    shared: () => false,
    async request(payload) { calls.push(payload); return { Columns: ["title", "author"] }; },
  });
  const tab = { Conn, editor: { value: () => text, selected_range: () => ({ start: caret, end: caret }) } };
  const viewer = Object.assign(Object.create(Viewer.prototype), { current: tab, active: () => true });
  viewer.complete(tab, cx);
  assert.equal(jobs.length, 0);
  assert.match(tab.completion.error, /outside comments and strings/);
  viewer.clearCompletion(tab);
  text = "SELECT b.ti FROM catalog.books AS b";
  caret = text.indexOf("ti") + 2;
  viewer.complete(tab, cx);
  await Promise.all(jobs);
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [{ Action: "suggest", Conn, Schema: "catalog", Table: "books", Filter: "" }]);
  assert.deepEqual(JSON.parse(JSON.stringify(tab.completion.items)), [{ label: "title", insert: '"title"' }]);
});

test("export sends the shown filter and format, not pending input or page, and records progress", async () => {
  const jobs = [], sleeping = [];
  let started, reported;
  const requestStarted = new Promise((resolve) => (started = resolve));
  const reportVisible = new Promise((resolve) => (reported = resolve));
  const cx = {
    notify() { if (tab.task?.progress) reported(); },
    spawn(fn) { jobs.push(fn(cx)); },
    sleep() { return new Promise((resolve) => sleeping.push(resolve)); },
  };
  const calls = [];
  let finish;
  const { Viewer, answer } = load("viewer", "Viewer, answer", {
    shared: () => false,
    async pickFolder() { return "/exports"; },
    async readExportProgress() { return { Rows: 11, Bytes: 4096 }; },
    request(payload) { calls.push(payload); started(); return new Promise((resolve) => (finish = resolve)); },
  });
  const rules = [{ Column: "id", Op: "gte", Value: "100" }];
  const g = answer({ Columns: ["id"], Rows: [["100"]] }, "data", 5, { Column: "id", Desc: true }, "shown", rules);
  const tab = { Conn, Table: "books", Schema: "public", grid: g, Filter: "unsaved", Rules: [] };
  const viewer = Object.assign(Object.create(Viewer.prototype), { current: tab, active: () => true });
  viewer.toggleExport(tab, g);
  assert.equal(tab.exportOptions.filtered, true);
  tab.exportOptions.format = "jsonl";
  viewer.tableTool(tab, "export", cx, tab.exportOptions);
  await requestStarted;
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0])), {
    Conn, Schema: "public", Table: "books", Action: "export-rows", Folder: "/exports", Format: "jsonl",
    Filtered: true, Filter: "shown", Rules: rules,
  });
  sleeping.shift()();
  await reportVisible;
  assert.deepEqual(tab.task.progress, { Rows: 11, Bytes: 4096 });
  finish({ Message: "Exported 11 rows", File: "/exports/books.jsonl" });
  await jobs[0];
  sleeping.splice(0).forEach((wake) => wake());
  await Promise.all(jobs);
  assert.equal(tab.message, "Exported 11 rows · /exports/books.jsonl");
  assert.equal(tab.grid, g);
});

test("a reopened table sends its saved column projection on the first read", async () => {
  const jobs = [], calls = [];
  const cx = { notify() {}, spawn(fn) { jobs.push(fn(cx)); }, focus_handle() { return {}; } };
  const store = new Map();
  const target = { Conn: { ...Conn, Secret: "old-key" }, Schema: "public", Table: "books" };
  const input = () => ({ on() {}, set_value() {}, value: () => "", release() {} });
  const { Viewer } = load("viewer", "Viewer", {
    shared: () => false,
    localStorage: { getItem: (key) => store.get(key), setItem: (key, value) => store.set(key, value) },
    InputState: { new: input }, ScrollHandle: { new: () => ({ scroll_to_item() {}, release() {} }) },
    async request(q) {
      calls.push(q);
      return { Columns: q.Columns, AvailableColumns: ["id", "payload"], Rows: [["21"]] };
    },
  });
  const first = new Viewer({}, cx);
  first.active = () => true;
  const opened = (first.current = first.make(target));
  first.load(opened, cx, "data", "", false, ["id"]);
  while (jobs.length) await jobs.shift();
  // Keep the column layout even when no database tab is left in the session.
  first.tabs = [];
  first.save();
  assert.match(store.get("column-layouts"), /"id"/);
  assert.doesNotMatch(store.get("column-layouts"), /old-key|payload/);
  const restored = new Viewer({}, cx);
  restored.active = () => true;
  restored.open({ ...target, Conn: { ...target.Conn, Secret: "rotated-key" } }, cx);
  while (jobs.length) await jobs.shift();
  assert.deepEqual(Array.from(calls[1].Columns), ["id"]);
  assert.equal(calls[1].Page, 0);
  assert.equal(restored.current.grid.Columns.join(), "id");
});

test("metadata next page asks for metadata rather than an SQL or data count", async () => {
  const jobs = [], calls = [], icons = {};
  const cx = { notify() {}, spawn(fn) { jobs.push(fn(cx)); } };
  const el = new Proxy({}, { get: () => () => el });
  const node = () => el;
  const { Viewer, answer } = load("viewer", "Viewer, answer", {
    shared: () => false, theme: () => ({}), div: node, h_flex: node, v_flex: node, segmented: node, bar: node, button: node, CHROME: node,
    icon(id, _path, _tip, fn) { icons[id] = fn; return el; },
    async request(payload) { calls.push(payload); return { Columns: ["name"], Rows: [["field_101"]], MetadataPage: true }; },
  });
  const g = answer({ Columns: ["name"], Rows: [["field_001"]], More: true, MetadataPage: true }, "structure", 0, null, "");
  const tab = { Conn, Table: "wide", mode: "structure", Page: 0, grid: g, scroll: { scroll_to_item() {} }, typed: { set_value() {} } };
  const viewer = Object.assign(Object.create(Viewer.prototype), {
    props: {}, active: () => true, show() {}, tabStrip: node, where: node, grid: node, current: tab, tabs: [tab],
  });
  viewer.draw(el, cx);
  icons.next(cx);
  await Promise.all(jobs);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].Action, "structure");
  assert.equal(calls[0].Page, 1);
  assert.equal(tab.grid.Rows[0][0], "field_101");
});

test("open related table uses the typed target on the selected row, not display text", () => {
  const calls = [];
  let hidden = false;
  const { Viewer } = load("viewer", "Viewer", { shared: (key) => hidden && key === "names.hidden" });
  const grid = { mode: "relations", Related: [{ Schema: "other-schema", Table: "child" }] };
  const tab = { grid, Conn, at: { row: 0 }, cell: {} };
  const viewer = Object.assign(Object.create(Viewer.prototype), { active: () => true, current: tab, open: (target) => calls.push(target) });
  viewer.openRelated(tab, grid, 0, {});
  hidden = true;
  viewer.openRelated(tab, grid, 0, {});
  hidden = false;
  tab.at = { row: 1 };
  viewer.openRelated(tab, grid, 0, {});
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [{ Conn, Schema: "other-schema", Table: "child" }]);
  assert.doesNotMatch(privateCell("relations", "related_schema", "other-schema"), /other-schema/);
});

test("changing Data columns sends a real projection and rejects an older engine's full page", async () => {
  const catalog = ["id", "title", "payload"];
  for (const honored of [true, false]) {
    const actions = [], jobs = [];
    const cx = { notify() {}, spawn(fn) { jobs.push(fn(cx)); } };
    const { Viewer, answer } = load("viewer", "Viewer, answer", {
      shared: () => false,
      async request(payload) {
        actions.push(payload);
        return honored ? { Columns: ["title"], AvailableColumns: catalog, Rows: [["Moon"]] }
          : { Columns: catalog, Rows: [["1", "Moon", "do not show"]] };
      },
    });
    const old = answer({ Columns: catalog, AvailableColumns: catalog }, "data", 2, null, "kept", []);
    const scroll = { scroll_to_item() {} };
    const draft = { catalog, selected: new Set(["title"]) };
    const tab = { Conn, Table: "books", mode: "data", Page: 2, grid: old, columnDraft: draft, scroll, across: scroll,
      Filter: "kept", Rules: [], typed: { set_value() {} } };
    const viewer = Object.assign(Object.create(Viewer.prototype), { current: tab, active: () => true, tabs: [tab] });
    viewer.applyColumns(tab, draft, cx);
    await Promise.all(jobs);
    assert.deepEqual(JSON.parse(JSON.stringify(actions[0].Columns)), ["title"]);
    assert.equal(actions[0].Page, 0);
    assert.equal(actions[0].Filter, "kept");
    if (honored) {
      assert.equal(tab.grid.Columns.join(), "title");
      assert.equal(tab.projection.join(), "title");
    } else {
      assert.equal(tab.grid, old);
      assert.match(tab.error, /did not honor the column selection/);
    }
  }
});

test("export can choose shown columns, and save current value requires a key rather than an offset", async () => {
  const jobs = [], calls = [];
  const cx = {
    notify() {},
    sleep: () => Promise.resolve(),
    spawn(fn) { jobs.push(fn(cx)); },
  };
  const { Viewer, answer } = load("viewer", "Viewer, answer", {
    shared: () => false,
    async pickFolder() { return "/exports"; },
    async readExportProgress() { return null; },
    async request(payload) { calls.push(payload); return { Message: "Saved", File: "/exports/file" }; },
  });
  const key = [{ Column: "id", Type: "INT4", Kind: "int", Value: "60" }];
  const deferred = { encoding: "deferred", bytes: 1200000, binary: true };
  const grid = answer({ Columns: ["payload"], AvailableColumns: ["id", "payload"], Rows: [[deferred]] },
    "data", 4, null, "", [], ["payload"]);
  const tab = { Conn, Table: "books", grid, at: { row: 0, col: 0 } };
  const viewer = Object.assign(Object.create(Viewer.prototype), { current: tab, active: () => true });
  viewer.toggleExport(tab, grid);
  assert.equal(tab.exportOptions.visible, true);
  viewer.tableTool(tab, "export", cx, tab.exportOptions);
  while (jobs.length) await jobs.shift();
  assert.equal(calls[0].Action, "export-columns");
  assert.deepEqual(calls[0].Columns, ["payload"]);
  viewer.tableTool(tab, "save-cell", cx, { grid, at: tab.at });
  assert.equal(calls.length, 1, "a keyless value cannot be saved by row number");
  grid.RowKeys = [key];
  viewer.tableTool(tab, "save-cell", cx, { grid, at: tab.at });
  while (jobs.length) await jobs.shift();
  assert.equal(calls[1].Action, "save-cell");
  assert.equal(calls[1].ColumnName, "payload");
  assert.equal(calls[1].RowKey, key);
  assert.equal(calls[1].Page, undefined);
  assert.equal(calls[1].Row, undefined);
});

test("an export is not sent if Hide Names turns on in the folder picker", async () => {
  let hidden = false;
  const { Viewer } = load("viewer", "Viewer", {
    shared: (key) => hidden && key === "names.hidden",
    async pickFolder() { hidden = true; return "/exports"; },
    request() { assert.fail("must not export after Hide Names was enabled"); },
  });
  const jobs = [];
  const cx = { spawn(fn) { jobs.push(fn(cx)); }, notify() {} };
  const grid = { mode: "data", filter: "visible before picker", rules: [] };
  const tab = { Conn, Table: "books", grid };
  const viewer = Object.assign(Object.create(Viewer.prototype), { current: tab, active: () => true });
  viewer.toggleExport(tab, grid);
  viewer.tableTool(tab, "export", cx, tab.exportOptions);
  await Promise.all(jobs);
  assert.equal(tab.task, null);
});

test("client reads export counters only from the active request", async () => {
  const reads = [];
  let progress = JSON.stringify({ Rows: 2, Bytes: 512 });
  const { readExportProgress } = load("client", "readExportProgress", {
    async readTextFile(path) { reads.push(path); return progress; },
  });
  const task = { path: "/tmp/private/request", inFlight: true };
  assert.deepEqual(JSON.parse(JSON.stringify(await readExportProgress(task))), { Rows: 2, Bytes: 512 });
  progress = '{"Rows":'; // Replacing the file on Windows may make one poll inconclusive.
  assert.equal(await readExportProgress(task), null);
  task.cancelled = true;
  assert.equal(await readExportProgress(task), null);
  assert.deepEqual(reads, ["/tmp/private/request.progress", "/tmp/private/request.progress"]);
});

test("hidden connections reject form submission, file picking and queued menu actions", () => {
  const { Explorer } = load("main", "Explorer", { View: class {}, shared: () => true });
  const panel = new Explorer();
  panel.saved = [Conn];
  panel.edit(Conn);
  panel.submit(Conn);
  panel.pick();
  panel.act({ op: "forget", conn: Conn });
  assert.deepEqual(panel.saved, [Conn]);
  assert.equal(panel.form, undefined);
});

test("hidden connection overlays keep focus and only Escape closes the overlay", () => {
  const closed = [];
  const { Menu, Confirm } = load("overlays", "Menu, Confirm", {
    shared: (key) => key === "names.hidden",
    theme: () => ({}),
    closeOverlay: (id) => closed.push(id),
    div: () => ({
      id() {
        return this;
      },
      track_focus(handle) {
        this.handle = handle;
        return this;
      },
      on_key_down(fn) {
        this.key = fn;
        return this;
      },
      p() {
        return this;
      },
      text_color() {
        return this;
      },
      child(text) {
        this.text = text;
        return this;
      },
    }),
  });
  for (const [Role, kind] of [
    [Menu, "menu"],
    [Confirm, "confirm"],
  ]) {
    const handle = { focus() {} };
    const props = { overlay: kind, [kind]: { label: "private" } };
    const el = new Role(props, { focus_handle: () => handle }).render();
    assert.equal(el.handle, handle);
    assert.equal(el.text, "Names hidden · Esc to close");
    el.key({ key: "enter" }, {});
    assert.deepEqual(closed, []);
    let stopped = false;
    el.key(
      { key: "escape" },
      {
        stop_propagation() {
          stopped = true;
        },
      },
    );
    assert.equal(stopped, true);
    assert.deepEqual(closed.splice(0), [kind]);
  }
});

test("failed helper launch clears only an unconsumed request", async () => {
  for (const failure of ["launch", "cancel", "consumed", "changed"]) {
    let file = null;
    const { request } = load("client", "request", {
      appHome: () => "/home with spaces/herdr-app",
      async exec(command, [arg]) {
        assert.equal(command, "/home with spaces/herdr-app/mods/database-explorer/.runtime/herdr-db");
        if (arg === "new") return { code: 0, stdout: "request" };
        if (failure === "consumed") file = null;
        if (failure === "changed") file = "other";
        throw Error("failed");
      },
      async readTextFile() {
        return file;
      },
      async writeTextFile(path, text, expected) {
        if (path.endsWith(".cancel")) throw Error("failed");
        assert.equal(expected, file);
        file = text;
      },
    });
    const task = { cancelled: failure === "cancel" };
    await assert.rejects(request({ Action: "save", SQL: "private" }, task), /failed/);
    assert.equal(file, failure === "consumed" ? null : failure === "changed" ? "other" : "");
    assert.equal(task.path, null);
  }
});

test("the panel loads the shared saved connections once without discovery", () => {
  const saved = [{ Engine: "sqlite", Database: "/tmp/local.sqlite", Source: "File" }, Conn];
  const jobs = [];
  const published = [];
  const { Explorer } = load("main", "Explorer", {
    View: class {},
    localStorage: { getItem: (key) => key === "connections" ? JSON.stringify(saved) : null },
    shared: () => null,
    setShared(key, value) {
      published.push([key, value]);
      if (key === model.profileStore("s")) assert.equal(value[0].Conn.Engine, "postgres");
    },
    cancel() {},
    panes: () => [],
  });
  const panel = Object.assign(new Explorer(), {
    fields: [null, null, null, null, { set_value() {} }],
  });
  panel.load({ id: "s" }, { spawn: (job) => jobs.push(job) });
  panel.load({ id: "other" }, { spawn: (job) => jobs.push(job) });
  assert.deepEqual(JSON.parse(JSON.stringify(panel.saved)), saved);
  assert.deepEqual(published.map(([key]) => key), [model.profileStore("s"), model.profileStore("other")]);
  assert.deepEqual(jobs, [], "loading connections must not start a background lookup");
});

test("legacy per-space connection lists migrate into the shared list", () => {
  const a = { ...Conn, Profile: "p-a" };
  const b = { Engine: "sqlite", Database: "/tmp/b.sqlite", Source: "File", Profile: "p-b" };
  const stored = new Map([
    ["connections:a", JSON.stringify([a])],
    ["connections:b", JSON.stringify([b, a])],
  ]);
  const { Explorer } = load("main", "Explorer", {
    View: class {},
    spaces: () => [{ id: "a" }, { id: "b" }],
    localStorage: {
      getItem: (key) => (stored.has(key) ? stored.get(key) : null),
      setItem: (key, value) => stored.set(key, value),
      removeItem: (key) => stored.delete(key),
    },
  });
  const panel = new Explorer();
  panel.migrateConnections();
  assert.deepEqual(JSON.parse(stored.get("connections")).map((c) => c.Profile), ["p-a", "p-b"]);
  assert.equal(stored.has("connections:a"), false);
  assert.equal(stored.has("connections:b"), false);
});

test("an in-flight save finishes after switching spaces", async () => {
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  const calls = [];
  const { panel, cx, storage, settle } = panelFixture(async ({ Action }) => {
    calls.push(Action);
    if (Action === "test") {
      await gate;
      return { Rows: [], More: false };
    }
    if (Action === "save") return {};
    return { Deleted: true };
  });
  panel.load({ id: "s" }, cx);
  panel.submit(panel.form, panel.saved[0], cx);
  panel.load({ id: "other" }, cx);
  release();
  await settle();
  if (panel.store) panel.persist(cx);
  await settle();
  const fresh = JSON.parse(storage.get("connections"))[0];
  assert.equal(panel.space, "other");
  assert.equal(fresh.Port, 5433);
  assert.match(fresh.Secret, /^[a-f0-9-]{36}$/);
  assert.deepEqual(calls, ["test", "save", "forget"]);
});

test("switching space keeps the open form, active connection and shared list", () => {
  const { panel, cx, saved } = panelFixture(async () => ({}));
  const form = { ...saved, Database: "draft" };
  panel.load({ id: "s" }, cx);
  panel.form = form;
  panel.editing = saved;
  panel.active = saved;
  panel.tables = [["public", "books"]];
  panel.load({ id: "other" }, cx);
  assert.equal(panel.space, "other");
  assert.deepEqual(JSON.parse(JSON.stringify(panel.saved[0])), JSON.parse(JSON.stringify(saved)));
  assert.equal(panel.form, form);
  assert.equal(panel.editing, saved);
  assert.equal(panel.active, saved);
  assert.deepEqual(panel.tables, [["public", "books"]]);
});

function panelFixture(request) {
  const saved = { ...Conn, Secret: "old" };
  const key = "connections";
  const storage = new Map([[key, JSON.stringify([saved])]]);
  const global = new Map();
  const jobs = [];
  const cx = {
    notify() {
      if (panel.note) panel.recordNote(cx);
    },
    async sleep() {},
    spawn(fn) {
      jobs.push(fn(cx));
    },
  };
  const { Explorer } = load("main", "Explorer", {
    View: class {},
    randomUUID,
    focused: () => ({ space: "s" }),
    shared: (key) => global.get(key),
    setShared: (key, value) => global.set(key, JSON.parse(JSON.stringify(value))),
    request,
    localStorage: {
      getItem: (key) => storage.get(key),
      setItem: (key, value) => storage.set(key, value),
      async flush() {},
    },
  });
  const panel = Object.assign(new Explorer(), {
    space: "s",
    key,
    saved: [saved],
    deleting: new Set(),
    cleared: new Set(),
    settled: new Set(),
    fields: ["127.0.0.1", "db", "user", "5433", "replacement"].map((value) => ({ value: () => value, set_value() {} })),
    form: { ...saved },
    search: { value: () => "" },
    connect() {},
  });
  return {
    panel,
    cx,
    saved,
    storage,
    global,
    async settle() {
      while (jobs.length) await jobs.shift();
    },
  };
}

test("a failed connection test keeps the saved profile and never touches the keyring", async () => {
  const calls = [];
  const { panel, cx, saved, storage, settle } = panelFixture(async ({ Action, Password }) => {
    calls.push([Action, Password]);
    throw Error("authentication failed");
  });
  panel.submit(panel.form, saved, cx);
  await settle();
  assert.deepEqual(calls, [["test", "replacement"]]);
  assert.equal(panel.error.text, "authentication failed");
  assert.equal(panel.saved[0], saved);
  assert.equal(panel.store, undefined);
  assert.equal(storage.has("keyring:new"), false);
  assert.equal(JSON.parse(storage.get(panel.key))[0].Secret, "old");
});

test("Test connection does not save a successful draft", async () => {
  const actions = [];
  const { panel, cx, saved, storage, settle } = panelFixture(async ({ Action }) => actions.push(Action));
  panel.submit(panel.form, saved, cx, true);
  await settle();
  assert.deepEqual(actions, ["test"]);
  assert.equal(panel.saved[0], saved);
  assert.equal(panel.store, undefined);
  assert.equal(storage.has("keyring:new"), false);
  assert.equal(panel.tested, true);
});

test("replacing a password only retires the old entry after the new connection is stored", async () => {
  for (const discard of [true, false]) {
    const calls = [];
    const { panel, cx, saved, storage, global, settle } = panelFixture(async ({ Action, Conn }) => {
      calls.push([Action, Conn.Secret, JSON.parse(storage.get(panel.key))[0].Secret]);
      if (Action === "save" && discard) panel.scope = {};
    });
    panel.submit(panel.form, saved, cx);
    await settle();
    const fresh = calls[1][1];
    assert.match(fresh, /^[a-f0-9-]{36}$/);
    if (panel.store) panel.persist(cx);
    await settle();
    assert.equal(panel.saved[0].Secret, discard ? "old" : fresh);
    assert.deepEqual(calls, [["test", "", "old"], ["save", fresh, "old"], discard ? ["forget", fresh, "old"] : ["forget", "old", fresh]]);
    assert.doesNotMatch([...storage.values()].join(" "), /replacement/);
    const profiles = global.get(model.profileStore("s"));
    assert.equal(Boolean(profiles), !discard);
    if (!discard) {
      assert.equal(profiles[0].Conn.Secret, fresh);
      assert.doesNotMatch(JSON.stringify(profiles), /replacement/);
    }
  }
});

function profileView(global, local, request, host = {}) {
  const jobs = [];
  const state = (value) => ({ value: () => value, selected_range: () => ({ start: 0, end: 0 }),
    on() {}, set_value() {}, focus() {}, release() {} });
  const cx = { focus_handle: () => ({}), notify() {}, async sleep() {}, spawn(fn) { jobs.push(fn(cx)); } };
  const { Viewer } = load("viewer", "Viewer", {
    shared: (key) => global.get(key),
    localStorage: { getItem: (key) => local.get(key), setItem: (key, value) => local.set(key, value) },
    InputState: { new: ({ value = "" }) => state(value) },
    EditorState: { new: ({ value }) => state(value) },
    ScrollHandle: { new: () => ({ scroll_to_item() {} }) },
    code: () => ({}), request, cancel() {}, ...host,
  });
  const viewer = new Viewer({ space: "s", tab: "t" }, cx);
  viewer.active = () => true;
  return { viewer, cx, async settle() { while (jobs.length) await jobs.shift(); } };
}

function parameterInput() {
  let value = "";
  return { on() {}, set_value(v) { value = v; }, value: () => value, release() { value = ""; } };
}

test("Run asks once for typed parameters and stores only the unchanged SQL in history", async () => {
  const SQL = "SELECT $1::bigint, $2::text, $3::text";
  const local = new Map([["session", JSON.stringify(model.sessionOf([{ Conn, SQL }], 0, 1, []))]]);
  const calls = [];
  const global = new Map();
  const { viewer, cx, settle } = profileView(global, local, async (q, task) => {
    task.beforeDispatch?.();
    calls.push(JSON.parse(JSON.stringify(q)));
    if (q.Action === "run") return { Parameters: ["$1", "$2", "$3"] };
    assert.equal(q.Action, "run-bound");
    return { Columns: ["one", "two", "three"], Rows: [[q.Bindings[0].Value, q.Bindings[1].Value, null]] };
  }, { InputState: { new: parameterInput } });
  const tab = viewer.current;
  viewer.load(tab, cx, "run", SQL);
  await settle();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].Bindings, undefined);
  assert.equal(viewer.history.length, 0, "discovering parameters is not a successful run");
  const draft = tab.parameterDraft;
  draft.items[0].kind = "integer";
  draft.items[0].input.set_value("9223372036854775808");
  viewer.submitParameters(tab, draft, cx);
  assert.match(tab.error, /signed 64-bit integer/);
  assert.equal(calls.length, 1);
  draft.items[0].input.set_value("9007199254740993");
  draft.items[1].input.set_value("Private bound text: O'Reilly; Québec");
  draft.items[2].kind = "null";
  viewer.submitParameters(tab, draft, cx);
  await settle();
  assert.equal(calls[1].SQL, SQL);
  assert.deepEqual(calls[1].Bindings, [
    { Kind: "integer", Value: "9007199254740993" }, { Kind: "text", Value: "Private bound text: O'Reilly; Québec" }, { Kind: "null", Value: "" },
  ]);
  assert.equal(tab.result.Rows[0][0], "9007199254740993");
  assert.equal(tab.parameterDraft, null);
  assert.equal(tab.pending, null);
  assert.equal(viewer.history[0].SQL, SQL);
  viewer.save();
  assert.doesNotMatch(local.get("session"), /Private bound text|9007199254740993|Bindings/);
});

test("Run to file discovers parameters before the folder picker and never runs a preview", async () => {
  const SQL = "SELECT $1::text, $2::text";
  const local = new Map([["session", JSON.stringify(model.sessionOf([{ Conn, SQL }], 0, 1, []))]]);
  const calls = [];
  const { viewer, cx, settle } = profileView(new Map(), local, async (q, task) => {
    task.beforeDispatch?.();
    calls.push(JSON.parse(JSON.stringify(q)));
    return q.Action === "describe-select" ? { Parameters: ["$1", "$2"] } : { Message: "Exported 1 rows", File: "/exports/one.jsonl" };
  }, { InputState: { new: parameterInput }, async pickFolder() { calls.push("picker"); return "/exports"; },
    async readExportProgress() { return null; } });
  const tab = viewer.current;
  tab.grid = { Rows: [["old grid"]] };
  viewer.toggleSQLFile(tab);
  tab.sqlFileOptions.format = "jsonl";
  viewer.exportSQL(tab, tab.sqlFileOptions, cx);
  await settle();
  assert.deepEqual(calls, [{ Action: "describe-select", Conn: { Engine: "postgres" }, SQL }]);
  const draft = tab.parameterDraft;
  draft.items[1].kind = "null";
  viewer.submitParameters(tab, draft, cx);
  await settle();
  assert.equal(calls[1], "picker");
  assert.deepEqual(calls[2], { Action: "export-select-bound", Conn, SQL, Format: "jsonl", Folder: "/exports",
    Bindings: [{ Kind: "text", Value: "" }, { Kind: "null", Value: "" }] });
  assert.equal(calls.length, 3);
  assert.equal(tab.grid.Rows[0][0], "old grid");
  assert.equal(viewer.history.length, 0);
});

test("a parameter form cannot run after its selection, profile, or visibility changes", async () => {
  const SQL = "SELECT $1::text";
  for (const change of ["range", "credential", "hidden"]) {
    const local = new Map([["session", JSON.stringify(model.sessionOf([{ Conn, SQL }], 0, 1, []))]]);
    const global = new Map();
    const { viewer, cx, settle } = profileView(global, local, async (q) => {
      assert.equal(q.Action, "run", "must not dispatch a stale bound read");
      return { Parameters: ["$1"] };
    }, { InputState: { new: parameterInput } });
    const tab = viewer.current;
    viewer.load(tab, cx, "run", SQL);
    await settle();
    const draft = tab.parameterDraft;
    draft.items[0].input.set_value("not dispatched");
    if (change === "hidden") global.set("names.hidden", true);
    else if (change === "credential") {
      const updated = model.savedProfile({ ...Conn, Secret: "updated" }, Conn, () => "profile");
      global.set(model.profileStore("s"), model.profileSnapshot([updated]));
    } else tab.editor.selected_range = () => ({ start: 0, end: 7 });
    viewer.submitParameters(tab, draft, cx);
    await settle();
    assert.equal(tab.parameterDraft, null);
    assert.equal(draft.items[0].input.value(), "");
    assert.equal(tab.grid, undefined);
  }
});

test("Run to file never hands bound values to the helper if Hide Names changes in the folder picker", async () => {
  const SQL = "SELECT $1::text";
  const local = new Map([["session", JSON.stringify(model.sessionOf([{ Conn, SQL }], 0, 1, []))]]);
  const global = new Map();
  const { viewer, cx, settle } = profileView(global, local, async (q) => {
    assert.equal(q.Action, "describe-select", "no bound values should be sent to the helper");
    return { Parameters: ["$1"] };
  }, { InputState: { new: parameterInput }, async pickFolder() { global.set("names.hidden", true); return "/exports"; } });
  const tab = viewer.current;
  viewer.toggleSQLFile(tab);
  viewer.exportSQL(tab, tab.sqlFileOptions, cx);
  await settle();
  const draft = tab.parameterDraft;
  draft.items[0].input.set_value("private bound value");
  viewer.submitParameters(tab, draft, cx);
  await settle();
  assert.equal(tab.task, null);
  assert.equal(tab.parameterDraft, null);
  assert.equal(draft.items[0].input.value(), "");
});

test("SQL Result and Plan survive failures, cancellation, and stale replies independently", async () => {
  const SQL = "SELECT title FROM books";
  const local = new Map([["session", JSON.stringify(model.sessionOf([{ Conn, SQL }], 0, 1, []))]]);
  let resolveRun;
  const { viewer, cx, settle } = profileView(new Map(), local, async (q) => {
    if (q.SQL === "bad SQL") throw Error("syntax error");
    if (q.SQL === "slow SQL") return new Promise((resolve) => (resolveRun = resolve));
    if (q.Action === "validate") return { Message: "Prepared" };
    if (q.Action === "explain") return { Columns: ["detail"], Rows: [["SCAN books"]] };
    return { Columns: ["title"], Rows: [["Moon"]] };
  });
  const tab = viewer.current;
  const load = async (action, sql = SQL) => { viewer.load(tab, cx, action, sql); await settle(); };
  await load("run");
  const previous = tab.grid;
  assert.equal(previous.source, SQL);
  assert.equal(previous.Rows[0][0], "Moon");
  await load("run", "bad SQL");
  assert.equal(tab.grid, previous);
  assert.match(tab.error, /syntax error/);
  await load("explain");
  const plan = tab.plan;
  assert.equal(tab.grid, plan);
  assert.equal(plan.Rows[0][0], "SCAN books");
  assert.equal(tab.result, previous);
  await load("explain", "bad SQL");
  assert.equal(tab.grid, plan);
  viewer.selectOutput(tab, "result");
  assert.equal(tab.grid, previous);
  await load("validate");
  assert.equal(tab.grid, previous);

  viewer.load(tab, cx, "run", "slow SQL");
  tab.task.cancelled = true;
  resolveRun({ Columns: ["title"], Rows: [["must not replace the result"]] });
  await settle();
  assert.equal(tab.grid, previous);
  assert.equal(tab.message, "Cancelled");
  viewer.load(tab, cx, "run", "slow SQL");
  tab.version = {};
  resolveRun({ Columns: ["title"], Rows: [["stale answer"]] });
  await settle();
  assert.equal(tab.grid, previous);
  assert.equal(tab.plan, plan);
  viewer.save();
  assert.doesNotMatch(local.get("session"), /Moon|SCAN books|"Rows"/);
});

// Everything the view builds records its buttons and the text it shows.
function capture(host = {}) {
  const buttons = {}, drawn = [];
  const el = new Proxy({}, {
    get: (_, method) => (...args) => {
      if (method === "child" || method === "tooltip") drawn.push(...args.filter((x) => typeof x === "string"));
      return el;
    },
  });
  const node = () => el;
  return {
    el, drawn, buttons, reset() { drawn.length = 0; for (const id of Object.keys(buttons)) delete buttons[id]; },
    host: {
      theme: () => ({}),
      h_flex: node, v_flex: node, div: node, svg: node, ICON: node, CHROME: node, bar: node, icon: node, tint: node,
      field: node, empty: node, working: node, mono: () => "mono",
      segmented: (id, options) => { drawn.push(...options.map(([, label]) => label)); return el; },
      Scrollbar: { horizontal: node, vertical: node },
      Editor: { new: node },
      button(id, label, action) { buttons[id] = action; drawn.push(label); return el; },
      ...host,
    },
  };
}

// An editor whose caret and text the test moves.
function sqlEditor(text, start = 0, end = start) {
  const range = { start, end };
  return {
    value: () => text,
    selected_range: () => ({ ...range }),
    move(at) { range.start = range.end = at; },
    select(from, to) { range.start = from; range.end = to; },
    edit(next) { text = next; },
    on() {}, set_value() {}, focus() {}, release() {},
  };
}

test("Preview rows and Count matching rows are read-only outputs of one review, never an execution", async () => {
  const Conn = { Engine: "sqlite", Database: "/tmp/books.sqlite" };
  const SQL = "UPDATE books SET title='Sun' WHERE id>=2";
  const local = new Map([["session", JSON.stringify(model.sessionOf([{ Conn, SQL }], 0, 1, []))]]);
  const global = new Map();
  const calls = [];
  const rows = Array.from({ length: 100 }, (_, i) => [String(i + 2), "Moon"]);
  const { el, drawn, buttons, reset, host } = capture();
  const { viewer, cx, settle } = profileView(global, local, async (q, task) => {
    task.beforeDispatch?.();
    if (q.Action === "validate") return { Message: "ok" };
    calls.push(JSON.parse(JSON.stringify(q)));
    if (q.Action === "run")
      return { Write: "UPDATE", Token: "reviewed-token", Warning: "Check the filter before applying changes.",
        Preview: "SELECT * FROM books WHERE id>=2 LIMIT 100" };
    if (q.Action === "preview-write") return { Columns: ["id", "title"], Types: ["INTEGER", "TEXT"], Rows: rows, More: true };
    if (q.Action === "count-preview") return { Total: 111 };
    assert.fail("unexpected " + q.Action);
  }, { ...host, EditorState: { new: ({ value }) => sqlEditor(value) } });
  cx.timer = { after() {} };
  viewer.show = () => {};
  const tab = viewer.current;
  viewer.load(tab, cx, "run", SQL);
  await settle();
  assert.equal(calls.length, 1);
  const review = tab.pending;
  assert.equal(review.Token, "reviewed-token");
  viewer.draw(el, cx);
  assert.ok(drawn.includes("Confirm UPDATE"));
  assert.ok(drawn.includes("Preview rows") && drawn.includes("Count matching rows"));

  // Count, from the review: the review is spent by its read, and nothing is executed.
  buttons["count-preview"](cx);
  await settle();
  assert.deepEqual(calls[1], { Action: "count-preview", Conn: tab.Conn, SQL, Confirm: "reviewed-token" });
  assert.equal(tab.pending, null);
  assert.equal(tab.output, "preview");
  assert.equal(tab.previewSpec.total, 111);
  assert.equal(tab.preview, null);
  reset();
  viewer.draw(el, cx);
  assert.ok(drawn.includes("Preview") && drawn.includes("Result") && drawn.includes("Plan"));
  assert.ok(drawn.includes("No sample loaded · last count: 111 matching · read-only snapshot"));
  assert.ok(drawn.includes(SQL), "the preview is labeled with the statement it previews");
  assert.equal(buttons.apply, undefined, "a preview never shows Execute");

  // The sample is a read of its own; one row past the page says the sample is limited.
  buttons["load-sample"](cx);
  await settle();
  assert.deepEqual(calls[2], { Action: "preview-write", Conn: tab.Conn, SQL, Confirm: "reviewed-token" });
  const sample = tab.preview;
  assert.equal(tab.error, "");
  assert.equal(sample.Rows.length, 100);
  assert.equal(sample.More, true);
  assert.equal(sample.source, SQL);
  assert.equal(tab.grid, sample);
  assert.equal(tab.result, undefined, "a preview is not a result of the SQL");
  reset();
  viewer.draw(el, cx);
  assert.ok(drawn.includes("100 shown · more rows matched · last count: 111 matching · read-only snapshot"));
  assert.equal(buttons["load-sample"], undefined);
  viewer.selectOutput(tab, "result");
  assert.equal(tab.grid, tab.result, "no result yet: the sample leaves the grid for an empty result");
  viewer.selectOutput(tab, "preview");
  assert.equal(tab.grid, sample);
  buttons["count-sample"](cx);
  await settle();
  assert.deepEqual(calls[3], { Action: "count-preview", Conn: tab.Conn, SQL, Confirm: "reviewed-token" });
  assert.equal(calls.length, 4);
  assert.ok(calls.every((q) => q.Action !== "apply" && q.Bindings === undefined));
  assert.equal(viewer.history.length, 0, "the generated read is not a query that ran");
  // The spent review executes nothing.
  viewer.load(tab, cx, "apply", SQL);
  await settle();
  assert.equal(calls.length, 4);
  assert.equal(tab.error, "Connection or selection changed. Run again to review.");

  // An edit ends the preview with the review it came from.
  tab.editor.edit(SQL + "1");
  viewer.edited(tab, cx);
  assert.equal(tab.previewSpec, null);
  assert.equal(tab.preview, null);
  assert.equal(tab.output, "result");
  viewer.load(tab, cx, "run", SQL + "1");
  await settle();
  assert.equal(calls.length, 5);
  // Hide Names admits no preview, and keeps what it shows masked.
  global.set("names.hidden", true);
  viewer.beginPreview(tab, tab.pending, false, cx);
  reset();
  viewer.draw(el, cx);
  await settle();
  assert.equal(calls.length, 5);
  assert.equal(tab.pending, null);
  assert.equal(tab.previewSpec, null);
  assert.doesNotMatch(drawn.join(" "), /Preview rows|Count matching rows|reviewed-token/);
  viewer.save();
  assert.doesNotMatch(local.get("session"), /Moon|reviewed-token|"Rows"/);
});

test("Run current statement runs only the statement at the caret, with Run's parameter prompt and review", async () => {
  const Conn = { Engine: "sqlite", Database: "/tmp/books.sqlite" };
  const draft = "SELECT 1;\nSELECT ? AS name;\nUPDATE books SET title='Sun' WHERE id=1;\nSELECT 'tail'";
  const read = "SELECT ? AS name", write = "UPDATE books SET title='Sun' WHERE id=1";
  const at = (text) => draft.indexOf(text) + 3;
  const inside = (caret) => [read, write].find((s) => caret >= draft.indexOf(s) && caret <= draft.indexOf(s) + s.length) ?? "";
  const local = new Map([["session", JSON.stringify(model.sessionOf([{ Conn, SQL: draft }], 0, 1, []))]]);
  const calls = [];
  const global = new Map();
  let lookup = inside, duringLookup = () => {};
  const { viewer, cx, settle } = profileView(global, local, async (q, task) => {
    task.beforeDispatch?.();
    if (q.Action === "validate") return { Message: "ok" };
    calls.push(JSON.parse(JSON.stringify(q)));
    if (q.Action === "statement-at") {
      assert.equal(q.SQL, draft, "the whole draft is looked through, never sent to the database");
      duringLookup();
      return { Statement: lookup(q.Caret) };
    }
    if (q.Action === "run")
      return q.SQL === read ? { Parameters: ["?"] } : { Write: "UPDATE", Token: "write-token", Warning: "Check the filter before applying changes." };
    if (q.Action === "apply") return { Write: "UPDATE", Message: "UPDATE complete · 1 affected" };
    assert.equal(q.Action, "run-bound");
    return { Columns: ["name"], Rows: [[q.Bindings[0].Value]] };
  }, { EditorState: { new: ({ value }) => sqlEditor(value) }, InputState: { new: parameterInput } });
  const tab = viewer.current;
  // A selection belongs to Run.
  tab.editor.select(0, 8);
  viewer.runCurrent(tab, cx);
  assert.equal(calls.length, 0);
  assert.match(tab.error, /Use Run for the selected SQL/);
  // A read with a parameter: the prompt is for the one statement, and so is the bound read.
  tab.editor.move(at(read));
  viewer.runCurrent(tab, cx);
  await settle();
  assert.deepEqual(calls[0], { Action: "statement-at", Conn: { Engine: "sqlite" }, SQL: draft, Caret: at(read) });
  assert.deepEqual(calls[1], { Action: "run", Conn: tab.Conn, Page: 0, SortBy: null, Filter: "", Rules: [], SQL: read });
  const form = tab.parameterDraft;
  assert.equal(form.scope.sql, read);
  form.items[0].input.set_value("private value");
  viewer.submitParameters(tab, form, cx);
  await settle();
  assert.equal(calls[2].Action, "run-bound");
  assert.equal(calls[2].SQL, read);
  assert.equal(viewer.history.length, 1, "history keeps the statement, not the draft");
  assert.equal(viewer.history[0].SQL, read);
  // A write: reviewed as Run reviews it, and executed only while the caret has not moved.
  tab.editor.move(at(write));
  viewer.runCurrent(tab, cx);
  await settle();
  assert.deepEqual(calls[3], { Action: "statement-at", Conn: { Engine: "sqlite" }, SQL: draft, Caret: at(write) });
  assert.equal(calls[4].Action, "run");
  assert.equal(calls[4].SQL, write);
  assert.equal(tab.pending.sql, write);
  tab.editor.move(at(write) + 5);
  viewer.load(tab, cx, "apply", tab.pending.sql);
  await settle();
  assert.equal(calls.length, 5);
  assert.equal(tab.pending, null);
  assert.equal(tab.error, "Connection or selection changed. Run again to review.");
  tab.editor.move(at(write));
  viewer.runCurrent(tab, cx);
  await settle();
  viewer.load(tab, cx, "apply", tab.pending.sql);
  await settle();
  assert.deepEqual(calls[7], { ...calls[1], Action: "apply", SQL: write, Confirm: "write-token", Typed: "" });
  assert.equal(calls.filter((q) => q.Action === "apply").length, 1);
  // The caret moved while the statement was looked up: nothing runs.
  tab.editor.move(at(read));
  duringLookup = () => tab.editor.move(at(read) + 2);
  viewer.runCurrent(tab, cx);
  await settle();
  duringLookup = () => {};
  assert.equal(calls.length, 9);
  assert.equal(calls[8].Action, "statement-at");
  assert.equal(tab.message, "The caret or selection moved. Run current statement again.");
  // The helper's refusal is shown, and Hide Names sends nothing.
  lookup = () => "";
  viewer.runCurrent(tab, cx);
  await settle();
  assert.equal(tab.error, "Place the caret inside a supported SQL statement.");
  const sent = calls.length;
  global.set("names.hidden", true);
  viewer.runCurrent(tab, cx);
  await settle();
  assert.equal(calls.length, sent);
});

test("the statement lookup and review previews fail closed on an old helper", async () => {
  for (const Action of ["statement-at", "preview-write", "count-preview"]) {
    const files = new Map();
    const { request } = load("client", "request", {
      appHome: () => "/home",
      async exec(_, args) {
        return { code: 0, stdout: args[0] === "new" ? "/tmp/herdr-db-1/request" : JSON.stringify({ Error: "unknown action" }) };
      },
      async writeTextFile(path, text) { files.set(path, text); },
    });
    const payload = { Action, Conn: { Engine: "sqlite", Database: "/tmp/books.sqlite" }, SQL: "UPDATE books SET title='Sun' WHERE id=1",
      Confirm: "token", Caret: 0 };
    await assert.rejects(() => request(payload), /out of date/);
    assert.deepEqual(JSON.parse(files.get("/tmp/herdr-db-1/request")), payload);
    assert.equal(files.size, 1, "nothing is cancelled or staged for an unknown action");
  }
});

test("Save displayed rows sends only the retained SQL result; not the plan, editor or connection", async () => {
  const SQL = "UPDATE books SET copies=2 RETURNING title";
  const local = new Map([["session", JSON.stringify(model.sessionOf([{ Conn, SQL }], 0, 1, []))]]);
  const calls = [];
  const { viewer, cx, settle } = profileView(new Map(), local, async (payload) => {
    calls.push(JSON.parse(JSON.stringify(payload)));
    switch (payload.Action) {
      case "run": return { Write: "UPDATE", Token: "review" };
      case "apply": return { Columns: ["title", "title"], Rows: [["Moon", null]], More: true };
      case "explain": return { Columns: ["detail"], Rows: [["SCAN books"]] };
      case "export-displayed": return { Message: "Exported 1 rows", File: "/exports/displayed.jsonl" };
      default: assert.fail("Unexpected action " + payload.Action);
    }
  }, { pickFolder: async () => "/exports", readExportProgress: async () => null });
  const tab = viewer.current;
  viewer.load(tab, cx, "run", SQL);
  await settle();
  viewer.load(tab, cx, "apply", SQL);
  await settle();
  const result = tab.result;
  viewer.load(tab, cx, "explain", "SELECT title FROM books");
  await settle();
  viewer.toggleDisplayedFile(tab, tab.grid);
  assert.equal(tab.displayFileOptions, null, "no Save displayed rows for Plan");
  viewer.selectOutput(tab, "result");
  viewer.toggleDisplayedFile(tab, result);
  tab.displayFileOptions.format = "jsonl";
  viewer.exportDisplayed(tab, tab.displayFileOptions, cx);
  await settle();
  assert.deepEqual(calls.map((q) => q.Action), ["run", "apply", "explain", "export-displayed"]);
  assert.deepEqual(calls[3], { Action: "export-displayed", Format: "jsonl", Folder: "/exports",
    Columns: ["title", "title"], Rows: [["Moon", null]] });
  assert.equal(tab.grid, result);
  assert.match(tab.message, /displayed\.jsonl/);
});

test("Save displayed rows rechecks Hide Names and the retained result after the picker", async () => {
  const local = new Map([["session", JSON.stringify(model.sessionOf([{ Conn, SQL: "SELECT 1" }], 0, 1, []))]]);
  for (const change of ["hide", "switch", "replace"]) {
    const global = new Map();
    const { viewer, cx, settle } = profileView(global, local, () => assert.fail("stale snapshot was dispatched"), {
      async pickFolder() {
        if (change === "hide") global.set("names.hidden", true);
        if (change === "switch") viewer.current = {};
        if (change === "replace") tab.result = { ...grid };
        return "/exports";
      },
    });
    const tab = viewer.current;
    const grid = (tab.grid = tab.result = { Columns: ["n"], Rows: [["1"]] });
    viewer.toggleDisplayedFile(tab, grid);
    viewer.exportDisplayed(tab, tab.displayFileOptions, cx);
    await settle();
    assert.equal(tab.task, null);
  }
});

test("displayed file transport keeps UTF-8 parts in the destination and fails closed on an old helper", async () => {
  const staged = "/exports/.herdr-db-displayed-1/request";
  // Put a surrogate pair across the nominal split point, and control chars after it.
  const prefix = '{"Columns":["x"],"Rows":[["';
  const payload = { Action: "export-displayed", Format: "jsonl", Folder: "/exports", Columns: ["x"],
    Rows: [["x".repeat(128 * 1024 - prefix.length - 1) + "🙂" + "\u0001".repeat(150000)]] };
  for (const old of [true, false]) {
    const files = new Map(), calls = [];
    const { request } = load("client", "request", {
      appHome: () => "/home",
      async exec(_, args) {
        calls.push(Array.from(args));
        if (args[0] === "new-displayed") return { code: 0, stdout: old ? "herdr-db expects a request file" : staged };
        return { code: 0, stdout: JSON.stringify({ File: "/exports/displayed.jsonl" }) };
      },
      async writeTextFile(path, text) {
        assert.ok(Buffer.byteLength(text) <= 512 * 1024);
        files.set(path, Buffer.from(text));
      },
    });
    if (old) {
      await assert.rejects(() => request(payload), /out of date/);
      assert.equal(files.size, 0);
      assert.equal(calls.length, 1);
      continue;
    }
    await request(payload);
    assert.deepEqual(calls, [["new-displayed", "/exports"], [staged]]);
    const meta = JSON.parse(files.get(staged));
    assert.ok(meta.DisplayedParts > 1);
    assert.equal(meta.Action, "export-displayed");
    assert.equal(meta.Rows, undefined);
    const joined = Buffer.concat(Array.from({ length: meta.DisplayedParts }, (_, i) => files.get(staged + ".rows-" + i)));
    assert.deepEqual(JSON.parse(joined).Rows, payload.Rows);
  }
});

test("a stopped displayed transfer discards its destination stage without dispatching", async () => {
  const staged = "/exports/.herdr-db-displayed-2/request";
  const calls = [], files = [];
  let stop = false;
  const { request } = load("client", "request", {
    appHome: () => "/home",
    async exec(_, args) {
      calls.push(Array.from(args));
      return { code: 0, stdout: staged };
    },
    async writeTextFile(path) { files.push(path); stop = true; },
  });
  await assert.rejects(() => request({ Action: "export-displayed", Folder: "/exports", Columns: ["n"], Rows: [["1"]] }, {
    beforeDispatch() { if (stop) throw Error("Cancelled"); },
  }), /Cancelled/);
  assert.deepEqual(files, [staged + ".rows-0"]);
  assert.deepEqual(calls, [["new-displayed", "/exports"], ["discard-displayed", staged]]);
});

test("same-endpoint rotation follows a legacy SQL tab across restarts and invalidates its review", async () => {
  const keys = new Set(["old"]);
  const f = panelFixture(async ({ Action, Conn }) => {
    if (Action === "save") keys.add(Conn.Secret);
    if (Action === "forget") {
      assert.equal(f.global.get(model.profileStore("s"))[0].Conn.Secret, f.panel.saved[0].Secret);
      return { Deleted: keys.delete(Conn.Secret) };
    }
  });
  const { panel, saved, global } = f;
  panel.publishProfiles("s", panel.saved);
  const sql = "UPDATE books SET copies=copies+1 RETURNING copies";
  const local = new Map([["session", JSON.stringify(model.sessionOf([{ Conn: saved, title: "Books", SQL: sql }], 0, 1,
    [{ Conn: saved, SQL: "SELECT 42" }]))]]);
  const calls = [];
  const request = async (q) => {
    calls.push(q);
    assert.ok(keys.has(q.Conn.Secret), "attempted to use a retired keyring entry");
    if (q.Action === "apply") return { Columns: ["copies"], Rows: [["2"]], Message: "UPDATE complete · 1 affected" };
    return { Write: "UPDATE", Token: "for " + q.Conn.Secret };
  };
  const { viewer, cx, settle } = profileView(global, local, request);
  const tab = viewer.current;
  viewer.load(tab, cx, "run", sql);
  await settle();
  assert.equal(tab.pending.Token, "for old");

  async function rotate(old, password) {
    panel.form = { ...old };
    panel.fields = [old.Host ?? "127.0.0.1", old.Database, old.User, String(old.Port), password].map((v) => ({ value: () => v, set_value() {} }));
    panel.submit(panel.form, old, f.cx);
    await f.settle();
    panel.persist(f.cx);
    await f.settle();
    return panel.saved[0];
  }
  const first = await rotate(saved, "first-new-password");
  // Do not give the pane a draw between Save and a stale Execute callback.
  viewer.load(tab, cx, "apply", sql);
  await settle();
  assert.equal(calls.length, 1);
  assert.equal(tab.pending, null);
  assert.match(tab.error, /Run again to review/);
  assert.equal(tab.Conn.Secret, first.Secret);
  assert.deepEqual([...keys], [first.Secret]);

  const second = await rotate(first, "second-new-password");
  assert.equal(first.Profile, second.Profile);
  assert.deepEqual([...keys], [second.Secret]);
  // A closed pane may still have the original descriptor, never written after either edit.
  const restored = profileView(global, local, request);
  const reopened = restored.viewer.current;
  assert.equal(reopened.Conn.Secret, "old");
  assert.equal(reopened.editor.value(), sql);
  assert.equal(calls.length, 1, "restoring a query tab must not execute it");
  restored.viewer.load(reopened, restored.cx, "run", sql);
  await restored.settle();
  assert.equal(reopened.pending.Token, "for " + second.Secret);
  restored.viewer.load(reopened, restored.cx, "apply", sql);
  await restored.settle();
  assert.equal(calls[2].Confirm, "for " + second.Secret);
  assert.equal(reopened.grid.Rows[0][0], "2");
  assert.match(reopened.message, /1 affected/);
  assert.equal(model.connectionKey(model.resolveConnection(restored.viewer.history[1].Conn, global.get(model.profileStore("s")))),
    model.connectionKey(reopened.Conn));
  restored.viewer.save();
  const kept = model.sessionFrom(local.get("session"));
  assert.equal(kept.tabs[0].Conn.Profile, second.Profile);
  assert.doesNotMatch(local.get("session"), /new-password|"Rows"|"Legacy"/);
});

test("changed targets block tab requests until explicit selection; returning to the old endpoint does not reattach", async () => {
  const key = model.profileStore("s");
  const original = model.savedProfile({ ...Conn, Source: "Host", Secret: "unchanged" }, null, () => "original");
  const SQL = "DELETE FROM books WHERE id=1";
  const calls = [];
  for (const field of ["Host", "Database", "User", "Port", "Engine"]) {
    const latest = model.savedProfile({ ...original, [field]: { Host: "db.other", Database: "different", User: "other", Port: 4444, Engine: "mysql" }[field] },
      original, () => "changed-" + field);
    const returned = model.savedProfile({ ...original }, latest, () => "new-id");
    assert.equal(model.resolveConnection(original, model.profileSnapshot([returned])), null);
    const global = new Map([[key, model.profileSnapshot([original])]]);
    const local = new Map([["session", JSON.stringify(model.sessionOf([{ Conn: original, SQL }], 0, 1, []))]]);
    let finishReview;
    const fixture = profileView(global, local, (q) => {
      calls.push(q);
      return new Promise((resolve) => (finishReview = resolve));
    });
    const { viewer, cx, settle } = fixture;
    const tab = viewer.current;
    viewer.load(tab, cx, "run", SQL);
    global.set(key, model.profileSnapshot([latest]));
    finishReview({ Token: "old-review", Write: "DELETE" });
    await settle();
    assert.equal(tab.pending, null, "an older reply cannot restore a pending review");
    const before = calls.length;
    viewer.load(tab, cx, "run", SQL);
    assert.equal(calls.length, before);
    assert.equal(tab.disconnected, true);
    global.set("names.hidden", true);
    viewer.chooseConnection(tab, latest, cx);
    assert.equal(tab.Conn.Profile, "original");
    global.delete("names.hidden");
    viewer.chooseConnection(tab, original, cx);
    assert.equal(tab.Conn.Profile, "original", "a stale choice must not attach to a removed profile");
    viewer.chooseConnection(tab, latest, cx);
    assert.equal(tab.Conn.Profile, latest.Profile);
    assert.equal(tab.editor.value(), SQL);
    assert.equal(tab.disconnected, false);
    assert.equal(calls.length, before, "selecting another connection must not run anything");
    viewer.load(tab, cx, "apply", SQL);
    assert.equal(calls.length, before, "the earlier review must not carry across reselection");
  }
});

test("an Apply not yet dispatched is stopped if credentials rotate during request setup", async () => {
  const key = model.profileStore("s");
  const original = model.savedProfile({ ...Conn, Secret: "initial" }, null, () => "profile");
  const fresh = model.savedProfile({ ...original, Secret: "new-key" }, original, () => assert.fail("replaced profile"));
  const global = new Map([[key, model.profileSnapshot([original])]]);
  let file = "";
  const { request } = load("client", "request", {
    appHome: () => "/home",
    async exec(_, [arg]) {
      assert.equal(arg, "new", "must not send the confirmed write to the engine");
      return { code: 0, stdout: "request" };
    },
    async writeTextFile(_, text) {
      file = text;
      if (text) global.set(key, model.profileSnapshot([fresh]));
    },
    async readTextFile() { return file; },
  });
  const SQL = "UPDATE books SET copies=0";
  const local = new Map([["session", JSON.stringify(model.sessionOf([{ Conn: original, SQL }], 0, 1, []))]]);
  const { viewer, cx, settle } = profileView(global, local, request);
  const tab = viewer.current;
  tab.pending = { Conn: tab.Conn, Token: "initial-review", sql: SQL };
  viewer.load(tab, cx, "apply", SQL);
  await settle();
  assert.match(tab.error, /Run again to review/);
  assert.equal(tab.pending, null);
  assert.equal(file, "");
});

test("Forget retries a failed deletion after reload and respects shared entries", async () => {
  let attempts = 0;
  const { panel, cx, saved, storage, settle } = panelFixture(async () => {
    if (++attempts === 1) throw Error("locked");
  });
  panel.saved.push({ ...saved, Port: 5555 });
  panel.act({ op: "forget", conn: saved });
  panel.persist(cx);
  await settle();
  assert.equal(attempts, 0);
  panel.act({ op: "forget", conn: panel.saved[0] });
  panel.persist(cx);
  await settle();
  assert.match(panel.error.text, /locked/);
  assert.equal(JSON.parse(storage.get("keyring:new"))[0].entry, "old");
  panel.sweep(cx);
  await settle();
  assert.equal(attempts, 2);
  assert.ok(panel.cleared.has("old"));
});

test("a failed sort restores the last good Data page and sort", async () => {
  const jobs = [];
  const cx = { notify() {}, spawn(fn) { jobs.push(fn(cx)); } };
  const { Viewer, answer } = load("viewer", "Viewer, answer", {
    shared: () => false,
    async request() { throw Error("column has no order"); },
  });
  const sort = { Column: "id", Desc: false };
  const rules = [{ Column: "payload", Op: "not-null", Value: "" }];
  const grid = answer({ Columns: ["id", "payload"], Rows: [["101", "{}"]] }, "data", 1, sort, "old filter", rules);
  const tab = { Conn, Table: "books", mode: "data", SortBy: { Column: "payload" }, Page: 0, Filter: "new filter", grid, typed: { set_value() {} } };
  const viewer = Object.assign(Object.create(Viewer.prototype), { active: () => true, tabs: [tab] });
  viewer.load(tab, cx);
  await Promise.all(jobs);
  assert.equal(tab.error, "column has no order");
  assert.equal(tab.grid, grid);
  assert.equal(tab.SortBy, sort);
  assert.equal(tab.Page, 1);
  assert.equal(tab.Filter, "old filter");
  assert.equal(tab.Rules, rules);
});

test("loading a deferred cell does not populate the grid and drops a reply after selection changes", async () => {
  const jobs = [];
  const cx = { notify() {}, spawn(fn) { jobs.push(fn(cx)); } };
  const requests = [];
  const resolves = [];
  const { Viewer, answer } = load("viewer", "Viewer, answer", {
    shared: () => false,
    cancel() {},
    request(payload) {
      requests.push(payload);
      return new Promise((resolve) => resolves.push(resolve));
    },
  });
  const deferred = { encoding: "deferred", bytes: 420000, binary: true, token: "expected" };
  const blob = { encoding: "base64", bytes: 420000, data: "A".repeat(560000) };
  const sort = { Column: "title", Desc: true };
  const key = [{ Column: "id", Type: "INT4", Kind: "int", Value: "101" }];
  const rules = [{ Column: "title", Op: "eq", Value: "Moon" }];
  const grid = answer({ Columns: ["payload", "title"], Rows: [[deferred, "Moon"]], RowKeys: [key] }, "data", 1, sort, "search", rules);
  let preview;
  const tab = { Conn, Schema: "public", Table: "books", grid, at: { row: 0, col: 0 },
    cell: { set_value(v) { preview = v; } }, scroll: { scroll_to_item() {} } };
  const viewer = Object.assign(Object.create(Viewer.prototype), { active: () => true, tabs: [tab], current: tab });
  viewer.loadCell(tab, cx);
  const { Action, Page, SortBy, Filter, Rules, Row, ColumnName, RowKey, CellToken } = requests[0];
  assert.deepEqual([Action, Page, SortBy, Filter, Rules, Row, ColumnName, RowKey, CellToken],
    ["cell", 1, sort, "search", rules, 0, "payload", key, "expected"]);
  viewer.go(tab, 0, 1);
  resolves.shift()({ Cell: blob });
  await jobs.shift();
  assert.equal(preview, "Moon");
  viewer.go(tab, 0, 0);
  viewer.loadCell(tab, cx);
  resolves.shift()({ Cell: blob });
  await jobs.shift();
  assert.match(preview, /preview/);
  assert.equal(grid.Rows[0][0], deferred);
  viewer.copyCell(tab, { write_to_clipboard: (text) => assert.equal(text, blob.data) });
});

test("column filter applies from page one, follows the count, and cannot change in Hide Names", async () => {
  const jobs = [];
  const calls = [];
  let hidden = true;
  const cx = { notify() {}, spawn(fn) { jobs.push(fn(cx)); } };
  const { Viewer } = load("viewer", "Viewer", {
    shared: (key) => hidden && key === "names.hidden",
    cancel() {},
    async request(payload) {
      calls.push(payload);
      if (payload.Action === "count") return { Total: 201 };
      return { Columns: ["id"], Types: ["INT4"], Rows: [["101"]], More: true };
    },
  });
  const scroll = { scroll_to_item() {} };
  const tab = { Conn, Table: "books", mode: "data", Page: 1, Rules: [], scroll, across: scroll,
    filter: { value: () => "" }, typed: { set_value() {} }, ruleEditor: { Column: "id", Op: "gte" },
    ruleValue: { value: () => "101" } };
  const viewer = Object.assign(Object.create(Viewer.prototype), { active: () => true, tabs: [tab], current: tab });
  viewer.addRule(tab, cx);
  assert.equal(calls.length, 0);
  hidden = false;
  viewer.addRule(tab, cx);
  while (jobs.length) await jobs.shift();
  assert.equal(calls[0].Page, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(calls.map((q) => [q.Action, q.Rules]))),
    ["data", "count"].map((action) => [action, [{ Column: "id", Op: "gte", Value: "101" }]]));
  assert.equal(tab.total.n, 201);
});

test("edits during Execute preserve its result and discard old counts even on an uncertain outcome", async () => {
  for (const fail of [true, false]) {
    const jobs = [];
    const cx = {
      notify() {},
      spawn(fn) {
        jobs.push(fn(cx));
      },
    };
    const calls = [];
    const { Viewer } = load("viewer", "Viewer", {
      shared: () => false,
      cancel(task) {
        if (task) task.cancelled = true;
      },
      async request({ Action }) {
        calls.push(Action);
        if (fail) throw Error("check outcome");
        return { Message: "saved" };
      },
    });
    const sql = "UPDATE books SET copies = 1";
    const tab = {
      Conn,
      pending: { sql, Conn, Token: "review" },
      editor: { value: () => sql, selected_range: () => ({ start: 0, end: 0 }) },
      typed: { value: () => "", set_value() {} },
    };
    const counting = {};
    const table = { Conn, Table: "books", total: { n: 401 }, counting: { task: counting } };
    const viewer = Object.assign(Object.create(Viewer.prototype), {
      active: () => true,
      current: tab,
      tabs: [tab, table],
      history: [],
      later() {},
    });
    viewer.load(tab, cx, "apply", sql);
    viewer.edited(tab, cx);
    await Promise.all(jobs);
    assert.deepEqual(calls, ["apply"]);
    assert.match(fail ? tab.error : tab.message, fail ? /check outcome/ : /saved/);
    assert.equal(table.total, null);
    assert.ok(counting.cancelled);
    await viewer.countRows(table, cx, "", {});
    await Promise.all(jobs);
    assert.deepEqual(calls, ["apply", "count"]);
  }
});

test("cleanup tracks a timed-out save across missing entries until a late write is deleted", async () => {
  let landed = false;
  const { request } = load("client", "request", {
    appHome: () => "/home with spaces/herdr-app",
    async exec(_, [arg]) {
      if (arg === "new") return { code: 0, stdout: "request" };
      throw Error("timeout");
    },
    async writeTextFile() {},
    async readTextFile() {
      return null;
    },
  });
  const { panel, cx, saved, storage, settle } = panelFixture(async (payload, task) => {
    if (payload.Action === "save") return request(payload, task);
    return { Deleted: landed };
  });
  panel.submit(panel.form, saved, cx);
  await settle();
  assert.match(panel.error.text, /timeout/);
  assert.equal(panel.saved[0].Secret, "old");
  assert.equal(panel.settled.size, 0);
  const [note] = JSON.parse(storage.get("keyring:new"));
  assert.equal(note.pending, true);
  assert.doesNotMatch(storage.get("keyring:new"), /replacement/);
  for (const deleted of [false, false, true]) {
    landed = deleted;
    panel.sweep(cx);
    await settle();
    assert.equal(panel.cleared.has(note.entry), deleted);
  }
});

test("old timestamps never expire uncertain saves and legacy retired entries still clear", async () => {
  const { panel, cx, storage, settle } = panelFixture(async () => ({ Deleted: false }));
  storage.set(
    "keyring:new",
    JSON.stringify([
      { space: "s", Secret: "late", at: 1 },
      { space: "s", Secret: "retired" },
      { space: "s", Secret: "old", at: 1 },
    ]),
  );
  panel.sweep(cx);
  await settle();
  assert.deepEqual([...panel.cleared], ["retired"]);
  assert.deepEqual(
    JSON.parse(storage.get("keyring:new")).map((n) => n.entry),
    ["late", "retired"],
  );
});
