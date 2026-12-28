// The panel's popups, each opened by the panel itself with props and closed with Esc:
//
//   props { menu: { issue } }    a row's right-click menu: open the issue in Jira, copy its key or
//                                its branch name, give it to an agent
//   props { agents: { issue } }  which agent gets the issue: an agent already running (its terminal
//                                is sent the issue's first message) or an installed one, started in
//                                a new tab, as the + menu lists them
//   props { sort }               the list's order: a field, then ascending or descending
//   props { filter: { statuses } }  the statuses to show: a multi-select list of the ones the connected
//                                Jira has, written to shared state as they are picked
//
// ↑/↓ move, Enter runs, Esc closes. Drawn like Herdr's own menu, as the Files panel's is. The popup
// holds what it needs in its props (the issue's branch and first message are made by the panel), so
// it reads no setting and no token. When one goes without the keyboard going elsewhere (Esc or a
// press outside, which Herdr handles itself, or a copy), the panel is asked to take the keyboard
// back (place.js `ask`, from close(), which Herdr calls when the overlay goes): Herdr gives it to
// no mod then, and the keys the person was using would be dead until a click.
import { div, svg, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, checking, closeOverlay, hc, knownAgents, notify, openOverlay, props, run, setShared, shared, theme } from "herdr";
import { CHROME, ICON, mono } from "./ui.js";
import * as core from "./core.js";
import { ask } from "./place.js";

const ROW = 31;
const MOD = "jira";

