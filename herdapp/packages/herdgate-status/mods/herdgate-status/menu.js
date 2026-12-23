// The panel's right-click menu, opened as a popup with props `{ menu: { id, label, readable } }`:
// what can be done with one worker that a click on its row does not already do — read its report,
// read its trace, copy its id. ↑/↓ move, Enter runs, Esc closes. Drawn like Herdr's own menu, as
// the Files panel's is.
import { div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, closeOverlay, theme, run } from "herdr";
import { CHROME } from "./ui.js";

const ROW = 31;

export default class Menu {
  init(_given, cx) {
    this.at = 0;
    this.handle = cx.focus_handle();
    this.handle.focus();
  }

  // What the menu offers for the worker. `readable`: the worker has a request, so `report` and
  // `trace` have something to read; without one they are there and say why in the footer, so the
  // person is told rather than left wondering (the same rule as Enter in the panel).
  choices(p) {
    return [
      { label: "Read Report in a Pane", icon: CHROME("file-text"), act: (cx) => this.pane("report", p.menu, cx) },
      { label: "Trace in a Pane", icon: CHROME("layers"), act: (cx) => this.pane("trace", p.menu, cx) },
      { label: "Copy Worker ID", rule: true, act: (cx) => cx.write_to_clipboard(p.menu.id) },
    ];
  }

  pane(sub, menu, cx) {
    if (!menu.readable) {
      // No request: nothing to read. The panel's own footer says why; from here, copy the id so it
      // can be taken to the CLI, which has the record.
      cx.write_to_clipboard(menu.id);
      return;
    }
    cx.spawn(async () => {
      const { command } = await import("./gate-cli.js");
      const argv = await command(sub, menu.id);
      if (argv) run("terminal.open", { argv, place: "right" });
    });
  }

  render() {
    const t = theme();
    const p = props() ?? {};
    const choices = this.choices(p);
    const choose = (r, cx) => { closeOverlay(p.overlay); r.act(cx); };
    return v_flex().id("hg-menu").track_focus(this.handle).w_full().min_h(0).p(5).bg(t.popover)
      .text_size(12.8).text_color(t.foreground)
      .on_key_down((e, cx) => {
        if (e.key === "down") this.at = (this.at + 1) % choices.length;
        else if (e.key === "up") this.at = (this.at + choices.length - 1) % choices.length;
        else if (e.key === "enter") { if (choices[this.at]) choose(choices[this.at], cx); }
        else if (e.key === "escape") closeOverlay(p.overlay);
        else return;
        cx.stop_propagation();
        cx.notify();
      })
      .child(div().px(8).pt(3).pb(4).text_size(11).text_color(t.dim).truncate().child(p.menu?.label ?? "Worker"))
      .children(choices.map((r, i) =>
        v_flex().flex_none()
          .when(Boolean(r.rule), (el) => el.child(div().mx(7).my(4).h(1).bg(t.border)))
          .child(h_flex().id(`hg-mi-${i}`).h(ROW).px(8).gap(9).rounded(7).items_center()
            .when(choices[this.at] === r, (el) => el.bg(t.selected))
            .hover((s) => s.bg(t.hover))
            .on_click((_e, cx) => choose(r, cx))
            .when(Boolean(r.icon), (el) => el.child(svg(r.icon).size(14).flex_none().text_color(t.muted)))
            .child(div().flex_1().min_w(0).truncate().child(r.label)))));
  }
}
