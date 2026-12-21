// herdgate mods — the Herdr app mods bundled with this package under herdapp/ (the Power Tools
// collection, a vendored copy of stefanoginella/herdr-powertools). In a terminal it is one live
// list of them with what the Herdr home holds: mark rows to install or remove, apply, read the
// result. The same steps exist as plain commands for scripts. Nothing here talks to a running
// window, except `--switch`: Herdr reads its home when it starts, and `herdr-app check` loads
// one mod without a window.
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { emitKeypressEvents } from "node:readline";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url)); // <pkg>/bin
const ROOT = dirname(HERE);
const TREE = join(ROOT, "herdapp");
const MANIFEST = join(ROOT, "mods.manifest.json");
const KEYS_BACKUP = "keys.json.bak-powertools";

export const HELP = `usage: herdgate mods [options]          the list, live in a terminal: ↑ ↓ move, space marks the row
                                          (install what is not there, remove what is), ↵ applies, q leaves.
                                          The options preselect:
      --all             every package that is not installed yet
      --layout          also the herdr-powertools layout, and the mods it needs
      --switch          make that layout current (with --layout, or once it is installed); in the
                        live list, s turns this on
      --keys            merge the keys of what is installed into keys.json; bindings you set are kept
      --dry-run         show what would change, change nothing
      --no-check        skip \`herdr-app check\` after installing
  herdgate mods list [--json]           the list as a table (a terminal gets the live one)
  herdgate mods installed               every mod folder in the Herdr home, and where it came from
  herdgate mods install <name ...>      copy mod packages into the Herdr home at once
  herdgate mods install                 in a terminal: the list with every package not installed marked
  herdgate mods uninstall <name ...>    remove packages this command installed
  herdgate mods check [name ...]        load installed mods once with \`herdr-app check\` (all without a name)
  herdgate mods layout [--switch]       install the layout alone
  herdgate mods docs <name ...>         the feature page of a package: the copy in this package, and upstream

  A name is a package (git-panel, file-editor, hide-names) or one of its mods (go-to, editor-links).
  Herdr reads its mods at start: restart the app after a change.
  --app-home <dir>   the Herdr home (default: $HERDR_APP_HOME, else ~/.config/herdr-app)
  --json             machine-readable output`;

// ---------------------------------------------------------------------------
// The bundled tree

// What a mod folder holds once Herdr loads it. Tests, editor stubs and tool caches stay behind;
// upstream's docs/sync-mods.py copies the same set.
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
  // The feature page of each package: the copy under herdapp/ (shipped with this package) and the
  // same page upstream, at the pinned commit.
  const docs = new Map();
  for (const p of manifest.packages) {
    if (p.docs) docs.set(p.name, { file: join(TREE, p.docs), rel: p.docs, url: manifest.docsUrl ? `${manifest.docsUrl}${manifest.ref}/${p.docs}` : null });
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
        package: pkg, id, dir: d, title: meta.title ?? id, hasMain: existsSync(join(d, "main.js")),
        where: where.join("+") || "keys", herdr: facts.herdr, summary: facts.summary, needs: facts.needs,
      });
    }
  }
  return { manifest, layoutName, layoutFile, mods, docs, packages: [...new Set(mods.map((m) => m.package))] };
}

// A package's own keys (what upstream's docs/install-windows.py merges), when it has any.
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

// The mods Herdr itself installed (upstream's docs/sync-mods.py keeps installed.json): never touched here.
function herdrsOwn(home) {
  const list = readJson(join(home, "installed.json"), {});
  return new Set(Object.keys(list ?? {}).filter((k) => !k.startsWith("layout:")));
}

