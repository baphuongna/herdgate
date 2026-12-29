// Where the panel's block is in the layout, and how to bring it on screen: the same two commands
// the tab bar's own buttons run (herdgate-tabs `showPanel`) — the stack's child first, then the panel.
// The status bar's block and the key binding open the panel through here.
import { layout, run } from "herdr";

export const MOD = "herdgate-status";

// The block that shows the panel: ours, with `{ role: "panel" }`. `stack`: the stack that holds
// it (Herdr's panel stack, `panel-body`, in the layouts this mod ships with). `hidden`: every
// block above it that is hidden, outermost first, so `show()` can open each. `shown`: on screen —
// no block above it hidden, and in a stack the child its `active` names. Null when the layout
// has no such block (a person's layout may leave it out: then nothing opens, and nothing breaks).
export function place() {
  let found = null;
  const walk = (node, stack, above, visible) => {
    if (!node || typeof node !== "object") return false;
    const here = visible && !node.hidden;
    const hidden = node.hidden ? [...above, node.id].filter(Boolean) : above;
    const content = node.content;
    if (content?.mod === MOD && content?.props?.role === "panel") {
      found = { id: node.id ?? null, stack, hidden, shown: here };
      return true;
    }
    const kids = node.children ?? [];
    if (node.type === "stack") {
      // A stack shows its active child alone; the others are there but not on screen.
      const on = kids.find((child) => child.id === node.active);
      if (walk(on, node.id ?? null, hidden, here)) return true;
      return kids.some((child) => child !== on && walk(child, node.id ?? null, hidden, false));
    }
    return kids.some((child) => walk(child, stack, hidden, here));
  };
  walk(layout(), null, [], true);
  return found;
}

// Opens the panel: the stack's child, then every hidden block above it. False when the layout has
// no block to open.
export function show() {
  const p = place();
  if (!p?.id) return false;
  if (p.stack) run("layout.select", { stack: p.stack, child: p.id });
  for (const id of p.hidden) run("layout.show", { id });
  return true;
}
