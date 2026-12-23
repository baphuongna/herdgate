// The palette popup for an agent's color mark (agent-colors.js): opened from a row's color button
// or from its right-click menu, as the popup of the mod that opened it (`props().agentColorMenu`
// is the agent's address). A click sets the color and closes; Escape closes without a change.
// The same file is in mark-agents-unread and spaces-sidebar (docs/check-shared.py).

import { div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, closeOverlay, theme } from "herdr";
import { PALETTE, SWATCH, GAP, MENU, colorOf, setColor } from "./agent-colors.js";

export function openColorMenu(mod, address) {
  openOverlay({ mod, kind: "popup", ...MENU, props: { agentColorMenu: address } });
}

export default class AgentColorMenu {
  init(cx) {
    this.handle = cx.focus_handle();
    this.handle.focus();
  }

  render() {
    const t = theme();
    const p = props() ?? {};
    const address = p.agentColorMenu;
    const now = colorOf(address);
    const pick = (color) => () => {
      setColor(address, color);
      closeOverlay(p.overlay);
    };
    return v_flex()
      .id("agent-colors")
      .track_focus(this.handle)
      .w_full()
      .p(10)
      .gap(8)
      .bg(t.popover)
      .text_size(14)
      .on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        closeOverlay(p.overlay);
        cx.notify();
      })
      .child(div().text_size(12.5).text_color(t.dim).child("Mark with a color"))
      .child(h_flex().gap(GAP).children(PALETTE.map((c) => div()
        .id(`color-${c}`)
        .size(SWATCH)
        .flex_none()
        .rounded(SWATCH / 2)
        .bg(c)
        .cursor_pointer()
        .border(2)
        .border_color(now === c ? t.foreground : `${c}00`)
        .hover((s) => s.opacity(0.8))
        .on_click(pick(c)))))
      .child(h_flex()
        .id("color-none")
        .h(28)
        .px(6)
        .gap(8)
        .rounded(6)
        .items_center()
        .text_color(now ? t.foreground : t.dim)
        .cursor_pointer()
        .hover((s) => s.bg(t.hover))
        .on_click(pick(null))
        .child(svg("mods/workspace-chrome/x.svg").size(13).flex_none().text_color(t.muted))
        .child("No color"));
  }
}
