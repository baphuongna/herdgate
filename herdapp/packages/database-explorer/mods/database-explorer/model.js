import { sqlCompletionContext } from "./completion_context.js";

// The retired automatic-login marker was never a keyring entry. A connection without a password has none either.
export function secretOf(c) {
  return c?.Secret && c.Secret !== "ddev" ? c.Secret : "";
}

// The noted keyring entries (`{ space, entry, pending }`) that no saved connection of their space
// owns after a save, replacement or removal. `savedOf(space)` is that space's list.
export function unclaimed(notes, savedOf) {
  return notes.filter((n) => !savedOf(n.space).some((c) => secretOf(c) === n.entry));
}

// The connection the form describes, from `base` and its fields. A typed password goes to a
// new entry so a discarded edit cannot overwrite the saved password. An empty field keeps what is there.
export function connection(base, [Host, Database, User, port, password], mint) {
  const Port = Number(port);
  const host = cleanHost(Host);
  if (!host || !Database || !User || !Number.isInteger(Port) || Port < 1 || Port > 65535)
    throw Error("Enter host, database, user and port");
  return { Engine: base.Engine, Source: "Host", Host: host, Database, User, Port, Secret: password ? mint() : secretOf(base) };
}

const cleanHost = (value) => {
  let h = typeof value === "string" ? value.trim() : "";
  if (h.startsWith("[") && h.endsWith("]")) h = h.slice(1, -1);
  return h;
};

// The address saved before Host was a connection field is this computer.
export function hostOf(c) {
  return cleanHost(c?.Host) || "127.0.0.1";
}

// A server's address as it reads and connects, with an IPv6 literal in brackets.
export function addressOf(c) {
  const host = hostOf(c);
  return (host.includes(":") ? "[" + host + "]" : host) + ":" + c.Port;
}

const sameEndpoint = (a, b) => a.Engine === b.Engine && hostOf(a) === hostOf(b) && a.Database === b.Database &&
  (a.User ?? "") === (b.User ?? "") && (a.Port ?? 0) === (b.Port ?? 0);
const loginRef = ({ Source = "", Secret = "" }) => JSON.stringify([Source, Secret]);
const managedServer = (c) => c.Engine !== "sqlite" && c.Secret !== "ddev";

export function profileStore(space) {
  return "database.profiles:" + space;
}

// Keep the binding only when the endpoint is unchanged. A legacy tab can follow its
// original credential through rotations, but never match a new profile just by endpoint.
export function savedProfile(conn, old, mint) {
  if (!managedServer(conn)) return conn;
  const { Engine, Database, Source, User, Port, Secret = "" } = conn;
  const kept = old && managedServer(old) && sameEndpoint(old, conn);
  const Profile = (kept && old.Profile) || mint();
  const Legacy = kept && (old.Profile ? old.Legacy : loginRef(old));
  return { Engine, Database, Source, User, Port, Host: hostOf(conn), Secret, Profile, ...(Legacy && { Legacy }) };
}

export function profileSnapshot(saved) {
  return saved.filter(managedServer).flatMap((c) => {
    const Conn = descriptor(c);
    return Conn ? [{ Conn, ...(text(c.Legacy, 3072) && { Legacy: c.Legacy }) }] : [];
  });
}

export function connectionKey(c) {
  return JSON.stringify([c.Engine, hostOf(c), c.Database, c.User ?? "", c.Port ?? 0, loginRef(c), c.Profile ?? ""]);
}

export function resolveConnection(conn, profiles) {
  if (!managedServer(conn)) return conn;
  // A legacy session can precede the panel's first load (or run in a layout without it).
  if (!Array.isArray(profiles)) return conn.Profile ? null : conn;
  const found = profiles.filter((profile) => {
    const Conn = profile?.Conn;
    if (!Conn || !sameEndpoint(conn, Conn)) return false;
    if (conn.Profile) return Conn.Profile === conn.Profile;
    return loginRef(conn) === (Conn.Profile ? profile.Legacy : loginRef(Conn));
  });
  return found.length === 1 ? found[0].Conn : null;
}

// The engines as they are called. The values stay sqlite, mysql, mariadb, postgres and oracle.
export const ENGINE = { sqlite: "SQLite", mysql: "MySQL", mariadb: "MariaDB", postgres: "PostgreSQL", oracle: "Oracle" };
// The port each server engine answers on by default.
export const PORTS = { mysql: "3306", mariadb: "3306", postgres: "5432", oracle: "1521" };

