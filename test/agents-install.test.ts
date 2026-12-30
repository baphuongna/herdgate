import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import test, { type TestContext } from "node:test";

const repo = join(import.meta.dirname, "..");
const id = "dev.herdgate.agents";
const skip = process.platform === "win32" && "fixture uses a POSIX executable shim";

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "hg-agents-install "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const config = join(root, "Herdr config", id);
  const registry = join(root, "registry.json");
  const calls = join(root, "calls.jsonl");
  const bin = join(root, "herdr");
  const npmCache = join(root, "temporary npm extract");
  mkdirSync(config, { recursive: true });
  mkdirSync(npmCache);
  for (const part of ["bin", "plugin", "src/cli", "src/skills", "src/install"]) cpSync(join(repo, part), join(npmCache, part), { recursive: true });
  const published = join(npmCache, "bin", "herdgate.mjs");
  const regular = join(repo, "bin", "herdgate.mjs");
  const keep = { plugin_id: "dev.herdgate.host", enabled: true, source: { kind: "local" }, plugin_root: "/never-touch" };
  writeFileSync(registry, JSON.stringify([keep]));
  const configFile = join(config, "agents.json");
  writeFileSync(configFile, '{"v":1,"profiles":{}}\n');
  const conversation = join(root, "Herdr state", "conversation.jsonl");
  mkdirSync(join(root, "Herdr state"));
  writeFileSync(conversation, 'fake transcript\n');
  writeFileSync(bin, `#!/usr/bin/env node
const { appendFileSync, readFileSync, writeFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const args = process.argv.slice(2);
appendFileSync(process.env.FIXTURE_CALLS, JSON.stringify(args) + '\\n');
const [group, op, arg, flag] = args;
const id = 'dev.herdgate.agents';
const registry = process.env.FIXTURE_REGISTRY;
const plugins = JSON.parse(readFileSync(registry, 'utf8'));
const reply = result => console.log(JSON.stringify({ result }));
const fail = code => { console.error(JSON.stringify({ error: { code, message: 'Fixture failure' } })); process.exit(1); };
if (group !== 'plugin') fail('unexpected_command');
if (op === 'config-dir' && arg === id) console.log(process.env.FIXTURE_CONFIG);
else if (op === 'list' && arg === '--plugin' && flag === id) reply({ plugins: plugins.filter(plugin => plugin.plugin_id === id) });
else if (op === 'link' && ['--enabled', '--disabled'].includes(flag) && existsSync(join(arg,'herdr-plugin.toml')) && existsSync(join(arg,'server','index.mjs'))) {
  if (process.env.FIXTURE_LINK_FAIL === '1') fail('plugin_invalid_manifest');
  const plugin = { plugin_id: id, enabled: flag === '--enabled', source: { kind: 'local' }, plugin_root: arg, version: '0.1.0' };
  writeFileSync(registry, JSON.stringify([...plugins.filter(p=>p.plugin_id !== id), plugin]));
  reply({ plugin });
} else if (op === 'uninstall' && arg === id) {
  writeFileSync(registry, JSON.stringify(plugins.filter(p=>p.plugin_id !== id)));
  console.log('Uninstalled ' + id);
} else fail('unexpected_command');
`, { mode: 0o700 });
  const piDir = join(root, "Pi profile");
  const inbox = join(piDir, "extensions", "herdgate-agents-inbox.js");
  const env = {
    ...process.env, HERDR_ENV: undefined, HERDR_SOCKET_PATH: undefined, HERDR_PLUGIN_ID: undefined, HERDR_BIN_PATH: bin,
    PI_CODING_AGENT_DIR: piDir, FIXTURE_CONFIG: config, FIXTURE_REGISTRY: registry, FIXTURE_CALLS: calls,
  };
  const run = (args: string[], file = published, extra: NodeJS.ProcessEnv = {}) => {
    const child = spawnSync(process.execPath, [file, ...args], { cwd: root, env: { ...env, ...extra }, encoding: "utf8", timeout: 10_000 });
    assert.ifError(child.error);
    return child;
  };
  const agents = (...args: string[]) => {
    const out = run(["agents", ...args]);
    assert.equal(out.status, 0, out.stderr);
    return JSON.parse(out.stdout);
  };
  return {
    root, config, configFile, conversation, keep, registry, npmCache, published, regular, run, agents, inbox, env,
    commands: () => existsSync(calls) ? readFileSync(calls, "utf8").trim().split("\n").map(line => JSON.parse(line) as string[]) : [],
    installed: () => JSON.parse(readFileSync(registry, "utf8")),
  };
}

