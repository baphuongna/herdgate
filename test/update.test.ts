import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { compareVersions, createNpm, parseNpmVersion, standaloneRoot, run, USAGE } from "../src/cli/update.mjs";

const repo = join(import.meta.dirname, "..");
const packageName = "@bom0792/herdgate";

function fixturePackage(root: string, version: string) {
  mkdirSync(join(root, "bin"), { recursive: true });
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: packageName, version }));
  writeFileSync(join(root, "bin", "herdgate.mjs"), "// update fixture\n");
}

function temp(t: { after(fn: () => void): void }) {
  const dir = mkdtempSync(join(tmpdir(), "hg-update "));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

type SpawnCall = { command: string; args: string[]; options: Record<string, unknown> };
type Reply = { status?: number | null; stdout?: string; stderr?: string; error?: Error };

function fakeNpm(staged: string[], opts: { latest: string; globalRoot?: string | null; globalPackage?: string; refuse?: boolean }) {
  const log: string[] = [];
  return {
    log,
    npm: {
      latest: () => opts.latest,
      globalRoot: () => opts.globalRoot ?? null,
      stage: async (version: string, work: string) => {
        if (opts.refuse) throw new Error("npm refused");
        const root = join(work, "node_modules", "@bom0792", "herdgate");
        fixturePackage(root, version);
        staged.push(root);
        log.push(`stage ${version}`);
        return root;
      },
      installGlobal: async (version: string) => {
        log.push(`global ${version}`);
        if (opts.globalPackage) fixturePackage(opts.globalPackage, version);
      },
    },
  };
}

async function callUpdate(t: { after(fn: () => void): void }, args: string[], deps: Record<string, unknown>, env: NodeJS.ProcessEnv = {}) {
  const lines: string[] = [];
  const code = await run(args, env, { log: (line: string) => lines.push(line) }, deps);
  const text = lines.join("\n");
  let json: any = null;
  if (args.includes("--json")) json = JSON.parse(text);
  return { code, lines, text, json };
}

test("update version ordering and npm output parsing", () => {
  assert.equal(compareVersions("0.25.0", "0.26.0"), -1);
  assert.equal(compareVersions("0.26.0", "0.26.0"), 0);
  assert.equal(compareVersions("0.9.10", "0.9.5"), 1);
  assert.equal(compareVersions("1.0.0", "1.0.0-rc.1"), 1);
  assert.equal(compareVersions("1.0.0-rc.10", "1.0.0-rc.2"), 1);
  assert.equal(compareVersions("1.0.0-beta", "1.0.0-alpha"), 1);
  assert.equal(compareVersions("not-a-version", "1.0.0"), null);
  assert.equal(parseNpmVersion('"0.26.0"\n'), "0.26.0");
  assert.equal(parseNpmVersion("notice\n0.26.0\n"), "0.26.0");
  assert.equal(parseNpmVersion(""), null);
  assert.equal(parseNpmVersion("latest"), null);
});

test("standaloneRoot recognizes only the release behind the command link", (t) => {
  if (process.platform === "win32") return t.skip("fixture uses a POSIX symlink");
  const dir = temp(t);
  const installRoot = join(dir, "cli");
  const id = "tui-0123456789abcdef";
  const release = join(installRoot, "releases", id);
  fixturePackage(release, "0.25.0");
  writeFileSync(join(release, "release.txt"), `${id}\n`);
  mkdirSync(join(installRoot, "releases"), { recursive: true });
  symlinkSync(join("releases", id), join(installRoot, "command"), "dir");
  assert.equal(standaloneRoot(release), installRoot);
  assert.equal(standaloneRoot(join(dir, "cli", "other")), null);
  writeFileSync(join(release, "release.txt"), "tui-ffffffffffffffff\n");
  assert.equal(standaloneRoot(release), null);
  writeFileSync(join(release, "release.txt"), `${id}\n`);
  rmSync(join(installRoot, "command"));
  const unrelated = join(dir, "unrelated");
  fixturePackage(unrelated, "0.25.0");
  symlinkSync(unrelated, join(installRoot, "command"), "dir");
  assert.equal(standaloneRoot(release), null);
});

test("createNpm runs view, root, staged install and global install without a shell", async (t) => {
  const dir = temp(t);
  const calls: SpawnCall[] = [];
  const spawn = (command: string, args: string[], options: Record<string, unknown>): Reply => {
    calls.push({ command, args, options });
    if (args.includes("view")) return { status: 0, stdout: '"0.26.0"\n' };
    if (args.includes("root") && args.at(-1) === "-g") return { status: 0, stdout: `${join(dir, "global")}\n` };
    if (args.includes("install") && args.includes("--prefix")) {
      const work = args[args.indexOf("--prefix") + 1];
      fixturePackage(join(work, "node_modules", "@bom0792", "herdgate"), "0.26.0");
      return { status: 0, stdout: "" };
    }
    if (args.includes("install") && args.includes("--global")) return { status: 0, stdout: "" };
    return { status: 1, stderr: "unexpected npm call" };
  };
  const npm = createNpm(spawn, { TEST: "1" }, join(dir, "node", "bin", "node"), "linux");
  assert.equal(npm.latest(), "0.26.0");
  assert.equal(npm.globalRoot(), join(dir, "global"));
  const work = join(dir, "work");
  const root = npm.stage("0.26.0", work);
  assert.equal(root, join(work, "node_modules", "@bom0792", "herdgate"));
  npm.installGlobal("0.26.0");
  assert.ok(calls.every(call => call.command === "npm" && !call.options.shell));
  assert.deepEqual(calls.map(call => call.args.slice(0, 2)), [
    ["view", packageName],
    ["root", "-g"],
    ["install", "--prefix"],
    ["install", "--global"],
  ]);
  assert.ok(calls.some(call => call.args.includes("--ignore-scripts")));
  const bad = createNpm(() => ({ status: 0, stdout: "not a version" }), {}, join(dir, "node", "bin", "node"), "linux");
  assert.throws(() => bad.latest(), /could not check the latest version/);
});

test("update --check reports the plan without downloading or spawning", async (t) => {
  const dir = temp(t);
  const root = join(dir, "pkg");
  fixturePackage(root, "0.25.0");
  const staged: string[] = [];
  let spawned = 0;
  const fake = fakeNpm(staged, { latest: "0.26.0" });
  const result = await callUpdate(t, ["--check", "--json"], {
    root, npm: fake.npm, spawn: () => { spawned++; throw new Error("must not run"); },
    herdr: { json: async () => ({ plugins: [] }) },
  });
  assert.equal(result.code, 0);
  assert.equal(result.json.check, true);
  assert.equal(result.json.relation, "behind");
  assert.equal(result.json.install, "other");
  assert.match(result.json.plan.cli, /not managed/);
  assert.equal(result.json.plan.components.length, 2);
  assert.equal(spawned, 0);
  assert.equal(staged.length, 0);
  const current = await callUpdate(t, ["--check"], {
    root, version: "0.26.0", npm: fakeNpm(staged, { latest: "0.26.0" }).npm,
    spawn: () => { spawned++; throw new Error("must not run"); },
  });
  assert.equal(current.code, 0);
  assert.match(current.text, /Herdgate 0\.26\.0 · latest 0\.26\.0/);
});

test("update refreshes Agents and Mods from the staged latest package and keeps a disabled plugin disabled", async (t) => {
  const dir = temp(t);
  const root = join(dir, "checkout");
  fixturePackage(root, "0.25.0");
  const staged: string[] = [];
  const fake = fakeNpm(staged, { latest: "0.26.0" });
  const calls: SpawnCall[] = [];
  const spawn = (command: string, args: string[], options: Record<string, unknown>): Reply => {
    calls.push({ command, args, options });
    const cli = args.slice(1);
    if (cli[0] === "agents") return { status: 0, stdout: JSON.stringify({ pluginId: "dev.herdgate.agents", changed: true, enabled: false }) };
    if (cli[0] === "mods") return { status: 0, stdout: JSON.stringify({ packages: [{ package: "go-to" }, { package: "herdgate-status" }], check: [] }) };
    throw new Error(`unexpected target call: ${cli.join(" ")}`);
  };
  const result = await callUpdate(t, ["--json"], {
    root, npm: fake.npm, spawn,
    herdr: { json: async () => ({ plugins: [{ plugin_id: "dev.herdgate.agents", enabled: false }] }) },
  });
  assert.equal(result.code, 1, "an unmanaged checkout is not replaced automatically");
  assert.equal(result.json.cli.status, "manual");
  assert.equal(result.json.target, "0.26.0");
  assert.equal(result.json.agents.status, "updated");
  assert.equal(result.json.agents.enabled, false);
  assert.equal(result.json.mods.status, "updated");
  assert.deepEqual(result.json.mods.packages, ["go-to", "herdgate-status"]);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].args.slice(1), ["agents", "install", "--disabled"]);
  assert.deepEqual(calls[1].args.slice(1), ["mods", "update", "--json"]);
  assert.equal(calls[0].args[0], join(staged[0], "bin", "herdgate.mjs"));
  const work = dirname(dirname(dirname(staged[0])));
  assert.equal(existsSync(work), false, "the staging directory is cleaned up");
  assert.equal(staged.length, 1);
});

