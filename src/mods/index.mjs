// herdgate mods — the Herdr app mods bundled with this package under herdapp/ (the Herdgate
// mods collection). The feature has three actions: install, update and remove. In a terminal it is
// one live list of what the Herdr home holds; the same steps exist as plain commands. The unit is
// a package: a named command touches that package and nothing else. Installing and updating write
// the Herdr home, merge keys, keep the layout in step with what is installed, and Herdr reloads
// the mods as files change: nothing to restart or choose.
import { createHash } from "node:crypto";
import { app, appLive, checkModAsync, herdrVersion, versionLabel } from "./herdr-app.mjs";
export { checkMod, herdrVersion } from "./herdr-app.mjs";
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { emitKeypressEvents } from "node:readline";
import { basename, dirname, join, relative, resolve } from "node:path";

import { ROOT, TREE, MANIFEST, DB_BINARY, DB_NOTICES, readJson, shipped, databaseRuntimeAssets } from "./files.mjs";
import { QUOTA_PACKAGE, quotaNotes, setupQuota } from "./quota-setup.mjs";
import { layoutMods, layoutBlocks, layoutSlots, layoutNodes, modReferences, deriveLayout, installedMods, layoutFallbacks, layoutState } from "./layout.mjs";

export { shipped, databaseRuntimeAssets } from "./files.mjs";
export { quotaNotes, setupQuota, QUOTA_ONLINE_KEYS } from "./quota-setup.mjs";
export * from "./layout.mjs";

const KEYS_BACKUP = "keys.json.bak-herdgate";

export const HELP = `usage: herdgate mods [options]          live list in a terminal: ↑ ↓ move, space marks install/update/remove, ↵ applies, q leaves
  herdgate mods list [--json]           installed or not, new version and version of every mod
  herdgate mods install [name ...]      install packages (all without a name) and show them in Herdr
  herdgate mods update [name ...]       replace installed packages with the newest bundled copy
  herdgate mods remove [name ...]       remove installed packages (all without a name, or "all")
  herdgate mods help                    this help

  A name is a package (git-panel, file-editor, agent-usage) or one of its mods (go-to, editor-links).
  A named command touches that package only. A package that sits in the herdgate-mods layout
  (git-panel, agent-usage, spaces-sidebar, …) brings the layout when the home has none and shows in it.
  The layout shows what is installed: a block whose package is gone shows Herdr's own panel again
  or stays hidden, so removing one leaves the rest. install and update merge keys.json (your
  bindings stay); Herdr reloads the mods live. Installing or updating agent-usage also sets up its
  quota helpers: the Claude Code statusLine when none is set, the Pi quota extension, and the
  Codex/Agy/Copilot/Pi online-check switches when they are unset. Old names from earlier releases are
  cleaned up; Herdr's own mods are never touched.
  --app-home <dir>   the Herdr home (default: $HERDR_APP_HOME, else ~/.config/herdr-app)
  --json             machine-readable output (same checks and exit status)
  --dry-run          show what would change, change nothing
  --no-check         skip \`herdr-app check\` after installing or updating`;

// ---------------------------------------------------------------------------
// The bundled tree

function walk(dir, base = dir, out = []) {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    if (!shipped(ent.name)) continue;
    const p = join(dir, ent.name);
    if (ent.isDirectory()) walk(p, base, out);
    else if (ent.isFile()) out.push(relative(base, p));
  }
  return out.sort();
}

function fingerprints(dir) {
  const out = new Map();
  for (const rel of walk(dir)) out.set(rel, createHash("sha1").update(readFileSync(join(dir, rel))).digest("hex"));
  return out;
}

function databaseRuntime(src) {
  if (basename(src) !== "database-explorer") return null;
  const file = join(ROOT, databaseRuntimeAssets[0]);
  return statSync(file, { throwIfNoEntry: false })?.isFile() ? file : null;
}

// "missing" | "same" | "differs" — the bundled folder against the one in the Herdr home.
export function compare(src, dest) {
  if (!existsSync(dest)) return "missing";
  const runtime = databaseRuntime(src);
  if (runtime) {
    const bundled = [runtime, join(dirname(runtime), DB_NOTICES)];
    for (const file of bundled) {
      if (!existsSync(file)) continue;
      const installed = join(dest, ".runtime", basename(file));
      const st = statSync(installed, { throwIfNoEntry: false });
      if (!st?.isFile() || (file === runtime && process.platform !== "win32" && !(st.mode & 0o100))) return "differs";
      if (st.size !== statSync(file).size || !readFileSync(file).equals(readFileSync(installed))) return "differs";
    }
  }
  const a = fingerprints(src), b = fingerprints(dest);
  return a.size === b.size && [...a].every(([k, v]) => b.get(k) === v) ? "same" : "differs";
}

// Every mod under herdapp/packages/*/mods/*/, joined with mods.manifest.json. Read when a
// command needs it, so importing this module never fails.
export function discover() {
  const packagesDir = join(TREE, "packages");
  if (!existsSync(packagesDir)) {
    throw new Error(`no Herdr mods under ${TREE}: this herdgate copy was staged without herdapp/ (releases from before the mods shipped). Reinstall from the npm package (npx --yes @bom0792/herdgate@latest install) or run from a checkout`);
  }
  const manifest = JSON.parse(readFileSync(MANIFEST, "utf8"));
  const layoutName = manifest.layout;
  const layoutFile = join(TREE, "layouts", `${layoutName}.json`);
  const layoutTree = existsSync(layoutFile) ? JSON.parse(readFileSync(layoutFile, "utf8")) : null;
  const inLayout = layoutTree ? layoutBlocks(layoutTree) : new Set();
  const slots = layoutTree ? layoutSlots(layoutTree) : new Map();
  const byMod = new Map(); // mod id → what the manifest says
  for (const p of manifest.packages) {
    for (const m of p.mods ?? []) {
      const id = typeof m === "string" ? m : m.id;
      byMod.set(id, {
        herdr: (typeof m === "object" && m.herdr) || p.herdr || manifest.builtFor,
        summary: p.summary ?? "", needs: p.needs ?? [],
      });
    }
  }
  const mods = [];
  // The feature page of each package: the copy under herdapp/, shipped with this package.
  const docs = new Map();
  for (const p of manifest.packages) {
    if (p.docs) docs.set(p.name, { file: join(TREE, p.docs), rel: p.docs });
  }
  for (const pkg of readdirSync(packagesDir).sort()) {
    const dir = join(packagesDir, pkg, "mods");
    if (!existsSync(dir)) continue;
    for (const id of readdirSync(dir).sort()) {
      const d = join(dir, id);
      if (!existsSync(join(d, "mod.json"))) continue;
      const meta = JSON.parse(readFileSync(join(d, "mod.json"), "utf8"));
      const facts = byMod.get(id) ?? { herdr: manifest.builtFor, summary: "", needs: [] };
      const where = [];
      if (inLayout.has(id)) where.push("layout");
      if (slots.has(id)) where.push(slots.get(id));
      if (meta.palette) where.push("palette");
      if (meta.overlay) where.push("overlay");
      mods.push({
        package: pkg, id, dir: d, title: meta.title ?? id, version: typeof meta.version === "string" ? meta.version : null,
        hasMain: existsSync(join(d, "main.js")),
        where: where.join("+") || "keys", herdr: facts.herdr, summary: facts.summary, needs: facts.needs,
      });
    }
  }
  // What the bundled layout says about the bundled mods, by node id: where each node names one (its
  // content, or a reference inside it such as a pane header), the containers a block can leave
  // empty, and the mods its root names.
  const bundled = new Map(mods.map((m) => [m.id, m]));
  const references = new Map(), containers = [], places = new Map();
  for (const [id, { node, depth }] of layoutNodes(layoutTree)) {
    const refs = modReferences(node).filter((r) => bundled.has(r.mod));
    if (refs.length) references.set(id, refs.map((r) => ({ path: r.path, key: r.key, own: r.own, mod: r.mod, obj: structuredClone(r.obj), hidden: node.hidden === true, depth })));
    if (Array.isArray(node.children)) containers.push({ id, depth, hidden: node.hidden === true });
    if (Array.isArray(node.children)) node.children.forEach((c, index) => { if (c && typeof c.id === "string") places.set(c.id, { parent: id, index }); });
  }
  const refs = {
    toast: bundled.has(layoutTree?.toast) ? layoutTree.toast : null,
    terminal_menu: bundled.has(layoutTree?.terminal_menu) ? layoutTree.terminal_menu : null,
    link_handlers: (layoutTree?.link_handlers ?? []).filter((m) => bundled.has(m)),
  };
  const named = layoutTree ? layoutMods(layoutFile) : new Set();
  const layoutPkgs = new Set(mods.filter((m) => named.has(m.id)).map((m) => m.package));
  return { manifest, layoutName, layoutFile, layoutTree, mods, docs, references, containers, places, refs, layoutPkgs, retired: manifest.layoutRetired ?? {}, gone: manifest.layoutGone?.mods ?? [], packages: [...new Set(mods.map((m) => m.package))] };
}

// A package's own keys, when it has any.
function keysFile(pkg) {
  const f = join(TREE, "packages", pkg, "keys.json");
  return existsSync(f) ? f : null;
}

// ---------------------------------------------------------------------------
// The Herdr home

export function homeDir(env) {
  if (env.HERDR_APP_HOME) return env.HERDR_APP_HOME;
  // herdr-app keeps the same home everywhere: ~/.config/herdr-app ("Home:" line in `herdr-app --help`).
  return join(homedir(), ".config", "herdr-app");
}

// The layout Herdr shows: shared.json's "layout" (Herdr writes it when the layout changes).
function currentLayout(home) {
  const sh = readJson(join(home, "shared.json"), {});
  return typeof sh?.layout === "string" ? sh.layout : null;
}

// The mods Herdr itself installed (installed.json): never touched here.
function herdrsOwn(home) {
  const list = readJson(join(home, "installed.json"), {});
  return new Set(Object.keys(list ?? {}).filter((k) => !k.startsWith("layout:")));
}