export default class Menu {
  init(given, cx) {
    const p = given ?? props() ?? {};
    this.overlay = p.overlay;
    this.kind = p.sort ? "sort" : p.filter ? "filter" : p.agents ? "agents" : "menu";
    this.statuses = this.kind === "filter" ? core.statusesOf(p.filter?.statuses ?? []) : null;
    this.asked = Boolean(p.filter?.asked); // the panel is reading them: say so rather than "none"
    this.issue = p.menu?.issue ?? p.agents?.issue ?? null;
    this.sort = this.kind === "sort" ? core.sortOf(p.sort && typeof p.sort === "object" ? p.sort : null) : null;
    this.agents = this.kind === "agents" ? null : undefined; // undefined: not that popup; null: still reading
    this.why = null;
    this.at = 0;
    this.kept = false;        // the keyboard is not the panel's to take back when this goes
    this.handle = cx.focus_handle();
    this.handle.focus();
    if (this.kind === "agents" && !checking()) {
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

  // What can be done with the issue the panel is on. `handsOn`: the action opens what takes the
  // keyboard next (the agent picker), so the panel is not asked for it when this menu closes.
  choices() {
    const it = this.issue;
    if (!it) return [];
    return [
      { id: "open", label: "Open in Jira", icon: ICON("external"), act: (cx) => cx.open_url(it.url) },
      { id: "key", label: "Copy Key", icon: ICON("copy"), act: (cx) => cx.write_to_clipboard(it.key) },
      { id: "branch", label: "Copy Branch Name", icon: CHROME("git-branch"), act: (cx) => cx.write_to_clipboard(it.branch) },
      { id: "agent", label: "Give It to an Agent…", icon: ICON("play"), rule: true, handsOn: true, act: () => this.picker(it) },
    ];
  }

  // The agent picker, opened over this menu's issue.
  picker(issue) {
    openOverlay({ mod: MOD, kind: "popup", width: 300, props: { agents: { issue } } });
  }

  // Closes the popup itself (Esc, or a choice). `keep`: the keyboard is going elsewhere by what
  // was just done (a new tab), or staying with what opened over this (the picker).
  leave(keep = false) {
    this.kept = Boolean(keep);
    closeOverlay(this.overlay);
  }

  // Herdr's call when the overlay goes, however it went: the keyboard goes back to the panel,
  // unless it was kept for a new tab or for the picker opened over this menu.
  close() {
    if (!this.kept) ask(true);
  }

  // A new tab on the issue, the chosen agent in it: the tab keeps the keyboard.
  start(agent, cx) {
    run("tab.new", { name: this.issue.key, argv: agent.run, task: this.issue.task });
    this.leave(true);
  }

  // The issue handed to an agent already running: `hc send` pastes the first message into its
  // terminal and presses Enter, so the agent that is already set up — its folder, its model, its
  // own history — takes it. The answer is a toast; the panel takes the keyboard back.
  sendTo(agent) {
    const issue = this.issue;
    const said = agent.program?.name ?? agent.name ?? agent.address;
    this.leave();
    hc(["send", agent.address, issue.task]).then(
      (r) => {
        if (r?.code === 0) notify({ title: `Sent ${issue.key} to ${said}`, body: agent.tab_name ? `In ${agent.tab_name}` : undefined, timeout: 4000 });
        else notify({ title: `Couldn't send ${issue.key} to ${said}`, body: (r?.stderr || r?.stdout || "hc send failed").trim().slice(0, 300), level: "error" });
      },
      (e) => notify({ title: `Couldn't send ${issue.key} to ${said}`, body: String(e?.message ?? e).slice(0, 300), level: "error" }),
    );
  }

  // The agents running now, as agents() lists them: never a plain shell, which has no agent in it
  // to hand an issue to.
  running() {
    return agents().filter((a) => a?.address && !a.program?.shell && a.program?.agent !== false);
  }

  // The picker's rows: the running agents first (a send), then the installed ones (a new tab).
  agentRows() {
    const rows = [];
    const live = this.running();
    if (live.length) {
      rows.push({ section: "Send it to an agent running" });
      for (const a of live) {
        const where = [a.space_name, a.tab_name].filter(Boolean).join(" · ");
        const state = a.status === "working" ? "working" : a.status === "blocked" ? "needs you" : a.status === "done" ? "finished" : null;
        rows.push({
          id: `send-${a.address}`,
          label: a.program?.name ?? a.name ?? a.address,
          hint: [state, where].filter(Boolean).join(" · "),
          standing: a,
          act: () => this.sendTo(a),
        });
      }
    }
    const installed = this.agents ?? [];
    if (installed.length || this.agents === null) {
      rows.push({ section: live.length ? "Or start a new one" : "Start an agent" });
      for (const a of installed) {
        rows.push({ id: `new-${a.key ?? a.name}`, label: a.name, program: a, act: (cx) => this.start(a, cx) });
      }
    }
    return rows;
  }

  // The order's rows: a field (its check on the one in use) and both directions. The choice is
  // read at render, from shared state, so a popup opened while the order was changed elsewhere
  // still shows what is in use.
  sortRows() {
    const cur = core.sortOf(shared(core.SORT_KEY) ?? this.sort);
    const field = cur.field;
    return [
      { section: "Sort by" },
      ...core.SORTS.map((s) => ({
        id: `sort-${s.id || "jira"}`,
        label: s.label,
        checked: s.id === field,
        act: () => setShared(core.SORT_KEY, s.id ? { field: s.id, dir: s.id === field ? cur.dir : core.defaultDir(s.id) } : { field: "", dir: "asc" }),
      })),
      { section: "Direction", rule: true },
      ...core.DIRECTIONS.map((d) => ({
        id: `dir-${d.id}`,
        label: d.label,
        glyph: d.glyph,
        checked: Boolean(field) && d.id === cur.dir,
        disabled: !field,
        act: () => setShared(core.SORT_KEY, { field, dir: d.id }),
      })),
    ];
  }

  // The statuses Jira's answer lists. It may land after the popup opened: it is read again at every
  // draw, and the popup is drawn again when shared state changes, so they fill in as they arrive.
  listed() {
    const read = shared(core.STATUSES_KEY);
    return Array.isArray(read?.items) && read.items.length ? core.statusesOf(read.items) : this.statuses ?? [];
  }

  // The filter's rows: **Every status**, then a category heading the statuses under it, each a check to
  // turn on or off. A pick writes shared state at once (`jira.filter`), so the list behind the popup
  // narrows as it is clicked; the popup stays open, since several are picked one after another.
  filterRows() {
    const listed = this.listed();
    const chosen = new Set(core.filtersOf(shared(core.FILTER_KEY)).map((n) => n.toLowerCase()));
    const rows = [{
      id: "status-all",
      label: "Every status",
      checked: chosen.size === 0,
      keep: true,
      act: () => setShared(core.FILTER_KEY, null),
    }];
    for (const g of core.statusGroups(listed)) {
      rows.push({ section: g.label, sub: true });
      for (const s of g.items) {
        rows.push({
          id: `status-${s.name.replace(/\s+/g, "-").toLowerCase()}`,
          label: s.name,
          checked: chosen.has(s.name.toLowerCase()),
          keep: true, // the popup stays open: several statuses are picked one after another
          act: () => {
            const now = core.filtersOf(shared(core.FILTER_KEY));
            const at = now.findIndex((n) => n.toLowerCase() === s.name.toLowerCase());
            const next = at < 0 ? now.concat(s.name) : now.filter((_n, i) => i !== at);
            setShared(core.FILTER_KEY, next.length ? next : null);
          },
        });
      }
    }
    return rows;
  }

  rows() {
    if (this.kind === "filter") return this.filterRows();
    if (this.kind === "sort") return this.sortRows();
    if (this.kind === "agents") return this.agentRows();
    return this.choices();
  }

  // What a choice does: the menu closes first (and the picker keeps the keyboard if what it opens
  // takes it), the order closes and the panel keeps the keyboard, and the picker closes only for
  // something it ran, which asks for the keyboard back unless a new tab took it.
  choose(row, cx) {
    if (!row?.act || row.disabled) return;
    if (this.kind === "menu") {
      this.leave(Boolean(row.handsOn));
      return row.act(cx);
    }
    if (this.kind === "filter") {
      row.act(cx);
      if (!row.keep) this.leave(false); // the panel is still open under it, and takes the keyboard back
      return undefined;
    }
    if (this.kind === "sort") {
      row.act(cx);
      this.leave(false); // the panel is still open under it, and takes the keyboard back
      return undefined;
    }
    return row.act(cx);
  }

  render() {
    const t = theme();
    const rows = this.rows();
    const choices = rows.filter((r) => r.act && !r.disabled);
    const index = () => Math.min(Math.max(0, this.at), Math.max(0, choices.length - 1));
    const active = choices[index()];
    const head = this.kind === "filter" ? "Show only these statuses"
      : this.kind === "sort" ? "Sort the list"
      : this.kind === "agents" ? (this.issue ? `An agent on ${this.issue.key}` : "An agent")
        : this.issue ? `${this.issue.key}  ${this.issue.summary}` : "";
    const list = v_flex().id("jira-menu").track_focus(this.handle).w_full().min_h(0).p(5).bg(t.popover)
      .text_size(12.8).text_color(t.foreground)
      .on_key_down((e, cx) => {
        const at = index();
        if (e.key === "escape") this.leave();
        else if (!choices.length) { if (e.key === "enter") this.leave(); else return; }
        else if (e.key === "down") this.at = (at + 1) % choices.length;
        else if (e.key === "up") this.at = (at + choices.length - 1) % choices.length;
        else if (e.key === "enter") this.choose(choices[at], cx);
        else return;
        cx.stop_propagation();
        cx.notify();
      });
    if (!head) return list;
    list.child(div().px(8).pt(3).pb(4).text_size(11).text_color(t.dim).truncate().child(head));
    if (this.kind === "agents" && !choices.length) {
      list.child(div().px(8).py(8).text_size(12).text_color(this.why ? t.blocked : t.dim)
        .child(this.agents === null ? "Reading the agents…" : (this.why ? `The agents could not be read: ${this.why}` : "No agent is running or installed on this machine")));
    }
    // A filter with nothing to offer yet says so: the answer may still be on its way (the popup is
    // opened as it is asked for), or the Jira may list no status the token can see.
    if (this.kind === "filter" && !this.listed().length) {
      list.child(div().px(8).py(6).text_size(11.5).text_color(t.dim)
        .child(this.asked ? "Reading the statuses from Jira…" : "This Jira lists no statuses yet. Open the panel's list first, or refresh it and open this again."));
    }
    return list.children(rows.map((r) => this.row(t, r, active)));
  }

  // A row: a heading, or a choice with its icon (or its agent's, and its state).
  row(t, r, active) {
    if (r.section) {
      return div().px(8).pb(4).text_size(11).text_color(t.dim)
        .when(Boolean(r.rule), (el) => el.mt(3).pt(6).border_t(1).border_color(t.border))
        .when(Boolean(r.sub), (el) => el.pl(14).pt(4).text_size(10.5))
        .when(!r.rule && !r.sub, (el) => el.pt(3))
        .child(r.section);
    }
    const p = r.program ?? r.standing?.program;
    return h_flex().id(`jira-mi-${r.id}`).flex_none().h(ROW).px(8).gap(9).rounded(7).items_center()
      .when(r === active, (el) => el.bg(t.selected))
      .when(Boolean(r.disabled), (el) => el.opacity(0.4))
      .when(Boolean(r.act) && !r.disabled, (el) => el.hover((s) => s.bg(t.hover)).on_click((_e, cx) => this.choose(r, cx)))
      .when(Boolean(r.icon), (el) => el.child(svg(r.icon).size(14).flex_none().text_color(t.muted)))
      .when(Boolean(r.standing), (el) => el.child(div().size(7).flex_none().rounded(4)
        .bg(r.standing.status === "working" ? t.working ?? t.accent : r.standing.status === "blocked" ? t.blocked : t.done ?? t.ansi2)))
      .when(Boolean(p?.icon) && Boolean(p.tint), (el) => el.child(svg(p.icon).size(15).flex_none()))
      .when(Boolean(p?.icon) && !p.tint, (el) => el.child(image(p.icon).size(15).flex_none()))
      .child(div().flex_1().min_w(0).truncate().child(r.label))
      .when(Boolean(r.glyph), (el) => el.child(div().flex_none().font_family(mono()).text_size(11).text_color(t.dim).child(r.glyph)))
      .child(r.checked
        ? svg(CHROME("check")).size(14).flex_none().text_color(t.foreground)
        : div().max_w(132).flex_none().truncate().text_size(11).text_color(t.dim).child(r.hint ?? ""));
  }
}