test("update replaces an npm-global CLI and uses its staged package for components", async (t) => {
  const dir = temp(t);
  const globalRoot = join(dir, "npm-global");
  const globalPackage = join(globalRoot, "@bom0792", "herdgate");
  fixturePackage(globalPackage, "0.25.0");
  const staged: string[] = [];
  const fake = fakeNpm(staged, { latest: "0.26.0", globalRoot, globalPackage });
  const calls: string[] = [];
  const spawn = (_command: string, args: string[]): Reply => {
    const cli = args.slice(1);
    calls.push(cli.join(" "));
    if (cli[0] === "mods") return { status: 0, stdout: JSON.stringify({ packages: [], check: [] }) };
    throw new Error(`unexpected target call: ${cli.join(" ")}`);
  };
  const result = await callUpdate(t, ["--json"], {
    root: globalPackage, npm: fake.npm, spawn,
    herdr: { json: async () => ({ plugins: [] }) },
  });
  assert.equal(result.code, 0, result.text);
  assert.equal(result.json.install, "npm-global");
  assert.equal(result.json.cli.status, "updated");
  assert.deepEqual(fake.log, ["stage 0.26.0", "global 0.26.0"]);
  assert.equal(result.json.agents.status, "skipped");
  assert.match(result.json.agents.reason, /not installed/);
  assert.equal(result.json.mods.status, "current");
  assert.deepEqual(calls, ["mods update --json"]);
  assert.equal(staged.length, 1);
});

