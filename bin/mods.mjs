// herdgate mods — the Herdr app mods bundled with this package under herdapp/ (the Herdgate
// mods collection). The feature has three actions: install, update and remove. In a terminal it is
// one live list of what the Herdr home holds; the same steps exist as plain commands. Installing
// and updating write the Herdr home, merge keys, install and show the layout, and Herdr reloads
// the mods as files change: nothing to restart or choose.
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { emitKeypressEvents } from "node:readline";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url)); // <pkg>/bin
const ROOT = dirname(HERE);
const TREE = join(ROOT, "herdapp");
const MANIFEST = join(ROOT, "mods.manifest.json");
const KEYS_BACKUP = "keys.json.bak-herdgate";

export const HELP = `usage: herdgate mods [options]          live list in a terminal: ↑ ↓ move, space marks install/update/remove, ↵ applies, q leaves
  herdgate mods list [--json]           installed or not, new version and version of every mod
  herdgate mods install [name ...]      install packages (all without a name) and show them in Herdr
  herdgate mods update [name ...]       replace installed packages with the newest bundled copy
  herdgate mods remove [name ...]       remove installed packages (all without a name, or "all")
  herdgate mods help                    this help

  A name is a package (git-panel, file-editor, hide-names) or one of its mods (go-to, editor-links).
  install and update merge keys.json (your bindings stay), install the herdgate-mods layout when its
  mods are there, make it current and switch the running app to it; Herdr reloads the mods live.
  Old names from earlier releases are cleaned up; Herdr's own mods are never touched.
  --app-home <dir>   the Herdr home (default: $HERDR_APP_HOME, else ~/.config/herdr-app)
  --json             machine-readable output
  --dry-run          show what would change, change nothing
  --no-check         skip \`herdr-app check\` after installing or updating`;

// ---------------------------------------------------------------------------
// The bundled tree

// What a mod folder holds once Herdr loads it. Tests, editor stubs and tool caches stay behind.
export function shipped(name) {
  return !(name.endsWith(".test.mjs") || name.endsWith(".d.ts") || name === "jsconfig.json"
    || name.startsWith(".") || name === "node_modules" || name === "__pycache__");
}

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

// "missing" | "same" | "differs" — the bundled folder against the one in the Herdr home.
export function compare(src, dest) {
  if (!existsSync(dest)) return "missing";
  const a = fingerprints(src), b = fingerprints(dest);
  return a.size === b.size && [...a].every(([k, v]) => b.get(k) === v) ? "same" : "differs";
}

