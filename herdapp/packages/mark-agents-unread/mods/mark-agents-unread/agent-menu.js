// An agent row's right-click menu: Mark as read or unread, Mark with a color, Pin or Unpin, Close.
// ↑/↓ move, Enter runs, Esc closes. Drawn like Herdr's own menu.
//
// The same file is in mark-agents-unread and spaces-sidebar (`docs/check-shared.py`): each opens it
// as a popup of its own with openAgentMenu(), and draws it when its props have `agentMenu`.
// Its icons are the opening mod's own copies of read.svg and unread.svg.

import { div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, run, props, openOverlay, closeOverlay, theme, keys, window } from "herdr";
import { marked, mark, unmark } from "./unread.js";
import { formatShortcut } from "./shortcut.js";
import * as pins from "./agent-pins.js";
import { colorOf } from "./agent-colors.js";
import { openColorMenu } from "./agent-color-menu.js";

// The key command that marks the agent being looked at, which the agents list takes in both modes.
const TOGGLE = "mark-agents-unread.toggle";

// Opens the menu for agent `a`, as a popup of `mod` (the mod calling). With `selection` (more
// than one selected address), the popup offers the actions that apply to the whole selection.
export function openAgentMenu(mod, a, selection = null) {
  const many = Array.isArray(selection) && selection.length > 1;
  openOverlay({ mod, kind: "popup", width: many ? 230 : 210, height: many ? 230 : 152, props: { agentMenu: { address: a?.address, mod, selection: many ? selection : null } } });
}

// The key bound to a command, for the hint on the right, written as Herdr's menus write it.
function shortcut(name) {
  return formatShortcut(keys().find((b) => b.action === name)?.keys, window()?.platform === "macos");
}

// The actions for several picked agents: mark read/unread, pin/unpin, and close the idle ones
// (a second click confirms the close). Only what applies to at least one picked agent is offered.
function bulkRows(members, mod) {
  const out = [];
  const read = members.filter((a) => marked(a.address));
  if (read.length) out.push({ label: `Mark ${read.length} as read`, icon: `mods/${mod}/read.svg`, act: () => { for (const a of read) unmark(a.address); } });
  const idle = members.filter((a) => a.status === "idle" && !marked(a.address));
  if (idle.length) out.push({ label: `Mark ${idle.length} idle as unread`, icon: `mods/${mod}/unread.svg`, act: () => { for (const a of idle) mark(a.address); } });
  const unpinned = members.filter((a) => !a.pinned);
  if (unpinned.length) out.push({ label: `Pin ${unpinned.length}`, icon: "mods/workspace-chrome/pin.svg", act: () => pins.setPinned(unpinned, true) });
  const pinned = members.filter((a) => a.pinned);
  if (pinned.length) out.push({ label: `Unpin ${pinned.length}`, icon: "mods/workspace-chrome/pin-off.svg", act: () => pins.setPinned(pinned, false) });
  const closable = members.filter((a) => !a.pinned && a.status === "idle" && !marked(a.address) && a.pane);
  if (closable.length) out.push({
    key: "close-idle",
    label: `Close ${closable.length} idle agent${closable.length === 1 ? "" : "s"}`,
    icon: "mods/pane/close.svg",
    confirm: true,
    act: () => { for (const a of closable) run("pane.close", { pane: a.pane }); },
  });
  return out;
}

function rows(address, mod, selection = null) {
  // Drawn as the list draws it: a pin just asked for shows at once (agent-pins.js).
  const drawn = pins.drawn(agents());
  if (Array.isArray(selection) && selection.length > 1) {
    const wanted = new Set(selection);
    const members = drawn.filter((a) => wanted.has(a.address));
    if (members.length > 1) return bulkRows(members, mod);
  }
  const a = drawn.find((a) => a.address === address);
  if (!a) return [];
  const unread = marked(address);
  // The toggle key acts on the agent being looked at: its hint belongs on that row only.
  const hint = a.focused ? shortcut(TOGGLE) : "";
  return [
    ...(unread ? [{ label: "Mark as read", icon: `mods/${mod}/read.svg`, hint, act: () => unmark(address) }]
      : a.status === "idle" ? [{ label: "Mark as unread", icon: `mods/${mod}/unread.svg`, hint, act: () => mark(address) }] : []),
    { label: colorOf(address) ? "Change color…" : "Mark with a color…", icon: `mods/${mod}/color.svg`, act: () => openColorMenu(mod, address) },
    { label: a.pinned ? "Unpin" : "Pin to the top", icon: `mods/workspace-chrome/${a.pinned ? "pin-off" : "pin"}.svg`, act: () => pins.toggle(a) },
    ...(!a.pinned && a.status === "idle" && !unread && a.pane ? [{ label: "Close", icon: "mods/pane/close.svg", act: () => run("pane.close", { pane: a.pane }) }] : []),
  ];
}

export default class AgentMenu {
  init(cx) {
    this.at = 0;
    this.armed = null;
    this.handle = cx.focus_handle();
    this.handle.focus();
  }

  render() {
    const t = theme();
    const p = props() ?? {};
    const list = rows(p.agentMenu?.address, p.agentMenu?.mod, p.agentMenu?.selection);
    const choose = (r, cx) => {
      if (!r?.act) return;
      const key = r.key ?? r.label;
      if (r.confirm && this.armed !== key) {
        this.armed = key;
        cx?.notify?.();
        return;
      }
      this.armed = null;
      closeOverlay(p.overlay);
      r.act();
    };
    // The popup is as tall as its rows, so nothing here may scroll.
    return v_flex()
      .id("menu")
      .track_focus(this.handle)
      .w_full()
      .min_h(0)
      .p(5)
      .bg(t.popover)
      .text_size(12.8)
      .on_key_down((e, cx) => {
        if (e.key === "down") { this.at = (this.at + 1) % list.length; this.armed = null; }
        else if (e.key === "up") { this.at = (this.at + list.length - 1) % list.length; this.armed = null; }
        else if (e.key === "enter") { if (list[this.at]) choose(list[this.at], cx); }
        else if (e.key === "escape") closeOverlay(p.overlay);
        else return;
        cx.notify();
      })
      .children(list.map((r, i) => {
        const armed = this.armed === (r.key ?? r.label);
        return h_flex()
          .id(`mi-${i}`)
          .flex_none()
          .h(31)
          .px(8)
          .gap(9)
          .rounded(7)
          .items_center()
          .justify_between()
          .text_color(r.disabled ? t.dim : t.foreground)
          .when(i === this.at, (el) => el.bg(t.selected))
          .when(Boolean(r.act), (el) => el.hover((s) => s.bg(t.hover)).on_click((e, cx) => choose(r, cx)))
          .child(svg(r.icon).size(14).flex_none().text_color(t.muted))
          .child(div().flex_1().min_w(0).truncate().child(r.label))
          .child(div().flex_none().text_size(11).text_color(t.dim).child(armed ? "Click again" : r.hint ?? ""));
      }));
  }
}