function modVersion(dir) {
  const v = readJson(join(dir, "mod.json"), {})?.version;
  return typeof v === "string" && v ? v : null;
}

// "same" / "differs" / "missing" plus the version in the Herdr home and whether the installed copy
// is behind the bundle (a new version, a hand edit, or a missing mod of a package).
export function installedState(home, mods) {
  return mods.map((m) => {
    const dest = join(home, "mods", m.id);
    const status = compare(m.dir, dest);
    const installedVersion = status === "missing" ? null : modVersion(dest);
    const versionDiff = !!m.version && (!installedVersion || cmpVersion(installedVersion, m.version) < 0);
    const outdated = status !== "missing" && (status === "differs" || versionDiff);
    return { ...m, status, installedVersion, installed: status !== "missing", outdated };
  });
}

// Every folder under <home>/mods with its origin: "herdgate" (bundled here; same or changed),
// "herdr" (listed in installed.json) or "other".
export function foreignMods(home, bundled) {
  const dir = join(home, "mods");
  if (!existsSync(dir)) return [];
  const own = herdrsOwn(home);
  const known = new Map(bundled.map((m) => [m.id, m]));
  return readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => {
    const d = join(dir, e.name);
    const b = known.get(e.name);
    let size = 0;
    for (const rel of walk(d)) { try { size += statSync(join(d, rel)).size; } catch { /* gone meanwhile */ } }
    return {
      id: e.name, origin: b ? "herdgate" : own.has(e.name) ? "herdr" : "other",
      status: b ? compare(b.dir, d) : null, hasMain: existsSync(join(d, "main.js")),
      version: modVersion(d), title: readJson(join(d, "mod.json"), {}).title ?? e.name, size,
    };
  }).sort((a, b) => a.id.localeCompare(b.id));
}

// ---------------------------------------------------------------------------
// Herdr itself

export function cmpVersion(a, b) {
  const pa = String(a).split(".").map(Number), pb = String(b).split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

// ---------------------------------------------------------------------------
// Changes

function copyMod(src, dest, dry) {
  if (dry) return;
  const runtime = databaseRuntime(src);
  // Keep the installed engine if updating from an unbuilt checkout. Make the
  // executable ready before copying the manifest that Herdr watches for.
  if (basename(src) === "database-explorer" && !runtime && existsSync(join(dest, ".runtime", DB_BINARY))) {
    for (const entry of readdirSync(dest)) if (entry !== ".runtime") rmSync(join(dest, entry), { recursive: true, force: true });
  } else {
    rmSync(dest, { recursive: true, force: true });
  }
  if (runtime) {
    const dir = join(dest, ".runtime");
    const binary = join(dir, DB_BINARY);
    mkdirSync(dir, { recursive: true });
    copyFileSync(runtime, binary);
    if (process.platform !== "win32") chmodSync(binary, 0o755);
    const notices = join(dirname(runtime), DB_NOTICES);
    if (existsSync(notices)) copyFileSync(notices, join(dir, DB_NOTICES));
  }
  cpSync(src, dest, { recursive: true, filter: (p) => shipped(basename(p)) });
}

// The bindings a package wrote in earlier releases (the manifest's `keysRenamed`, by section and
// key, with the actions they had), so a home's binding that still holds one of them can follow
// the package. By keys.json section and key.
function renamedKeys(pkg) {
  const out = new Map();
  const p = readJson(MANIFEST, {}).packages?.find((x) => x.name === pkg);
  for (const [section, keys] of Object.entries(p?.keysRenamed ?? {})) {
    if (section === "$comment" || !keys || typeof keys !== "object") continue;
    for (const [key, was] of Object.entries(keys)) if (Array.isArray(was)) out.set(`${section}\u0000${key}`, was);
  }
  return out;
}

// Merge keys.json files into the home's keys.json, key by key: a binding that is set stays, and is
// reported — unless it is one an earlier release of the same package wrote (`keysRenamed`): that
// one follows the package. The first merge that changes the file keeps a copy of it as it was.
export function mergeKeys(home, files, dry) {
  const target = join(home, "keys.json");
  const current = readJson(target, {});
  const before = JSON.stringify(current);
  const added = [], kept = [], moved = [];
  for (const f of files) {
    const renamed = renamedKeys(basename(dirname(f)));
    for (const [section, keys] of Object.entries(readJson(f, {}))) {
      current[section] ??= {};
      for (const [key, action] of Object.entries(keys ?? {})) {
        if (current[section][key] !== undefined) {
          if (current[section][key] === action) continue;
          const was = renamed.get(`${section}\u0000${key}`) ?? [];
          if (was.includes(current[section][key])) {
            moved.push(`${key} in "${section}": ${current[section][key]} → ${action}`);
            current[section][key] = action;
          } else kept.push(`${key} in "${section}": yours is ${current[section][key]}`);
        } else {
          current[section][key] = action;
          added.push(`${key} → ${action}`);
        }
      }
    }
  }
  const changed = JSON.stringify(current) !== before;
  if (changed && !dry) {
    mkdirSync(home, { recursive: true });
    if (existsSync(target) && !existsSync(join(home, KEYS_BACKUP))) copyFileSync(target, join(home, KEYS_BACKUP));
    writeFileSync(target, JSON.stringify(current, null, 2) + "\n");
  }
  return { added, kept: [...new Set(kept)], moved, changed };
}

// The keys line of a command or an apply.
const keysLine = (k, word = "bindings ") => `keys.json: ${k.added.length} ${word}added${k.kept.length ? `, ${k.kept.length} of yours kept (${k.kept.join("; ")})` : ""}${k.moved?.length ? `, ${k.moved.length} follow${k.moved.length === 1 ? "s" : ""} ${k.moved.length === 1 ? "its" : "their"} package (${k.moved.join("; ")})` : ""}${k.changed ? "" : " (nothing to change)"}`;

// ---------------------------------------------------------------------------
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

// Herdr reads the layout again as its file changes; one it cannot apply it sets aside and says why
// in `status` and in layout.error. Watched for only while the app runs; then the file as it was
// goes back, so the next start does not fall back to Herdr's default layout. The reason, or null.
function layoutRejected(home, name, before) {
  if (!appLive(home)) return null;
  const file = join(home, "layouts", `${name}.json`);
  for (const ms of [400, 450, 600]) {
    pause(ms);
    const r = app(home, "status");
    const line = `${r.stdout}${r.stderr}`.split("\n").find((l) => l.includes(`layouts/${name}.json`) && /not applied/.test(l));
    if (line) {
      if (before !== null) writeFileSync(file, before); else rmSync(file, { force: true });
      return line.trim().replace(/^"|",?$/g, "");
    }
  }
  return null;
}

// Makes the layout the one Herdr shows. From Herdr's default (`main`, or nothing chosen yet) it
// always does; `force` also takes the window off a layout of the person's own. A window already on
// it is left alone: switching to the same layout would start every mod over.
function activateLayout(home, name, { force = false, dry = false } = {}) {
  const current = currentLayout(home) ?? "main";
  if (current === name) return { active: true, how: "already", out: null };
  if (!force && current !== "main") return { active: false, how: null, out: current };
  if (appLive(home)) {
    if (dry) return { active: true, how: "live", out: null };
    const r = app(home, "do", "layout.switch", JSON.stringify({ name }));
    const ok = r.status === 0;
    return { active: ok, how: "live", out: ok ? null : `${r.stdout}${r.stderr}`.trim() };
  }
  if (dry) return { active: true, how: "file", out: null };
  // App closed: the files are ours to write; Herdr reads shared.json at start.
  const sh = readJson(join(home, "shared.json"), {});
  sh.layout = name;
  mkdirSync(home, { recursive: true });
  writeFileSync(join(home, "shared.json"), JSON.stringify(sh, null, 2) + "\n");
  return { active: true, how: "file", out: null };
}

// A saved hide in layouts/.state/<layout>.json outlives the layout file: Herdr applies it again
// on the next start even after `install` removed `hidden` from the block. A package being
// installed or updated takes its bundle-shown blocks back, including that saved hide. Only the
// saved `hidden` flag is removed; sizes and other nodes stay as the person left them.
function clearShownState(home, ctx, tree, installing, { dry = false } = {}) {
  if (!installing.length) return [];
  const stateFile = join(home, "layouts", ".state", `${ctx.layoutName}.json`);
  const raw = readJson(stateFile, null);
  if (!raw?.nodes) return [];
  const bundle = layoutNodes(ctx.layoutTree), nodes = layoutNodes(tree);
  const pkgOf = new Map(ctx.mods.map((m) => [m.id, m.package]));
  const ids = [];
  for (const [id, refs] of ctx.references) {
    if (raw.nodes[id]?.hidden !== true) continue;
    const b = bundle.get(id)?.node, n = nodes.get(id)?.node;
    if (!b || b.hidden === true || n?.hidden === true) continue;
    if (!refs.some((r) => r.own && installing.includes(pkgOf.get(r.mod)))) continue;
    ids.push(id);
  }
  if (!ids.length || dry) return ids;
  if (appLive(home)) {
    for (const id of ids) app(home, "do", "layout.show", JSON.stringify({ id }));
    return ids;
  }
  const next = structuredClone(raw);
  for (const id of ids) {
    delete next.nodes[id].hidden;
    if (!Object.keys(next.nodes[id]).length) delete next.nodes[id];
  }
  writeFileSync(stateFile, JSON.stringify(next, null, 2) + "\n");
  return ids;
}

// A saved node state (`layouts/.state/<layout>.json`) outlives the layout file and the mods: an
// id the layout no longer has, or a size saved for a block now showing Herdr's own in place of a
// bundle mod (the Agents block at 0 px after its mods came out, so the list is not drawn at all),
// is applied over the layout and wins. Those entries go; sizes of blocks that still show what the
// bundle has stay as the person left them.
function pruneState(home, ctx, tree, { dry = false } = {}) {
  const stateFile = join(home, "layouts", ".state", `${ctx.layoutName}.json`);
  const raw = readJson(stateFile, null);
  if (!raw?.nodes) return [];
  const nodes = layoutNodes(tree), bundle = layoutNodes(ctx.layoutTree);
  const next = structuredClone(raw);
  const pruned = [];
  for (const [id, st] of Object.entries(raw.nodes)) {
    const n = nodes.get(id)?.node;
    if (!n) { delete next.nodes[id]; pruned.push(id); continue; }
    const shown = n.content?.mod, bundled = bundle.get(id)?.node?.content?.mod;
    if (st && typeof st === "object" && "size" in st && shown !== bundled) {
      delete next.nodes[id].size;
      if (!Object.keys(next.nodes[id]).length) delete next.nodes[id];
      pruned.push(id);
    }
  }
  if (!pruned.length || dry) return pruned;
  writeFileSync(stateFile, JSON.stringify(next, null, 2) + "\n");
  return pruned;
}

// What one command did to the layout in the home: nothing (the home has none and the command does
// not bring it), installed, updated to follow what is installed, or replaced from the bundle (with
// no names, `update` and `install` bring it back to the bundle). `activate` is "force", "default"
// or null. A dry run writes nothing and says what would happen.
export function syncLayout(home, ctx, { dry = false, installing = [], removed = [], create = false, regenerate = false, activate = null } = {}) {
  if (!ctx.layoutTree) return null;
  const file = join(home, "layouts", `${ctx.layoutName}.json`);
  const before = existsSync(file) ? readFileSync(file, "utf8") : null;
  if (before === null && !create) return null;
  let tree = null;
  if (before !== null && !regenerate) { try { tree = JSON.parse(before); } catch { tree = null; } }
  // From the bundle when the home has no copy, when it is brought back to the bundle, or when the
  // copy is no longer JSON.
  const fromBundle = tree === null;
  if (fromBundle) tree = structuredClone(ctx.layoutTree);
  const derived = deriveLayout(tree, ctx, {
    installed: installedMods(home, ctx, { installing, removed }), installing, fallbacks: layoutFallbacks(home, ctx),
    state: layoutState(home, ctx.layoutName),
  });
  const text = `${JSON.stringify(tree, null, 2)}\n`;
  const state = before === null ? "installed" : fromBundle ? (text === before ? "same" : "replaced") : derived.some((c) => c.change !== "kept-hidden") ? "updated" : "same";
  // What a layout that is created shows is worth saying; a replacement is one line, not the difference from the bundle.
  const changes = fromBundle && before !== null ? [] : derived;
  const report = { name: ctx.layoutName, file, state, changes, active: null, how: null, out: null, rejected: null };
  if (state !== "same" && !dry) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    report.rejected = layoutRejected(home, ctx.layoutName, before);
    if (report.rejected) return report;
  }
  clearShownState(home, ctx, tree, installing, { dry });
  pruneState(home, ctx, tree, { dry });
  if (activate) Object.assign(report, activateLayout(home, ctx.layoutName, { force: activate === "force", dry }));
  return report;
}

