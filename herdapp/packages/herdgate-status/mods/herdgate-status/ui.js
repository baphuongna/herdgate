// The look, drawn as the Git, Files, Search and Database panels beside it: 24 px controls with
// 6 px corners, 11 to 12.5 px text, theme colors only. The same grammar as
// database-explorer/ui.js, which this file follows; a mod imports only from its own folder.
import { div, svg } from "gpui-kit";
import { h_flex, v_flex, Input } from "gpui-base";
import { settings, theme } from "herdr";

// Herdr's own icons, by path, and this mod's: drawn in the same stroke, tinted like text.
export const CHROME = (name) => `mods/workspace-chrome/${name}.svg`;
export const ICON = (name) => `mods/herdgate-status/${name}.svg`;
// A theme color, see-through.
export const tint = (color, alpha) => (color.length === 7 ? color + alpha : color);
// The terminals' font, for figures and ids.
export const mono = () => settings()?.font_family ?? "JetBrains Mono";

// What a click does. `o.off`: the control cannot be used now, and is dimmed. `o.still`: it does
// nothing while a request runs, and whatever holds it is dimmed. Neither takes the pointer.
// `lit`: the styles of a control under the pointer and of a pressed one.
function press(el, action, o, lit) {
  if (o.off) el.opacity(0.4);
  if (o.off || o.still) return el;
  return el
    .cursor_pointer()
    .hover((s) => lit(s, false))
    .active((s) => lit(s, true))
    .on_click((_, cx) => {
      cx.stop_propagation();
      action(cx);
      cx.notify();
    });
}

// A button with a word on it. `o.kind`: "primary" (what the panel is for), "danger" (a write)
// or none, quiet. `o.on`: switched on. `o.icon` before the word, `o.tip` a tooltip.
export function button(id, label, action, o = {}) {
  const t = theme();
  const el = h_flex().id(id).flex_none().h(24).px(8).gap(5).items_center().rounded(6).text_size(12);
  if (o.icon) el.child(svg(o.icon).size(13).flex_none());
  el.child(div().flex_none().child(label));
  if (o.tip) el.tooltip(o.tip);
  if (o.kind) {
    const danger = o.kind === "danger";
    el.px(10)
      .font_medium()
      .bg(danger ? t.blocked : t.solid)
      .text_color(danger ? t.background : t.solid_foreground);
    return press(el, action, o, (s, down) => s.opacity(down ? 0.76 : 0.88));
  }
  el.text_color(o.on ? t.foreground : t.muted);
  if (o.on) el.bg(t.selected);
  return press(el, action, o, (s, down) => s.bg(down ? t.selected : t.hover).text_color(t.foreground));
}

// A button that is only an icon, with a tooltip saying what it does.
export function icon(id, path, tip, action, o = {}) {
  const t = theme();
  const el = h_flex()
    .id(id)
    .size(o.size ?? 24)
    .flex_none()
    .items_center()
    .justify_center()
    .rounded(6)
    .tooltip(tip)
    .text_color(o.on ? t.foreground : o.color ?? t.muted)
    .child(svg(path).size(o.glyph ?? 14).flex_none());
  if (o.on) el.bg(t.selected);
  return press(el, action, o, (s, down) => s.bg(down ? t.selected : t.hover).text_color(t.foreground));
}

// One of a few, side by side in one box, as the Git panel's Graph and Refs.
export function segmented(id, items, current, pick, still = false) {
  const t = theme();
  return h_flex()
    .id(id)
    .flex_none()
    .p(2)
    .gap(2)
    .rounded(8)
    .bg(t.raised)
    .children(
      items.map(([value, label]) => {
        const on = value === current;
        const el = h_flex().id(id + "-" + value).flex_none().h(22).px(9).items_center().rounded(6).text_size(11.5);
        el.child(label).text_color(on ? t.foreground : t.muted);
        if (on) el.bg(t.selected);
        return press(el, (cx) => pick(value, cx), { still }, (s, down) =>
          s.text_color(t.foreground).bg(down || on ? t.selected : t.hover),
        );
      }),
    );
}

