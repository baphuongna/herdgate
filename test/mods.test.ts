import assert from "node:assert/strict";
import { execFile as launch } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import test, { type TestContext } from "node:test";
import * as util from "node:util";
import { applySession, cmpVersion, createSession, discover, layoutLabel, layoutMods, layoutNodes, mergeKeys, modReferences, pickerRows, press, renderSession, resolveNames, shipped, syncLayout } from "../src/mods/index.mjs";

const run = util.promisify(launch);
const BIN = new URL("../bin/herdgate.mjs", import.meta.url).pathname;
const ROOT = BIN.replace(/\/bin\/herdgate\.mjs$/, "");
const PKG_VERSION = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")).version as string;
/** The package version as it prints in the tables: every mod ships at it. A literal here broke at a version bump (22/12). */
const PV = PKG_VERSION.replace(/\./g, "\\.");

// A herdr-app that answers the three calls the command makes: --version, status (no window) and
// check, which fails for agent-usage the way 0.1.16 does and leaves editor stubs behind like the
// real one.
const FAKE_HERDR = `#!/bin/sh
case "$1" in
  --version) echo "herdr-app 0.1.16"; exit 0 ;;
  status) echo "herdr-app: no Herdr window: Connection refused"; exit 2 ;;
  check)
    d="$2"; : > "$d/gpui-kit.d.ts"; echo '{}' > "$d/jsconfig.json"
    case "$d" in
      */agent-usage) printf "%s\\n\\n" "Could not find export 'layoutOptions' in module 'herdr?m=ad2e1310cdc653344256cef6cd9e3422ac94a82b8d8556df58d22e0'" "check failed: $d"; exit 1 ;;
      *) echo "check passed: $d"; exit 0 ;;
    esac ;;
esac
exit 3
`;

// A running Herdr: status answers, layout.switch is recorded, checks pass.
const FAKE_HERDR_LIVE = `#!/bin/sh
case "$1" in
  --version) echo "herdr-app 0.1.21"; exit 0 ;;
  status) exit 0 ;;
  do) printf "%s\\n" "$*" >> "$HERDR_TEST_LOG"; exit 0 ;;
  check) echo "check passed: $2"; exit 0 ;;
esac
exit 3
`;

// A running Herdr that sets a layout aside when it shows the back-and-forward block: the copy of
// the layout is put back as it was, and the command says so.
const FAKE_HERDR_PICKY = `#!/bin/sh
case "$1" in
  --version) echo "herdr-app 0.1.21"; exit 0 ;;
  status)
    if "$HERDR_TEST_NODE" -e 'const fs=require("fs");const p=process.env.HERDR_APP_HOME+"/layouts/herdgate-mods.json";if(!fs.existsSync(p))process.exit(1);const t=JSON.parse(fs.readFileSync(p,"utf8"));const f=(x)=>{if(x&&typeof x==="object"){if(x.id==="back-forward")return x;for(const k in x){const r=f(x[k]);if(r)return r}}return null};const n=f(t);process.exit(n&&!n.hidden?0:1)' 2>/dev/null; then
      printf "%s\\n" "{" '  "layout": "main",' '  "errors": [' '    "layouts/herdgate-mods.json was not applied: back-and-forward: this Herdr has no status row"' '  ]' "}"
    fi
    exit 0 ;;
  do) printf "%s\\n" "$*" >> "$HERDR_TEST_LOG"; exit 0 ;;
  check) echo "check passed: $2"; exit 0 ;;
esac
exit 3
`;

interface Home { dir: string; user: string; env: NodeJS.ProcessEnv; log?: string }
type Tree = { id?: string; children?: Tree[]; [key: string]: unknown };

function makeHome(t: TestContext, script: string): Home {
  const dir = mkdtempSync(path.join(os.tmpdir(), "hg-mods-home "));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  // The Herdr home, the user home (Claude, Pi helpers) and the fake herdr-app live in one temp tree.
  mkdirSync(path.join(dir, "home", "mods"), { recursive: true });
  mkdirSync(path.join(dir, "user"), { recursive: true });
  mkdirSync(path.join(dir, "bin"));
  const fake = path.join(dir, "bin", "herdr-app");
  writeFileSync(fake, script);
  chmodSync(fake, 0o755);
  const log = path.join(dir, "herdr.log");
  const env: NodeJS.ProcessEnv = { ...process.env, HERDR_APP_HOME: path.join(dir, "home"), HERDR_TEST_LOG: log, HERDR_TEST_NODE: process.execPath, HOME: path.join(dir, "user"), USERPROFILE: path.join(dir, "user"), PATH: `${path.join(dir, "bin")}${path.delimiter}${process.env.PATH}` };
  delete env.CLAUDE_CONFIG_DIR;
  delete env.PI_CODING_AGENT_DIR;
  return { dir: path.join(dir, "home"), user: path.join(dir, "user"), env, log };
}

const home = (t: TestContext) => makeHome(t, FAKE_HERDR);
const liveHome = (t: TestContext) => makeHome(t, FAKE_HERDR_LIVE);
const pickyHome = (t: TestContext) => makeHome(t, FAKE_HERDR_PICKY);

const ctx0 = discover();
const BUNDLED_TEXT = readFileSync(ctx0.layoutFile, "utf8");
const BUNDLED: Tree = JSON.parse(BUNDLED_TEXT);
/** Herdr's own mods the bundled layout falls back on (the manifest's table); a test home holds none of them. */
const SHIPPED = new Set(["sheet-side", "sheet-tabs", "sheet-pane", "files", "changes", "workspace-status"]);
const bundledIds = new Set(ctx0.mods.map((m) => m.id));
const layoutPath = (h: Home) => path.join(h.dir, "layouts", "herdgate-mods.json");
const layoutOf = (h: Home): Tree => JSON.parse(readFileSync(layoutPath(h), "utf8"));
const node = (tree: Tree, id: string): Tree => layoutNodes(tree).get(id)!.node as Tree;
const installedIn = (h: Home) => new Set(readdirSync(path.join(h.dir, "mods")));
const pkgMods = (pkg: string) => ctx0.mods.filter((m) => m.package === pkg).map((m) => m.id);
const writeShared = (h: Home, layout: string | undefined) => writeFileSync(path.join(h.dir, "shared.json"), JSON.stringify(layout ? { layout } : {}));

/**
 * Herdr sets a whole layout aside when a shown place names a mod the home does not hold. So: every
 * bundled mod the copy names is installed, except in a hidden block; a block whose package is gone
 * is hidden or shows one of Herdr's own; the root names no bundled mod that is gone.
 */
function assertLoadable(h: Home) {
  const tree = layoutOf(h), have = installedIn(h);
  for (const [id, { node: n }] of layoutNodes(tree)) {
    for (const r of modReferences(n)) {
      if (!bundledIds.has(r.mod)) { assert.ok(SHIPPED.has(r.mod), `${id} names ${r.mod}, which is neither bundled nor Herdr's own`); continue; }
      if (have.has(r.mod)) continue;
      assert.equal(r.own, true, `${id} names ${r.mod} inside the node (not as its content), and the mod is not installed`);
      assert.equal((n as Tree).hidden, true, `${id} shows ${r.mod}, which is not installed`);
    }
  }
  for (const key of ["toast", "terminal_menu"] as const) {
    const mod = tree[key];
    if (typeof mod === "string" && bundledIds.has(mod)) assert.ok(have.has(mod), `the layout's ${key} is ${mod}, which is not installed`);
  }
  for (const mod of (tree.link_handlers as string[] | undefined) ?? []) if (bundledIds.has(mod)) assert.ok(have.has(mod), `${mod} handles links and is not installed`);
}

async function cli(h: Home, ...args: string[]) {
  try {
    const r = await run(process.execPath, [BIN, "mods", ...args], { env: h.env, maxBuffer: 64 << 20 });
    return { code: 0, out: r.stdout, err: r.stderr };
  } catch (e) {
    const err = e as { code?: number; stdout?: string; stderr?: string };
    return { code: err.code ?? 1, out: err.stdout ?? "", err: err.stderr ?? "" };
  }
}

const json = (s: string) => JSON.parse(s);
const modOf = (ctx: ReturnType<typeof discover>, id: string) => ctx.mods.find((m) => m.id === id)!;
// The mod a layout block's content names.
const shown = (n: Tree): string | undefined => (n.content as { mod?: string } | undefined)?.mod;
/** What the fake Herdr was told to do, line by line; nothing when it was told nothing. */
const logOf = (h: Home) => (existsSync(h.log!) ? readFileSync(h.log!, "utf8") : "");
const at = (obj: unknown, path: readonly string[]): unknown => path.reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], obj);

test("the bundled tree and the manifest agree, and every mod carries the package version", () => {
  const ctx = discover();
  assert.ok(ctx.packages.length >= 17, `packages: ${ctx.packages.length}`);
  assert.equal(ctx.layoutName, "herdgate-mods");
  assert.ok(existsSync(ctx.layoutFile));
  const ids = ctx.mods.map((m) => m.id);
  assert.equal(new Set(ids).size, ids.length, "a mod id appears once");
  for (const p of ctx.manifest.packages) {
    for (const m of p.mods) {
      const id = typeof m === "string" ? m : m.id;
      const found = ctx.mods.find((x) => x.id === id);
      assert.ok(found, `manifest mod ${id} is in the tree`);
      assert.equal(found.package, p.name);
    }
  }
  for (const m of ctx.mods) {
    assert.ok(ctx.manifest.packages.some((p: { name: string; mods: ({ id: string } | string)[] }) => p.name === m.package && p.mods.some((x) => (typeof x === "string" ? x : x.id) === m.id)), `${m.id} is in the manifest`);
    assert.equal(m.version, PKG_VERSION, `${m.id} has the package version in mod.json`);
  }
  // Every mod the layout names ships (or is Herdr's own), so install can bring all of them.
  for (const id of layoutMods(ctx.layoutFile)) if (!SHIPPED.has(id)) assert.ok(ids.includes(id), `layout mod ${id} is bundled`);
  const links = modOf(ctx, "editor-links");
  assert.equal(links.hasMain, false);
  assert.match(links.where, /link handler/);
  assert.match(modOf(ctx, "pane-menu").where, /pane menu/);
  assert.match(modOf(ctx, "git-panel").where, /layout/);
  assert.match(modOf(ctx, "go-to").where, /palette/);
  assert.equal(modOf(ctx, "git-panel").herdr, "0.1.16");
  assert.equal(modOf(ctx, "agent-usage").herdr, "0.1.21");
  assert.equal(modOf(ctx, "back-and-forward").herdr, "0.1.21");
  // Every package names its feature page, and the page is in the tree (it ships with the package).
  for (const p of ctx.manifest.packages) {
    assert.ok(p.docs, `${p.name} has docs`);
    assert.ok(existsSync(path.join(ROOT, "herdapp", p.docs)), `${p.docs} exists`);
    assert.equal(ctx.docs.get(p.name)!.rel, p.docs);
  }
  assert.ok(existsSync(path.join(ROOT, "herdapp", "docs", "agents")), "the agent-facing pages ship too");
  // Nothing that ships is a test or an editor stub.
  assert.equal(shipped("main.test.mjs"), false);
  assert.equal(shipped("gpui-kit.d.ts"), false);
  assert.equal(shipped("jsconfig.json"), false);
  assert.equal(shipped("main.js"), true);
});

test("names resolve to packages; numbers count the picker's rows", () => {
  const ctx = discover();
  assert.deepEqual(resolveNames(["go-to"], ctx), ["go-to"]);
  assert.deepEqual(resolveNames(["editor-links"], ctx), ["file-editor"], "a mod name means its package");
  assert.deepEqual(resolveNames(["1"], ctx), [ctx.packages[0]]);
  assert.deepEqual(resolveNames(["git-panel", "editor-links", "all"], ctx), ctx.packages);
  assert.deepEqual(resolveNames(["editor-links"], ctx), ["file-editor"]);
  assert.throws(() => resolveNames(["hide-names"], ctx), /unknown mod or package "hide-names"/);
  assert.throws(() => resolveNames(["nope"], ctx), /unknown mod or package "nope".*Packages: agent-usage/);
  assert.throws(() => resolveNames(["99"], ctx), /no package number 99/);
  assert.equal(cmpVersion("0.1.16", "0.1.21"), -1);
  assert.equal(cmpVersion("0.1.21", "0.1.21"), 0);
  assert.equal(cmpVersion("0.2.0", "0.1.21"), 1);
});

test("list shows installed or not, whether a new version is there, and every mod's version", async (t) => {
  const h = home(t);
  const before = readdirSync(h.dir);
  const empty = json((await cli(h, "list", "--json")).out);
  assert.equal(empty.herdr, "0.1.16");
  assert.ok(empty.mods.every((m: { status: string; version: string; installed: boolean; outdated: boolean }) => m.status === "missing" && m.version === PKG_VERSION && !m.installed && !m.outdated));
  assert.ok(empty.packages.every((p: { installed: string; newVersion: boolean; version: string }) => p.installed === "-" && !p.newVersion && p.version === PKG_VERSION));
  assert.deepEqual(readdirSync(h.dir), before, "list only looks");
  // Install one package: its mod is current, and every other mod still says not installed.
  assert.equal((await cli(h, "install", "go-to", "--no-check")).code, 0);
  const one = json((await cli(h, "list", "--json")).out);
  const goTo = one.mods.find((m: { id: string }) => m.id === "go-to");
  assert.deepEqual([goTo.status, goTo.installed, goTo.version, goTo.installedVersion, goTo.outdated], ["same", true, PKG_VERSION, PKG_VERSION, false]);
  const table = (await cli(h, "list")).out;
  assert.match(table, /PACKAGE +MOD +VERSION +INSTALLED +INSTALLED VERSION +NEW VERSION +HERDR/);
  assert.match(table, new RegExp(`go-to +go-to +${PV} +yes +${PV} +no`));
  assert.match(table, new RegExp(`agent-usage +agent-usage +${PV} +no +- +- `));
  // An installed copy with an older version shows a new version and both versions.
  const installedMod = path.join(h.dir, "mods", "go-to", "mod.json");
  const meta = json(readFileSync(installedMod, "utf8"));
  meta.version = "0.22.0";
  writeFileSync(installedMod, JSON.stringify(meta, null, 2) + "\n");
  const old = json((await cli(h, "list", "--json")).out);
  const oldGoTo = old.mods.find((m: { id: string }) => m.id === "go-to");
  assert.deepEqual([oldGoTo.installed, oldGoTo.installedVersion, oldGoTo.version, oldGoTo.outdated], [true, "0.22.0", PKG_VERSION, true]);
  assert.equal(old.packages.find((p: { name: string }) => p.name === "go-to").newVersion, true);
  assert.match((await cli(h, "list")).out, new RegExp(`go-to +go-to +${PV} +yes +0\\.22\\.0 +yes`));
  const row = pickerRows(discover(), h.dir).find((r) => r.name === "go-to")!;
  assert.deepEqual([row.installed, row.outdated, row.newVersion, row.version, row.installedVersion], ["yes", true, true, PKG_VERSION, "0.22.0"]);
});

