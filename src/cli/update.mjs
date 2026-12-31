// `herdgate update`: bring the local CLI and the optional integrations in line with the latest
// published package. It updates only what is already installed: the TUI plugin when Herdr has
// it registered, Desktop Mods that are present in the Herdr App home, and a managed standalone
// CLI. A source checkout, an npx copy or a project dependency is never overwritten.
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { pkgVersion } from "../../plugin/server/local.mjs";
import { ID as AGENTS_ID, herdrCli } from "../../plugin/agents/server/herdr.mjs";
import { appInboxInstalled } from "../../plugin/agents/server/install.mjs";
import { ROOT } from "./process.mjs";

const PACKAGE = "@bom0792/herdgate";
export const USAGE = "usage: herdgate update [--check] [--json] [--no-agents] [--no-mods] [--no-self]";

export function parseArgs(args) {
  const opts = { check: false, json: false, agents: true, mods: true, self: true, help: false };
  for (const arg of args) {
    if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--check") opts.check = true;
    else if (arg === "--json") opts.json = true;
    else if (arg === "--no-agents") opts.agents = false;
    else if (arg === "--no-mods") opts.mods = false;
    else if (arg === "--no-self") opts.self = false;
    else throw new Error(USAGE);
  }
  return opts;
}

function versionParts(value) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(value ?? ""));
  if (!m) return null;
  return { core: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] === undefined ? null : m[4].split(".") };
}

/** Semantic ordering for release versions; null when either side is not a version. */
export function compareVersions(a, b) {
  const x = versionParts(a), y = versionParts(b);
  if (!x || !y) return null;
  for (let i = 0; i < 3; i++) if (x.core[i] !== y.core[i]) return x.core[i] < y.core[i] ? -1 : 1;
  if (x.pre === null || y.pre === null) return x.pre === y.pre ? 0 : x.pre === null ? 1 : -1;
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    if (x.pre[i] === undefined) return -1;
    if (y.pre[i] === undefined) return 1;
    if (x.pre[i] === y.pre[i]) continue;
    const xn = /^\d+$/.test(x.pre[i]), yn = /^\d+$/.test(y.pre[i]);
    if (xn && yn) return Number(x.pre[i]) < Number(y.pre[i]) ? -1 : 1;
    if (xn !== yn) return xn ? -1 : 1;
    return x.pre[i] < y.pre[i] ? -1 : 1;
  }
  return 0;
}

function packageVersion(root) {
  try {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    return pkg.name === PACKAGE && versionParts(pkg.version) ? pkg.version : null;
  } catch { return null; }
}

function samePath(a, b, platform = process.platform) {
  const left = resolve(a), right = resolve(b);
  return platform === "win32" ? left.toLowerCase() === right.toLowerCase() : left === right;
}

/** The install root when `root` is the release behind `<root>/command`; null otherwise. */
export function standaloneRoot(root) {
  let real, command;
  try { real = realpathSync(root); } catch { return null; }
  const id = basename(real);
  const releases = dirname(real);
  const installRoot = dirname(releases);
  if (basename(releases) !== "releases" || !/^tui-[a-f0-9]{16}$/.test(id)) return null;
  command = join(installRoot, "command");
  try {
    if (!lstatSync(command).isSymbolicLink() || !samePath(realpathSync(command), real)) return null;
    if (readFileSync(join(real, "release.txt"), "utf8").trim() !== id) return null;
  } catch { return null; }
  return existsSync(join(real, "bin", "herdgate.mjs")) ? installRoot : null;
}

export function parseNpmVersion(output) {
  const text = String(output ?? "").trim();
  if (!text) return null;
  let value;
  try { value = JSON.parse(text); } catch { value = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean).pop(); }
  return typeof value === "string" && versionParts(value) ? value : null;
}

