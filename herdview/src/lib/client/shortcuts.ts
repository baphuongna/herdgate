/*
 * S2f: one pure table of every shortcut the app listens for. The shell's ⌘K/⌘B/⌘1–3/⇧⌘R, the
 * terminal's find/scroll/composer chords, the prefix bindings, the tab and split keys, the
 * palette's list keys and the overlays' Esc are each named exactly once, so the Settings "Key
 * bindings" page (and any later help surface) lists what really fires instead of a second table
 * that drifts. Chords a device can rebind point at `key-bindings.ts` through `bound`; that stored
 * table (`s3.bindings`) stays the single source of the live chord, and `keys` here is only the
 * shipped default, in the `Kbd` component's format (`["mod", "k"]`). No value imports: node:test
 * reads this file directly (only types come from `key-bindings.ts` and `i18n.ts`).
 */

import type { BindAction } from "./key-bindings.ts";
import type { MessageKey } from "../i18n.ts";

/** Which surface a shortcut belongs to; the Settings page groups rows by it. */
export type ShortcutWhere = "global" | "terminal" | "palette" | "tabs" | "divider" | "dialog" | "find";

export interface ShortcutInfo {
  id: string;
  labelKey: MessageKey;
  /** The shipped chord, in `Kbd` order; a rebindable entry with no default has none. */
  keys: readonly string[];
  where: ShortcutWhere;
  /** The `BIND_ACTIONS` id whose stored chord replaces `keys` in the list. */
  bound?: BindAction;
}

/** One heading in the Key bindings page; every `where` lands in exactly one group. */
export interface ShortcutGroup {
  id: string;
  labelKey: MessageKey;
  where: readonly ShortcutWhere[];
}

export const SHORTCUTS: readonly ShortcutInfo[] = [
  /* Global — the window's own chords (App.tsx): ⌘/Ctrl held, no Alt. */
  { id: "palette.open", labelKey: "kb.palette.open", keys: ["mod", "k"], where: "global" },
  { id: "app.refresh", labelKey: "kb.app.refresh", keys: ["mod", "shift", "r"], where: "global" },
  { id: "explorer.toggle", labelKey: "kb.explorer.toggle", keys: ["mod", "b"], where: "global" },
  { id: "view.workbench", labelKey: "kb.view.workbench", keys: ["mod", "1"], where: "global" },
  { id: "view.agents", labelKey: "kb.view.agents", keys: ["mod", "2"], where: "global" },
  { id: "view.machines", labelKey: "kb.view.machines", keys: ["mod", "3"], where: "global" },
  { id: "view.insights", labelKey: "kb.view.insights", keys: ["mod", "4"], where: "global" },

  /* Terminal — the pane, its composer and its scroll. */
  { id: "pane.find", labelKey: "kb.pane.find", keys: ["mod", "f"], where: "terminal" },
  { id: "pane.page.up", labelKey: "kb.pane.page.up", keys: ["pageup"], where: "terminal" },
  { id: "pane.page.down", labelKey: "kb.pane.page.down", keys: ["pagedown"], where: "terminal" },
  { id: "pane.latest", labelKey: "kb.pane.latest", keys: ["ctrl", "end"], where: "terminal" },
  { id: "composer.send", labelKey: "kb.composer.send", keys: ["mod", "enter"], where: "terminal" },
  { id: "pane.next", labelKey: "kb.pane.next", keys: ["ctrl", "b", "n"], where: "terminal", bound: "pane.next" },
  { id: "pane.previous", labelKey: "kb.pane.previous", keys: ["ctrl", "b", "p"], where: "terminal", bound: "pane.previous" },
  { id: "input.settings", labelKey: "kb.input.settings", keys: [], where: "terminal", bound: "input.settings" },

  /* Tabs and splits — the tab strip (reorder and its context menu) and the split grips. */
  { id: "tab.move.back", labelKey: "kb.tab.move.back", keys: ["mod", "alt", "left"], where: "tabs" },
  { id: "tab.move.forward", labelKey: "kb.tab.move.forward", keys: ["mod", "alt", "right"], where: "tabs" },
  { id: "tab.menu", labelKey: "kb.tab.menu", keys: ["shift", "f10"], where: "tabs" },
  { id: "split.shrink", labelKey: "kb.split.shrink", keys: ["left"], where: "divider" },
  { id: "split.grow", labelKey: "kb.split.grow", keys: ["right"], where: "divider" },

  /* Dialogs — overlays: the palette's list keys, the find bar's stepping, and Esc everywhere. */
  { id: "overlay.close", labelKey: "kb.overlay.close", keys: ["esc"], where: "dialog" },
  { id: "palette.up", labelKey: "kb.palette.up", keys: ["up"], where: "palette" },
  { id: "palette.down", labelKey: "kb.palette.down", keys: ["down"], where: "palette" },
  { id: "palette.pick", labelKey: "kb.palette.pick", keys: ["enter"], where: "palette" },
  { id: "find.next", labelKey: "kb.find.next", keys: ["enter"], where: "find" },
  { id: "find.previous", labelKey: "kb.find.previous", keys: ["shift", "enter"], where: "find" },
];

export const SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  { id: "global", labelKey: "kb.group.global", where: ["global"] },
  { id: "terminal", labelKey: "kb.group.terminal", where: ["terminal"] },
  { id: "tabs", labelKey: "kb.group.tabs", where: ["tabs", "divider"] },
  { id: "dialogs", labelKey: "kb.group.dialogs", where: ["dialog", "palette", "find"] },
];