// A text field with a line around it.
export function field(state) {
  const t = theme();
  return Input.new(state)
    .h(26)
    .min_w(60)
    .px(8)
    .rounded(6)
    .border_1()
    .border_color(t.input)
    .bg(t.background)
    .text_size(12.5)
    .text_color(t.foreground);
}

// A field that filters a list, with the search glass, as the Git panel's.
export function finder(id, state) {
  const t = theme();
  return h_flex()
    .id(id)
    .flex_1()
    .min_w(0)
    .h(28)
    .pl(8)
    .pr(4)
    .gap(6)
    .items_center()
    .rounded(8)
    .border_1()
    .border_color(t.border)
    .cursor_text()
    .on_click(() => state.focus())
    .child(svg(CHROME("search")).size(13).flex_none().text_color(t.dim))
    .child(div().flex_1().min_w(0).child(Input.new(state).w_full().text_size(12).text_color(t.foreground)));
}

// A request is running: a spinner that turns by itself, what it is doing, and a way out.
export function working(text, stop) {
  const t = theme();
  const el = h_flex().flex_none().items_center().gap(6).text_size(11.5).text_color(t.muted);
  el.child(svg(CHROME("spinner")).size(13).flex_none().spin(900));
  if (text) el.child(div().flex_none().child(text));
  return el.child(button("cancel", "Cancel", stop, { tip: "Stop waiting for herdgate" }));
}

// A small heading over a part of a list, as the Git panel's STAGED.
export function heading(label, tip, extra) {
  const t = theme();
  const el = h_flex().h(24).flex_none().px(8).items_center().text_size(11).text_color(t.dim);
  el.child(div().child(label.toUpperCase()));
  if (extra) el.child(div().flex_1()).child(div().flex_none().text_color(t.dim).child(String(extra)));
  return tip ? el.id("head-" + label).tooltip(tip) : el;
}

// Nothing to show: a glyph, what this is and what to do, in the middle or (`o.start`) at the
// start, as the panels beside say theirs. `o.actions`: buttons under the words.
export function empty(title, text, o = {}) {
  const t = theme();
  const el = v_flex().flex_none().gap(6).text_size(12);
  if (o.start) el.px(14).py(10).items_start();
  else el.flex_1().min_h(0).p(24).items_center().justify_center().text_center();
  el.child(svg(o.icon ?? ICON("herdgate")).size(o.start ? 18 : 24).flex_none().text_color(t.dim))
    .child(div().text_size(12.5).font_medium().text_color(t.muted).child(title));
  for (const line of [].concat(text ?? [])) el.child(div().max_w(380).text_color(t.dim).child(line));
  if (o.actions) el.child(v_flex().mt(4).mx(-8).gap(2).items_start().children(o.actions));
  return el;
}

// A load bar: a thin track on `hover`, filled by the share, as Agent Usage's limit rows.
export function track(pct, color, h = 4) {
  const t = theme();
  const n = Math.max(0, Math.min(100, Number(pct) || 0));
  return div().flex_none().w_full().h(h).rounded(h / 2).bg(t.hover).overflow_hidden()
    .when(n > 0, (el) => el.child(div().h_full().w(`${n}%`).rounded(h / 2).bg(color)));
}

// A status dot, 7 px, as go-to draws one in its section headers.
export function dot(color) {
  return div().size(7).flex_none().rounded(4).bg(color);
}

// One line of the diff-like body: a dim gutter number, then the text, with the theme's own ink.
export function line(n, text, color) {
  const t = theme();
  return h_flex().flex_none().w_full().min_w(0)
    .child(div().w(40).flex_none().text_right().pr(8).font_family(mono()).text_size(11).text_color(t.dim).child(String(n)))
    .child(div().flex_1().min_w(0).font_family(mono()).text_size(12).text_color(color ?? t.foreground).child(text));
}