// The layout line of the headers: the one Herdr shows, and when ours is in the home but not shown.
export function layoutLabel(home, ctx) {
  const current = currentLayout(home) ?? "default";
  if (current === ctx.layoutName || !existsSync(join(home, "layouts", `${ctx.layoutName}.json`))) return current;
  return `${current} (${ctx.layoutName} is in the home; ctrl-shift-l shows it)`;
}

const ACTIVATION = {
  already: () => "already the one Herdr shows",
  live: (dry) => (dry ? "would be shown in Herdr now" : "shown in Herdr now"),
  file: (dry) => (dry ? "would be set as current in shared.json" : "set as current in shared.json"),
};

// The lines the layout step adds to the notes of a command or an apply: what the layout now shows
// for the packages that are not installed, and what came back. By package: that is the unit.
export function layoutNotes(L, ctx, dry = false) {
  if (!L) return [];
  if (L.rejected) return [`  Herdr did not apply layouts/${L.name}.json: ${L.rejected}; the file as it was is back`];
  const would = dry ? "would " : "";
  const pkgOf = new Map(ctx.mods.map((m) => [m.id, m.package]));
  const own = new Map(), hidden = new Set(), back = new Set(), inner = new Set(), kept = new Map(), added = new Map(), retired = new Map(), moved = new Map(), switched = new Map(), slots = { dropped: new Set(), restored: new Set() };
  for (const c of L.changes) {
    if (!c.mod) continue; // a container that went with its last block, or came back with the first
    const pkg = pkgOf.get(c.mod) ?? c.mod;
    if (c.change === "added") added.set(pkg, [...new Set([...(added.get(pkg) ?? []), c.id])]);
    else if (c.change === "retired") retired.set(pkg, [...new Set([...(retired.get(pkg) ?? []), c.id])]);
    else if (c.change === "moved") moved.set(pkg, [...new Set([...(moved.get(pkg) ?? []), c.id])]);
    else if (c.change === "kept-hidden") kept.set(pkg, [...new Set([...(kept.get(pkg) ?? []), c.id])]);
    else if (c.change === "gone") switched.set(c.mod, [...new Set([...(switched.get(c.mod) ?? []), c.to])]);
    else if (c.nested) inner.add(pkg);
    else if (c.key) slots[c.change].add(pkg);
    else if (c.change === "fallback") own.set(pkg, [...new Set([...(own.get(pkg) ?? []), c.fallback])]);
    else if (c.change === "hidden") hidden.add(pkg);
    else back.add(pkg);
  }
  const list = (it) => [...it].join(", ");
  const lines = [];
  const head = `layout ${L.name}`;
  if (L.state === "installed") {
    const how = ACTIVATION[L.how]?.(dry) ?? (L.active ? "made current" : `added; Herdr keeps showing ${L.out ?? "the current layout"}, ctrl-shift-l switches`);
    lines.push(`${head}: installed; ${L.active === false && L.how === "live" ? `could not switch the running app: ${L.out}` : how}`);
  } else if (L.state === "replaced") {
    lines.push(`${head}: back to the bundled layout${L.how === "live" ? "; shown in Herdr now" : L.how === "file" ? "; set as current in shared.json" : ""}`);
  } else if (L.changes.some((c) => c.change !== "kept-hidden")) {
    lines.push(`${head}: ${dry ? "would follow" : "follows"} what is installed`);
  }
  if (kept.size) lines.push(`  stays hidden, as the bundle ships it (Settings → Features shows it): ${list([...kept].map(([p, b]) => `${p} → ${b.join("/")}`))}`);
  if (own.size) lines.push(`  ${would}show Herdr's own where a package is not installed: ${list([...own].map(([p, f]) => `${p} → ${f.join("/")}`))}`);
  if (hidden.size) lines.push(`  ${would ? "would hide" : "hidden"}, not installed: ${list(hidden)}`);
  if (back.size) lines.push(`  ${would}put back in the layout: ${list(back)}`);
  if (added.size) lines.push(`  ${would}add to the layout: ${list([...added].map(([p, b]) => `${p} → ${b.join("/")}`))}`);
  if (retired.size) lines.push(`  ${would}take out of the layout (an earlier release's block, which nothing draws now): ${list([...retired].map(([p, b]) => `${p} → ${b.join("/")}`))}`);
  if (switched.size) lines.push(`  ${would}replace what an earlier release's mod drew (no package ships it now): ${list([...switched].map(([p, b]) => `${p} → ${b.join("/")}`))}`);
  if (moved.size) lines.push(`  ${would}put inside the row that replaced it (one block, one id): ${list([...moved].map(([p, b]) => `${p} → ${b.join("/")}`))}`);
  if (inner.size) lines.push(`  ${would}leave what it drew inside a block (a pane header) to Herdr's own, not installed: ${list(inner)}`);
  if (slots.dropped.size) lines.push(`  ${would}leave the layout's toast, pane menu and link handling to Herdr's own, not installed: ${list(slots.dropped)}`);
  if (slots.restored.size) lines.push(`  ${would}give the layout's toast, pane menu and links back to: ${list(slots.restored)}`);
  return lines;
}

// What earlier releases of herdgate left in a Herdr home under the old names. Installing,
// updating or applying the layout moves the user's choices to the new names and removes the old
// copies once their replacement is in the home, so an upgrade leaves no stale tool behind. The
// old setup-host panel (`herdgate` + its patched `tabs-herdgate` clone, in `herdgate-main`) has no
// package of its own: the `herdgate-mods` layout is its replacement.
export const LEGACY_MODS = { "powertools-settings": "herdgate-settings", "herdgate": "herdgate-mods", "tabs-herdgate": "herdgate-mods" };
export const LEGACY_LAYOUTS = { "herdr-powertools": "herdgate-mods", "herdgate-main": "herdgate-mods" };
export const LEGACY_SHARED = { "powertools.features": "herdgate.features", "tabs-names.toolbarLabels": "herdgate-tabs.toolbarLabels" };
const LEGACY_KEYS_BACKUP = "keys.json.bak-powertools";