test("agents install is opt-in and survives removal of the temporary npm package", { skip }, t => {
  const f = fixture(t);
  assert.match(f.run(["agents", "--help"]).stdout, /install \[--disabled\]/);
  assert.deepEqual(f.commands(), [], "help must not query or change the Herdr registry");
  const installed = f.agents("install", "--disabled");
  assert.equal(installed.pluginId, id);
  assert.equal(installed.installed, true);
  assert.equal(installed.enabled, false);
  assert.ok(installed.path.startsWith(f.config), "the registered files live in the profile, not npm cache");
  assert.equal(f.installed().find((entry: { plugin_id: string }) => entry.plugin_id === id).plugin_root, installed.path);
  const commands = readFileSync(join(installed.path, "herdr-plugin.toml"), "utf8").split("\n").filter(line => line.startsWith("command ="));
  assert.ok(commands.length > 1 && commands.every(line => line.startsWith(`command = [${JSON.stringify(realpathSync(process.execPath))},`)),
    "actions, popup and hooks use the same Node used by the installer, not a bare PATH lookup");
  assert.equal(f.agents("install", "--disabled").path, installed.path);
  assert.equal(f.commands().filter(cmd => cmd[1] === "link").length, 1, "same install is idempotent");
  rmSync(f.npmCache, { recursive: true });
  const stillThere = f.run(["--help"], join(installed.path, "server", "index.mjs"));
  assert.equal(stillThere.status, 0, stillThere.stderr);
  assert.match(stillThere.stdout, /Herdgate Agents/);
});

test("the Pi inbox is separately opted in, points to durable code, and uninstall removes only the owned loader", { skip }, async t => {
  const f = fixture(t);
  const base = f.agents("install", "--disabled");
  assert.ok(!existsSync(f.inbox));
  const enabled = f.agents("install", "--disabled", "--with-pi");
  assert.equal(enabled.path, base.path);
  assert.equal(enabled.enabled, false);
  assert.equal(enabled.piInbox, f.inbox);
  assert.equal(enabled.piReloadRequired, true);
  assert.equal(f.agents("install", "--disabled", "--with-pi").changed, false);
  rmSync(f.npmCache, { recursive: true });
  assert.ok(existsSync(join(enabled.path, "server", "pi-inbox.mjs")));
  // Pi loads the inbox from the bundle: every relative import of every bundled
  // module must be inside it, and the inbox must import without Herdr or Pi.
  for (const name of readdirSync(join(enabled.path, "server"))) {
    for (const [, specifier] of readFileSync(join(enabled.path, "server", name), "utf8").matchAll(/from\s+"\.\/([^"]+)"/g)) {
      assert.ok(existsSync(join(enabled.path, "server", specifier)), `bundled ${name} imports ${specifier}`);
    }
  }
  assert.equal(typeof (await import(pathToFileURL(join(enabled.path, "server", "pi-inbox.mjs")).href)).default, "function");
  assert.match(readFileSync(f.inbox, "utf8"), /herdgate-bundled.*pi-inbox\.mjs/);
  const other = join(dirname(f.inbox), "my-extension.js");
  writeFileSync(other, "// User extension\n");
  assert.equal(f.run(["agents", "uninstall"], f.regular).status, 0);
  assert.ok(!existsSync(f.inbox));
  assert.ok(existsSync(other));
  assert.ok(existsSync(f.conversation));
});

