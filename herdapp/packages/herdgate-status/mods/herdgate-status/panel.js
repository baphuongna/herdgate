// The panel (props `{ role: "panel" }`): every herdgate worker on this machine in the side panel,
// beside Files, Git and Search, in the grammar they share — a header with the title and the read,
// a row with the filter and the view, the list, and a footer that says what the herd is. A click
// on a row selects it; Enter or a second click opens its report in a pane beside the terminals,
// if the panel can place one. Right-click a row for its report, its trace, or its id.
//
// The panel is as wide as the side panel and no wider, so a row is two lines: the label, its word
// and its age, then what the word cannot hold — the request's phase, a held pane, a result that
// could not be delivered, the model it ran on.
//
// The list is a virtual list (as the Git panel's commit list is): the machine carries hundreds of
// records, and drawing a row for each of them on every frame is what makes a view too slow to
// paint. Its rows carry no handlers — clicks come through the list's own `on_item_click`.
//
// It reads only while it is on screen and Herdr is the active window: the panel starts hidden
// (`hidden: true` on its column in the layout) until the Workers button, the status bar's block or
// the key binding shows it. Its read of every record is shared with the status bar's read of the
// open ones (`gate-cli.js`, `fleet.js`), so the two copies run one CLI between them.
import { div, svg } from "gpui-kit";
import { Scrollbar, VirtualListScrollHandle, v_virtual_list, h_flex, v_flex, InputState } from "gpui-base";
import { checking, run, openOverlay, theme, window as app, nextCommand } from "herdr";
import { CHROME, ICON, empty, finder, icon, mono, segmented, tint } from "./ui.js";
import { mark } from "./icons.js";
import { band, flat, move, sections, summary } from "./shape.js";
import { place } from "./place.js";
import { fleet, latest } from "./gate-cli.js";
import * as fieldKeys from "./fieldkeys.js";

const MOD = "herdgate-status";
export const ROW = 38, HEAD = 24, PAD = 12;
// The figures on the right that line up down the list: the age in the terminals' font. The word
// before it has no fixed width: it is short by construction (`word()`), and truncates after 84.
const WORD_MAX = 84, AGE_W = 36;
// The timer wakes often and reads rarely: whether Herdr is in front and whether half a minute has
// passed are cheap checks, and the first wake with Herdr active again reads at once.
const CHECK = 2_000;
const READ_EVERY = 30_000;   // a read while the panel is on screen and Herdr is the active window
const RETRY = 15_000;        // a failed read is tried again sooner, never on every wake
const VIEWS = [["all", "All"], ["waiting", "Needs you"], ["running", "Working"]];

