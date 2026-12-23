import { div, svg } from "gpui-kit";
import { EditorState, Editor, InputState, h_flex, v_flex, ScrollHandle, Scrollbar } from "gpui-base";
import { focused, pickFolder, shared, setShared, theme, window as app } from "herdr";
import { alias, MASK, privateCell, privateConnection, privateType } from "./privacy.js";
import { cancel, readExportProgress, request } from "./client.js";
import {
  cellClipboard,
  cellRuleDraft,
  cellText,
  columnFilterKey,
  columnOperators,
  columnWidths,
  completionAt,
  completionItems,
  connectionKey,
  describe,
  exportPage,
  inspect,
  isBinaryCell,
  isDeferredCell,
  layoutsFrom,
  layoutsText,
  MAX_COLUMN_RULES,
  numeric,
  profileStore,
  rangeText,
  resolveConnection,
  selection,
  sessionFrom,
  sessionOf,
  sqlScope,
  tableLayoutKey,
} from "./model.js";
import { CHROME, ICON, bar, button, code, empty, field, icon, mono, segmented, tint, working } from "./ui.js";

const ROW = 27;
const BAR = 12;
// Where the pane's session is, in its own localStorage: a pane's props are its Herdr tab
// and space, so each pane has a store of its own and finds it again after a restart.
const STORE = "session";
const COLUMN_LAYOUTS = "column-layouts";
// How long after a key the SQL being typed is written. A quit does not wait for a write
// made while it closes the pane (main.js, close()), so this is what a quit can lose.
const KEEP_AFTER = 500;
// A table tab's views, as the helper calls them and as they are written.
const MODES = ["Data", "Structure", "Indexes", "Relations"].map((name) => [name.toLowerCase(), name]);
// The most of a query a tooltip of the history holds.
const TIP = 600;
const CELL_PREVIEW = 16 * 1024;
const REVIEW_AGAIN = "Connection or selection changed. Run again to review.";
const OUTPUTS = [["result", "Result"], ["plan", "Plan"]];
const FILE_FORMATS = [["csv", "CSV"], ["jsonl", "JSON Lines"]];
const PARAMETER_KINDS = [["text", "Text"], ["integer", "Integer"], ["null", "NULL"]];
const PARAMETERS_CHANGED = "The selection or connection changed. Start again to enter parameters.";
const CARET_MOVED = "The caret or selection moved. Run current statement again.";
const tabKey = (Conn, Schema, Table) => JSON.stringify([connectionKey(Conn), Schema, Table]);

function fileStatus(progress, saving) {
  const label = saving ? "Saving value…" : "Exporting…";
  if (!progress) return label;
  const { Rows, Bytes } = progress;
  const size = Bytes >= 1024 ** 2 ? (Bytes / 1024 ** 2).toFixed(1) + " MiB"
    : Bytes >= 1024 ? Math.round(Bytes / 1024) + " KiB" : Bytes + " B";
  return saving ? `${label} ${size}` : `${label} ${Rows} rows · ${size}`;
}

// A grid, as the request it answers asked for it: the mode, page, sort and filter it is
// drawn by until the next answer, each column's width, type and whether it holds numbers.
function answer(r, mode, page, sort, filter, rules = [], projection = null) {
  const Rows = r.Rows || [];
  const types = r.Columns.map((_, j) => (r.Types?.[j] || "").toLowerCase());
  const keys = (mode === "data" && r.Keys) || [];
  return {
    ...r,
    Rows,
    mode,
    page,
    sort,
    filter,
    rules,
    projection,
    types,
    keys,
    deferred: Rows.some((row) => row.some(isDeferredCell)),
    // What each cell draws, worked out once: a draw only places it.
    texts: Rows.map((row) => row.map(cellText)),
    widths: columnWidths(r.Columns, Rows, types, keys),
    right: types.map(numeric),
  };
}

export class Viewer {
  // Made in init: the stored session is read here, and never after an await.
  constructor(props, cx) {
    this.props = props;
    this.tabs = [];
    this.count = 0;
    this.serial = 0;
    this.history = [];
    // The grid's keyboard, which a click on a cell gives it.
    this.keys = cx.focus_handle();
    this.layouts = layoutsFrom(localStorage.getItem(COLUMN_LAYOUTS));
    this.keptLayouts = layoutsText(this.layouts);
    const kept = sessionFrom(localStorage.getItem(STORE));
    this.count = kept.count;
    this.history = kept.history;
    // The tabs come back as they were left, and ask nothing: a table tab loads the first
    // time it is shown (draw()), a query tab only when its text changes or a button is pressed.
    for (const t of kept.tabs) this.make(t).resumed = Boolean(t.Table);
    this.current = this.tabs[kept.current] ?? this.tabs.at(-1);
    this.kept = this.session();
  }

  // A tab and the states it keeps. Nothing is asked of the database here.
  make({ Conn, Schema, Table, title, SQL = "", mode, SortBy = null, Filter = "" }) {
    const tab = {
      key: tabKey(Conn, Schema, Table),
      n: ++this.serial,
      Conn,
      Schema,
      Table,
      Page: 0,
      SortBy,
      Filter,
      Rules: [],
      mode: Table ? mode || "data" : "run",
      title: Table || title || "Query " + ++this.count,
      // The rows scroll down by themselves, and across together with their header.
      scroll: ScrollHandle.new(),
      across: ScrollHandle.new(),
      filter: InputState.new({ placeholder: "Filter rows…", value: Filter }),
      typed: InputState.new({ placeholder: "Type table name" }),
    };
    // Enter in the filter field is the Filter button. The field of a write's review has no
    // such handler: Enter there never executes.
    tab.filter.on("submit", (_, cx) => {
      if (!tab.task && tab === this.current && tab.mode === "data") this.refilter(tab, cx);
      cx.notify();
    });
    this.tabs.push(tab);
    if (Table) {
      tab.projection = this.layouts?.get(tableLayoutKey(tab)) ?? null;
      tab.ruleValue = InputState.new({ placeholder: "Value…" });
      tab.ruleValue.on("submit", (_, cx) => {
        this.addRule(tab, cx);
        cx.notify();
      });
      return tab;
    }
    tab.editor = EditorState.new({ language: "sql", value: SQL, soft_wrap: true, ...code() });
    // Whether the SQL has the keyboard: the Run key acts only then (run()).
    tab.editor.on("focus", () => void (tab.typing = true));
    tab.editor.on("blur", () => void (tab.typing = false));
    tab.editor.on("change", (_, cx) => this.edited(tab, cx));
    return tab;
  }

  // The SQL changed, typed or put there from the history (set_value sends no change
  // event): what was said of the old text goes, and the new one is saved and checked.
  edited(tab, cx) {
    this.clearCompletion(tab);
    this.clearParameters(tab);
    this.clearPreview(tab);
    tab.pending = null;
    tab.message = tab.error = "";
    const version = (tab.version = {});
    this.later(cx);
    cx.notify();
    // An edit during Execute or a SQL export must leave its outcome visible.
    if (["apply", "export-select", "export-displayed"].includes(tab.task?.action)) return;
    cx.spawn(async (cx) => {
      await cx.sleep(650);
      if (tab.version !== version) return;
      // A request still running: the text is checked when it ends (load()).
      if (tab.task) tab.recheck = version;
      else this.validate(tab, cx);
    });
  }

  open({ Conn, Schema, Table }, cx) {
    if (!Table && shared("names.hidden")) return;
    const profiles = this.profiles();
    Conn = resolveConnection(Conn, profiles);
    if (!Conn) return;
    const key = tabKey(Conn, Schema, Table);
    const old = Table && this.tabs.find((x) => x.Table === Table && (x.Schema ?? null) === (Schema ?? null) &&
      this.syncConnection(x, profiles) && x.key === key);
    if (this.current) {
      this.current.pending = null;
      this.clearParameters(this.current);
    }
    this.dirty = true;
    // A tab that came back with the pane and was never shown loads in draw().
    if (old) return void (this.current = old);
    const tab = (this.current = this.make({ Conn, Schema, Table }));
    if (Table) return this.load(tab, cx);
    tab.editor.focus();
  }

  // What is kept between restarts, as text: the tabs and the SQL in them, never what a
  // request answered (sessionOf() in model.js).
  session() {
    return JSON.stringify(
      sessionOf(
        this.tabs.map((t) => ({
          Conn: t.Conn,
          Schema: t.Schema,
          Table: t.Table,
          mode: t.mode,
          SortBy: t.SortBy,
          Filter: t.Filter,
          title: t.title,
          SQL: t.editor?.value(),
        })),
        this.tabs.indexOf(this.current),
        this.count,
        this.history,
      ),
    );
  }

  // Writes the session when it changed. Called from render() and from close() only, where
  // localStorage is this pane's: after an await it may answer for another copy.
  save() {
    this.dirty = false;
    const text = this.session();
    const layouts = layoutsText(this.layouts ?? []);
    try {
      if (text !== this.kept) {
        localStorage.setItem(STORE, text);
        this.kept = text;
      }
      if (layouts !== this.keptLayouts) {
        localStorage.setItem(COLUMN_LAYOUTS, layouts);
        this.keptLayouts = layouts;
      }
    } catch (e) {
      console.log("database-explorer: could not keep the open tabs or column layouts: " + e);
    }
  }

  rememberProjection(tab, projection) {
    const key = tableLayoutKey(tab);
    if (!key) return true;
    this.layouts ??= new Map();
    if (JSON.stringify(this.layouts.get(key) ?? null) === JSON.stringify(projection)) return true;
    if (!projection) {
      this.layouts.delete(key);
      return true;
    }
    const next = new Map(this.layouts);
    next.delete(key);
    next.set(key, projection);
    const bounded = layoutsFrom(layoutsText(next));
    if (!bounded.has(key)) return false;
    this.layouts = bounded;
    return true;
  }

  // Soon: once for a burst of typing. The next draw writes the text.
  later(cx) {
    if (this.keeping) return;
    this.keeping = true;
    cx.timer.after(KEEP_AFTER, (cx) => {
      this.keeping = false;
      this.dirty = true;
      cx.notify();
    });
  }

  active() {
    return (
      focused()?.tab === this.props.tab &&
      focused()?.space === this.props.space &&
      shared("herdgate.features")?.database_explorer !== false
    );
  }

  profiles() {
    return shared(profileStore(this.props?.space));
  }

  bindingMatches(tab, conn) {
    const latest = resolveConnection(tab.Conn, this.profiles());
    return latest && connectionKey(latest) === connectionKey(conn);
  }

