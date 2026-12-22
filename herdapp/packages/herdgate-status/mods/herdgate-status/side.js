// The sidebar widget (props `{ role: "side" }`): what is waiting, drawn as Agent Usage draws its
// limits. A click anywhere on it opens the dialog.
//
// It runs no collection of its own beyond one light read of the CLI every TICK, and only while
// Herdr is the active app: the panel it opens reads again when it opens, and a sidebar that
// polls a sleeping publisher every second would cost the person battery for nothing.
//
// Two shapes, by the sidebar's width, exactly as agent-usage's glance: a card with a name column,
// a meter bar and the count, and below 160 px a rail of glyphs and figures.
import { div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { layout, theme, checking, run, window as app } from "herdr";
import { CHROME, ICON, mono, track } from "./ui.js";
import { mark } from "./icons.js";
import { summary, meter, level } from "./shape.js";

// The card is 62 px in the layout, as Agent Usage's widget starts, and grows to 84 for a third
// row and by 20 px a row after that: `heightFor` is Agent Usage's own, so the two cards in a
// sidebar change size together. A block that the layout keeps small scrolls instead of drawing
// past its edge (a block draws into the room the layout gives it).
const SIDE_ID = "herdgate-side", SIDE_H = 62, SIDE_H3 = 84, MAX_ROWS = 6;
const heightFor = (rows) => rows < 3 ? SIDE_H : SIDE_H3 + (Math.min(MAX_ROWS, rows) - 3) * 20;

export default class Side {
  init(_given, cx) {
    this.workers = null;      // the last read, or null before the first
    this.why = null;          // why the last read failed, when it did
    this.reading = false;
    this.hover = null;
    this.rowCount = -1;   // how many rows the card was last fitted to
    if (checking()) return;
    this.start(cx);
  }

  start(cx) {
    this.read(cx);
    this.timer = cx.timer.every(10_000, (cx) => {
      // A hidden window keeps its timers; a read nobody can see is a read wasted.
      if (app()?.visible === false) return;
      this.read(cx);
    });
  }

  read(cx) {
    if (this.reading) return;
    this.reading = true;
    cx.spawn(async (cx) => {
      const { agents } = await import("./gate-cli.js");
      const answer = await agents("ls");
      this.reading = false;
      this.why = answer.ok ? null : answer.why;
      this.workers = answer.ok ? answer.value.workers ?? [] : this.workers;
      cx.notify();
    });
  }

  open() { run("mod.open", { name: "herdgate-status" }); }

  // The block's height follows its rows, once per change of how many there are: the same call
  // and the same figures Agent Usage makes, so a sidebar with both cards is 62 px for two rows
  // or 84 for three whichever widget asks first. Only the two presets are resized: a height the
  // person dragged themselves is theirs, and the rows scroll in it. Never from render(), where a
  // resize would ask for another draw and loop.
  fitBlock(rows) {
    const px = find(layout(), SIDE_ID)?.size?.px;
    const want = heightFor(rows);
    if (px == null || px === want) return;
    if (px !== SIDE_H && px !== SIDE_H3) return;
    try { run("layout.resize", { id: SIDE_ID, px: want }); } catch {}
  }

  // Whether the rows outgrow the card: too many for the tallest preset, or a block the person
  // has sized by hand that is shorter than this many rows need.
  scrollRows(rows, tree = layout()) {
    return rows.length > MAX_ROWS || (find(tree, SIDE_ID)?.size?.px ?? Infinity) < heightFor(rows.length);
  }

  tip(row) {
    const s = summary(this.workers);
    return `${row.label} · ${row.count} of ${s.total} · ${s.words}`;
  }

  refreshButton(t) {
    const b = div().id("hg-side-refresh").size(18).flex_none().flex().items_center().justify_center().rounded(4).text_color(t.muted)
      .on_click((_e, cx) => { cx.stop_propagation(); if (!this.reading) this.read(cx); });
    if (this.reading) return b.tooltip("Reading herdgate").child(svg(CHROME("spinner")).size(12).spin(900));
    return b.cursor_pointer().hover((st) => st.bg(t.hover).text_color(t.foreground))
      .tooltip("Read herdgate again").child(svg(CHROME("refresh")).size(12));
  }

  render(cx) {
    const rows = meter(this.workers ?? []);
    const t = theme(), width = sidebarWidth(layout());
    if (this.rowCount !== rows.length && !checking()) {
      this.rowCount = rows.length;
      cx.spawn(async (cx) => { await cx.sleep(0); this.fitBlock(this.rowCount); });
    }
    return width < 160
      ? v_flex().size_full().items_center().pb(2).child(this.rail(t, rows)).child(this.refreshButton(t))
      : this.side(t, rows, width);
  }

  side(t, rows, width) {
    const el = v_flex().id(SIDE_ID).size_full().px(16).justify_center().gap(4).cursor_pointer()
      .overflow_hidden().hover((st) => st.bg(t.hover)).on_click(() => this.open());
    if (!rows.length) {
      const why = this.why;
      return el.child(h_flex().items_center()
        .child(v_flex().flex_1().min_w(0).gap(1)
          .child(div().text_size(11.5).text_color(t.muted).child(why ? "herdgate unreachable" : "No workers yet"))
          .when(Boolean(why), (d) => d.child(div().min_w(0).truncate().text_size(10.5).text_color(t.dim).child(why))))
        .child(this.refreshButton(t)));
    }
    const s = summary(this.workers);
    // One row per section that has workers: a glyph, its name, a meter and the count. The count
    // column is a fixed 32 px so the bars of two rows end together, as Agent Usage's do. The rows
    // get the room left under the card's own px, so a block never draws past its edge.
    const monoFont = mono();
    // The rows scroll once they outgrow the card: the block keeps the size the layout gives it,
    // and nothing is drawn past its bottom edge.
    const list = this.scrollRows(rows)
      ? v_flex().id("hg-side-scroll").flex_1().min_h(0).gap(5).overflow_y_scroll()
      : v_flex().id("hg-side-rows").flex_none().gap(5);
    for (const row of rows) {
      const r = h_flex().h(13).flex_none().gap(width < 210 ? 6 : 10).items_center()
        .on_hover((over, cx) => {
          if (!over && this.hover !== row.id) return;
          this.hover = over ? row.id : null;
          cx.notify();
        })
        .tooltip(this.tip(row));
      r.child(h_flex().w(width < 210 ? 62 : 74).flex_none().gap(6).items_center()
        .child(mark(row.id, t, 12))
        .child(div().min_w(0).truncate().text_size(11.5).text_color(t.muted).child(row.label)))
        .child(div().flex_1().min_w(0).child(track(row.pct, level(row.id, t), 4)))
        .child(div().w(32).flex_none().text_right().font_family(monoFont).text_size(12).font_semibold()
          .text_color(row.id === "blocked" ? t.blocked : t.foreground).child(String(row.count)));
      list.child(r);
    }
    el.child(list);
    // The footer: what the whole herd is, then the way to read it again.
    // The card's line is the live part of the herd (`live`): four counts would be cut off at the
    // card's width, and the dialog, which has the room, draws them all.
    const footer = h_flex().id("hg-side-foot").gap(6).items_center().text_size(11.5);
    footer.child(div().flex_1().min_w(0).truncate().text_color(this.hover ? t.muted : t.dim)
      .child(this.hover ? rows.find((x) => x.id === this.hover)?.label ?? s.live : s.live));
    return el.child(footer.child(this.refreshButton(t)));
  }

  // The rail, for a sidebar narrower than 160 px: a glyph and its figure, one above the other,
  // each with a 2 px bar, as Agent Usage's narrow shape.
  rail(t, rows) {
    const el = v_flex().id("hg-side-rail").flex_1().min_h(0).w_full().items_center().gap(2).cursor_pointer()
      .hover((st) => st.bg(t.hover)).on_click(() => this.open());
    if (this.scrollRows(rows)) el.overflow_y_scroll();
    else el.justify_center();
    if (!rows.length) {
      return el.tooltip(this.why ?? "No workers yet").child(div().text_size(11.5).text_color(t.dim).child("—"));
    }
    for (const row of rows) {
      el.child(v_flex().id(`hg-rail-${row.id}`).flex_none().items_center().tooltip(this.tip(row))
        .child(h_flex().gap(2).items_center().h(14)
          .child(mark(row.id, t, 10))
          .child(div().font_family(mono()).text_size(10.5).font_semibold()
            .text_color(level(row.id, t)).child(String(row.count))))
        .child(div().w(28).child(track(row.pct, level(row.id, t), 2))));
    }
    return el;
  }
}

// The block whose id is `id`, in the shown layout.
function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// How wide the sidebar is: the rail is for one narrower than 160 px, as in Agent Usage.
function sidebarWidth(tree) {
  return find(tree, "sidebar")?.size?.px ?? Infinity;
}
