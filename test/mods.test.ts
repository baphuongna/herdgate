import assert from "node:assert/strict";
import { execFile as launch } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import test, { type TestContext } from "node:test";
import * as util from "node:util";
import { applySession, cmpVersion, createSession, discover, layoutMods, mergeKeys, pickerRows, press, renderSession, resolveNames, shipped } from "../bin/mods.mjs";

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

interface Home { dir: string; env: NodeJS.ProcessEnv; log?: string }

function makeHome(t: TestContext, script: string): Home {
  const dir = mkdtempSync(path.join(os.tmpdir(), "hg-mods-home "));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  // The Herdr home and the fake herdr-app live in one temp tree: <dir>/home and <dir>/bin.
  mkdirSync(path.join(dir, "home", "mods"), { recursive: true });
  mkdirSync(path.join(dir, "bin"));
  const fake = path.join(dir, "bin", "herdr-app");
  writeFileSync(fake, script);
  chmodSync(fake, 0o755);
  const log = path.join(dir, "herdr.log");
  const env: NodeJS.ProcessEnv = { ...process.env, HERDR_APP_HOME: path.join(dir, "home"), HERDR_TEST_LOG: log, PATH: `${path.join(dir, "bin")}${path.delimiter}${process.env.PATH}` };
  return { dir: path.join(dir, "home"), env, log };
}

const home = (t: TestContext) => makeHome(t, FAKE_HERDR);
const liveHome = (t: TestContext) => makeHome(t, FAKE_HERDR_LIVE);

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
  // Every mod the layout names ships, so install can bring all of them.
  for (const id of layoutMods(ctx.layoutFile)) assert.ok(ids.includes(id), `layout mod ${id} is bundled`);
  const links = modOf(ctx, "editor-links");
  assert.equal(links.hasMain, false);
  assert.match(links.where, /link handler/);
  assert.match(modOf(ctx, "toast-names").where, /toast/);
  assert.match(modOf(ctx, "git-panel").where, /layout/);
  assert.match(modOf(ctx, "go-to").where, /palette/);
  assert.equal(modOf(ctx, "git-panel").herdr, "0.1.16");
  assert.equal(modOf(ctx, "side-names").herdr, "0.1.21");
  assert.equal(modOf(ctx, "hide-names").herdr, "0.1.16");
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
  assert.deepEqual(resolveNames(["git-panel", "tabs-names", "all"], ctx), ctx.packages);
  assert.deepEqual(resolveNames(["pane-names"], ctx), ["hide-names"]);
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

