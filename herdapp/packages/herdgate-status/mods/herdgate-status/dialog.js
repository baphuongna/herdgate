// The dialog: every herdgate worker on this machine, grouped as the sections of the panel beside
// it are, with the report or the trace of the one selected. A click on a row selects it; Enter or
// a click on its name opens its report beside the terminals, if the panel can place a pane.
//
// The layout follows the Git panel's: a 42 px header with the title and the read, a 32 px row
// with the filter and the view, the list, and above the list the one line that says what is
// happening. Nothing here polls faster than the person can read.
import { div, svg } from "gpui-kit";
import { ScrollHandle, h_flex, v_flex, InputState } from "gpui-base";
import { closeOverlay, checking, props, run, theme, window as app, keys, nextCommand } from "herdr";
import { CHROME, ICON, empty, finder, icon, mono, segmented, tint } from "./ui.js";
import { mark } from "./icons.js";
import { band, flat, move, sections, summary } from "./shape.js";
import * as fieldKeys from "./fieldkeys.js";

const MOD = "herdgate-status";
const ROW = 26, HEAD = 24, PAD = 14;
// The columns whose words line up down the list: the label, and the two figures on the right. The
// middle column has no fixed width: it holds the request's phase, what holds the row open, and the
// model it ran on. `WORD_W` fits the longest call (`worktree kept`).
const LABEL_W = 170, WORD_W = 82, AGE_W = 34;
// The list's own bound, as go-to bounds its destinations: the dialog is as tall as what it holds.
const LIST_MAX = 452;
const READ_EVERY = 4_000;
const VIEWS = [["all", "All"], ["waiting", "Needs you"], ["running", "Working"]];

