// The block in the layout's status row, beside Back and Forward: one glyph and the count of what
// needs a person. A click opens the panel, as Quick Actions' block opens its list, and so does the
// key binding and the palette entry (`herdgate-status.workers`, a command every copy is told:
// this block is the one copy a layout with the panel is sure to hold).
//
// It reads nothing of its own: the count comes from the same command the panel reads, on a slow
// timer that only runs while Herdr is the active window, and a failed read keeps the last count
// instead of showing a zero that would be a lie. Opening the panel, the key binding and the
// window coming back to the front all read at once; while the panel is shown the block takes the
// panel's read (`latest`) instead of running a second CLI.
import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { checking, theme, window as app, nextCommand, shared, notify } from "herdr";
import { ICON } from "./ui.js";
import { summary } from "./shape.js";
import { place, show } from "./place.js";
import { fleet, latest } from "./gate-cli.js";
import { importFeatures, followBlocks } from "./feature-blocks.js";

// The timer wakes often and reads rarely: whether Herdr is in front and whether a minute has
// passed are two cheap checks, and the first wake with Herdr back in front reads at once.
const CHECK = 2_000;
const EVERY = 60_000;   // a read while Herdr is the active window
const RETRY = 15_000;   // a failed read is tried again sooner, never on every wake
export const OPEN = "workers";   // the command, as `nextCommand()` names it: `herdgate-status.workers`

export default class StatusBar {
  init(given, cx) {
    this.workers = null;
    this.why = null;
    this.reading = false;
    this.readAt = 0;
    this.seenSeq = 0;   // the shared answer this block has drawn (gate-cli.js `latest`)
    this.away = false;  // Herdr was not the active window at the last wake
    if (checking()) return;
    // Only the Herdgate layout delegates its optional blocks to the status row (the bundle passes
    // `manageFeatures: true` on this block): the feature switches show and hide them.
    this.manageFeatures = given?.manageFeatures === true;
    if (this.manageFeatures && shared("herdgate.features") == null) cx.spawn(async c => {
      try { await importFeatures(); }
      catch { notify({ title: "Could not import Herdgate preferences", body: "Check settings.json and reopen the layout.", level: "warning" }); }
    });
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        if (command === OPEN) { show(); this.read(cx, true); }
      }
    });
    if (app()?.active === false) this.away = true;
    else this.read(cx);
    this.timer = cx.timer.every(CHECK, (cx) => this.poll(cx));
  }

  // Each wake, in order: Herdr not in front → nothing, and the first wake with it active again
  // reads at once; a newer answer another copy read (the panel's, the key binding's) → take it
  // without a CLI; otherwise read once a minute while active (RETRY after a failure).
  poll(cx) {
    if (app()?.active === false) { this.away = true; return; }
    const came = this.away;
    this.away = false;
    if (this.take(cx)) return;
    if (came) { this.read(cx); return; }
    if (this.reading) return;
    if (Date.now() - this.readAt >= (this.why ? RETRY : EVERY)) this.read(cx);
  }

  // The latest observation, if a read — this copy's or another one's — brought a newer one than
  // this block has drawn. No CLI runs: the answer is already in the shared fleet.
  take(cx) {
    const answer = latest({ all: false });
    if (!answer || answer.seq === this.seenSeq) return false;
    if (answer.ok) this.draw(answer);
    else {
      this.why = answer.why;
      this.readAt = answer.at;
      this.seenSeq = answer.seq;
    }
    cx.notify();
    return true;
  }

  draw(answer) {
    this.workers = answer.value.workers ?? [];
    this.why = null;
    this.readAt = answer.at;
    this.seenSeq = answer.seq;
  }

  read(cx, force = false) {
    if (this.reading) return;
    this.reading = true;
    // Every record when the panel is on screen (or the person just asked to open it): that read
    // answers the panel's too, so one CLI serves both copies. The open workers alone otherwise.
    const all = force || place()?.shown === true;
    cx.spawn(async (cx) => {
      const answer = await fleet({ all, force });
      this.reading = false;
      if (answer.ok) this.draw(answer);
      else { this.why = answer.why; this.readAt = Date.now(); }
      cx.notify();
    });
  }

  note() {
    if (this.why) return `herdgate unreachable: ${this.why}`;
    const s = summary(this.workers);
    return this.workers ? `herdgate · ${s.words}` : "herdgate: reading…";
  }

  render(cx) {
    if (this.manageFeatures) followBlocks(this, cx);
    const t = theme(), s = summary(this.workers);
    // An unreachable CLI is not "needs you": it takes the dim ink, and its reason is the tooltip.
    // Only a worker that needs a person paints the block, as the agents list paints its own.
    const ink = this.why ? t.dim : s.waiting ? t.blocked : s.working ? t.working : t.dim;
    return h_flex().id("hg-status").size_full().items_center().justify_center().gap(3).bg(t.chrome)
      .child(div().id("hg-open").h(22).px(5).flex().items_center().justify_center().rounded(5).cursor_pointer()
        .text_color(ink)
        .hover((x) => x.bg(t.hover).text_color(t.foreground))
        .tooltip(this.note())
        .on_click((_e, cx) => { show(); this.read(cx, true); })
        .child(svg(ICON("herdgate")).size(13).flex_none())
        .when(Boolean(s.waiting), (e) => e.child(div().flex_none().text_size(11).font_semibold().child(String(s.waiting))))
        .when(!s.waiting && Boolean(s.working), (e) => e.child(svg("mods/workspace-chrome/spinner.svg").size(9).flex_none().spin(1600))));
  }
}