export function cleanLegacy(home, ctx, { dry = false, installing = [], layoutReady = false } = {}) {
  const done = [];
  const own = herdrsOwn(home);
  const live = appLive(home);
  const haveLayout = layoutReady || existsSync(join(home, "layouts", `${ctx.layoutName}.json`));
  const legacyLayouts = Object.entries(LEGACY_LAYOUTS).filter(([, newName]) => newName === ctx.layoutName);
  // settings.json: choices saved under the old layout name move to the new one, once.
  const settingsFile = join(home, "settings.json");
  const settings = readJson(settingsFile, null);
  let settingsChanged = false;
  if (settings && typeof settings === "object" && settings.layouts && typeof settings.layouts === "object") {
    for (const [oldName, newName] of legacyLayouts) {
      if (!(oldName in settings.layouts)) continue;
      if (settings.layouts[newName] === undefined) settings.layouts[newName] = settings.layouts[oldName];
      delete settings.layouts[oldName];
      settingsChanged = true;
      done.push(`${dry ? "would move" : "moved"} layouts.${oldName} choices in settings.json to layouts.${newName}`);
    }
  }
  if (settingsChanged && !dry) writeFileSync(settingsFile, JSON.stringify(settings, null, 2) + "\n");
  // Mod folders of a package an earlier release shipped and this one no longer does
  // (`layoutGone.mods`): left in the home they would still load in Herdr. One a package still ships
  // is never touched.
  const shipped = new Set(ctx.mods.map((m) => m.id));
  for (const id of ctx.gone ?? []) {
    if (shipped.has(id)) continue;
    const dir = join(home, "mods", id);
    if (!existsSync(dir)) continue;
    if (!dry) rmSync(dir, { recursive: true, force: true });
    done.push(`${dry ? "would remove" : "removed"} old mod ${id} (no package ships it now)`);
  }
  // keys.json: bindings an earlier release's package wrote that no package ships now (the
  // manifest's `keysRemoved`): a binding that still holds one of them goes; one the person set stays.
  const keysFileNow = join(home, "keys.json");
  const keysNow = readJson(keysFileNow, null);
  let keysChanged = false;
  if (keysNow && typeof keysNow === "object") {
    for (const [section, keys] of Object.entries(ctx.manifest.keysRemoved ?? {})) {
      if (section === "$comment" || !keys || typeof keys !== "object") continue;
      for (const [key, action] of Object.entries(keys)) {
        if (keysNow[section]?.[key] !== action) continue;
        delete keysNow[section][key];
        if (!Object.keys(keysNow[section]).length) delete keysNow[section];
        keysChanged = true;
        done.push(`${dry ? "would remove" : "removed"} binding ${key} → ${action} from keys.json (no package ships it now)`);
      }
    }
  }
  if (keysChanged && !dry) writeFileSync(keysFileNow, JSON.stringify(keysNow, null, 2) + "\n");
  // shared.json: old shared keys move to the new name; an old layout that is current becomes the
  // new one when Herdr is closed.
  const sharedFile = join(home, "shared.json");
  const sh = readJson(sharedFile, null);
  let sharedChanged = false;
  if (sh && typeof sh === "object") {
    for (const [oldKey, newKey] of Object.entries(LEGACY_SHARED)) {
      if (!(oldKey in sh)) continue;
      if (sh[newKey] === undefined) sh[newKey] = sh[oldKey];
      delete sh[oldKey];
      sharedChanged = true;
      done.push(`${dry ? "would move" : "moved"} shared key ${oldKey} to ${newKey}`);
    }
    for (const [oldName, newName] of legacyLayouts) {
      if (sh.layout === oldName && haveLayout && !live) {
        sh.layout = newName;
        sharedChanged = true;
        done.push(`${dry ? "would make" : "made"} layout ${newName} current (shared.json was ${oldName})`);
      }
    }
  }
  if (sharedChanged && !dry) {
    mkdirSync(home, { recursive: true });
    writeFileSync(sharedFile, JSON.stringify(sh, null, 2) + "\n");
  }
  const now = sharedChanged ? sh : readJson(sharedFile, {});
  // Old mod folders go only when the replacement is (or is being) installed and the folder is not
  // one Herdr installed itself. A mod replaced by the layout waits until that layout is in the home
  // and Herdr is not still showing the old layout that names it.
  const removedMods = new Set();
  for (const [oldId, newId] of Object.entries(LEGACY_MODS)) {
    const oldDir = join(home, "mods", oldId);
    if (!existsSync(oldDir) || own.has(oldId)) continue;
    const byLayout = newId === ctx.layoutName;
    if (byLayout) {
      if (!haveLayout || now?.layout === "herdgate-main") continue;
    } else {
      const newDir = join(home, "mods", newId);
      const pkg = ctx.mods.find((m) => m.id === newId)?.package ?? newId;
      if (!installing.includes(pkg) && !existsSync(newDir)) continue;
    }
    if (!dry) rmSync(oldDir, { recursive: true, force: true });
    removedMods.add(oldId);
    done.push(`${dry ? "would remove" : "removed"} old mod ${oldId} (${byLayout ? `replaced by ${newId}` : `now ${newId}`})`);
  }
  // The old panel's id in workspace.panels goes with its mod. Only while Herdr is closed: the
  // running app keeps shared.json in memory and writes the old list back on its next save.
  const oldPanels = sh?.["workspace.panels"];
  if (!live && Array.isArray(oldPanels) && oldPanels.includes("herdgate")
      && (removedMods.has("herdgate") || !existsSync(join(home, "mods", "herdgate")))) {
    sh["workspace.panels"] = oldPanels.filter((id) => id !== "herdgate");
    if (!dry) writeFileSync(sharedFile, JSON.stringify(sh, null, 2) + "\n");
    done.push(`${dry ? "would remove" : "removed"} old panel herdgate from shared.json (workspace.panels)`);
  }
  // Old layout files and their saved state, once the new layout is installed and Herdr is not still
  // showing the old one.
  for (const [oldName] of legacyLayouts) {
    const oldFile = join(home, "layouts", `${oldName}.json`);
    const oldState = join(home, "layouts", ".state", `${oldName}.json`);
    if ((!existsSync(oldFile) && !existsSync(oldState)) || !haveLayout) continue;
    if (now?.layout === oldName && live) continue;
    if (!dry) {
      if (existsSync(oldFile)) rmSync(oldFile, { force: true });
      if (existsSync(oldState)) rmSync(oldState, { force: true });
    }
    done.push(`${dry ? "would remove" : "removed"} old layout ${oldName}`);
  }
  // The backup of the first keys merge gets the new suffix.
  const oldBackup = join(home, LEGACY_KEYS_BACKUP), newBackup = join(home, KEYS_BACKUP);
  if (existsSync(oldBackup)) {
    if (!existsSync(newBackup)) {
      if (!dry) renameSync(oldBackup, newBackup);
      done.push(`${dry ? "would rename" : "renamed"} ${LEGACY_KEYS_BACKUP} to ${KEYS_BACKUP}`);
    } else {
      if (!dry) rmSync(oldBackup, { force: true });
      done.push(`${dry ? "would remove" : "removed"} old keys backup ${LEGACY_KEYS_BACKUP}`);
    }
  }
  return done;
}

// Names as typed → the packages they mean. A name is a package or one of its mods; a number is a
// row of the list; "all" is every package.
export function resolveNames(tokens, ctx) {
  const out = new Set();
  for (const raw of tokens) {
    const t = raw.trim();
    if (!t) continue;
    if (t === "all") { ctx.packages.forEach((p) => out.add(p)); continue; }
    if (/^\d+$/.test(t)) {
      const p = ctx.packages[Number(t) - 1];
      if (!p) throw new Error(`no package number ${t}: the list has ${ctx.packages.length}`);
      out.add(p);
      continue;
    }
    if (ctx.packages.includes(t)) { out.add(t); continue; }
    const m = ctx.mods.find((r) => r.id === t);
    if (m) { out.add(m.package); continue; }
    throw new Error(`unknown mod or package "${t}". Packages: ${ctx.packages.join(", ")}`);
  }
  return [...out].sort();
}

// ---------------------------------------------------------------------------
// Rows: one per package

// Package rows: installed ("yes" every mod present, "partly", "-" none), whether a new version is
// available (outdated), and the bundled and installed versions of every mod.
function versionList(vs) {
  const uniq = [...new Set(vs.filter(Boolean))].sort(cmpVersion);
  return uniq.length ? uniq.join(", ") : null;
}

function rowsFromState(state, packages, docs) {
  return packages.map((p) => {
    const mods = state.filter((m) => m.package === p);
    const present = mods.filter((m) => m.installed);
    const installed = !present.length ? "-" : present.length === mods.length ? "yes" : "partly";
    const outdated = present.length > 0 && mods.some((m) => m.status === "missing" || m.outdated);
    const newVersion = mods.some((m) => m.installed && m.outdated);
    return {
      name: p, mods: mods.map((m) => m.id), needs: mods[0]?.needs ?? [], summary: mods[0]?.summary ?? "",
      herdr: mods.map((m) => m.herdr).sort(cmpVersion).pop() ?? "", installed, outdated, newVersion,
      version: versionList(mods.map((m) => m.version)),
      installedVersion: versionList(present.map((m) => m.installedVersion)),
      docs: docs?.get(p) ?? null,
    };
  });
}

export function pickerRows(ctx, home) {
  return rowsFromState(installedState(home, ctx.mods), ctx.packages, ctx.docs);
}

// ---------------------------------------------------------------------------
// The live list. The session is plain state — rows, cursor, marks, the outcome of the last apply —
// so that keys, applying and drawing are three functions that can run anywhere.

export function createSession(ctx, home, env = process.env) {
  const state = installedState(home, ctx.mods);
  return {
    home, env, state, rows: rowsFromState(state, ctx.packages, ctx.docs), cursor: 0, marks: new Map(), notes: [],
    // The apply in progress, or the one that just ended: how far it got and what each package did.
    progress: null, steps: new Map(), checks: new Map(),
  };
}

// One package's row and mods, re-read from the home: a row that just finished shows the state it
// now has, while the rest of the apply goes on.
function refreshRow(s, ctx, name) {
  const state = installedState(s.home, ctx.mods.filter((m) => m.package === name));
  s.state = s.state.filter((m) => m.package !== name).concat(state);
  const row = rowsFromState(state, [name], ctx.docs)[0];
  if (row) s.rows = s.rows.map((r) => (r.name === name ? row : r));
}

function refresh(s, ctx) {
  s.state = installedState(s.home, ctx.mods);
  s.rows = rowsFromState(s.state, ctx.packages, ctx.docs);
  s.cursor = Math.min(s.cursor, Math.max(0, s.rows.length - 1));
}

const currentCopy = (r) => r.installed === "yes" && !r.outdated;
const isOutdated = (r) => r.installed !== "-" && r.outdated;

