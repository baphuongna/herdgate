import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readJson } from "./files.mjs";

// Mods of a layout, however it names them: every block's mod, its link handlers, and the mods
// in its root slots (`toast`, `terminal_menu`).
export function layoutBlocks(n, mods = new Set()) {
  if (!n || typeof n !== "object") return mods;
  if (Array.isArray(n)) { n.forEach((c) => layoutBlocks(c, mods)); return mods; }
  if (typeof n.mod === "string") mods.add(n.mod);
  for (const v of Object.values(n)) if (v && typeof v === "object") layoutBlocks(v, mods);
  return mods;
}

// The root slots a layout fills with a mod, by name.
export const LAYOUT_SLOTS = { toast: "toast", terminal_menu: "pane menu" };

export function layoutMods(file) {
  const tree = JSON.parse(readFileSync(file, "utf8"));
  const mods = layoutBlocks(tree);
  for (const h of tree.link_handlers ?? []) if (typeof h === "string") mods.add(h);
  for (const k of Object.keys(LAYOUT_SLOTS)) if (typeof tree[k] === "string") mods.add(tree[k]);
  return mods;
}

export function layoutSlots(tree) {
  const slots = new Map(); // mod id → what the layout uses it for, beside its blocks
  for (const h of tree.link_handlers ?? []) if (typeof h === "string") slots.set(h, "link handler");
  for (const [k, label] of Object.entries(LAYOUT_SLOTS)) if (typeof tree[k] === "string") slots.set(tree[k], label);
  return slots;
}

// The layout in the home
//
// The bundled layout is the frame the panel mods sit in, and the copy in the home shows what is
// installed and nothing else. Herdr sets a whole layout aside when a shown block names a mod the
// home does not hold, so without this removing one package would take every other panel with it at
// the next start. A block whose package is not installed shows what Herdr's own `main` layout
// shows at that node, or is hidden where `main` has nothing; a container left with nothing to show
// goes with it; the root's toast, pane menu and link handlers drop a mod that is gone, and Herdr
// uses its own. Installing the package puts its blocks back as the bundle has them.

// Every node of a layout tree that has an id, by id, with its depth under the root (0) and the id
// of the node it is under (null at the root).
export function layoutNodes(tree) {
  const out = new Map();
  const walk = (n, depth, parent) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) { n.forEach((c) => walk(c, depth, parent)); return; }
    const id = typeof n.id === "string" ? n.id : null;
    if (id) out.set(id, { node: n, depth, parent });
    if (Array.isArray(n.children)) n.children.forEach((c) => walk(c, depth + 1, id ?? parent));
  };
  walk(tree, 0, null);
  return out;
}

// The bundled mods whose folder is in the home, as an apply leaves it: without what it removed (a
// dry run has not removed it yet), with the packages it installs.
export function installedMods(home, ctx, { installing = [], removed = [] } = {}) {
  const gone = new Set(removed);
  return new Set(ctx.mods.filter((m) => installing.includes(m.package) || (!gone.has(m.id) && existsSync(join(home, "mods", m.id)))).map((m) => m.id));
}

// Where a node names a mod: every object under it that holds a string `mod`, with the path to that
// object (nothing under `children`). `own` when it is the node's content, what a block shows.
export function modReferences(node, path = [], out = []) {
  if (!node || typeof node !== "object" || Array.isArray(node)) return out;
  if (typeof node.mod === "string") out.push({ path, key: path.join("."), obj: node, mod: node.mod, own: path.length === 1 && path[0] === "content" });
  for (const [k, v] of Object.entries(node)) if (k !== "children" && v && typeof v === "object") modReferences(v, [...path, k], out);
  return out;
}

const at = (node, path) => path.reduce((x, k) => (x == null ? undefined : x[k]), node);
const under = (node, id) => Array.isArray(node?.children) && node.children.some((c) => c?.id === id || under(c, id));