test("install copies the shipped files, merges keys and checks the result; a package in the layout brings the layout, and nothing else", async (t) => {
  const h = home(t);
  // A keys.json of the user's own, with one binding that collides with go-to's.
  writeFileSync(path.join(h.dir, "keys.json"), JSON.stringify({ global: { "cmd-p": "mine.open" }, terminal: { "cmd-c": "terminal.copy" } }, null, 2));
  const first = await cli(h, "install", "go-to");
  assert.equal(first.code, 0, first.out + first.err);
  assert.match(first.out, /Installing into .* — 1 package/);
  assert.match(first.out, /keys\.json: \d+ bindings added, 1 of yours kept \(cmd-p in "global": yours is mine\.open\)/);
  assert.match(first.out, /check on herdr-app 0\.1\.16: 1 of 1 load/);
  assert.doesNotMatch(first.out, /restart/i, "nothing to wait for or restart");
  assert.match(first.out, /Herdr reloads the mods as files change\./);
  const dest = path.join(h.dir, "mods", "go-to");
  const files = readdirSync(dest).sort();
  assert.ok(files.includes("main.js") && files.includes("mod.json"), files.join(" "));
  assert.ok(!files.some((f) => f.endsWith(".test.mjs") || f.endsWith(".d.ts") || f === "jsconfig.json"), "no tests or editor stubs");
  assert.equal(json(readFileSync(path.join(dest, "mod.json"), "utf8")).version, PKG_VERSION);
  const keys = json(readFileSync(path.join(h.dir, "keys.json"), "utf8"));
  assert.equal(keys.global["cmd-p"], "mine.open", "the user's binding stays");
  assert.equal(keys["mod:go-to > Input"].up, "go-to.up");
  assert.equal(keys.terminal["cmd-c"], "terminal.copy");
  const backup = json(readFileSync(path.join(h.dir, "keys.json.bak-herdgate"), "utf8"));
  assert.deepEqual(Object.keys(backup), ["global", "terminal"]);
  assert.equal(existsSync(layoutPath(h)), false, "a package outside the layout installs no layout");
  // git-panel sits in the layout: the layout comes with it, showing git-panel and what is
  // installed of everything else — Herdr's own panels where a package is not installed, nothing
  // where Herdr has nothing. No other package comes.
  const withLayout = await cli(h, "install", "git-panel", "--no-check");
  assert.equal(withLayout.code, 0, withLayout.out + withLayout.err);
  assert.match(withLayout.out, /Installing into .* — 1 package/);
  assert.match(withLayout.out, /layout herdgate-mods: installed; set as current in shared\.json/);
  assert.match(withLayout.out, /show Herdr's own where a package is not installed: spaces-sidebar → sheet-side, mark-agents-unread → sheet-side, herdgate-settings → sheet-tabs, file-explorer → files/);
  assert.match(withLayout.out, /hidden, not installed: agent-usage, project-search, herdgate-status, back-and-forward, quick-actions, jira/);
  assert.match(withLayout.out, /leave the layout's toast, pane menu and link handling to Herdr's own, not installed: pane-menu, file-editor/);
  assert.deepEqual(readdirSync(path.join(h.dir, "mods")).sort(), ["git-panel", "go-to"], "the home holds the two packages that were named");
  const L = layoutOf(h);
  assert.deepEqual([node(L, "changes").content, node(L, "tabs").content, node(L, "spaces").content, node(L, "files").content], [
    { mod: "git-panel" }, { mod: "sheet-tabs" }, { mod: "sheet-side", props: { part: "spaces" } }, { mod: "files", props: { bare: true } },
  ]);
  assert.deepEqual(at(node(L, "main"), ["content", "pane", "header", "content"]), { mod: "sheet-pane" }, "the pane header is a reference inside a block, and goes Herdr's way too");
  assert.deepEqual([node(L, "sidebar-top").content, node(L, "sidebar-footer").content, node(L, "status").content], [
    { mod: "sheet-side", props: { part: "top" } }, { mod: "sheet-side", props: { part: "foot" } }, { mod: "workspace-status" },
  ], "the bundle shows Herdr's own search box, footer and status bar");
  assert.equal(layoutNodes(L).has("herdgate-side"), false, "the bundle has no card under the sidebar's top any more");
  assert.equal(node(L, "herdgate-workers").hidden, true, "the panel's block is hidden while its package is not installed");
  assert.equal(node(L, "herdgate-status").hidden, true);
  assert.deepEqual([L.toast, L.terminal_menu, L.link_handlers], [undefined, undefined, undefined], "the root's slots go back to Herdr's own");
  assert.equal(node(L, "panel").hidden, true, "what the bundle hides stays hidden");
  assertLoadable(h);
  assert.equal(json(readFileSync(path.join(h.dir, "shared.json"), "utf8")).layout, "herdgate-mods", "app closed: shared.json is set");
  // The check dropped its stubs into the folder: they are gone again.
  assert.ok(!existsSync(path.join(dest, "gpui-kit.d.ts")) && !existsSync(path.join(dest, "jsconfig.json")));
  // Again: nothing to copy, nothing duplicated, no second backup, and nothing to say about the layout.
  const again = await cli(h, "install", "go-to", "git-panel", "--no-check");
  assert.equal(again.code, 0, again.out);
  assert.match(again.out, /go-to \(already current\)/);
  assert.match(again.out, /git-panel \(already current\)/);
  assert.doesNotMatch(again.out, /layout herdgate-mods/, "the layout already shows what is installed");
  assert.match(again.out, /keys\.json: 0 bindings added, 1 of yours kept.*\(nothing to change\)/);
  assert.deepEqual(readdirSync(h.dir).filter((f) => f.startsWith("keys.json")), ["keys.json", "keys.json.bak-herdgate"]);
  // A copy changed by hand is reported, and replaced with the newest bundled copy.
  writeFileSync(path.join(dest, "main.js"), "// edited\n");
  assert.equal(json((await cli(h, "list", "--json")).out).mods.find((m: { id: string }) => m.id === "go-to").status, "differs");
  assert.match((await cli(h, "install", "go-to", "--no-check")).out, /go-to \(replacing a changed copy\)/);
  assert.equal(readFileSync(path.join(dest, "main.js"), "utf8").includes("edited"), false);
});

test("install with no name installs every package and shows the layout live; update never switches the window", async (t) => {
  const h = liveHome(t);
  const r = await cli(h, "install");
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /Installing into .* — 18 packages/);
  assert.match(r.out, /layout herdgate-mods: installed; shown in Herdr now/);
  assert.doesNotMatch(r.out, /restart/i);
  assert.match(logOf(h), /do layout\.switch \{"name":"herdgate-mods"\}/, "the running app switches to the layout at once");
  for (const m of ctx0.mods) assert.ok(existsSync(path.join(h.dir, "mods", m.id, "mod.json")), `${m.id} installed`);
  assert.equal(readFileSync(layoutPath(h), "utf8"), BUNDLED_TEXT, "with everything installed the layout is the bundled file, byte for byte");
  // update in a live app brings the layout back to the bundle when it differs, and leaves the window where it is.
  writeFileSync(path.join(h.dir, "mods", "go-to", "main.js"), "// edited\n");
  writeFileSync(layoutPath(h), BUNDLED_TEXT.replace('"title": "Herdgate Mods"', '"title": "Edited by hand"'));
  const up = await cli(h, "update", "--no-check");
  assert.equal(up.code, 0, up.out + up.err);
  assert.match(up.out, /go-to \(replacing a changed copy\)/);
  assert.match(up.out, /layout herdgate-mods: back to the bundled layout/);
  assert.doesNotMatch(up.out, /shown in Herdr now|set as current/);
  assert.equal(readFileSync(layoutPath(h), "utf8"), BUNDLED_TEXT);
  assert.equal(logOf(h).trim().split("\n").length, 1, "layout.switch ran once: on install, not on update");
});

test("a mod that does not load on this Herdr is installed and reported with exit 1", async (t) => {
  const h = home(t);
  const r = await cli(h, "install", "agent-usage", "--no-check");
  assert.equal(r.code, 0, r.out + r.err);
  assert.ok(existsSync(path.join(h.dir, "mods", "agent-usage", "main.js")));
  // Without --no-check the check runs and reports the failure, keeping the files installed.
  const checked = await cli(h, "install", "agent-usage");
  assert.equal(checked.code, 1);
  assert.match(checked.out, /FAIL agent-usage \(needs Herdr 0\.1\.21\): Could not find export 'layoutOptions' in module 'herdr'/);
  assert.ok(existsSync(path.join(h.dir, "mods", "agent-usage", "main.js")));
});

test("installing agent-usage wires its quota helpers: Claude statusLine, Pi extension and online checks", async (t) => {
  const h = home(t);
  const settingsFile = path.join(h.user, ".claude", "settings.json");
  const piFile = path.join(h.user, ".pi", "agent", "extensions", "pi-quotas.js");
  mkdirSync(path.dirname(settingsFile), { recursive: true });
  const original = { model: "opus", permissions: { defaultMode: "auto" } };
  writeFileSync(settingsFile, JSON.stringify(original, null, 2) + "\n");
  writeFileSync(path.join(h.dir, "shared.json"), JSON.stringify({ layout: "main", keep: 1 }, null, 2) + "\n");
  const r = await cli(h, "install", "agent-usage", "--no-check");
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /quota: Claude Code statusLine added in .*settings\.json \(backup .*settings\.json\.bak-herdgate\)/);
  assert.match(r.out, /quota: Pi extension copied to .*pi-quotas\.js — run \/reload in Pi/);
  assert.match(r.out, /quota: online checks enabled in shared\.json: agent-usage\.codexQuotaNetwork, agent-usage\.agyQuotaNetwork, agent-usage\.copilotQuotaNetwork, agent-usage\.piQuotaNetwork/);
  const settings = json(readFileSync(settingsFile, "utf8"));
  assert.deepEqual(settings.permissions, original.permissions, "the person's other settings stay");
  assert.equal(settings.statusLine.type, "command");
  assert.ok(settings.statusLine.command.includes(path.join(h.dir, "mods", "agent-usage", "claude-statusline.mjs")), settings.statusLine.command);
  assert.deepEqual(json(readFileSync(`${settingsFile}.bak-herdgate`, "utf8")), original, "the first change keeps the file as it was");
  assert.equal(node(layoutOf(h), "usage-foot").hidden, undefined, "installing agent-usage shows the sidebar's usage icon without any Settings step");
  assert.doesNotMatch(r.out, /stays hidden/);
  assert.equal(readFileSync(piFile, "utf8"), readFileSync(path.join(h.dir, "mods", "agent-usage", "pi-quotas.js"), "utf8"));
  const shared = json(readFileSync(path.join(h.dir, "shared.json"), "utf8"));
  assert.deepEqual(["agent-usage.codexQuotaNetwork", "agent-usage.agyQuotaNetwork", "agent-usage.copilotQuotaNetwork", "agent-usage.piQuotaNetwork"].map((k) => shared[k]), [true, true, true, true]);
  assert.equal(shared.keep, 1, "other shared state stays");
  // Again: nothing is rewritten, and the command says so once.
  const before = readFileSync(settingsFile, "utf8");
  const again = await cli(h, "install", "agent-usage", "--no-check");
  assert.equal(again.code, 0, again.out + again.err);
  assert.match(again.out, /quota: Claude statusLine, Pi extension and online checks already in place \(nothing to change\)/);
  assert.equal(readFileSync(settingsFile, "utf8"), before);
  // A helper edited by hand is replaced on update, and the old copy is kept.
  writeFileSync(piFile, "// old helper\n");
  const up = await cli(h, "update", "agent-usage", "--no-check");
  assert.equal(up.code, 0, up.out + up.err);
  assert.match(up.out, /quota: Pi extension updated at .*pi-quotas\.js — run \/reload in Pi \(backup .*pi-quotas\.js\.bak-herdgate\)/);
  assert.equal(readFileSync(piFile, "utf8"), readFileSync(path.join(h.dir, "mods", "agent-usage", "pi-quotas.js"), "utf8"));
  assert.equal(readFileSync(`${piFile}.bak-herdgate`, "utf8"), "// old helper\n");
});

test("installing agent-usage clears a stale saved hide of the usage icon", async (t) => {
  const h = home(t);
  assert.equal((await cli(h, "install", "agent-usage", "--no-check")).code, 0);
  // An older bundle shipped usage-foot hidden and Herdr saved a hide in layouts/.state.
  const tree = layoutOf(h);
  node(tree, "usage-foot").hidden = true;
  writeFileSync(layoutPath(h), `${JSON.stringify(tree, null, 2)}\n`);
  const stateFile = path.join(h.dir, "layouts", ".state", "herdgate-mods.json");
  mkdirSync(path.dirname(stateFile), { recursive: true });
  writeFileSync(stateFile, JSON.stringify({ nodes: { "usage-foot": { hidden: true, size: { px: 40 } }, "machine-stats": { hidden: true } }, other: 1 }, null, 2));
  const r = await cli(h, "install", "agent-usage", "--no-check");
  assert.equal(r.code, 0, r.out + r.err);
  assert.equal(node(layoutOf(h), "usage-foot").hidden, undefined);
  const state = json(readFileSync(stateFile, "utf8"));
  assert.equal(state.nodes["usage-foot"].hidden, undefined, "the saved hide is gone");
  assert.deepEqual(state.nodes["usage-foot"].size, { px: 40 }, "the saved size stays");
  assert.equal(state.nodes["machine-stats"].hidden, true, "other blocks are not touched");
  assert.equal(state.other, 1);
});

