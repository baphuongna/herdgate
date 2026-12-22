// Herdgate Status: what the herdgate CLI says about the workers this machine started, in three
// places — a block in the layout's status row, a widget under the sidebar's top, and a dialog.
//
//   props { part: "status" }   a 28 px block beside Back and Forward: the count that needs you
//   props { role: "side" }     the card under sidebar-top, 62 px, drawn as Agent Usage's limits
//   (no props, mod.open)       the dialog: every worker, its section, its report in a pane
//
// All three read the same command (`herdgate agents ls --json`) through gate-cli.js, and the
// dialog can open the CLI's own report in a pane rather than drawing a transcript it would have
// to parse. Nothing here reads a terminal, writes a file, or changes a worker.
import { View } from "gpui-kit";
import { checking, props } from "herdr";
import Dialog from "./dialog.js";
import Side from "./side.js";
import StatusBar from "./statusbar.js";

export default class HerdgateStatus extends View {
  init(p, cx) {
    // Kept: after an await, props() may answer for another copy of the mod.
    const given = p ?? props() ?? {};
    if (given.role === "side") this.copy = new Side();
    else if (given.part === "status") this.copy = new StatusBar();
    else this.copy = new Dialog();
    this.copy.init(given, cx);
    if (checking()) this.copy.ready = true;
  }

  render(cx) { return this.copy.render(cx); }
  async close(cx) { this.copy.close?.(cx); }
}