test("update switches a managed standalone CLI through the staged installer", { skip: process.platform === "win32" && "fixture uses POSIX symlinks" }, async (t) => {
  const dir = temp(t);
  const installRoot = join(dir, "cli");
  const oldId = "tui-0123456789abcdef";
  const oldRelease = join(installRoot, "releases", oldId);
  fixturePackage(oldRelease, "0.25.0");
  writeFileSync(join(oldRelease, "release.txt"), `${oldId}\n`);
  symlinkSync(join("releases", oldId), join(installRoot, "command"), "dir");
  const staged: string[] = [];
  const fake = fakeNpm(staged, { latest: "0.26.0" });
  const calls: SpawnCall[] = [];
  const spawn = (command: string, args: string[], options: Record<string, unknown>): Reply => {
    calls.push({ command, args, options });
    const cli = args.slice(1);
    if (cli[0] === "install") {
      assert.deepEqual(cli.slice(1), ["--root", installRoot]);
      const childEnv = options.env as NodeJS.ProcessEnv;
      assert.equal(childEnv.HERDGATE_NO_PI_SKILLS, "1");
      assert.equal(childEnv.HERDGATE_NO_SKILLS, "1");
      const targetVersion = JSON.parse(readFileSync(join(dirname(dirname(args[0])), "package.json"), "utf8")).version;
      const newId = "tui-fedcba9876543210";
      const release = join(installRoot, "releases", newId);
      fixturePackage(release, targetVersion);
      writeFileSync(join(release, "release.txt"), `${newId}\n`);
      rmSync(join(installRoot, "command"));
      symlinkSync(join("releases", newId), join(installRoot, "command"), "dir");
      return { status: 0, stdout: "installed" };
    }
    if (cli[0] === "mods") return { status: 0, stdout: JSON.stringify({ packages: [], check: [] }) };
    throw new Error(`unexpected target call: ${cli.join(" ")}`);
  };
  const result = await callUpdate(t, ["--json"], {
    root: oldRelease, npm: fake.npm, spawn,
    herdr: { json: async () => ({ plugins: [] }) },
  });
  assert.equal(result.code, 0, result.text);
  assert.equal(result.json.install, "standalone");
  assert.equal(result.json.cli.status, "updated");
  assert.equal(realpathSync(join(installRoot, "command")), realpathSync(join(installRoot, "releases", "tui-fedcba9876543210")));
  assert.equal(calls[0].args[0], join(staged[0], "bin", "herdgate.mjs"));
  assert.deepEqual(calls.map(call => call.args.slice(1)[0]), ["install", "mods"]);
  assert.equal(existsSync(dirname(dirname(dirname(staged[0])))), false);
});