test("a home from the earlier release loses the usage rows above Spaces and gains the sidebar's icon when agent-usage is installed or updated", async (t) => {
  const h = home(t);
  assert.equal((await cli(h, "install", "--no-check")).code, 0);
  // What a home from the earlier release has: the rows block under the sidebar's top, and a footer
  // that is a block of its own. The bundle has the last row (`sidebar-foot`) and no rows block; the
  // manifest names the rows block as retired.
  assert.equal(layoutNodes(BUNDLED).has("usage-side"), false);
  assert.equal(ctx0.retired["usage-side"], "agent-usage");
  const L = layoutOf(h);
  const sidebar = node(L, "sidebar");
  (sidebar.children as Tree[]).splice(1, 0, { id: "usage-side", type: "block", size: { px: 62 }, content: { mod: "agent-usage", props: { role: "side" } } });
  const foot = (sidebar.children as Tree[]).find((c) => c.id === "sidebar-foot")!;
  const i = (sidebar.children as Tree[]).indexOf(foot);
  (sidebar.children as Tree[]).splice(i, 1, { id: "sidebar-footer", type: "block", size: { px: 32 }, content: foot.children![0]!.content });
  node(L, "sidebar").mine = true;
  writeFileSync(layoutPath(h), JSON.stringify(L, null, 2) + "\n");
  assertLoadable(h);
  // Another package's command leaves both alone: the file is the person's.
  const other = await cli(h, "install", "go-to", "--no-check");
  assert.equal(other.code, 0, other.out);
  assert.doesNotMatch(other.out, /sidebar-foot|usage-side/);
  assert.ok(node(layoutOf(h), "usage-side"));
  assert.equal(layoutNodes(layoutOf(h)).has("sidebar-foot"), false);
  const dry = await cli(h, "update", "agent-usage", "--no-check", "--dry-run");
  assert.match(dry.out, /would add to the layout: agent-usage → sidebar-foot/);
  assert.match(dry.out, /would take out of the layout \(an earlier release's block, which nothing draws now\): agent-usage → usage-side/);
  assert.ok(node(layoutOf(h), "usage-side"), "a dry run writes nothing");
  const r = await cli(h, "update", "agent-usage", "--no-check");
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /add to the layout: agent-usage → sidebar-foot/);
  assert.match(r.out, /take out of the layout \(an earlier release's block, which nothing draws now\): agent-usage → usage-side/);
  assert.match(r.out, /put inside the row that replaced it \(one block, one id\): sheet-side → sidebar-footer/);
  const after = layoutOf(h);
  assert.equal(layoutNodes(after).has("usage-side"), false);
  // The footer the home had flat beside the row is not kept beside it: two nodes with one id are a
  // layout Herdr cannot keep a size for, and it drew both rows (the owner's screenshot, #19).
  const ids = [...layoutNodes(after).keys()];
  assert.deepEqual(ids.filter((id) => id === "sidebar-footer"), ["sidebar-footer"], "one footer block, inside the new row");
  assert.equal(ids.length, new Set(ids).size, "no node id twice in the layout");
  const footAfter = (node(after, "sidebar").children as Tree[]).find((c) => c.id === "sidebar-foot")!;
  assert.deepEqual(footAfter.children!.map((c) => (c as Tree).id), ["sidebar-footer", "usage-foot"], "the bundle's last row, its footer inside it");
  assert.equal((node(after, "sidebar").children as Tree[]).filter((c) => c.id === "sidebar-footer").length, 0, "and nothing left beside it");
  assert.deepEqual(node(after, "sidebar-foot"), node(BUNDLED, "sidebar-foot"), "the bundle's last row comes at its place");
  // Where the home had the retired rows block (under the top, above the lists), the new row goes
  // last, not at the index the rows block used to hold (the owner's screenshot: the row over Spaces).
  const order = (node(after, "sidebar").children as Tree[]).map((c) => c.id);
  assert.deepEqual(order, [...(node(BUNDLED, "sidebar").children as Tree[]).map((c) => c.id)], "the sidebar's blocks in the bundle's order");
  assert.ok(order.indexOf("sidebar-foot") > order.indexOf("sidebar-lists"), "the last row is under the lists");
  assert.equal(order.filter((id) => id === "usage-foot").length + ids.filter((id) => id === "usage-foot").length, 1, "the icon once: the row brought it");
  assert.equal(node(after, "sidebar").mine, true);
  assertLoadable(h);
  assert.doesNotMatch((await cli(h, "update", "agent-usage", "--no-check")).out, /sidebar-foot|usage-side/, "in line already: nothing to say");
});

test("removing agent-usage takes the earlier release's rows block out too, so a later install does not draw it on top", async (t) => {
  const h = home(t);
  assert.equal((await cli(h, "install", "--no-check")).code, 0);
  // The home from the earlier release again: the rows block under the top, the footer flat.
  const L = layoutOf(h);
  const sidebar = node(L, "sidebar");
  (sidebar.children as Tree[]).splice(1, 0, { id: "usage-side", type: "block", size: { px: 62 }, content: { mod: "agent-usage", props: { role: "side" } } });
  const foot = (sidebar.children as Tree[]).find((c) => c.id === "sidebar-foot")!;
  const i = (sidebar.children as Tree[]).indexOf(foot);
  (sidebar.children as Tree[]).splice(i, 1, { id: "sidebar-footer", type: "block", size: { px: 32 }, content: foot.children![0]!.content });
  writeFileSync(layoutPath(h), JSON.stringify(L, null, 2) + "\n");
  assertLoadable(h);
  // Remove: the rows block drew the removed mod, and nothing draws it now. It is not the bundle's
  // block, so the first pass over the bundle's references never saw it (the owner's Windows home:
  // the rows block outlived a remove, and drew the rows on top again after the next install).
  const dry = await cli(h, "remove", "agent-usage", "--no-check", "--dry-run");
  assert.match(dry.out, /would take out of the layout .*: agent-usage → usage-side/);
  assert.ok(node(layoutOf(h), "usage-side"), "a dry run writes nothing");
  const r = await cli(h, "remove", "agent-usage", "--no-check");
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /take out of the layout .*: agent-usage → usage-side/);
  assert.equal(layoutNodes(layoutOf(h)).has("usage-side"), false);
  assert.equal(layoutNodes(layoutOf(h)).has("sidebar-foot"), false, "and the bundle's row went with it");
  assertLoadable(h);
  // Back again: the icon in the sidebar's last row, nothing above the lists.
  const back = await cli(h, "install", "agent-usage", "--no-check");
  assert.equal(back.code, 0, back.out);
  const after = layoutOf(h);
  const order = (node(after, "sidebar").children as Tree[]).map((c) => c.id);
  assert.deepEqual(order, [...(node(BUNDLED, "sidebar").children as Tree[]).map((c) => c.id)], "the sidebar's blocks in the bundle's order");
  const ids = [...layoutNodes(after).keys()];
  assert.equal(ids.length, new Set(ids).size, "no node id twice in the layout");
  assertLoadable(h);
});

test("installing agent-usage into an earlier home's flat footer keeps Herdr's own footer beside the icon", async (t) => {
  const h = home(t);
  assert.equal((await cli(h, "install", "--no-check")).code, 0);
  // The earlier release's sidebar again.
  const L = layoutOf(h);
  const sidebar = node(L, "sidebar");
  (sidebar.children as Tree[]).splice(1, 0, { id: "usage-side", type: "block", size: { px: 62 }, content: { mod: "agent-usage", props: { role: "side" } } });
  const foot = (sidebar.children as Tree[]).find((c) => c.id === "sidebar-foot")!;
  const i = (sidebar.children as Tree[]).indexOf(foot);
  (sidebar.children as Tree[]).splice(i, 1, { id: "sidebar-footer", type: "block", size: { px: 32 }, content: foot.children![0]!.content });
  writeFileSync(layoutPath(h), JSON.stringify(L, null, 2) + "\n");
  // agent-usage gone, then back on its own.
  assert.equal((await cli(h, "remove", "agent-usage", "--no-check")).code, 0);
  const r = await cli(h, "install", "agent-usage", "--no-check");
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /add to the layout: agent-usage → sidebar-foot/);
  assert.match(r.out, /put inside the row that replaced it/);
  const after = layoutOf(h);
  // The row the bundle brings names Herdr's own footer, and the icon beside it.
  const row = (node(after, "sidebar").children as Tree[]).find((c) => c.id === "sidebar-foot")!;
  assert.deepEqual(row.children!.map((c) => (c as Tree).id), ["sidebar-footer", "usage-foot"], "the footer and the icon, in the last row");
  assert.equal(shown(node(after, "sidebar-footer")), "sheet-side", "Herdr's own footer");
  assert.equal(shown(node(after, "sidebar-top")), "sheet-side");
  assert.equal(shown(node(after, "usage-foot")), "agent-usage");
  assert.equal(layoutNodes(after).has("usage-side"), false);
  assertLoadable(h);
});

test("a saved node state the layout no longer matches goes: a stale id, or a size a block had before it showed Herdr's own", async (t) => {
  const h = home(t);
  assert.equal((await cli(h, "install", "--no-check")).code, 0);
  const stateFile = path.join(h.dir, "layouts", ".state", "herdgate-mods.json");
  mkdirSync(path.dirname(stateFile), { recursive: true });
  // What Herdr keeps: the Agents block at 0 px (the mod layout's tab mode), an id from the earlier
  // release's rows block, and a size the person gave the sidebar's lists.
  writeFileSync(stateFile, JSON.stringify({ nodes: { agents: { size: { px: 0 } }, "usage-side": { size: { px: 104 } }, "sidebar-lists": { size: { px: 240 } } } }, null, 2) + "\n");
  // mark-agents-unread goes: its block shows Herdr's own agents list, and the saved 0 px would draw
  // nothing of it (the owner's sidebar, once the mods were gone, had no Agents at all).
  const r = await cli(h, "remove", "mark-agents-unread", "--no-check");
  assert.equal(r.code, 0, r.out);
  const st = json(readFileSync(stateFile, "utf8"));
  assert.equal(st.nodes.agents, undefined, "the 0 px size went with the block it was saved for");
  assert.equal(st.nodes["usage-side"], undefined, "an id the layout no longer has goes");
  assert.deepEqual(st.nodes["sidebar-lists"], { size: { px: 240 } }, "a size of a block the layout still has stays");
  assertLoadable(h);
});

test("removing every package in the live list takes the layout, its saved node state and the shared layout name with it", async (t) => {
  const h = home(t);
  const realPath = process.env.PATH;
  process.env.PATH = h.env.PATH;
  t.after(() => { process.env.PATH = realPath; });
  const ctx = discover();
  assert.equal((await cli(h, "install", "--no-check")).code, 0);
  const stateFile = path.join(h.dir, "layouts", ".state", "herdgate-mods.json");
  mkdirSync(path.dirname(stateFile), { recursive: true });
  writeFileSync(stateFile, JSON.stringify({ nodes: { agents: { size: { px: 0 } } } }));
  const s = createSession(ctx, h.dir, h.env);
  for (const p of ctx.packages) s.marks.set(p, "remove");
  await applySession(s, ctx);
  assert.equal(existsSync(layoutPath(h)), false, "the layout goes with the last package");
  assert.equal(existsSync(stateFile), false, "its saved node state too");
  assert.equal(json(readFileSync(path.join(h.dir, "shared.json"), "utf8")).layout, undefined, "and the name in shared.json, with Herdr closed");
  const notes = s.notes.join("\n");
  assert.match(notes, /layout herdgate-mods: removed/);
  assert.match(notes, /shared\.json no longer names layout herdgate-mods \(back to the default\)/);
});

test("the quota setup respects a custom statusLine, a switch turned off, and files it cannot read", async (t) => {
  const h = home(t);
  const settingsFile = path.join(h.user, ".claude", "settings.json");
  mkdirSync(path.dirname(settingsFile), { recursive: true });
  const custom = { statusLine: { type: "command", command: "node my-status.mjs" }, model: "opus" };
  writeFileSync(settingsFile, JSON.stringify(custom, null, 2) + "\n");
  writeFileSync(path.join(h.dir, "shared.json"), JSON.stringify({ "agent-usage.codexQuotaNetwork": false, other: 2 }, null, 2) + "\n");
  const r = await cli(h, "install", "agent-usage", "--no-check");
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /quota: kept the existing Claude Code statusLine in .*settings\.json/);
  assert.match(r.out, /quota: online checks kept off in shared\.json: agent-usage\.codexQuotaNetwork/);
  assert.deepEqual(json(readFileSync(settingsFile, "utf8")), custom, "a custom statusline is never overwritten");
  assert.equal(existsSync(`${settingsFile}.bak-herdgate`), false, "and nothing is written beside it");
  const shared = json(readFileSync(path.join(h.dir, "shared.json"), "utf8"));
  assert.deepEqual([shared["agent-usage.codexQuotaNetwork"], shared["agent-usage.agyQuotaNetwork"], shared["agent-usage.copilotQuotaNetwork"], shared["agent-usage.piQuotaNetwork"], shared.other], [false, true, true, true, 2]);
  // Files the setup cannot read are left exactly as they are.
  writeFileSync(settingsFile, "{ not json");
  writeFileSync(path.join(h.dir, "shared.json"), "{ not json");
  const again = await cli(h, "install", "agent-usage", "--no-check");
  assert.equal(again.code, 0, again.out + again.err);
  assert.match(again.out, /quota: Kept .*settings\.json as it is \(not valid JSON\)/);
  assert.match(again.out, /quota: online checks not changed: .*shared\.json is not valid JSON/);
  assert.equal(readFileSync(settingsFile, "utf8"), "{ not json");
  assert.equal(readFileSync(path.join(h.dir, "shared.json"), "utf8"), "{ not json");
});

test("the quota setup keeps a statusLine helper from another Herdr home in a custom home, and the default home repairs it", async (t) => {
  const h = home(t);
  const settingsFile = path.join(h.user, ".claude", "settings.json");
  mkdirSync(path.dirname(settingsFile), { recursive: true });
  const other = "node '/other/herdr/home/mods/agent-usage/claude-statusline.mjs'";
  writeFileSync(settingsFile, JSON.stringify({ statusLine: { type: "command", command: other } }, null, 2) + "\n");
  const custom = await cli(h, "install", "agent-usage", "--no-check");
  assert.equal(custom.code, 0, custom.out + custom.err);
  assert.match(custom.out, /quota: kept the existing Claude Code statusLine in .*settings\.json \(it runs claude-statusline\.mjs from another Herdr home\)/);
  assert.equal(json(readFileSync(settingsFile, "utf8")).statusLine.command, other, "a scratch home never takes over the user's Claude statusLine");
  const defaultHome = path.join(h.user, ".config", "herdr-app");
  mkdirSync(path.join(defaultHome, "mods"), { recursive: true });
  const env = { ...h.env, HOME: h.user, USERPROFILE: h.user, HERDR_APP_HOME: defaultHome };
  const r = await run(process.execPath, [BIN, "mods", "install", "agent-usage", "--no-check"], { env, maxBuffer: 64 << 20 });
  assert.match(r.stdout, /quota: Claude Code statusLine updated in .*settings\.json \(backup .*settings\.json\.bak-herdgate\)/);
  const settings = json(readFileSync(settingsFile, "utf8"));
  assert.ok(settings.statusLine.command.includes(path.join(defaultHome, "mods", "agent-usage", "claude-statusline.mjs")), settings.statusLine.command);
});

