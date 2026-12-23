// The sidebar's right-click menus, opened as a popup with props { menu, target, keys }:
//   "space":  Herdr's space actions, a new conversation, opening the project in an editor, starting
//             and stopping its containers, and moving it between folders. target { id, name, git,
//             nested, kids, open: { path, dir, on } | null, stacks: [stack + { acting }], on, local,
//             folder? }
//   "folder": new space here, new subfolder, rename, move into another folder or out, remove. target { id }
//   "root":   new folder, new space, on target { machine?, info? } (else the shown space's machine).
//   "conversation": start an installed agent in the space (knownAgents, shared new-menu.agents cache);
//             target { id, name, on, folder }.
//   "selection": several picked spaces (Shift/Cmd/Ctrl click): move them to a folder, recolor them,
//             or close them (with a second-click confirm). target { ids }.
//   "confirm": a second click before a machine is disconnected or forgotten, or several spaces are
//             closed; target { name, action, info } or { kind: "close-spaces", ids }.
// Folders are per machine: a space moves only among its own machine's folders.
// ↑/↓ move, Enter runs, Esc closes. Drawn like Herdr's own menu.

import { div, svg, image } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle } from "gpui-base";
import { run, props, closeOverlay, openOverlay, theme, keys, spaces, shared, setShared, window, knownAgents } from "herdr";
import { formatShortcut } from "./shortcut.js";
import { applyStyle, quickChoices, removeImport, styleFor } from "./appearance.js";
import { customMark, ink, spaceTile, SYMBOLS } from "./marks.js";
import { PALETTE, lettersOn, markFill } from "./colors.js";
import * as model from "./model.js";
import * as opening from "./open.js";
import * as external from "./external-apps.js";
import * as stacks from "./stacks.js";
import * as sorting from "./sort-spaces.js";
import * as names from "./names.js";

const MOD = "spaces-sidebar";
// Herdr's icons, and this mod's own.
const OWN = new Set(["open", "play", "stop", "globe", "cloud"]);
const OWN_ICONS = new Set(["grip-vertical", "arrow-down-a-z"]);
const icon = (name) => (OWN.has(name) || OWN_ICONS.has(name) ? `mods/${MOD}/${name}.svg` : `mods/workspace-chrome/${name}.svg`);
const ROW = 31;
const MAX_HEIGHT = 560;
// More folders than this to move to, and their list scrolls.
const MANY = 7;

// A machine action asked from a popup, done by the sidebar: { name, action, info, at }.
export const MACHINE_ASK = "spaces-sidebar.machine-ask";

// Module memory is shared by the sidebar and its popups. The sidebar starts the lookup, and
// the popup captures that promise in init. A later right-click gets its own lookup.
let lastMenu = 0;
let adminerLookup;
export function openMenu(kind, target, keys) {
  const menuId = ++lastMenu;
  const projects = stacks.enabled() && target.local ? (target.stacks ?? []).filter(s => s.kind === "ddev" && s.state === "running") : [];
  adminerLookup = projects.length ? Promise.all(projects.map(async s => [s.id, await stacks.adminerUrl(s)])) : null;
  openOverlay({ mod: MOD, kind: "popup", width: 236, height: kind === "sort" ? 136 : MAX_HEIGHT, props: { menu: kind, menuId, target, keys } });
}

export function naming(p) {
  openOverlay({ mod: MOD, kind: "dialog", width: 440, height: 196, props: { naming: p } });
}

// The key bound to a command (or to it for this space, `name:id`), for the hint on the right,
// written as Herdr's menus write it.
function shortcut(name, id) {
  const bound = keys().find((b) => b.section === "global" && (b.action === name || (id && b.action === `${name}:${id}`)))?.keys;
  return formatShortcut(bound, window()?.platform === "macos");
}

function change(fn) {
  const m = model.load();
  fn(m);
  model.save(m);
}