export default class Panel {
  init(_given, cx) {
    this.workers = null;
    this.why = null;
    this.reading = false;
    this.readAt = null;
    this.seenSeq = 0;   // the shared answer this panel has drawn (gate-cli.js `latest`)
    this.away = false;  // Herdr was not the active window at the last check
    this.view = "all";
    this.fold = new Set(["done", "missed", "closed"]);   // history starts folded, as the agents list keeps it
    this.selected = null;
    this.note = null;
    this.onScreen = null;
    this.scroll = VirtualListScrollHandle.new();
    this.handle = cx.focus_handle();
    this.query = InputState.new({ placeholder: "Filter workers…" });
    this.query.on("change", (_e, cx) => { this.selected = null; cx.notify(); });
    // Enter in the field opens what is selected, or the first row when nothing is: the field's own
    // submit, as go-to's, because a text field keeps Enter for itself and passes nothing on.
    this.query.on("submit", (_e, cx) => this.openSelected(cx));
    fieldKeys.bind(MOD, cx);
    if (checking()) return;
    // The filter's arrows arrive as commands (fieldkeys.js), since a field binds Up and Down for
    // itself and passes nothing on; the list's own keys (arrows, Enter) live in key().
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        if (command === "up" || command === "down") this.walk(command === "up" ? -1 : 1, cx);
      }
    });
    // A panel that starts hidden reads nothing until it is shown (its `render` reads when it comes
    // on screen, or the timer does if the draw never ran while it was away). A window that starts
    // behind another reads nothing until it is in front.
    if (place()?.shown ?? true) {
      if (app()?.active === false) this.away = true;
      else this.read(cx);
    } else this.onScreen = false;
    this.timer = cx.timer.every(CHECK, (cx) => this.tick(cx));
  }

  // Each wake, in order: not on screen → nothing; Herdr not in front → nothing, and the first
  // wake with it active again reads at once; a newer answer another copy read → take it without
  // a CLI; on screen → read at once when it just came on screen, else every READ_EVERY.
  tick(cx) {
    const onScreen = place()?.shown ?? true;
    const came = onScreen && this.onScreen === false;
    this.onScreen = onScreen;
    if (!onScreen) return;
    if (app()?.active === false) { this.away = true; return; }
    const cameBack = this.away;
    this.away = false;
    if (this.take(cx)) return;
    if (came || cameBack) { this.read(cx); return; }
    if (this.reading) return;
    if (Date.now() - (this.readAt ?? 0) >= (this.why ? RETRY : READ_EVERY)) this.read(cx);
  }

  // The latest observation of every record, if a read — this panel's or another copy's — brought a
  // newer one than it has drawn. No CLI runs: the answer is already in the shared fleet.
  take(cx) {
    const answer = latest({ all: true });
    if (!answer || answer.seq === this.seenSeq) return false;
    if (answer.ok) this.draw(answer);
    else {
      this.why = answer.why;
      this.readAt = answer.at;
      this.seenSeq = answer.seq;
    }
    cx.notify();
    return true;
  }

  draw(answer) {
    this.workers = answer.value.workers ?? [];
    this.why = null;
    this.readAt = answer.at;
    this.seenSeq = answer.seq;
  }

  // `all`: the panel groups past work under Done, Missed and Closed, so it reads the records too.
  // The status bar reads only the open ones; a status bar answer therefore never covers this
  // read, while this read covers the status bar's (`gate-cli.js` narrows it with `openOnly`).
  read(cx, force = false) {
    if (this.reading) return;
    this.reading = true;
    cx.spawn(async (cx) => {
      const answer = await fleet({ all: true, force });
      this.reading = false;
      if (answer.ok) this.draw(answer);
      else { this.why = answer.why; this.readAt = Date.now(); }
      cx.notify();
    });
  }

  // The sections the view asks for: the filter narrows by word, the view by band. Folding and
  // the selection are the panel's own, and neither is written anywhere.
  shown(now) {
    let list = this.workers ?? [];
    if (this.view === "waiting") list = list.filter((w) => band(w, now) === "blocked");
    else if (this.view === "running") list = list.filter((w) => band(w, now) === "working");
    return sections(list, { query: this.query.value(), fold: this.fold, now });
  }

  // What the list draws, row by row: a section header, then its workers when it is open. Keys are
  // stable across frames and carry what a click means: `sec:<name>` or `w:<id>`.
  items(now) {
    const out = [];
    for (const s of this.shown(now)) {
      out.push({ key: `sec:${s.name}`, h: HEAD, section: s });
      if (s.open) for (const r of s.rows) out.push({ key: `w:${r.id}`, h: ROW, row: r });
    }
    return out;
  }

  // A click from the virtual list: a section header folds, a row selects and a second click opens.
  click(key, cx) {
    if (key.startsWith("sec:")) {
      this.toggle(key.slice(4));
      cx.notify();
      return;
    }
    const id = key.slice(2);
    this.handle.focus();
    if (this.selected === id) this.openId(id, cx);
    else { this.selected = id; cx.notify(); }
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
    await this.runInPane(row, "report", cx);
  }

  // The trace, likewise: the CLI's own timeline, in a pane.
  async trace(row, cx) {
    await this.runInPane(row, "trace", cx);
  }

  async runInPane(row, sub, cx) {
    if (!row?.worker) return;
    if (!this.readable(row)) {
      const why = sub === "report" ? "its pane never opened, so there is no request to read" : "its pane never opened, so there is no conversation to trace";
      return this.say(row, cx, why);
    }
    const { command } = await import("./gate-cli.js");
    const argv = await command(sub, row.worker.id);
    if (argv) run("terminal.open", { argv, place: "right" });
    cx.notify();
  }

  openId(id, cx) {
    const row = flat(this.shown(Date.now())).find((r) => r.id === id);
    if (row) this.open(row, cx);
  }

  // Why a row cannot be opened, said in the footer rather than as a pane that fails. It clears
  // itself, so the next read is not read under an old warning.
  say(row, cx, why) {
    this.note = { id: row.id, why };
    cx.notify();
    cx.timer.after(4_000, (cx2) => { if (this.note?.id === row.id) { this.note = null; cx2.notify(); } });
  }

  // The right-click menu (menu.js), opened as Herdr's own popups are, by the panel's mod itself.
  menu(id) {
    const row = flat(this.shown(Date.now())).find((r) => r.id === id);
    if (!row) return;
    this.selected = id;
    openOverlay({ mod: MOD, kind: "popup", width: 236, height: 150, props: { menu: { id, label: row.label, readable: this.readable(row) } } });
  }

  // Arrow keys and Enter for the list, from the panel root while the list has the keyboard.
  key(e, cx) {
    if (!this.handle.is_focused()) return;
    const list = flat(this.shown(Date.now()));
    if (e.key === "down" || e.key === "up") {
      const target = move(list, this.selected, e.key === "down" ? 1 : -1);
      if (target) this.select(target.id);
    } else if (e.key === "enter") {
      this.openSelected(cx);
    } else return;
    cx.stop_propagation();
    cx.notify();
  }

  select(id) {
    this.selected = id;
    const at = this.lastKeys?.indexOf(`w:${id}`) ?? -1;
    if (at >= 0) this.scroll.scroll_to_item(at);
  }

  // One step down the list, and the keyboard stays in the filter: the arrows are for reading the
  // list while it is being narrowed, so typing may go on after them.
  walk(step, cx) {
    const target = move(flat(this.shown(Date.now())), this.selected, step);
    if (target) this.select(target.id);
    cx.notify();
  }

  // ---- the parts ----------------------------------------------------------

  head(t, cx) {
    const at = this.readAt;
    const when = at ? `${Math.max(0, Math.round((Date.now() - at) / 1000))}s ago` : "…";
    const count = this.workers === null ? "reading…" : summary(this.workers).words;
    return v_flex().flex_none().border_b(1).border_color(t.border)
      .child(h_flex().id("hg-head").h(38).px(PAD).gap(6).items_center()
        .child(svg(ICON("herdgate")).size(15).flex_none().text_color(t.muted))
        .child(div().flex_none().font_medium().child("Workers"))
        .child(div().flex_shrink(1).min_w(0).truncate().text_size(11.5).text_color(this.why ? t.blocked : t.dim)
          .child(this.why ? (this.workers?.length ? "last known" : "unavailable") : count))
        .child(div().flex_none().font_family(mono()).text_size(11).text_color(t.dim).child(this.why ? "" : when))
        .child(icon("hg-refresh", ICON("refresh"), "Read herdgate again", (cx) => this.read(cx, true), { glyph: 13 })))
      .child(h_flex().h(32).px(PAD).pb(6).gap(8).items_center()
        .child(this.bind(finder("hg-find", this.query), cx))
        .child(segmented("hg-views", VIEWS, this.view, (v) => { this.view = v; })));
  }

  // A section header: what it is, how many, and its fold arrow. A click folds it.
  section(t, s) {
    return h_flex().h(HEAD).flex_none().px(8).gap(6).items_center().rounded(6)
      .text_size(11).text_color(t.muted)
      .child(svg(CHROME(s.open ? "chevron-down" : "chevron-right")).size(11).flex_none().text_color(t.dim))
      .child(div().flex_none().font_medium().child(s.label.toUpperCase()))
      .child(div().flex_none().text_color(t.dim).child(String(s.total)))
      .child(div().flex_1());
  }

  // What the second line says: the request's phase; the facts the word cannot hold — a held pane,
  // a result that could not be delivered, a checkout kept with work in it — in the CLI's own
  // words; and the model it ran on when the CLI named one. The model's provider is dropped.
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

  // A row, drawn inside the virtual list's renderer: no handlers, no state, no `cx.notify()`. The
  // click comes through the list's `on_item_click`, the hover is the theme's own.
  row(t, r, selected) {
    const ink = r.band === "blocked" ? t.blocked : t.muted;
    return h_flex().w_full().min_w(0).overflow_hidden().h(ROW).pl(8).pr(8).py(4).gap(7).items_center().rounded(6).cursor_pointer()
      .when(selected, (e) => e.bg(t.selected))
      .child(h_flex().w(14).flex_none().justify_center().child(mark(r.band, t, 12)))
      .child(div().flex_1().min_w(0)
        .child(h_flex().gap(6).items_center()
          .child(div().flex_1().min_w(0).truncate().font_medium().child(r.label))
          // A word takes the theme's ink only when it needs a person: a list where every row is
          // colored says nothing. The same rule as the status bar's own colors.
          .child(div().max_w(WORD_MAX).flex_none().truncate().text_size(11.5).text_color(ink).child(r.word))
          .child(div().w(AGE_W).flex_none().text_right().truncate().font_family(mono()).text_size(11.5).text_color(t.muted).child(r.age)))
        .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(this.said(r))));
  }

  list(t, cx) {
    const now = Date.now();
    const items = this.items(now);
    this.lastKeys = items.map((i) => i.key);
    if (!items.length) {
      const all = (this.workers ?? []).length;
      return v_flex().id("hg-list").flex_1().min_h(0).px(6).py(6).child(empty(
        all ? "Nothing matches" : this.why ? "Workers unavailable" : this.workers === null ? "Reading workers…" : "No workers yet",
        all ? ["No worker is in this view, or the filter leaves none.", "Clear the filter or choose All."]
          : this.why ? ["Check herdgate doctor --tui, then refresh."]
          : this.workers === null ? ["Checking the local Herdr TUI session."]
          : ["Start a worker from a parent agent in Herdr TUI.", "See herdgate agents help basic."],
        { start: true },
      ));
    }
    return v_flex().id("hg-list").relative().flex_1().min_h(0).px(6).py(6)
      .child(v_flex().flex_1().min_h(0).relative()
        .child(v_virtual_list("hg-rows", items.length, items.map((i) => i.h),
          (i) => items[i].key,
          (range) => {
            const out = [];
            for (let i = range.start; i < Math.min(items.length, range.end); i++) {
              const it = items[i];
              out.push(it.section ? this.section(t, it.section) : this.row(t, it.row, this.selected === it.row.id));
            }
            return out;
          })
          .track_scroll(this.scroll).size_full()
          .on_item_click((key, cx2) => this.click(key, cx2))
          .on_item_secondary_click((key) => { if (key.startsWith("w:")) this.menu(key.slice(2)); }))
        .child(Scrollbar.vertical("hg-rows").viewport_from_layout().absolute().inset_0()));
  }

  // What the bottom says: what the herd is, and the keys that work here.
  foot(t) {
    return h_flex().id("hg-foot").flex_none().h(28).px(PAD).gap(12).items_center()
      .border_t(1).border_color(t.border).text_size(11).text_color(t.dim)
      .child(div().flex_1().min_w(0).truncate().text_color(this.why || this.note ? t.blocked : t.muted)
        .child(this.why ? "Refresh to retry" : (this.note ? `${this.note.id.slice(0, 8)}: ${this.note.why}` : "Right-click a row for its report, trace and id")))
      .child(div().flex_none().child("↑↓  Move"))
      .child(div().flex_none().child("↵  Report"));
  }

  // In the filter, Escape empties it, and with nothing in it gives the keyboard back to the list.
  // The arrows and Enter are read from the root and from the field both, because a text field
  // binds Up and Down for itself and passes nothing on.
  bind(el, cx) {
    return el.on_key_down((e, cx2) => {
      if (e.key === "escape") {
        if (this.query.value()) this.query.set_value("");
        else this.handle.focus();
        cx2.stop_propagation();
        cx2.notify();
        return;
      }
      if (e.key === "up" || e.key === "down" || e.key === "enter") this.key(e, cx2);
    });
  }

  render(cx) {
    fieldKeys.watch(MOD, cx);
    const t = theme();
    // On screen or not: a panel nobody can see is not read, and is read at once when it comes back
    // (while Herdr is the active window; otherwise the first active wake in `tick` reads).
    const onScreen = place()?.shown ?? true;
    if (onScreen && this.onScreen === false) {
      if (app()?.active === false) this.away = true;
      else this.read(cx);
    }
    this.onScreen = onScreen;
    if (!onScreen) return div().id(MOD).size_full();
    if (this.selected) {
      const list = flat(this.shown(Date.now()));
      if (!list.some((r) => !r.header && r.id === this.selected)) this.selected = null;
    }
    return this.bind(v_flex().id(MOD).size_full().min_h(0).overflow_hidden().track_focus(this.handle), cx)
      .text_color(t.foreground).text_size(12.5)
      .child(this.head(t, cx))
      .when(Boolean(this.why), (e) => e.child(h_flex().px(PAD).py(5).gap(8).items_center()
        .bg(tint(t.blocked, "22"))
        .child(div().flex_1().min_w(0).text_size(11.5).text_color(t.foreground)
          .child((this.workers?.length ? "Showing last known workers: " : "") + (this.why ?? "")))))
      .child(this.list(t, cx))
      .child(this.foot(t));
  }
}
