// A soft moving highlight across the name of an agent that is working: a few windows of the text,
// wide and faint to narrow and bright, slide over the name while their copy of the text slides the
// other way, so the letters stay still and only the light moves. Names side by side move at their
// own pace, from a stable seed. Adapted from views/glint.js in herdr-adam (MIT License, Copyright
// (c) 2026 adembilge), itself adapted from kanso's ui-glint.js (Apache License 2.0,
// jlopezlira/herdr-kanso): see NOTICE at the repository root. The same file is in
// mark-agents-unread and spaces-sidebar (docs/check-shared.py).
import { div } from "gpui-kit";
import { h_flex } from "gpui-base";

const TRAVEL = 240; // how far a window travels, in pixels
const BASE_MS = 2200;
const STAGGER_MS = 160;
const PACES = 7;
const WINDOWS = [[44, 0.35], [26, 0.6], [12, 1]]; // width, strength

export const paceOf = (seed = "") =>
  BASE_MS + ([...String(seed)].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % PACES) * STAGGER_MS;

const window = (text, color, period, width, strength) =>
  div()
    .absolute()
    .top_0()
    .bottom_0()
    .w(width)
    .overflow_hidden()
    .opacity(strength)
    .loop("left", { from: -width, to: TRAVEL, period, easing: "linear" })
    .child(
      div()
        .absolute()
        .top_0()
        .whitespace_nowrap()
        .text_color(color)
        .child(text)
        .loop("left", { from: width, to: -TRAVEL, period, easing: "linear" }),
    );

/** `c`: { text, muted }, the lit letters and the resting ones. `seed`: anything stable, to set the pace. */
export const glint = (text, c, seed = "") => {
  const period = paceOf(seed);
  return h_flex()
    .min_w(0)
    .items_center()
    .child(
      div()
        .relative()
        .min_w(0)
        .flex_shrink_1()
        .overflow_hidden()
        .child(div().truncate().text_color(c.muted).child(text))
        .children(WINDOWS.map(([width, strength]) => window(text, c.text, period, width, strength))),
    );
};
