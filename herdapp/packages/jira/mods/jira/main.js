// Jira: the panel in the side panel, beside Files, Git, Search and Workers (panel.js), the popups
// it opens (menu.js), and the copy that only takes a key.
//
//   props none, or any but `keys`   the panel: the Sprint, Mine and Watching lists, a search, and
//                                    an issue's detail
//   props { keys: true }            draws nothing: it sits in a block 0 px tall in the layout and
//                                    takes `jira.open` and `jira.toggle`, so the key and the palette
//                                    work while the panel's own block is hidden or shows another panel
//   props { menu } | { agents } | { sort } | { filter }   a popup: a row's menu, which agent gets an
//                                    issue, the list's order, or its status filter
//
// The keys-only copy is here because Herdr reaches a mod's command only through a shown copy, and
// the panel's block is hidden until the person shows it (the layout ships it so, as it ships
// Database Explorer's). project-search has the same copy for the same reason. It opens the panel
// through place.js, the way the tab bar's own buttons do, and asks it for the keyboard, so the
// list takes the arrows at once; the key that opens it puts it away too (`toggle`, as Project
// Search's does, and only this copy handles that command: Herdr gives a key to every shown copy);
// and it does nothing while the feature is off in Herdgate Settings, as the tab bar's own shortcut
// does then. Inside the panel every action is a button: the one key is the one that opens it.
import { View, div } from "gpui-kit";
import { checking, nextCommand, props } from "herdr";
import Panel from "./panel.js";
import Menu from "./menu.js";
import { open, toggle } from "./place.js";

class Keys {
  init(_given, cx) {
    if (checking()) return; // the loop would be left stranded
    // The cx is touched at every turn (cx.notify), so a reload ends the loop at its next key.
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        if (command === "open") Keys.summon();
        else if (command === "toggle") toggle();
        cx.notify();
      }
    });
  }

  static summon() {
    open();
  }

  render() {
    return div().id("jira-keys").size_full();
  }
}

export default class Jira extends View {
  init(p, cx) {
    // Kept: after an await, props() may answer for another copy of the mod.
    const given = p ?? props() ?? {};
    if (given.keys === true) this.copy = new Keys();
    else if (given.menu || given.agents || given.sort || given.filter) this.copy = new Menu();
    else this.copy = new Panel();
    this.copy.init(given, cx);
  }

  render(cx) {
    return this.copy.render(cx);
  }

  async close(cx) {
    this.copy.close?.(cx);
  }
}