export function installedState(home, mods) {
  return mods.map((m) => ({ ...m, status: compare(m.dir, join(home, "mods", m.id)) }));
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
      title: readJson(join(d, "mod.json"), {}).title ?? e.name, size,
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

// "yes" (every mod as bundled), "partly", "-" (none) or "changed" (a copy was edited by hand).
function rowsFromState(state, packages, docs) {
  return packages.map((p) => {
    const mods = state.filter((m) => m.package === p);
    const st = mods.map((m) => m.status);
    const installed = st.includes("differs") ? "changed" : st.every((s) => s === "same") ? "yes" : st.includes("same") ? "partly" : "-";
    return {
      name: p, mods: mods.map((m) => m.id), needs: mods[0]?.needs ?? [], summary: mods[0]?.summary ?? "",
      herdr: mods.map((m) => m.herdr).sort(cmpVersion).pop() ?? "", installed, docs: docs?.get(p) ?? null,
    };
  });
}

export function pickerRows(ctx, home) {
  return rowsFromState(installedState(home, ctx.mods), ctx.packages, ctx.docs);
}

// ---------------------------------------------------------------------------
// The live list. The session is plain state — rows, cursor, marks, two switches, the outcome of
// the last apply — so that keys, applying and drawing are three functions that can run anywhere.

export function createSession(ctx, home) {
  const state = installedState(home, ctx.mods);
  return { home, state, rows: rowsFromState(state, ctx.packages, ctx.docs), cursor: 0, marks: new Map(), layout: false, keys: true, switch: false, notes: [], progress: "", checks: new Map() };
}

function refresh(s, ctx) {
  s.state = installedState(s.home, ctx.mods);
  s.rows = rowsFromState(s.state, ctx.packages, ctx.docs);
  s.cursor = Math.min(s.cursor, Math.max(0, s.rows.length - 1));
}

const fullyInstalled = (r) => r.installed === "yes" || r.installed === "changed";

// One key on the session (readline's key: name, ctrl). Returns "apply" or "quit" when it means that.
export function press(s, key) {
  const k = key?.name ?? "";
  if ((key?.ctrl && k === "c") || k === "escape") return "quit";
  const n = s.rows.length;
  if (!n) return null;
  // What the screen says right after a key that changed something — a mark left without a word
  // looks like nothing happened.
  const hint = () => {
    const parts = [];
    if (s.marks.size === 1) parts.push([...s.marks][0].join(": "));
    else if (s.marks.size > 1) parts.push(`${s.marks.size} marked`);
    if (s.layout) parts.push("layout");
    if (s.switch) parts.push("switch");
    s.notes = parts.length ? [`${parts.join(", ")} — press ↵ to apply`] : [];
  };
  switch (k) {
    case "up": s.cursor = (s.cursor + n - 1) % n; return null;
    case "down": s.cursor = (s.cursor + 1) % n; return null;
    case "home": s.cursor = 0; return null;
    case "end": s.cursor = n - 1; return null;
    case "return": case "enter": return "apply";
    case "space": {
      const r = s.rows[s.cursor];
      if (s.marks.has(r.name)) s.marks.delete(r.name); else s.marks.set(r.name, fullyInstalled(r) ? "remove" : "install");
      hint();
      return null;
    }
    case "q": return "quit";
    case "a":
      for (const r of s.rows) if (!fullyInstalled(r)) s.marks.set(r.name, "install");
      hint();
      return null;
    case "c": s.marks.clear(); hint(); return null;
    case "l": s.layout = !s.layout; hint(); return null;
    case "s": s.switch = !s.switch; hint(); return null;
    case "k": s.keys = !s.keys; return null;
    default: return null;
  }
}

// Applies the marks and the switches: copies, removes, installs or activates the layout, merges
// the keys of what the home holds, checks what was installed. The outcome goes to s.notes and
// back. A dry run writes nothing and the session stays as it was.
// Applies the marks and the switches. Async because each `herdr-app check` is a child process:
// the screen can say which package is being copied and which mod is being checked while it runs.
export async function applySession(s, ctx, dry = false, noCheck = false, onProgress = () => {}) {
  const step = async (msg) => {
    s.progress = msg;
    onProgress(msg);
    await new Promise((r) => setImmediate(r));
  };
  const installs = s.rows.filter((r) => s.marks.get(r.name) === "install").map((r) => r.name);
  const removes = s.rows.filter((r) => s.marks.get(r.name) === "remove").map((r) => r.name);
  if (!installs.length && !removes.length && !s.layout && !s.switch) {
    s.notes = ["nothing marked: press space on a row (a marks every package not installed), then ↵"];
    s.progress = "";
    return { notes: s.notes, fails: [], changed: false };
  }
  // Herdr leaves a layout out of its picker when the mod of one of its blocks is missing, so the
  // layout brings the mods it names.
  const needed = layoutMods(ctx.layoutFile);
  const layoutAdds = s.layout
    ? ctx.mods.filter((m) => needed.has(m.id) && !installs.includes(m.package) && !removes.includes(m.package)
      && s.rows.find((r) => r.name === m.package && !fullyInstalled(r))).map((m) => m.package)
    : [];
  const toInstall = [...new Set([...installs, ...layoutAdds])].sort();
  const notes = [];
  for (const [i, pkg] of toInstall.entries()) {
    const mods = ctx.mods.filter((x) => x.package === pkg);
    await step(`${dry ? "would copy" : "copying"} ${pkg} (${i + 1} of ${toInstall.length}): ${mods.map((m) => m.id).join(", ")}`);
    for (const m of mods) copyMod(m.dir, join(s.home, "mods", m.id), dry);
  }
  if (toInstall.length) notes.push(`${dry ? "would install" : "installed"} ${toInstall.join(", ")}`);
  if (layoutAdds.length) notes.push(`  for the layout ${ctx.layoutName}: ${[...new Set(layoutAdds)].sort().join(", ")}`);
  const own = herdrsOwn(s.home);
  const removed = [], kept = [];
  let ri = 0;
  for (const pkg of removes) {
    const mods = ctx.mods.filter((x) => x.package === pkg);
    await step(`${dry ? "would remove" : "removing"} ${pkg} (${++ri} of ${removes.length}): ${mods.map((m) => m.id).join(", ")}`);
    for (const m of mods) {
      const dest = join(s.home, "mods", m.id);
      if (!existsSync(dest)) continue;
      if (own.has(m.id)) { kept.push(m.id); continue; }
      if (!dry) rmSync(dest, { recursive: true, force: true });
      removed.push(m.id);
    }
  }
  if (removed.length) notes.push(`${dry ? "would remove" : "removed"} ${removed.join(", ")}`);
  if (kept.length) notes.push(`  kept, Herdr's own: ${kept.join(", ")}`);
  if (s.layout) {
    await step(`${dry ? "checking" : "installing"} layout ${ctx.layoutName}…`);
    const st = installLayout(s.home, ctx.layoutFile, dry).state;
    notes.push(`layout ${ctx.layoutName}: ${st === "same" ? "already installed" : st}`);
    const cur = currentLayout(s.home);
    if (!s.switch && cur !== ctx.layoutName) {
      notes.push(`  not the layout Herdr shows (${cur ?? "default"}): turn s on and press ↵, or run herdgate mods layout --switch`);
    }
  }
  if (s.switch) {
    if (!s.layout && !existsSync(join(s.home, "layouts", `${ctx.layoutName}.json`))) notes.push(`layout ${ctx.layoutName} is not installed: turn l on first`);
    else {
      await step(`${dry ? "would switch" : "switching"} to layout ${ctx.layoutName}…`);
      const a = activateLayout(s.home, ctx.layoutName, dry);
      notes.push(a.ok ? `layout ${ctx.layoutName} is now current (${a.how === "live" ? "switched in the running app" : "set in shared.json; takes effect at the next start"})` : `could not switch the running app: ${a.out}`);
    }
  }
  if (dry) {
    s.notes = notes;
    s.progress = "";
    return { notes, fails: [], changed: false };
  }
  refresh(s, ctx);
  if (s.keys && toInstall.length) {
    await step("merging keys.json…");
    const held = [...new Set(s.state.filter((m) => m.status !== "missing").map((m) => m.package))];
    const k = mergeKeys(s.home, held.map(keysFile).filter(Boolean), false);
    notes.push(`keys.json: ${k.added.length} added${k.kept.length ? `, ${k.kept.length} of yours kept (${k.kept.join("; ")})` : ""}${k.changed ? "" : " (nothing to change)"}`);
  }
  notes.push(...layoutLoss(s.home, removed));
  let fails = [];
  const checks = new Map(s.checks ?? []);
  for (const id of removed) checks.delete(id);
  if (toInstall.length && !noCheck) {
    const targets = checkTargets(ctx, s.home, toInstall);
    const results = [];
    const have = herdrVersion();
    const loadable = targets.filter((t) => t.status !== "missing" && t.hasMain).length;
    let ci = 0;
    for (const t of targets) {
      let r;
      if (t.status === "missing") r = { ...t, result: "missing", reasons: [] };
      else if (!t.hasMain) r = { ...t, result: "skip", reasons: ["no main.js: a link handler or block helper, loaded with its layout"] };
      else {
        ci++;
        await step(`checking ${t.id} (${ci} of ${loadable})…`);
        const c = await checkModAsync(t.dir);
        r = { ...t, result: c.ok ? "ok" : "fail", reasons: c.reasons, fail: !c.ok, missing: !!c.missing };
      }
      results.push(r);
      checks.set(t.id, { result: r.result, reasons: r.reasons });
      if (r.result === "ok" || r.result === "fail") {
        s.progress = `checking ${t.id} (${ci} of ${loadable}): ${r.result === "ok" ? "loads" : "FAIL"}`;
        onProgress(s.progress);
      }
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
  s.layout = false;
  s.switch = false;
  s.notes = notes;
  s.progress = "";
  return { notes, fails, changed: true };
}

// ANSI when the terminal has it; NO_COLOR turns it off.
const paint = (on) => (on
  ? {
    dim: (t) => `\x1b[2m${t}\x1b[22m`, bold: (t) => `\x1b[1m${t}\x1b[22m`, green: (t) => `\x1b[32m${t}\x1b[39m`,
    yellow: (t) => `\x1b[33m${t}\x1b[39m`, red: (t) => `\x1b[31m${t}\x1b[39m`, cursor: (t) => `\x1b[7m${t}\x1b[27m`,
  }
  : { dim: String, bold: String, green: String, yellow: String, red: String, cursor: String });

// The whole screen as text: two header lines, a row per package, the mods of the row under the
// cursor, the outcome of the last apply, and the keys.
const STATE_LABEL = { yes: "installed", partly: "partly", changed: "changed", "-": "not installed" };
const MOD_STATE_LABEL = { same: "installed", differs: "changed", missing: "not installed" };

export function renderSession(s, ctx, version, { color = false, width = 100 } = {}) {
  const c = paint(color);
  const have = herdrVersion();
  const stale = s.state.filter((m) => have && cmpVersion(have, m.herdr) < 0).length;
  const lines = [
    `${c.bold(`Herdr mods bundled with herdgate ${version}`)} — ${ctx.manifest.source} @ ${ctx.manifest.ref.slice(0, 7)}`,
    `Herdr home: ${s.home}   herdr-app: ${have ?? "not found on PATH"}   layout: ${currentLayout(s.home) ?? "default"}${stale ? c.yellow(`   ${stale} mods need Herdr ${ctx.manifest.builtFor}+`) : ""}`,
    "",
    `  ${pad("", 5)}${pad("PACKAGE", 20)}${pad("STATE", 14)}${pad("HERDR", 10)}WHAT`,
  ];
  const room = Math.max(24, width - 62);
  s.rows.forEach((r, i) => {
    const mark = s.marks.get(r.name);
    const failed = r.installed !== "-" && r.mods.some((id) => s.checks?.get(id)?.result === "fail");
    const stateText = mark ?? STATE_LABEL[r.installed] ?? r.installed;
    const shown = failed && !mark ? `${stateText} !` : stateText;
    const stateColor = mark === "install" ? c.green : mark === "remove" ? c.red : failed ? c.red : { yes: c.green, partly: c.yellow, changed: c.yellow, "-": c.dim }[r.installed];
    const stale = !!have && cmpVersion(have, r.herdr) < 0;
    const herdrText = pad(stale ? `${r.herdr} !` : r.herdr, 10);
    const text = `  ${pad(String(i + 1), 3)}  ${pad(r.name, 20)}${stateColor(pad(shown, 14))}${stale ? c.yellow(herdrText) : herdrText}${cut(r.summary, room)}`;
    lines.push(i === s.cursor ? c.cursor(text) : text);
  });
  const r = s.rows[s.cursor];
  if (r) {
    lines.push("");
    lines.push(c.dim(`  ─ ${r.name}: ${r.mods.join(" ")}`));
    lines.push(c.dim(`  ${pad("MOD", 20)}${pad("WHERE", 26)}${pad("HERDR", 10)}${pad("STATE", 14)}LOADS`));
    for (const m of s.state.filter((x) => x.package === r.name)) {
      const stale = !!have && cmpVersion(have, m.herdr) < 0;
      const herdrText = pad(stale ? `${m.herdr} !` : m.herdr, 10);
      const stLabel = MOD_STATE_LABEL[m.status] ?? m.status;
      const st = m.status === "same" ? c.green(pad(stLabel, 14)) : m.status === "differs" ? c.yellow(pad(stLabel, 14)) : c.dim(pad(stLabel, 14));
      const ck = s.checks?.get(m.id);
      const load = !m.hasMain ? c.dim("— (link handler)")
        : !ck ? c.dim("not checked")
        : ck.result === "ok" ? c.green("ok") : ck.result === "fail" ? c.red("FAIL") : c.dim(ck.result);
      lines.push(`  ${pad(m.id, 20)}${pad(m.where, 26)}${stale ? c.yellow(herdrText) : herdrText}${st}${load}`);
      if (ck?.result === "fail" && ck.reasons.length) lines.push(c.red(`      ${ck.reasons.join("; ")}`));
    }
    lines.push(c.dim(`  needs: ${r.needs.join("; ") || "Herdr only"}`));
    if (r.docs) lines.push(c.dim(`  docs: herdapp/${r.docs.rel}  (herdgate mods docs ${r.name} prints where to read it)`));
  }
  if (s.progress) {
    lines.push("");
    lines.push(c.yellow(`  … ${s.progress}`));
  }
  if (s.notes.length) {
    lines.push("");
    for (const n of s.notes) lines.push(`  ${n}`);
  }
  const sw = (on) => (on ? c.green("[x]") : c.dim("[ ]"));
  lines.push("");
  lines.push(`  ${c.bold("space")} mark   ${c.bold("a")} every uninstalled   ${c.bold("c")} clear   ${c.bold("l")} layout ${sw(s.layout)}   ${c.bold("s")} switch ${sw(s.switch)}   ${c.bold("k")} keys ${sw(s.keys)}   ${c.bold("↵")} apply   ${c.bold("q")} quit`);
  return lines.join("\n");
}

// The loop itself: keys in, the screen out, until q — which leaves the list on screen.
function interactive(ctx, home, out, args) {
  const s = createSession(ctx, home);
  if (args.includes("--all")) press(s, { name: "a" });
  if (args.includes("--layout")) press(s, { name: "l" });
  if (args.includes("--switch")) press(s, { name: "s" });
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
      if (changed && !dry) out.log("Herdr reads its mods at start: restart the app if it is running.");
      done(code);
    };
    const onKey = async (_str, key) => {
      if (busy) return;
      const action = press(s, key);
      if (action === "quit") return finish();
      if (action === "apply") {
        busy = true;
        s.notes = [];
        try {
          const r = await applySession(s, ctx, dry, noCheck, (msg) => { s.progress = msg; draw(); });
          changed ||= r.changed;
          code = r.fails.length ? 1 : 0;
        } catch (e) {
          s.notes = [`error: ${e?.message ?? e}`];
          code = 1;
        } finally {
          s.progress = "";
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
const kb = (n) => `${Math.round(n / 1024)} KB`;

function header(ctx, home, version) {
  return [
    `Herdr mods bundled with herdgate ${version} — ${ctx.manifest.source} @ ${ctx.manifest.ref.slice(0, 7)}`,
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
  out.log(`  ${pad("PACKAGE", 18)}${pad("MOD", 18)}${pad("WHERE", 26)}${pad("HERDR", 10)}${pad("INSTALLED", 14)}WHAT`);
  let last = null;
  for (const r of rows) {
    const herdr = r.stale ? `${r.herdr} !` : r.herdr;
    const installed = r.status === "same" ? "installed" : r.status === "differs" ? "changed" : "not installed";
    if (r.package !== last) {
      if (last !== null) out.log("");
      out.log(`  ${pad(r.package, 18)}${pad(r.id, 18)}${pad(r.where, 26)}${pad(herdr, 10)}${pad(installed, 14)}${cut(r.summary, 50)}`);
      out.log(`  ${pad("", 18)}${pad("", 18)}${pad("", 26)}${pad("", 10)}${pad("", 14)}needs: ${r.needs.join("; ") || "Herdr only"}${ctx.docs.get(r.package) ? ` · docs: herdapp/${ctx.docs.get(r.package).rel}` : ""}`);
      last = r.package;
    } else {
      out.log(`  ${pad("", 18)}${pad(r.id, 18)}${pad(r.where, 26)}${pad(herdr, 10)}${pad(installed, 14)}`);
    }
  }
  const stale = rows.filter((r) => r.stale).length;
  out.log("");
  if (stale) out.log(`  ! needs Herdr ${ctx.manifest.builtFor} or newer; this machine has ${herdrVersion()} — ${stale} mods stay unloaded until Herdr is updated`);
  out.log("  Mark and apply in a terminal: herdgate mods   ·   plain: herdgate mods install <package or mod> ... | --all | --layout [--switch] [--keys]");
}

function cmdList(args, ctx, home, out) {
  if (args.includes("--json")) {
    out.log(JSON.stringify({
      source: ctx.manifest.source, ref: ctx.manifest.ref, builtFor: ctx.manifest.builtFor, home,
      herdr: herdrVersion(), layout: ctx.layoutName,
      mods: rowsOf(ctx, home).map(({ dir, ...m }) => ({ ...m, docs: ctx.docs.get(m.package)?.rel ?? null })),
    }, null, 2));
    return 0;
  }
  printTable(out, ctx, home, ctx.version);
  return 0;
}

function cmdInstalled(args, ctx, home, out) {
  const rows = foreignMods(home, ctx.mods);
  if (args.includes("--json")) {
    out.log(JSON.stringify({ home, herdr: herdrVersion(), mods: rows }, null, 2));
    return 0;
  }
  for (const l of header(ctx, home, ctx.version).slice(1)) out.log(l);
  out.log("");
  if (!rows.length) { out.log("  no mods in this home"); return 0; }
  out.log(`  ${pad("MOD", 20)}${pad("ORIGIN", 10)}${pad("STATE", 10)}${pad("SIZE", 9)}TITLE`);
  for (const r of rows) {
    out.log(`  ${pad(r.id, 20)}${pad(r.origin, 10)}${pad(r.origin === "herdgate" ? r.status : "-", 10)}${pad(kb(r.size), 9)}${r.title}`);
  }
  const n = (o) => rows.filter((r) => r.origin === o).length;
  out.log("");
  out.log(`  ${rows.length} mods: ${n("herdgate")} from herdgate, ${n("herdr")} from Herdr, ${n("other")} other`);
  out.log("  Add or remove in a terminal: herdgate mods");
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

function cmdCheck(args, ctx, home, out) {
  const names = args.filter((a) => !a.startsWith("--"));
  const targets = checkTargets(ctx, home, names.length ? resolveNames(names, ctx) : []);
  const json = args.includes("--json");
  const have = herdrVersion();
  let results;
  if (json) results = runChecks(targets);
  else {
    out.log(`Checking ${targets.length} mod${targets.length === 1 ? "" : "s"} in ${home} with herdr-app ${have ?? "(not found on PATH)"}`);
    results = runChecks(targets, (r, i, n) => out.log(`  [${i + 1}/${n}] ${checkLine(r, have)}`));
    if (results.length) printCheck(out, results);
  }
  if (json) out.log(JSON.stringify({ home, herdr: have, results }, null, 2));
  return results.some((r) => r.result === "fail") ? 1 : 0;
}

function cmdInstall(args, ctx, home, out) {
  const dry = args.includes("--dry-run"), json = args.includes("--json");
  const wantLayout = args.includes("--layout"), wantSwitch = args.includes("--switch"), wantKeys = args.includes("--keys");
  const names = args.filter((a) => !a.startsWith("--"));
  if (wantSwitch && !wantLayout && !existsSync(join(home, "layouts", `${ctx.layoutName}.json`))) {
    throw new Error("--switch needs --layout, or the layout already installed (herdgate mods layout)");
  }
  let chosen;
  if (names.length) chosen = resolveNames(names, ctx);
  else if (args.includes("--all")) chosen = [...ctx.packages];
  else throw new Error("install needs names outside a terminal: herdgate mods install <name ...> | --all");
  const report = { home, dry, packages: [], layout: null, keys: null, check: [] };
  if (wantLayout) {
    // Herdr leaves a layout out of its picker when the mod of one of its blocks is missing, so
    // bring the mods it names.
    const needed = layoutMods(ctx.layoutFile);
    const extra = ctx.mods.filter((m) => needed.has(m.id) && !chosen.includes(m.package)).map((m) => m.package);
    chosen = [...new Set([...chosen, ...extra])].sort();
    report.layoutAdds = [...new Set(extra)].sort();
  }
  if (!json) out.log(`${dry ? "Would install" : "Installing"} into ${join(home, "mods")} — ${chosen.length} package${chosen.length === 1 ? "" : "s"}${report.layoutAdds?.length ? ` (--layout adds ${report.layoutAdds.length} for its blocks: ${report.layoutAdds.join(", ")})` : ""}`);
  for (const [i, pkg] of chosen.entries()) {
    const mods = ctx.mods.filter((m) => m.package === pkg);
    const states = mods.map((m) => compare(m.dir, join(home, "mods", m.id)));
    const note = states.every((s) => s === "same") ? " (already current)" : states.includes("differs") ? " (replacing a changed copy)" : "";
    if (!json) out.log(`  [${i + 1}/${chosen.length}] ${dry ? "would copy" : "copying"} ${pkg}${note}: ${mods.map((m) => m.id).join(" ")}`);
    for (const m of mods) copyMod(m.dir, join(home, "mods", m.id), dry);
    report.packages.push({ package: pkg, mods: mods.map((m) => m.id) });
  }
  if (wantLayout) {
    const L = installLayout(home, ctx.layoutFile, dry);
    report.layout = { name: ctx.layoutName, file: L.dest, state: L.state };
    if (!json) out.log(`  layout ${ctx.layoutName} → ${L.dest} (${L.state})`);
    const cur = currentLayout(home);
    if (!wantSwitch && cur !== ctx.layoutName) out.log(`  not the layout Herdr shows (${cur ?? "default"}): add --switch to make it current`);
    if (wantSwitch) {
      const a = activateLayout(home, ctx.layoutName, dry);
      Object.assign(report.layout, { active: a.ok, how: a.how });
      if (!json) out.log(a.ok ? `  layout ${ctx.layoutName} is now current (${a.how === "live" ? "switched in the running app" : "set in shared.json; takes effect at the next start"})` : `  could not switch the running app: ${a.out}`);
    }
  }
  if (wantKeys) {
    const k = mergeKeys(home, chosen.map(keysFile).filter(Boolean), dry);
    report.keys = { added: k.added.length, kept: k.kept, changed: k.changed };
    if (!json) {
      out.log(`  keys.json: ${k.added.length} bindings added${k.kept.length ? `, ${k.kept.length} of yours kept (${k.kept.join("; ")})` : ""}${k.changed ? "" : " (nothing to change)"}`);
    }
  }
  let fails = [];
  if (!dry && !json && !args.includes("--no-check")) {
    const targets = checkTargets(ctx, home, chosen);
    const have = herdrVersion();
    out.log(`  checking ${targets.length} mod${targets.length === 1 ? "" : "s"} with herdr-app ${have ?? "(not found on PATH)"}…`);
    const results = runChecks(targets, (r, i, n) => out.log(`  [${i + 1}/${n}] ${checkLine(r, have)}`));
    report.check = results.map(({ dir, ...r }) => r);
    fails = printCheck(out, results);
  }
  if (json) out.log(JSON.stringify(report, null, 2));
  else if (!dry) out.log(fails.length ? "" : "Herdr reads its mods at start: restart the app if it is running.");
  else out.log("Dry run: nothing changed.");
  return fails.length ? 1 : 0;
}

function cmdUninstall(args, ctx, home, out) {
  const dry = args.includes("--dry-run");
  const names = args.filter((a) => !a.startsWith("--"));
  if (!names.length) throw new Error("usage: herdgate mods uninstall <name ...>");
  const chosen = resolveNames(names, ctx);
  const own = herdrsOwn(home);
  const removed = [];
  for (const pkg of chosen) {
    for (const m of ctx.mods.filter((x) => x.package === pkg)) {
      const dest = join(home, "mods", m.id);
      if (!existsSync(dest)) { out.log(`  ${m.id}: not installed`); continue; }
      if (own.has(m.id)) { out.log(`  ${m.id}: kept — Herdr's own`); continue; }
      if (!dry) rmSync(dest, { recursive: true, force: true });
      removed.push(m.id);
      out.log(`  ${m.id}: ${dry ? "would remove" : "removed"}`);
    }
  }
  if (dry) return 0;
  for (const l of layoutLoss(home, removed)) out.log(`  ${l}`);
  return 0;
}

// Where to read about a package: the page shipped with this package, and the same page upstream.
function cmdDocs(args, ctx, home, out) {
  const names = args.filter((a) => !a.startsWith("--"));
  if (!names.length) throw new Error(`usage: herdgate mods docs <package or mod> ...   packages: ${ctx.packages.join(", ")}`);
  const rows = resolveNames(names, ctx).map((pkg) => ({ package: pkg, ...(ctx.docs.get(pkg) ?? { file: null, rel: null, url: null }) }))
    .map((r) => ({ ...r, shipped: !!r.file && existsSync(r.file) }));
  if (args.includes("--json")) out.log(JSON.stringify(rows, null, 2));
  else for (const r of rows) {
    out.log(`${r.package}: ${r.shipped ? r.file : r.rel ? `herdapp/${r.rel} (not in this install)` : "no page"}${r.url ? `\n  ${r.url}` : ""}`);
  }
  return rows.every((r) => r.shipped) ? 0 : 1;
}

function cmdLayout(args, ctx, home, out) {
  const dry = args.includes("--dry-run"), json = args.includes("--json");
  const L = installLayout(home, ctx.layoutFile, dry);
  const needed = layoutMods(ctx.layoutFile);
  const missing = ctx.mods.filter((m) => needed.has(m.id) && compare(m.dir, join(home, "mods", m.id)) === "missing").map((m) => m.id);
  let active = null;
  if (args.includes("--switch")) active = activateLayout(home, ctx.layoutName, dry);
  const report = { home, dry, layout: { name: ctx.layoutName, file: L.dest, state: L.state, active: active?.ok ?? null, how: active?.how ?? null }, missingMods: missing };
  if (json) out.log(JSON.stringify(report, null, 2));
  else {
    out.log(`${dry ? "Would install" : "Installed"} layout ${ctx.layoutName} → ${L.dest} (${L.state})`);
    if (active) out.log(active.ok ? `  now current (${active.how === "live" ? "switched in the running app" : "set in shared.json; takes effect at the next start"})` : `  could not switch the running app: ${active.out}`);
    if (missing.length) out.log(`  mods it needs that are not installed: ${missing.join(", ")}\n  → herdgate mods --layout brings them`);
    else out.log("  every mod it needs is installed");
  }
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
  // Options before any subcommand belong to the live list: `herdgate mods --layout`.
  if (sub?.startsWith("--")) { rest = [sub, ...rest]; sub = undefined; }
  if (sub === "help" || rest.includes("--help")) {
    out.log(HELP);
    return 0;
  }
  const bad = rest.find((a) => a.startsWith("--") && !/^--(json|dry-run|all|layout|switch|keys|no-check)$/.test(a));
  if (bad) throw new Error(`unknown option "${bad}". ${HELP.split("\n")[0]}\n  herdgate mods help lists the commands`);
  if (!sub && !(process.stdin.isTTY && process.stdout.isTTY)) {
    out.log(HELP);
    return 0;
  }
  const ctx = { ...discover(), version: opts.version ?? "" };
  // A terminal on both ends gets the live list; everything else the plain commands.
  const live = process.stdin.isTTY && process.stdout.isTTY && !rest.includes("--json");
  if (live && (sub === "list" || !sub || sub === "install")) {
    // `herdgate mods install` in a terminal is the list with every package not installed marked,
    // so ↵ installs them; `--layout` alone marks the layout and what it needs instead.
    const marked = sub === "install" && !rest.includes("--layout") && !rest.includes("--all") ? [...rest, "--all"] : rest;
    return interactive(ctx, home, out, marked);
  }
  const commands = {
    list: cmdList, installed: cmdInstalled, install: cmdInstall, uninstall: cmdUninstall, remove: cmdUninstall,
    check: cmdCheck, layout: cmdLayout, docs: cmdDocs,
  };
  const cmd = commands[sub];
  if (!cmd) throw new Error(`unknown command "${sub}". ${HELP.split("\n")[0]}\n  herdgate mods help lists the commands`);
  if (rest.includes("--json") && !["list", "installed", "install", "check", "layout", "docs"].includes(sub)) {
    throw new Error("--json applies to list, installed, install, check, layout and docs");
  }
  return cmd(rest, ctx, home, out);
}
