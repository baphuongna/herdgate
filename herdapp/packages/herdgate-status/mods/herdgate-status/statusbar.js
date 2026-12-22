// The 28 px block in the layout's status row, beside Back and Forward: one glyph and the count of
// what needs a person. A click opens the dialog, as Quick Actions' block opens its list.
//
// It reads nothing of its own: the count comes from the same command the widget and the dialog
// read, on the same slow timer, and a failed read keeps the last count instead of showing a zero
// that would be a lie.
import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { checking, run, theme, window as app } from "herdr";
import { ICON } from "./ui.js";
import { summary } from "./shape.js";

const TICK = 15_000;

export default class StatusBar {
  init(_given, cx) {
    this.workers = null;
    this.why = null;
    this.reading = false;
    if (checking()) return;
    this.read(cx);
    this.timer = cx.timer.every(TICK, (cx) => {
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
      if (answer.ok) { this.workers = answer.value.workers ?? []; this.why = null; }
      else this.why = answer.why;
      cx.notify();
    });
  }

  note() {
    if (this.why) return `herdgate unreachable: ${this.why}`;
    const s = summary(this.workers);
    return this.workers ? `herdgate · ${s.words}` : "herdgate: reading…";
  }

  render() {
    const t = theme(), s = summary(this.workers);
    // An unreachable CLI is not "needs you": it takes the dim ink, and its reason is the tooltip.
    // Only a worker that needs a person paints the block, as the agents list paints its own.
    const ink = this.why ? t.dim : s.waiting ? t.blocked : s.working ? t.working : t.dim;
    return h_flex().id("hg-status").size_full().items_center().justify_center().gap(3).bg(t.chrome)
      .child(div().id("hg-open").h(22).px(5).flex().items_center().justify_center().rounded(5).cursor_pointer()
        .text_color(ink)
        .hover((x) => x.bg(t.hover).text_color(t.foreground))
        .tooltip(this.note())
        .on_click(() => run("mod.open", { name: "herdgate-status" }))
        .child(svg(ICON("herdgate")).size(13).flex_none())
        .when(Boolean(s.waiting), (e) => e.child(div().flex_none().text_size(11).font_semibold().child(String(s.waiting))))
        .when(!s.waiting && Boolean(s.working), (e) => e.child(svg("mods/workspace-chrome/spinner.svg").size(9).flex_none().spin(1600))));
  }
}
