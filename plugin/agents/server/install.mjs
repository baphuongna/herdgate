// Explicit opt-in only. Never link a checkout, npm cache, or a publisher's
// mutable `current` symlink as the durable Herdr installation.
import { createHash } from "node:crypto";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, normalize, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { herdrCli, ID } from "./herdr.mjs";
import { corePaths } from "./core.mjs";

const assets = [
  "README.md", "herdr-plugin.toml", "server/control.mjs", "server/herdr.mjs", "server/index.mjs", "server/guide.mjs",
  "server/delegate.mjs", "server/render.mjs", "server/install.mjs", "server/layout.mjs", "server/panel.mjs", "server/pi-inbox.mjs", "server/recall.mjs", "server/report.mjs", "server/return.mjs", "server/state.mjs", "server/transcript.mjs",
  "server/config.mjs", "server/lifecycle.mjs", "server/policy.mjs", "server/worktree.mjs", "server/snapshot.mjs", "server/verify-proof.mjs", "server/run-trace.mjs", "server/handoffs.mjs", "server/review-index.mjs", "server/milestone-index.mjs",
  "server/tables.mjs", "server/driver.mjs", "server/identity.mjs", "server/runner.mjs", "server/teams-config.mjs", "server/team.mjs", "server/bus.mjs", "server/team-cli.mjs",
  "server/team-git.mjs", "server/charter.mjs", "server/team-flow.mjs", "server/team-watch.mjs", "server/team-board.mjs", "server/memory.mjs", "server/session-handoff.mjs",
  // herdgate-teams step 3: the Claude driver, its hooks, /herd, the MCP server and the owner channel.
  "server/claude-transcript.mjs", "server/claude-member.mjs", "server/claude-hook.mjs", "server/herd.mjs", "server/herdgate-mcp.mjs", "server/team-context.mjs",
  // herdgate-teams step 5: the Supervisor, token budgets and the watcher.
  "server/supervisor.mjs", "server/budget.mjs", "server/watcher.mjs",
  // Codex and agy drivers, transcripts and agy hooks.
  "server/member-files.mjs", "server/codex-member.mjs", "server/codex-transcript.mjs", "server/agy-member.mjs", "server/agy-transcript.mjs", "server/agy-hook.mjs",
  // Herdr App / herdr-core (hc) backend.
  "server/core.mjs", "server/core-scan.mjs",
  // The process table used by identity and Core on every platform (Windows and macOS included).
  "server/proctable.mjs",
];
const bundle = fileURLToPath(new URL("../", import.meta.url));
const releaseName = /^bundle-[0-9a-f]{32}$/;
const stamp = ".herdgate-agents-bundle";

function stat(path) {
  try { return lstatSync(path); }
  catch (error) { if (error.code === "ENOENT") return null; throw error; }
}

function pathKey(path) {
  const value = normalize(path);
  // Win32 and native applications can report the same path with or without
  // the extended-length prefix. The plugin registration is case insensitive.
  return process.platform === "win32"
    ? value.replace(/^\\\\\?\\UNC\\/i, "\\\\").replace(/^\\\\\?\\(?=[a-z]:\\)/i, "").toLowerCase()
    : value;
}

function managed(root, plugin) {
  const path = plugin.plugin_root;
  return plugin.source?.kind === "local" && typeof path === "string" && isAbsolute(path)
    && pathKey(dirname(path)) === pathKey(root) && releaseName.test(basename(path));
}

function protect(root, plugin) {
  if (plugin && !managed(root, plugin)) {
    throw new Error(`Plugin ${ID} was installed separately; left untouched. Use Herdr to remove that registration first.`);
  }
}

