// Herdgate Status: what the herdgate CLI says about the workers this machine started, in two
// places — a panel in the side panel, beside Files, Git and Search, and a block in the layout's
// status row that opens it.
//
//   props { role: "panel" }   the side panel: every worker, its section, its report in a pane
//   props { part: "status" }  a block beside Back and Forward: the count that needs you; a click
//                             opens the panel, as the tab bar's Workers button does
//   props { menu: … }         the panel's right-click menu, opened by the panel itself as a popup
//   props { role: "side" }    the card an earlier layout had under the sidebar's top: nothing is
//                             drawn, and `herdgate mods` hides the block
//
// Both read the same command (`herdgate agents ls --json`) through gate-cli.js, and the panel
// can open the CLI's own report in a pane rather than drawing a transcript it would have to
// parse. Nothing here reads a terminal, writes a file, or changes a worker.
import { View, div } from "gpui-kit";
import { checking, props } from "herdr";
import Panel from "./panel.js";
import Menu from "./menu.js";
import StatusBar from "./statusbar.js";

// A block of an earlier layout, with nowhere to draw: nothing, and no timer.
class Retired extends View {
  init() {}
  render() { return div().size_full(); }
}

export default class HerdgateStatus extends View {
  init(p, cx) {
    // Kept: after an await, props() may answer for another copy of the mod.
    const given = p ?? props() ?? {};
    if (given.role === "side") this.copy = new Retired();
    else if (given.part === "status") this.copy = new StatusBar();
    else if (given.menu) this.copy = new Menu();
    else this.copy = new Panel();
    this.copy.init(given, cx);
    if (checking()) this.copy.ready = true;
  }

  render(cx) { return this.copy.render(cx); }
  async close(cx) { this.copy.close?.(cx); }
}
