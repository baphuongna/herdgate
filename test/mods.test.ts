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

interface Home { dir: string; env: NodeJS.ProcessEnv }

function home(t: TestContext): Home {
  const dir = mkdtempSync(path.join(os.tmpdir(), "hg-mods-home "));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  // The Herdr home and the fake herdr-app live in one temp tree: <dir>/home and <dir>/bin.
  mkdirSync(path.join(dir, "home", "mods"), { recursive: true });
  mkdirSync(path.join(dir, "bin"));
  const fake = path.join(dir, "bin", "herdr-app");
  writeFileSync(fake, FAKE_HERDR);
  chmodSync(fake, 0o755);
  const env: NodeJS.ProcessEnv = { ...process.env, HERDR_APP_HOME: path.join(dir, "home"), PATH: `${path.join(dir, "bin")}${path.delimiter}${process.env.PATH}` };
  return { dir: path.join(dir, "home"), env };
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

test("the bundled tree and the manifest agree", () => {
  const ctx = discover();
  assert.ok(ctx.packages.length >= 17, `packages: ${ctx.packages.length}`);
  assert.equal(ctx.layoutName, "herdr-powertools");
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
  for (const m of ctx.mods) assert.ok(ctx.manifest.packages.some((p: { name: string; mods: ({ id: string } | string)[] }) => p.name === m.package && p.mods.some((x) => (typeof x === "string" ? x : x.id) === m.id)), `${m.id} is in the manifest`);
  // Every mod the layout names ships, so `install --layout` can bring all of them.
  for (const id of layoutMods(ctx.layoutFile)) assert.ok(ids.includes(id), `layout mod ${id} is bundled`);
  const links = ctx.mods.find((m) => m.id === "editor-links")!;
  assert.equal(links.hasMain, false);
  assert.match(links.where, /link handler/);
  assert.match(ctx.mods.find((m) => m.id === "toast-names")!.where, /toast/);
  assert.match(ctx.mods.find((m) => m.id === "git-panel")!.where, /layout/);
  assert.match(ctx.mods.find((m) => m.id === "go-to")!.where, /palette/);
  assert.equal(ctx.mods.find((m) => m.id === "git-panel")!.herdr, "0.1.16");
  assert.equal(ctx.mods.find((m) => m.id === "side-names")!.herdr, "0.1.21");
  assert.equal(ctx.mods.find((m) => m.id === "hide-names")!.herdr, "0.1.16");
  // Every package names its feature page, and the page is in the tree (it ships with the package).
  for (const p of ctx.manifest.packages) {
    assert.ok(p.docs, `${p.name} has docs`);
    assert.ok(existsSync(path.join(ROOT, "herdapp", p.docs)), `${p.docs} exists`);
    assert.equal(ctx.docs.get(p.name)!.url, `${ctx.manifest.docsUrl}${ctx.manifest.ref}/${p.docs}`);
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

test("list and installed read the Herdr home without touching it", async (t) => {
  const h = home(t);
  const before = readdirSync(h.dir);
  const empty = json((await cli(h, "list", "--json")).out);
  assert.equal(empty.herdr, "0.1.16");
  assert.ok(empty.mods.every((m: { status: string }) => m.status === "missing"));
  const none = json((await cli(h, "installed", "--json")).out);
  assert.deepEqual(none.mods, []);
  assert.match((await cli(h, "installed")).out, /no mods in this home/);
  // A mod Herdr installed, a mod from elsewhere, and one of ours.
  mkdirSync(path.join(h.dir, "mods", "files"));
  writeFileSync(path.join(h.dir, "mods", "files", "mod.json"), JSON.stringify({ title: "Files" }));
  mkdirSync(path.join(h.dir, "mods", "mine"));
  writeFileSync(path.join(h.dir, "mods", "mine", "main.js"), "export default class {}\n");
  writeFileSync(path.join(h.dir, "installed.json"), JSON.stringify({ files: { "main.js": "abc" }, "layout:main": { json: "d" } }));
  assert.equal((await cli(h, "install", "go-to", "--no-check")).code, 0);
  const rows = json((await cli(h, "installed", "--json")).out).mods as { id: string; origin: string; status: string | null; title: string }[];
  assert.deepEqual(rows.map((r) => [r.id, r.origin, r.status]), [["files", "herdr", null], ["go-to", "herdgate", "same"], ["mine", "other", null]]);
  // The picker counts per package: none, some (a mod of the package removed by hand), all.
  const ctx = discover();
  const row = (name: string) => pickerRows(ctx, h.dir).find((r) => r.name === name)!;
  assert.deepEqual(pickerRows(ctx, h.dir).map((r) => r.name), ctx.packages, "one row per package, in the picker's order");
  assert.equal(row("go-to").installed, "yes");
  assert.equal(row("hide-names").installed, "-");
  assert.equal((await cli(h, "install", "hide-names", "--no-check")).code, 0, "a mod name means its package");
  assert.equal(row("hide-names").installed, "yes");
  rmSync(path.join(h.dir, "mods", "tabs-names"), { recursive: true });
  assert.equal(row("hide-names").installed, "partly");
  assert.match((await cli(h, "list")).out, /go-to +palette\+overlay +0\.1\.16 +installed/);
  assert.match((await cli(h, "list")).out, /agent-usage +layout\+palette\+overlay +0\.1\.21 ! +not installed/);
  assert.deepEqual(readdirSync(h.dir).filter((d) => d !== "mods"), before.filter((d) => d !== "mods").concat(["installed.json"]));
});

test("install copies the shipped files, merges keys and checks the result", async (t) => {
  const h = home(t);
  // A keys.json of the user's own, with one binding that collides with go-to's.
  writeFileSync(path.join(h.dir, "keys.json"), JSON.stringify({ global: { "cmd-p": "mine.open" }, terminal: { "cmd-c": "terminal.copy" } }, null, 2));
  const first = await cli(h, "install", "go-to", "git-panel", "--keys");
  assert.equal(first.code, 0, first.out + first.err);
  assert.match(first.out, /Installing into .* — 2 packages/);
  assert.match(first.out, /keys\.json: \d+ bindings added, 1 of yours kept \(cmd-p in "global": yours is mine\.open\)/);
  assert.match(first.out, /check on herdr-app 0\.1\.16: 2 of 2 load/);
  const dest = path.join(h.dir, "mods", "go-to");
  const files = readdirSync(dest).sort();
  assert.ok(files.includes("main.js") && files.includes("mod.json"), files.join(" "));
  assert.ok(!files.some((f) => f.endsWith(".test.mjs") || f.endsWith(".d.ts") || f === "jsconfig.json"), "no tests or editor stubs");
  const keys = json(readFileSync(path.join(h.dir, "keys.json"), "utf8"));
  assert.equal(keys.global["cmd-p"], "mine.open", "the user's binding stays");
  assert.equal(keys["mod:go-to > Input"].up, "go-to.up");
  assert.equal(keys.terminal["cmd-c"], "terminal.copy");
  const backup = json(readFileSync(path.join(h.dir, "keys.json.bak-powertools"), "utf8"));
  assert.deepEqual(Object.keys(backup), ["global", "terminal"]);
  assert.equal(json((await cli(h, "list", "--json")).out).mods.find((m: { id: string }) => m.id === "go-to").status, "same");
  // The check dropped its stubs into the folder: they are gone again.
  assert.ok(!existsSync(path.join(dest, "gpui-kit.d.ts")) && !existsSync(path.join(dest, "jsconfig.json")));
  // Again: nothing to do, nothing duplicated, no second backup.
  const again = await cli(h, "install", "go-to", "git-panel", "--keys");
  assert.equal(again.code, 0, again.out);
  assert.match(again.out, /git-panel \(already current\)/);
  assert.match(again.out, /keys\.json: 0 bindings added, 1 of yours kept.*\(nothing to change\)/);
  assert.deepEqual(readdirSync(h.dir).filter((f) => f.startsWith("keys.json")), ["keys.json", "keys.json.bak-powertools"]);
  // A copy changed by hand is reported, and replaced.
  writeFileSync(path.join(dest, "main.js"), "// edited\n");
  assert.equal(json((await cli(h, "list", "--json")).out).mods.find((m: { id: string }) => m.id === "go-to").status, "differs");
  assert.match((await cli(h, "install", "go-to", "--no-check")).out, /go-to \(replacing a changed copy\)/);
  assert.equal(readFileSync(path.join(dest, "main.js"), "utf8").includes("edited"), false);
});

test("a mod that does not load on this Herdr is installed and reported with exit 1", async (t) => {
  const h = home(t);
  const r = await cli(h, "install", "agent-usage");
  assert.equal(r.code, 1);
  assert.match(r.out, /FAIL agent-usage \(needs Herdr 0\.1\.21\): Could not find export 'layoutOptions' in module 'herdr'/);
  assert.ok(existsSync(path.join(h.dir, "mods", "agent-usage", "main.js")), "installed all the same: the files are inert until Herdr can load them");
  assert.equal((await cli(h, "install", "agent-usage", "--no-check")).code, 0);
  const check = await cli(h, "check", "agent-usage", "--json");
  assert.equal(check.code, 1);
  assert.equal(json(check.out).results[0].result, "fail");
  const plain = await cli(h, "check", "go-to");
  assert.equal(plain.code, 0, "absent: nothing to load, no failure");
  assert.match(plain.out, /\[1\/1\] — go-to \(not installed\)/, "the check says which mod it is on as it goes");
});

test("--layout brings the layout and every mod it names; --switch makes it current", async (t) => {
  const h = home(t);
  const r = await cli(h, "install", "agent-usage", "--layout", "--switch", "--no-check");
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /--layout adds 12 for its blocks: back-and-forward, database-explorer/);
  const ctx = discover();
  for (const id of layoutMods(ctx.layoutFile)) assert.ok(existsSync(path.join(h.dir, "mods", id, "mod.json")), `${id} installed`);
  assert.equal(existsSync(path.join(h.dir, "mods", "powertools-settings")), false, "a mod the layout does not name stays out");
  const layout = path.join(h.dir, "layouts", "herdr-powertools.json");
  assert.equal(readFileSync(layout, "utf8"), readFileSync(ctx.layoutFile, "utf8"));
  assert.equal(json(readFileSync(path.join(h.dir, "shared.json"), "utf8")).layout, "herdr-powertools", "app closed: shared.json");
  assert.match(r.out, /now current \(set in shared\.json; takes effect at the next start\)/);
  const alone = json((await cli(h, "layout", "--json")).out);
  assert.deepEqual([alone.layout.state, alone.layout.active, alone.missingMods], ["same", null, []]);
  // The layout alone reports what it still needs.
  rmSync(path.join(h.dir, "mods", "git-panel"), { recursive: true });
  assert.deepEqual(json((await cli(h, "layout", "--json")).out).missingMods, ["git-panel"]);
  // --switch without --layout works once the layout is there, and refuses before.
  const h2 = home(t);
  assert.match((await cli(h2, "install", "go-to", "--switch", "--no-check")).err, /--switch needs --layout, or the layout already installed/);
  assert.equal((await cli(h2, "layout", "--switch")).code, 0);
});

test("uninstall removes what this command installed and nothing else", async (t) => {
  const h = home(t);
  mkdirSync(path.join(h.dir, "mods", "mine"));
  writeFileSync(path.join(h.dir, "mods", "mine", "main.js"), "");
  // Herdr's own `go-to`: the same name, listed in installed.json.
  writeFileSync(path.join(h.dir, "installed.json"), JSON.stringify({ "go-to": { "main.js": "x" } }));
  assert.equal((await cli(h, "install", "--all", "--layout", "--no-check")).code, 0);
  const dry = await cli(h, "uninstall", "git-panel", "--dry-run");
  assert.match(dry.out, /git-panel: would remove/);
  assert.ok(existsSync(path.join(h.dir, "mods", "git-panel")));
  const r = await cli(h, "uninstall", "git-panel", "go-to", "hide-names");
  assert.equal(r.code, 0);
  assert.match(r.out, /git-panel: removed/);
  assert.match(r.out, /go-to: kept — Herdr's own/);
  for (const id of ["git-panel", "hide-names", "pane-names", "side-names", "tabs-names", "toast-names"]) assert.equal(existsSync(path.join(h.dir, "mods", id)), false, id);
  assert.ok(existsSync(path.join(h.dir, "mods", "go-to")) && existsSync(path.join(h.dir, "mods", "mine")));
  assert.match(r.out, /layout herdr-powertools loses git-panel, hide-names, pane-names/);
  assert.match((await cli(h, "uninstall", "git-panel")).out, /git-panel: not installed/);
  assert.match((await cli(h, "uninstall")).err, /usage: herdgate mods uninstall/);
});

test("dry-run changes nothing", async (t) => {
  const h = home(t);
  const r = await cli(h, "install", "--all", "--layout", "--keys", "--dry-run");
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
  assert.ok(existsSync(path.join(dir, "home", "keys.json.bak-powertools")), "the first change keeps the file as it was");
  const again = mergeKeys(path.join(dir, "home"), [a, b], false);
  assert.equal(again.changed, false);
});

test("the live list: keys mark rows, ↵ applies them", async (t) => {
  const h = home(t);
  // These calls run in this process: the fake herdr-app must be on its PATH too.
  const realPath = process.env.PATH;
  process.env.PATH = h.env.PATH;
  t.after(() => { process.env.PATH = realPath; });
  const ctx = discover();
  const s = createSession(ctx, h.dir);
  assert.equal(s.rows.length, ctx.packages.length);
  assert.ok(s.rows.every((r) => r.installed === "-"));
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
  press(s, { name: "end" });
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
  // Mark git-panel, apply: copied, keys of what the home holds merged, checked, rows refreshed.
  goTo("git-panel");
  press(s, { name: "space" });
  const steps: string[] = [];
  const r = await applySession(s, ctx, false, false, (m) => steps.push(m));
  assert.deepEqual([r.changed, r.fails.length], [true, 0]);
  assert.ok(steps.some((m) => /copying git-panel \(1 of 1\)/.test(m)), `progress says what is copied: ${steps.join(" | ")}`);
  assert.ok(steps.some((m) => /checking git-panel \(1 of 1\)/.test(m)), "progress says which mod is checked");
  assert.equal(s.checks.get("git-panel")!.result, "ok", "the check result stays with the mod");
  assert.equal(s.progress, "", "progress is cleared when the apply ends");
  assert.ok(existsSync(path.join(h.dir, "mods", "git-panel", "main.js")));
  assert.equal(row("git-panel").installed, "yes");
  assert.equal(s.marks.size, 0, "marks are spent");
  assert.match(s.notes.join("\n"), /installed git-panel\n/);
  assert.match(s.notes.join("\n"), /keys\.json: 0 added \(nothing to change\)/, "git-panel ships no keys of its own");
  assert.match(s.notes.join("\n"), /check on herdr-app 0\.1\.16: 1 of 1 load/);
  // An installed row marks as remove; applying removes it.
  press(s, { name: "space" });
  assert.equal(s.marks.get("git-panel"), "remove");
  await applySession(s, ctx);
  assert.equal(existsSync(path.join(h.dir, "mods", "git-panel")), false);
  assert.equal(row("git-panel").installed, "-");
  assert.match(s.notes.join("\n"), /removed git-panel/);
  // `a` marks every package not installed; `c` clears; `l` and `k` are the switches.
  press(s, { name: "a" });
  assert.equal(s.marks.size, ctx.packages.length);
  assert.match(s.notes[0], /marked — press ↵ to apply/);
  press(s, { name: "c" });
  assert.equal(s.marks.size, 0);
  assert.deepEqual([press(s, { name: "l" }), s.layout], [null, true]);
  assert.match(s.notes[0], /layout — press ↵ to apply/);
  assert.deepEqual([press(s, { name: "k" }), s.keys], [null, false]);
  assert.deepEqual([press(s, { name: "s" }), s.switch], [null, true]);
  assert.match(s.notes[0], /layout, switch — press ↵ to apply/);
  press(s, { name: "s" });
  assert.equal(s.switch, false, "s again turns the switch off");
  goTo("go-to");
  press(s, { name: "space" });
  await applySession(s, ctx);
  for (const id of layoutMods(ctx.layoutFile)) assert.ok(existsSync(path.join(h.dir, "mods", id, "mod.json")), `${id} came with the layout`);
  assert.ok(existsSync(path.join(h.dir, "layouts", "herdr-powertools.json")));
  assert.equal(s.layout, false, "the layout switch is one shot");
  assert.match(s.notes.join("\n"), /for the layout herdr-powertools: agent-usage, back-and-forward/);
  assert.match(s.notes.join("\n"), /not the layout Herdr shows \(default\): turn s on and press ↵/, "a layout copied but not current says so");
  assert.equal(existsSync(path.join(h.dir, "shared.json")), false, "the layout file alone does not switch shared.json");
  assert.match(s.notes.join("\n"), /check on herdr-app 0\.1\.16: 17 of 18 load\n {2}FAIL agent-usage \(needs Herdr 0\.1\.21\)/);
  assert.equal(s.checks.get("agent-usage")!.result, "fail");
  assert.equal(s.checks.get("git-panel")!.result, "ok");
  assert.equal(existsSync(path.join(h.dir, "keys.json")), false, "keys off: nothing written");
  // `s` makes the installed layout current: the app is closed (status exit 2), so shared.json is set.
  press(s, { name: "s" });
  await applySession(s, ctx);
  assert.match(s.notes.join("\n"), /layout herdr-powertools is now current \(set in shared\.json/);
  assert.equal(json(readFileSync(path.join(h.dir, "shared.json"), "utf8")).layout, "herdr-powertools");
  // A dry run says what it would do and keeps the marks.
  goTo("git-diff");
  press(s, { name: "space" });
  const dry = await applySession(s, ctx, true);
  assert.equal(dry.changed, false);
  assert.match(s.notes[0], /would install git-diff/);
  assert.equal(existsSync(path.join(h.dir, "mods", "git-diff")), false);
  assert.deepEqual([...s.marks], [["git-diff", "install"]]);
});

test("the live list draws every package, the mods under the cursor, the notes and the keys", (t) => {
  const h = home(t);
  const ctx = discover();
  const s = createSession(ctx, h.dir);
  const text = renderSession(s, ctx, "0.18.0", { width: 120 });
  for (const p of ctx.packages) assert.ok(text.includes(p), p);
  assert.match(text, /needs: Node\.js 18\+/, "the needs of the row under the cursor");
  assert.match(text, /14 mods need Herdr 0\.1\.21\+/);
  assert.match(text, /space mark .*a every uninstalled .*l layout \[ \] .*k keys \[x\] .*↵ apply .*q quit/);
  assert.equal(text.includes("\x1b["), false, "no color unless asked");
  assert.match(text, /STATE +HERDR +WHAT/);
  assert.match(text, /agent-usage +not installed/);
  assert.match(text, /MOD +WHERE +HERDR +STATE +LOADS/, "each mod has its own state and load column");
  s.cursor = ctx.packages.indexOf("hide-names");
  s.marks.set("hide-names", "install");
  s.checks.set("hide-names", { result: "ok", reasons: [] });
  s.checks.set("pane-names", { result: "fail", reasons: ["bad"] });
  s.notes = ["installed go-to"];
  s.progress = "checking git-panel (3 of 18)…";
  const plain = renderSession(s, ctx, "0.18.0", { width: 120 });
  assert.match(plain, /hide-names +layout\+palette +0\.1\.16 +not installed +ok/, "a mod that loaded says ok");
  assert.match(plain, /pane-names +layout .*not installed +FAIL/, "a mod that failed says FAIL");
  assert.match(plain, /bad/, "and its reason");
  assert.match(plain, /… checking git-panel \(3 of 18\)…/, "progress while the apply runs");
  const colored = renderSession(s, ctx, "0.18.0", { color: true, width: 120 });
  assert.ok(colored.includes("\x1b[7m"), "the cursor row is reversed");
  assert.match(colored, /\x1b\[32minstall +\x1b\[39m/, "a mark is green, padded before the color so the columns line up");
  for (const id of ["hide-names", "pane-names", "side-names", "tabs-names", "toast-names"]) assert.ok(colored.includes(id), id);
  assert.match(colored, /installed go-to/);
  assert.match(colored, /docs: herdapp\/docs\/hide-names\.md/, "the page of the row under the cursor");
  assert.match(colored, /\x1b\[31m\s+bad\x1b\[39m/, "the reason is red");
});

test("the command line", async (t) => {
  const h = home(t);
  const bare = await cli(h);
  assert.equal(bare.code, 0);
  assert.match(bare.out, /usage: herdgate mods \[options\]/);
  assert.equal((await cli(h, "help")).code, 0);
  const bad = await cli(h, "bogus");
  assert.equal(bad.code, 1);
  assert.match(bad.err, /unknown command "bogus"/);
  assert.match((await cli(h, "install", "--whatever")).err, /unknown option "--whatever"/);
  // Options without a subcommand are the live list's (a terminal) or a usage error (not one):
  // they must never be mistaken for the command name.
  assert.match((await cli(h, "--layout")).out, /usage: herdgate mods \[options\]/);
  assert.equal((await cli(h, "list", "--help")).code, 0);
  assert.equal((await cli(h, "install")).code, 1, "no names, no terminal: no prompt");
  assert.match((await cli(h, "install")).err, /install needs names outside a terminal/);
  assert.match((await cli(h, "uninstall", "--json", "go-to")).err, /--json applies to/);
  // docs: where to read about a package — here, and the same page upstream.
  const docs = await cli(h, "docs", "hide-names", "editor-links");
  assert.equal(docs.code, 0, docs.out + docs.err);
  const ref = discover().manifest.ref;
  assert.match(docs.out, new RegExp(`hide-names: ${ROOT}/herdapp/docs/hide-names\\.md\\n  https://github\\.com/stefanoginella/herdr-powertools/blob/${ref}/docs/hide-names\\.md`));
  assert.match(docs.out, new RegExp(`file-editor: ${ROOT}/herdapp/docs/file-editor\\.md`), "a mod name means its package");
  assert.match((await cli(h, "docs")).err, /usage: herdgate mods docs <package or mod>/);
  assert.deepEqual(json((await cli(h, "docs", "go-to", "--json")).out).map((r: { package: string; shipped: boolean }) => [r.package, r.shipped]), [["go-to", true]]);
  // --app-home wins over HERDR_APP_HOME; a missing value is an error.
  const other = path.join(path.dirname(h.dir), "elsewhere");
  const r = await cli(h, "installed", "--app-home", other);
  assert.equal(r.code, 0);
  assert.match(r.out, new RegExp(`Herdr home: ${other.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
  assert.equal(existsSync(other), false, "installed only looks");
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