// One key on the session (readline's key: name, ctrl). Returns "apply" or "quit" when it means that.
// The only actions are install, update and remove: space picks the one a row needs, i/u/r pick one
// for the row under the cursor, a marks every row that needs installing or updating.
export function press(s, key) {
  const k = key?.name ?? "";
  if ((key?.ctrl && k === "c") || k === "escape") return "quit";
  const n = s.rows.length;
  if (!n) return null;
  const hint = () => {
    const parts = [];
    if (s.marks.size === 1) parts.push([...s.marks][0].join(": "));
    else if (s.marks.size > 1) parts.push(`${s.marks.size} marked`);
    s.notes = parts.length ? [`${parts.join(", ")} — press ↵ to apply`] : [];
  };
  const mark = (r, action) => {
    if (!r) return;
    if (action === "update" && r.installed === "-") return;
    if (action === "remove" && r.installed === "-") return;
    if (s.marks.get(r.name) === action) s.marks.delete(r.name);
    else s.marks.set(r.name, action);
  };
  switch (k) {
    case "up": s.cursor = (s.cursor + n - 1) % n; return null;
    case "down": s.cursor = (s.cursor + 1) % n; return null;
    case "home": s.cursor = 0; return null;
    case "end": s.cursor = n - 1; return null;
    case "return": case "enter": return "apply";
    case "space": {
      const r = s.rows[s.cursor];
      if (s.marks.has(r.name)) s.marks.delete(r.name);
      else s.marks.set(r.name, r.installed === "-" ? "install" : r.outdated ? "update" : "remove");
      hint();
      return null;
    }
    case "i": mark(s.rows[s.cursor], "install"); hint(); return null;
    case "u": mark(s.rows[s.cursor], "update"); hint(); return null;
    case "r": mark(s.rows[s.cursor], "remove"); hint(); return null;
    case "a":
      for (const r of s.rows) {
        if (r.installed === "-") s.marks.set(r.name, "install");
        else if (r.outdated) s.marks.set(r.name, "update");
      }
      hint();
      return null;
    case "c": s.marks.clear(); hint(); return null;
    case "q": return "quit";
    default: return null;
  }
}

// Applies the marks: copies installs and updates, removes, brings the layout in line with what the
// home holds (creating it when the first package that sits in it is installed), merges the keys of
// what the home holds, checks what was installed. Every step is reported before it starts and
// after it ends, with the row it is about, so the list can show the work as it happens. The
// outcome goes to s.notes and back. A dry run writes nothing and the session stays as it was.
export async function applySession(s, ctx, dry = false, noCheck = false, onProgress = () => {}) {
  const env = s.env ?? process.env;
  // One row of work per package or layout step, in the order the apply reaches them.
  const steps = new Map();
  const total = () => steps.size;
  const report = () => {
    const list = [...steps.values()];
    const finished = list.filter((x) => ["done", "skipped", "failed"].includes(x.state)).length;
    const now = list.find((x) => x.state === "running");
    s.progress = { steps: steps, total: list.length, finished, current: now ? { ...now, label: stepLabel(now) } : null };
    onProgress(s.progress);
  };
  const plan = (row, what, detail) => { steps.set(row, { row, what, detail, state: "pending" }); return steps.get(row); };
  // What the running step is called on the progress line: a package by its name, the rest by what
  // it is doing ("layout herdgate-mods", "keys.json", "quota helpers", "check git-panel").
  const stepLabel = (st) => st.what === "layout" ? `layout ${st.row.replace(/^layout:/, "")}`
    : st.what === "keys" ? "keys.json"
    : st.what === "quota" ? "quota helpers"
    : st.what === "check" ? `check ${st.detail}`
    : `${st.what === "update" ? "update" : st.what} ${st.row}`;
  const start = async (row) => {
    const st = steps.get(row);
    if (st) st.state = "running";
    report();
    await new Promise((r) => setImmediate(r));
    return st;
  };
  const done = async (row, state = "done") => {
    const st = steps.get(row);
    if (st) st.state = state;
    report();
    await new Promise((r) => setImmediate(r));
    return st;
  };
  const installs = s.rows.filter((r) => ["install", "update"].includes(s.marks.get(r.name) ?? "")).map((r) => r.name);
  const removes = s.rows.filter((r) => s.marks.get(r.name) === "remove").map((r) => r.name);
  if (!installs.length && !removes.length) {
    const legacy = cleanLegacy(s.home, ctx, { dry });
    if (legacy.length) {
      s.notes = legacy;
      s.progress = null;
      s.steps = new Map();
      return { notes: legacy, fails: [], changed: !dry };
    }
    s.notes = ["nothing marked: space marks install, update or remove, then ↵"];
    s.progress = null;
    s.steps = new Map();
    return { notes: s.notes, fails: [], changed: false };
  }
  const toInstall = [...new Set(installs)].sort();
  // The layout in the home follows what is installed; the first package that sits in it brings it.
  const hadLayout = existsSync(join(s.home, "layouts", `${ctx.layoutName}.json`));
  const willCreate = !hadLayout && toInstall.some((p) => ctx.layoutPkgs.has(p));
  s.checks = new Map(s.checks ?? []);
  // The plan, in the order the steps run: what is marked, then the layout, keys and checks.
  for (const pkg of toInstall) {
    const mods = ctx.mods.filter((m) => m.package === pkg).map((m) => m.id);
    plan(pkg, s.marks.get(pkg) === "update" ? "update" : "install", mods.join(", "));
  }
  for (const pkg of removes) plan(pkg, "remove", ctx.mods.filter((m) => m.package === pkg).map((m) => m.id).join(", "));
  if (hadLayout || willCreate) plan(`layout:${ctx.layoutName}`, "layout", ctx.layoutName);
  if (toInstall.length) plan("keys", "keys", "keys.json");
  if (toInstall.includes(QUOTA_PACKAGE)) plan("quota", "quota", "quota helpers");
  // What `herdr-app check` will load: planned before anything is copied, so the work shows as a
  // whole from the first draw. The files are not there yet, so the bundle decides which mod has a
  // main.js; a package being removed is not checked.
  const checkIds = [];
  const noCheckIds = new Set(removes.flatMap((p) => ctx.mods.filter((m) => m.package === p).map((m) => m.id)));
  if (toInstall.length && !noCheck) {
    for (const m of ctx.mods) {
      if (!toInstall.includes(m.package) || !m.hasMain || noCheckIds.has(m.id)) continue;
      checkIds.push(m.id);
      plan(`check:${m.id}`, "check", m.id);
    }
  }
  report();
  const notes = [];
  // Copy, one package at a time: the row says as much before the copy starts as after it ends.
  for (const [i, pkg] of toInstall.entries()) {
    const mods = ctx.mods.filter((x) => x.package === pkg);
    await start(pkg);
    for (const m of mods) copyMod(m.dir, join(s.home, "mods", m.id), dry);
    if (!dry) refreshRow(s, ctx, pkg);
    await done(pkg);
    if (i === toInstall.length - 1) notes.push(`${dry ? "would install" : "installed"} ${toInstall.join(", ")}`);
  }
  const own = herdrsOwn(s.home);
  const removed = [], kept = [];
  for (const pkg of removes) {
    const mods = ctx.mods.filter((x) => x.package === pkg);
    await start(pkg);
    for (const m of mods) {
      const dest = join(s.home, "mods", m.id);
      if (!existsSync(dest)) continue;
      if (own.has(m.id)) { kept.push(m.id); continue; }
      if (!dry) rmSync(dest, { recursive: true, force: true });
      removed.push(m.id);
    }
    if (!dry) refreshRow(s, ctx, pkg);
    await done(pkg);
  }
  if (removed.length) notes.push(`${dry ? "would remove" : "removed"} ${removed.join(", ")}`);
  if (kept.length) notes.push(`  kept, Herdr's own: ${kept.join(", ")}`);
  // The layout follows what the home holds now; one that is created is made current when Herdr
  // shows its default, so the mods show at once.
  const layoutStep = `layout:${ctx.layoutName}`;
  let layout = null;
  if (hadLayout || willCreate) {
    await start(layoutStep);
    // Nothing of the bundle is left after the removes: the layout goes the way `remove` (all)
    // takes it — file, saved node state and, with Herdr closed, the name in shared.json — so the
    // next start shows Herdr's own layout, not blocks of mods that are gone.
    const keptLayout = Boolean(readJson(join(s.home, "installed.json"), {})[`layout:${ctx.layoutName}`]);
    const noneLeft = hadLayout && !willCreate && removed.length && ctx.mods.every((m) => !existsSync(join(s.home, "mods", m.id)));
    if (noneLeft && !keptLayout) {
      if (!dry) { rmSync(join(s.home, "layouts", `${ctx.layoutName}.json`), { force: true }); rmSync(join(s.home, "layouts", ".state", `${ctx.layoutName}.json`), { force: true }); }
      notes.push(`layout ${ctx.layoutName}: ${dry ? "would remove" : "removed"}`);
      if (!appLive(s.home)) {
        const shFile = join(s.home, "shared.json");
        const sh = readJson(shFile, null);
        if (sh && sh.layout === ctx.layoutName) {
          if (!dry) { delete sh.layout; writeFileSync(shFile, JSON.stringify(sh, null, 2) + "\n"); }
          notes.push(`shared.json no longer names layout ${ctx.layoutName} (back to the default)`);
        }
      }
      await done(layoutStep, "done");
    } else {
      layout = syncLayout(s.home, ctx, { dry, installing: toInstall, removed, create: willCreate, activate: willCreate ? "default" : null });
      notes.push(...layoutNotes(layout, ctx, dry));
      await done(layoutStep, layout?.rejected ? "failed" : "done");
    }
  }
  // Old names and the old layout are tidied in the same pass, once their replacements are here.
  const legacy = cleanLegacy(s.home, ctx, { dry, installing: toInstall, layoutReady: hadLayout || (willCreate && !layout?.rejected) });
  notes.push(...legacy);
  if (dry) {
    if (toInstall.includes(QUOTA_PACKAGE)) notes.push(...quotaNotes(setupQuota(s.home, ctx, env, { dry: true }), true));
    s.notes = notes;
    s.progress = null;
    s.steps = steps;
    for (const st of steps.values()) if (st.state === "pending") st.state = "skipped";
    return { notes, fails: [], changed: false };
  }
  refresh(s, ctx);
  if (toInstall.length) {
    await start("keys");
    const held = [...new Set(s.state.filter((m) => m.status !== "missing").map((m) => m.package))];
    const k = mergeKeys(s.home, held.map(keysFile).filter(Boolean), false);
    notes.push(keysLine(k, ""));
    await done("keys");
  }
  if (toInstall.includes(QUOTA_PACKAGE)) {
    await start("quota");
    notes.push(...quotaNotes(setupQuota(s.home, ctx, env, { dry: false })));
    await done("quota");
  }
  const checks = new Map(s.checks ?? []);
  for (const id of removed) checks.delete(id);
  for (const m of ctx.mods) if (toInstall.includes(m.package)) checks.delete(m.id);
  s.checks = checks;
  let fails = [];
  if (checkIds.length) {
    const have = herdrVersion();
    const targets = checkTargets(ctx, s.home, toInstall);
    const results = await runChecks(targets, s.home, {
      before: (t) => start(`check:${t.id}`),
      after: async (r) => {
        checks.set(r.id, { result: r.result, reasons: r.reasons });
        if (r.result !== "skip") await done(`check:${r.id}`, r.fail ? "failed" : "done");
      },
    });
    fails = results.filter((r) => r.fail);
    notes.push(checkSummary(results));
    for (const r of fails) notes.push(`  ${checkLine(r, have)}`);
    if (fails.length) notes.push(checkAdvice(fails, have));
  }
  if (layout?.rejected) fails.push({ id: layoutStep, reasons: [layout.rejected] });
  s.marks.clear();
  s.notes = notes;
  // The steps stay on the screen after the apply: a finished step keeps its colour, a failed one
  // stays red, until the next apply replaces the list.
  s.steps = steps;
  s.progress = { steps, total: steps.size, finished: [...steps.values()].filter((x) => ["done", "skipped", "failed"].includes(x.state)).length, current: null };
  return { notes, fails, changed: true };
}