// The display label and the complete target for tooltips and write review.
export function describe(c) {
  const engine = ENGINE[c.Engine] ?? c.Engine;
  if (c.Engine === "sqlite") {
    const cut = Math.max(c.Database.lastIndexOf("/"), c.Database.lastIndexOf("\\"));
    return { name: c.Database.slice(cut + 1), engine, where: "", full: engine + " · " + c.Database };
  }
  const where = addressOf(c);
  return {
    name: c.Database || engine,
    engine,
    where,
    full: [engine, c.Database, where, c.User && "user " + c.User]
      .filter(Boolean)
      .join(" · "),
  };
}

// The table the Database pane of the focused Herdr tab shows, as [schema, table], when it is
// one of `conn`: what the panel marks in its list. `shown` is what that pane left in shared
// `database.shown`: { space, tab, Conn, Schema, Table }, a connection descriptor and a
// table's name, never SQL or a password. `pane`: whether that tab still has a Database pane.
export function shownTable(shown, { space, tab, conn, pane }) {
  if (!shown?.Table || !conn || !pane || shown.space !== space || shown.tab !== tab) return null;
  return shown.Conn && connectionKey(shown.Conn) === connectionKey(conn) ? [shown.Schema ?? "", shown.Table] : null;
}

export function sqlScope(editor) {
  const { start, end } = editor.selected_range();
  const text = editor.value();
  return { editor, text, start, end, sql: (start === end ? text : text.slice(start, end)).trim() };
}

export function selection(editor) {
  return sqlScope(editor).sql;
}

// The query owns its editor snapshot; a reply must still match it when inserted.
export function completionAt(editor, engine) {
  const { start, end } = editor.selected_range();
  return start === end ? sqlCompletionContext(editor.value(), start, engine) : null;
}

export function completionItems(answer, query, engine) {
  const mark = engine === "mysql" || engine === "mariadb" ? "`" : '"';
  const quote = (s) => mark + s.split(mark).join(mark + mark) + mark;
  const prefix = query.prefix.toLowerCase();
  const candidates = query.Table ? (answer.Columns || []).map((name) => ["", name]) : answer.Rows || [];
  return candidates.filter(([, name]) => typeof name === "string" && (!query.Table || name.toLowerCase().startsWith(prefix)))
    .sort((a, b) => Number(b[1].toLowerCase().startsWith(prefix)) - Number(a[1].toLowerCase().startsWith(prefix)))
    .slice(0, 40)
    .map(([schema, name]) => ({ label: schema ? schema + "." + name : name,
      insert: schema && engine !== "sqlite" ? quote(schema) + "." + quote(name) : quote(name) }));
}

// Whether a database type holds numbers, as a driver names it (INT4, UNSIGNED BIGINT) or as
// a SQLite table declares it (decimal(8,2)). Arrays, ranges, bits and booleans do not.
const NUMBERS =
  /\b(?:INT|INTEGER|TINYINT|SMALLINT|MEDIUMINT|BIGINT|INT2|INT4|INT8|SERIAL|SMALLSERIAL|BIGSERIAL|FLOAT|FLOAT4|FLOAT8|DOUBLE|REAL|DEC|DECIMAL|NUMERIC|NUMBER|MONEY|YEAR|OID|BFLOAT|BDOUBLE)\b/i;
export function numeric(type) {
  return NUMBERS.test(type || "");
}

export function isBinaryCell(value) {
  return value?.encoding === "base64" && typeof value.data === "string" && Number.isSafeInteger(value.bytes);
}

export function isDeferredCell(value) {
  return value?.encoding === "deferred";
}

export function cellClipboard(value) {
  if (isDeferredCell(value)) return null;
  return isBinaryCell(value) ? value.data : value ?? "NULL";
}

export const MAX_COLUMN_RULES = 5;
const NULL_OPS = [["null", "Is NULL"], ["not-null", "Not NULL"]];
const RANGE_OPS = [["gte", "≥"], ["lte", "≤"]];
export function columnOperators(kind, engine) {
  if (!kind || kind === "null") return NULL_OPS;
  const extra = kind === "text" ? [["contains", "Contains"]] : RANGE_OPS;
  const raw = engine === "sqlite" && (kind === "date" || kind === "datetime") ? [["stored-eq", "Exact text"]] : [];
  return [["eq", "="], ...extra, ...raw, ...NULL_OPS];
}

export function columnFilterKey(filter = "", rules = []) {
  return JSON.stringify([filter, rules]);
}