// Rows: { label, icon, act, hint?, rule? (a line above), many? (one of a list that may be long),
// quick? (a row of recent colors or icons) }
// and { section } (a heading, not a choice).
function rows(p, apps, adminer, conv = {}) {
  if (p.menu === "sort") {
    const current = sorting.sortOf(shared(sorting.SORT_KEY)).id;
    return [
      { section: "Sort spaces" },
      ...sorting.SPACE_SORTS.map((s) => ({
        key: `sort-${s.id}`, label: s.label, icon: s.icon, checked: s.id === current,
        act: () => setShared(sorting.SORT_KEY, s.id),
      })),
    ];
  }
  const tg = p.target ?? {};
  if (p.menu === "conversation") {
    const list = conv?.agents;
    const installed = (list ?? []).filter((a) => a.installed);
    const choices = conv?.failed ? installed : [...installed, ...(list ?? []).filter((a) => !a.installed).slice(0, 2)];
    const where = tg.name ? ` in ${names.space(tg.name)}` : "";
    const start = (a) => () => run("tab.new", { space: tg.id, folder: tg.folder ?? undefined, argv: a.run });
    return [
      { section: `New conversation${where}` },
      ...(list == null && !conv?.failed ? [{ label: "Checking installed agents…", icon: "terminal" }] : []),
      ...(conv?.failed ? [{ label: "Could not check installed agents", icon: "terminal" }] : []),
      ...(Array.isArray(list) && !list.length ? [{ label: "No agents installed", icon: "terminal" }] : []),
      ...choices.map((a) => ({
        key: a.key, label: a.name, agent: a, disabled: !a.installed, hint: a.installed ? "" : "not installed",
        act: a.installed ? start(a) : undefined,
      })),
    ];
  }
  if (p.menu === "confirm") {
    if (tg.kind === "close-spaces") {
      const ids = Array.isArray(tg.ids) ? tg.ids : [];
      return [
        { section: `Close ${ids.length} spaces?` },
        { label: `Close ${ids.length} spaces`, icon: "x", hint: "all tabs close",
          act: () => { for (const id of ids) run("space.close", { id }); } },
        { label: "Cancel", icon: "chevron-left", act: () => {} },
      ];
    }
    const info = tg.info ?? {};
    const name = names.machine(tg.name ?? "");
    const what = tg.action === "forget" ? "Forget" : "Disconnect";
    return [
      { section: `${what} ${name}?` },
      { label: what, icon: "x", hint: tg.action === "forget" ? "leaves the sidebar" : "terminals keep running",
        act: () => setShared(MACHINE_ASK, { name: tg.name, action: tg.action, info, at: Date.now() }) },
      { label: "Cancel", icon: "chevron-left", act: () => {} },
    ];
  }
  const m = model.load();
  const worktree = (action, size) => () => openOverlay({ mod: "worktree", kind: "dialog", ...size, props: { space: tg.id, action } });
  const target = { id: tg.id, folder: p.menu === "folder", nested: Boolean(tg.nested) };
  const appearance = () => [
    { label: "Color & Icon…", icon: "layers",
      act: () => openOverlay({ mod: MOD, kind: "dialog", width: 400, height: 484, props: { appearance: target } }) },
    ...["color", "icon"].map(field => ({
      key: "quick-" + field, quick: field, items: quickChoices(field), target,
      act: value => applyStyle(target, { [field]: value }),
    })),
  ];
  const small = { width: 440, height: 260 };
  // Hide names: what the rows say; their acts use the real ones.
  const fake = names.hidden() ? names.folderNames(model.folders(m)) : null;
  // A folder as the lists name it: with the folders it is in ("Work / Clients").
  const shown = (id) => model.path(m, id, (g) => fake?.get(g.id) ?? g.name);
  if (p.menu === "selection") {
    const live = new Map(spaces().map((w) => [w.id, w]));
    const chosen = [...new Set(Array.isArray(tg.ids) ? tg.ids : [])].map((id) => live.get(id)).filter(Boolean);
    if (!chosen.length) return [{ section: "Selection" }, { label: "No spaces selected", icon: "folder" }];
    const machines = new Set(chosen.map((w) => w.machine ?? null));
    const mixed = machines.size > 1;
    const same = mixed ? undefined : [...machines][0];
    const inFolder = chosen.some((w) => model.folderOf(m, w.id));
    const folders = model.folders(m).filter((f) => (mixed ? machines.has(f.on) : f.on === same));
    const moveTo = (destFor) => () => change((m) => {
      for (const w of chosen) {
        const dest = destFor(w, m);
        if (dest) model.file(m, w.id, dest, { keys: p.keys ?? {} });
      }
    });
    const target = { id: chosen[0].id, folder: false };
    const recolor = (field, value) => {
      for (const w of chosen) applyStyle({ folder: false, id: w.id }, { [field]: value });
    };
    return [
      { section: `${chosen.length} spaces selected` },
      ...(inFolder ? [{ label: "Move to top level", icon: "minus", act: moveTo((w, now) => (model.folderOf(now, w.id) ? { folder: null } : null)) }] : []),
      ...(folders.length ? [
        { section: "Move to", rule: true },
        ...folders.map((f) => ({
          key: `sel-${f.id}`, label: shown(f.id) + (mixed && f.on ? ` · ${names.machine(f.on)}` : ""),
          icon: "folder", many: true,
          act: moveTo((w) => ((w.machine ?? null) === f.on ? { folder: f.id } : null)),
        })),
      ] : []),
      { section: "Color & Icon", rule: true },
      { key: "sel-color", quick: "color", items: quickChoices("color"), target, act: (value) => recolor("color", value) },
      { key: "sel-icon", quick: "icon", items: quickChoices("icon"), target, act: (value) => { if (SYMBOLS.includes(value)) recolor("icon", value); } },
      { label: `Close ${chosen.length} spaces…`, icon: "x", rule: true,
        act: () => openOverlay({ mod: MOD, kind: "popup", width: 260, height: 170,
          props: { menu: "confirm", menuId: ++lastMenu, target: { kind: "close-spaces", ids: chosen.map((w) => w.id) } } }) },
    ];
  }
  if (p.menu === "space") {
    const at = model.folderOf(m, tg.id);
    const opts = { kids: tg.kids ?? [], keys: p.keys ?? {} };
    const move = (dest) => () => change((m) => model.file(m, tg.id, dest, opts));
    const actions = tg.open ? external.choices(apps, tg.open, { reveal: false }) : [];
    return [
      { label: "Rename", icon: "square-pen", hint: shortcut("space.rename", tg.id), act: () => run("space.rename", { id: tg.id }) },
      { label: "New conversation…", icon: "terminal", act: () => openOverlay({ mod: MOD, kind: "popup", width: 260, height: 560,
        props: { menu: "conversation", menuId: ++lastMenu, target: { id: tg.id, name: tg.name ?? "", on: tg.on ?? null, folder: tg.folder ?? null } } }) },
      ...(tg.git ? [
        { label: "New worktree", icon: "git-branch", act: worktree("new", small) },
        { label: "Open worktree", icon: "git-branch", act: worktree("open", { width: 560, height: 480 }) },
      ] : []),
      ...(tg.git === "linked" ? [{ label: "Remove worktree", icon: "git-branch", act: worktree("remove", small) }] : []),
      ...appearance(),
      ...actions.map(({ id, label }, i) => ({
        label, icon: "open", rule: i === 0, act: () => opening.request({ app: id, ...tg.open }),
      })),
      // Keep browser links beside the particular project whose URLs they open.
      ...(stacks.enabled() ? tg.stacks ?? [] : []).flatMap((s, i) => {
        const up = s.state !== "stopped";
        const name = names.stack(s);
        const act = (op) => () => stacks.request({ op, on: tg.on ?? null, stacks: [s] });
        const links = [];
        if (tg.local && s.kind === "ddev" && up) {
          links.push(["Open site", s.url]);
          if (s.state === "running") links.push(["Open Mailpit", s.mailpit], ["Open Adminer", adminer?.get(s.id)]);
        }
        return [
          { key: s.id, label: `${up ? "Stop" : "Start"} ${name}`, icon: up ? "stop" : "play", rule: i === 0, hint: s.acting ?? "", act: s.acting ? () => {} : act(up ? "stop" : "start") },
          ...links.filter(([, url]) => stacks.webUrl(url)).map(([label, url]) => ({
            key: `${s.id}/${label}`, label, icon: "globe", hint: label === "Open site" && !names.hidden() ? url.replace(/^https?:\/\//i, "") : "",
            act: () => stacks.request({ op: "site", on: tg.on ?? null, url }),
          })),
        ];
      }),
      // A worktree space drawn under its repo's goes where that one goes.
      ...(tg.nested ? [] : [
        { section: "Move to", rule: true },
        ...model.foldersOn(m, model.machineOf(tg.id)).filter((f) => f.id !== at?.id).map((f) => ({ key: f.id, label: shown(f.id), icon: "folder", many: true, act: move({ folder: f.id }) })),
        // Out of a subfolder: into the folder holding it.
        ...(at ? [{ label: "Out of folder", icon: "minus", act: move(model.parentOf(m, at.id) ? { folder: model.parentOf(m, at.id) } : { folder: null, after: at.id }) }] : []),
        { label: "New folder…", icon: "folder-plus", act: () => naming({ title: "New folder", around: tg.id, ...opts }) },
      ]),
      { label: "Close", icon: "x", rule: true, hint: shortcut("space.close", tg.id), act: () => run("space.close", { id: tg.id }) },
      ...(apps?.settingsInstalled ? [{ label: "Configure external apps…", icon: "settings", rule: true,
        act: () => run("mod.open", { name: "herdgate-settings" }) }] : []),
    ];
  }
  if (p.menu === "folder") {
    const f = model.folder(m, tg.id);
    if (!f) return [];
    const up = model.parentOf(m, f.id);
    let outer = f.id; // the top-level folder it is in, for Top level: right after that one
    while (model.parentOf(m, outer)) outer = model.parentOf(m, outer);
    const moveTo = (dest) => () => change((m) => model.moveFolder(m, f.id, dest));
    // Any folder of its machine but itself, one inside it, and the one it is in now.
    const targets = model.foldersOn(m, f.on).filter((g) => g.id !== up && !model.within(m, g.id, f.id));
    const holds = f.spaces.length > 0 || model.subfolders(m, f.id).length > 0;
    return [
      { label: "New space here", icon: "plus", act: () => setShared(model.CREATE, { folder: f.id, at: Date.now() }) },
      { label: "New subfolder…", icon: "folder-plus", act: () => naming({ title: "New subfolder", parent: f.id, on: f.on }) },
      { label: "Rename", icon: "square-pen", act: () => naming({ title: "Rename folder", folder: f.id, value: f.name }) },
      ...appearance(),
      ...(targets.length || up ? [{ section: "Move to", rule: true }] : []),
      ...targets.map((g) => ({ key: g.id, label: shown(g.id), icon: "folder", many: true, act: moveTo({ into: g.id }) })),
      ...(up ? [{ label: "Top level", icon: "minus", act: moveTo({ after: outer }) }] : []),
      { label: "Remove folder", icon: "x", rule: true, hint: holds ? "contents stay" : "", remove: true, target, act: () => {
        change((m) => model.removeFolder(m, f.id));
        const styles = { ...shared("space.folders.styles") };
        if (styles[f.id]) {
          delete styles[f.id];
          setShared("space.folders.styles", styles);
        }
      } },
    ];
  }
  const on = tg.machine !== undefined ? tg.machine : spaces().find((s) => s.active)?.machine ?? null;
  const info = tg.info ?? {};
  const remote = typeof on === "string" && on !== "";
  const confirm = (action) => () => openOverlay({ mod: MOD, kind: "popup", width: 260, height: 170,
    props: { menu: "confirm", menuId: ++lastMenu, target: { name: on, action, info } } });
  const ask = (action) => () => setShared(MACHINE_ASK, { name: on, action, info, at: Date.now() });
  const connection = !remote ? []
    : info.disconnected ? [
        { label: "Connect", icon: "play", act: ask("connect") },
        { label: "Remove from the sidebar", icon: "x", act: ask("drop") },
      ] : [
        ...(info.rebuilt ? [{ label: "Connect", icon: "play", act: ask("rebuilt") }]
          : [{ label: "Reconnect", icon: "globe", act: ask("reconnect") }]),
        ...(info.target && !info.via ? [{ label: "Disconnect…", icon: "minus", act: confirm("disconnect") }] : []),
        { label: "Update hc there", icon: "cloud", act: ask("update") },
        { label: "Forget…", icon: "x", act: confirm("forget") },
      ];
  return [
    { label: "New folder", icon: "folder-plus", hint: names.machine(on) ?? "", act: () => naming({ title: on ? `New folder on ${names.machine(on)}` : "New folder", on }) },
    { label: "New space", icon: "plus", hint: shortcut("space.new"), act: () => run("space.new", { machine: on ?? "" }) },
    ...connection.map((r, i) => (i === 0 ? { ...r, rule: true, section: "Machine" } : r)),
  ];
}

export default class Menu {
  init(cx) {
    this.handle = cx.focus_handle();
    this.handle.focus();
    this.scroll = ScrollHandle.new();
    const p = props();
    if (p?.menu === "sort") this.selected = `sort-${sorting.sortOf(shared(sorting.SORT_KEY)).id}`;
    const lookup = p?.menuId === lastMenu && adminerLookup;
    if (lookup) cx.spawn(async cx => {
      const urls = await lookup;
      if (!stacks.enabled()) return;
      this.adminer = new Map(urls);
      cx.notify();
    });
    if (p?.menu === "space" && p.target?.open && !p.target.on) cx.spawn(async (cx) => {
      this.apps = await external.load(p.target.on);
      cx.notify();
    });
    if (p?.menu === "conversation") {
      const on = p.target?.on ?? null, cache = shared("new-menu.agents");
      const saved = cache && typeof cache === "object" ? cache[on ?? ""] : null;
      if (Array.isArray(saved)) this.agents = saved;
      cx.spawn(async (cx) => {
        try {
          const agents = await knownAgents({ on });
          this.agents = agents;
          setShared("new-menu.agents", { ...(shared("new-menu.agents") ?? {}), [on ?? ""]: agents });
        } catch { this.failed = true; }
        cx.notify();
      });
    }
  }

  close() {
    return removeImport(this.replaced);
  }

  render() {
    const t = theme();
    const p = props() ?? {};
    const list = rows(p, this.apps, this.adminer, { agents: this.agents, failed: this.failed });
    const choices = list.filter((r) => r.act);
    const at = Math.max(0, choices.findIndex(r => (r.key ?? r.label) === this.selected));
    const active = choices[at];
    const column = this.column ?? 0;
    const choose = (row, index = column) => {
      if (row.quick || row.remove) {
        const old = styleFor(row.target).icon;
        if (row.remove || row.quick === "icon") this.replaced = old;
        row.act(row.items?.[index]);
        closeOverlay(p.overlay);
      } else {
        closeOverlay(p.overlay);
        row.act();
      }
    };
    const quickRow = row => {
      const { color, icon: symbol } = styleFor(row.target);
      const folder = row.target.folder;
      const fill = folder && !color ? t.muted : markFill(t, color, !folder && lettersOn());
      const colors = row.quick === "color";
      return h_flex().h(ROW).flex_none().items_center().justify_between().px(5)
        .children(row.items.map((item, j) => {
          const selected = (colors ? color : symbol) === item;
          const bg = colors ? markFill(t, item, !folder && lettersOn()) : fill;
          return h_flex().id(row.key + j).size(28).rounded(6).items_center().justify_center()
            .border_1().border_color(active === row && column === j ? t.accent : "#00000000")
            .when(selected && !colors, el => el.bg(t.selected))
            .cursor_pointer().hover(s => s.bg(t.hover)).tooltip(colors ? PALETTE.find(([key]) => key === item)?.[1] ?? item : item)
            .on_click(() => choose(row, j))
            .child(colors ? h_flex().size(17).rounded(5).bg(bg).items_center().justify_center()
              .when(selected, el => el.child(svg(icon("check")).size(12).text_color(ink(bg))))
              : folder ? customMark(item, fill, 16) : spaceTile(item, fill));
        }));
    };
    const draw = (r, i) => r.quick ? quickRow(r) :
      v_flex()
        .flex_none()
        .when(Boolean(r.rule), (el) => el.child(div().mx(7).my(4).h(1).bg(t.border)))
        .child(r.section
          ? div().px(8).pt(3).pb(4).text_size(11).text_color(t.dim).child(r.section)
          : h_flex()
            .id(`mi-${i}`)
            .h(ROW)
            .px(8)
            .gap(9)
            .rounded(7)
            .items_center()
            .justify_between()
            .text_color(r.disabled || !r.act ? t.dim : t.foreground)
            .when(choices[at] === r, (el) => el.bg(t.selected))
            .when(!r.disabled && Boolean(r.act), (el) => el.hover((s) => s.bg(t.hover)).on_click(() => choose(r)))
            .child(r.agent
              ? (r.agent.icon ? (r.agent.tint ? svg(r.agent.icon).size(14).flex_none().text_color(t.muted) : image(r.agent.icon).size(14).flex_none()) : svg(icon("terminal")).size(14).flex_none().text_color(t.muted))
              : svg(icon(r.icon ?? "terminal")).size(14).flex_none().text_color(t.muted))
            .child(div().flex_1().min_w(0).truncate().child(r.label))
            .child(r.checked
              ? svg(icon("check")).size(14).flex_none().text_color(t.foreground)
              : div().max_w(112).truncate().text_size(11).text_color(t.dim).child(r.hint ?? "")));
    // Keep the root content-sized. Usually only the folder list needs to scroll. Several
    // projects with services can fill the menu on their own, so scroll all rows together then.
    const first = list.findIndex((r) => r.many);
    const many = list.filter((r) => r.many);
    const tall = list.reduce((h, r) => h + (r.rule ? 9 : 0) + (r.section ? 24 : ROW), 10);
    const long = tall - Math.max(0, many.length - MANY) * ROW > MAX_HEIGHT;
    let parts;
    if (long) {
      parts = [v_flex().id("mi-list").h(MAX_HEIGHT - 10).track_scroll(this.scroll).overflow_y_scrollbar().children(list.map(draw))];
    } else if (many.length > MANY) {
      parts = [
        ...list.slice(0, first).map(draw),
        v_flex().id("mi-folders").flex_none().h(MANY * ROW).track_scroll(this.scroll).overflow_y_scrollbar().children(many.map((r, j) => draw(r, first + j))),
        ...list.slice(first + many.length).map((r, j) => draw(r, first + many.length + j)),
      ];
    } else {
      parts = list.map(draw);
    }
    return v_flex()
      .id("menu")
      .track_focus(this.handle)
      .w_full()
      .min_h(0)
      .p(5)
      .bg(t.popover)
      .text_size(12.8)
      .on_key_down((e, cx) => {
        if (e.key === "down" || e.key === "up") {
          const next = choices[(at + (e.key === "down" ? 1 : -1) + choices.length) % choices.length];
          this.selected = next?.key ?? next?.label;
          if (!next?.quick) this.column = 0;
          if (long) this.scroll.scroll_to_item(list.indexOf(next));
          else if (next?.many && many.length > MANY) this.scroll.scroll_to_item(many.indexOf(next));
        } else if (active?.quick && (e.key === "left" || e.key === "right")) {
          const n = active.items.length;
          this.column = (column + (e.key === "right" ? 1 : n - 1)) % n;
        } else if (e.key === "enter") {
          if (active) choose(active);
        } else if (e.key === "escape") {
          closeOverlay(p.overlay);
        } else return;
        cx.stop_propagation();
        cx.notify();
      })
      .children(parts);
  }
}
