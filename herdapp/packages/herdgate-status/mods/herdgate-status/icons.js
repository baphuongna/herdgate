// The marks this mod draws, in Herdr's own agents list's grammar (mods/agents/main.js, status()):
// what is working turns, what needs a person is the theme's blocked ink in a rounded box, done is a
// filled dot, closed an empty ring. A picture where one says more, a figure otherwise.
import { div, svg } from "gpui-kit";
import { CHROME } from "./ui.js";

// A section's mark at `size`, as the agents list draws one in its compact rows.
export function mark(id, t, size = 12) {
  if (id === "working") return svg(CHROME("spinner")).size(size).flex_none().text_color(t.working).spin(900);
  if (id === "blocked") return div().size(size + 2).flex_none().rounded(4).bg(t.blocked + "26")
    .text_size(10.5).font_bold().text_color(t.blocked).flex().items_center().justify_center().child("!");
  if (id === "done") return div().size(7).flex_none().rounded(4).bg(t.done);
  return div().size(7).flex_none().rounded(4).border(1.5).border_color(t.idle ?? t.dim);
}

// A row's mark, in the dialog: the same four, at the wider 12 px the list gives them.
export function rowMark(id, t) {
  return mark(id, t, 12);
}