test("update refreshes an installed Herdr App Pi inbox and reports it beside a TUI plugin", async (t) => {
  const dir = temp(t);
  const root = join(dir, "pkg");
  fixturePackage(root, "0.25.0");
  const calls: string[] = [];
  const spawn = (_command: string, args: string[]): Reply => {
    const cli = args.slice(1);
    calls.push(cli.join(" "));
    if (cli[0] === "agents" && cli.includes("--app")) {
      return { status: 0, stdout: JSON.stringify({ environment: "core", pluginId: "dev.herdgate.agents", changed: true, enabled: true, piReloadRequired: true }) };
    }
    if (cli[0] === "agents") return { status: 0, stdout: JSON.stringify({ pluginId: "dev.herdgate.agents", changed: false, enabled: !cli.includes("--disabled") }) };
    if (cli[0] === "mods") return { status: 0, stdout: JSON.stringify({ packages: [], check: [] }) };
    throw new Error(`unexpected target call: ${cli.join(" ")}`);
  };
  const appOnly = await callUpdate(t, ["--json"], {
    root, version: "0.25.0", npm: fakeNpm([], { latest: "0.25.0" }).npm, spawn,
    appAgentsInstalled: true,
    herdr: { json: async () => ({ plugins: [] }) },
  });
  assert.equal(appOnly.code, 0, appOnly.text);
  assert.equal(appOnly.json.agents.status, "updated");
  assert.equal(appOnly.json.agents.app.status, "updated");
  assert.equal(appOnly.json.agents.app.environment, "core");
  assert.equal(appOnly.json.agents.tui.status, "skipped");
  assert.equal(appOnly.json.agents.piReloadRequired, true);
  assert.deepEqual(calls, ["agents install --app", "mods update --json"]);

  calls.length = 0;
  const both = await callUpdate(t, ["--json"], {
    root, version: "0.25.0", npm: fakeNpm([], { latest: "0.25.0" }).npm, spawn,
    appAgentsInstalled: true,
    herdr: { json: async () => ({ plugins: [{ plugin_id: "dev.herdgate.agents", enabled: false }] }) },
  });
  assert.equal(both.code, 0, both.text);
  assert.equal(both.json.agents.status, "updated");
  assert.equal(both.json.agents.enabled, false);
  assert.equal(both.json.agents.tui.status, "current");
  assert.equal(both.json.agents.app.status, "updated");
  assert.deepEqual(calls, ["agents install --disabled", "agents install --app", "mods update --json"]);
});

test("update continues with Mods when the Agents step fails, and reports check failures", async (t) => {
  const dir = temp(t);
  const root = join(dir, "pkg");
  fixturePackage(root, "0.25.0");
  const staged: string[] = [];
  const fake = fakeNpm(staged, { latest: "0.25.0" });
  const spawn = (_command: string, args: string[]): Reply => {
    const cli = args.slice(1);
    if (cli[0] === "agents") return { status: 1, stderr: "registration broken\nstack line" };
    if (cli[0] === "mods") return { status: 0, stdout: JSON.stringify({ packages: [{ package: "go-to" }], check: [] }) };
    throw new Error(`unexpected target call: ${cli.join(" ")}`);
  };
  const partial = await callUpdate(t, ["--json"], {
    root, npm: fake.npm, spawn,
    herdr: { json: async () => ({ plugins: [{ plugin_id: "dev.herdgate.agents", enabled: true }] }) },
  });
  assert.equal(partial.code, 1);
  assert.equal(partial.json.cli.status, "current");
  assert.equal(partial.json.agents.status, "failed");
  assert.equal(partial.json.agents.message, "registration broken");
  assert.equal(partial.json.mods.status, "updated");

  const failingMods = await callUpdate(t, ["--json"], {
    root, npm: fake.npm,
    spawn: (_command: string, args: string[]): Reply => {
      const cli = args.slice(1);
      if (cli[0] === "mods") return { status: 1, stdout: JSON.stringify({ packages: [{ package: "go-to" }], check: [{ id: "go-to", fail: true, reasons: ["bad"] }] }) };
      throw new Error("unexpected");
    },
    herdr: { json: async () => { throw new Error("Herdr is not running"); } },
  });
  assert.equal(failingMods.code, 1);
  assert.equal(failingMods.json.agents.status, "skipped");
  assert.match(failingMods.json.agents.reason, /plugin registry could not be read/);
  assert.equal(failingMods.json.mods.status, "failed");
  assert.match(failingMods.json.mods.message, /go-to/);
  assert.deepEqual(failingMods.json.mods.packages, ["go-to"]);
});