  // A different target is never adopted implicitly. Revocation and password changes
  // also invalidate reviews, including a review whose helper reply is still on its way.
  syncConnection(tab, profiles = this.profiles()) {
    const latest = resolveConnection(tab.Conn, profiles);
    if (latest && !tab.disconnected && connectionKey(latest) === connectionKey(tab.Conn)) return true;
    if (!latest && tab.disconnected) return false;
    if (tab.pending) tab.error = REVIEW_AGAIN;
    else if (latest) tab.error = "";
    this.clearParameters(tab);
    this.clearPreview(tab);
    tab.pending = tab.recheck = tab.completion = tab.sqlFileOptions = tab.displayFileOptions = tab.exportOptions = tab.columnDraft = null;
    tab.counting = tab.total = null;
    tab.version = {};
    tab.disconnected = !latest;
    if (latest) {
      tab.Conn = latest;
      tab.key = tabKey(latest, tab.Schema, tab.Table);
      this.dirty = true;
    }
    return Boolean(latest);
  }

  chooseConnection(tab, candidate, cx) {
    if (!this.active() || this.current !== tab || !tab.editor || tab.task || shared("names.hidden")) return;
    const profiles = this.profiles();
    if (this.syncConnection(tab, profiles)) return;
    const Conn = resolveConnection(candidate, profiles);
    if (!Conn || connectionKey(Conn) !== connectionKey(candidate)) return;
    this.setGrid(tab, null);
    tab.result = tab.plan = tab.preview = tab.previewSpec = null;
    tab.output = "result";
    tab.message = tab.error = "";
    tab.history = false;
    tab.Conn = Conn;
    this.syncConnection(tab, profiles);
    cx.notify();
  }

  // The check after typing pauses: only the shown tab's text, and only when there is some.
  validate(tab, cx) {
    if (this.active() && tab === this.current && !tab.parameterDraft && this.tabs.includes(tab) && tab.editor.value().trim())
      this.load(tab, cx, "validate", tab.editor.value(), true);
  }