// ANSI when the terminal has it; NO_COLOR turns it off.
const paint = (on) => (on
  ? {
    dim: (t) => `\x1b[2m${t}\x1b[22m`, bold: (t) => `\x1b[1m${t}\x1b[22m`, green: (t) => `\x1b[32m${t}\x1b[39m`,
    yellow: (t) => `\x1b[33m${t}\x1b[39m`, red: (t) => `\x1b[31m${t}\x1b[39m`, cursor: (t) => `\x1b[7m${t}\x1b[27m`,
    cyan: (t) => `\x1b[36m${t}\x1b[39m`, cyanBold: (t) => `\x1b[1;36m${t}\x1b[0m`,
  }
  : { dim: String, bold: String, green: String, yellow: String, red: String, cursor: String, cyan: String, cyanBold: String });

// A bar of the work done: filled cells of total, in the terminal's own characters.
function bar(done, total, cells) {
  const n = total > 0 ? Math.round((cells * done) / total) : 0;
  return `${"▰".repeat(Math.max(0, Math.min(cells, n)))}${"▱".repeat(Math.max(0, cells - Math.max(0, Math.min(cells, n))))}`;
}

// The whole screen as text: two header lines, a row per package, the mods of the row under the
// cursor, the outcome of the last apply, and the keys.
const STATE_LABEL = { yes: "installed", partly: "partly", "-": "not installed" };

export function renderSession(s, ctx, version, { color = false, width = 100 } = {}) {
  const c = paint(color);
  const have = herdrVersion();
  const staleCount = s.state.filter((m) => have && cmpVersion(have, m.herdr) < 0).length;
  const lines = [
    `${c.bold(`Herdr mods bundled with herdgate ${version}`)}`,
    `Herdr home: ${s.home}   herdr-app: ${versionLabel()}   layout: ${layoutLabel(s.home, ctx)}${staleCount ? c.yellow(`   ${staleCount} mods need Herdr ${ctx.manifest.builtFor}+`) : ""}`,
    "",
    `  ${pad("", 5)}${pad("PACKAGE", 20)}${pad("INSTALLED", 13)}${pad("NEW VERSION", 12)}${pad("VERSION", 15)}${pad("HERDR", 10)}WHAT`,
  ];
  const room = Math.max(18, width - 78);
  // While an apply runs, its own steps are the live ones; after it ends they stay on the screen.
  const steps = s.progress?.steps ?? s.steps ?? new Map();
  const busy = !!s.progress && s.progress.current !== null;
  s.rows.forEach((r, i) => {
    const checking = r.mods.map((id) => steps.get(`check:${id}`)).find((st) => st?.state === "running");
    const step = checking ?? steps.get(r.name);
    const failed = r.installed !== "-" && r.mods.some((id) => s.checks?.get(id)?.result === "fail");
    const base = STATE_LABEL[r.installed] ?? r.installed;
    // While a row's step runs, the row says what is happening to it; once it is done, the row
    // shows the state it now has (installed, removed) and keeps the highlight. A mark that has
    // not been applied yet stays on the row.
    const RUNNING = { install: "installing", update: "updating", remove: "removing", check: "checking", layout: "layout", keys: "keys" };
    const rowStepLabel = step?.state === "running" ? RUNNING[step.what] ?? step.what : step?.state === "failed" ? "failed" : null;
    const mark = busy && ["done", "skipped"].includes(step?.state) ? undefined : s.marks.get(r.name);
    const shown = `${rowStepLabel ?? mark ?? base}${failed && !mark ? " !" : ""}`;
    const stateColor = step?.state === "running" ? c.cyan : step?.state === "failed" ? c.red : step?.state === "skipped" ? c.dim
      : failed && !mark ? c.red : step?.state === "done" && !mark ? c.green
      : mark === "install" ? c.green : mark === "update" ? c.yellow : mark === "remove" ? c.red
      : { yes: c.green, partly: c.yellow, "-": c.dim }[r.installed];
    const newText = r.installed === "-" ? "-" : r.newVersion ? "yes" : "no";
    const newColor = newText === "yes" ? c.yellow : newText === "no" ? c.green : c.dim;
    const versionText = r.installedVersion && r.version && r.installedVersion !== r.version ? `${r.installedVersion} → ${r.version}` : r.version ?? "-";
    const stale = !!have && cmpVersion(have, r.herdr) < 0;
    const herdrText = pad(stale ? `${r.herdr} !` : r.herdr, 10);
    const text = `  ${pad(String(i + 1), 3)}  ${pad(r.name, 20)}${stateColor(pad(shown, 13))}${newColor(pad(newText, 12))}${pad(versionText, 15)}${stale ? c.yellow(herdrText) : herdrText}${cut(r.summary, room)}`;
    // A row the apply is on right now is bold cyan, one that finished is green, a failed one red,
    // one that was skipped dim; the row under the cursor stays reversed as well.
    const body = step?.state === "running" ? c.cyanBold(text) : failed && !mark ? c.red(text) : step?.state === "done" && !mark ? c.green(text)
      : step?.state === "failed" ? c.red(text) : step?.state === "skipped" ? c.dim(text) : text;
    lines.push(i === s.cursor ? c.cursor(body) : body);
  });
  const r = s.rows[s.cursor];
  if (r) {
    lines.push("");
    lines.push(c.dim(`  ─ ${r.name}: ${r.mods.join(" ")}`));
    lines.push(c.dim(`  ${pad("MOD", 20)}${pad("VERSION", 10)}${pad("INSTALLED VERSION", 19)}${pad("STATE", 18)}${pad("WHERE", 24)}${pad("HERDR", 10)}LOADS`));
    for (const m of s.state.filter((x) => x.package === r.name)) {
      const stale = !!have && cmpVersion(have, m.herdr) < 0;
      const herdrText = pad(stale ? `${m.herdr} !` : m.herdr, 10);
      const stateLabel = m.status === "missing" ? "not installed" : m.outdated ? "update available" : "installed";
      const st = stateLabel === "installed" ? c.green(pad(stateLabel, 18)) : stateLabel === "update available" ? c.yellow(pad(stateLabel, 18)) : c.dim(pad(stateLabel, 18));
      const ck = s.checks?.get(m.id);
      const load = !m.hasMain ? c.dim("— (link handler)")
        : !ck ? c.dim("not checked")
        : ck.result === "ok" ? c.green("ok") : ck.result === "fail" ? c.red("FAIL") : c.dim(ck.result);
      lines.push(`  ${pad(m.id, 20)}${pad(m.version ?? "-", 10)}${pad(m.installedVersion ?? "-", 19)}${st}${pad(m.where, 24)}${stale ? c.yellow(herdrText) : herdrText}${load}`);
      if (ck?.result === "fail" && ck.reasons.length) lines.push(c.red(`      ${ck.reasons.join("; ")}`));
    }
    lines.push(c.dim(`  needs: ${r.needs.join("; ") || "Herdr only"}`));
    if (r.docs) lines.push(c.dim(`  docs: herdapp/${r.docs.rel}`));
  }
  // Progress: a bar of the whole apply, then the step it is on with the row it names.
  if (s.progress?.total) {
    const p = s.progress;
    const cur = p.current;
    lines.push("");
    const pct = Math.round((100 * p.finished) / p.total);
    const barText = bar(p.finished, p.total, 24);
    lines.push(`  ${c.bold("progress")} ${c.cyan(barText)} ${c.bold(`${p.finished}/${p.total}`)} ${pct}%${cur ? c.cyan(`   ▸ ${cur.label}`) : p.finished === p.total ? c.green("   done") : ""}`);
    const pending = [...p.steps.values()].filter((x) => x.state === "pending").map((x) => x.what === "layout" ? `layout ${x.row.slice(7)}` : x.what === "keys" ? "keys.json" : x.what === "quota" ? "quota helpers" : x.what === "check" ? `check ${x.detail}` : `${x.what} ${x.row}`);
    const failedSteps = [...p.steps.values()].filter((x) => x.state === "failed");
    if (pending.length && busy) lines.push(c.dim(`  ${"".padEnd(9)}next: ${pending.slice(0, 6).join(", ")}${pending.length > 6 ? ` (+${pending.length - 6})` : ""}`));
    if (failedSteps.length) lines.push(c.red(`  ${"".padEnd(9)}failed: ${failedSteps.map((x) => x.row).join(", ")}`));
  }
  if (s.notes.length) {
    lines.push("");
    for (const n of s.notes) lines.push(`  ${n}`);
  }
  lines.push("");
  lines.push(`  ${c.bold("space")} mark   ${c.bold("i")} install   ${c.bold("u")} update   ${c.bold("r")} remove   ${c.bold("a")} mark all   ${c.bold("c")} clear   ${c.bold("↵")} apply   ${c.bold("q")} quit`);
  return lines.join("\n");
}