test("update --no-self --no-agents --no-mods still stages only when something uses the target", async (t) => {
  const dir = temp(t);
  const root = join(dir, "pkg");
  fixturePackage(root, "0.25.0");
  const staged: string[] = [];
  const fake = fakeNpm(staged, { latest: "0.26.0" });
  let spawned = 0;
  const result = await callUpdate(t, ["--json", "--no-self", "--no-agents", "--no-mods"], {
    root, npm: fake.npm, spawn: () => { spawned++; throw new Error("must not run"); },
  });
  assert.equal(result.code, 0, result.text);
  assert.equal(result.json.cli.status, "skipped");
  assert.equal(result.json.agents.status, "skipped");
  assert.equal(result.json.mods.status, "skipped");
  assert.equal(spawned, 0);
  assert.equal(staged.length, 0, "nothing needs the staged package");
});

test("update executes the real mods updater against an isolated Herdr App home", { skip: process.platform === "win32" && "fake herdr-app is a POSIX script" }, async (t) => {
  const dir = temp(t);
  const user = join(dir, "user"), app = join(dir, "app"), bin = join(dir, "bin");
  for (const d of [user, app, bin, join(dir, "pi"), join(dir, "claude")]) mkdirSync(d, { recursive: true });
  writeFileSync(join(bin, "herdr-app"), `#!/bin/sh
case "$1" in
  --version) echo "herdr-app 0.1.21" ;;
  check) echo "check passed: $2" ;;
  *) exit 2 ;;
esac
`, { mode: 0o700 });
  const env: NodeJS.ProcessEnv = {
    ...process.env, HOME: user, USERPROFILE: user, HERDR_APP_HOME: app,
    PI_CODING_AGENT_DIR: join(dir, "pi"), CLAUDE_CONFIG_DIR: join(dir, "claude"),
    HERDGATE_NO_PI_SKILLS: "1", HERDGATE_NO_SKILLS: "1",
    PATH: `${bin}${process.platform === "win32" ? ";" : ":"}${process.env.PATH ?? ""}`,
  };
  delete env.HERDR_ENV; delete env.HERDR_PLUGIN_ID; delete env.HERDR_SOCKET_PATH; delete env.HERD_GATE;
  const seed = spawnSync(process.execPath, [join(repo, "bin", "herdgate.mjs"), "mods", "install", "go-to", "--no-check", "--json"], {
    cwd: repo, env, encoding: "utf8", timeout: 30000,
  });
  assert.equal(seed.status, 0, seed.stderr || seed.stdout);
  assert.ok(existsSync(join(app, "mods", "go-to")));
  const version = JSON.parse(readFileSync(join(repo, "package.json"), "utf8")).version;
  const current = await callUpdate(t, ["--json"], {
    root: repo, version,
    npm: fakeNpm([], { latest: version }).npm,
    herdr: { json: async () => ({ plugins: [] }) },
  }, env);
  assert.equal(current.code, 0, current.text);
  assert.equal(current.json.cli.status, "current");
  assert.equal(current.json.agents.status, "skipped");
  assert.equal(current.json.mods.status, "current");
  assert.ok(existsSync(join(app, "mods", "go-to")));
});

test("CLI help exposes update and unknown options fail with usage", () => {
  const help = spawnSync(process.execPath, [join(repo, "bin", "herdgate.mjs"), "update", "--help"], { cwd: repo, encoding: "utf8", timeout: 10000 });
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, new RegExp(USAGE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  const bad = spawnSync(process.execPath, [join(repo, "bin", "herdgate.mjs"), "update", "--bogus"], { cwd: repo, encoding: "utf8", timeout: 10000 });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /usage: herdgate update/);
});