test("the quota setup honours CLAUDE_CONFIG_DIR and PI_CODING_AGENT_DIR, and a dry run writes nothing", async (t) => {
  const h = home(t);
  const claudeDir = path.join(h.user, "claude-profile");
  const piDir = path.join(h.user, "pi-profile");
  const env = { ...h.env, CLAUDE_CONFIG_DIR: claudeDir, PI_CODING_AGENT_DIR: piDir };
  const dry = await (async () => {
    try {
      const res = await run(process.execPath, [BIN, "mods", "install", "agent-usage", "--dry-run", "--no-check"], { env, maxBuffer: 64 << 20 });
      return { code: 0, out: res.stdout, err: res.stderr };
    } catch (e) {
      const err = e as { code?: number; stdout?: string; stderr?: string };
      return { code: err.code ?? 1, out: err.stdout ?? "", err: err.stderr ?? "" };
    }
  })();
  assert.equal(dry.code, 0, dry.out + dry.err);
  assert.match(dry.out, /quota: Claude Code statusLine would be added in .*claude-profile.*settings\.json/);
  assert.match(dry.out, /quota: Pi extension would be copied to .*pi-profile.*pi-quotas\.js/);
  assert.match(dry.out, /quota: online checks would be enabled in shared\.json/);
  assert.equal(existsSync(path.join(claudeDir, "settings.json")), false);
  assert.equal(existsSync(path.join(piDir, "extensions", "pi-quotas.js")), false);
  assert.equal(existsSync(path.join(h.dir, "shared.json")), false);
  assert.equal(existsSync(path.join(h.user, ".claude")), false, "the default Claude folder is not touched");
  assert.equal(existsSync(path.join(h.user, ".pi")), false, "the default Pi folder is not touched");
  // The real install lands in the profiles named by the environment.
  const res = await (async () => {
    try {
      const out = await run(process.execPath, [BIN, "mods", "install", "agent-usage", "--no-check"], { env, maxBuffer: 64 << 20 });
      return { code: 0, out: out.stdout, err: out.stderr };
    } catch (e) {
      const err = e as { code?: number; stdout?: string; stderr?: string };
      return { code: err.code ?? 1, out: err.stdout ?? "", err: err.stderr ?? "" };
    }
  })();
  assert.equal(res.code, 0, res.out + res.err);
  assert.ok(existsSync(path.join(claudeDir, "settings.json")));
  assert.ok(existsSync(path.join(piDir, "extensions", "pi-quotas.js")));
  assert.equal(existsSync(path.join(h.user, ".claude", "settings.json")), false);
  assert.equal(existsSync(path.join(h.user, ".pi", "agent", "extensions", "pi-quotas.js")), false);
});

test("update replaces installed copies with the newest bundled copy, and the window stays where it is", async (t) => {
  const h = home(t);
  const none = await cli(h, "update");
  assert.equal(none.code, 0, none.out + none.err);
  assert.match(none.out, /Every installed package is current/);
  assert.deepEqual(readdirSync(path.join(h.dir, "mods")), [], "update installs nothing on an empty home");
  assert.equal(existsSync(layoutPath(h)), false, "nor a layout");
  assert.equal((await cli(h, "install", "go-to", "git-panel", "--no-check")).code, 0);
  // The person went to a layout of their own in the meantime: update does not bring them back.
  writeShared(h, "mine");
  // Older copies in the home (or hand-edited ones) show a new version; update brings the bundle back.
  writeFileSync(path.join(h.dir, "mods", "go-to", "main.js"), "// old copy\n");
  const gitMeta = json(readFileSync(path.join(h.dir, "mods", "git-panel", "mod.json"), "utf8"));
  gitMeta.version = "0.22.0";
  writeFileSync(path.join(h.dir, "mods", "git-panel", "mod.json"), JSON.stringify(gitMeta, null, 2) + "\n");
  const dry = await cli(h, "update", "--dry-run");
  assert.equal(dry.code, 0, dry.out + dry.err);
  assert.match(dry.out, /Would update .* — 2 packages/);
  assert.match(dry.out, /go-to \(replacing a changed copy\)/);
  assert.match(dry.out, /git-panel \(replacing a changed copy\)/);
  assert.match(dry.out, /Dry run: nothing changed/);
  assert.equal(readFileSync(path.join(h.dir, "mods", "go-to", "main.js"), "utf8"), "// old copy\n", "dry run leaves the old copy");
  assert.equal(json(readFileSync(path.join(h.dir, "mods", "git-panel", "mod.json"), "utf8")).version, "0.22.0", "dry run leaves the old version");
  const r = await cli(h, "update", "--no-check");
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /go-to \(replacing a changed copy\)/);
  assert.match(r.out, /git-panel \(replacing a changed copy\)/);
  assert.doesNotMatch(r.out, /layout herdgate-mods/, "the layout already shows what is installed");
  assert.equal(json(readFileSync(path.join(h.dir, "shared.json"), "utf8")).layout, "mine", "the window stays on the person's layout");
  assert.equal(readFileSync(path.join(h.dir, "mods", "go-to", "main.js"), "utf8"), readFileSync(modOf(ctx0, "go-to").dir + "/main.js", "utf8"));
  const listed = json((await cli(h, "list", "--json")).out);
  const gp = listed.mods.find((m: { id: string }) => m.id === "git-panel");
  assert.deepEqual([gp.status, gp.installedVersion, gp.version, gp.outdated], ["same", PKG_VERSION, PKG_VERSION, false]);
  assert.equal(listed.layout, "herdgate-mods");
  assert.deepEqual([listed.layoutInstalled, listed.layoutCurrent], [true, "mine"]);
  assert.match((await cli(h, "list")).out, /layout: mine \(herdgate-mods is in the home; ctrl-shift-l shows it\)/);
  const again = await cli(h, "update", "--no-check");
  assert.equal(again.code, 0, again.out);
  assert.match(again.out, /Every installed package is current/);
  // A named update copies that package even when it is current; a plain update only copies what is not.
  assert.match((await cli(h, "update", "go-to", "--no-check")).out, /go-to \(already current\)/);
  writeFileSync(path.join(h.dir, "mods", "git-panel", "main.js"), "// old copy\n");
  const one = await cli(h, "update", "--no-check");
  assert.equal(one.code, 0, one.out);
  assert.match(one.out, /Updating .* — 1 package/);
  assert.match(one.out, /git-panel \(replacing a changed copy\)/);
  assert.doesNotMatch(one.out, /copying go-to:/);
});

test("old names from earlier releases are cleaned up once the replacement is installed", async (t) => {
  const h = home(t);
  assert.equal((await cli(h, "install", "herdgate-settings", "--no-check")).code, 0);
  // What the earlier release left in the home: the old settings mod, layout, shared key, settings
  // choices and keys backup, alongside the new package.
  mkdirSync(path.join(h.dir, "mods", "powertools-settings"), { recursive: true });
  writeFileSync(path.join(h.dir, "mods", "powertools-settings", "mod.json"), "{}\n");
  mkdirSync(path.join(h.dir, "layouts"), { recursive: true });
  writeFileSync(path.join(h.dir, "layouts", "herdr-powertools.json"), "{}\n");
  writeFileSync(path.join(h.dir, "shared.json"), JSON.stringify({ layout: "herdr-powertools", "powertools.features": { machine_stats: false }, other: 1 }, null, 2));
  writeFileSync(path.join(h.dir, "settings.json"), JSON.stringify({ layouts: { "herdr-powertools": { pane_gaps: 4 } }, other: 2 }, null, 2));
  writeFileSync(path.join(h.dir, "keys.json.bak-powertools"), "{}\n");
  // A dry run says what would be cleaned and changes nothing.
  const dry = await cli(h, "update", "--dry-run");
  assert.equal(dry.code, 0, dry.out + dry.err);
  assert.match(dry.out, /would remove old mod powertools-settings \(now herdgate-settings\)/);
  assert.match(dry.out, /would move layouts\.herdr-powertools choices in settings\.json to layouts\.herdgate-mods/);
  assert.match(dry.out, /would move shared key powertools\.features to herdgate\.features/);
  assert.match(dry.out, /would rename keys\.json\.bak-powertools to keys\.json\.bak-herdgate/);
  assert.ok(existsSync(path.join(h.dir, "mods", "powertools-settings")), "dry run removes nothing");
  // install (all with no name) installs the new layout and mods, migrates the choices and drops the old names.
  const r = await cli(h, "install", "--no-check");
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /removed old mod powertools-settings \(now herdgate-settings\)/);
  assert.match(r.out, /moved layouts\.herdr-powertools choices in settings\.json to layouts\.herdgate-mods/);
  assert.match(r.out, /moved shared key powertools\.features to herdgate\.features/);
  assert.match(r.out, /removed old layout herdr-powertools/);
  assert.match(r.out, /renamed keys\.json\.bak-powertools to keys\.json\.bak-herdgate/);
  assert.equal(existsSync(path.join(h.dir, "mods", "powertools-settings")), false);
  assert.ok(existsSync(path.join(h.dir, "mods", "herdgate-settings", "mod.json")));
  assert.equal(existsSync(path.join(h.dir, "layouts", "herdr-powertools.json")), false);
  assert.ok(existsSync(path.join(h.dir, "layouts", "herdgate-mods.json")));
  const shared = json(readFileSync(path.join(h.dir, "shared.json"), "utf8"));
  assert.deepEqual([shared.layout, shared["herdgate.features"], shared.other, shared["powertools.features"]], ["herdgate-mods", { machine_stats: false }, 1, undefined]);
  const settings = json(readFileSync(path.join(h.dir, "settings.json"), "utf8"));
  assert.deepEqual([settings.layouts["herdgate-mods"], settings.layouts["herdr-powertools"], settings.other], [{ pane_gaps: 4 }, undefined, 2]);
  assert.ok(existsSync(path.join(h.dir, "keys.json.bak-herdgate")) && !existsSync(path.join(h.dir, "keys.json.bak-powertools")));
  // An old install upgrades with update alone: the legacy settings package and the changed layout
  // mods are replaced, the new layout becomes current and the old names are removed.
  const h3 = home(t);
  mkdirSync(path.join(h3.dir, "mods", "powertools-settings"), { recursive: true });
  writeFileSync(path.join(h3.dir, "mods", "powertools-settings", "mod.json"), "{}\n");
  mkdirSync(path.join(h3.dir, "mods", "git-panel"), { recursive: true });
  writeFileSync(path.join(h3.dir, "mods", "git-panel", "main.js"), "// old\n");
  writeFileSync(path.join(h3.dir, "mods", "git-panel", "mod.json"), JSON.stringify({ place: "none", title: "Git Panel", version: "0.22.0" }));
  mkdirSync(path.join(h3.dir, "layouts"), { recursive: true });
  writeFileSync(path.join(h3.dir, "layouts", "herdr-powertools.json"), "{}\n");
  writeFileSync(path.join(h3.dir, "shared.json"), JSON.stringify({ layout: "herdr-powertools" }));
  const up = await cli(h3, "update", "--no-check");
  assert.equal(up.code, 0, up.out + up.err);
  assert.match(up.out, /herdgate-settings \(replacing a changed copy\)|herdgate-settings:/);
  assert.match(up.out, /removed old mod powertools-settings \(now herdgate-settings\)/);
  assert.match(up.out, /removed old layout herdr-powertools/);
  assert.ok(existsSync(path.join(h3.dir, "mods", "herdgate-settings", "mod.json")));
  assert.ok(existsSync(path.join(h3.dir, "layouts", "herdgate-mods.json")));
  assert.equal(existsSync(path.join(h3.dir, "layouts", "herdr-powertools.json")), false);
  assert.equal(json(readFileSync(path.join(h3.dir, "shared.json"), "utf8")).layout, "herdgate-mods");
  // A mod Herdr installed itself under the old name is never removed.
  const h2 = home(t);
  mkdirSync(path.join(h2.dir, "mods", "powertools-settings"), { recursive: true });
  writeFileSync(path.join(h2.dir, "mods", "powertools-settings", "main.js"), "");
  writeFileSync(path.join(h2.dir, "installed.json"), JSON.stringify({ "powertools-settings": { "main.js": "x" } }));
  assert.equal((await cli(h2, "install", "herdgate-settings", "--no-check")).code, 0);
  assert.ok(existsSync(path.join(h2.dir, "mods", "powertools-settings")), "Herdr's own mod stays");
});

test("old setup-host panel names are cleaned up once the herdgate-mods layout is in place", async (t) => {
  const h = home(t);
  assert.equal((await cli(h, "install", "git-panel", "--no-check")).code, 0);
  // What `herdgate setup-host` left: its panel mod, the patched tabs clone and the cloned layout.
  for (const id of ["herdgate", "tabs-herdgate"]) {
    mkdirSync(path.join(h.dir, "mods", id), { recursive: true });
    writeFileSync(path.join(h.dir, "mods", id, "mod.json"), "{}\n");
  }
  mkdirSync(path.join(h.dir, "layouts", ".state"), { recursive: true });
  writeFileSync(path.join(h.dir, "layouts", "herdgate-main.json"), "{}\n");
  writeFileSync(path.join(h.dir, "layouts", ".state", "herdgate-main.json"), "{}\n");
  writeFileSync(path.join(h.dir, "shared.json"), JSON.stringify({ layout: "herdgate-mods", "workspace.panels": ["files", "changes", "herdgate", "search"] }, null, 2));
  // A dry run says what would go and changes nothing.
  const dry = await cli(h, "update", "--dry-run");
  assert.equal(dry.code, 0, dry.out + dry.err);
  assert.match(dry.out, /would remove old mod herdgate \(replaced by herdgate-mods\)/);
  assert.match(dry.out, /would remove old mod tabs-herdgate \(replaced by herdgate-mods\)/);
  assert.match(dry.out, /would remove old panel herdgate from shared\.json \(workspace\.panels\)/);
  assert.match(dry.out, /would remove old layout herdgate-main/);
  assert.ok(existsSync(path.join(h.dir, "mods", "herdgate")));
  assert.ok(existsSync(path.join(h.dir, "layouts", "herdgate-main.json")));
  const r = await cli(h, "update", "--no-check");
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /removed old mod herdgate \(replaced by herdgate-mods\)/);
  assert.match(r.out, /removed old mod tabs-herdgate \(replaced by herdgate-mods\)/);
  assert.match(r.out, /removed old panel herdgate from shared\.json \(workspace\.panels\)/);
  assert.match(r.out, /removed old layout herdgate-main/);
  assert.deepEqual(json(readFileSync(path.join(h.dir, "shared.json"), "utf8"))["workspace.panels"], ["files", "changes", "search"]);
  assert.equal(existsSync(path.join(h.dir, "mods", "herdgate")), false);
  assert.equal(existsSync(path.join(h.dir, "mods", "tabs-herdgate")), false);
  assert.equal(existsSync(path.join(h.dir, "layouts", "herdgate-main.json")), false);
  assert.equal(existsSync(path.join(h.dir, "layouts", ".state", "herdgate-main.json")), false);
  // While Herdr is showing the old layout, its mods and layout stay; nothing is torn out under it.
  const live = liveHome(t);
  assert.equal((await cli(live, "install", "git-panel", "--no-check")).code, 0);
  mkdirSync(path.join(live.dir, "mods", "herdgate"), { recursive: true });
  writeFileSync(path.join(live.dir, "mods", "herdgate", "mod.json"), "{}\n");
  writeFileSync(path.join(live.dir, "layouts", "herdgate-main.json"), "{}\n");
  writeShared(live, "herdgate-main");
  const kept = await cli(live, "update", "--no-check");
  assert.equal(kept.code, 0, kept.out + kept.err);
  assert.ok(existsSync(path.join(live.dir, "mods", "herdgate")));
  assert.ok(existsSync(path.join(live.dir, "layouts", "herdgate-main.json")));
});