// Mods of a layout, however it names them: every block's mod, its link handlers, and the mods
// in its root slots (`toast`, `terminal_menu`).
function layoutBlocks(n, mods = new Set()) {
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
  return { manifest, layoutName, layoutFile, mods, docs, packages: [...new Set(mods.map((m) => m.package))] };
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

function readJson(file, fallback) {
  try { return JSON.parse(readFileSync(file, "utf8")); } catch { return fallback; }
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

let cachedVersion;
export function herdrVersion() {
  if (cachedVersion !== undefined) return cachedVersion;
  const r = spawnSync("herdr-app", ["--version"], { encoding: "utf8", windowsHide: true });
  cachedVersion = r.status === 0 ? (r.stdout.match(/(\d+\.\d+\.\d+)/) ?? [])[1] ?? null : null;
  return cachedVersion;
}

export function cmpVersion(a, b) {
  const pa = String(a).split(".").map(Number), pb = String(b).split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

function appLive() {
  return spawnSync("herdr-app", ["status"], { encoding: "utf8", windowsHide: true }).status === 0;
}

// `herdr-app check` loads a mod once and prints what is wrong with it. It also drops
// gpui-kit.d.ts/jsconfig.json into the folder it checked; those never ship, so take them back out.
// What `herdr-app check` said, with the two stubs it drops into the folder taken back out.
function checkReport(dir, code, stdout, stderr) {
  const reasons = `${stdout}${stderr}`.split("\n").map((s) => s.trim())
    .filter((s) => s && !/^check (passed|failed):/.test(s) && !/^An application directory must contain main\.js/.test(s))
    .map((s) => s.replace(/herdr\?m=[0-9a-f]+/, "herdr"));
  try { for (const n of readdirSync(dir)) if (n.endsWith(".d.ts") || n === "jsconfig.json") rmSync(join(dir, n), { force: true }); } catch { /* gone meanwhile */ }
  return { ok: code === 0, reasons };
}

export function checkMod(dir) {
  if (!herdrVersion()) return { ok: false, missing: true, reasons: ["herdr-app not found on PATH"] };
  const r = spawnSync("herdr-app", ["check", dir], { encoding: "utf8", windowsHide: true });
  return checkReport(dir, r.status, r.stdout, r.stderr);
}

// The same check without blocking the event loop, so the live list can redraw while it runs.
function checkModAsync(dir) {
  if (!herdrVersion()) return Promise.resolve({ ok: false, missing: true, reasons: ["herdr-app not found on PATH"] });
  return new Promise((resolve) => {
    let stdout = "", stderr = "", done = false;
    const finish = (r) => { if (!done) { done = true; resolve(r); } };
    let p;
    try { p = spawn("herdr-app", ["check", dir], { windowsHide: true }); } catch { return finish({ ok: false, missing: true, reasons: ["herdr-app not found on PATH"] }); }
    p.stdout?.on("data", (d) => { stdout += d; });
    p.stderr?.on("data", (d) => { stderr += d; });
    p.on("error", () => finish({ ok: false, missing: true, reasons: ["herdr-app not found on PATH"] }));
    p.on("close", (code) => finish(checkReport(dir, code, stdout, stderr)));
  });
}

// ---------------------------------------------------------------------------
// Changes

function copyMod(src, dest, dry) {
  if (dry) return;
  rmSync(dest, { recursive: true, force: true });
  cpSync(src, dest, { recursive: true, filter: (p) => shipped(basename(p)) });
}

// Merge keys.json files into the home's keys.json, key by key: a binding that is set stays, and is
// reported. The first merge that changes the file keeps a copy of it as it was.
export function mergeKeys(home, files, dry) {
  const target = join(home, "keys.json");
  const current = readJson(target, {});
  const before = JSON.stringify(current);
  const added = [], kept = [];
  for (const f of files) {
    for (const [section, keys] of Object.entries(readJson(f, {}))) {
      current[section] ??= {};
      for (const [key, action] of Object.entries(keys ?? {})) {
        if (current[section][key] !== undefined) {
          if (current[section][key] !== action) kept.push(`${key} in "${section}": yours is ${current[section][key]}`);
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
  return { added, kept: [...new Set(kept)], changed };
}

function installLayout(home, layoutFile, dry) {
  const dest = join(home, "layouts", basename(layoutFile));
  const text = readFileSync(layoutFile, "utf8");
  const state = !existsSync(dest) ? "installed" : readFileSync(dest, "utf8") === text ? "same" : "replaced";
  if (!dry) { mkdirSync(dirname(dest), { recursive: true }); writeFileSync(dest, text); }
  return { dest, state };
}

function activateLayout(home, name, dry) {
  if (appLive()) {
    if (dry) return { how: "live", ok: true };
    const r = spawnSync("herdr-app", ["do", "layout.switch", JSON.stringify({ name })], { encoding: "utf8", windowsHide: true });
    return { how: "live", ok: r.status === 0, out: `${r.stdout}${r.stderr}`.trim() };
  }
  if (dry) return { how: "file", ok: true };
  // App closed: the files are ours to write; Herdr reads shared.json at start.
  const file = join(home, "shared.json");
  const sh = readJson(file, {});
  sh.layout = name;
  mkdirSync(home, { recursive: true });
  writeFileSync(file, JSON.stringify(sh, null, 2) + "\n");
  return { how: "file", ok: true };
}

// Layouts in the home that lose a block mod to a removal.
// What earlier releases of herdgate left in a Herdr home under the old names. Installing,
// updating or applying the layout moves the user's choices to the new names and removes the old
// copies once their replacement is in the home, so an upgrade leaves no stale tool behind.
export const LEGACY_MODS = { "powertools-settings": "herdgate-settings" };
export const LEGACY_LAYOUTS = { "herdr-powertools": "herdgate-mods" };
export const LEGACY_SHARED = { "powertools.features": "herdgate.features" };
const LEGACY_KEYS_BACKUP = "keys.json.bak-powertools";

export function cleanLegacy(home, ctx, { dry = false, installing = [], layoutReady = false } = {}) {
  const done = [];
  const own = herdrsOwn(home);
  // Old mod folders go only when the replacement is (or is being) installed and the folder is not
  // one Herdr installed itself.
  for (const [oldId, newId] of Object.entries(LEGACY_MODS)) {
    const oldDir = join(home, "mods", oldId), newDir = join(home, "mods", newId);
    if (!existsSync(oldDir) || own.has(oldId)) continue;
    const pkg = ctx.mods.find((m) => m.id === newId)?.package ?? newId;
    if (!installing.includes(pkg) && !existsSync(newDir)) continue;
    if (!dry) rmSync(oldDir, { recursive: true, force: true });
    done.push(`${dry ? "would remove" : "removed"} old mod ${oldId} (now ${newId})`);
  }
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
      if (sh.layout === oldName && haveLayout && !appLive()) {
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
  // Old layout files, once the new layout is installed and Herdr is not still showing the old one.
  const now = readJson(sharedFile, {});
  for (const [oldName] of legacyLayouts) {
    const oldFile = join(home, "layouts", `${oldName}.json`);
    if (!existsSync(oldFile) || !haveLayout) continue;
    if (now?.layout === oldName && appLive()) continue;
    if (!dry) rmSync(oldFile, { force: true });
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

function layoutLoss(home, removed) {
  const lines = [];
  const dir = join(home, "layouts");
  if (!removed.length || !existsSync(dir)) return lines;
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".json")).sort()) {
    let needs;
    try { needs = layoutMods(join(dir, f)); } catch { continue; }
    const lost = removed.filter((id) => needs.has(id));
    if (lost.length) lines.push(`layout ${f.replace(/\.json$/, "")} loses ${lost.join(", ")}: Herdr hides a layout whose block mod is missing`);
  }
  return lines;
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

export function createSession(ctx, home) {
  const state = installedState(home, ctx.mods);
  return {
    home, state, rows: rowsFromState(state, ctx.packages, ctx.docs), cursor: 0, marks: new Map(), notes: [],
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

// Applies the marks: copies installs and updates, removes, merges the keys of what the home holds,
// installs and switches the layout when its mods are there, checks what was installed. Every step
// is reported before it starts and after it ends, with the row it is about, so the list can show
// the work as it happens. The outcome goes to s.notes and back. A dry run writes nothing and the
// session stays as it was.
export async function applySession(s, ctx, dry = false, noCheck = false, onProgress = () => {}) {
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
  // it is doing ("layout herdgate-mods", "keys.json", "check git-panel").
  const stepLabel = (st) => st.what === "layout" ? `layout ${st.row.replace(/^layout:/, "")}`
    : st.what === "keys" ? "keys.json"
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
  const needed = layoutMods(ctx.layoutFile);
  const layoutPkgs = new Set(ctx.mods.filter((m) => needed.has(m.id)).map((m) => m.package));
  const layoutFile = join(s.home, "layouts", `${ctx.layoutName}.json`);
  const layoutInstalled = existsSync(layoutFile);
  const touchingLayout = [...installs, ...removes].some((p) => layoutPkgs.has(p));
  const wantLayout = installs.length > 0 && (layoutInstalled || touchingLayout || installs.length === ctx.packages.length);
  // Herdr leaves a layout out of its picker when the mod of one of its blocks is missing, so the
  // layout brings the mods it names (when it is being installed or updated).
  const rowsByName = new Map(s.rows.map((r) => [r.name, r]));
  const layoutAdds = wantLayout && installs.length
    ? ctx.mods.filter((m) => needed.has(m.id) && !installs.includes(m.package) && !removes.includes(m.package)
      && !currentCopy(rowsByName.get(m.package) ?? { installed: "-" })).map((m) => m.package)
    : [];
  const toInstall = [...new Set([...installs, ...layoutAdds])].sort();
  s.checks = new Map(s.checks ?? []);
  // The plan, in the order the steps run: what is marked, then the layout, keys and checks.
  for (const pkg of toInstall) {
    const mods = ctx.mods.filter((m) => m.package === pkg).map((m) => m.id);
    plan(pkg, s.marks.get(pkg) === "update" ? "update" : "install", mods.join(", "));
  }
  for (const pkg of removes) plan(pkg, "remove", ctx.mods.filter((m) => m.package === pkg).map((m) => m.id).join(", "));
  if (wantLayout) plan(`layout:${ctx.layoutName}`, "layout", ctx.layoutName);
  if (toInstall.length) plan("keys", "keys", "keys.json");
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
  if (layoutAdds.length) notes.push(`  for the layout ${ctx.layoutName}: ${[...new Set(layoutAdds)].sort().join(", ")}`);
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
  // The layout is installed and made current in the same pass, so Herdr shows the mods at once.
  const layoutStep = `layout:${ctx.layoutName}`;
  if (wantLayout) {
    const planned = new Set(toInstall.flatMap((p) => ctx.mods.filter((m) => m.package === p).map((m) => m.id)));
    const missingLayout = [...needed].filter((id) => !planned.has(id) && !existsSync(join(s.home, "mods", id)));
    await start(layoutStep);
    if (missingLayout.length) {
      notes.push(`layout ${ctx.layoutName} skipped: missing ${missingLayout.join(", ")}`);
      await done(layoutStep, "skipped");
    } else {
      const st = installLayout(s.home, ctx.layoutFile, dry).state;
      const a = activateLayout(s.home, ctx.layoutName, dry);
      notes.push(a.ok
        ? `layout ${ctx.layoutName}: ${st === "same" ? "already installed" : st}; ${a.how === "live" ? "shown in Herdr now" : "set as current in shared.json"}`
        : `layout ${ctx.layoutName}: ${st === "same" ? "already installed" : st}; could not switch the running app: ${a.out}`);
      await done(layoutStep);
    }
  }
  // Old names and the old layout are tidied in the same pass, once their replacements are here.
  const legacy = cleanLegacy(s.home, ctx, { dry, installing: toInstall, layoutReady: wantLayout });
  notes.push(...legacy);
  if (dry) {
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
    notes.push(`keys.json: ${k.added.length} added${k.kept.length ? `, ${k.kept.length} of yours kept (${k.kept.join("; ")})` : ""}${k.changed ? "" : " (nothing to change)"}`);
    await done("keys");
  }
  notes.push(...layoutLoss(s.home, removed));
  const checks = new Map(s.checks ?? []);
  for (const id of removed) checks.delete(id);
  let fails = [];
  if (checkIds.length) {
    const have = herdrVersion();
    const targets = checkTargets(ctx, s.home, toInstall);
    const results = [];
    for (const t of targets) {
      let r;
      if (t.status === "missing") r = { ...t, result: "missing", reasons: [] };
      else if (!t.hasMain) r = { ...t, result: "skip", reasons: ["no main.js: a link handler or block helper, loaded with its layout"] };
      else {
        await start(`check:${t.id}`);
        const c = await checkModAsync(t.dir);
        r = { ...t, result: c.ok ? "ok" : "fail", reasons: c.reasons, fail: !c.ok, missing: !!c.missing };
        await done(`check:${t.id}`, r.result === "ok" ? "done" : "failed");
      }
      results.push(r);
      checks.set(t.id, { result: r.result, reasons: r.reasons });
    }
    s.checks = checks;
    fails = results.filter((r) => r.result === "fail");
    const skipped = results.filter((r) => r.result === "skip").length;
    notes.push(`check on herdr-app ${have ?? "not found on PATH"}: ${results.length - fails.length - skipped} of ${results.length - skipped} load`);
    for (const r of fails) {
      const newer = r.herdr && have && cmpVersion(have, r.herdr) < 0;
      notes.push(`  FAIL ${r.id}${newer ? ` (needs Herdr ${r.herdr})` : ""}: ${r.reasons.join("; ")}`);
    }
  }
  s.checks = checks;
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
    `Herdr home: ${s.home}   herdr-app: ${have ?? "not found on PATH"}   layout: ${currentLayout(s.home) ?? "default"}${staleCount ? c.yellow(`   ${staleCount} mods need Herdr ${ctx.manifest.builtFor}+`) : ""}`,
    "",
    `  ${pad("", 5)}${pad("PACKAGE", 20)}${pad("INSTALLED", 13)}${pad("NEW VERSION", 12)}${pad("VERSION", 15)}${pad("HERDR", 10)}WHAT`,
  ];
  const room = Math.max(18, width - 78);
  // While an apply runs, its own steps are the live ones; after it ends they stay on the screen.
  const steps = s.progress?.steps ?? s.steps ?? new Map();
  const busy = !!s.progress && s.progress.current !== null;
  s.rows.forEach((r, i) => {
    const mark = s.marks.get(r.name);
    const step = steps.get(r.name);
    const failed = r.installed !== "-" && r.mods.some((id) => s.checks?.get(id)?.result === "fail");
    const base = STATE_LABEL[r.installed] ?? r.installed;
    // While a row's step runs, the row says what is happening to it; once it is done, the row
    // shows the state it now has (installed, removed) and keeps the highlight.
    const RUNNING = { install: "installing", update: "updating", remove: "removing", check: "checking", layout: "layout", keys: "keys" };
    const rowStepLabel = step?.state === "running" ? RUNNING[step.what] ?? step.what : step?.state === "failed" ? "failed" : null;
    const shown = `${rowStepLabel ?? mark ?? base}${failed && !mark ? " !" : ""}`;
    const stateColor = step?.state === "running" ? c.cyan : step?.state === "failed" ? c.red : step?.state === "skipped" ? c.dim
      : step?.state === "done" ? c.green
      : mark === "install" ? c.green : mark === "update" ? c.yellow : mark === "remove" ? c.red : failed ? c.red
      : { yes: c.green, partly: c.yellow, "-": c.dim }[r.installed];
    const newText = r.installed === "-" ? "-" : r.newVersion ? "yes" : "no";
    const newColor = newText === "yes" ? c.yellow : newText === "no" ? c.green : c.dim;
    const versionText = r.installedVersion && r.version && r.installedVersion !== r.version ? `${r.installedVersion} → ${r.version}` : r.version ?? "-";
    const stale = !!have && cmpVersion(have, r.herdr) < 0;
    const herdrText = pad(stale ? `${r.herdr} !` : r.herdr, 10);
    const text = `  ${pad(String(i + 1), 3)}  ${pad(r.name, 20)}${stateColor(pad(shown, 13))}${newColor(pad(newText, 12))}${pad(versionText, 15)}${stale ? c.yellow(herdrText) : herdrText}${cut(r.summary, room)}`;
    // A row the apply is on right now is bold cyan, one that finished is green, a failed one red,
    // one that was skipped dim; the row under the cursor stays reversed as well.
    const body = step?.state === "running" ? c.cyanBold(text) : step?.state === "done" ? c.green(text)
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
    const pending = [...p.steps.values()].filter((x) => x.state === "pending").map((x) => x.what === "layout" ? `layout ${x.row.slice(7)}` : x.what === "keys" ? "keys.json" : x.what === "check" ? `check ${x.detail}` : `${x.what} ${x.row}`);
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
function interactive(ctx, home, out, args) {
  const s = createSession(ctx, home);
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
      if (changed && !dry) out.log("Herdr reloads the mods as files change.");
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
    `Herdr home: ${home}   herdr-app: ${herdrVersion() ?? "not found on PATH"}   layout: ${currentLayout(home) ?? "default"}`,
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
      packages: pickerRows(ctx, home).map(({ docs, ...r }) => ({ ...r, docs: docs?.rel ?? null })),
      mods: rowsOf(ctx, home).map(({ dir, ...m }) => ({ ...m, docs: ctx.docs.get(m.package)?.rel ?? null })),
    }, null, 2));
    return 0;
  }
  printTable(out, ctx, home, ctx.version);
  return 0;
}

// The mods to load with `herdr-app check`: those of the named packages, or every folder in the home.
function checkTargets(ctx, home, names) {
  const dir = join(home, "mods");
  const known = new Map(ctx.mods.map((m) => [m.id, m]));
  const ids = names.length ? ctx.mods.filter((m) => names.includes(m.package)).map((m) => m.id)
    : existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort() : [];
  return ids.map((id) => {
    const k = known.get(id), d = join(dir, id);
    return { id, dir: d, hasMain: existsSync(join(d, "main.js")), herdr: k?.herdr ?? null, status: k ? compare(k.dir, d) : existsSync(d) ? "other" : "missing" };
  });
}

function runChecks(targets, onEach = () => {}) {
  return targets.map((t, i) => {
    let r;
    if (t.status === "missing") r = { ...t, result: "missing", reasons: [] };
    else if (!t.hasMain) r = { ...t, result: "skip", reasons: ["no main.js: a link handler or block helper, loaded with its layout"] };
    else {
      const c = checkMod(t.dir);
      r = { ...t, result: c.ok ? "ok" : "fail", reasons: c.reasons, fail: !c.ok, missing: !!c.missing };
    }
    onEach(r, i, targets.length);
    return r;
  });
}

// One result as a line: `FAIL agent-usage (needs Herdr 0.1.21): ...`, `ok git-panel`, `— editor-links (no main.js: ...)`.
function checkLine(r, have) {
  if (r.result === "fail") {
    const newer = r.herdr && have && cmpVersion(have, r.herdr) < 0;
    return `FAIL ${r.id}${newer ? ` (needs Herdr ${r.herdr})` : ""}: ${r.reasons.join("; ")}`;
  }
  if (r.result === "skip") return `— ${r.id} (${r.reasons[0]})`;
  if (r.result === "missing") return `— ${r.id} (not installed)`;
  return `ok ${r.id}`;
}

function printCheck(out, results) {
  const have = herdrVersion();
  const checked = results.filter((r) => r.result === "ok" || r.result === "fail");
  const fails = checked.filter((r) => r.fail);
  out.log(`  check on herdr-app ${have}: ${checked.length - fails.length} of ${checked.length} load`);
  if (!checked.length) out.log(have ? "    nothing to load: no installed mod with a main.js" : "    nothing to check: herdr-app not found on PATH");
  return fails;
}

function installedPackages(ctx, home) {
  return ctx.packages.filter((p) => ctx.mods.some((m) => m.package === p && existsSync(join(home, "mods", m.id))));
}

function activateLine(ctx, layout, dry) {
  const how = layout.how === "live" ? (dry ? "would show in Herdr" : "shown in Herdr now") : (dry ? "would set current in shared.json" : "set as current in shared.json");
  return layout.active === false
    ? `  layout ${ctx.layoutName} → ${layout.file} (${layout.state}); could not switch the running app: ${layout.out ?? ""}`
    : `  layout ${ctx.layoutName} → ${layout.file} (${layout.state}); ${how}`;
}

function cmdInstall(args, ctx, home, out, opts = {}) {
  const dry = args.includes("--dry-run"), json = args.includes("--json"), noCheck = args.includes("--no-check");
  const update = opts.update === true;
  const names = args.filter((a) => !a.startsWith("--"));
  const all = names.length === 0 || names.includes("all");
  const rows = pickerRows(ctx, home);
  const rowsByName = new Map(rows.map((r) => [r.name, r]));
  let chosen;
  if (update && !all) chosen = resolveNames(names, ctx);
  else if (update) {
    const legacy = Object.entries(LEGACY_MODS)
      .filter(([oldId]) => existsSync(join(home, "mods", oldId)))
      .map(([, newId]) => ctx.mods.find((m) => m.id === newId)?.package)
      .filter((p) => p && !currentCopy(rowsByName.get(p) ?? { installed: "-" }));
    chosen = [...new Set([...rows.filter((r) => isOutdated(r)).map((r) => r.name), ...legacy])].sort();
  } else chosen = all ? [...ctx.packages] : resolveNames(names, ctx);
  const needed = layoutMods(ctx.layoutFile);
  const layoutPkgs = new Set(ctx.mods.filter((m) => needed.has(m.id)).map((m) => m.package));
  const layoutFile = join(home, "layouts", `${ctx.layoutName}.json`);
  const layoutInstalled = existsSync(layoutFile);
  const report = { home, dry, update, packages: [], layout: null, keys: null, check: [], legacy: [] };
  if (!chosen.length && (update || all)) {
    // Nothing to copy, but old names, keys and the layout may still need tidying.
    const legacy = cleanLegacy(home, ctx, { dry, layoutReady: layoutInstalled });
    report.legacy = legacy;
    if (layoutInstalled) {
      const L = installLayout(home, ctx.layoutFile, dry);
      const a = activateLayout(home, ctx.layoutName, dry);
      report.layout = { name: ctx.layoutName, file: L.dest, state: L.state, active: a.ok, how: a.how, out: a.ok ? null : a.out };
    }
    report.upToDate = true;
    if (json) out.log(JSON.stringify(report, null, 2));
    else {
      out.log(update ? "Every installed package is current" : "Every package is current");
      if (report.layout) out.log(activateLine(ctx, report.layout, dry));
      for (const l of legacy) out.log(`  ${l}`);
      if (dry) out.log("Dry run: nothing changed.");
    }
    return 0;
  }
  const touchingLayout = chosen.some((p) => layoutPkgs.has(p));
  const wantLayout = chosen.length > 0 && (layoutInstalled || touchingLayout || chosen.length === ctx.packages.length);
  if (wantLayout) {
    const extra = ctx.mods.filter((m) => needed.has(m.id) && !chosen.includes(m.package)
      && !currentCopy(rowsByName.get(m.package) ?? { installed: "-" })).map((m) => m.package);
    if (extra.length) {
      chosen = [...new Set([...chosen, ...extra])].sort();
      report.layoutAdds = [...new Set(extra)].sort();
    }
  }
  const verb = update ? (dry ? "Would update" : "Updating") : (dry ? "Would install" : "Installing");
  const where = update ? "" : " into";
  if (!json) out.log(`${verb}${where} ${join(home, "mods")} — ${chosen.length} package${chosen.length === 1 ? "" : "s"}${report.layoutAdds?.length ? ` (layout adds ${report.layoutAdds.length}: ${report.layoutAdds.join(", ")})` : ""}`);
  for (const [i, pkg] of chosen.entries()) {
    const mods = ctx.mods.filter((m) => m.package === pkg);
    const states = mods.map((m) => installedState(home, [m])[0]);
    const note = states.every((x) => x.status === "same" && !x.outdated) ? " (already current)" : states.some((x) => x.status === "differs" || x.outdated) ? " (replacing a changed copy)" : "";
    if (!json) out.log(`  [${i + 1}/${chosen.length}] ${dry ? "would copy" : "copying"} ${pkg}${note}: ${mods.map((m) => m.id).join(" ")}`);
    for (const m of mods) copyMod(m.dir, join(home, "mods", m.id), dry);
    report.packages.push({ package: pkg, mods: mods.map((m) => m.id), version: versionList(mods.map((m) => m.version)), installedVersion: versionList(states.map((x) => x.installedVersion)) });
  }
  let layoutReady = false;
  if (wantLayout) {
    const planned = new Set(chosen.flatMap((p) => ctx.mods.filter((m) => m.package === p).map((m) => m.id)));
    const missingLayout = [...needed].filter((id) => !planned.has(id) && !existsSync(join(home, "mods", id)));
    if (missingLayout.length) {
      report.layout = { name: ctx.layoutName, skipped: true, missing: missingLayout };
      if (!json) out.log(`  layout ${ctx.layoutName} skipped: missing ${missingLayout.join(", ")}`);
    } else {
      const L = installLayout(home, ctx.layoutFile, dry);
      const a = activateLayout(home, ctx.layoutName, dry);
      report.layout = { name: ctx.layoutName, file: L.dest, state: L.state, active: a.ok, how: a.how, out: a.ok ? null : a.out };
      layoutReady = true;
      if (!json) out.log(activateLine(ctx, report.layout, dry));
    }
  }
  const legacy = cleanLegacy(home, ctx, { dry, installing: chosen, layoutReady });
  report.legacy = legacy;
  if (!json) for (const l of legacy) out.log(`  ${l}`);
  const held = installedPackages(ctx, home);
  const k = mergeKeys(home, held.map(keysFile).filter(Boolean), dry);
  report.keys = { added: k.added.length, kept: k.kept, changed: k.changed };
  if (!json) out.log(`  keys.json: ${k.added.length} bindings added${k.kept.length ? `, ${k.kept.length} of yours kept (${k.kept.join("; ")})` : ""}${k.changed ? "" : " (nothing to change)"}`);
  let fails = [];
  if (!dry && !json && !noCheck) {
    const targets = checkTargets(ctx, home, chosen);
    const have = herdrVersion();
    out.log(`  checking ${targets.length} mod${targets.length === 1 ? "" : "s"} with herdr-app ${have ?? "(not found on PATH)"}…`);
    const results = runChecks(targets, (r, i, n) => out.log(`  [${i + 1}/${n}] ${checkLine(r, have)}`));
    report.check = results.map(({ dir, ...r }) => r);
    fails = printCheck(out, results);
  }
  if (json) out.log(JSON.stringify(report, null, 2));
  else if (!dry) out.log("Herdr reloads the mods as files change.");
  else out.log("Dry run: nothing changed.");
  return fails.length ? 1 : 0;
}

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
  if (all && existsSync(layoutFile)) {
    const installed = readJson(join(home, "installed.json"), {});
    if (installed[`layout:${ctx.layoutName}`]) kept.push(`layout:${ctx.layoutName}`);
    else {
      if (!dry) rmSync(layoutFile, { force: true });
      layout = ctx.layoutName;
      if (!json) out.log(`  layout ${ctx.layoutName}: ${dry ? "would remove" : "removed"}`);
    }
  }
  // A shared.json that still names the removed layout goes back to the default once Herdr is closed,
  // so the next start does not ask for a layout that is gone.
  let layoutReset = null;
  if (layout && !appLive()) {
    const shFile = join(home, "shared.json");
    const sh = readJson(shFile, null);
    if (sh && sh.layout === layout) {
      if (!dry) { delete sh.layout; writeFileSync(shFile, JSON.stringify(sh, null, 2) + "\n"); }
      layoutReset = layout;
      if (!json) out.log(`  shared.json no longer names layout ${layout} (back to the default)`);
    }
  }
  const loss = all ? [] : layoutLoss(home, removed);
  if (!json && !dry) for (const l of loss) out.log(`  ${l}`);
  if (json) out.log(JSON.stringify({ home, dry, removed, kept, notInstalled, layout, layoutReset, loss }, null, 2));
  return 0;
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
  if (!sub && !(process.stdin.isTTY && process.stdout.isTTY)) {
    out.log(HELP);
    return 0;
  }
  const ctx = { ...discover(), version: opts.version ?? "" };
  // A terminal on both ends gets the live list for `list` or no subcommand; install, update and
  // remove run at once, so a script and a person do the same thing without a confirmation screen.
  const live = process.stdin.isTTY && process.stdout.isTTY && !rest.includes("--json");
  if (live && (sub === "list" || !sub)) return interactive(ctx, home, out, rest);
  const commands = {
    list: cmdList,
    install: cmdInstall,
    update: (a, c, h, o) => cmdInstall(a, c, h, o, { update: true }),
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