function bundledNpm(execPath = process.execPath, platform = process.platform) {
  const dir = dirname(execPath);
  const candidates = [
    join(dir, "node_modules", "npm", "bin", "npm-cli.js"),
    ...(platform === "win32" ? [] : [join(dir, "..", "lib", "node_modules", "npm", "bin", "npm-cli.js")]),
    ...(dir === "/usr/bin" ? ["/usr/share/nodejs/npm/bin/npm-cli.js"] : []),
  ];
  return candidates.find(existsSync) ?? null;
}

// npm is invoked as a child, never through a shell. A Node distribution's own npm comes first;
// PATH is the fallback. Tests can replace the spawn function.
export function createNpm(spawn, env, execPath = process.execPath, platform = process.platform) {
  const npmCli = bundledNpm(execPath, platform);
  const call = (args, timeout) => {
    const options = { env, encoding: "utf8", timeout, windowsHide: true, maxBuffer: 8 * 1024 * 1024 };
    let result;
    if (npmCli) result = spawn(execPath, [npmCli, ...args], options);
    else if (platform === "win32") {
      const line = ["npm", ...args].map(arg => /[ \t"^&|<>()!]/.test(arg) ? `"${arg.replaceAll('"', '""')}"` : arg).join(" ");
      result = spawn(line, { ...options, shell: true });
    } else result = spawn("npm", args, options);
    if (!npmCli && result.error?.code === "ENOENT") throw new Error("npm was not found; install Node with npm and try again");
    if (result.error) throw new Error(`npm could not run: ${result.error.message}`);
    return result;
  };
  return {
    latest() {
      const r = call(["view", PACKAGE, "version", "--json"], 30_000);
      const version = r.status === 0 ? parseNpmVersion(r.stdout) : null;
      if (!version) throw new Error(`could not check the latest version of ${PACKAGE} on npm; nothing was changed`);
      return version;
    },
    globalRoot() {
      const r = call(["root", "-g"], 15_000);
      const root = r.status === 0 ? String(r.stdout ?? "").trim().split(/\r?\n/).filter(Boolean).pop() : null;
      return root || null;
    },
    stage(version, work) {
      const r = call(["install", "--prefix", work, "--global=false", "--no-save", "--package-lock=false",
        "--ignore-scripts", "--no-audit", "--no-fund", "--prefer-online", `${PACKAGE}@${version}`], 180_000);
      if (r.status !== 0) throw new Error(`could not download ${PACKAGE}@${version} from npm; nothing was changed`);
      const root = join(work, "node_modules", ...PACKAGE.split("/"));
      if (packageVersion(root) !== version) throw new Error(`npm did not stage ${PACKAGE}@${version}; nothing was changed`);
      return root;
    },
    installGlobal(version) {
      const r = call(["install", "--global", `${PACKAGE}@${version}`, "--ignore-scripts", "--no-audit", "--no-fund", "--prefer-online"], 240_000);
      if (r.status !== 0) throw new Error(`npm could not update the global ${PACKAGE} install`);
    },
  };
}

function message(error) {
  const text = error instanceof Error ? error.message : String(error ?? "");
  return text.split(/\r?\n/).find(Boolean)?.slice(0, 400) ?? "";
}

function parseJson(text) {
  const lines = String(text ?? "").trim().split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) {
    try { const value = JSON.parse(lines.slice(i).join("\n")); if (value && typeof value === "object") return value; } catch { /* keep looking */ }
  }
  return null;
}

function runTarget(spawn, root, args, env) {
  return spawn(process.execPath, [join(root, "bin", "herdgate.mjs"), ...args], {
    cwd: root, env, encoding: "utf8", timeout: 180_000, windowsHide: true, maxBuffer: 8 * 1024 * 1024,
  });
}

async function updateTuiAgents({ spawn, targetRoot, env, herdr }) {
  let current;
  try {
    const { plugins } = await herdr.json(["plugin", "list", "--plugin", AGENTS_ID, "--json"]);
    if (!Array.isArray(plugins)) throw new Error("Herdr returned an invalid plugin list");
    current = plugins.find(plugin => plugin.plugin_id === AGENTS_ID);
  } catch {
    return { status: "skipped", reason: "Herdr's plugin registry could not be read; check that herdr is installed and run herdgate update again" };
  }
  if (!current) return { status: "skipped", reason: "Herdgate Agents is not installed in Herdr TUI" };
  // Keep a plugin the owner disabled disabled. The installer refreshes an already-owned Pi inbox
  // without adding one to a machine that never opted in.
  const args = ["agents", "install", ...(current.enabled === false ? ["--disabled"] : [])];
  const result = runTarget(spawn, targetRoot, args, env);
  if (result.error) return { status: "failed", message: `could not run the updated CLI: ${message(result.error) || "spawn failed"}` };
  const answer = result.status === 0 ? parseJson(result.stdout) : null;
  if (result.status !== 0 || answer?.pluginId !== AGENTS_ID) {
    const said = message(result.stderr) || message(result.stdout) || "Agents installer failed";
    return { status: "failed", message: said };
  }
  return { status: answer.changed ? "updated" : "current", enabled: answer.enabled !== false,
    ...(answer.pruned?.length ? { pruned: answer.pruned.length } : {}),
    ...(answer.piReloadRequired ? { piReloadRequired: true } : {}) };
}

function updateAppAgents({ spawn, targetRoot, env }) {
  const result = runTarget(spawn, targetRoot, ["agents", "install", "--app"], env);
  if (result.error) return { status: "failed", message: `could not run the updated CLI: ${message(result.error) || "spawn failed"}` };
  const answer = result.status === 0 ? parseJson(result.stdout) : null;
  if (result.status !== 0 || answer?.pluginId !== AGENTS_ID || answer?.environment !== "core") {
    const said = message(result.stderr) || message(result.stdout) || "Agents App installer failed";
    return { status: "failed", message: said };
  }
  return { status: answer.changed ? "updated" : "current", environment: "core", enabled: true,
    ...(answer.pruned?.length ? { pruned: answer.pruned.length } : {}),
    ...(answer.piReloadRequired ? { piReloadRequired: true } : {}) };
}

async function updateAgents({ spawn, targetRoot, env, herdr, appInstalled = false }) {
  const tui = await updateTuiAgents({ spawn, targetRoot, env, herdr });
  if (!appInstalled) return tui;
  let app;
  try {
    app = updateAppAgents({ spawn, targetRoot, env });
  } catch (error) {
    app = { status: "failed", message: message(error) };
  }
  const parts = [tui, app];
  const failed = parts.find(part => part.status === "failed");
  const status = failed ? "failed" : parts.some(part => part.status === "updated") ? "updated" : "current";
  return {
    status, ...(failed ? { message: failed.message } : {}),
    ...(tui.enabled !== undefined ? { enabled: tui.enabled } : {}),
    ...(parts.some(part => part.piReloadRequired) ? { piReloadRequired: true } : {}),
    ...(tui.pruned || app.pruned ? { pruned: (tui.pruned ?? 0) + (app.pruned ?? 0) } : {}),
    tui, app,
  };
}

function updateMods({ spawn, targetRoot, env }) {
  const result = runTarget(spawn, targetRoot, ["mods", "update", "--json"], env);
  if (result.error) return { status: "failed", message: `could not run the updated CLI: ${message(result.error) || "spawn failed"}` };
  const report = parseJson(result.stdout);
  if (!report || !Array.isArray(report.packages)) {
    return { status: "failed", message: message(result.stderr) || message(result.stdout) || "mods update did not answer with JSON" };
  }
  const packages = report.packages.map(entry => entry.package);
  if (result.status !== 0) {
    const failedChecks = (report.check ?? []).filter(entry => entry.fail).map(entry => entry.id).filter(Boolean);
    return { status: "failed", packages, message: failedChecks.length ? `updated files, but Herdr checks failed for ${failedChecks.join(", ")}` : "Herdr checks or the layout failed; see herdgate mods update" };
  }
  return { status: packages.length ? "updated" : "current", packages };
}

function printReport(io, opts, report) {
  if (opts.json) { io.log(JSON.stringify(report, null, 2)); return; }
  const relationText = report.relation === "behind" ? `latest ${report.latest} is available` : report.relation === "ahead" ? `ahead of npm latest ${report.latest}` : `latest ${report.latest}`;
  io.log(`Herdgate ${report.current} · ${relationText}`);
  if (opts.check) {
    io.log(`  CLI: ${report.install}${report.plan.cli ? ` — ${report.plan.cli}` : ""}`);
    for (const line of report.plan.components) io.log(`  ${line}`);
    if (!report.plan.cli && !report.plan.components.length) io.log("  Nothing to apply.");
    return;
  }
  const cli = report.cli;
  const cliText = cli.status === "updated" ? `updated to ${report.target}`
    : cli.status === "current" ? `already ${report.current}`
    : cli.status === "ahead" ? `kept ${report.current}`
    : cli.status === "manual" ? `not replaced — ${cli.message}`
    : cli.status === "skipped" ? "not changed"
    : `failed — ${cli.message}`;
  io.log(`  CLI (${cli.kind}): ${cliText}`);
  const line = (name, item, detail) => {
    if (item.status === "skipped") io.log(`  ${name}: skipped — ${item.reason}`);
    else if (item.status === "failed") io.log(`  ${name}: failed — ${item.message}`);
    else io.log(`  ${name}: ${item.status === "updated" ? "updated" : "already current"}${detail ? ` — ${detail}` : ""}`);
  };
  if (report.agents && report.agents.app) {
    line("Agents (Herdr TUI)", report.agents.tui, report.agents.tui?.piReloadRequired ? "reload Pi to apply the inbox update" : "");
    line("Agents (Herdr App)", report.agents.app, report.agents.app.piReloadRequired ? "reload Pi to apply the inbox update" : "");
  } else if (report.agents) line("Agents (Herdr TUI)", report.agents, report.agents.piReloadRequired ? "reload Pi to apply the inbox update" : "");
  if (report.mods) line("Mods (Herdr App)", report.mods, report.mods.packages?.length ? report.mods.packages.join(", ") : "");
  if (report.ok) io.log("Update complete.");
  else io.log("Update finished with items that need attention; the details above say what was left unchanged or failed.");
}

export async function run(args, env, io, deps = {}) {
  const opts = parseArgs(args);
  if (opts.help) { io.log(USAGE); return 0; }
  const root = resolve(deps.root ?? ROOT);
  const current = deps.version ?? packageVersion(root) ?? pkgVersion();
  if (!versionParts(current)) throw new Error(`current Herdgate version is not readable; refusing to update`);
  const spawn = deps.spawn ?? spawnSync;
  const npm = deps.npm ?? createNpm(spawn, env);
  let latest;
  try { latest = await npm.latest(); } catch (error) { throw new Error(message(error) || "could not check the latest Herdgate version"); }
  const cmp = compareVersions(current, latest);
  if (cmp === null) throw new Error(`cannot compare current version "${current}" with npm latest "${latest}"`);
  const relation = cmp < 0 ? "behind" : cmp > 0 ? "ahead" : "current";

  const installRoot = standaloneRoot(root);
  let kind = installRoot ? { kind: "standalone", installRoot } : { kind: "other" };
  if (!installRoot && typeof npm.globalRoot === "function") {
    try {
      const globalRoot = await npm.globalRoot();
      if (globalRoot && existsSync(root)) {
        const globalPackage = join(globalRoot, ...PACKAGE.split("/"));
        if (existsSync(globalPackage) && samePath(realpathSync(root), realpathSync(globalPackage))) kind = { kind: "npm-global", globalRoot };
      }
    } catch { /* unknown install kind is reported as unmanaged, never guessed */ }
  }

  const appAgentsInstalled = deps.appAgentsInstalled !== undefined
    ? Boolean(deps.appAgentsInstalled)
    : Boolean((env.HOME || env.USERPROFILE) && appInboxInstalled(env));

  const plan = { cli: null, components: [] };
  if (relation === "behind") {
    if (!opts.self) plan.cli = "not replaced (--no-self)";
    else if (kind.kind === "standalone") plan.cli = "switch the managed standalone CLI to the new release";
    else if (kind.kind === "npm-global") plan.cli = "update the global npm install";
    else plan.cli = "not managed by this command — update the package with npm or git";
  }
  if (opts.agents) plan.components.push("Agents (Herdr TUI + App): refresh installed plugins and inboxes");
  if (opts.mods) plan.components.push("Mods (Herdr App): update installed Mods");

  if (opts.check) {
    const report = { ok: true, check: true, current, latest, relation, install: kind.kind, plan };
    printReport(io, opts, report);
    return 0;
  }

  let work = null, targetRoot = root, targetVersion = current;
  const needsTarget = opts.agents || opts.mods || (opts.self && (kind.kind === "standalone" || kind.kind === "npm-global"));
  try {
    if (relation === "behind" && needsTarget) {
      work = mkdtempSync(join(tmpdir(), "herdgate-update-"));
      targetRoot = await npm.stage(latest, work);
      targetVersion = packageVersion(targetRoot);
      if (targetVersion !== latest) throw new Error(`npm staged an unexpected Herdgate version; nothing was changed`);
    }
    const report = { ok: true, current, latest, relation, target: targetVersion, install: kind.kind, cli: null, agents: null, mods: null };
    if (relation !== "behind") {
      report.cli = { kind: kind.kind, status: relation };
    } else if (!opts.self) {
      report.cli = { kind: kind.kind, status: "skipped", reason: "--no-self" };
    } else if (kind.kind === "other") {
      report.cli = { kind: kind.kind, status: "manual", message: "this copy is a checkout or unmanaged package; update it with npm or git" };
    } else if (kind.kind === "standalone") {
      const defaultWindowsRoot = process.platform === "win32" && env.LOCALAPPDATA ? resolve(env.LOCALAPPDATA, "Herdgate", "cli") : null;
      const installArgs = defaultWindowsRoot && samePath(kind.installRoot, defaultWindowsRoot)
        ? ["install", "--no-path"] : ["install", "--root", kind.installRoot];
      const result = runTarget(spawn, targetRoot, installArgs, { ...env, HERDGATE_NO_PI_SKILLS: "1", HERDGATE_NO_SKILLS: "1" });
      const installed = packageVersion(join(kind.installRoot, "command"));
      if (result.error || result.status !== 0 || installed !== targetVersion) {
        report.cli = { kind: kind.kind, status: "failed", message: result.error ? (message(result.error) || "installer could not run") : (message(result.stderr) || message(result.stdout) || "installer did not switch the command") };
      } else report.cli = { kind: kind.kind, status: "updated", from: current, to: targetVersion };
    } else {
      try {
        await npm.installGlobal(latest);
        const installed = packageVersion(join(kind.globalRoot, ...PACKAGE.split("/")));
        if (installed !== targetVersion) throw new Error("npm reported success but the global Herdgate package is not at the new version");
        report.cli = { kind: kind.kind, status: "updated", from: current, to: targetVersion };
      } catch (error) { report.cli = { kind: kind.kind, status: "failed", message: message(error) || "could not update the global npm install" }; }
    }
    if (report.cli.status === "failed" || report.cli.status === "manual") report.ok = false;

    if (!opts.agents) report.agents = { status: "skipped", reason: "--no-agents" };
    else {
      try { report.agents = await updateAgents({ spawn, targetRoot, env, herdr: deps.herdr ?? herdrCli(env), appInstalled: appAgentsInstalled }); }
      catch (error) { report.agents = { status: "failed", message: message(error) }; }
    }
    if (report.agents.status === "failed") report.ok = false;

    if (!opts.mods) report.mods = { status: "skipped", reason: "--no-mods" };
    else {
      try { report.mods = updateMods({ spawn, targetRoot, env }); }
      catch (error) { report.mods = { status: "failed", message: message(error) }; }
    }
    if (report.mods.status === "failed") report.ok = false;

    printReport(io, opts, report);
    return report.ok ? 0 : 1;
  } finally {
    if (work) rmSync(work, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
}