// Cell-derived rules live only in the tab's memory, never in its session.
export function cellRuleDraft(column, kind, value, engine) {
  if (value === null) return { Column: column, Op: "null", Value: "" };
  if (typeof value !== "string" || value.length > 1024 || !kind || kind === "null") return null;
  if (engine === "sqlite" && (kind === "date" || kind === "datetime"))
    return /^\d{4}-\d{2}-\d{2}/.test(value) ? { Column: column, Op: "stored-eq", Value: value } : null;
  if (kind === "date") value = value.slice(0, 10);
  if (kind === "datetime") value = value.slice(0, 19).replace("T", " ");
  return { Column: column, Op: "eq", Value: value };
}

// What a cell draws of a value: its first line, as far as the widest column shows it.
const CELL = 120;
export function cellText(value) {
  if (value == null) return "NULL";
  if (isBinaryCell(value)) return `BLOB · ${value.bytes} B`;
  if (isDeferredCell(value)) return `${value.binary ? "BLOB" : "Text"} · ${value.bytes} B · not loaded`;
  const head = value.slice(0, CELL);
  const end = head.search(/[\r\n]/);
  const line = end < 0 ? head : head.slice(0, end);
  return line.length < value.length ? line + "…" : line;
}

// About how wide a text draws, from its characters: the interface font is not measured.
// A share of the font size for each ASCII character, 0.6 for other letters, 1 for wide scripts.
const EM = Array.from({ length: 128 }, (_, code) => {
  const c = String.fromCharCode(code);
  if (/[iljI.,:;'|! ]/.test(c)) return 0.3;
  if (/[ftr()[\]\-/"]/.test(c)) return 0.4;
  if (/[mwMW@%]/.test(c)) return 0.9;
  return /[A-Z0-9_#$&+<=>?~]/.test(c) ? 0.68 : 0.58;
});
function span(text, size) {
  let em = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    em += code < 128 ? EM[code] : code > 0x2e7f ? 1 : 0.6;
  }
  return em * size;
}

// A column is as wide as its heading and the widest value of the page need, between a
// minimum that keeps a flag readable and a cap that keeps one long text from taking the
// pane. `keys`: the primary key columns, whose headings carry a mark.
export const COLUMN = { min: 44, max: 320, pad: 16, text: 13, small: 10.5 };
export function columnWidths(columns, rows, types = [], keys = []) {
  return columns.map((name, j) => {
    // The heading: the name with room for the sort arrow, over its type.
    let width = Math.max(
      span(name, COLUMN.text) + 14,
      span((keys.includes(name) ? "PK " : "") + (types[j] || ""), COLUMN.small),
    );
    for (const row of rows) {
      if (width >= COLUMN.max) break;
      width = Math.max(width, span(cellText(row[j]), COLUMN.text));
    }
    return Math.min(COLUMN.max, Math.max(COLUMN.min, Math.ceil(width + COLUMN.pad)));
  });
}

// 2340 as 2,340.
function grouped(n) {
  return String(n).replace(/\B(?=(\d{3})+$)/g, ",");
}

// Where a page of a table is: "101–200 of 2,340". `total` is the count once it has come,
// else null. The last page says the total itself, and a count that the page contradicts
// (rows were added since) is left out.
export function rangeText(page, rows, more, total = null, cached = false) {
  const first = page * 100;
  if (!rows) return page ? "No more rows" : "No rows";
  const last = first + rows;
  const known = more ? (total > last ? total : null) : last;
  const range = grouped(first + 1) + "–" + grouped(last);
  if (known == null) return range;
  return range + (more && cached ? " · last count " : " of ") + grouped(known);
}

export function exportPage(grid, json) {
  if (grid.Rows.some((row) => row.some(isDeferredCell))) return null;
  const data = [grid.Columns, ...grid.Rows];
  if (json) return JSON.stringify({ columns: grid.Columns, rows: grid.Rows }, null, 2);
  return data
    .map((row) =>
      row
        .map((v) => {
          if (v == null) return "";
          const text = isBinaryCell(v) ? "base64:" + v.data : v;
          const safe = /^[=+@\-\t\r]/.test(text) ? "'" + text : text;
          return '"' + safe.replace(/"/g, '""') + '"';
        })
        .join(","),
    )
    .join("\r\n");
}

// Decode data only. Never instantiate PHP classes or evaluate embedded content.
export function inspect(value) {
  if (value == null || isBinaryCell(value)) return cellClipboard(value);
  if (isDeferredCell(value)) return cellText(value);
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {}
  let i = 0;
  function take(s) {
    if (!value.startsWith(s, i)) throw Error();
    i += s.length;
  }
  function number(end) {
    const j = value.indexOf(end, i);
    if (j <= i) throw Error();
    const n = Number(value.slice(i, j));
    if (!Number.isFinite(n)) throw Error();
    i = j + 1;
    return n;
  }
  function parse(depth) {
    if (depth > 32) throw Error();
    const type = value[i++];
    if (type === "N") {
      take(";");
      return null;
    }
    take(":");
    if (type === "b") return !!number(";");
    if (type === "i" || type === "d") return number(";");
    const count = number(":");
    if (type === "s") {
      take('"');
      const start = i;
      for (let bytes = 0; bytes < count; ) {
        const c = value.codePointAt(i);
        if (c == null) throw Error();
        bytes += c < 128 ? 1 : c < 2048 ? 2 : c < 65536 ? 3 : 4;
        i += c < 65536 ? 1 : 2;
      }
      const s = value.slice(start, i);
      take('";');
      return s;
    }
    if (type !== "a") throw Error();
    take("{");
    const a = Object.create(null);
    for (let j = 0; j < count; j++) a[parse(depth + 1)] = parse(depth + 1);
    take("}");
    return a;
  }
  try {
    const decoded = parse(0);
    if (i === value.length) return JSON.stringify(decoded, null, 2);
  } catch {}
  return value;
}

// The way to this mod's panel in a layout: every node from the root down to the block that
// shows the mod with no props or only the optional bare flag.
export function panelPath(node, mod = "database-explorer") {
  if (node?.content?.mod === mod && Object.keys(node.content.props ?? {}).every((key) => key === "bare"))
    return [node];
  for (const child of node?.children ?? []) {
    const path = panelPath(child, mod);
    if (path) return [node, ...path];
  }
  return null;
}

// Whether the panel a path leads to is on screen: no node of it `hidden`, and in a stack (a node
// with `active`) the next node is the child it shows. The block at the end is drawn only then; a
// panel that isn't (its column folded, or the stack showing Files) draws an empty block.
export function pathShown(path) {
  if (!path) return false;
  return path.every((node, i) => {
    if (node.hidden) return false;
    const next = path[i + 1];
    return !node.active || !next || node.active === next.id;
  });
}

// What a pane keeps between restarts, in its own localStorage: which tabs are open, a table
// tab's view, sort and filter, a query tab's text, and the last successful queries. Never a
// result, a cell's value, a pending write or a password: a connection names only its keyring
// entry. `sql` is the longest text kept, in UTF-16 units: a longer one is left out, its tab
// is kept. `total` is all the SQL kept together, counted as it is written (cost()): Herdr
// refuses a stored value over 1 MiB, and at three bytes a unit the session stays well under
// it. `tabs` is how many come back.
export const SESSION = {
  version: 1,
  tabs: 12,
  sql: 64 * 1024,
  total: 200 * 1024,
  history: 20,
  filter: 1024,
  name: 512,
};
const ENGINES = ["sqlite", "mysql", "mariadb", "postgres", "oracle"];
const MODES = ["data", "structure", "indexes", "relations"];
const TEXTS = { Engine: 16, Host: 256, Database: 1024, Source: 256, User: 256, Secret: 256, Profile: 64 };

const text = (v, max) => (typeof v === "string" && v.length <= max ? v : null);
// What a text takes of the total: its length escaped twice, in the session and in the store.
const cost = (sql) => JSON.stringify(JSON.stringify(sql)).length;

// A connection descriptor with only its own fields, in the order it had them: the pane tells
// connections apart by their JSON. One with a field of another kind is no connection.
function descriptor(c) {
  if (!c || typeof c !== "object" || Array.isArray(c)) return null;
  const out = {};
  for (const [k, v] of Object.entries(c)) {
    if (k === "Port") {
      if (!Number.isInteger(v) || v < 0 || v > 65535) return null;
    } else if (!Object.hasOwn(TEXTS, k)) continue;
    else if (text(v, TEXTS[k]) == null) return null;
    out[k] = v;
  }
  return ENGINES.includes(out.Engine) && out.Database ? out : null;
}

// A layout belongs to a table in this pane, not to an open database tab. Password
// replacements and descriptor property order do not change the layout's identity.
export function tableLayoutKey({ Conn, Schema, Table }) {
  if (!Conn || !Table) return "";
  const host = hostOf(Conn);
  return JSON.stringify([
    Conn.Engine, Conn.Database, Conn.User ?? "", Conn.Port ?? 0,
    ...(host === "127.0.0.1" ? [] : [host]), Schema ?? "", Table,
  ]);
}

export function layoutsFrom(stored) {
  try {
    const entries = JSON.parse(stored ?? "null");
    return new Map(JSON.parse(layoutsText(Array.isArray(entries) ? entries : [])));
  } catch {
    return new Map();
  }
}

export function layoutsText(entries) {
  const kept = [];
  let room = 128 * 1024;
  // The Map keeps the newest applied layout last. Bound both work and storage.
  for (const entry of Array.from(entries).slice(-48).reverse()) {
    if (!Array.isArray(entry) || !text(entry[0], 4096) || !Array.isArray(entry[1])) continue;
    const [key, columns] = entry;
    if (!columns.length || columns.length > 512 || new Set(columns).size !== columns.length ||
      !columns.every((column) => text(column, SESSION.name))) continue;
    const layout = [key, columns];
    const size = cost(layout);
    if (size > room) continue;
    room -= size;
    kept.unshift(layout);
  }
  return JSON.stringify(kept);
}

// One tab as it is kept, or null: a table with its view, or a query with its text.
function keptTab(t) {
  const Conn = descriptor(t?.Conn);
  if (!Conn) return null;
  if (t.Table == null) {
    return { Conn, title: text(t.title, 40) || "Query", SQL: text(t.SQL, SESSION.sql) ?? "" };
  }
  if (!text(t.Table, SESSION.name) || (t.Schema != null && text(t.Schema, SESSION.name) == null)) return null;
  return {
    Conn,
    ...(t.Schema == null ? {} : { Schema: t.Schema }),
    Table: t.Table,
    mode: MODES.includes(t.mode) ? t.mode : "data",
    // Old sessions stored a column position. Keep their tabs, but never reapply that sort.
    ...(text(t.SortBy?.Column, SESSION.name) ? { SortBy: { Column: t.SortBy.Column, Desc: t.SortBy.Desc === true } } : {}),
    Filter: text(t.Filter, SESSION.filter) ?? "",
  };
}

// The session of a pane, from its tabs ({ Conn, Schema, Table, mode, SortBy, Filter } or
// { Conn, title, SQL }), the index of the shown one, the query counter and the history
// ({ Conn, SQL }, newest first). Over the cap, the oldest tabs go, never the shown one.
// SQL takes of the total in this order: the shown tab's, the other tabs', then the history's.
// A tab whose text no longer fits is kept without it, a query of the history is left out.
export function sessionOf(tabs, current, count, history) {
  const list = [];
  (Array.isArray(tabs) ? tabs : []).forEach((t, i) => {
    const tab = keptTab(t);
    if (tab) list.push({ tab, shown: i === current });
  });
  while (list.length > SESSION.tabs) list.splice(list.findIndex((x) => !x.shown), 1);
  let room = SESSION.total;
  const fits = (sql) => {
    const takes = cost(sql);
    if (takes > room) return false;
    room -= takes;
    return true;
  };
  for (const { tab } of [...list.filter((x) => x.shown), ...list.filter((x) => !x.shown)])
    if (tab.SQL && !fits(tab.SQL)) tab.SQL = "";
  const queries = [];
  for (const h of Array.isArray(history) ? history : []) {
    if (queries.length === SESSION.history) break;
    const Conn = descriptor(h?.Conn);
    if (Conn && h.SQL && text(h.SQL, SESSION.sql) && fits(h.SQL)) queries.push({ Conn, SQL: h.SQL });
  }
  return {
    v: SESSION.version,
    tabs: list.map((x) => x.tab),
    current: list.findIndex((x) => x.shown),
    count: Number.isInteger(count) && count >= 0 && count < 1e6 ? count : 0,
    history: queries,
  };
}

// The session a stored text holds, through the same checks as one being kept. Text that is
// not a session of this version (damaged, or written by another one) is an empty pane.
export function sessionFrom(stored) {
  try {
    const s = JSON.parse(stored ?? "null");
    if (s && typeof s === "object" && s.v === SESSION.version && Array.isArray(s.tabs))
      return sessionOf(s.tabs, s.current, s.count, s.history);
  } catch {}
  return sessionOf([], -1, 0, []);
}
