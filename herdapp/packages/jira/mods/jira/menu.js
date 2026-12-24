// The panel's popups, each opened by the panel itself with props and closed with Esc:
//
//   props { menu: { issue } }    a row's right-click menu: open the issue in Jira, copy its key or
//                                its branch name, start an agent on it
//   props { agents: { issue } }  which agent to start on an issue: the installed ones that
//                                knownAgents() lists, as the + menu lists them
//
// ↑/↓ move, Enter runs, Esc closes. Drawn like Herdr's own menu, as the Files panel's is. The popup
// holds what it needs in its props (the issue's branch and first message are made by the panel), so
// it reads no setting and no token. When one goes without the keyboard going elsewhere (Esc or a
// press outside, which Herdr handles itself, or a copy), the panel is asked to take the keyboard
// back (place.js `ask`, from close(), which Herdr calls when the overlay goes): Herdr gives it to
// no mod then, and the keys the person was using would be dead until a click.
import { div, svg, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { checking, closeOverlay, knownAgents, openOverlay, props, run, theme } from "herdr";
import { CHROME, ICON } from "./ui.js";
import { ask } from "./place.js";

const ROW = 31;

export default class Menu {
  init(given, cx) {
    const p = given ?? props() ?? {};
    this.overlay = p.overlay;
    this.issue = p.menu?.issue ?? p.agents?.issue ?? null;
    this.agents = p.agents ? null : undefined; // undefined: not that popup; null: still reading
    this.why = null;
    this.at = 0;
    this.kept = false;        // the keyboard is not the panel's to take back when this goes
    this.handle = cx.focus_handle();
    this.handle.focus();
    if (p.agents && !checking()) {
      // knownAgents asks the shell agents start in; not in a check, where nothing may be started.
      cx.spawn(async (cx) => {
        try {
          this.agents = (await knownAgents()).filter((a) => a.installed && Array.isArray(a.run));
        } catch (e) {
          this.agents = [];
          this.why = String(e?.message ?? e);
        }
        cx.notify();
      });
    }
  }

  // What can be done with the issue the panel is on. `act` gets the popup's own cx. `handsOn`:
  // the action opens what takes the keyboard next (the agent picker), so the panel is not asked
  // for it when this menu closes.
  choices() {
    const it = this.issue;
    if (!it) return [];
    return [
      { label: "Open in Jira", icon: ICON("external"), act: (cx) => cx.open_url(it.url) },
      { label: "Copy Key", icon: ICON("copy"), act: (cx) => cx.write_to_clipboard(it.key) },
      { label: "Copy Branch Name", icon: CHROME("git-branch"), act: (cx) => cx.write_to_clipboard(it.branch) },
      { label: "Start an Agent…", icon: ICON("play"), rule: true, handsOn: true, act: () => this.picker(it) },
    ];
  }

  // The agent picker, opened over this menu's issue.
  picker(issue) {
    openOverlay({ mod: "jira", kind: "popup", width: 272, props: { agents: { issue } } });
  }

  // Closes the popup itself (Esc, or a choice). `keep`: the keyboard is going elsewhere by what
  // was just done (a new tab), or staying with what opened over this (the picker).
  leave(keep = false) {
    this.kept = Boolean(keep);
    closeOverlay(this.overlay);
  }

  start(agent, cx) {
    run("tab.new", { name: this.issue.key, argv: agent.run, task: this.issue.task });
    this.leave(true);
  }

  // Herdr's call when the overlay goes, however it went: the keyboard goes back to the panel,
  // unless it was kept for a new tab or for the picker opened over this menu.
  close() {
    if (!this.kept) ask(true);
  }

  // The agent rows: the installed ones, most picked first as knownAgents lists them.
  rows() {
    return (this.agents ?? []).map((a) => ({
      label: a.name,
      icon: null,
      program: a,
      act: (cx) => this.start(a, cx),
    }));
  }

  render() {
    const t = theme();
    const pick = this.agents !== undefined;
    const rows = pick ? this.rows() : this.choices();
    const title = this.issue ? `${this.issue.key}  ${this.issue.summary}` : "";
    const choose = (r, cx) => { if (pick) this.start(r.program, cx); else { this.leave(Boolean(r.handsOn)); r.act(cx); } };
    const list = v_flex().id("jira-menu").track_focus(this.handle).w_full().min_h(0).p(5).bg(t.popover)
      .text_size(12.8).text_color(t.foreground)
      .on_key_down((e, cx) => {
        if (e.key === "escape") this.leave();
        else if (!rows.length) { if (e.key === "enter") this.leave(); else return; }
        else if (e.key === "down") this.at = (this.at + 1) % rows.length;
        else if (e.key === "up") this.at = (this.at + rows.length - 1) % rows.length;
        else if (e.key === "enter") { if (rows[this.at]) choose(rows[this.at], cx); }
        else return;
        cx.stop_propagation();
        cx.notify();
      });
    if (!this.issue) return list;
    if (!pick) {
      list.child(div().px(8).pt(3).pb(4).text_size(11).text_color(t.dim).truncate().child(title));
    } else {
      list.child(div().px(8).pt(3).pb(4).text_size(11).text_color(t.dim).truncate().child("Start an agent on " + this.issue.key));
    }
    if (!rows.length && pick) {
      list.child(div().px(8).py(8).text_size(12).text_color(this.why ? t.blocked : t.dim)
        .child(this.agents === null ? "Reading the agents…" : (this.why ? `The agents could not be read: ${this.why}` : "No agent is installed on this machine")));
    }
    return list.children(rows.map((r, i) => {
      const p = r.program;
      return h_flex().id(`jira-mi-${i}`).flex_none().h(ROW).px(8).gap(9).rounded(7).items_center()
        .when(rows[this.at] === r, (el) => el.bg(t.selected))
        .hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => choose(r, cx))
        .when(Boolean(r.rule), (el) => el.mt(4).pt(4).border_t(1).border_color(t.border))
        .when(Boolean(r.icon), (el) => el.child(svg(r.icon).size(14).flex_none().text_color(t.muted)))
        .when(Boolean(p?.icon) && p.tint, (el) => el.child(svg(p.icon).size(15).flex_none()))
        .when(Boolean(p?.icon) && !p.tint, (el) => el.child(image(p.icon).size(15).flex_none()))
        .child(div().flex_1().min_w(0).truncate().child(r.label));
    }));
  }
}