test("install --shim puts a herdgate on PATH that execs this Node and the CLI entry; a moved entry says so, a foreign file is never touched, uninstall removes only its own shim", { skip }, t => {
  const f = fixture(t);
  const bin = join(f.root, "path bin");
  const shim = join(bin, "herdgate");
  assert.match(f.run(["agents", "install", "--shim-dir", bin]).stderr, /--shim-dir as an absolute directory, together with --shim/);
  assert.match(f.run(["agents", "uninstall", "--with-pi"]).stderr, /Use agents uninstall/);
  assert.match(f.run(["agents", "install", "--shim", "--shim-dir", "relative"]).stderr, /--shim-dir as an absolute directory/);
  assert.ok(!existsSync(bin), "a refused option writes nothing");
  const installed = f.agents("install", "--disabled", "--shim", "--shim-dir", bin) as { shim: string; changed: boolean };
  assert.equal(installed.shim, realpathSync(shim));
  const body = readFileSync(shim, "utf8");
  assert.match(body, /^#!\/bin\/sh\n# Herdgate Agents shim — written by: herdgate agents install --shim \(removed by: herdgate agents uninstall --shim\)\n/);
  assert.ok(body.includes(realpathSync(f.published)), "the shim names the entry that ran the install");
  assert.equal(lstatSync(shim).mode & 0o777, 0o755);
  // The shim is the CLI: the same checks, the same JSON.
  const viaShim = spawnSync(shim, ["agents", "install", "--shim-dir", "relative"], { cwd: f.root, env: f.env, encoding: "utf8" });
  assert.equal(viaShim.status, 1);
  assert.match(viaShim.stderr, /--shim-dir as an absolute directory/);
  assert.equal((f.agents("install", "--disabled", "--shim", "--shim-dir", bin) as { changed: boolean }).changed, false, "a second install rewrites the same shim");
  // The entry the shim was written for goes (a temporary npm package is removed): it says so, it runs nothing else.
  rmSync(f.npmCache, { recursive: true, force: true });
  const gone = spawnSync(shim, ["agents", "ls"], { cwd: f.root, env: f.env, encoding: "utf8" });
  assert.equal(gone.status, 127);
  assert.match(gone.stderr, /herdgate: .*herdgate\.mjs is gone; run herdgate agents install --shim from the new checkout/);
  // A file that is not ours is neither replaced nor removed.
  writeFileSync(shim, "#!/bin/sh\necho mine\n");
  assert.match(f.run(["agents", "uninstall", "--shim", "--shim-dir", bin], f.regular).stderr, /was not written by herdgate agents; left untouched/);
  assert.equal(readFileSync(shim, "utf8"), "#!/bin/sh\necho mine\n");
  rmSync(shim);
  const removed = f.run(["agents", "uninstall", "--shim", "--shim-dir", bin], f.regular);
  assert.equal(removed.status, 0, removed.stderr);
  assert.equal(JSON.parse(removed.stdout).shimRemoved, false, "nothing to remove");
  const again = f.run(["agents", "install", "--disabled", "--shim", "--shim-dir", bin], f.regular);
  assert.equal(again.status, 0, again.stderr);
  assert.match(JSON.parse(again.stdout).shim, /path bin\/herdgate$/);
  assert.ok(readFileSync(shim, "utf8").includes(`exec `) && readFileSync(shim, "utf8").endsWith(`'${realpathSync(f.regular)}' \"$@"\n`), "the shim now names the checkout's entry");
  const uninstall = spawnSync(shim, ["agents", "uninstall", "--shim", "--shim-dir", bin], { cwd: f.root, env: f.env, encoding: "utf8" });
  assert.equal(uninstall.status, 0, uninstall.stderr);
  assert.equal(JSON.parse(uninstall.stdout).shimRemoved, true, "the shim removes itself through the CLI it names");
  assert.ok(!existsSync(shim));
});

test("a user-managed Pi inbox loader is neither replaced nor deleted", { skip }, t => {
  const f = fixture(t);
  mkdirSync(dirname(f.inbox), { recursive: true });
  writeFileSync(f.inbox, "// Owned by user\n");
  const result = f.run(["agents", "install", "--with-pi"]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /installed separately or changed/);
  assert.deepEqual(f.installed(), [f.keep]);
  f.agents("install");
  f.agents("uninstall");
  assert.equal(readFileSync(f.inbox, "utf8"), "// Owned by user\n");
});

test("an Agents upgrade changes only its registration, and uninstall preserves data and other plugins", { skip }, t => {
  const f = fixture(t);
  const old = f.agents("install", "--disabled");
  const manifest = join(f.npmCache, "plugin", "agents", "herdr-plugin.toml");
  writeFileSync(manifest, readFileSync(manifest, "utf8") + "\n# Different bundle bytes\n");
  const failed = f.run(["agents", "install"], f.published, { FIXTURE_LINK_FAIL: "1" });
  assert.notEqual(failed.status, 0);
  assert.match(failed.stderr, /plugin_invalid_manifest/);
  assert.ok(f.installed().some((entry: { plugin_root: string }) => entry.plugin_root === old.path));
  const upgraded = f.agents("install");
  assert.equal(upgraded.enabled, true);
  assert.notEqual(upgraded.path, old.path);
  assert.ok(readFileSync(join(old.path, "herdr-plugin.toml"), "utf8").endsWith("\n"), "old bundle remains for running processes");
  assert.deepEqual(f.agents("uninstall"), { pluginId: id, installed: false, changed: true });
  assert.deepEqual(f.agents("uninstall"), { pluginId: id, installed: false, changed: false });
  assert.deepEqual(f.installed(), [f.keep]);
  assert.equal(readFileSync(f.configFile, "utf8"), '{"v":1,"profiles":{}}\n');
  assert.equal(readFileSync(f.conversation, "utf8"), 'fake transcript\n');
  assert.ok(existsSync(join(upgraded.path, "server", "index.mjs")), "unlink retains files for open panes");
  assert.equal(f.agents("install").path, upgraded.path, "reinstall reuses the immutable bundle");
});

test("Agents installer never overwrites a manual registration or edited managed bundle", { skip }, t => {
  const f = fixture(t);
  const manual = { plugin_id: id, enabled: true, source: { kind: "local" }, plugin_root: join(f.root, "manual") };
  writeFileSync(f.registry, JSON.stringify([f.keep, manual]));
  for (const command of ["install", "uninstall"]) {
    const r = f.run(["agents", command]);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /installed separately; left untouched/);
  }
  assert.deepEqual(f.installed(), [f.keep, manual]);
  assert.ok(!f.commands().some(cmd => cmd[1] === "link" || cmd[1] === "uninstall"));
  writeFileSync(f.registry, JSON.stringify([f.keep]));
  const installed = f.agents("install");
  const file = join(installed.path, "server", "index.mjs");
  writeFileSync(file, "// owner edit\n");
  const failed = f.run(["agents", "install", "--disabled"]);
  assert.notEqual(failed.status, 0);
  assert.match(failed.stderr, /bundle was modified/);
  assert.equal(readFileSync(file, "utf8"), "// owner edit\n");
});