export default class Dialog {
  init(given, cx) {
    this.overlay = given?.overlay ?? props()?.overlay ?? null;   // kept: after an await, props() may answer for another copy
    this.workers = null;
    this.why = null;
    this.reading = false;
    this.readAt = null;
    this.view = "all";
    this.fold = new Set();
    this.selected = null;
    this.hot = null;
    this.note = null;
    this.scroll = ScrollHandle.new();
    this.handle = cx.focus_handle();
    this.query = InputState.new({ placeholder: "Filter workers…" });
    this.query.on("change", (_e, cx) => { this.selected = null; this.scroll.scroll_to_item(0); cx.notify(); });
    // Enter in the field opens what is selected, or the first row when nothing is: the field's own
    // submit, as go-to's, because a text field keeps Enter for itself and passes nothing on.
    this.query.on("submit", (_e, cx) => this.openSelected(cx));
    fieldKeys.bind(MOD, cx);
    if (checking()) return;
    // The filter takes the keyboard, as go-to's field does; a second focus after the first draw
    // catches the frame that had no field yet. Escape gives the list the keyboard, and the list's
    // own keys (arrows, Enter) live in key(). A field binds Up and Down for itself and passes
    // nothing on, so the arrows arrive as commands (fieldkeys.js) rather than as key events.
    this.query.focus();
    cx.timer.after(120, () => this.query.focus());
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        if (command === "up" || command === "down") {
          this.walk(command === "up" ? -1 : 1, cx);
        }
      }
    });
    this.read(cx);
    this.timer = cx.timer.every(READ_EVERY, (cx) => {
      if (app()?.visible === false) return;
      this.read(cx);
    });
  }

  read(cx) {
    if (this.reading) return;
    this.reading = true;
    cx.spawn(async (cx) => {
      const { agents } = await import("./gate-cli.js");
      // `-a`: the dialog groups past work under Done and Closed, so it reads the records too. The
      // card and the status bar do not — they are about what is live — so they read the open ones.
      const answer = await agents("ls", null, ["-a"]);
      this.reading = false;
      if (answer.ok) {
        this.workers = answer.value.workers ?? [];
        this.why = null;
        this.readAt = Date.now();
      } else {
        this.why = answer.why;
      }
      cx.notify();
    });
  }

  // The sections the view asks for: the filter narrows by word, the view by band. Folding and
  // the selection are the dialog's own, and neither is written anywhere.
  shown(now) {
    let list = this.workers ?? [];
    if (this.view === "waiting") list = list.filter((w) => band(w) === "blocked");
    else if (this.view === "running") list = list.filter((w) => band(w) === "working");
    return sections(list, { query: this.query.value(), fold: this.fold, now });
  }

  pick(row, cx) {
    if (!row || row.header) {
      if (row?.header) { this.toggle(row.name); cx.notify(); }
      return;
    }
    // A click selects; a selected row opens its report, as the Git panel's rows do.
    if (this.selected === row.id) this.open(row, cx);
    else { this.selected = row.id; cx.notify(); }
  }

  toggle(name) {
    if (this.fold.has(name)) this.fold.delete(name);
    else this.fold.add(name);
  }

  // What Enter opens: the selected row, or the first one the view shows. A worker with no request — a
  // pane that never opened, or one that never had a turn — has no report to open, and the panel says
  // so instead of starting a program that will refuse (the CLI's own "Use the full worker and request
  // IDs" line, which is a usage message, not an answer).
  openSelected(cx) {
    const list = flat(this.shown(Date.now())).filter((r) => !r.header);
    if (!list.length) return;
    const row = list.find((r) => r.id === this.selected) ?? list[0];
    this.selected = row.id;
    this.open(row, cx);
  }

  // Whether this worker has a request for `report` and `trace` to read. `request.id` is what the CLI
  // addresses: without one there is no report on record and no Pi conversation to trace.
  readable(row) {
    return Boolean(row?.worker?.request?.id);
  }

  // The report is the CLI's own text: this panel runs it in a terminal beside the list, rather
  // than drawing a transcript it would have to parse and could get wrong. The program is the one
  // gate-cli.js found for its reads, by path: a fresh terminal's PATH is not this process's.
  async open(row, cx) {
    if (!row?.worker) return;
    if (!this.readable(row)) return this.say(row, cx, "its pane never opened, so there is no request to read");
    const { command } = await import("./gate-cli.js");
    const argv = await command("report", row.worker.id);
    if (argv) run("terminal.open", { argv, place: "right" });
    cx.notify();
  }

  // The trace, likewise: the CLI's own timeline, in a pane.
  async trace(row, cx) {
    if (!row?.worker) return;
    if (!this.readable(row)) return this.say(row, cx, "its pane never opened, so there is no conversation to trace");
    const { command } = await import("./gate-cli.js");
    const argv = await command("trace", row.worker.id);
    if (argv) run("terminal.open", { argv, place: "right" });
    cx.notify();
  }

  // Why a row cannot be opened, said in the dialog's own line rather than as a pane that fails. It
  // clears itself, so the next read is not read under an old warning.
  say(row, cx, why) {
    this.note = { id: row.id, why };
    cx.notify();
    cx.timer.after(4_000, (cx2) => { if (this.note?.id === row.id) { this.note = null; cx2.notify(); } });
  }

  // Arrow keys and Enter for the list: from the dialog root while the list has the keyboard, and
  // from the field as a command, since a field does not pass its own arrows on.
  key(e, cx) {
    if (!this.handle.is_focused()) return;
    const list = flat(this.shown(Date.now()));
    if (e.key === "down" || e.key === "up") {
      const target = move(list, this.selected, e.key === "down" ? 1 : -1);
      if (target) this.selected = target.id;
    } else if (e.key === "enter") {
      this.openSelected(cx);
    } else if (e.key === "escape") {
      closeOverlay(this.overlay);
    } else return;
    cx.stop_propagation();
    cx.notify();
  }

  // One step down the list, and the keyboard stays in the filter: the arrows are for reading the
  // list while it is being narrowed, so typing may go on after them.
  walk(step, cx) {
    const target = move(flat(this.shown(Date.now())), this.selected, step);
    if (target) this.selected = target.id;
    cx.notify();
  }

  // ---- the parts ----------------------------------------------------------

  head(t, cx) {
    const at = this.readAt;
    const when = at ? `${Math.max(0, Math.round((Date.now() - at) / 1000))}s ago` : "…";
    return v_flex().flex_none().border_b(1).border_color(t.border)
      .child(h_flex().id("hg-head").h(42).px(PAD).gap(6).items_center()
        .child(svg(ICON("herdgate")).size(15).flex_none().text_color(t.muted))
        .child(div().font_medium().child("Herdgate"))
        .child(div().flex_shrink(1).min_w(0).truncate().text_size(11.5).text_color(t.dim)
          .child(this.why ? "unreachable" : this.workers === null ? "reading…" : `${(this.workers ?? []).length} worker${(this.workers ?? []).length === 1 ? "" : "s"}`))
        .child(div().flex_1())
        .child(div().flex_none().font_family(mono()).text_size(11).text_color(t.dim).child(this.why ? "" : when))
        .child(div().flex_1())
        .child(icon("hg-refresh", ICON("refresh"), "Read herdgate again", (cx) => this.read(cx), { glyph: 13 })))
      .child(h_flex().h(32).px(PAD).pb(6).gap(8).items_center()
        .child(this.bind(finder("hg-find", this.query), cx))
        .child(segmented("hg-views", VIEWS, this.view, (v) => { this.view = v; })));
  }

  // A section header: what it is, how many, and its fold arrow. A click folds it.
  section(t, s) {
    return h_flex().id(`hg-sec-${s.name}`).h(HEAD).flex_none().px(8).gap(6).items_center().rounded(6)
      .text_size(11).text_color(t.muted).cursor_pointer()
      .hover((x) => x.text_color(t.foreground))
      .on_click((_e, cx) => { this.toggle(s.name); cx.notify(); })
      .child(svg(CHROME(s.open ? "chevron-down" : "chevron-right")).size(11).flex_none().text_color(t.dim))
      .child(div().flex_none().font_medium().child(s.label.toUpperCase()))
      .child(div().flex_none().text_color(t.dim).child(String(s.total)))
      .child(div().flex_1());
  }

  // What the middle column says: the request's phase; the facts the word column cannot hold — a
  // held pane, a result that could not be delivered, a checkout kept with work in it — in the
  // CLI's own words; and the model it ran on when the CLI named one (`sessionModel`, read off the
  // worker's own Pi session — the model it is really on, not the profile it was launched with).
  // The model's provider is dropped: the column is 300 px.
  said(r) {
    const bits = [
      r.request,
      r.held ? "held" : "",
      r.waiting ? `return pending (${r.waiting === "parent_session" ? "parent session" : "parent gone"})` : "",
      r.kept ? `worktree kept${r.keptReason ? ` (${r.keptReason})` : ""}` : "",
      r.model ? String(r.model).split("/").pop() : "",
    ].filter(Boolean);
    return bits.join(" · ");
  }

  row(t, r, selected, hot) {
    return h_flex().id(`hg-w-${r.id}`).flex_none().w_full().min_w(0).overflow_hidden().h(ROW)
      .pl(8).pr(hot ? 2 : 8).gap(7).items_center().rounded(6).cursor_pointer()
      .when(selected, (e) => e.bg(t.selected)).hover((s) => s.bg(selected ? t.selected : t.hover))
      .on_click((_e, cx) => this.pick(r, cx))
      .on_hover((on, cx) => {
        if (!on && this.hot !== r.id) return;
        this.hot = on ? r.id : null;
        cx.notify();
      })
      .child(h_flex().w(14).flex_none().justify_center().child(mark(r.band, t, 12)))
      .child(div().w(LABEL_W).flex_none().min_w(0).truncate().font_medium().child(r.label))
      .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(this.said(r)))
      // A word takes the theme's ink only when it needs a person: a list where every row is
      // colored says nothing. The same rule as the status bar's own colors.
      .child(div().w(WORD_W).flex_none().text_right().truncate().text_size(11.5)
        .text_color(r.band === "blocked" ? t.blocked : t.muted).child(r.word))
      .child(div().w(AGE_W).flex_none().text_right().truncate().font_family(mono()).text_size(11.5).text_color(t.muted).child(r.age))
      .children(hot ? [
        icon(`hg-w-${r.id}-report`, CHROME("file-text"), "Read its report in a pane beside the terminals",
          (cx) => this.open(r, cx), { size: 22, glyph: 12 }),
        icon(`hg-w-${r.id}-trace`, CHROME("layers"), "Its trace, in a pane",
          (cx) => this.trace(r, cx), { size: 22, glyph: 12 }),
      ] : []);
  }

  list(t, now) {
    const secs = this.shown(now);
    const rows = flat(secs);
    const most = LIST_MAX;
    const el = v_flex().id("hg-list").min_h(0).px(6).pb(6).gap(1)
      .h(Math.min(rows.reduce((sum, r) => sum + (r.header ? HEAD : ROW), 0) + 8, most))
      .overflow_y_scrollbar().track_scroll(this.scroll);
    if (!rows.length) {
      const all = (this.workers ?? []).length;
      return el.child(empty(
        all ? "Nothing matches" : "No workers yet",
        all
          ? ["No worker is in this view, or the filter leaves none.", "Clear the filter or choose All."]
          : ["herdgate agents on this machine has started no worker.",
             "Start one from a parent pane: herdgate agents advisor, committee or handoff."],
        { start: true },
      ));
    }
    for (const s of secs) {
      el.child(this.section(t, s));
      if (!s.open) continue;
      for (const r of s.rows) el.child(this.row(t, r, this.selected === r.id, this.hot === r.id));
    }
    return el;
  }

  // What the bottom of the dialog says: what the herd is, and the keys that work here.
  foot(t) {
    const s = summary(this.workers);
    const key = (action) => {
      const found = keys().find((b) => b.section === "global" && b.action === action);
      return found?.keys ?? null;
    };
    return h_flex().id("hg-foot").flex_none().h(28).px(PAD).gap(16).items_center()
      .border_t(1).border_color(t.border).text_size(11).text_color(t.dim)
      .child(div().flex_1().min_w(0).truncate().text_color(this.why || this.note ? t.blocked : t.muted)
        .child(this.why ?? (this.note ? `${this.note.id.slice(0, 8)}: ${this.note.why}` : s.words)))
      .child(div().flex_none().child("↑↓  Move"))
      .child(div().flex_none().child("↵  Report"))
      .when(Boolean(key("mod.open:herdgate-status")), (e) =>
        e.child(div().flex_none().text_color(t.muted).child(key("mod.open:herdgate-status"))));
  }

  // Arrow keys and Enter, wherever the keyboard is: the root of the dialog and its field both
  // listen, because a text field binds Up and Down for itself and passes nothing on.
  bind(el, cx) {
    return el.on_key_down((e, cx2) => {
      if (e.key === "escape") {
        if (this.query.value()) this.query.set_value("");
        else if (!this.handle.is_focused()) this.handle.focus();
        else closeOverlay(this.overlay);
        cx2.stop_propagation();
        cx2.notify();
        return;
      }
      if (e.key === "up" || e.key === "down" || e.key === "enter") this.key(e, cx2);
    });
  }

  render(cx) {
    fieldKeys.watch(MOD, cx);
    const t = theme(), now = Date.now();
    if (this.selected) {
      const list = flat(this.shown(now));
      const at = list.findIndex((r) => !r.header && r.id === this.selected);
      if (at < 0) this.selected = null;
    }
    return this.bind(v_flex().id(MOD).track_focus(this.handle), cx)
      .w_full().min_h(0).bg(t.popover).text_color(t.foreground).text_size(13)
      .child(this.head(t, cx))
      .when(Boolean(this.why), (e) => e.child(h_flex().px(PAD).py(5).gap(8).items_center()
        .bg(tint(t.blocked, "22"))
        .child(div().flex_1().min_w(0).text_size(11.5).text_color(t.foreground)
          .child("herdgate could not be read here: " + (this.why ?? "")))))
      .child(this.list(t, now))
      .child(this.foot(t));
  }
}