function stage(root) {
  // A Herdr PTY can resolve bare `node` differently from a plugin action
  // (notably with NVM and a system Node too old for node:sqlite). Both must
  // use the same already validated executable, without editing server PATH.
  const node = JSON.stringify(realpathSync(process.execPath));
  const files = assets.map(name => {
    const bytes = readFileSync(join(bundle, name));
    if (name !== "herdr-plugin.toml") return [name, bytes];
    return [name, Buffer.from(bytes.toString("utf8").replace(/^command = \["node",/gm, () => `command = [${node},`))];
  });
  const hash = createHash("sha256");
  for (const [name, bytes] of files) hash.update(`${name}\0${bytes.length}\0`).update(bytes);
  const digest = hash.digest("hex");
  const path = join(root, `bundle-${digest.slice(0, 32)}`);
  if (stat(path)) {
    if (!stat(path).isDirectory() || !stat(join(path, "server"))?.isDirectory()
      || !stat(join(path, stamp))?.isFile() || readFileSync(join(path, stamp), "utf8") !== `${digest}\n`
      || files.some(([name, bytes]) => !stat(join(path, name))?.isFile() || !bytes.equals(readFileSync(join(path, name))))) {
      throw new Error(`Installed Agents bundle was modified; not overwriting ${path}`);
    }
    return path;
  }
  const pending = mkdtempSync(join(root, ".stage-"));
  try {
    mkdirSync(join(pending, "server"), { mode: 0o700 });
    for (const [name, bytes] of files) writeFileSync(join(pending, name), bytes, { flag: "wx", mode: 0o600 });
    writeFileSync(join(pending, stamp), digest + "\n", { flag: "wx", mode: 0o600 });
    renameSync(pending, path);
    return path;
  } finally { rmSync(pending, { recursive: true, force: true }); }
}

async function registration(herdr) {
  const { plugins } = await herdr.json(["plugin", "list", "--plugin", ID, "--json"]);
  if (!Array.isArray(plugins)) throw new Error("Herdr did not return the plugin registry");
  return plugins.find(plugin => plugin.plugin_id === ID);
}

export function piLoader(env = process.env) {
  const override = env.PI_CODING_AGENT_DIR;
  const home = env.HOME || homedir();
  const dir = override ? resolve(override === "~" ? home : /^~[\\/]/.test(override) ? join(home, override.slice(2)) : override)
    : join(home, ".pi", "agent");
  return join(dir, "extensions", "herdgate-agents-inbox.js");
}

function loaderSource(bundlePath) {
  const specifier = JSON.stringify(pathToFileURL(join(bundlePath, "server", "pi-inbox.mjs")).href);
  return `// Herdgate Agents managed Pi inbox v1\nexport { default } from ${specifier};\n`;
}

/** The managed bundle a Pi loader points at, or null: only a stamped release bundle with an exact generated loader. */
function loaderBundle(file) {
  if (!stat(file)?.isFile()) return null;
  const source = readFileSync(file, "utf8");
  try {
    const specifier = /^export \{ default \} from (".+");$/m.exec(source)?.[1];
    const target = fileURLToPath(JSON.parse(specifier));
    const path = dirname(dirname(target));
    if (!releaseName.test(basename(path)) || !stat(join(path, stamp))?.isFile() || source !== loaderSource(path)) return null;
    return { source, bundle: path };
  } catch { return null; }
}

function ownedLoader(file, root) {
  const info = loaderBundle(file);
  return info && pathKey(dirname(info.bundle)) === pathKey(root) ? info.source : null;
}

/** Whether this environment's Pi installation has Herdgate's managed inbox (TUI or App). */
export function hasManagedPiInbox(env = process.env) {
  const info = loaderBundle(piLoader(env));
  return Boolean(info && stat(join(info.bundle, "server", "pi-inbox.mjs"))?.isFile() && stat(join(info.bundle, "server", "core.mjs"))?.isFile());
}

/** Whether the Pi inbox this environment loads belongs to the managed Herdr App (Core) bundle. */
export function appInboxInstalled(env = process.env) {
  const info = loaderBundle(piLoader(env));
  return Boolean(info && pathKey(dirname(info.bundle)) === pathKey(coreRoot(env))
    && stat(join(info.bundle, "server", "core.mjs"))?.isFile());
}

function writeLoader(file, source) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const pending = mkdtempSync(join(dirname(file), ".herdgate-agents-"));
  try {
    const staged = join(pending, "loader");
    writeFileSync(staged, source, { flag: "wx", mode: 0o600 });
    renameSync(staged, file);
  } finally { rmSync(pending, { recursive: true, force: true }); }
}