test("install copies the shipped files, merges keys, checks the result and brings the layout", async (t) => {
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
  assert.equal(existsSync(path.join(h.dir, "layouts", "herdgate-mods.json")), false, "a non-layout mod installs no layout");
  // git-panel is a layout mod, so the layout and every mod it names came too.
  const withLayout = await cli(h, "install", "git-panel", "--no-check");
  assert.equal(withLayout.code, 0, withLayout.out + withLayout.err);
  assert.match(withLayout.out, /Installing into .* — 14 packages \(layout adds 13:/);
  assert.match(withLayout.out, /layout herdgate-mods → .*herdgate-mods\.json \(installed\); set as current in shared\.json/);
  const ctx = discover();
  for (const id of layoutMods(ctx.layoutFile)) assert.ok(existsSync(path.join(h.dir, "mods", id, "mod.json")), `${id} installed`);
  assert.equal(existsSync(path.join(h.dir, "mods", "herdgate-settings")), false, "a package outside the layout stays out");
  assert.equal(readFileSync(path.join(h.dir, "layouts", "herdgate-mods.json"), "utf8"), readFileSync(ctx.layoutFile, "utf8"));
  assert.equal(json(readFileSync(path.join(h.dir, "shared.json"), "utf8")).layout, "herdgate-mods", "app closed: shared.json is set");
  // The check dropped its stubs into the folder: they are gone again.
  assert.ok(!existsSync(path.join(dest, "gpui-kit.d.ts")) && !existsSync(path.join(dest, "jsconfig.json")));
  // Again: nothing to copy, nothing duplicated, no second backup.
  const again = await cli(h, "install", "go-to", "git-panel", "--no-check");
  assert.equal(again.code, 0, again.out);
  assert.match(again.out, /go-to \(already current\)/);
  assert.match(again.out, /git-panel \(already current\)/);
  assert.match(again.out, /keys\.json: 0 bindings added, 1 of yours kept.*\(nothing to change\)/);
  assert.deepEqual(readdirSync(h.dir).filter((f) => f.startsWith("keys.json")), ["keys.json", "keys.json.bak-herdgate"]);
  // A copy changed by hand is reported, and replaced with the newest bundled copy.
  writeFileSync(path.join(dest, "main.js"), "// edited\n");
  assert.equal(json((await cli(h, "list", "--json")).out).mods.find((m: { id: string }) => m.id === "go-to").status, "differs");
  assert.match((await cli(h, "install", "go-to", "--no-check")).out, /go-to \(replacing a changed copy\)/);
  assert.equal(readFileSync(path.join(dest, "main.js"), "utf8").includes("edited"), false);
});

test("install with no name installs every package, shows the layout live and never asks to restart", async (t) => {
  const h = liveHome(t);
  const r = await cli(h, "install");
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /Installing into .* — 18 packages/);
  assert.match(r.out, /layout herdgate-mods → .*; shown in Herdr now/);
  assert.doesNotMatch(r.out, /restart/i);
  assert.match(readFileSync(h.log!, "utf8"), /do layout\.switch \{"name":"herdgate-mods"\}/, "the running app switches to the layout at once");
  const ctx = discover();
  for (const m of ctx.mods) assert.ok(existsSync(path.join(h.dir, "mods", m.id, "mod.json")), `${m.id} installed`);
  assert.ok(existsSync(path.join(h.dir, "layouts", "herdgate-mods.json")));
  // update in a live app also refreshes the layout in place.
  writeFileSync(path.join(h.dir, "mods", "go-to", "main.js"), "// edited\n");
  const up = await cli(h, "update", "--no-check");
  assert.equal(up.code, 0, up.out + up.err);
  assert.match(up.out, /go-to \(replacing a changed copy\)/);
  assert.match(up.out, /shown in Herdr now/);
  assert.equal(readFileSync(h.log!, "utf8").trim().split("\n").length, 2, "layout.switch ran again on update");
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

test("update replaces installed copies with the newest bundled copy and keeps the layout current", async (t) => {
  const h = home(t);
  const none = await cli(h, "update");
  assert.equal(none.code, 0, none.out + none.err);
  assert.match(none.out, /Every installed package is current/);
  assert.deepEqual(readdirSync(path.join(h.dir, "mods")), [], "update installs nothing on an empty home");
  assert.equal((await cli(h, "install", "go-to", "git-panel", "--no-check")).code, 0);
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
  assert.match(r.out, /layout herdgate-mods → .*; set as current in shared\.json/);
  const ctx = discover();
  assert.equal(readFileSync(path.join(h.dir, "mods", "go-to", "main.js"), "utf8"), readFileSync(modOf(ctx, "go-to").dir + "/main.js", "utf8"));
  const listed = json((await cli(h, "list", "--json")).out);
  const gp = listed.mods.find((m: { id: string }) => m.id === "git-panel");
  assert.deepEqual([gp.status, gp.installedVersion, gp.version, gp.outdated], ["same", PKG_VERSION, PKG_VERSION, false]);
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

test("remove removes packages and the layout, and keeps Herdr's own mods", async (t) => {
  const h = home(t);
  mkdirSync(path.join(h.dir, "mods", "mine"));
  writeFileSync(path.join(h.dir, "mods", "mine", "main.js"), "");
  // Herdr's own `go-to`: the same name, listed in installed.json.
  writeFileSync(path.join(h.dir, "installed.json"), JSON.stringify({ "go-to": { "main.js": "x" } }));
  assert.equal((await cli(h, "install", "--no-check")).code, 0);
  const dry = await cli(h, "remove", "git-panel", "--dry-run");
  assert.match(dry.out, /git-panel: would remove/);
  assert.ok(existsSync(path.join(h.dir, "mods", "git-panel")));
  const r = await cli(h, "remove", "git-panel", "go-to", "hide-names");
  assert.equal(r.code, 0);
  assert.match(r.out, /git-panel: removed/);
  assert.match(r.out, /go-to: kept — Herdr's own/);
  for (const id of ["git-panel", "hide-names", "pane-names", "side-names", "tabs-names", "toast-names"]) assert.equal(existsSync(path.join(h.dir, "mods", id)), false, id);
  assert.ok(existsSync(path.join(h.dir, "mods", "go-to")) && existsSync(path.join(h.dir, "mods", "mine")));
  assert.match(r.out, /layout herdgate-mods loses git-panel, hide-names, pane-names/);
  assert.match((await cli(h, "remove", "git-panel")).out, /git-panel: not installed/);
  // No names: remove every package this command installed and its layout, never Herdr's own.
  const all = await cli(h, "remove", "--json");
  assert.equal(all.code, 0, all.out + all.err);
  const report = json(all.out);
  assert.ok(report.kept.includes("go-to"));
  assert.equal(report.layout, "herdgate-mods");
  assert.ok(existsSync(path.join(h.dir, "mods", "go-to")), "Herdr's own go-to stays");
  assert.ok(existsSync(path.join(h.dir, "mods", "mine")), "another mod stays");
  assert.equal(existsSync(path.join(h.dir, "layouts", "herdgate-mods.json")), false);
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

test("the live list: keys mark install, update and remove; ↵ applies them", async (t) => {
  const h = home(t);
  // These calls run in this process: the fake herdr-app must be on its PATH too.
  const realPath = process.env.PATH;
  process.env.PATH = h.env.PATH;
  t.after(() => { process.env.PATH = realPath; });
  const ctx = discover();
  const s = createSession(ctx, h.dir);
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
  // Install go-to (not a layout mod): copied, keys merged, checked, rows refreshed; no layout.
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
  assert.equal(existsSync(path.join(h.dir, "layouts", "herdgate-mods.json")), false, "a non-layout mod installs no layout");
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
  // Install git-panel: the layout and every mod it names come too, and the layout becomes current.
  goTo("git-panel");
  press(s, { name: "i" });
  assert.equal(s.marks.get("git-panel"), "install");
  await applySession(s, ctx);
  for (const id of layoutMods(ctx.layoutFile)) assert.ok(existsSync(path.join(h.dir, "mods", id, "mod.json")), `${id} came with the layout`);
  assert.ok(existsSync(path.join(h.dir, "layouts", "herdgate-mods.json")));
  assert.match(s.notes.join("\n"), /for the layout herdgate-mods: agent-usage, back-and-forward/);
  assert.match(s.notes.join("\n"), /layout herdgate-mods: installed; set as current in shared\.json/);
  assert.equal(json(readFileSync(path.join(h.dir, "shared.json"), "utf8")).layout, "herdgate-mods");
  assert.match(s.notes.join("\n"), /check on herdr-app 0\.1\.16: \d+ of \d+ load/);
  assert.match(s.notes.join("\n"), /FAIL agent-usage \(needs Herdr 0\.1\.21\)/);
  assert.equal(s.checks.get("agent-usage")!.result, "fail");
  assert.equal(s.checks.get("git-panel")!.result, "ok");
  // A changed copy shows a new version; space marks it as update, and applying replaces it.
  writeFileSync(path.join(h.dir, "mods", "git-panel", "main.js"), "// old\n");
  const s2 = createSession(ctx, h.dir);
  const gpRow = s2.rows.find((x) => x.name === "git-panel")!;
  assert.deepEqual([gpRow.installed, gpRow.outdated, gpRow.newVersion, gpRow.installedVersion], ["yes", true, true, PKG_VERSION]);
  s2.cursor = s2.rows.findIndex((x) => x.name === "git-panel");
  press(s2, { name: "space" });
  assert.equal(s2.marks.get("git-panel"), "update");
  await applySession(s2, ctx, false, true);
  assert.match(s2.notes.join("\n"), /installed git-panel\n/);
  assert.match(s2.notes.join("\n"), /layout herdgate-mods: already installed; set as current in shared\.json/);
  assert.equal(s2.rows.find((x) => x.name === "git-panel")!.outdated, false);
  // `u` on an installed row marks update; `r` marks remove.
  press(s2, { name: "u" });
  assert.equal(s2.marks.get("git-panel"), "update");
  press(s2, { name: "r" });
  assert.equal(s2.marks.get("git-panel"), "remove");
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
  const s = createSession(ctx, h.dir);
  s.cursor = s.rows.findIndex((r) => r.name === "git-panel");
  press(s, { name: "i" });
  const frames: { finished: number; total: number; row: string; label: string; text: string; colored: string }[] = [];
  const res = await applySession(s, ctx, false, false, (p: { finished: number; total: number; current: { row: string; label?: string } | null }) => {
    if (!p.current) return;
    frames.push({ finished: p.finished, total: p.total, row: p.current.row, label: p.current.label ?? "", text: renderSession(s, ctx, "0.23.2", { width: 130 }), colored: renderSession(s, ctx, "0.23.2", { color: true, width: 130 }) });
  });
  assert.ok(frames.length >= 4, `every step draws: ${frames.length}`);
  // A frame taken while a package is being copied: the row it is on says what is happening to it.
  const mid = frames.find((f) => f.finished >= 1 && !/^(check:|layout:|keys$)/.test(f.row))!;
  assert.ok(mid, "the copy steps draw too");
  // The bar counts the whole apply: the marked package, the layout, the keys, every check.
  assert.ok(mid.total >= 4, `the plan is the whole work: ${mid.total}`);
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
});

test("the live list draws every package, the mods under the cursor, the notes and the keys", (t) => {
  const h = home(t);
  const ctx = discover();
  const s = createSession(ctx, h.dir);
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
  s.cursor = ctx.packages.indexOf("hide-names");
  s.marks.set("hide-names", "install");
  s.checks.set("hide-names", { result: "ok", reasons: [] });
  s.checks.set("pane-names", { result: "fail", reasons: ["bad"] });
  s.notes = ["installed go-to"];
  s.steps = new Map([
    ["git-panel", { row: "git-panel", what: "install", detail: "git-panel", state: "running", label: "install git-panel" }],
    ["go-to", { row: "go-to", what: "install", detail: "go-to", state: "done" }],
    ["quick-actions", { row: "quick-actions", what: "install", detail: "quick-actions", state: "pending" }],
  ]);
  s.progress = { steps: s.steps, total: 4, finished: 1, current: s.steps.get("git-panel")! };
  const plain = renderSession(s, ctx, "0.18.0", { width: 130 });
  assert.match(plain, new RegExp(`hide-names +${PV} +- +not installed +layout\\+palette +0\\.1\\.16 +ok`), "a mod that loaded says ok");
  assert.match(plain, new RegExp(`pane-names +${PV} +- +not installed +layout .*0\\.1\\.16 +FAIL`), "a mod that failed says FAIL");
  assert.match(plain, /bad/, "and its reason");
  assert.match(plain, /progress ▰{6}▱{18} 1\/4 25% +▸ install git-panel/, "progress while the apply runs");
  assert.match(plain, /next: install quick-actions/, "what is still to come");
  const colored = renderSession(s, ctx, "0.18.0", { color: true, width: 130 });
  assert.ok(colored.includes("\x1b[7m"), "the cursor row is reversed");
  assert.match(colored, /\x1b\[32minstall +\x1b\[39m/, "a mark is green, padded before the color so the columns line up");
  for (const id of ["hide-names", "pane-names", "side-names", "tabs-names", "toast-names"]) assert.ok(colored.includes(id), id);
  assert.match(colored, /installed go-to/);
  assert.match(colored, /docs: herdapp\/docs\/hide-names\.md/, "the page of the row under the cursor");
  assert.doesNotMatch(colored, /herdgate mods docs/, "no command that no longer exists");
  assert.match(colored, /\x1b\[31m\s+bad\x1b\[39m/, "the reason is red");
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

test("the npm package ships the mods and the manifest", () => {
  const pkg = json(readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const files: string[] = pkg.files;
  assert.ok(files.includes("mods.manifest.json"));
  assert.ok(files.includes("herdapp/packages/*/mods/**"));
  assert.ok(files.includes("herdapp/layouts/*.json"));
  assert.ok(files.includes("!herdapp/packages/*/mods/**/*.test.mjs"), "tests stay out of the tarball");
});