// What Herdr's own layout shows where the bundled layout names a mod: by node id and path, from
// the home's layouts/main.json once Herdr has written it, else from what the manifest keeps of it.
export function layoutFallbacks(home, ctx) {
  const own = layoutNodes(readJson(join(home, "layouts", "main.json"), null));
  const kept = ctx.manifest.layoutFallback ?? {};
  const bundled = new Set(ctx.mods.map((m) => m.id));
  const out = new Map();
  for (const [id, refs] of ctx.references) {
    for (const r of refs) {
      const back = own.size ? at(own.get(id)?.node, r.path) : kept[id]?.[r.key];
      if (typeof back?.mod === "string" && !bundled.has(back.mod)) {
        if (!out.has(id)) out.set(id, new Map());
        out.get(id).set(r.key, back);
      }
    }
  }
  return out;
}

const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** What the person clicked in a layout, as Herdr keeps it (`layouts/.state/<layout>.json`): by node id. */
export function layoutState(home, name) {
  return readJson(join(home, "layouts", ".state", `${name}.json`), {})?.nodes ?? {};
}

// Brings a layout tree in line with what the home holds: in place, node by node, and everything
// else in the file stays as the person has it. The packages in `installing` (being installed or
// updated now) have their blocks shown again as the bundle has them. Returns what changed.
export function deriveLayout(tree, ctx, { installed, installing = [], fallbacks = new Map(), state = {} }) {
  const changes = [];
  const nodes = layoutNodes(tree);
  const pkgOf = new Map(ctx.mods.map((m) => [m.id, m.package]));
  // What each block shows, by what is installed: the bundle's, Herdr's own in its place, or
  // hidden. Once more below for the blocks a package brings in, which name mods of other packages.
  const reconcile = (only) => {
    for (const [id, refs] of ctx.references) {
      const n = nodes.get(id)?.node;
      if (!n || (only && !only.has(id))) continue;
      for (const r of refs) {
        const holder = at(n, r.path); // the object that holds `mod`
        const has = installed.has(r.mod), back = fallbacks.get(id)?.get(r.key);
        if (has) {
          if (holder !== undefined && !sameJson(holder, r.obj)) { at(n, r.path.slice(0, -1))[r.path[r.path.length - 1]] = structuredClone(r.obj); changes.push({ id, mod: r.mod, change: "restored" }); }
          if (r.own && installing.includes(pkgOf.get(r.mod))) {
            if (!r.hidden && n.hidden === true) { delete n.hidden; changes.push({ id, mod: r.mod, change: "shown" }); }
            // A block the bundle ships hidden (a widget the person turns on in Settings → Features) is
            // left to them: said once, for a package that is being installed, unless it draws nothing
            // or the person has it on already (Herdr keeps that in layouts/.state).
            else if (r.hidden && r.obj.props?.headless !== true && n.hidden === true && state[id]?.hidden !== false) changes.push({ id, mod: r.mod, change: "kept-hidden" });
          }
        } else if (back) {
          if (!sameJson(holder, back)) { at(n, r.path.slice(0, -1))[r.path[r.path.length - 1]] = structuredClone(back); changes.push({ id, mod: r.mod, change: "fallback", fallback: back.mod }); }
        } else if (r.own) {
          if (n.hidden !== true) { n.hidden = true; changes.push({ id, mod: r.mod, change: "hidden" }); }
        } else if (holder !== undefined) {
          // A reference inside the node (a pane header) with nothing of Herdr's to show in its place.
          delete holder.mod;
          changes.push({ id, mod: r.mod, change: "dropped", nested: true });
        }
      }
    }
  };
  const bundle = layoutNodes(ctx.layoutTree);
  // Mods an earlier release of the bundle named in the layout and no longer ships (the hide-names
  // package): a block, or a reference inside a block (a pane header), that still names one takes
  // what the bundle has at the same place — Herdr's own mod, or the mod that replaced it — and
  // shows again if the old mod's absence had hidden it; a root slot naming one goes, so Herdr uses
  // its own. The person's other choices stay. Before reconcile, so a replacement whose package is
  // not installed falls back to Herdr's own too.
  const gone = new Set(ctx.gone ?? []);
  if (gone.size) {
    for (const [id, { node: n }] of nodes) {
      const b = bundle.get(id)?.node;
      if (!b) continue;
      let swapped = false;
      for (const r of modReferences(b)) {
        if (gone.has(r.mod)) continue;
        const holder = at(n, r.path);
        if (!holder || typeof holder !== "object" || typeof holder.mod !== "string" || !gone.has(holder.mod)) continue;
        const old = holder.mod;
        at(n, r.path.slice(0, -1))[r.path[r.path.length - 1]] = structuredClone(r.obj);
        changes.push({ id, mod: old, change: "gone", to: r.mod });
        swapped = true;
      }
      if (swapped && n.hidden === true && b.hidden !== true) delete n.hidden;
    }
    for (const k of Object.keys(LAYOUT_SLOTS)) {
      const mod = tree[k];
      if (typeof mod === "string" && gone.has(mod)) {
        delete tree[k];
        changes.push({ key: k, mod, change: "dropped" });
      }
    }
  }
  reconcile();
  // The blocks a package brought in this round, to reconcile once more below.
  const brought = new Set();
  // A block an earlier release gave the home that nothing draws now (`layoutRetired`) goes when
  // its mod is gone, whatever package the command is about: left in place it kept its 62 px over
  // Spaces with the mod removed, and drew the old rows there again when it came back (#19).
  for (const [id, mod] of Object.entries(ctx.retired ?? {})) {
    const found = nodes.get(id);
    if (!found || found.node.content?.mod !== mod || installed.has(mod) || found.parent === null || !nodes.has(found.parent)) continue;
    const holder = nodes.get(found.parent).node, i = holder.children?.indexOf(found.node) ?? -1;
    if (i < 0) continue;
    holder.children.splice(i, 1);
    nodes.delete(id);
    changes.push({ id, mod, change: "retired" });
  }
  // A package being installed or updated brings what the bundle has and the home's copy lacks — a
  // block a later release added — under the node the bundle has it under, at its place; and takes
  // out the blocks the manifest names as retired (`layoutRetired`: the id and the mod an earlier
  // release gave them), which nothing draws now. Only while that package is the one being
  // installed or updated: the rest of the file is the person's.
  // A bundle node's own mod, or the one a block inside it shows (a row the bundle added around blocks).
  const shows = (id, mod) => {
    if (ctx.references.get(id)?.some((r) => r.own && r.mod === mod)) return true;
    const own = new Set([...ctx.references].filter(([, refs]) => refs.some((r) => r.own && r.mod === mod)).map(([key]) => key));
    return [...bundle.values()].some(({ node }) => own.has(node.id) && under(bundle.get(id)?.node, node.id));
  };
  for (const m of ctx.mods) {
    if (!installing.includes(m.package)) continue;
    // The retired blocks go first: an index in the bundle counts them, and a row put where they
    // still are would land one place too high once they are gone (the sidebar's last row over the lists).
    for (const [id, mod] of Object.entries(ctx.retired ?? {})) {
      if (mod !== m.id) continue;
      const found = nodes.get(id);
      if (!found || found.node.content?.mod !== mod || found.parent === null || !nodes.has(found.parent)) continue;
      const holder = nodes.get(found.parent).node, i = holder.children?.indexOf(found.node) ?? -1;
      if (i < 0) continue;
      holder.children.splice(i, 1);
      nodes.delete(id);
      changes.push({ id, mod, change: "retired" });
    }
    for (const [id, where] of ctx.places ?? []) {
      if (nodes.has(id) || where.parent === null || !nodes.has(where.parent)) continue;
      if (!shows(id, m.id)) continue;
      const holder = nodes.get(where.parent).node;
      if (!Array.isArray(holder.children)) continue;
      // Where the bundle has it among the siblings the home has too, not at the bundle's index: the
      // home may lack the ones before it, or have earlier releases' blocks the bundle does not.
      const siblings = bundle.get(where.parent)?.node?.children ?? [];
      const after = siblings.slice(0, where.index).map((c) => c?.id);
      const before = siblings.slice(where.index + 1).map((c) => c?.id);
      let at = holder.children.length;
      for (const [i, c] of holder.children.entries()) if (after.includes(c?.id)) at = i + 1;
      for (const [i, c] of holder.children.entries()) if (before.includes(c?.id)) { at = Math.min(at, i); break; }
      const added = structuredClone(bundle.get(id).node);
      holder.children.splice(at, 0, added);
      // The whole subtree is in the home now, so a later mod of this package does not add a block it brought.
      for (const [k, { node: sub, depth: d, parent: p }] of layoutNodes(added)) { nodes.set(k, { node: sub, depth: nodes.get(where.parent).depth + d, parent: k === id ? where.parent : p }); brought.add(k); }
      changes.push({ id, mod: m.id, change: "added" });
      // The bundle now nests blocks the home had at this same level (an earlier release's flat
      // row: `sidebar-footer` beside the row that is the bundle's last one). Two nodes with one id
      // is a layout Herdr cannot key its sizes to, and it draws both. The nested copy is the one
      // the bundle has, so the old sibling goes.
      const inside = new Set([...layoutNodes(added).keys()].filter((k) => k !== id));
      for (const c of holder.children.filter((c) => c !== added && typeof c?.id === "string" && inside.has(c.id))) {
        holder.children.splice(holder.children.indexOf(c), 1);
        // The node of that id is the subtree's now (registered above); it stays, to be reconciled below.
        changes.push({ id: c.id, mod: modReferences(c).find((r) => r.own)?.mod ?? m.id, change: "moved" });
      }
    }
  }
  // The blocks a package brought in name the bundle's mods, other packages' among them: a row
  // installed while its footer's package is not names a mod that is not there (the owner's home:
  // hide-names removed, agent-usage installed, a footer nothing could draw). What each of them
  // shows is settled once more, by what is installed.
  if (brought.size) reconcile(brought);
  // A container the bundle shows goes when nothing in it is shown, and comes back with the first.
  // A container with no children is a spacer: it is shown by itself.
  const shown = (n) => n.hidden !== true && (!Array.isArray(n.children) || n.children.length === 0 || n.children.some(shown));
  for (const c of [...ctx.containers].sort((x, y) => y.depth - x.depth)) {
    const n = nodes.get(c.id)?.node;
    if (!n || c.hidden || !Array.isArray(n.children) || n.children.length === 0) continue;
    if (n.children.some(shown)) {
      if (n.hidden === true) { delete n.hidden; changes.push({ id: c.id, change: "shown" }); }
    } else if (n.hidden !== true) {
      n.hidden = true;
      changes.push({ id: c.id, change: "hidden" });
    }
  }
  // The root's slots and link handlers.
  for (const k of ["toast", "terminal_menu"]) {
    const mod = ctx.refs[k];
    if (!mod) continue;
    if (installed.has(mod)) {
      if (tree[k] !== mod && (tree[k] === undefined || pkgOf.has(tree[k]))) { tree[k] = mod; changes.push({ key: k, mod, change: "restored" }); }
    } else if (pkgOf.has(tree[k])) {
      delete tree[k];
      changes.push({ key: k, mod, change: "dropped" });
    }
  }
  const handlers = ctx.refs.link_handlers;
  if (handlers.length) {
    const now = Array.isArray(tree.link_handlers) ? tree.link_handlers : [];
    const next = [...handlers.filter((m) => installed.has(m)), ...now.filter((m) => !handlers.includes(m) && (installed.has(m) || !pkgOf.has(m)))];
    if (!sameJson(now, next)) {
      if (next.length) tree.link_handlers = next; else delete tree.link_handlers;
      for (const m of handlers) {
        if (installed.has(m) ? !now.includes(m) : now.includes(m)) changes.push({ key: "link_handlers", mod: m, change: installed.has(m) ? "restored" : "dropped" });
      }
    }
  }
  return changes;
}
