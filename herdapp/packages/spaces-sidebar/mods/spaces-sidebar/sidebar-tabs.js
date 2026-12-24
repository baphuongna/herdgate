// The sidebar's two tabs, Spaces and Agents, shared by spaces-sidebar and mark-agents-unread.
// With the layout's Agents option on "tabs" the sidebar lists one block at a time: the picked
// block fills the column, the other keeps 0 px but stays shown (not `hidden`), so its commands,
// unread marks and pins keep working. Both copies read the same shared choice (`sidebar.tab`) and
// keep the two blocks in step with `layout.resize`. On the rail there is no room for tabs: both
// blocks share the height and draw as numbers, as in the separate list.
//
// The tab bar follows the two-tab bar of better-sidebar (Apache-2.0): the picked tab is filled,
// tabs sit left, and the active list's header buttons sit right. Under 240 px the buttons move to
// a second row so both tabs stay readable.

import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { shared, setShared, layout, layoutOptions, run, checking, appHome, readTextFile, writeTextFile } from "herdr";

export const KEY = "sidebar.tab";
export const TABS = ["spaces", "agents"];

export function isTabs() {
  return layoutOptions().agents === "tabs";
}

// Older copies of the bundled layout (before the Agents option knew "tabs") leave the two blocks
// stacked. `upgradeLayout()` adds the tab choice, default and the `set.tabs` sizes to such a
// layout, keeping everything else in the file; `healLayout()` writes it once through the same
// compare-and-swap Herdr uses, so editing the layout by hand stays safe. An update that only
// copied the sidebar mods then still gets the two horizontal tabs on the next draw.
export function upgradeLayout(raw) {
  let tree;
  try { tree = JSON.parse(raw); } catch { return null; }
  const opt = tree?.options?.agents;
  if (!opt || typeof opt !== "object" || !Array.isArray(opt.choices)) return null;
  if (opt.choices.some((c) => c?.value === "tabs")) return null;
  const choice = (value) => opt.choices.some((c) => c?.value === value);
  if (!choice("list") || !choice("spaces")) return null;
  let lists = null;
  const walk = (n) => {
    if (!n || typeof n !== "object") return;
    if (n.id === "sidebar-lists") lists = n;
    for (const c of Array.isArray(n.children) ? n.children : []) walk(c);
  };
  walk(tree);
  const spaces = lists?.children?.find((c) => c?.id === "spaces");
  const agents = lists?.children?.find((c) => c?.id === "agents");
  if (spaces?.content?.mod !== "spaces-sidebar" || agents?.content?.mod !== "mark-agents-unread") return null;
  opt.description = "Where agents are listed: in a second tab beside the spaces, in a list of their own under the spaces, or under each space.";
  opt.default = "tabs";
  opt.choices = [{ value: "tabs", label: "Second tab" }, ...opt.choices];
  opt.set = {
    tabs: { spaces: { min: 0 }, agents: { min: 0 }, "sidebar-lists": { divider: null } },
    ...(opt.set && typeof opt.set === "object" && !Array.isArray(opt.set) ? opt.set : {}),
  };
  return `${JSON.stringify(tree, null, 2)}\n`;
}

let healing = false;

export async function healLayout() {
  if (healing || checking()) return false;
  if (typeof appHome !== "function" || typeof readTextFile !== "function" || typeof writeTextFile !== "function") return false;
  const name = shared("layout");
  if (typeof name !== "string" || !name) return false;
  const path = `${appHome()}/layouts/${name}.json`;
  let raw;
  try { raw = await readTextFile(path); } catch { return false; }
  if (typeof raw !== "string") return false;
  const next = upgradeLayout(raw);
  if (!next) return false;
  healing = true;
  try {
    await writeTextFile(path, next, raw);
    return true;
  } catch {
    return false;
  } finally {
    healing = false;
  }
}

export function tabOf(value) {
  return value === "agents" ? "agents" : "spaces";
}

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

export function sidebarWidth(tree = layout()) {
  return find(tree, "sidebar")?.size?.px ?? Infinity;
}

// The block sizes a tab asks for, the active one first so a switch never leaves both at 0 px.
export function wanted(tab, collapsed) {
  if (collapsed) return { spaces: { weight: 1 }, agents: { weight: 1 } };
  const active = tabOf(tab), other = active === "spaces" ? "agents" : "spaces";
  return { [active]: { weight: 1 }, [other]: { px: 0 } };
}

const sameSize = (size, want) => (want.px !== undefined ? size?.px === want.px : size?.weight === want.weight);