test("remove takes the named packages and leaves the rest of the layout; with no name it takes the layout too, and never Herdr's own mods", async (t) => {
  const h = home(t);
  mkdirSync(path.join(h.dir, "mods", "mine"));
  writeFileSync(path.join(h.dir, "mods", "mine", "main.js"), "");
  // Herdr's own `go-to`: the same name, listed in installed.json.
  writeFileSync(path.join(h.dir, "installed.json"), JSON.stringify({ "go-to": { "main.js": "x" } }));
  assert.equal((await cli(h, "install", "--no-check")).code, 0);
  const dry = await cli(h, "remove", "git-panel", "--dry-run");
  assert.match(dry.out, /git-panel: would remove/);
  assert.match(dry.out, /would show Herdr's own where a package is not installed: git-panel → changes/);
  assert.ok(existsSync(path.join(h.dir, "mods", "git-panel")));
  assert.equal(readFileSync(layoutPath(h), "utf8"), BUNDLED_TEXT, "a dry run leaves the layout as it is");
  const r = await cli(h, "remove", "git-panel", "go-to", "spaces-sidebar", "agent-usage", "pane-menu", "file-editor");
  assert.equal(r.code, 0);
  assert.match(r.out, /git-panel: removed/);
  assert.match(r.out, /go-to: kept — Herdr's own/);
  for (const id of ["git-panel", "spaces-sidebar", "agent-usage", "pane-menu", "file-editor", "editor-links"]) assert.equal(existsSync(path.join(h.dir, "mods", id)), false, id);
  assert.ok(existsSync(path.join(h.dir, "mods", "go-to")) && existsSync(path.join(h.dir, "mods", "mine")));
  // The layout stays, and shows Herdr's own where the packages were.
  assert.match(r.out, /layout herdgate-mods: follows what is installed/);
  assert.match(r.out, /show Herdr's own where a package is not installed: .*spaces-sidebar → sheet-side/);
  assert.match(r.out, /show Herdr's own where a package is not installed: .*git-panel → changes/);
  assert.match(r.out, /hidden, not installed: agent-usage/);
  assert.match(r.out, /leave the layout's toast, pane menu and link handling to Herdr's own, not installed: pane-menu, file-editor/);
  const L = layoutOf(h);
  assert.deepEqual([node(L, "changes").content, node(L, "spaces").content, node(L, "sidebar-top").content, node(L, "tabs").content, at(node(L, "main"), ["content", "pane", "header", "content"]), node(L, "status").content], [
    { mod: "changes", props: { bare: true } }, { mod: "sheet-side", props: { part: "spaces" } }, { mod: "sheet-side", props: { part: "top" } }, { mod: "herdgate-tabs" }, { mod: "sheet-pane" }, { mod: "workspace-status" },
  ]);
  assert.deepEqual([node(L, "files").content, node(L, "agents").content], [{ mod: "file-explorer" }, { mod: "mark-agents-unread" }], "the packages that stayed keep their blocks");
  assert.equal(node(L, "usage-foot").hidden, true, "the usage icon is hidden, not left naming a missing mod");
  assert.deepEqual([L.toast, L.terminal_menu, L.link_handlers], [undefined, undefined, undefined], "the root slots the packages named go back to Herdr's own");
  assert.equal(json(readFileSync(path.join(h.dir, "shared.json"), "utf8")).layout, "herdgate-mods", "removing does not move the window");
  assertLoadable(h);
  // Everything else is where it was.
  const gone = new Set(["git-panel", "spaces-sidebar", "agent-usage", "pane-menu", "file-editor", "editor-links"]);
  for (const m of ctx0.mods) if (!gone.has(m.id)) assert.ok(existsSync(path.join(h.dir, "mods", m.id)), `${m.id} stayed`);
  assert.match((await cli(h, "remove", "git-panel")).out, /git-panel: not installed/);
  // Installing it again puts its block back, as the bundle has it.
  const back = await cli(h, "install", "git-panel", "--no-check");
  assert.equal(back.code, 0, back.out);
  assert.match(back.out, /put back in the layout: git-panel/);
  assert.deepEqual(node(layoutOf(h), "changes").content, { mod: "git-panel" });
  assertLoadable(h);
  // No names: remove every package this command installed and its layout, never Herdr's own.
  const all = await cli(h, "remove", "--json");
  assert.equal(all.code, 0, all.out + all.err);
  const report = json(all.out);
  assert.ok(report.kept.includes("go-to"));
  assert.deepEqual([report.layout, report.layoutSync], ["herdgate-mods", null], "the layout goes with them: none is left to follow what is installed");
  assert.ok(existsSync(path.join(h.dir, "mods", "go-to")), "Herdr's own go-to stays");
  assert.ok(existsSync(path.join(h.dir, "mods", "mine")), "another mod stays");
  assert.equal(existsSync(layoutPath(h)), false);
});

test("a home's layout that still names the hide-names mods moves to Herdr's own mods, and their keys go", async (t) => {
  const h = home(t);
  assert.equal((await cli(h, "install", "--no-check")).code, 0);
  const L = structuredClone(BUNDLED) as Tree;
  node(L, "sidebar-top").content = { mod: "side-names", props: { part: "top" } };
  node(L, "sidebar-footer").content = { mod: "side-names", props: { part: "foot" } };
  node(L, "tabs").content = { mod: "tabs-names" };
  (at(node(L, "main"), ["content", "pane", "header"]) as Tree).content = { mod: "pane-names", props: { terminalHistory: true } };
  node(L, "status").content = { mod: "hide-names", props: { manageFeatures: true } };
  node(L, "status").hidden = true;
  node(L, "herdgate-status").content = { mod: "herdgate-status", props: { part: "status" } };
  L.toast = "toast-names";
  mkdirSync(path.join(h.dir, "layouts"), { recursive: true });
  writeFileSync(layoutPath(h), `${JSON.stringify(L, null, 2)}\n`);
  writeFileSync(path.join(h.dir, "keys.json"), `${JSON.stringify({ global: { "cmd-shift-h": "hide-names.toggle", "cmd-shift-j": "my.action", "alt-e": "tabs-names.toggle-editor" } }, null, 2)}\n`);
  for (const id of ["hide-names", "side-names", "tabs-names", "pane-names", "toast-names"]) {
    mkdirSync(path.join(h.dir, "mods", id), { recursive: true });
    writeFileSync(path.join(h.dir, "mods", id, "mod.json"), "{}\n");
  }
  const r = await cli(h, "install", "git-panel", "--no-check");
  assert.equal(r.code, 0, r.out + r.err);
  for (const id of ["hide-names", "side-names", "tabs-names", "pane-names", "toast-names"]) assert.equal(existsSync(path.join(h.dir, "mods", id)), false, id);
  assert.match(r.out, /removed old mod side-names \(no package ships it now\)/);
  const after = layoutOf(h);
  assert.deepEqual([node(after, "sidebar-top").content, node(after, "sidebar-footer").content, node(after, "tabs").content, at(node(after, "main"), ["content", "pane", "header", "content"]), node(after, "status").content], [
    { mod: "sheet-side", props: { part: "top" } }, { mod: "sheet-side", props: { part: "foot" } }, { mod: "herdgate-tabs" }, { mod: "sheet-pane" }, { mod: "workspace-status" },
  ]);
  assert.equal(after.toast, undefined, "toast-names is gone: Herdr's own toast shows");
  assert.equal(node(after, "status").hidden, undefined, "the status bar shows again");
  assert.deepEqual(node(after, "herdgate-status").content, { mod: "herdgate-status", props: { part: "status", manageFeatures: true } }, "the feature switches follow the status block");
  assert.equal(readFileSync(layoutPath(h), "utf8"), BUNDLED_TEXT, "the file is the bundle's again");
  assert.equal(after.terminal_menu, "pane-menu", "pane-menu stays: its package is installed");
  assert.match(r.out, /replace what an earlier release's mod drew \(no package ships it now\): .*hide-names → workspace-status/);
  assert.match(r.out, /replace what an earlier release's mod drew \(no package ships it now\): .*side-names → sheet-side/);
  assert.match(r.out, /replace what an earlier release's mod drew \(no package ships it now\): .*tabs-names → herdgate-tabs/);
  assert.match(r.out, /replace what an earlier release's mod drew \(no package ships it now\): .*pane-names → sheet-pane/);
  assert.match(r.out, /leave the layout's toast, pane menu and link handling to Herdr's own, not installed: .*toast-names/);
  assert.match(r.out, /removed binding cmd-shift-h → hide-names\.toggle from keys\.json \(no package ships it now\)/);
  assert.match(r.out, /removed binding alt-e → tabs-names\.toggle-editor from keys\.json \(no package ships it now\)/);
  const keys = json(readFileSync(path.join(h.dir, "keys.json"), "utf8"));
  assert.equal(keys.global["cmd-shift-j"], "my.action", "a binding the person set stays");
  assert.equal(keys.global["cmd-shift-h"], undefined);
  assert.equal(keys.global["alt-e"], undefined);
  assert.equal(keys.global["cmd-shift-e"], "herdgate-tabs.toggle-editor", "the tab bar keeps its keys under the new mod");
  assertLoadable(h);
});

test("a home from 0.24.16 gets the tab bar mod back on update", async (t) => {
  const h = home(t);
  assert.equal((await cli(h, "install", "--no-check")).code, 0);
  // As 0.24.16 left it: the tab bar was Herdr's own sheet-tabs, the new mod and its keys were gone.
  const L = layoutOf(h);
  node(L, "tabs").content = { mod: "sheet-tabs" };
  writeFileSync(layoutPath(h), `${JSON.stringify(L, null, 2)}\n`);
  rmSync(path.join(h.dir, "mods", "herdgate-tabs"), { recursive: true, force: true });
  const keysPath = path.join(h.dir, "keys.json");
  const keysBefore = json(readFileSync(keysPath, "utf8"));
  for (const k of ["cmd-shift-e", "ctrl-cmd-g", "ctrl-cmd-d"]) delete keysBefore.global[k];
  writeFileSync(keysPath, `${JSON.stringify(keysBefore, null, 2)}\n`);
  const up = await cli(h, "update", "--no-check");
  assert.equal(up.code, 0, up.out + up.err);
  assert.match(up.out, /copying herdgate-settings: herdgate-settings herdgate-tabs/);
  assert.match(up.out, /layout herdgate-mods: back to the bundled layout/);
  assert.ok(existsSync(path.join(h.dir, "mods", "herdgate-tabs", "main.js")));
  assert.deepEqual(node(layoutOf(h), "tabs").content, { mod: "herdgate-tabs" });
  const keys = json(readFileSync(keysPath, "utf8"));
  assert.deepEqual([keys.global["cmd-shift-e"], keys.global["ctrl-cmd-g"], keys.global["ctrl-cmd-d"]], [
    "herdgate-tabs.toggle-editor", "herdgate-tabs.toggle-git", "herdgate-tabs.toggle-database",
  ]);
  assert.equal(readFileSync(layoutPath(h), "utf8"), BUNDLED_TEXT);
  assertLoadable(h);
});

test("dry-run changes nothing", async (t) => {
  const h = home(t);
  const r = await cli(h, "install", "--dry-run");
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /Would install into/);
  assert.match(r.out, /Dry run: nothing changed/);
  assert.deepEqual(readdirSync(h.dir), ["mods"]);
  assert.deepEqual(readdirSync(path.join(h.dir, "mods")), []);
});

test("mergeKeys adds what is missing and keeps what is set", (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "hg-mods-keys "));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const a = path.join(dir, "a.json"), b = path.join(dir, "b.json");
  writeFileSync(a, JSON.stringify({ global: { "cmd-p": "mod.open:a" }, "mod:a > Input": { up: "a.up" } }));
  writeFileSync(b, JSON.stringify({ global: { "cmd-p": "mod.open:b", "cmd-o": "mod.open:b" } }));
  const target = path.join(dir, "home", "keys.json");
  mkdirSync(path.join(dir, "home"));
  writeFileSync(target, JSON.stringify({ global: { "cmd-p": "mine" } }));
  const dry = mergeKeys(path.join(dir, "home"), [a, b], true);
  assert.equal(dry.changed, true);
  assert.equal(json(readFileSync(target, "utf8")).global["cmd-o"], undefined, "dry run writes nothing");
  const r = mergeKeys(path.join(dir, "home"), [a, b], false);
  assert.deepEqual(r.added, ["up → a.up", "cmd-o → mod.open:b"]);
  assert.deepEqual(r.kept, ['cmd-p in "global": yours is mine']);
  const keys = json(readFileSync(target, "utf8"));
  assert.deepEqual(keys, { global: { "cmd-p": "mine", "cmd-o": "mod.open:b" }, "mod:a > Input": { up: "a.up" } });
  assert.ok(existsSync(path.join(dir, "home", "keys.json.bak-herdgate")), "the first change keeps the file as it was");
  const again = mergeKeys(path.join(dir, "home"), [a, b], false);
  assert.equal(again.changed, false);
});

test("a binding an earlier release of a package wrote follows the package; one of the person's stays", async (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "hg-mods-keys "));
  t.after(() => rmSync(dir, { recursive: true }));
  const file = path.resolve(modOf(ctx0, "herdgate-status").dir, "..", "..", "keys.json");
  assert.deepEqual(Object.entries(ctx0.manifest.packages.find((p) => p.name === "herdgate-status")!.keysRenamed?.global ?? {}).map(([k, was]) => [k, was]), [
    ["cmd-shift-g", ["mod.open:herdgate-status"]], ["alt-shift-g", ["mod.open:herdgate-status"]],
  ]);
  // The home of the earlier release: cmd-shift-g opened the overlay dialog. A binding of the person's own on the filter's Up.
  const target = path.join(dir, "home", "keys.json");
  mkdirSync(path.join(dir, "home"));
  writeFileSync(target, JSON.stringify({ global: { "cmd-shift-g": "mod.open:herdgate-status" }, "mod:herdgate-status > Input": { up: "mine.up" } }, null, 2) + "\n");
  const dry = mergeKeys(path.join(dir, "home"), [file], true);
  assert.equal(dry.changed, true);
  assert.equal(json(readFileSync(target, "utf8")).global["cmd-shift-g"], "mod.open:herdgate-status", "a dry run writes nothing");
  const r = mergeKeys(path.join(dir, "home"), [file], false);
  assert.deepEqual(r.added, ["down → herdgate-status.down"]);
  assert.deepEqual(r.moved, ['cmd-shift-g in "global": mod.open:herdgate-status → herdgate-status.workers']);
  assert.deepEqual(r.kept, ['up in "mod:herdgate-status > Input": yours is mine.up']);
  assert.deepEqual(json(readFileSync(target, "utf8")), { global: { "cmd-shift-g": "herdgate-status.workers" }, "mod:herdgate-status > Input": { up: "mine.up", down: "herdgate-status.down" } });
  assert.equal(mergeKeys(path.join(dir, "home"), [file], false).changed, false);
  // Through the command, on a home that has the earlier release's binding.
  const h = home(t);
  mkdirSync(h.dir, { recursive: true });
  writeFileSync(path.join(h.dir, "keys.json"), JSON.stringify({ global: { "cmd-shift-g": "mod.open:herdgate-status" } }, null, 2) + "\n");
  const install = await cli(h, "install", "herdgate-status", "--no-check");
  assert.equal(install.code, 0, install.out);
  assert.match(install.out, /keys\.json: 2 bindings added, 1 follows its package \(cmd-shift-g in "global": mod\.open:herdgate-status → herdgate-status\.workers\)/);
  assert.equal(json(readFileSync(path.join(h.dir, "keys.json"), "utf8")).global["cmd-shift-g"], "herdgate-status.workers");
});

test("the live list: keys mark install, update and remove; ↵ applies them", async (t) => {
  const h = home(t);
  // These calls run in this process: the fake herdr-app must be on its PATH too.
  const realPath = process.env.PATH;
  process.env.PATH = h.env.PATH;
  t.after(() => { process.env.PATH = realPath; });
  const ctx = discover();
  const s = createSession(ctx, h.dir, h.env);
  assert.equal(s.rows.length, ctx.packages.length);
  assert.ok(s.rows.every((r) => r.installed === "-" && !r.outdated && !r.newVersion && r.version === PKG_VERSION && r.installedVersion === null));
  const idx = (name: string) => s.rows.findIndex((r) => r.name === name);
  const row = (name: string) => s.rows.find((r) => r.name === name)!;
  const goTo = (name: string) => { press(s, { name: "home" }); for (let i = 0; i < idx(name); i++) press(s, { name: "down" }); return s.cursor; };
  assert.equal(goTo("git-panel"), idx("git-panel"));
  assert.equal(press(s, { name: "space" }), null);
  assert.deepEqual([...s.marks], [["git-panel", "install"]]);
  assert.match(s.notes[0], /git-panel: install — press ↵ to apply/, "a mark says what it will do");
  press(s, { name: "space" });
  assert.equal(s.marks.size, 0, "space again unmarks");
  assert.equal(s.notes.length, 0, "unmarking clears the hint");
  press(s, { name: "r" });
  press(s, { name: "u" });
  assert.equal(s.marks.size, 0, "nothing installed: r and u do nothing");
  press(s, { name: "i" });
  assert.deepEqual([...s.marks], [["git-panel", "install"]]);
  press(s, { name: "c" });
  assert.equal(s.marks.size, 0);
  assert.equal(press(s, { name: "end" }), null);
  assert.equal(s.cursor, s.rows.length - 1);
  press(s, { name: "down" });
  assert.equal(s.cursor, 0, "wraps around");
  assert.equal(press(s, { name: "return" }), "apply");
  assert.equal(press(s, { ctrl: true, name: "c" }), "quit");
  assert.equal(press(s, { name: "escape" }), "quit");
  assert.equal(press(s, { name: "q" }), "quit");
  // Nothing marked: a note, no change.
  const none = await applySession(s, ctx);
  assert.equal(none.changed, false);
  assert.match(s.notes[0], /nothing marked/);
  // Install go-to (outside the layout): copied, keys merged, checked, rows refreshed; no layout.
  goTo("go-to");
  press(s, { name: "space" });
  const steps: { row: string; state: string }[] = [];
  const r = await applySession(s, ctx, false, false, (p: { current: { row: string } | null; steps: Map<string, { row: string; state: string }> }) => {
    if (p.current) steps.push({ row: p.current.row, state: "running" });
  });
  assert.deepEqual([r.changed, r.fails.length], [true, 0]);
  assert.deepEqual(steps.map((x) => x.row), ["go-to", "keys", "check:go-to"], "the apply says which row it is on, in order");
  assert.equal(s.checks.get("go-to")!.result, "ok", "the check result stays with the mod");
  assert.deepEqual([...s.steps.values()].map((x) => [x.row, x.state]), [["go-to", "done"], ["keys", "done"], ["check:go-to", "done"]], "every step keeps its outcome");
  assert.equal(s.progress!.finished, s.progress!.total, "progress ends complete");
  assert.equal(s.progress!.current, null, "no step is running when the apply ends");
  assert.ok(existsSync(path.join(h.dir, "mods", "go-to", "main.js")));
  assert.equal(row("go-to").installed, "yes");
  assert.equal(row("go-to").newVersion, false);
  assert.equal(s.marks.size, 0, "marks are spent");
  assert.match(s.notes.join("\n"), /installed go-to\n/);
  assert.match(s.notes.join("\n"), /keys\.json: 3 added/, "go-to ships its own keys");
  assert.match(s.notes.join("\n"), /check on herdr-app 0\.1\.16: 1 of 1 load/);
  assert.equal(existsSync(layoutPath(h)), false, "a package outside the layout installs no layout");
  // An installed current row marks as remove; applying removes it.
  press(s, { name: "space" });
  assert.equal(s.marks.get("go-to"), "remove");
  await applySession(s, ctx);
  assert.equal(existsSync(path.join(h.dir, "mods", "go-to")), false);
  assert.equal(row("go-to").installed, "-");
  assert.match(s.notes.join("\n"), /removed go-to/);
  // `a` marks every package not installed for install; `c` clears.
  press(s, { name: "a" });
  assert.equal(s.marks.size, ctx.packages.length);
  assert.match(s.notes[0], /marked — press ↵ to apply/);
  press(s, { name: "c" });
  assert.equal(s.marks.size, 0);
  // Install git-panel: it sits in the layout, so the layout comes with it — and nothing else does.
  goTo("git-panel");
  press(s, { name: "i" });
  assert.equal(s.marks.get("git-panel"), "install");
  await applySession(s, ctx);
  assert.ok(existsSync(path.join(h.dir, "mods", "git-panel", "mod.json")));
  for (const id of ["agent-usage", "back-and-forward", "spaces-sidebar", "file-explorer"]) assert.equal(existsSync(path.join(h.dir, "mods", id)), false, `${id} did not come with the layout`);
  assert.ok(existsSync(layoutPath(h)));
  const notes = s.notes.join("\n");
  assert.match(notes, /installed git-panel\n/);
  assert.match(notes, /layout herdgate-mods: installed; set as current in shared\.json/);
  assert.match(notes, /show Herdr's own where a package is not installed: .*file-explorer → files/);
  assert.equal(json(readFileSync(path.join(h.dir, "shared.json"), "utf8")).layout, "herdgate-mods");
  assert.match(notes, /check on herdr-app 0\.1\.16: 1 of 1 load/);
  assert.equal(s.checks.get("git-panel")!.result, "ok");
  assertLoadable(h);
  // A changed copy shows a new version; space marks it as update, and applying replaces it.
  writeFileSync(path.join(h.dir, "mods", "git-panel", "main.js"), "// old\n");
  const s2 = createSession(ctx, h.dir, h.env);
  const gpRow = s2.rows.find((x) => x.name === "git-panel")!;
  assert.deepEqual([gpRow.installed, gpRow.outdated, gpRow.newVersion, gpRow.installedVersion], ["yes", true, true, PKG_VERSION]);
  s2.cursor = s2.rows.findIndex((x) => x.name === "git-panel");
  press(s2, { name: "space" });
  assert.equal(s2.marks.get("git-panel"), "update");
  await applySession(s2, ctx, false, true);
  assert.match(s2.notes.join("\n"), /installed git-panel\n/);
  assert.doesNotMatch(s2.notes.join("\n"), /layout herdgate-mods/, "the layout did not change");
  assert.equal(s2.rows.find((x) => x.name === "git-panel")!.outdated, false);
  // `u` on an installed row marks update; `r` marks remove. A second package of the layout is
  // installed too: removing one of them leaves the layout in the home.
  s2.cursor = s2.rows.findIndex((x) => x.name === "file-explorer");
  press(s2, { name: "i" });
  await applySession(s2, ctx, false, true);
  assert.equal(existsSync(path.join(h.dir, "mods", "file-explorer", "main.js")), true);
  s2.cursor = s2.rows.findIndex((x) => x.name === "git-panel");
  press(s2, { name: "u" });
  assert.equal(s2.marks.get("git-panel"), "update");
  press(s2, { name: "r" });
  assert.equal(s2.marks.get("git-panel"), "remove");
  // Applying it: the package goes, its block shows Herdr's own, and the rest of the layout stays.
  await applySession(s2, ctx, false, true);
  assert.equal(existsSync(path.join(h.dir, "mods", "git-panel")), false);
  assert.match(s2.notes.join("\n"), /layout herdgate-mods: follows what is installed\n.*git-panel → changes/);
  assert.deepEqual(node(layoutOf(h), "changes").content, { mod: "changes", props: { bare: true } });
  assert.equal(s2.rows.find((x) => x.name === "git-panel")!.installed, "-");
  assertLoadable(h);
  // agent-usage does not load on this Herdr: installed all the same, and its check stays red.
  s2.cursor = s2.rows.findIndex((x) => x.name === "agent-usage");
  press(s2, { name: "i" });
  await applySession(s2, ctx);
  assert.match(s2.notes.join("\n"), /FAIL agent-usage \(needs Herdr 0\.1\.21\)/);
  assert.equal(s2.checks.get("agent-usage")!.result, "fail");
  assertLoadable(h);
  // A dry run says what it would do and keeps the marks.
  s2.marks.clear();
  const gitDiff = s2.rows.findIndex((x) => x.name === "git-diff");
  s2.cursor = gitDiff;
  press(s2, { name: "space" });
  assert.equal(s2.marks.get("git-diff"), "install");
  const dry = await applySession(s2, ctx, true);
  assert.equal(dry.changed, false);
  assert.match(s2.notes[0], /would install git-diff/);
  assert.equal(existsSync(path.join(h.dir, "mods", "git-diff")), false);
  assert.deepEqual([...s2.marks], [["git-diff", "install"]]);
});

test("the live list shows the apply as progress, colours the row it is on and the rows done", async (t) => {
  const h = home(t);
  const realPath = process.env.PATH;
  process.env.PATH = h.env.PATH;
  t.after(() => { process.env.PATH = realPath; });
  const ctx = discover();
  const s = createSession(ctx, h.dir, h.env);
  s.cursor = s.rows.findIndex((r) => r.name === "git-panel");
  press(s, { name: "i" });
  s.cursor = s.rows.findIndex((r) => r.name === "agent-usage");
  press(s, { name: "i" });
  // (the cursor rests on a row that is not part of the apply)
  s.cursor = s.rows.findIndex((r) => r.name === "go-to");
  const frames: { finished: number; total: number; row: string; label: string; text: string; colored: string }[] = [];
  const res = await applySession(s, ctx, false, false, (p: { finished: number; total: number; current: { row: string; label?: string } | null }) => {
    if (!p.current) return;
    frames.push({ finished: p.finished, total: p.total, row: p.current.row, label: p.current.label ?? "", text: renderSession(s, ctx, "0.23.2", { width: 130 }), colored: renderSession(s, ctx, "0.23.2", { color: true, width: 130 }) });
  });
  // Two packages, the layout, the keys, the quota helpers and two checks: every step draws, in order.
  assert.deepEqual(frames.map((f) => f.row), ["agent-usage", "git-panel", "layout:herdgate-mods", "keys", "quota", "check:agent-usage", "check:git-panel"]);
  assert.ok(frames.some((f) => f.row === "quota" && /quota helpers/.test(f.label)), "the quota setup is a step of its own in the live list");
  // A frame taken while the second package is being copied: the row it is on says what is happening to it.
  const mid = frames.find((f) => f.finished >= 1 && !/^(check:|layout:|keys$|quota$)/.test(f.row))!;
  assert.equal(mid.row, "git-panel");
  // The bar counts the whole apply: the marked packages, the layout, the keys, the quota helpers, every check.
  assert.ok(mid.total >= 5, `the plan is the whole work: ${mid.total}`);
  assert.ok(mid.finished < mid.total, "it starts before it is done");
  const midLines = mid.text.split("\n");
  assert.match(mid.text, /progress ▰+▱* \d+\/\d+ \d+% +▸ /, "a bar, the count so far and the step it is on");
  assert.ok(midLines.find((l) => l.includes("progress"))!.includes(mid.label), `the line names the step it is on: ${mid.label}`);
  assert.match(mid.text, /next: /, "and what is still to come");
  // The row being worked on says so, and is bold cyan; rows already done say installed, in green.
  const running = midLines.find((l) => /(installing|removing|checking)/.test(l))!;
  assert.ok(running, "a row says what is happening to it");
  assert.match(mid.colored, /\x1b\[1;36m[^\n]*?installing/, "the row it is on is highlighted");
  const greenRows = mid.colored.split("\n").filter((l) => l.startsWith("\x1b[32m") && /installed/.test(l));
  assert.ok(greenRows.length > 0, "rows that finished are green and already show the new state");
  // After the apply the bar is complete and every step keeps its outcome.
  const end = renderSession(s, ctx, "0.23.2", { width: 130 });
  assert.match(end, /progress ▰+ \d+\/\d+ 100% +done/);
  assert.deepEqual([...s.steps.values()].filter((x) => x.state === "pending" || x.state === "running"), [], "nothing is left pending or running");
  // A failing check keeps its step red and the row marked with the reason.
  assert.equal(s.checks.get("agent-usage")!.result, "fail");
  assert.deepEqual([...s.steps.values()].filter((x) => x.state === "failed").map((x) => x.row), ["check:agent-usage"]);
  assert.equal(res.fails.length, 1);
  assert.match(s.notes.join("\n"), /FAIL agent-usage \(needs Herdr 0\.1\.21\)/);
  assertLoadable(h);
});

test("the live list draws every package, the mods under the cursor, the notes and the keys", (t) => {
  const h = home(t);
  const realPath = process.env.PATH;
  process.env.PATH = h.env.PATH;
  t.after(() => { process.env.PATH = realPath; });
  const ctx = discover();
  const s = createSession(ctx, h.dir, h.env);
  const text = renderSession(s, ctx, "0.18.0", { width: 130 });
  for (const p of ctx.packages) assert.ok(text.includes(p), p);
  assert.match(text, /needs: Node\.js 18\+/, "the needs of the row under the cursor");
  assert.match(text, /14 mods need Herdr 0\.1\.21\+/);
  assert.match(text, /space mark +i install +u update +r remove +a mark all +c clear +↵ apply +q quit/);
  assert.doesNotMatch(text, /l layout|s switch|k keys/, "no layout, switch or keys toggles");
  assert.equal(text.includes("\x1b["), false, "no color unless asked");
  assert.match(text, /PACKAGE +INSTALLED +NEW VERSION +VERSION +HERDR +WHAT/);
  assert.match(text, new RegExp(`agent-usage +not installed +- +${PV}`));
  assert.match(text, /MOD +VERSION +INSTALLED VERSION +STATE +WHERE +HERDR +LOADS/, "each mod has its own version and state");
  s.cursor = ctx.packages.indexOf("file-editor");
  s.marks.set("file-editor", "install");
  s.checks.set("file-editor", { result: "ok", reasons: [] });
  s.checks.set("editor-links", { result: "fail", reasons: ["bad"] });
  s.notes = ["installed go-to"];
  s.steps = new Map([
    ["git-panel", { row: "git-panel", what: "install", detail: "git-panel", state: "running", label: "install git-panel" }],
    ["go-to", { row: "go-to", what: "install", detail: "go-to", state: "done" }],
    ["quick-actions", { row: "quick-actions", what: "install", detail: "quick-actions", state: "pending" }],
  ]);
  s.progress = { steps: s.steps, total: 4, finished: 1, current: s.steps.get("git-panel")! };
  const plain = renderSession(s, ctx, "0.18.0", { width: 130 });
  assert.match(plain, new RegExp(`file-editor +${PV} +- +not installed +palette +0\\.1\\.21 ! +ok`), "a mod that loaded says ok");
  assert.match(plain, /bad/, "and its reason");
  assert.match(plain, /progress ▰{6}▱{18} 1\/4 25% +▸ install git-panel/, "progress while the apply runs");
  assert.match(plain, /next: install quick-actions/, "what is still to come");
  const colored = renderSession(s, ctx, "0.18.0", { color: true, width: 130 });
  assert.ok(colored.includes("\x1b[7m"), "the cursor row is reversed");
  assert.match(colored, /\x1b\[32minstall +\x1b\[39m/, "a mark is green, padded before the color so the columns line up");
  for (const id of ["file-editor", "editor-links"]) assert.ok(colored.includes(id), id);
  assert.match(colored, /installed go-to/);
  assert.match(colored, /docs: herdapp\/docs\/file-editor\.md/, "the page of the row under the cursor");
  assert.doesNotMatch(colored, /herdgate mods docs/, "no command that no longer exists");
  assert.match(colored, /\x1b\[31m\s+bad\x1b\[39m/, "the reason is red");
  s.checks.set("file-editor", { result: "fail", reasons: ["broken"] });
  const failed = renderSession(s, ctx, "0.18.0", { width: 130 });
  assert.match(failed, new RegExp(`file-editor +${PV} +- +not installed +palette +0\\.1\\.21 ! +FAIL`), "a mod that failed says FAIL");
});

test("the command line has only install, update, remove and status", async (t) => {
  const h = home(t);
  const bare = await cli(h);
  assert.equal(bare.code, 0);
  assert.match(bare.out, /usage: herdgate mods \[options\]/);
  assert.match(bare.out, /herdgate mods install/);
  assert.match(bare.out, /herdgate mods update/);
  assert.match(bare.out, /herdgate mods remove/);
  assert.doesNotMatch(bare.out, /herdgate mods (layout|docs|check|installed)|--layout|--switch|--keys|--all|--update/);
  assert.equal((await cli(h, "help")).code, 0);
  const bad = await cli(h, "bogus");
  assert.equal(bad.code, 1);
  assert.match(bad.err, /unknown command "bogus"/);
  assert.match((await cli(h, "install", "--whatever")).err, /unknown option "--whatever"/);
  assert.equal((await cli(h, "layout")).code, 1, "no separate layout command: install and update do it");
  assert.equal((await cli(h, "docs", "go-to")).code, 1, "no docs command");
  // Options without a subcommand are the live list's (a terminal) or the help text (not one).
  assert.match((await cli(h, "--dry-run")).out, /usage: herdgate mods \[options\]/);
  assert.match((await cli(h, "install", "--all")).err, /unknown option "--all"/, "no stale flags: install already means every package");
  assert.match((await cli(h, "update", "--update")).err, /unknown option "--update"/);
  assert.equal((await cli(h, "list", "--help")).code, 0);
  assert.equal((await cli(h, "install", "--dry-run")).code, 0, "no names: every package");
  assert.equal((await cli(h, "remove", "--json", "go-to")).code, 0, "json works on remove too");
  // --app-home wins over HERDR_APP_HOME; a missing value is an error.
  const other = path.join(path.dirname(h.dir), "elsewhere");
  const r = await cli(h, "list", "--app-home", other);
  assert.equal(r.code, 0);
  assert.match(r.out, new RegExp(`Herdr home: ${other.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
  assert.equal(existsSync(other), false, "list only looks");
  assert.match((await cli(h, "list", "--app-home")).err, /--app-home needs a directory/);
  // Without herdr-app on PATH the version is unknown and the check says so.
  const empty = path.join(path.dirname(h.dir), "empty");
  mkdirSync(empty);
  const noHerd = { ...h, env: { ...h.env, PATH: empty } };
  const noCheck = await cli(noHerd, "install", "go-to");
  assert.equal(noCheck.code, 1);
  assert.match(noCheck.out, /FAIL go-to: herdr-app not found on PATH/);
  assert.equal(json((await cli(noHerd, "list", "--json")).out).herdr, null);
});

test("one package at a time: the layout shows whatever is installed, and never names a missing mod in a shown place", async (t) => {
  const h = home(t);
  assert.equal((await cli(h, "install", "--no-check")).code, 0);
  assert.equal(readFileSync(layoutPath(h), "utf8"), BUNDLED_TEXT);
  const layoutPkgs = [...ctx0.layoutPkgs].sort();
  /** Every place a layout tree names a mod: the node id and the reference. */
  const blocksOf = (tree: Tree, mod: string) => [...layoutNodes(tree)].flatMap(([id, { node: n }]) => modReferences(n).filter((r) => r.mod === mod).map((r) => ({ id, r })));
  // Take the packages of the layout one at a time, each by itself. After each one the rest of the
  // layout is as the bundle has it, the window is not moved, and Herdr could start on it.
  for (const pkg of layoutPkgs) {
    const r = await cli(h, "remove", pkg, "--json");
    assert.equal(r.code, 0, r.out);
    assertLoadable(h);
    assert.equal(json(r.out).layout, null, "removing one package leaves the layout in place");
    const L = layoutOf(h);
    for (const other of layoutPkgs) {
      if (other === pkg) continue;
      for (const mod of pkgMods(other)) for (const { id, r: ref } of blocksOf(BUNDLED, mod)) {
        if (!existsSync(path.join(h.dir, "mods", mod))) continue;
        assert.deepEqual(at(node(L, id), ref.path), ref.obj, `${id} still shows ${mod} after removing ${pkg}`);
        if (ref.own && !(node(BUNDLED, id).hidden === true)) assert.notEqual(node(L, id).hidden, true, `${id} is still shown after removing ${pkg}`);
      }
    }
    assert.equal(json(readFileSync(path.join(h.dir, "shared.json"), "utf8")).layout, "herdgate-mods", "removing never moves the window");
  }
  // None of the layout's packages is left: the layout is Herdr's own main, with nothing extra.
  const bare = layoutOf(h);
  for (const [id, { node: n }] of layoutNodes(bare)) for (const ref of modReferences(n)) if (bundledIds.has(ref.mod)) assert.equal((n as Tree).hidden, true, `${id} names ${ref.mod}: hidden, as the bundle hides a block whose package is gone`);
  assert.equal(node(bare, "status").hidden, undefined, "the status block shows Herdr's own bar");
  assert.deepEqual(node(bare, "status").content, { mod: "workspace-status" });
  for (const key of ["toast", "terminal_menu", "link_handlers"]) assert.equal(bare[key], undefined, key);
  // And one at a time back: each package's places return as the bundle has them, until the file is the bundle's again.
  for (const pkg of layoutPkgs) {
    const r = await cli(h, "install", pkg, "--no-check");
    assert.equal(r.code, 0, r.out);
    assertLoadable(h);
    const L = layoutOf(h);
    for (const mod of pkgMods(pkg)) for (const { id, r: ref } of blocksOf(BUNDLED, mod)) {
      assert.deepEqual(at(node(L, id), ref.path), ref.obj, `${id} shows ${mod} again after installing ${pkg}`);
      if (ref.own && !(node(BUNDLED, id).hidden === true)) assert.notEqual(node(L, id).hidden, true, `${id} is shown again after installing ${pkg}`);
    }
  }
  assert.equal(readFileSync(layoutPath(h), "utf8"), BUNDLED_TEXT, "everything installed again: the bundled file, byte for byte");
  assert.equal(json(readFileSync(path.join(h.dir, "shared.json"), "utf8")).layout, "herdgate-mods", "installing one at a time never moves the window");
});

test("the bundle shows the usage widget; a block the bundle ships hidden stays so when its package is installed — said once — and is hidden again when the package goes", async (t) => {
  const h = home(t);
  assert.equal((await cli(h, "install", "--no-check")).code, 0);
  assert.equal(node(BUNDLED, "usage-foot").hidden, undefined, "the sidebar's usage icon is shown as soon as its package is installed");
  // The bundle hides `machine-stats` and `database`; the person shows a widget in Settings → Features.
  for (const id of ["machine-stats", "database"]) assert.equal(node(BUNDLED, id).hidden, true, id);
  // The person turned the database panel on, then takes the package out: the block has to go hidden, or Herdr would set the layout aside.
  const shown = layoutOf(h);
  delete node(shown, "database").hidden;
  writeFileSync(layoutPath(h), `${JSON.stringify(shown, null, 2)}\n`);
  let r = await cli(h, "remove", "database-explorer", "--no-check");
  assert.equal(r.code, 0, r.out);
  assert.equal(node(layoutOf(h), "database").hidden, true);
  assert.match(r.out, /hidden, not installed: database-explorer/);
  assertLoadable(h);
  // Back again: the block is the bundle's, hidden; one line says where to show it. A block that draws nothing is not mentioned.
  r = await cli(h, "install", "database-explorer", "machine-stats", "--no-check");
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(node(layoutOf(h), "database"), node(BUNDLED, "database"));
  assert.match(r.out, /stays hidden, as the bundle ships it \(Settings → Features shows it\): database-explorer → database/);
  assert.doesNotMatch(r.out, /machine-stats → /);
  assertLoadable(h);
  // The person turned the widget on in Settings → Features: Herdr keeps that in layouts/.state, and it
  // is not ours to report. The file goes hidden while the package is gone, whatever the saved choice
  // says (Herdr still loads the layout); the block comes back as the bundle has it.
  mkdirSync(path.join(h.dir, "layouts", ".state"), { recursive: true });
  writeFileSync(path.join(h.dir, "layouts", ".state", "herdgate-mods.json"), JSON.stringify({ nodes: { "database": { hidden: false } } }));
  r = await cli(h, "remove", "database-explorer", "--no-check");
  assert.equal(r.code, 0, r.out);
  assert.equal(node(layoutOf(h), "database").hidden, true);
  assertLoadable(h);
  r = await cli(h, "install", "database-explorer", "--no-check");
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(node(layoutOf(h), "database"), node(BUNDLED, "database"));
  assert.doesNotMatch(r.out, /stays hidden/);
});

test("a home from an earlier release, with a package taken out by hand, is put right by the next command", async (t) => {
  const h = home(t);
  assert.equal((await cli(h, "install", "--no-check")).code, 0);
  // What the earlier release left: the bundled layout as it is, and a package taken out — Herdr set
  // the whole layout aside at its next start, and every other panel went with it.
  rmSync(path.join(h.dir, "mods", "back-and-forward"), { recursive: true });
  rmSync(path.join(h.dir, "mods", "spaces-sidebar"), { recursive: true });
  writeFileSync(layoutPath(h), BUNDLED_TEXT);
  writeShared(h, "main");
  assert.throws(() => assertLoadable(h), /spaces shows spaces-sidebar, which is not installed/);
  // Any command that touches the home brings the layout in line, and does not move the window.
  const r = await cli(h, "install", "go-to", "--no-check");
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /layout herdgate-mods: follows what is installed/);
  assert.match(r.out, /spaces-sidebar → sheet-side/);
  assert.match(r.out, /hidden, not installed: back-and-forward/);
  assertLoadable(h);
  assert.equal(json(readFileSync(path.join(h.dir, "shared.json"), "utf8")).layout, "main");
  assert.doesNotMatch((await cli(h, "remove", "go-to")).out, /layout herdgate-mods/, "in line already: nothing to say");
  // A copy that is not JSON any more is the bundle's again.
  writeFileSync(layoutPath(h), "{ not json");
  const fixed = await cli(h, "install", "go-to", "--no-check");
  assert.match(fixed.out, /layout herdgate-mods: back to the bundled layout/);
  assertLoadable(h);
});

test("a block a later release added comes where the bundle has it, and the one it retired goes, when that package is installed or updated", async (t) => {
  const h = home(t);
  assert.equal((await cli(h, "install", "--no-check")).code, 0);
  // What a home from the earlier release has: Herdgate Status's card under the sidebar's top, and
  // no block for its panel. The bundle has the panel block (`herdgate-workers`, last in the panel
  // stack but Jira's, which ships after it) and no card; the manifest names the card as retired.
  assert.equal(layoutNodes(BUNDLED).has("herdgate-side"), false);
  assert.equal(ctx0.retired["herdgate-side"], "herdgate-status");
  assert.equal((node(BUNDLED, "panel-body").children as Tree[]).at(-2)?.id, "herdgate-workers");
  const L = layoutOf(h);
  const body = node(L, "panel-body");
  body.children = (body.children as Tree[]).filter((c) => c.id !== "herdgate-workers");
  const sidebar = node(L, "sidebar");
  (sidebar.children as Tree[]).splice(1, 0, { id: "herdgate-side", type: "block", size: { px: 62 }, content: { mod: "herdgate-status", props: { role: "side" } } });
  node(L, "sidebar").mine = true;
  writeFileSync(layoutPath(h), JSON.stringify(L, null, 2) + "\n");
  assertLoadable(h);
  // Another package's command leaves both alone: the file is the person's.
  const other = await cli(h, "install", "go-to", "--no-check");
  assert.equal(other.code, 0, other.out);
  assert.doesNotMatch(other.out, /herdgate-workers|herdgate-side/);
  assert.ok(node(layoutOf(h), "herdgate-side"));
  assert.equal(layoutNodes(layoutOf(h)).has("herdgate-workers"), false);
  // Updating herdgate-status: the panel block is in the stack where the bundle has it, the card is gone, the rest stays.
  const dry = await cli(h, "update", "herdgate-status", "--no-check", "--dry-run");
  assert.match(dry.out, /would add to the layout: herdgate-status → herdgate-workers/);
  assert.match(dry.out, /would take out of the layout \(an earlier release's block, which nothing draws now\): herdgate-status → herdgate-side/);
  assert.ok(node(layoutOf(h), "herdgate-side"), "a dry run writes nothing");
  const r = await cli(h, "update", "herdgate-status", "--no-check");
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /add to the layout: herdgate-status → herdgate-workers/);
  assert.match(r.out, /take out of the layout \(an earlier release's block, which nothing draws now\): herdgate-status → herdgate-side/);
  const after = layoutOf(h);
  assert.equal(layoutNodes(after).has("herdgate-side"), false);
  assert.deepEqual(node(after, "herdgate-workers"), node(BUNDLED, "herdgate-workers"));
  assert.equal((node(after, "panel-body").children as Tree[]).at(-2)?.id, "herdgate-workers");
  assert.equal(node(after, "sidebar").mine, true);
  assertLoadable(h);
  assert.doesNotMatch((await cli(h, "update", "herdgate-status", "--no-check")).out, /herdgate-workers|herdgate-side/, "in line already: nothing to say");
  // A card the person made their own — another mod in it — is theirs: it stays.
  const mine = layoutOf(h);
  (node(mine, "sidebar").children as Tree[]).splice(1, 0, { id: "herdgate-side", type: "block", size: { px: 70 }, content: { mod: "agent-usage", props: { role: "side" } } });
  writeFileSync(layoutPath(h), JSON.stringify(mine, null, 2) + "\n");
  await cli(h, "update", "herdgate-status", "--no-check");
  assert.deepEqual(node(layoutOf(h), "herdgate-side"), { id: "herdgate-side", type: "block", size: { px: 70 }, content: { mod: "agent-usage", props: { role: "side" } } });
});

test("the person's edits to the layout stay under a named install or remove; update with no name brings the bundle back", async (t) => {
  const h = home(t);
  assert.equal((await cli(h, "install", "go-to", "git-panel", "--no-check")).code, 0);
  // A colour of their own on the sidebar, and a field of their own on the tab bar.
  const L = layoutOf(h);
  node(L, "sidebar").background = "#123456";
  node(L, "tabs").mine = true;
  writeFileSync(layoutPath(h), JSON.stringify(L, null, 2) + "\n");
  assert.equal((await cli(h, "install", "back-and-forward", "--no-check")).code, 0);
  assert.equal((await cli(h, "remove", "git-panel")).code, 0);
  const after = layoutOf(h);
  assert.equal(node(after, "sidebar").background, "#123456", "a named command edits only the blocks of its packages");
  assert.equal(node(after, "tabs").mine, true);
  assert.deepEqual(node(after, "changes").content, { mod: "changes", props: { bare: true } });
  assertLoadable(h);
  // With no names, update means "the bundle's layout again".
  const up = await cli(h, "update", "--no-check");
  assert.equal(up.code, 0, up.out);
  assert.match(up.out, /layout herdgate-mods: back to the bundled layout/);
  assert.equal(node(layoutOf(h), "sidebar").background, undefined);
  assert.equal(node(layoutOf(h), "tabs").mine, undefined);
  assertLoadable(h);
});

test("a layout that is created is shown when Herdr is on its default layout, and never otherwise", async (t) => {
  // On Herdr's default: the first package of the layout brings the layout, and the window goes to it.
  const a = liveHome(t);
  assert.equal((await cli(a, "install", "git-panel", "--no-check")).code, 0);
  assert.match(logOf(a), /do layout\.switch \{"name":"herdgate-mods"\}/);
  // Already there, or already shown: nothing to switch — switching to the same layout would start every mod over.
  const b = liveHome(t);
  await cli(b, "install", "git-panel", "--no-check");
  assert.equal(logOf(b).trim().split("\n").length, 1);
  assert.match((await cli(b, "install", "back-and-forward", "--no-check")).out, /put back in the layout: back-and-forward/);
  assert.equal(logOf(b).trim().split("\n").length, 1, "the layout is there already");
  // On a layout of the person's own: the layout is added, the window stays, and the note says how to switch.
  const c = liveHome(t);
  writeShared(c, "mine");
  const r = await cli(c, "install", "git-panel", "--no-check");
  assert.equal(r.code, 0, r.out);
  assert.equal(logOf(c), "", "no switch");
  assert.match(r.out, /layout herdgate-mods: installed; added; Herdr keeps showing mine, ctrl-shift-l switches/);
  assert.match((await cli(c, "list")).out, /layout: mine \(herdgate-mods is in the home; ctrl-shift-l shows it\)/);
  // Install with no name is the whole thing: it shows the layout whatever the window was on.
  const d = liveHome(t);
  writeShared(d, "mine");
  assert.equal((await cli(d, "install", "--no-check")).code, 0);
  assert.match(logOf(d), /do layout\.switch \{"name":"herdgate-mods"\}/);
  // update never switches.
  const e = liveHome(t);
  writeShared(e, "mine");
  await cli(e, "install", "git-panel", "--no-check");
  writeFileSync(path.join(e.dir, "mods", "git-panel", "main.js"), "// edited\n");
  assert.equal((await cli(e, "update", "--no-check")).code, 0);
  assert.equal(logOf(e), "", "update leaves the window alone");
  // App closed: shared.json is written only from the default layout.
  const f = home(t);
  writeShared(f, "mine");
  assert.equal((await cli(f, "install", "git-panel", "--no-check")).code, 0);
  assert.equal(json(readFileSync(path.join(f.dir, "shared.json"), "utf8")).layout, "mine");
  const g = home(t);
  writeShared(g, "main");
  await cli(g, "install", "quick-actions", "--no-check");
  assert.equal(json(readFileSync(path.join(g.dir, "shared.json"), "utf8")).layout, "herdgate-mods", "from Herdr's main");
});

test("a dry run says what the layout would do, and writes nothing", async (t) => {
  const h = home(t);
  const r = await cli(h, "install", "git-panel", "--dry-run");
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /layout herdgate-mods: installed; would be set as current in shared\.json/);
  assert.match(r.out, /would show Herdr's own where a package is not installed: .*file-explorer → files/);
  assert.deepEqual(readdirSync(h.dir).sort(), ["mods"]);
  assert.equal((await cli(h, "install", "--no-check")).code, 0);
  const before = readFileSync(layoutPath(h), "utf8");
  const d = await cli(h, "remove", "git-panel", "spaces-sidebar", "agent-usage", "pane-menu", "--dry-run");
  assert.equal(d.code, 0, d.out);
  assert.match(d.out, /layout herdgate-mods: would follow what is installed/);
  assert.match(d.out, /would show Herdr's own where a package is not installed: .*git-panel → changes/);
  assert.match(d.out, /would show Herdr's own where a package is not installed: .*spaces-sidebar → sheet-side/);
  assert.match(d.out, /would hide, not installed: agent-usage/);
  assert.match(d.out, /would leave the layout's toast, pane menu and link handling to Herdr's own, not installed: pane-menu/);
  assert.equal(readFileSync(layoutPath(h), "utf8"), before, "the layout is as it was");
  assertLoadable(h);
});

test("a layout Herdr will not apply is put back as it was, and the command fails", async (t) => {
  const h = pickyHome(t);
  assert.equal((await cli(h, "install", "git-panel", "--no-check")).code, 0);
  const before = readFileSync(layoutPath(h), "utf8");
  const r = await cli(h, "install", "back-and-forward", "--no-check");
  assert.equal(r.code, 1);
  assert.match(r.out, /Herdr did not apply layouts\/herdgate-mods\.json: layouts\/herdgate-mods\.json was not applied: back-and-forward: this Herdr has no status row; the file as it was is back/);
  assert.equal(readFileSync(layoutPath(h), "utf8"), before, "the layout is as it was");
  assert.ok(existsSync(path.join(h.dir, "mods", "back-and-forward", "main.js")), "the package itself stays installed");
  // A first layout that is not applied goes away again, as if it had never been written.
  const f = pickyHome(t);
  const first = await cli(f, "install", "back-and-forward", "--no-check");
  assert.equal(first.code, 1);
  assert.equal(existsSync(layoutPath(f)), false);
});

test("what stands in for a package is what the home's own main layout shows, once Herdr has written it", async (t) => {
  const h = home(t);
  // Herdr writes layouts/main.json when it starts. A later Herdr may show something else at a node.
  mkdirSync(path.join(h.dir, "layouts"));
  writeFileSync(path.join(h.dir, "layouts", "main.json"), JSON.stringify({ id: "root", type: "row", children: [{ id: "spaces", type: "block", content: { mod: "sheet-side", props: { dense: true } } }] }));
  assert.equal((await cli(h, "install", "git-panel", "--no-check")).code, 0);
  const L = layoutOf(h);
  assert.deepEqual(node(L, "spaces").content, { mod: "sheet-side", props: { dense: true } }, "main's node at the same id");
  assert.equal(node(L, "files").hidden, true, "main has nothing at that node: hidden, not the manifest's guess");
  assertLoadable(h);
});

test("modReferences finds every place a node names a mod; the layout's link handlers follow what is installed and keep the person's own", async (t) => {
  assert.deepEqual(modReferences(node(BUNDLED, "main")).map((r) => [r.key, r.mod, r.own]), [["content.pane.header.content", "sheet-pane", false]]);
  assert.deepEqual(modReferences(node(BUNDLED, "spaces")).map((r) => [r.key, r.mod, r.own]), [["content", "spaces-sidebar", true]]);
  const named = new Set([...layoutNodes(BUNDLED).values()].flatMap(({ node: n }) => modReferences(n).map((r) => r.mod)));
  const every = layoutMods(ctx0.layoutFile);
  for (const mod of ["editor-links", "pane-menu"]) { assert.ok(every.has(mod) && !named.has(mod), `${mod} is named by the root, not by a node`); every.delete(mod); }
  assert.deepEqual(named, every, "and layoutMods finds the same mods in the nodes");
  const h = home(t);
  await cli(h, "install", "--no-check");
  const L = layoutOf(h);
  L.link_handlers = ["mine", "editor-links"];
  writeFileSync(layoutPath(h), JSON.stringify(L));
  await cli(h, "remove", "file-editor");
  assert.deepEqual(layoutOf(h).link_handlers, ["mine"], "the handler of a package that is gone goes; the person's own stays");
  assert.match((await cli(h, "install", "file-editor", "--no-check")).out, /give the layout's toast, pane menu and links back to: file-editor/);
  assert.deepEqual(layoutOf(h).link_handlers, ["editor-links", "mine"]);
  assertLoadable(h);
});

test("the npm package ships the mods and the manifest", () => {
  const pkg = json(readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const files: string[] = pkg.files;
  assert.ok(files.includes("mods.manifest.json"));
  assert.ok(files.includes("herdapp/packages/*/mods/**"));
  assert.ok(files.includes("herdapp/layouts/*.json"));
  assert.ok(files.includes("!herdapp/packages/*/mods/**/*.test.mjs"), "tests stay out of the tarball");
});

test("JSON install and update perform the same checks, with one parseable report even on failure", async (t) => {
  const h = home(t);
  const first = await cli(h, "install", "file-editor", "agent-usage", "--json");
  assert.equal(first.code, 1);
  assert.equal(first.err, "");
  const report = json(first.out);
  assert.equal(report.herdr, "0.1.16");
  assert.deepEqual(report.check.map(({ id, result }: { id: string; result: string }) => [id, result]), [
    ["agent-usage", "fail"], ["editor-links", "skip"], ["file-editor", "ok"],
  ]);
  assert.equal(report.check[0].herdr, "0.1.21");
  assert.deepEqual(report.check[0].reasons, ["Could not find export 'layoutOptions' in module 'herdr'"]);
  const dir = path.join(h.dir, "mods", "agent-usage");
  assert.ok(existsSync(path.join(dir, "main.js")));
  assert.ok(!existsSync(path.join(dir, "gpui-kit.d.ts")));
  writeFileSync(path.join(dir, "main.js"), "// changed");
  const up = await cli(h, "update", "--json");
  assert.equal(up.code, 1);
  assert.deepEqual(json(up.out).check, [report.check[0]]);
  assert.deepEqual(json((await cli(h, "--json")).out), json((await cli(h, "list", "--json")).out));
});

test("dry run previews bindings; --no-check skips loading; --app-home reaches the checker", async (t) => {
  const h = makeHome(t, `#!/bin/sh
case "$1" in
  --version) echo development; exit 0 ;;
  check) echo "$HERDR_APP_HOME" >> "$HERDR_TEST_LOG"; exit 0 ;;
  *) exit 2 ;;
esac`);
  const other = path.join(h.user, "another home");
  const args = ["go-to", "--json", "--app-home", other];
  const dry = json((await cli(h, "install", ...args, "--dry-run")).out);
  assert.deepEqual(dry.check, []);
  assert.ok(dry.keys.added > 0);
  assert.ok(!existsSync(other));
  const installed = json((await cli(h, "install", ...args, "--no-check")).out);
  assert.deepEqual(installed.keys, dry.keys);
  assert.deepEqual(installed.check, []);
  assert.equal(logOf(h), "");
  const checked = await cli(h, "update", ...args);
  assert.equal(checked.code, 0);
  assert.equal(json(checked.out).check[0].result, "ok");
  assert.equal(logOf(h).trim(), other);
});

test("checker diagnostics preserve separate streams and explain silent failure or missing executable", async (t) => {
  const h = makeHome(t, `#!/bin/sh
case "$1" in
  --version) echo 'herdr-app 0.1.21' >&2; exit 0 ;;
  check) case "$2" in */go-to) printf 'one'; printf 'two' >&2 ;; esac; exit 7 ;;
  *) exit 2 ;;
esac`);
  const r = await cli(h, "install", "go-to", "go-to-file", "--json");
  assert.equal(r.code, 1);
  const report = json(r.out);
  assert.equal(report.herdr, "0.1.21");
  assert.deepEqual(report.check[0].reasons, ["one", "two"]);
  assert.deepEqual(report.check[1].reasons, ["herdr-app check exited with code 7"]);
  h.env.PATH = h.user;
  const missing = await cli(h, "update", "go-to", "--json");
  assert.equal(missing.code, 1);
  assert.equal(json(missing.out).check[0].missing, true);
  assert.match((await cli(h, "update", "go-to")).out, /Files remain installed\. Add herdr-app to PATH/);
});