// The loop itself: keys in, the screen out, until q — which leaves the list on screen.
function interactive(ctx, home, out, args, env = process.env) {
  const s = createSession(ctx, home, env);
  const dry = args.includes("--dry-run"), noCheck = args.includes("--no-check");
  const input = process.stdin, output = process.stdout;
  const color = !process.env.NO_COLOR && process.env.TERM !== "dumb";
  let shown = 0;
  const draw = () => {
    const text = renderSession(s, ctx, ctx.version, { color, width: output.columns || 100 });
    if (shown) output.write(`\x1b[${shown}A\x1b[0J`);
    output.write(`${text}\n`);
    shown = text.split("\n").length;
  };
  return new Promise((done) => {
    let code = 0, changed = false, finished = false, busy = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      input.off("keypress", onKey);
      input.off("end", finish);
      input.setRawMode(false);
      input.pause();
      draw();
      if (changed && !dry && !code) out.log("Herdr reloads the mods as files change.");
      done(code);
    };
    const onKey = async (_str, key) => {
      if (busy) return;
      const action = press(s, key);
      if (action === "quit") return finish();
      if (action === "apply") {
        busy = true;
        s.notes = [];
        s.steps = new Map();
        s.progress = null;
        try {
          const r = await applySession(s, ctx, dry, noCheck, (p) => { s.progress = p; draw(); });
          changed ||= r.changed;
          code = r.fails.length ? 1 : 0;
        } catch (e) {
          s.notes = [`error: ${e?.message ?? e}`];
          code = 1;
        } finally {
          busy = false;
          draw();
        }
        return;
      }
      draw();
    };
    input.setRawMode(true);
    input.resume();
    emitKeypressEvents(input);
    input.on("keypress", onKey);
    input.on("end", finish);
    draw();
  });
}

// ---------------------------------------------------------------------------
// Output and commands

const pad = (s, n) => (s.length >= n ? `${s} ` : s.padEnd(n));
const cut = (s, n) => (s.length <= n ? s : `${s.slice(0, n - 1)}…`);

function header(ctx, home, version) {
  return [
    `Herdr mods bundled with herdgate ${version}`,
    `Herdr home: ${home}   herdr-app: ${versionLabel()}   layout: ${layoutLabel(home, ctx)}`,
  ];
}

function rowsOf(ctx, home) {
  const have = herdrVersion();
  return installedState(home, ctx.mods).map((m) => ({ ...m, have, stale: !!have && cmpVersion(have, m.herdr) < 0 }));
}

function printTable(out, ctx, home, version) {
  const rows = rowsOf(ctx, home);
  for (const l of header(ctx, home, version)) out.log(l);
  out.log("");
  out.log(`  ${pad("PACKAGE", 18)}${pad("MOD", 18)}${pad("VERSION", 9)}${pad("INSTALLED", 10)}${pad("INSTALLED VERSION", 19)}${pad("NEW VERSION", 12)}${pad("HERDR", 9)}WHAT`);
  let last = null;
  for (const r of rows) {
    const herdr = r.stale ? `${r.herdr} !` : r.herdr;
    const installed = r.status === "missing" ? "no" : "yes";
    const have = r.installedVersion ?? "-";
    const newVersion = r.status === "missing" ? "-" : r.outdated ? "yes" : "no";
    const what = r.package !== last ? r.summary : "";
    out.log(`  ${pad(r.package === last ? "" : r.package, 18)}${pad(r.id, 18)}${pad(r.version ?? "-", 9)}${pad(installed, 10)}${pad(have, 19)}${pad(newVersion, 12)}${pad(herdr, 9)}${cut(what, 40)}`);
    if (r.package !== last) last = r.package;
  }
  const stale = rows.filter((r) => r.stale).length;
  out.log("");
  if (stale) out.log(`  ! needs Herdr ${ctx.manifest.builtFor} or newer; this machine has ${herdrVersion()} — ${stale} mods stay unloaded until Herdr is updated`);
  out.log("  install: herdgate mods install   ·   update: herdgate mods update   ·   remove: herdgate mods remove");
}

function cmdList(args, ctx, home, out) {
  if (args.includes("--json")) {
    out.log(JSON.stringify({
      builtFor: ctx.manifest.builtFor, home,
      herdr: herdrVersion(), layout: ctx.layoutName,
      // The layout Herdr shows, and whether ours is in the home.
      layoutCurrent: currentLayout(home) ?? "main", layoutInstalled: existsSync(join(home, "layouts", `${ctx.layoutName}.json`)),
      packages: pickerRows(ctx, home).map(({ docs, ...r }) => ({ ...r, docs: docs?.rel ?? null })),
      mods: rowsOf(ctx, home).map(({ dir, ...m }) => ({ ...m, docs: ctx.docs.get(m.package)?.rel ?? null })),
    }, null, 2));
    return 0;
  }
  printTable(out, ctx, home, ctx.version);
  return 0;
}

// Only check mods in the packages just copied, never unrelated home folders.
function checkTargets(ctx, home, names) {
  return ctx.mods.filter((m) => names.includes(m.package)).map((m) => {
    const dir = join(home, "mods", m.id);
    return { id: m.id, dir, hasMain: m.hasMain, herdr: m.herdr, status: compare(m.dir, dir) };
  });
}

async function runChecks(targets, home, { before, after }) {
  const results = [];
  for (const t of targets) {
    let r;
    if (!t.hasMain) {
      r = { ...t, result: "skip", reasons: ["no main.js: a link handler or block helper, loaded with its layout"] };
    } else {
      await before?.(t);
      const c = existsSync(join(t.dir, "main.js"))
        ? await checkModAsync(t.dir, home)
        : { ok: false, reasons: ["main.js missing after copy"] };
      r = { ...t, result: c.ok ? "ok" : "fail", reasons: c.reasons, fail: !c.ok, missing: !!c.missing };
    }
    results.push(r);
    await after(r, results.length, targets.length);
  }
  return results;
}

// One result as a line: `FAIL agent-usage (needs Herdr 0.1.21): ...`, `ok git-panel`, `— editor-links (no main.js: ...)`.
function checkLine(r, have) {
  if (r.result === "fail") {
    const newer = r.herdr && have && cmpVersion(have, r.herdr) < 0;
    return `FAIL ${r.id}${newer ? ` (needs Herdr ${r.herdr})` : ""}: ${r.reasons.join("; ")}`;
  }
  if (r.result === "skip") return `— ${r.id} (${r.reasons[0]})`;
  return `ok ${r.id}`;
}

function checkSummary(results) {
  const loaded = results.filter((r) => r.result === "ok").length;
  const skipped = results.filter((r) => r.result === "skip").length;
  return `check on herdr-app ${versionLabel()}: ${loaded} of ${results.length - skipped} load${skipped ? `, ${skipped} skipped` : ""}`;
}

function checkAdvice(fails, have) {
  const required = fails.map((r) => r.herdr).sort(cmpVersion).at(-1);
  const action = fails.some((r) => r.missing) ? "Add herdr-app to PATH"
    : have && cmpVersion(have, required) < 0 ? `Update Herdr App to ${required} or newer`
    : "Fix the errors above";
  return `Files remain installed. ${action}, then rerun the same command with the failed mod names: ${fails.map((r) => r.id).join(" ")}.`;
}

function installedPackages(ctx, home) {
  return ctx.packages.filter((p) => ctx.mods.some((m) => m.package === p && existsSync(join(home, "mods", m.id))));
}