test("install prunes the bundles it no longer needs: the one just replaced and anything staged in the last day stay for panes that have not reloaded, older releases go, and nothing that is not a release is touched", async () => {
  // install.mjs is the CLI entry and ships no types; the function is read as `any` here on purpose.
  // @ts-expect-error — typed by its tests
  const { pruneBundles } = await import("../plugin/agents/server/install.mjs") as { pruneBundles: (root: string, keep: (string | undefined)[], options?: { now?: number; graceMs?: number; list?: (path: string) => string[]; stat?: (path: string) => { mtimeMs: number }; remove?: (path: string) => void }) => string[] };
  const now = Date.now(), DAY = 86_400_000;
  const ages: Record<string, number> = { "bundle-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa": 3 * DAY, "bundle-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb": 2, "bundle-cccccccccccccccccccccccccccccccc": 9 * DAY, staging: 9 * DAY, "bundle-short": 9 * DAY };
  const removed: string[] = [];
  const pruned = pruneBundles("/r", ["/r/bundle-cccccccccccccccccccccccccccccccc", "/elsewhere/bundle-dddddddddddddddddddddddddddddd"], {
    now, list: () => Object.keys(ages), stat: (path: string) => ({ mtimeMs: now - ages[path.split("/").pop()!] }), remove: (path: string) => removed.push(path) });
  assert.deepEqual(pruned, ["bundle-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"]);
  assert.deepEqual(removed, ["/r/bundle-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"]);
  assert.deepEqual(pruneBundles("/r", [], { now, list: () => ["bundle-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"], stat: () => ({ mtimeMs: now - DAY / 2 }), remove: () => { throw new Error("must not remove"); } }), [], "a day of grace");
  assert.deepEqual(pruneBundles("/r", [], { now, list: () => { throw new Error("ENOENT"); } }), []);
});