  load(tab, cx, Action = tab.mode, SQL = "", automatic = false, projection = tab.projection ?? null, bound = null, cursorScope = null) {
    if (!this.active() || tab.task) return;
    // Includes keyboard Run, delayed validation, preview and write confirmation.
    if (shared("names.hidden") && !MODES.some(([mode]) => mode === Action)) return;
    if (!this.syncConnection(tab)) return;
    if (bound && (Action !== "run" || !this.parameterDraftCurrent(tab, bound.draft))) return;
    const scope = Action === "run" && tab.editor ? (bound?.draft.scope ?? cursorScope ?? sqlScope(tab.editor)) : null;
    if (cursorScope && !this.sqlScopeCurrent(tab, cursorScope, tab.Conn)) return;
    if (!automatic) this.clearParameters(tab);
    tab.resumed = false;
    if (!automatic) tab.sqlFileOptions = tab.displayFileOptions = null;
    tab.exportOptions = null;
    tab.columnDraft = null;
    this.dirty = true;
    if (!automatic) tab.version = {};
    const { Conn, Schema, Table, Page, SortBy, Filter, Rules, pending, version } = tab;
    const payload = { Conn, Schema, Table, Page, SortBy, Filter, Rules, Action, SQL };
    if (bound) Object.assign(payload, { Action: "run-bound", Bindings: bound.values });
    if (Action === "data" && projection) payload.Columns = projection;
    if (Action === "apply") {
      if (!pending || pending.Conn !== Conn || tab !== this.current || pending.sql !== SQL || !this.reviewScopeMatches(tab, pending)) {
        tab.pending = null;
        tab.message = "";
        tab.error = REVIEW_AGAIN;
        return;
      }
      payload.Confirm = pending.Token;
      payload.Typed = tab.typed.value();
    }
    if (tab.cellRead?.task) this.clearCellRead(tab);
    const task = (tab.task = { action: Action });
    if (Action === "apply") task.beforeDispatch = () => {
      if (shared("names.hidden") || !this.bindingMatches(tab, Conn)) throw Error(REVIEW_AGAIN);
    };
    if (bound || cursorScope) task.beforeDispatch = () => {
      if (task.cancelled || !this.sqlScopeCurrent(tab, scope, Conn)) throw Error("Cancelled");
    };
    const start = Date.now();
    tab.message = tab.error = "";
    tab.pending = null;
    tab.typed.set_value("");
    // Only a usable response replaces a grid. SQL results and plans have separate slots.
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = await request(payload, task);
        if (!this.tabs.includes(tab)) return;
        if (Action !== "apply" && (version !== tab.version || !this.bindingMatches(tab, Conn))) return;
        if (Action !== "apply" && task.cancelled) throw Error("Cancelled");
        if (!bound && Action === "run" && r.Parameters?.length) {
          if (scope?.sql === SQL && this.sqlScopeCurrent(tab, scope, Conn))
            this.showParameters(tab, Conn, scope, r.Parameters);
          return;
        }
        if (!bound && r.Write && Action === "run" && !shared("names.hidden") && this.active() && this.current === tab &&
          (!cursorScope || this.editorScopeMatches(tab, cursorScope)))
          tab.pending = { ...r, Conn, sql: SQL, cursorScope };
        let layoutStored = true;
        if (Action === "data") {
          if (projection && (!r.AvailableColumns || r.Columns?.length !== projection.length ||
            !r.Columns.every((column, i) => column === projection[i])))
            throw Error("Engine did not honor the column selection. Update Database Explorer before retrying.");
          if (projection !== (tab.projection ?? null)) layoutStored = this.rememberProjection(tab, projection);
          tab.projection = projection;
          if (r.SortCleared) tab.SortBy = null;
        }
        if (r.Columns && Action !== "validate") {
          const grid = answer(r, Action, Page, tab.SortBy, Filter, Rules, projection);
          grid.version = version;
          if (tab.editor) {
            grid.source = SQL.length > TIP ? SQL.slice(0, TIP) + "…" : SQL;
            tab.output = Action === "explain" ? "plan" : "result";
            tab[tab.output] = grid;
          }
          this.setGrid(tab, grid);
        }
        // The last page says how many rows there are. Before it, a count does.
        if (Action === "data" && r.More) this.countRows(tab, cx, Filter, version, Rules);
        tab.message =
          (!layoutStored ? "Column layout too large to keep · " : "") +
          (r.SortCleared ? "Saved sort unavailable · " : "") +
          (r.Message || (r.Rows?.length || 0) + " rows" + (r.More ? " · limited" : "")) +
          " · " +
          (Date.now() - start) +
          " ms";
        if (r.Write && Action === "validate") tab.message = r.Write + " requires confirmation · " + r.Message;
        if ((Action === "run" && !r.Write) || Action === "apply") {
          this.history = [{ Conn, SQL }, ...this.history].slice(0, 20);
        }
      } catch (e) {
        // An error of a text since changed is dropped, as its answer would be. Not an
        // execution's: its write may have run.
        if (Action === "apply" || version === tab.version && this.bindingMatches(tab, Conn))
          tab[e.message === "Cancelled" ? "message" : "error"] = e.message;
        if (MODES.some(([mode]) => mode === Action) && tab.grid) {
          const grid = tab.grid;
          tab.mode = grid.mode;
          tab.Page = grid.page;
          if (grid.mode === "data") {
            tab.SortBy = grid.sort;
            tab.Filter = grid.filter;
            tab.Rules = grid.rules;
          }
        }
      } finally {
        // A write can affect other tables through triggers, even if its reply was lost.
        if (Action === "apply") for (const other of this.tabs) this.uncount(other);
        this.dirty = true;
        tab.task = null;
        // A pause in typing that came while this ran: check the text it left now. Not after
        // an execution: the check would replace what it says, and its outcome must stay on
        // screen. That text is checked on its next change, and by Run.
        const due = tab.recheck && tab.recheck === tab.version && Action !== "apply";
        tab.recheck = null;
        if (due) this.validate(tab, cx);
        cx.notify();
      }
    });
  }

  setGrid(tab, grid) {
    if (grid === tab.grid) return;
    this.clearCellRead(tab);
    tab.cell?.release();
    tab.cell = tab.at = null;
    if (grid) {
      tab.scroll.scroll_to_item(0);
      if (String(grid.Columns) !== String(tab.grid?.Columns)) tab.across.scroll_to_item(0);
    }
    tab.grid = grid;
  }

  selectOutput(tab, output) {
    const allowed = OUTPUTS.some(([id]) => output === id) || output === "preview" && (tab.preview || tab.previewSpec);
    if (!allowed || !this.active() || this.current !== tab || tab.task || tab.pending || shared("names.hidden")) return;
    tab.output = output;
    tab.displayFileOptions = null;
    this.setGrid(tab, tab[output]);
  }

  // How many rows the table has under a filter, asked apart from the page so that a slow
  // count never holds the rows back. One count a filter: turning pages and sorting keep it,
  // Data and Filter ask again. A count that fails says nothing and is not tried again.
  countRows(tab, cx, Filter, version, Rules = []) {
    const key = columnFilterKey(Filter, Rules);
    if (tab.total?.key === key || tab.counting?.key === key) return;
    this.uncount(tab);
    const counting = (tab.counting = { key, task: {} });
    const { Conn, Schema, Table } = tab;
    cx.spawn(async (cx) => {
      let n = null;
      try {
        n = (await request({ Conn, Schema, Table, Filter, Rules, Action: "count" }, counting.task)).Total ?? null;
      } catch {
        // Too slow, cancelled or refused: the range alone says where the page is.
      }
      // Another filter, a refresh or a closed tab since: this answer is for rows no longer shown.
      if (tab.counting !== counting) return;
      if (!this.bindingMatches(tab, Conn)) {
        tab.counting = null;
        return;
      }
      tab.counting = null;
      tab.total = { key, n, version };
      cx.notify();
    });
  }

  // Forgets the total and stops a count on its way.
  uncount(tab) {
    cancel(tab.counting?.task);
    tab.counting = tab.total = null;
  }

  // Says which table this pane shows, for the panel to mark it in its list: shared
  // `database.shown` holds { space, tab, Conn, Schema, Table } of the pane in the Herdr tab
  // looked at, a connection descriptor and a table's name as in `database.open`, never SQL
  // or a password. Written after sleep(0) when the shown tab changed, or when the value is
  // another Herdr tab's pane's. The panel also checks that the pane is still there.
  show(cx) {
    const tab = this.current;
    const { space, tab: id } = this.props;
    const mine = JSON.stringify(tab?.Table && !tab.disconnected ? [tab.Conn, tab.Schema, tab.Table] : null);
    const said = shared("database.shown");
    if (this.showing || (said?.tab === id && said.space === space && this.shown === mine)) return;
    this.showing = true;
    cx.spawn(async (cx) => {
      await cx.sleep(0);
      this.showing = false;
      if (!this.active()) return;
      const now = this.current;
      const shown = now?.Table && this.syncConnection(now);
      this.shown = JSON.stringify(shown ? [now.Conn, now.Schema, now.Table] : null);
      setShared("database.shown", shown ? { space, tab: id, Conn: now.Conn, Schema: now.Schema, Table: now.Table } : { space, tab: id });
    });
  }

  // The pane is going: the panel marks nothing of it.
  unshow() {
    const said = shared("database.shown");
    if (said?.tab === this.props.tab && said.space === this.props.space) setShared("database.shown", null);
  }

  // Closes a tab of the pane, unless it waits for an answer.
  shut(item) {
    if (item.task) return;
    item.version = {};
    this.uncount(item);
    this.clearCellRead(item);
    this.clearCompletion(item);
    this.clearParameters(item);
    for (const state of [item.editor, item.filter, item.ruleValue, item.typed, item.cell, item.scroll, item.across]) state?.release();
    this.tabs.splice(this.tabs.indexOf(item), 1);
    if (this.current === item) this.current = this.tabs.at(-1);
    this.dirty = true;
  }

  // The pane's tabs, as the editor's: each one unit with what it is (a table or a query),
  // its title and, on the shown one and under the pointer, its close button. Then New query.
  tabStrip(t, tab, hidden) {
    const list = h_flex().id("tab-list").flex_shrink(1).min_w(0).h_full().gap(2).items_center().overflow_x_scroll();
    this.tabs.forEach((item, i) => {
      const on = item === tab;
      const title = hidden ? (item.Table ? alias("table", item.Table) : "Query " + item.n) : item.title;
      const connection = hidden ? privateConnection(item.Conn) : describe(item.Conn);
      const close = h_flex()
        .id("close" + i)
        .size(18)
        .flex_none()
        .items_center()
        .justify_center()
        .rounded(5);
      if (on || this.hot === item.n) {
        close.text_color(t.dim).child(svg(CHROME("x")).size(11).flex_none());
        if (item.task) close.opacity(0.4);
        else
          close
            .cursor_pointer()
            .tooltip("Close")
            .hover((s) => s.bg(t.raised).text_color(t.foreground))
            .active((s) => s.bg(t.hover))
            .on_click((_, cx) => {
              cx.stop_propagation();
              this.shut(item);
              cx.notify();
            });
      }
      list.child(
        h_flex()
          .id("tab" + i)
          .h(26)
          .flex_none()
          .max_w(220)
          .pl(9)
          .pr(4)
          .gap(6)
          .items_center()
          .rounded(7)
          .cursor_pointer()
          .text_color(on ? t.foreground : t.muted)
          .when(on, (el) => el.bg(t.selected))
          .when(!on, (el) => el.hover((s) => s.bg(t.hover)))
          .tooltip((item.Table ? title : title + " · SQL") + " · " + connection.full)
          .on_hover((over, cx) => {
            if (over) this.hot = item.n;
            else if (this.hot === item.n) this.hot = null;
            cx.notify();
          })
          .on_click((_, cx) => {
            if (tab !== item) this.clearParameters(tab);
            tab.pending = null;
            this.current = item;
            this.dirty = true;
            cx.notify();
          })
          .child(
            svg(item.Table ? ICON("table") : CHROME("terminal"))
              .size(12)
              .flex_none()
              .text_color(on ? t.accent : t.dim),
          )
          .child(div().min_w(0).truncate().child(title))
          .child(close),
      );
    });
    return h_flex()
      .id("tabs")
      .h(36)
      .flex_none()
      .pl(6)
      .pr(8)
      .gap(2)
      .items_center()
      .border_b(1)
      .border_color(t.border)
      .child(list)
      .child(
        icon("new", CHROME("plus"), "New SQL query on this connection", (cx) => this.open({ Conn: tab.Conn }, cx), {
          off: hidden || tab.disconnected,
        }),
      );
  }

  // Where the shown tab is: the engine, the database, the schema, and the rest in a dimmer
  // hand at the end. All of it is in the tooltip.
  where(t, tab, hidden) {
    const c = tab.Conn;
    const d = hidden ? privateConnection(c) : describe(c);
    const schema = hidden && tab.Schema ? alias("schema", tab.Schema) : tab.Schema;
    const next = () => svg(CHROME("chevron-right")).size(10).flex_none().text_color(t.dim);
    const el = h_flex()
      .id("where")
      .h(28)
      .flex_none()
      .px(12)
      .gap(5)
      .items_center()
      .text_size(11.5)
      .text_color(t.muted)
      .tooltip(d.full + (schema ? " · " + schema : ""))
      .child(svg(ICON("database")).size(12).flex_none().text_color(t.dim))
      .child(div().flex_none().child(d.engine))
      .child(next())
      .child(div().flex_shrink(1).min_w(0).truncate().text_color(t.foreground).child(d.name));
    if (schema) el.child(next()).child(div().flex_shrink(1).min_w(0).truncate().child(schema));
    if (hidden) return el;
    const rest = [d.where && "127.0.0.1" + d.where, c.User && "user " + c.User].filter(Boolean).join(" · ");
    return el.child(div().flex_1().min_w(20).truncate().text_right().text_color(t.dim).child(rest));
  }

  // A write waits for its review: what it is and the engine's warning, the connection in
  // full, the exact statement in the terminals' font, and the buttons at the end. Nothing
  // here runs on Enter.
  review(t, tab) {
    const p = tab.pending;
    // The statement's box is as tall as its lines, up to six: a scroll area has no height of
    // its own. A long line is counted as the lines it wraps into, about.
    const lines = p.sql.split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 90)), 0);
    const el = v_flex()
      .id("review")
      .flex_none()
      .mx(12)
      .mb(10)
      .p(12)
      .gap(8)
      .rounded(8)
      .border_1()
      .border_color(tint(t.blocked, "66"))
      .bg(tint(t.blocked, "12"))
      .child(
        v_flex()
          .gap(2)
          .child(div().text_size(13).font_semibold().text_color(t.blocked).child("Confirm " + p.Write))
          .child(div().text_color(t.foreground).child(p.Warning)),
      )
      .child(
        h_flex()
          .gap(6)
          .items_start()
          .text_size(11.5)
          .child(div().flex_none().text_color(t.dim).child("On"))
          .child(div().flex_1().min_w(0).text_color(t.muted).child(describe(tab.Conn).full)),
      )
      .child(
        div()
          .id("sql")
          .flex_none()
          .h(18 + 18 * Math.min(lines, 6))
          .px(10)
          .py(8)
          .line_height("18px")
          .rounded(6)
          .border_1()
          .border_color(t.border)
          .bg(t.background)
          .font_family(mono())
          .text_size(12)
          .text_color(t.foreground)
          .overflow_y_scrollbar()
          .child(p.sql),
      );
    if (p.Target)
      el.child(
        v_flex()
          .gap(3)
          .child(div().text_size(11.5).text_color(t.muted).child("Type " + p.Target + " to continue"))
          .child(field(tab.typed).w(260)),
      );
    const actions = h_flex().id("confirm").h(28).flex_none().gap(6).items_center().overflow_x_scrollbar();
    actions.child(button("back", "Cancel", () => (tab.pending = null)));
    if (p.Preview) {
      actions.child(button("preview", "Preview rows", (cx) => this.beginPreview(tab, p, false, cx), {
        tip: "Read a sample of matching rows. The write is not run.",
      }));
      actions.child(button("count-preview", "Count matching rows", (cx) => this.beginPreview(tab, p, true, cx), {
        tip: "Count rows matching the filter now, not rows guaranteed to change on Execute",
      }));
    }
    actions.child(div().flex_1());
    return el.child(
      actions.child(
        button("apply", "Execute " + p.Write, (cx) => {
          if (tab.pending === p) this.load(tab, cx, "apply", p.sql);
        }, {
          kind: "danger",
          tip: "Run this statement on the database",
        }),
      ),
    );
  }

  // A preview belongs to the review of one text on one connection, as its review does.
  clearPreview(tab) {
    tab.preview = tab.previewSpec = null;
    if (tab.output !== "preview") return;
    tab.output = "result";
    this.setGrid(tab, tab.result ?? null);
  }

  beginPreview(tab, review, count, cx) {
    if (!this.active() || this.current !== tab || tab.task || shared("names.hidden") ||
      !this.syncConnection(tab) || tab.pending !== review || review.Conn !== tab.Conn || !review.Preview || !review.Token) return;
    if (!this.reviewScopeMatches(tab, review)) {
      tab.pending = null;
      tab.error = REVIEW_AGAIN;
      return;
    }
    // The read consumes the pending review. Neither its rows nor its count can
    // reopen that review: execution requires a fresh Run of the original SQL.
    tab.pending = null;
    tab.preview = null;
    const spec = (tab.previewSpec = { Conn: review.Conn, sql: review.sql, token: review.Token, total: null });
    this.selectOutput(tab, "preview");
    this.previewTool(tab, spec, count, cx);
  }

  previewTool(tab, spec, count, cx) {
    const matches = () => this.sqlFileAvailable(tab) && !tab.parameterDraft && tab.output === "preview" &&
      tab.previewSpec === spec && this.bindingMatches(tab, spec.Conn);
    if (!spec || tab.task || !matches()) return;
    const Action = count ? "count-preview" : "preview-write";
    const task = (tab.task = { action: Action, beforeDispatch: () => {
      if (task.cancelled || !matches()) throw Error("Cancelled");
    } });
    tab.message = tab.error = "";
    cx.spawn(async (cx) => {
      try {
        const r = await request({ Action, Conn: spec.Conn, SQL: spec.sql, Confirm: spec.token }, task);
        if (!matches()) return;
        if (task.cancelled) throw Error("Cancelled");
        if (count) spec.total = r.Total;
        else {
          const grid = answer(r, Action, 0, null, "");
          grid.source = spec.sql.length > TIP ? spec.sql.slice(0, TIP) + "…" : spec.sql;
          tab.preview = grid;
          this.setGrid(tab, grid);
        }
      } catch (e) {
        if (matches()) tab[e.message === "Cancelled" ? "message" : "error"] = e.message;
      } finally {
        tab.task = null;
        cx.notify();
      }
    });
  }

  previewControls(t, tab, still) {
    const spec = tab.previewSpec;
    const grid = tab.preview;
    const sample = grid ? `${grid.Rows.length} shown${grid.More ? " · more rows matched" : ""}` : "No sample loaded";
    const count = spec?.total == null ? "" : ` · last count: ${spec.total.toLocaleString()} matching`;
    const controls = bar("preview-controls").child(div().text_size(11.5).text_color(t.muted)
      .child(`${sample}${count} · read-only snapshot`));
    if (spec) {
      if (!grid) controls.child(button("load-sample", "Preview rows", (cx) => this.previewTool(tab, spec, false, cx), still));
      controls.child(button("count-sample", "Count matching rows", (cx) => this.previewTool(tab, spec, true, cx), {
        ...still, tip: "Count matches now. The number can change before execution.",
      }));
    }
    return controls;
  }

  draw(root, cx) {
    if (!this.active()) {
      if (this.current) {
        this.current.pending = null;
        this.clearParameters(this.current);
      }
      return root;
    }
    const req = shared("database.open");
    if (req && req.tab === this.props.tab && req.space === this.props.space && req.time !== this.last) {
      this.last = req.time;
      cx.spawn(async (cx) => {
        await cx.sleep(0);
        if (!this.active() || shared("database.open")?.time !== req.time) return;
        setShared("database.open", null);
        if (Date.now() - req.time < 10000) this.open(req, cx);
        cx.notify();
      });
    }
    const tab = this.current;
    const connected = tab && this.syncConnection(tab);
    this.show(cx);
    if (!tab)
      return root.child(empty("No table or query open", "Choose a table or New SQL query in the Databases panel."));
    // A table tab that came back with the pane asks for its rows the first time it is
    // shown. A refused request (the pane left meanwhile) leaves it for the next time.
    if (connected && tab.resumed && !tab.task && !tab.asking) {
      tab.asking = true;
      cx.spawn(async (cx) => {
        await cx.sleep(0);
        tab.asking = false;
        if (tab === this.current && tab.resumed) this.load(tab, cx);
      });
    }
    const t = theme();
    // While a request runs, every control stays in its place, dimmed and doing nothing.
    const busy = Boolean(tab.task);
    const still = { still: busy };
    // A grid is drawn as what it answered (its mode and page), so a click that asks for
    // another view moves nothing until that view is there.
    const rest = (el) => el.opacity(busy ? 0.5 : 1);
    const hidden = Boolean(shared("names.hidden"));
    if (hidden) {
      this.clearParameters(tab);
      tab.pending = null;
      tab.completion = null;
      tab.ruleEditor = null;
      tab.exportOptions = null;
      tab.sqlFileOptions = null;
      tab.displayFileOptions = null;
      tab.columnDraft = null;
    }
    const { pending, grid: g } = tab;
    root.child(this.tabStrip(t, tab, hidden)).child(this.where(t, tab, hidden));
    // One spot, always there: the running request and its Cancel, else what went wrong, else
    // what the last request said. Under the editor, or under a table's toolbars.
    const status = h_flex().id("status").min_h(28).flex_none().items_center().px(12).text_size(11.5);
    const say = (text, color) => status.child(div().flex_1().min_w(0).py(4).text_color(color).child(text));
    if (busy) {
      let label = "Working…";
      if (!hidden && ["export", "export-select", "export-displayed", "save-cell"].includes(tab.task.action) && !tab.task.picking)
        label = tab.task.cancelled ? "Cancelling…" : fileStatus(tab.task.progress, tab.task.action === "save-cell");
      status.child(working(label, () => cancel(tab.task)));
    }
    else if (tab.error) say(hidden ? "Database request failed" : tab.error, t.blocked);
    else if (hidden) say(tab.editor ? "SQL and history hidden · Run disabled" : "Names hidden · Browse only", t.muted);
    else if (tab.message) say(tab.message, t.muted);
    if (!connected) {
      if (tab.editor && !hidden)
        root.child(div().flex_none().border_t(1).border_b(1).border_color(t.border).child(Editor.new(tab.editor).h(145)));
      root.child(status);
      if (hidden) return root;
      if (tab.Table) return root.child(empty("Connection no longer saved", "Open the table again from Databases."));
      const list = v_flex().id("choose-connection").min_h(0).px(12).gap(4).overflow_y_scrollbar();
      const choices = this.profiles();
      list.child(div().text_size(11.5).text_color(t.muted).child("Connection changed or was forgotten. Choose a saved connection for this SQL tab."));
      if (!Array.isArray(choices) || !choices.length)
        list.child(div().text_size(11.5).text_color(t.dim).child("Add a server in Databases first."));
      else choices.forEach(({ Conn }, i) => list.child(button("connection-" + i, describe(Conn).full,
        (cx) => this.chooseConnection(tab, Conn, cx), { ...still, tip: "Switch connection without running SQL" })));
      return root.child(list);
    }
    if (tab.editor && hidden) root.child(status);
    else if (tab.editor) {
      root
        .child(div().flex_none().border_t(1).border_b(1).border_color(t.border).child(Editor.new(tab.editor).h(145)))
        .child(status);
      if (tab.parameterDraft) root.child(this.parameterControls(t, tab));
      else if (!pending) {
        const run = (action) => (cx) => this.load(tab, cx, action, selection(tab.editor));
        const tools = rest(bar("actions"))
          .child(
            button("Run", "Run", run("run"), {
              ...still,
              kind: "primary",
              tip: "Run the selection, or the whole text. A write is reviewed first.",
            }),
          )
          .child(button("run-current", "Run current statement", (cx) => this.runCurrent(tab, cx), {
            ...still, tip: "Run only the statement at the caret. Use Run for an explicit selection.",
          }))
          .child(button("Validate", "Validate", run("validate"), { ...still, tip: "Ask the engine to compile it" }))
          .child(
            button("Explain", "Explain", run("explain"), { ...still, tip: "Ask for the plan, without running it" }),
          )
          .child(button("export-select", "Run to file…", () => this.toggleSQLFile(tab), {
            ...still, on: Boolean(tab.sqlFileOptions), tip: "Run one SELECT once and stream the result to a file",
          }))
          .child(div().flex_1())
          .child(button("sql-complete", "Complete", (cx) => this.complete(tab, cx), {
            ...still, on: Boolean(tab.completion), tip: "Suggest schema names for the identifier at the cursor",
          }))
          .child(
            button("history", "History", () => (tab.history = !tab.history), {
              ...still,
              icon: CHROME("clock"),
              on: Boolean(tab.history),
              tip: "The last queries that ran on this connection",
            }),
          );
        root.child(tools);
        if (tab.sqlFileOptions) root.child(rest(this.sqlFileControls(tab, still)));
        if (tab.completion && !pending) root.child(rest(this.suggestions(t, tab, busy)));
        if (tab.history) root.child(rest(this.recent(t, tab, busy)));
      }
    } else {
      root.child(
        rest(bar("modes")).child(
          segmented(
            "mode",
            MODES,
            tab.mode,
            (mode, cx) => {
              tab.mode = mode;
              tab.Page = 0;
              tab.ruleEditor = null;
              this.uncount(tab);
              this.load(tab, cx);
            },
            busy,
          ),
        ).when(!hidden && Boolean(tab.Table), (el) => el.child(button("choose-columns", "Columns…",
          (cx) => this.toggleColumns(tab, cx), { ...still, on: Boolean(tab.columnDraft), tip: "Choose the columns the database returns" }))),
      );
      if (!hidden && tab.columnDraft) root.child(rest(this.columnChooser(tab, still)));
      if (!hidden && (busy && g ? g.mode : tab.mode) === "data") {
        root.child(
          rest(bar("filter"))
            .child(field(tab.filter).w(220))
            .child(
              button("apply-filter", "Filter", (cx) => this.refilter(tab, cx), {
                ...still,
                tip: "Show the rows that match, as SQL LIKE",
              }),
            ),
        );
        if (g?.mode === "data" && (g.rules.length || tab.ruleEditor)) root.child(rest(this.columnFilters(t, tab, g, still)));
      }
      root.child(status);
    }
    if (pending) return root.child(this.review(t, tab));
    if (tab.editor && !hidden && (tab.result || tab.plan || tab.preview || tab.previewSpec)) {
      const output = tab.output ?? "result";
      const outputs = tab.preview || tab.previewSpec ? [...OUTPUTS, ["preview", "Preview"]] : OUTPUTS;
      const header = rest(bar("sql-output"))
        .child(segmented("sql-output-view", outputs, output, (mode) => this.selectOutput(tab, mode), busy));
      const source = g?.source ?? (output === "preview" ? tab.previewSpec?.sql.slice(0, TIP) : null);
      if (source) header.child(div().min_w(0).truncate().text_size(11.5).text_color(t.muted)
        .tooltip(source).child(source.replace(/\s+/g, " ")));
      root.child(header);
      if (output === "preview") root.child(rest(this.previewControls(t, tab, still)));
      else if (!g) return root.child(empty(output === "plan" ? "No plan yet" : "No result yet",
        output === "plan" ? "Choose Explain to inspect a plan." : "Run a query to get its result."));
    }
    if (!g) return root;
    const data = g.mode === "data";
    const controls = rest(bar("results"));
    if (data || g.MetadataPage) {
      // Both arrows are always there, so the range between them and the page never moves.
      const turn = (id, glyph, tip, by, on) =>
        controls.child(
          icon(
            id,
            CHROME(glyph),
            tip,
            (cx) => {
              tab.Page = g.page + by;
              this.load(tab, cx);
            },
            { ...still, off: !on },
          ),
        );
      turn("prev", "chevron-left", data ? "Previous 100 rows" : "Previous metadata page", -1, g.page > 0);
      turn("next", "chevron-right", data ? "Next 100 rows" : "Next metadata page", 1, g.More);
      const total = data && tab.total?.key === columnFilterKey(g.filter, g.rules) ? tab.total?.n : null;
      controls.child(
        div()
          .flex_none()
          .px(4)
          .text_size(11.5)
          .text_color(t.muted)
          .child(rangeText(g.page, g.Rows.length, g.More, total, tab.total?.version !== g.version)),
      );
      if (data && g.sort) controls.child(button("clear-sort", "Clear sort", (cx) => {
        tab.SortBy = null;
        tab.Page = 0;
        this.load(tab, cx);
      }, still));
    }
    if (!hidden && tab.result === g) {
      controls.child(div().text_size(11.5).text_color(t.muted)
        .child(`${g.Rows.length} displayed ${g.Rows.length === 1 ? "row" : "rows"}${g.More ? " · limited" : ""}`));
    }
    controls.child(div().flex_1());
    if (!hidden && tab.result === g)
      controls.child(button("export-displayed", "Save displayed rows…", () => this.toggleDisplayedFile(tab, g), {
        ...still, on: tab.displayFileOptions?.grid === g, off: g.deferred || Boolean(tab.parameterDraft),
        tip: "Save the rows in this result as CSV or JSON Lines, without running SQL again",
      }));
    if (!hidden && tab.Table && g.mode === "structure")
      controls.child(button("copy-ddl", "Copy DDL", (cx) => this.tableTool(tab, "ddl", cx), still));
    if (!hidden && tab.Table && data)
      controls.child(button("export-table", "Export…", () => this.toggleExport(tab, g), {
        ...still, on: tab.exportOptions?.grid === g, tip: "Save the whole table or matching rows as CSV or JSON Lines",
      }));
    for (const format of ["CSV", "JSON"])
      controls.child(
        button(format, "Copy " + format, (cx) => {
          const text = exportPage(g, format === "JSON");
          if (text !== null) cx.write_to_clipboard(text);
        }, {
          ...still,
          off: !hidden && g.deferred,
          tip: !hidden && g.deferred ? "Page contains deferred values. Use SQL to select a smaller result for export." : "Copy this page as " + format,
        }),
      );
    const columns = hidden ? g.Columns.map((name) => alias("column", name)) : g.Columns;
    root.child(controls);
    if (!hidden && data && tab.exportOptions?.grid === g) root.child(rest(this.exportControls(tab, still)));
    if (!hidden && tab.displayFileOptions?.grid === g) {
      const options = tab.displayFileOptions;
      root.child(rest(this.fileOptions("displayed-file", options, (cx) => this.exportDisplayed(tab, options, cx), still)));
    }
    root.child(rest(this.grid(tab, g, t, columns, hidden)));
    // The open value, in a strip under the grid: the grid's top stays where it is.
    const at = tab.cell && tab.at;
    if (!at) return root;
    const value = g.Rows[at.row][at.col];
    const deferred = isDeferredCell(value);
    const read = !hidden && deferred ? tab.cellRead : null;
    const loaded = read?.value;
    const binary = !hidden && isBinaryCell(loaded ?? value);
    const canSave = !hidden && data && g.AvailableColumns && g.RowKeys?.[at.row]?.length && (deferred || binary);
    const where = columns[at.col] + " · row " + ((data ? g.page * 100 : 0) + at.row + 1) + (binary ? " · Base64" : "");
    const tools = rest(bar("inspect"))
      .border_t(1)
      .border_color(t.border)
      .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.muted).child(where));
    if (!hidden && deferred && loaded == null) {
      if (read?.task) tools.child(working("Loading value…", () => this.clearCellRead(tab)));
      else if (value.token) tools.child(button("load-cell", "Load value", (cx) => this.loadCell(tab, cx), still));
    } else {
      tools.child(button("raw", binary ? "Copy Base64" : "Copy original", (cx) => this.copyCell(tab, cx), {
        ...still,
        tip: binary ? "Copy a lossless Base64 encoding of the bytes" : "Copy the value without display formatting",
      }));
    }
    if (canSave) tools.child(button("save-current-cell", "Save current value…", (cx) => this.tableTool(tab, "save-cell", cx, { grid: g, at }), {
      ...still, off: Boolean(read?.task), tip: "Save the current value of this keyed row to a file, without Base64",
    }));
    if (!hidden && data && g.ColumnKinds) {
      const draft = cellRuleDraft(g.Columns[at.col], g.ColumnKinds[at.col], value, tab.Conn.Engine);
      if (draft) tools.child(button("filter-cell", "Filter by value", () => this.editRule(tab, g, at.col, draft), still));
    }
    if (!hidden && g.mode === "relations" && g.Related?.[at.row]?.Table)
      tools.child(button("open-related", "Open related table", (cx) => this.openRelated(tab, g, at.row, cx), still));
    tools.child(icon("dismiss", CHROME("x"), "Close value", () => this.strip(tab, false), still));
    root.child(tools);
    if (hidden) return root.child(div().px(12).py(8).child(MASK));
    if (deferred && loaded == null) {
      const text = read?.error || (value.token ? cellText(value) : canSave ? "Too large to open. Save the current value to a file." : "Value too large to open. Use SQL to select a smaller slice.");
      return root.child(div().px(12).py(8).text_color(read?.error ? t.blocked : t.muted).child(text));
    }
    return root.child(rest(div().flex_none().child(Editor.new(tab.cell).h(135))));
  }

  clearCompletion(tab) {
    if (tab.completion?.task) cancel(tab.completion.task);
    tab.completion = null;
  }

  complete(tab, cx) {
    if (!this.active() || this.current !== tab || !tab.editor || tab.task || tab.pending || shared("names.hidden") || !this.syncConnection(tab)) return;
    if (tab.completion) return this.clearCompletion(tab);
    tab.sqlFileOptions = null;
    const { Conn } = tab;
    const query = completionAt(tab.editor, Conn.Engine);
    if (!query) {
      tab.completion = { error: "Place the cursor on an unquoted name outside comments and strings." };
      return;
    }
    const task = {};
    const state = (tab.completion = { query, task });
    cx.spawn(async (cx) => {
      try {
        const r = await request({ Action: "suggest", Conn, Schema: query.Schema, Table: query.Table,
          Filter: query.Table ? "" : query.prefix }, task);
        if (!shared("names.hidden") && this.bindingMatches(tab, Conn)) state.items = completionItems(r, query, Conn.Engine);
      } catch (e) {
        if (!task.cancelled) state.error = e.message;
      } finally {
        state.task = null;
        cx.notify();
      }
    });
  }

  insertCompletion(tab, state, item, cx) {
    if (!this.active() || this.current !== tab || tab.task || tab.pending || shared("names.hidden") ||
      !this.syncConnection(tab) || tab.completion !== state) return;
    const { editor } = tab;
    const { query } = state;
    const { start, end } = editor.selected_range();
    this.clearCompletion(tab);
    if (start !== query.caret || end !== start || editor.value() !== query.text) return;
    const version = tab.version;
    editor.set_selected_range({ start: query.start, end: query.end });
    editor.replace(item.insert);
    editor.focus();
    if (tab.version === version) this.edited(tab, cx);
  }

  suggestions(t, tab, busy) {
    const state = tab.completion;
    const box = v_flex().id("suggestions").h(106).flex_none().mx(12).mb(6).p(3).rounded(6).border_1()
      .border_color(t.border).overflow_y_scrollbar();
    const message = state.error || (state.task ? "Reading schema…" : !state.items?.length ? "No matching names" : "");
    if (message) return box.child(div().px(7).py(5).text_size(12).text_color(t.dim).child(message));
    for (const [i, item] of state.items.entries()) {
      const row = h_flex().id("suggestion" + i).h(22).flex_none().min_w(0).px(7).items_center().rounded(5)
        .font_family(mono()).text_size(12).text_color(t.muted).tooltip(item.insert)
        .child(div().min_w(0).truncate().child(item.label));
      if (!busy) row.cursor_pointer().hover((s) => s.bg(t.hover)).on_click((_, cx) => this.insertCompletion(tab, state, item, cx));
      box.child(row);
    }
    return box;
  }

  openRelated(tab, grid, row, cx) {
    if (!this.active() || this.current !== tab || tab.task || tab.grid !== grid || grid.mode !== "relations" ||
      !tab.cell || tab.at?.row !== row || shared("names.hidden")) return;
    const link = grid.Related?.[row];
    if (typeof link?.Schema !== "string" || typeof link.Table !== "string" || !link.Schema || !link.Table) return;
    this.open({ Conn: tab.Conn, Schema: link.Schema, Table: link.Table }, cx);
  }

  toggleColumns(tab, cx) {
    const live = () => this.active() && this.current === tab && !shared("names.hidden");
    if (!live() || !tab.Table || tab.task || !this.syncConnection(tab)) return;
    if (tab.columnDraft) {
      tab.columnDraft = null;
      return;
    }
    tab.exportOptions = null;
    const begin = (catalog) => {
      if (!catalog?.length) throw Error("No columns to choose");
      tab.columnDraft = { catalog, selected: new Set(tab.projection ?? catalog) };
    };
    if (!tab.error && tab.grid?.AvailableColumns?.length) {
      begin(tab.grid.AvailableColumns);
      return;
    }
    // The chooser must also work when the unprojected page is too wide to load.
    const task = (tab.task = { action: "columns" });
    const { Conn, Schema, Table } = tab;
    tab.message = tab.error = "";
    cx.spawn(async (cx) => {
      try {
        const r = await request({ Conn, Schema, Table, Action: "suggest" }, task);
        if (live() && !task.cancelled && this.bindingMatches(tab, Conn)) begin(r.Columns);
      } catch (e) {
        if (live() && !task.cancelled && this.bindingMatches(tab, Conn)) tab.error = e.message;
      } finally {
        tab.task = null;
        cx.notify();
      }
    });
  }

  applyColumns(tab, draft, cx) {
    if (!this.active() || this.current !== tab || tab.task || tab.columnDraft !== draft || shared("names.hidden")) return;
    const wanted = draft.catalog.filter((column) => draft.selected.has(column));
    if (!wanted.length) return;
    tab.Page = 0;
    tab.mode = "data";
    tab.ruleEditor = null;
    this.load(tab, cx, "data", "", false, wanted.length === draft.catalog.length ? null : wanted);
  }

  columnChooser(tab, still) {
    const draft = tab.columnDraft;
    const { catalog, selected } = draft;
    const toggle = (run) => () => {
      if (tab.columnDraft === draft && !tab.task && !shared("names.hidden")) run();
    };
    const box = v_flex().id("column-chooser").flex_none().px(8).pb(4).gap(3);
    const list = v_flex().id("column-picker-list").max_h(150).overflow_y_scrollbar();
    catalog.forEach((name, i) => {
      const on = selected.has(name);
      const row = h_flex().id("column-pick-" + i).h(22).flex_none().items_center().px(6).gap(7)
        .child(div().w(14).flex_none().child(on ? "✓" : ""))
        .child(div().flex_1().min_w(0).truncate().child(name)).tooltip(name);
      if (!still.still) row.cursor_pointer().on_click((_, cx) => {
        toggle(() => selected.has(name) ? selected.delete(name) : selected.add(name))();
        cx.notify();
      });
      list.child(row);
    });
    return box.child(list).child(h_flex().items_center().gap(4)
      .child(button("all-columns", "All", toggle(() => catalog.forEach((column) => selected.add(column))), still))
      .child(button("no-columns", "None", toggle(() => selected.clear()), still))
      .child(div().flex_1())
      .child(div().text_size(11.5).child(`${catalog.filter((name) => selected.has(name)).length}/${catalog.length}`))
      .child(button("apply-columns", "Apply", (cx) => this.applyColumns(tab, draft, cx), {
        ...still, off: !catalog.some((name) => selected.has(name)),
      }))
      .child(icon("close-columns", CHROME("x"), "Close column picker", toggle(() => (tab.columnDraft = null)), still)));
  }

  toggleExport(tab, grid) {
    if (!this.active() || this.current !== tab || tab.task || tab.grid !== grid || grid.mode !== "data" || shared("names.hidden")) return;
    tab.columnDraft = null;
    tab.exportOptions = tab.exportOptions ? null : {
      grid, filtered: Boolean(grid.filter || grid.rules.length), format: "csv", visible: Boolean(grid.projection),
    };
  }

  exportControls(tab, still) {
    const options = tab.exportOptions;
    const panel = v_flex().id("export-options").flex_none();
    if (options.grid.filter || options.grid.rules.length) {
      panel.child(bar("export-row-options").child(segmented("export-scope", [[false, "All rows"], [true, "Matching rows"]], options.filtered,
        (scope) => (options.filtered = scope), still.still)));
    }
    if (options.grid.projection) {
      panel.child(bar("export-column-options").child(segmented("export-columns", [[true, "Visible columns"], [false, "All columns"]], options.visible,
        (visible) => (options.visible = visible), still.still)));
    }
    return panel.child(bar("export-format-options")
      .child(segmented("export-format", [["csv", "CSV"], ["jsonl", "JSON Lines"]], options.format,
        (format) => (options.format = format), still.still))
      .child(button("save-export", "Choose folder…", (cx) => this.tableTool(tab, "export", cx, options), still)));
  }

  sqlFileAvailable(tab) {
    return this.active() && this.current === tab && Boolean(tab.editor) && !tab.pending && !shared("names.hidden");
  }

  editorScopeMatches(tab, scope) {
    if (tab.editor !== scope.editor) return false;
    const range = tab.editor.selected_range();
    return range.start === scope.start && range.end === scope.end && tab.editor.value() === scope.text;
  }

  sqlScopeCurrent(tab, scope, conn) {
    return this.sqlFileAvailable(tab) && this.bindingMatches(tab, conn) && this.editorScopeMatches(tab, scope);
  }

  reviewScopeMatches(tab, review) {
    return review.cursorScope ? this.editorScopeMatches(tab, review.cursorScope) : review.sql === selection(tab.editor);
  }

  clearParameters(tab) {
    if (!tab.parameterDraft) return;
    for (const item of tab.parameterDraft.items) item.input.release();
    tab.parameterDraft = null;
  }

  showParameters(tab, Conn, scope, labels, options = null) {
    this.clearParameters(tab);
    tab.parameterDraft = { Conn, scope, options, format: options?.format,
      items: labels.map((label) => ({ label: label.startsWith("?") ? `? · ${label.slice(1)}` : label,
        kind: "text", input: InputState.new({ placeholder: "Value" }) })) };
  }

  parameterDraftCurrent(tab, draft) {
    return tab.parameterDraft === draft && this.sqlScopeCurrent(tab, draft.scope, draft.Conn) &&
      (!draft.options || (tab.sqlFileOptions === draft.options && draft.options.format === draft.format));
  }

  submitParameters(tab, draft, cx) {
    if (tab.task || tab.parameterDraft !== draft) return;
    if (!this.parameterDraftCurrent(tab, draft)) {
      this.clearParameters(tab);
      if (!shared("names.hidden")) tab.error = PARAMETERS_CHANGED;
      return;
    }
    const values = [];
    for (const { input, kind, label } of draft.items) {
      const value = kind === "null" ? "" : input.value();
      if (kind === "integer" && (!/^[+-]?\d{1,19}$/.test(value) || BigInt(value) < -(1n << 63n) || BigInt(value) >= (1n << 63n))) {
        tab.error = `${label} needs a signed 64-bit integer.`;
        return;
      }
      values.push({ Kind: kind, Value: value });
    }
    const bound = { draft, values };
    if (draft.options) this.exportSQL(tab, draft.options, cx, bound);
    else this.load(tab, cx, "run", draft.scope.sql, false, null, bound);
  }

  parameterControls(t, tab) {
    const draft = tab.parameterDraft;
    const list = v_flex().id("parameter-list").max_h(142).gap(4).overflow_y_scrollbar();
    draft.items.forEach((item, i) => {
      list.child(h_flex().items_center().gap(6)
        .child(div().w(100).flex_none().truncate().tooltip(item.label).child(item.label))
        .child(segmented("parameter-kind-" + i, PARAMETER_KINDS, item.kind, (kind) => {
          if (!this.parameterDraftCurrent(tab, draft)) return;
          item.kind = kind;
          if (kind === "null") item.input.set_value("");
        }))
        .child(item.kind === "null" ? div().flex_1() : field(item.input).min_w(0).flex_1()));
    });
    return v_flex().id("sql-parameters").flex_none().px(12).pb(6).gap(5)
      .child(div().text_size(11.5).text_color(t.muted).child("SELECT parameters · values are not remembered"))
      .child(list)
      .child(h_flex().gap(6)
        .child(button("cancel-parameters", "Cancel", () => {
          if (tab.parameterDraft === draft) this.clearParameters(tab);
        }))
        .child(button("submit-parameters", draft.options ? "Choose folder…" : "Run SELECT",
          (cx) => this.submitParameters(tab, draft, cx), { kind: "primary" })));
  }

  toggleSQLFile(tab) {
    if (!this.sqlFileAvailable(tab) || tab.task || !this.syncConnection(tab)) return;
    this.clearCompletion(tab);
    tab.displayFileOptions = null;
    tab.sqlFileOptions = tab.sqlFileOptions ? null : { format: "csv" };
  }

  sqlFileControls(tab, still) {
    const options = tab.sqlFileOptions;
    return this.fileOptions("sql-file", options, (cx) => this.exportSQL(tab, options, cx), still);
  }

  fileOptions(id, options, save, still) {
    return bar(id + "-options")
      .child(segmented(id + "-format", FILE_FORMATS, options.format, (format) => (options.format = format), still.still))
      .child(button("save-" + id, "Choose folder…", save, still));
  }

  displayedFileAvailable(tab, grid) {
    return this.sqlFileAvailable(tab) && !tab.parameterDraft && grid && tab.grid === grid && tab.result === grid && !grid.deferred;
  }

  toggleDisplayedFile(tab, grid) {
    if (tab.task || !this.displayedFileAvailable(tab, grid) || !this.syncConnection(tab)) return;
    tab.sqlFileOptions = null;
    tab.displayFileOptions = tab.displayFileOptions ? null : { grid, format: "csv" };
  }

  exportDisplayed(tab, options, cx) {
    if (!options || tab.task || !this.displayedFileAvailable(tab, options.grid) ||
      !this.syncConnection(tab) || tab.displayFileOptions !== options) return;
    const { grid, format } = options;
    const Conn = tab.Conn;
    const matches = () => tab.displayFileOptions === options && this.displayedFileAvailable(tab, grid) && this.bindingMatches(tab, Conn);
    const task = (tab.task = { action: "export-displayed", picking: true, beforeDispatch: () => {
      if (task.cancelled || !matches()) throw Error("Cancelled");
    } });
    const payload = { Action: "export-displayed", Format: format, Columns: grid.Columns, Rows: grid.Rows };
    tab.message = tab.error = "";
    cx.spawn(async (cx) => {
      try {
        const r = await this.writeResultFile(tab, task, payload, "Choose a folder for the displayed rows", matches, cx);
        if (r) tab.message = r.Message + " · " + r.File;
      } catch (e) {
        if (e.message === "Cancelled") tab.message = "Export cancelled";
        else tab.error = e.message;
      } finally {
        tab.task = null;
        cx.notify();
      }
    });
  }

  exportSQL(tab, options, cx, bound = null) {
    if (!this.sqlFileAvailable(tab) || tab.task || !options || !this.syncConnection(tab) || options !== tab.sqlFileOptions) return;
    if (bound && (!this.parameterDraftCurrent(tab, bound.draft) || bound.draft.options !== options)) return;
    const { version, Conn } = tab;
    const scope = bound?.draft.scope ?? sqlScope(tab.editor);
    if (!scope.sql) {
      tab.message = "";
      tab.error = "Enter a SELECT to export.";
      return;
    }
    this.clearParameters(tab);
    const Format = options.format;
    const task = (tab.task = { action: "export-select", picking: true });
    const matches = () => {
      if (!this.sqlFileAvailable(tab) || options !== tab.sqlFileOptions || !this.bindingMatches(tab, Conn)) return false;
      if (tab.version !== version || options.format !== Format || !this.sqlScopeCurrent(tab, scope, Conn)) {
        tab.error = "SQL or selection changed. Start export again.";
        return false;
      }
      return true;
    };
    task.beforeDispatch = () => {
      if (task.cancelled || !matches()) throw Error("Cancelled");
    };
    tab.message = tab.error = "";
    cx.spawn(async (cx) => {
      try {
        if (!bound) {
          // Ask the same lexer that validates the export before opening the folder picker.
          // This action cannot connect to the database or write a file.
          const plan = await request({ Action: "describe-select", SQL: scope.sql, Conn: { Engine: Conn.Engine } }, task);
          if (task.cancelled || !matches()) return;
          if (plan.Parameters?.length) {
            this.showParameters(tab, Conn, scope, plan.Parameters, options);
            return;
          }
        }
        const payload = { Action: bound ? "export-select-bound" : "export-select", SQL: scope.sql, Conn, Format,
          ...(bound && { Bindings: bound.values }) };
        const r = await this.writeResultFile(tab, task, payload, "Choose a folder for the SQL result", matches, cx);
        if (r) tab.message = r.Message + " · " + r.File;
      } catch (e) {
        if (e.message === "Cancelled") tab.message = "Export cancelled";
        else tab.error = e.message;
      } finally {
        tab.task = null;
        cx.notify();
      }
    });
  }

  // Picker, progress and cancellation are shared by all read-only file tools.
  async writeResultFile(tab, task, payload, prompt, current, cx) {
    const Folder = await pickFolder({ prompt });
    if (!Folder || task.cancelled || !current()) return null;
    task.picking = false;
    cx.notify();
    cx.spawn(async (cx) => {
      while (tab.task === task && !task.cancelled) {
        await cx.sleep(250);
        const state = await readExportProgress(task);
        if (!state || tab.task !== task || task.cancelled) continue;
        if (state.Rows === task.progress?.Rows && state.Bytes === task.progress?.Bytes) continue;
        task.progress = state;
        cx.notify();
      }
    });
    return request({ ...payload, Folder }, task);
  }

  // These read-only table tools do not replace the grid or change its page.
  tableTool(tab, Action, cx, options = null) {
    const visible = () => this.active() && this.current === tab && !shared("names.hidden");
    if (!visible() || !tab.Table || tab.task || !this.syncConnection(tab)) return;
    const exporting = Action === "export";
    const saving = Action === "save-cell";
    const transferring = exporting || saving;
    const matches = () => {
      if (!transferring) return true;
      if (!options || options.grid !== tab.grid) return false;
      if (exporting) return options === tab.exportOptions;
      const { grid, at } = options;
      const value = at && grid.Rows[at.row]?.[at.col];
      return at && at === tab.at && grid.AvailableColumns && grid.RowKeys?.[at.row]?.length && (isBinaryCell(value) || isDeferredCell(value));
    };
    if (!matches()) return;
    const { Conn, Schema, Table } = tab;
    const task = (tab.task = { action: Action, picking: transferring });
    tab.message = tab.error = "";
    cx.spawn(async (cx) => {
      try {
        // Selected columns use a distinct action so older helpers fail closed.
        const payload = { Conn, Schema, Table, Action: exporting ? (options.visible ? "export-columns" : "export-rows") : Action };
        if (transferring) {
          const { grid, at } = options;
          if (saving) Object.assign(payload, { ColumnName: grid.Columns[at.col], RowKey: grid.RowKeys[at.row] });
          if (exporting) {
            Object.assign(payload, { Format: options.format, Filtered: options.filtered });
            if (options.visible) payload.Columns = grid.Columns;
          }
          if (saving || options.filtered) Object.assign(payload, { Filter: grid.filter, Rules: grid.rules });
          const prompt = saving ? "Choose a folder for the current value" : "Choose a folder for the table export";
          const r = await this.writeResultFile(tab, task, payload, prompt, () => visible() && matches() && this.bindingMatches(tab, Conn), cx);
          if (r) tab.message = r.Message + " · " + r.File;
        } else {
          const r = await request(payload, task);
          if (visible() && !task.cancelled && this.bindingMatches(tab, Conn)) {
            cx.write_to_clipboard(r.Text);
            tab.message = "DDL copied";
          }
        }
      } catch (e) {
        if (transferring && e.message === "Cancelled") tab.message = saving ? "Saving cancelled" : "Export cancelled";
        else if (transferring || (visible() && !task.cancelled)) tab.error = e.message;
      } finally {
        tab.task = null;
        cx.notify();
      }
    });
  }

  // The last queries that ran on the shown tab's connection, newest first: one line each in
  // the terminals' font, the whole text in the tooltip. A click puts one back in the editor.
  recent(t, tab, busy) {
    const list = v_flex().id("recent").h(100).flex_none().mx(12).mb(6).p(3).rounded(6).border_1();
    list.border_color(t.border).overflow_y_scrollbar();
    const profiles = this.profiles();
    const mine = this.history.filter((h) => {
      const conn = resolveConnection(h.Conn, profiles);
      return conn && connectionKey(conn) === connectionKey(tab.Conn);
    });
    if (!mine.length)
      return list.child(
        div().px(7).py(5).text_size(12).text_color(t.dim).child("No query has run on this connection yet."),
      );
    mine.forEach(({ SQL }, i) => {
      const row = h_flex().id("history" + i).h(22).flex_none().w_full().min_w(0).px(7).items_center().rounded(5);
      row
        .font_family(mono())
        .text_size(12)
        .text_color(t.muted)
        .tooltip(SQL.length > TIP ? SQL.slice(0, TIP) + "…" : SQL)
        .child(div().flex_1().min_w(0).truncate().child(SQL.replace(/\s+/g, " ").slice(0, 300)));
      if (!busy)
        row
          .cursor_pointer()
          .hover((s) => s.bg(t.hover).text_color(t.foreground))
          .active((s) => s.bg(t.selected))
          .on_click((_, cx) => {
            tab.editor.set_value(SQL);
            tab.history = false;
            this.edited(tab, cx);
          });
      list.child(row);
    });
    return list;
  }

  editRule(tab, grid, j, draft = null) {
    if (!this.active() || tab !== this.current || tab.task || tab.grid !== grid || shared("names.hidden")) return;
    const kind = grid.ColumnKinds?.[j];
    if (!kind || !tab.ruleValue) return;
    tab.ruleEditor = { Column: grid.Columns[j], Op: draft?.Op ?? columnOperators(kind, tab.Conn.Engine)[0][0] };
    tab.ruleValue.set_value(draft?.Value ?? "");
  }

  changeRules(tab, rules, cx) {
    if (!this.active() || tab !== this.current || tab.task || tab.mode !== "data" || shared("names.hidden")) return;
    tab.Page = 0;
    tab.Rules = rules;
    this.uncount(tab);
    this.load(tab, cx);
  }

  addRule(tab, cx) {
    if (!tab.ruleEditor || tab.task || shared("names.hidden") || tab.Rules.length >= MAX_COLUMN_RULES) return;
    const { Column, Op } = tab.ruleEditor;
    const Value = Op === "null" || Op === "not-null" ? "" : tab.ruleValue.value();
    const rule = { Column, Op, Value };
    if (!tab.Rules.some((r) => r.Column === Column && r.Op === Op && r.Value === Value))
      this.changeRules(tab, [...tab.Rules, rule], cx);
  }

  columnFilters(t, tab, g, still) {
    const box = v_flex().id("column-filters").flex_none().px(8).pb(4).gap(3);
    const draft = tab.ruleEditor;
    if (g.rules.length) {
      const list = v_flex().id("column-rule-list").max_h(76).overflow_y_scrollbar();
      g.rules.forEach((rule, i) => {
        const kind = g.ColumnKinds?.[g.Columns.indexOf(rule.Column)];
        const op = columnOperators(kind, tab.Conn.Engine).find(([key]) => key === rule.Op)?.[1] ?? rule.Op;
        const label = `${i ? "AND " : ""}${rule.Column} ${op}${rule.Op.endsWith("null") ? "" : " " + JSON.stringify(rule.Value)}`;
        list.child(h_flex().id("rule-" + i).items_center().gap(4)
          .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.muted).tooltip(label).child(label))
          .child(icon("remove-rule-" + i, CHROME("x"), "Remove column filter", (cx) => {
            this.changeRules(tab, g.rules.filter((_, j) => i !== j), cx);
          }, { ...still, size: 20 })));
      });
      box.child(list);
    }
    if (!draft) return box;
    const kind = g.ColumnKinds?.[g.Columns.indexOf(draft.Column)];
    const needsValue = draft.Op !== "null" && draft.Op !== "not-null";
    box.child(h_flex().items_center().gap(4)
      .child(div().flex_1().min_w(0).truncate().font_medium().text_size(11.5).child("Filter " + draft.Column))
      .child(icon("close-rule", CHROME("x"), "Close column filter editor", () => (tab.ruleEditor = null), { ...still, size: 20 })));
    return box.child(h_flex().items_center().gap(4).child(segmented("rule-op", columnOperators(kind, tab.Conn.Engine), draft.Op, (op) => {
      tab.ruleEditor = { ...draft, Op: op };
    }, still.still)))
      .child(h_flex().items_center().gap(4)
        .child(needsValue ? field(tab.ruleValue).flex_1() : div().flex_1())
        .child(button("apply-rule", "Add filter", (cx) => this.addRule(tab, cx), {
          ...still, off: !kind || g.rules.length >= MAX_COLUMN_RULES, tip: "Up to five column filters, combined with AND",
        })));
  }

  // Enter in the filter field, and the Filter button.
  refilter(tab, cx) {
    tab.Filter = tab.filter.value();
    tab.Page = 0;
    this.uncount(tab);
    this.load(tab, cx);
  }

  runCurrent(tab, cx) {
    if (!this.sqlFileAvailable(tab) || tab.task || tab.parameterDraft || !this.syncConnection(tab)) return;
    const scope = sqlScope(tab.editor);
    if (scope.start !== scope.end) {
      tab.error = "Use Run for the selected SQL, or place the caret inside a statement.";
      return;
    }
    if (scope.text.length > 128 * 1024) {
      tab.error = "Select the exact SQL to run in this draft.";
      return;
    }
    const Conn = tab.Conn;
    const version = (tab.version = {});
    const matches = () => tab.version === version && this.sqlScopeCurrent(tab, scope, Conn);
    const task = (tab.task = { action: "statement-at", beforeDispatch: () => {
      if (task.cancelled || !matches()) throw Error("Cancelled");
    } });
    tab.message = tab.error = "";
    cx.notify();
    cx.spawn(async (cx) => {
      let found;
      try {
        const r = await request({ Action: "statement-at", Conn: { Engine: Conn.Engine }, SQL: scope.text, Caret: scope.start }, task);
        if (task.cancelled) throw Error("Cancelled");
        if (!matches()) {
          // The text is checked by its own pause; only a caret that moved says nothing else.
          if (tab.version === version) tab.message = CARET_MOVED;
          return;
        }
        if (!r.Statement) throw Error("Place the caret inside a supported SQL statement.");
        found = { ...scope, sql: r.Statement };
      } catch (e) {
        if (matches()) tab[e.message === "Cancelled" ? "message" : "error"] = e.message;
      } finally {
        tab.task = null;
        if (found) this.load(tab, cx, "run", found.sql, false, null, null, found);
        else {
          // A pause in typing that came while this ran: check the text it left now.
          const due = tab.recheck && tab.recheck === tab.version;
          tab.recheck = null;
          if (due) this.validate(tab, cx);
          cx.notify();
        }
      }
    });
  }

  // The Run key (Cmd+Enter, Ctrl+Enter on Windows and Linux). It is bound inside the mod's
  // text fields and sent to every copy on screen, so it is this pane's only while its SQL
  // has the keyboard. It does what the Run button does and no more: a write only opens its
  // review, and while a review is open the key does nothing.
  run(cx) {
    const tab = this.current;
    if (!this.active() || !tab?.editor || !tab.typing || tab.task || tab.pending || tab.parameterDraft) return;
    this.load(tab, cx, "run", selection(tab.editor));
  }

  // Keep only the loaded value of the open cell, never a second copy of the page.
  clearCellRead(tab) {
    if (tab.cellRead?.task) cancel(tab.cellRead.task);
    tab.cellRead = null;
  }

  loadCell(tab, cx) {
    if (!this.active() || this.current !== tab || tab.task || !tab.cell || shared("names.hidden") || !this.syncConnection(tab)) return;
    const g = tab.grid;
    const { row, col } = tab.at;
    const value = g.Rows[row][col];
    if (!isDeferredCell(value) || !value.token || tab.cellRead?.task) return;
    const task = {};
    const read = (tab.cellRead = { task });
    const { Conn, Schema, Table } = tab;
    cx.spawn(async (cx) => {
      try {
        const r = await request({ Action: "cell", Conn, Schema, Table, Page: g.page, SortBy: g.sort,
          Filter: g.filter, Rules: g.rules, Columns: g.projection, Row: row, ColumnName: g.Columns[col], RowKey: g.RowKeys?.[row], CellToken: value.token }, task);
        if (tab.cellRead !== read || !this.active() || this.current !== tab || shared("names.hidden") || !this.bindingMatches(tab, Conn)) return;
        if (!isBinaryCell(r.Cell) && typeof r.Cell !== "string") throw Error("Database engine returned no value");
        const text = cellClipboard(r.Cell);
        tab.cell.set_value(text.length > CELL_PREVIEW ? text.slice(0, CELL_PREVIEW) + "\n… (preview; Copy gets the full value)" : inspect(r.Cell));
        read.value = r.Cell;
      } catch (e) {
        if (!task.cancelled) read.error = e.message;
      } finally {
        read.task = null;
        cx.notify();
      }
    });
  }

  // Copy text unchanged and binary values as lossless Base64. A placeholder isn't a value.
  copyCell(tab, cx) {
    const at = tab.at;
    if (!at) return false;
    const value = tab.grid?.Rows[at.row]?.[at.col];
    const original = isDeferredCell(value) ? (!shared("names.hidden") ? tab.cellRead?.value : null) : value;
    if (isDeferredCell(value) && original == null) return false;
    cx.write_to_clipboard(cellClipboard(original));
    return true;
  }

  // Puts the highlight on a cell, the nearest there is. An open strip shows its value.
  // `sight`: also bring its column into view, as the keys need (grid()).
  go(tab, row, col, sight = false) {
    const g = tab.grid;
    if (tab.task || !g?.Rows.length || !g.Columns.length) return false;
    row = Math.max(0, Math.min(g.Rows.length - 1, row));
    col = Math.max(0, Math.min(g.Columns.length - 1, col));
    if (tab.at?.row !== row || tab.at?.col !== col) {
      this.clearCellRead(tab);
      tab.cell?.set_value(inspect(g.Rows[row][col]));
    }
    tab.at = { row, col };
    tab.scroll.scroll_to_item(row);
    if (sight) tab.across.scroll_to_item(2);
    return true;
  }

  // Opens the highlighted cell's value in the strip under the grid, or closes the strip.
  // The highlight stays: it is where the keys go on from.
  strip(tab, open) {
    if (!open) {
      this.clearCellRead(tab);
      tab.cell?.release();
      tab.cell = null;
      return;
    }
    if (tab.cell || !tab.at) return;
    const value = tab.grid.Rows[tab.at.row][tab.at.col];
    tab.cell = EditorState.new({ readonly: true, soft_wrap: true, value: inspect(value), ...code() });
    // The strip takes the grid's last rows: keep the open one in sight.
    tab.scroll.scroll_to_item(tab.at.row);
  }

  // A click on a cell opens its value, or closes the strip when that value is the open one.
  // It also gives the grid the keyboard.
  pick(tab, row, col) {
    if (tab.task || !tab.grid?.Rows[row]) return;
    const same = tab.cell && tab.at?.row === row && tab.at.col === col;
    this.go(tab, row, col);
    this.strip(tab, !same);
    this.keys.focus();
  }

  // The grid's keys, while it has the keyboard: the arrows move the highlight and keep it
  // in sight, Enter or Space opens or closes its value, Escape closes it, and Cmd+C
  // (Ctrl+C on Windows and Linux) copies the original text or lossless Base64.
  key(e, cx) {
    const tab = this.current;
    if (!tab?.grid || tab.task || tab.pending) return;
    const m = e.modifiers ?? {};
    const at = tab.at;
    const step = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] }[e.key];
    if (e.key === "c" && (app()?.platform === "macos" ? m.platform : m.control) && !m.shift && !m.alt) {
      if (!this.copyCell(tab, cx)) return;
    } else if (m.platform || m.control || m.alt || m.shift) return;
    else if (step) {
      // With no highlight yet, the first key lands on the first cell.
      if (!this.go(tab, at ? at.row + step[0] : 0, at ? at.col + step[1] : 0, true)) return;
    } else if (e.key === "enter" || e.key === "space") {
      if (!at) return;
      this.strip(tab, !tab.cell);
    } else if (e.key === "escape" && tab.cell) this.strip(tab, false);
    else return;
    cx.stop_propagation();
    cx.notify();
  }

  // The header stays while the rows scroll down, and goes across with them: both are in one
  // area that scrolls across, and only the rows scroll down inside it. No draw reads a
  // scroll position. The rows' bar is drawn at the pane's edge: their own may be out of sight.
  //
  // Both areas own both axes, though each has room to move along one only. Every scroll
  // area under the pointer gets the same wheel event (no one stops it), and an area that
  // owns one axis takes a movement along the other for its own: rows that own only "down"
  // would go down on a sideways swipe, and the outer area sideways on a plain wheel. An
  // area that owns both keeps the larger movement and drops the other, as one area would.
  grid(tab, g, t, columns, hidden) {
    // Don't reveal the longest value in each column through its width.
    const widths = hidden ? columns.map(() => 132) : g.widths;
    const types = hidden ? g.types.map(privateType) : g.types;
    const data = g.mode === "data";
    const rows = "rows" + tab.n;
    const across = "across" + tab.n;
    const head = types.some(Boolean) || g.keys.length ? 40 : 30;
    // The highlighted cell, where the keys are. Its row is lit too while its value is open.
    const at = tab.at;
    const header = h_flex().h(head).flex_none().bg(t.raised).border_b(1).border_color(t.border);
    columns.forEach((name, j) => {
      const column = g.Columns[j];
      const key = g.keys.includes(column);
      const title = h_flex().gap(4).items_center().child(div().min_w(0).truncate().font_medium().child(name));
      if (data && g.sort?.Column === column)
        title.child(
          svg(ICON(g.sort.Desc ? "sort-down" : "sort-up"))
            .size(10)
            .flex_none()
            .text_color(t.accent),
        );
      if (data && !hidden && g.ColumnKinds?.[j]) title.child(icon("filter-column-" + j, ICON("filter"), "Filter " + column,
        () => this.editRule(tab, g, j), { size: 16, glyph: 11, still: Boolean(tab.task) }));
      const type = h_flex().gap(4).text_size(10.5).text_color(t.dim);
      if (key) type.child(div().flex_none().font_semibold().text_color(t.accent).child("PK"));
      type.child(div().min_w(0).truncate().child(types[j]));
      const cell = v_flex()
        .id("sort" + j)
        .w(widths[j])
        .h_full()
        .flex_none()
        .px(7)
        .justify_center()
        .overflow_hidden()
        .tooltip([name, types[j], key && "primary key"].filter(Boolean).join(" · "))
        .child(g.right[j] ? title.justify_end() : title);
      if (head > 30) cell.child(g.right[j] ? type.justify_end() : type);
      // A heading sorts by its column, and takes the pointer only while it can.
      if (data && !tab.task && g.Sortable?.[j] === true)
        cell
          .cursor_pointer()
          .hover((s) => s.bg(t.hover))
          .active((s) => s.bg(t.selected))
          .on_click((_, cx) => {
            if (tab.task) return;
            tab.SortBy = { Column: column, Desc: g.sort?.Column === column && !g.sort.Desc };
            tab.Page = 0;
            this.load(tab, cx);
          });
      header.child(cell);
    });
    const body = v_flex().id(rows).flex_1().min_h(0).overflow_scroll().track_scroll(tab.scroll);
    g.Rows.forEach((row, i) => {
      const here = at?.row === i;
      const line = h_flex()
        .h(ROW)
        .flex_none()
        .bg(here && tab.cell ? tint(t.accent, "1f") : i % 2 ? t.surface : t.background);
      row.forEach((v, j) => {
        const lit = here && at.col === j;
        const cell = div()
          .id("cell-" + i + "-" + j)
          .w(widths[j])
          .h_full()
          .flex_none()
          .px(7)
          .line_height(ROW + "px")
          .truncate()
          .text_color(!hidden && v == null ? t.dim : t.foreground)
          .hover((s) => s.bg(lit ? tint(t.accent, "59") : t.hover))
          .child(hidden ? privateCell(g.mode, g.Columns[j], v) : g.texts[i][j])
          .on_click((_, cx) => {
            this.pick(tab, i, j);
            cx.notify();
          });
        if (lit) cell.bg(tint(t.accent, "47"));
        line.child(g.right[j] ? cell.text_right() : cell);
      });
      body.child(line);
    });
    // Room past the last column and the last row, where the bars are drawn over the grid.
    const width = widths.reduce((sum, w) => sum + w, BAR);
    body.child(div().h(BAR).flex_none());
    // Where the highlighted column is, for the keys: an area is scrolled from code only to
    // one of its own children, and the columns are not the outer area's.
    const left = at ? widths.slice(0, at.col).reduce((sum, w) => sum + w, 0) : 0;
    return div()
      .id("grid" + tab.n)
      .relative()
      .flex_1()
      .min_h(0)
      .border_t(1)
      .border_color(t.border)
      .text_size(13)
      .track_focus(this.keys)
      .on_key_down((e, cx) => this.key(e, cx))
      .child(
        h_flex()
          .id(across)
          .size_full()
          .overflow_scroll()
          .track_scroll(tab.across)
          // Zero wide, at the start: what a grid with other columns is scrolled back to.
          .child(div().w(0).flex_none())
          .child(v_flex().w(width).min_w_full().h_full().flex_none().child(header).child(body))
          // The third child, drawing nothing, over the highlighted column: go() scrolls to it.
          .child(
            div()
              .absolute()
              .top(0)
              .left(left)
              .w(at ? widths[at.col] : 0)
              .h(1),
          ),
      )
      .child(Scrollbar.horizontal(across).absolute().inset_0())
      .child(Scrollbar.vertical(rows).viewport_from_layout().absolute().top(head).right(0).bottom(0).w(BAR));
  }
}