// The layout.resize commands needed to put the two blocks in this tab's shape.
export function plan(tab, collapsed, tree = layout()) {
  const steps = [];
  for (const [id, want] of Object.entries(wanted(tab, collapsed))) {
    const node = find(tree, id);
    if (!node || sameSize(node.size, want)) continue;
    steps.push({ id, ...want });
  }
  return steps;
}

export function apply(tab, collapsed, tree = layout()) {
  const steps = plan(tab, collapsed, tree);
  for (const { id, ...size } of steps) run("layout.resize", { id, ...size });
  return steps.length;
}

export function pick(tab, collapsed) {
  const id = tabOf(tab);
  setShared(KEY, id);
  return apply(id, collapsed);
}

const pxZero = (node) => node?.size?.px === 0;

// Reconciles the layout with the shared tab after the draw. While tabs are on, a mismatched block
// size is resized (the tab click already does this at once). Leaving tabs resets a 0 px size a tab
// click left in the layout's clicks: Separate list needs both blocks, and Under their spaces only
// makes the agents block 0 px through its own option set.
export function keep(cx, holder, tab, collapsed) {
  if (checking()) return;
  if (!isTabs()) {
    const tree = layout();
    const spacesNode = find(tree, "spaces"), agentsNode = find(tree, "agents");
    if (!spacesNode || !agentsNode) return;
    const resetSpaces = pxZero(spacesNode);
    const resetAgents = layoutOptions().agents !== "spaces" && pxZero(agentsNode);
    if ((!resetSpaces && !resetAgents) || holder.tabSyncing) return;
    holder.tabSyncing = true;
    cx.spawn(async (cx) => {
      await cx.sleep(0);
      holder.tabSyncing = false;
      if (isTabs()) return;
      const now = layout();
      if (pxZero(find(now, "spaces"))) run("layout.resize", { id: "spaces", weight: 1 });
      if (layoutOptions().agents !== "spaces" && pxZero(find(now, "agents"))) run("layout.resize", { id: "agents", weight: 1 });
    });
    return;
  }
  if (!plan(tab, collapsed).length || holder.tabSyncing) return;
  holder.tabSyncing = true;
  cx.spawn(async (cx) => {
    await cx.sleep(0);
    holder.tabSyncing = false;
    if (!isTabs()) return;
    const tree = layout();
    apply(tabOf(shared(KEY)), sidebarWidth(tree) < 160, tree);
  });
}

export function bar(t, { tab, width = sidebarWidth(), count = 0, needs = 0, actions = [], onPick = () => {}, onRoot = null }) {
  const active = tabOf(tab);
  const narrow = width < 240;
  const button = (id, label, n = null, blocked = 0) => {
    const on = active === id;
    const tip = id === "agents"
      ? `${n ?? 0} agent${n === 1 ? "" : "s"}${blocked > 0 ? ` · ${blocked} ${blocked === 1 ? "needs" : "need"} you` : ""}`
      : "Spaces";
    const el = h_flex()
      .id(`sidebar-tab-${id}`)
      .h(24)
      .px(10)
      .gap(5)
      .justify_center()
      .items_center()
      .rounded(6)
      .flex_none()
      .cursor_pointer()
      .text_size(11.5)
      .font_medium()
      .text_color(on ? t.foreground : t.dim)
      .when(id === "agents", (e) => e.tooltip(tip))
      .when(on, (e) => e.bg(t.selected))
      .when(!on, (e) => e.hover((s) => s.bg(t.hover).text_color(t.foreground)))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => {
        cx.stop_propagation();
        onPick(id, cx);
      })
      .child(label);
    if (id === "agents" && n > 0) el.child(div().flex_none().text_size(11).text_color(blocked > 0 ? t.blocked : t.dim).child(String(n)));
    return el;
  };

  const tabsRow = h_flex().id("sidebar-tab-list").min_w(0).gap(2).items_center()
    .child(button("spaces", "Spaces"))
    .child(button("agents", "Agents", count, needs));
  const actionRow = () => h_flex().flex_none().items_center().children(actions);
  const el = narrow
    ? v_flex().id("sidebar-tabs").flex_none().gap(4).px(8).pt(5).pb(5).mb(4).border_b(1).border_color(t.border)
        .child(tabsRow.w_full())
        .when(actions.length > 0, (e) => e.child(h_flex().w_full().justify_end().items_center().children(actions)))
    : h_flex().id("sidebar-tabs").flex_none().gap(6).px(8).pt(5).pb(5).mb(4).border_b(1).border_color(t.border).items_center()
        .child(tabsRow.flex_1())
        .when(actions.length > 0, (e) => e.child(actionRow()));
  return el.when(active === "spaces" && Boolean(onRoot), (e) => e.on_mouse_down("right", () => onRoot()));
}
