// Where the panel's block is in the layout, and how to bring it on screen: the same two commands
// the tab bar's own buttons run (herdgate-tabs `showPanel`) — the stack's child first, then every
// hidden block above it. The copy that only takes a key opens the panel through here (`open()`),
// asks it for the keyboard, and puts it away (`toggle()`), as Project Search's does; a popup that
// closes asks for the keyboard again (`ask(true)`).
import { checking, focused, layout, panes, run, setShared, shared } from "herdr";

export const MOD = "jira";

// The ask: shared state, since the copy that only takes a key and the panel are two copies of
// this mod. `open()` writes it and the panel takes it once (panel.js `asked`), as project-search's
// panel does. An ask older than this is not taken: by then the keyboard has moved on.
export const ASK = "jira.ask";
// How long an ask is worth taking: by then the keyboard has moved on.
const FRESH = 10_000;
// Whether an ask is still worth taking.
export const fresh = (ask, now = Date.now()) => Boolean(ask) && now - (ask.at ?? 0) <= FRESH;
// How close two asks are to being the same key press, which Herdr gives to every shown copy of
// the mod: the second copy keeps the first one's ask, and the panel takes it once. A press of
// the key after that is another press (the panel put away and opened again): a new ask, so the
// keyboard is taken again.
export const SAME = 500;
// The key that puts the panel away shows this child of the panel's stack in its place, when the
// stack has it: Files, as Project Search's key goes back to.
const BACK = "files";
// Herdr's own panel column, hidden by a layout that has the panel's block but no Files beside it.
const COLUMN = "panel";

// The block that shows the panel: this mod's, and not the copy that only takes a key
// (`{ keys: true }`). `stack`: the block that holds it (Herdr's panel stack, `panel-body`, in the
// layouts this mod ships with). `hidden`: every block above it that is hidden, outermost first, so
// `show()` can open each. `shown`: on screen — no block above it hidden, and in a stack the child
// its `active` names. `above`: every block above it, outermost first. `others`: the ids of the
// other blocks its holder has. Null when the layout has no such block (a person's layout may leave
// it out: then nothing opens, and nothing breaks).
export function place() {
  let found = null;
  const walk = (node, holder, above, path, visible) => {
    if (!node || typeof node !== "object") return false;
    const here = visible && !node.hidden;
    const hidden = node.hidden ? [...above, node.id].filter(Boolean) : above;
    const content = node.content;
    if (content?.mod === MOD && content?.props?.keys !== true) {
      const others = (holder?.children ?? []).map((child) => child?.id).filter((id) => id && id !== node.id);
      found = { id: node.id ?? null, stack: holder?.id ?? null, hidden, shown: here, above: path, others };
      return true;
    }
    const kids = node.children ?? [];
    const under = [...path, node.id].filter(Boolean);
    if (node.type === "stack") {
      // A stack shows its active child alone; the others are there but not on screen.
      const on = kids.find((child) => child.id === node.active);
      if (walk(on, node, hidden, under, here)) return true;
      return kids.some((child) => child !== on && walk(child, node, hidden, under, false));
    }
    return kids.some((child) => walk(child, node, hidden, under, here));
  };
  walk(layout(), null, [], [], true);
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

// Asks the panel to take the keyboard. Not in a check: the shared state would be written. An ask
// written in the last SAME ms is kept (the same press, by another copy). `again`: a new ask
// whatever the last one says, for when the keyboard is given back to the panel (a popup of its
// own has just closed): the panel takes an ask once, by its time.
export function ask(again = false, now = Date.now()) {
  if (checking()) return;
  const a = shared(ASK);
  if (again || !a || now - (a.at ?? 0) > SAME) setShared(ASK, { at: now });
}

// What `jira.open` runs: nothing while the feature is off in Herdgate Settings (the tab bar's own
// shortcut does nothing then either); else the panel is shown and asked for the keyboard, so the
// list takes the arrows at once. Every action in the panel is a button all the same. False when
// nothing opened.
export function open() {
  if (shared("herdgate.features")?.jira === false) return false;
  const shown = show();
  if (shown) ask();
  return shown;
}

// What `jira.toggle` runs, the key (the palette has `open`): the panel not on screen, it is
// `open()`; on screen, it is put away as Project Search's key puts Search away — Files is shown in
// its place when its stack has Files, else the panel column is hidden — and the keyboard goes to
// the pane, since nothing in the panel holds it now. False when nothing was done: no block, or
// the feature off. Only the copy that just takes a key handles the command (main.js): Herdr gives
// a key to every shown copy of a mod, and two copies would each read the layout before either's
// command landed.
export function toggle() {
  if (shared("herdgate.features")?.jira === false) return false;
  const p = place();
  if (!p?.id) return false;
  if (!p.shown) return open();
  if (p.stack && p.others.includes(BACK)) run("layout.select", { stack: p.stack, child: BACK });
  else if (p.above.includes(COLUMN)) run("layout.hide", { id: COLUMN });
  else return false;
  const pane = focused()?.pane;
  if (pane && panes().some((p) => p.pane === pane)) run("pane.focus", { pane });
  return true;
}