// A `herdgate` on PATH for shells that lack the npm bin directory (Pi's bash
// tool, hooks, systemd units): a two-line sh script that execs this Node and
// the CLI entry that ran the install. It names the entry it was written for;
// when that moves or goes, it says so instead of running something else.
const SHIM_MARK = "# Herdgate Agents shim";
export const DEFAULT_SHIM_DIR = join(homedir(), ".local", "bin");
const shellQuote = value => `'${String(value).replace(/'/g, `'\\''`)}'`;
export const shimFile = (dir = DEFAULT_SHIM_DIR) => join(dir, "herdgate");
export function writeShim(dir, entry) {
  const file = shimFile(dir);
  const before = existsSync(file) ? readFileSync(file, "utf8") : null;
  if (before !== null && !before.includes(SHIM_MARK)) throw new Error(`${file} already exists and was not written by herdgate agents; left untouched`);
  const real = existsSync(entry) ? realpathSync(entry) : null;
  if (!real || basename(real) !== "herdgate.mjs") throw new Error(`Run install from the herdgate CLI (node bin/herdgate.mjs) to write a shim; ${entry} is not its entry`);
  mkdirSync(dir, { recursive: true });
  const body = `#!/bin/sh
${SHIM_MARK} — written by: herdgate agents install --shim (removed by: herdgate agents uninstall --shim)
[ -f ${shellQuote(real)} ] || { echo "herdgate: ${real} is gone; run herdgate agents install --shim from the new checkout" >&2; exit 127; }
exec ${shellQuote(process.execPath)} ${shellQuote(real)} "$@"
`;
  if (body !== before) {
    writeFileSync(file, body, { mode: 0o755 });
    chmodSync(file, 0o755); // a umask must not make the shim unusable to the group or others
  }
  return { file, changed: body !== before };
}
export function removeShim(dir = DEFAULT_SHIM_DIR) {
  const file = shimFile(dir);
  if (!existsSync(file)) return { file, removed: false };
  if (!readFileSync(file, "utf8").includes(SHIM_MARK)) throw new Error(`${file} was not written by herdgate agents; left untouched`);
  rmSync(file);
  return { file, removed: true };
}

function versionOf(bundlePath) {
  try { return /^version\s*=\s*"([^"]+)"/m.exec(readFileSync(join(bundlePath, "herdr-plugin.toml"), "utf8"))?.[1] ?? null; }
  catch { return null; }
}

function coreRoot(env) {
  return join(corePaths(env).config, "herdgate-bundled");
}

async function coreInstall(args, env, shimDir) {
  if (args.includes("--disabled")) throw new Error("--disabled is for the Herdr TUI plugin; agents install --app installs the Herdr App Pi inbox");
  const [major, minor] = process.versions.node.split(".").map(Number);
  if (major < 22 || (major === 22 && minor < 13)) throw new Error("Herdgate Agents requires Node.js 22.13 or newer");
  const root = coreRoot(env);
  try { mkdirSync(root, { recursive: true, mode: 0o700 }); }
  catch (error) { if (error.code !== "EEXIST") throw error; }
  if (!stat(root)?.isDirectory()) throw new Error(`Expected a real Agents bundle directory: ${root}`);
  const lock = join(root, ".installing");
  try { mkdirSync(lock, { mode: 0o700 }); }
  catch (error) {
    if (error.code !== "EEXIST") throw error;
    throw new Error(`Another Agents install/uninstall is running, or left a stale lock: ${lock}`);
  }
  try {
    const path = stage(root);
    const loader = piLoader(env);
    const previous = loaderBundle(loader);
    if (stat(loader) && !previous) throw new Error(`Pi inbox extension was installed separately or changed; left untouched: ${loader}`);
    const source = loaderSource(path);
    const changedPi = source !== previous?.source;
    if (changedPi) writeLoader(loader, source);
    const shim = args.includes("--shim") ? writeShim(shimDir, env.HERDGATE_ENTRY ?? resolve(process.argv[1] ?? "")) : null;
    const pruned = pruneBundles(root, [path, previous?.bundle]);
    return {
      environment: "core", pluginId: ID, installed: true, enabled: true, version: versionOf(path), path,
      changed: changedPi || Boolean(shim?.changed),
      ...(shim ? { shim: shim.file, shimChanged: shim.changed } : {}),
      piInbox: loader, ...(changedPi ? { piReloadRequired: true } : {}),
      ...(pruned?.length ? { pruned } : {}),
    };
  } finally { rmSync(lock, { recursive: true, force: true }); }
}

function coreUninstall(args, env, shimDir) {
  const root = coreRoot(env);
  const loader = piLoader(env);
  const previous = loaderBundle(loader);
  const owned = Boolean(previous && pathKey(dirname(previous.bundle)) === pathKey(root));
  if (owned) rmSync(loader);
  const shim = args.includes("--shim") ? removeShim(shimDir) : null;
  return {
    environment: "core", pluginId: ID, installed: false,
    changed: Boolean(owned || shim?.removed),
    ...(shim ? { shim: shim.file, shimRemoved: shim.removed } : {}),
  };
}

export async function installCommand(command, args, env) {
  const flags = ["--disabled", "--with-pi", "--shim", "--shim-dir", "--app"];
  const shimAt = args.indexOf("--shim-dir");
  const shimValue = shimAt === -1 ? null : args[shimAt + 1];
  const rest = shimAt === -1 ? args : args.filter((_, index) => index !== shimAt + 1);
  const allowedUninstall = ["--shim", "--shim-dir", "--app"];
  if (rest.length && (command === "uninstall" ? rest.some(arg => !allowedUninstall.includes(arg)) || new Set(rest).size !== rest.length : command !== "install" || new Set(rest).size !== rest.length || rest.some(arg => !flags.includes(arg)))) {
    throw new Error(command === "uninstall" ? "Use agents uninstall [--shim [--shim-dir <dir>]] [--app]" : "Use agents install [--disabled] [--with-pi] [--shim [--shim-dir <dir>]] [--app] or agents uninstall [--shim [--shim-dir <dir>]] [--app]");
  }
  if (shimAt !== -1 && (shimValue === undefined || shimValue.startsWith("--") || !args.includes("--shim") || !isAbsolute(shimValue))) {
    throw new Error("Give --shim-dir as an absolute directory, together with --shim");
  }
  if (args.includes("--app") && args.includes("--disabled")) throw new Error("--disabled is for the Herdr TUI plugin; agents install --app installs the Herdr App Pi inbox");
  const shimDir = shimAt === -1 ? DEFAULT_SHIM_DIR : shimValue;
  if (args.includes("--app")) return command === "install" ? coreInstall(args, env, shimDir) : coreUninstall(args, env, shimDir);
  if (command === "install") {
    const [major, minor] = process.versions.node.split(".").map(Number);
    if (major < 22 || (major === 22 && minor < 13)) throw new Error("Herdgate Agents requires Node.js 22.13 or newer");
  }
  const herdr = herdrCli(env);
  const config = (await herdr.text(["plugin", "config-dir", ID])).trim();
  if (!isAbsolute(config)) throw new Error("Herdr did not return an absolute plugin config directory");
  const root = join(realpathSync(config), "herdgate-bundled");
  try { mkdirSync(root, { mode: 0o700 }); }
  catch (error) { if (error.code !== "EEXIST") throw error; }
  if (!stat(root)?.isDirectory()) throw new Error(`Expected a real Agents bundle directory: ${root}`);
  const lock = join(root, ".installing");
  try { mkdirSync(lock, { mode: 0o700 }); }
  catch (error) {
    if (error.code !== "EEXIST") throw error;
    throw new Error(`Another Agents install/uninstall is running, or left a stale lock: ${lock}`);
  }
  try {
    const current = await registration(herdr);
    protect(root, current);
    const loader = piLoader(env);
    const previousOwned = ownedLoader(loader, root);
    const previousManaged = loaderBundle(loader);
    const previousLoader = previousManaged?.source ?? null;
    const withPi = args.includes("--with-pi");
    if (withPi && stat(loader) && !previousManaged) throw new Error(`Pi inbox extension was installed separately or changed; left untouched: ${loader}`);
    if (command === "uninstall") {
      if (current) {
        // `plugin uninstall` can also unregister a local plugin with no
        // running server. Herdr leaves all source, config and state in place.
        await herdr.text(["plugin", "uninstall", ID]);
        if (await registration(herdr)) throw new Error("Herdgate Agents is still registered in Herdr");
      }
      if (previousOwned) rmSync(loader);
      const shim = args.includes("--shim") ? removeShim(shimDir) : null;
      return { pluginId: ID, installed: false, changed: Boolean(current || previousOwned || shim?.removed), ...(shim ? { shim: shim.file, shimRemoved: shim.removed } : {}) };
    }
    const path = stage(root);
    const enabled = !args.includes("--disabled");
    const unchanged = current && pathKey(current.plugin_root) === pathKey(path) && current.enabled === enabled;
    const plugin = unchanged ? current : (await herdr.json(["plugin", "link", path, enabled ? "--enabled" : "--disabled"])).plugin;
    if (plugin?.plugin_id !== ID || !managed(root, plugin) || pathKey(plugin.plugin_root) !== pathKey(path) || plugin.enabled !== enabled) {
      throw new Error("Herdr did not confirm registration of the Agents bundle");
    }
    // Older releases remain in place for already-running panes and hooks.
    // Refresh an already opted-in Pi loader, but don't add a new one silently.
    const source = withPi || previousLoader ? loaderSource(path) : null;
    const changedPi = Boolean(source && source !== previousLoader);
    if (changedPi) writeLoader(loader, source);
    // The shim is written after the plugin is in place, and names this CLI's entry.
    const shim = args.includes("--shim") ? writeShim(shimDir, env.HERDGATE_ENTRY ?? resolve(process.argv[1] ?? "")) : null;
    // "Older releases remain in place" (above) was without end: 22/12/2026 found 26 of them, 25 MB, one in use.
    // The one just replaced and anything staged in the last day stay for panes that have not reloaded; older go.
    const pruned = pruneBundles(root, [path, current?.plugin_root]);
    return { pluginId: ID, installed: true, enabled, version: plugin.version, path, changed: !unchanged || changedPi || Boolean(shim?.changed),
      ...(shim ? { shim: shim.file } : {}), ...(source ? { piInbox: loader, ...(changedPi ? { piReloadRequired: true } : {}) } : {}),
      ...(pruned.length ? { pruned } : {}) };
  } finally { rmdirSync(lock); }
}

const DAY_MS = 86_400_000;

/**
 * Bundle directories under `root` other than `keep`, staged more than `graceMs` ago. Returns the names removed.
 * `list`, `stat` and `remove` are injectable for the tests.
 */
export function pruneBundles(root, keep, { now = Date.now(), graceMs = DAY_MS, list = p => readdirSync(p), stat = p => statSync(p), remove = p => rmSync(p, { recursive: true, force: true }) } = {}) {
  const kept = new Set(keep.filter(Boolean).map(pathKey));
  const pruned = [];
  let names; try { names = list(root); } catch { return pruned; }
  for (const name of names) {
    if (!releaseName.test(name) || kept.has(pathKey(join(root, name)))) continue;
    let staged; try { staged = stat(join(root, name)).mtimeMs; } catch { continue; }
    if (now - staged < graceMs) continue;
    remove(join(root, name));
    pruned.push(name);
  }
  return pruned;
}