// install and update. With no name they take every package (install) or the ones behind the bundle
// (update), and the layout follows the bundle again; with names they touch those packages only,
// and the layout moves just their blocks. A package that sits in the layout brings it when the home
// has none; install then shows it in Herdr, update never switches the running app.
async function cmdInstall(args, ctx, home, out, opts = {}) {
  const dry = args.includes("--dry-run"), json = args.includes("--json"), noCheck = args.includes("--no-check");
  const env = opts.env ?? process.env;
  const update = opts.update === true;
  const names = args.filter((a) => !a.startsWith("--"));
  const all = names.length === 0 || names.includes("all");
  const rows = pickerRows(ctx, home);
  const rowsByName = new Map(rows.map((r) => [r.name, r]));
  let chosen;
  if (update && !all) chosen = resolveNames(names, ctx);
  else if (update) {
    const legacy = Object.entries(LEGACY_MODS)
      .filter(([oldId, newId]) => newId !== ctx.layoutName && existsSync(join(home, "mods", oldId)))
      .map(([, newId]) => ctx.mods.find((m) => m.id === newId)?.package)
      .filter((p) => p && !currentCopy(rowsByName.get(p) ?? { installed: "-" }));
    chosen = [...new Set([...rows.filter((r) => isOutdated(r)).map((r) => r.name), ...legacy])].sort();
  } else chosen = all ? [...ctx.packages] : resolveNames(names, ctx);
  const layoutInstalled = existsSync(join(home, "layouts", `${ctx.layoutName}.json`));
  const report = { home, dry, update, packages: [], layout: null, keys: null, quota: null, check: [], legacy: [] };
  if (!chosen.length && (update || all)) {
    // Nothing to copy, but old names, keys and the layout may still need tidying.
    const legacy = cleanLegacy(home, ctx, { dry, layoutReady: layoutInstalled });
    report.legacy = legacy;
    if (layoutInstalled) report.layout = syncLayout(home, ctx, { dry, regenerate: true });
    report.upToDate = !report.layout?.rejected;
    if (json) out.log(JSON.stringify(report, null, 2));
    else {
      out.log(update ? "Every installed package is current" : "Every package is current");
      for (const l of layoutNotes(report.layout, ctx, dry)) out.log(`  ${l}`);
      for (const l of legacy) out.log(`  ${l}`);
      if (dry) out.log("Dry run: nothing changed.");
    }
    return report.upToDate ? 0 : 1;
  }
  const verb = update ? (dry ? "Would update" : "Updating") : (dry ? "Would install" : "Installing");
  const where = update ? "" : " into";
  if (!json) out.log(`${verb}${where} ${join(home, "mods")} — ${chosen.length} package${chosen.length === 1 ? "" : "s"}`);
  for (const [i, pkg] of chosen.entries()) {
    const mods = ctx.mods.filter((m) => m.package === pkg);
    const states = mods.map((m) => installedState(home, [m])[0]);
    const note = states.every((x) => x.status === "same" && !x.outdated) ? " (already current)" : states.some((x) => x.status === "differs" || x.outdated) ? " (replacing a changed copy)" : "";
    if (!json) out.log(`  [${i + 1}/${chosen.length}] ${dry ? "would copy" : "copying"} ${pkg}${note}: ${mods.map((m) => m.id).join(" ")}`);
    for (const m of mods) copyMod(m.dir, join(home, "mods", m.id), dry);
    report.packages.push({ package: pkg, mods: mods.map((m) => m.id), version: versionList(mods.map((m) => m.version)), installedVersion: versionList(states.map((x) => x.installedVersion)) });
  }
  // The layout: with no names it follows the bundle again (and install shows it in Herdr); with
  // names it moves the blocks of those packages only, or comes with the first one that sits in it
  // (an update too: a home on the old layout moves to this one).
  const bound = chosen.some((p) => ctx.layoutPkgs.has(p));
  const L = layoutInstalled
    ? syncLayout(home, ctx, { dry, installing: chosen, regenerate: all, activate: all && !update ? "force" : null })
    : all || bound ? syncLayout(home, ctx, { dry, installing: chosen, create: true, activate: update ? null : all ? "force" : "default" }) : null;
  report.layout = L;
  if (!json) for (const l of layoutNotes(L, ctx, dry)) out.log(`  ${l}`);
  const legacy = cleanLegacy(home, ctx, { dry, installing: chosen, layoutReady: layoutInstalled || (!!L && !L.rejected) });
  report.legacy = legacy;
  if (!json) for (const l of legacy) out.log(`  ${l}`);
  const held = [...new Set([...installedPackages(ctx, home), ...chosen])].sort();
  const k = mergeKeys(home, held.map(keysFile).filter(Boolean), dry);
  report.keys = { added: k.added.length, kept: k.kept, moved: k.moved, changed: k.changed };
  if (!json) out.log(`  ${keysLine(k, dry ? "bindings would be " : "bindings ")}`);
  if (chosen.includes(QUOTA_PACKAGE)) {
    report.quota = setupQuota(home, ctx, env, { dry });
    if (!json) for (const l of quotaNotes(report.quota, dry)) out.log(`  ${l}`);
  }
  let fails = [];
  if (!dry && !noCheck) {
    const targets = checkTargets(ctx, home, chosen);
    const have = herdrVersion();
    report.herdr = have;
    if (!json) out.log(`  checking ${targets.length} mod${targets.length === 1 ? "" : "s"} with herdr-app ${versionLabel()}…`);
    const results = await runChecks(targets, home, {
      after: (r, i, n) => { if (!json) out.log(`  [${i}/${n}] ${checkLine(r, have)}`); },
    });
    report.check = results.map(({ dir, ...r }) => r);
    fails = results.filter((r) => r.fail);
    if (!json) {
      out.log(`  ${checkSummary(results)}`);
      if (fails.length) out.log(`  ${checkAdvice(fails, have)}`);
    }
  } else if (!json && noCheck && !dry) out.log("  Load checks skipped (--no-check).");
  // A layout Herdr would not apply is reported by its notes; it counts as a failure.
  if (L?.rejected) fails.push({ id: `layout:${ctx.layoutName}`, reasons: [L.rejected] });
  if (json) out.log(JSON.stringify(report, null, 2));
  else if (dry) out.log("Dry run: nothing changed.");
  else if (!fails.length) out.log("Herdr reloads the mods as files change.");
  return fails.length ? 1 : 0;
}

// remove. With no name it takes every package and the layout; with names, those packages only,
// and the layout that stays shows what is left.
function cmdRemove(args, ctx, home, out) {
  const dry = args.includes("--dry-run"), json = args.includes("--json");
  const names = args.filter((a) => !a.startsWith("--"));
  const all = names.length === 0 || names.includes("all");
  const chosen = all ? ctx.packages : resolveNames(names, ctx);
  const own = herdrsOwn(home);
  const removed = [], kept = [], notInstalled = [];
  for (const pkg of chosen) {
    for (const m of ctx.mods.filter((x) => x.package === pkg)) {
      const dest = join(home, "mods", m.id);
      if (!existsSync(dest)) { notInstalled.push(m.id); if (!json) out.log(`  ${m.id}: not installed`); continue; }
      if (own.has(m.id)) { kept.push(m.id); if (!json) out.log(`  ${m.id}: kept — Herdr's own`); continue; }
      if (!dry) rmSync(dest, { recursive: true, force: true });
      removed.push(m.id);
      if (!json) out.log(`  ${m.id}: ${dry ? "would remove" : "removed"}`);
    }
  }
  let layout = null;
  const layoutFile = join(home, "layouts", `${ctx.layoutName}.json`);
  const layoutHere = existsSync(layoutFile);
  let layoutKept = false;
  if (all && layoutHere) {
    const installed = readJson(join(home, "installed.json"), {});
    if (installed[`layout:${ctx.layoutName}`]) { kept.push(`layout:${ctx.layoutName}`); layoutKept = true; }
    else {
      if (!dry) { rmSync(layoutFile, { force: true }); rmSync(join(home, "layouts", ".state", `${ctx.layoutName}.json`), { force: true }); }
      layout = ctx.layoutName;
      if (!json) out.log(`  layout ${ctx.layoutName}: ${dry ? "would remove" : "removed"}`);
    }
  }
  // A shared.json that still names the removed layout goes back to the default once Herdr is closed,
  // so the next start does not ask for a layout that is gone.
  let layoutReset = null;
  if (layout && !appLive(home)) {
    const shFile = join(home, "shared.json");
    const sh = readJson(shFile, null);
    if (sh && sh.layout === layout) {
      if (!dry) { delete sh.layout; writeFileSync(shFile, JSON.stringify(sh, null, 2) + "\n"); }
      layoutReset = layout;
      if (!json) out.log(`  shared.json no longer names layout ${layout} (back to the default)`);
    }
  }
  // The layout that stays shows what is left: a block of a package that is gone shows Herdr's own
  // again or is hidden, and the rest of the layout stays as it is.
  const L = layoutHere && (!all || layoutKept) ? syncLayout(home, ctx, { dry, removed }) : null;
  if (!json) for (const l of layoutNotes(L, ctx, dry)) out.log(`  ${l}`);
  if (json) out.log(JSON.stringify({ home, dry, removed, kept, notInstalled, layout, layoutReset, layoutSync: L }, null, 2));
  return L?.rejected ? 1 : 0;
}

export async function run(args, env, out, opts = {}) {
  const cli = [...args];
  let home = homeDir(env);
  const i = cli.indexOf("--app-home");
  if (i >= 0) {
    if (!cli[i + 1] || cli[i + 1].startsWith("--")) throw new Error("--app-home needs a directory");
    home = resolve(cli[i + 1]);
    cli.splice(i, 2);
  }
  let [sub, ...rest] = cli;
  // Options before any subcommand belong to the live list: `herdgate mods --dry-run`.
  if (sub?.startsWith("--")) { rest = [sub, ...rest]; sub = undefined; }
  if (sub === "help" || rest.includes("--help")) {
    out.log(HELP);
    return 0;
  }
  const bad = rest.find((a) => a.startsWith("--") && !/^--(json|dry-run|no-check)$/.test(a));
  if (bad) throw new Error(`unknown option "${bad}". ${HELP.split("\n")[0]}\n  herdgate mods help lists the commands`);
  if (!sub && rest.includes("--json")) sub = "list";
  if (!sub && !(process.stdin.isTTY && process.stdout.isTTY)) {
    out.log(HELP);
    return 0;
  }
  const ctx = { ...discover(), version: opts.version ?? "" };
  // A terminal on both ends gets the live list for `list` or no subcommand; install, update and
  // remove run at once, so a script and a person do the same thing without a confirmation screen.
  const live = process.stdin.isTTY && process.stdout.isTTY && !rest.includes("--json");
  if (live && (sub === "list" || !sub)) return interactive(ctx, home, out, rest, env);
  const commands = {
    list: cmdList,
    install: (a, c, h, o) => cmdInstall(a, c, h, o, { env }),
    update: (a, c, h, o) => cmdInstall(a, c, h, o, { update: true, env }),
    remove: cmdRemove,
    uninstall: cmdRemove,
  };
  const cmd = commands[sub];
  if (!cmd) throw new Error(`unknown command "${sub}". ${HELP.split("\n")[0]}\n  herdgate mods help lists the commands`);
  if (rest.includes("--json") && !["list", "install", "update", "remove", "uninstall"].includes(sub)) {
    throw new Error("--json applies to list, install, update and remove");
  }
  return cmd(rest, ctx, home, out);
}
