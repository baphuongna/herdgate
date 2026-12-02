// Explicit opt-in only. Never link a checkout, npm cache, or a publisher's
// mutable `current` symlink as the durable Herdr installation.
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, normalize, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { herdrCli, ID } from "./herdr.mjs";

const assets = [
  "README.md", "herdr-plugin.toml", "server/control.mjs", "server/herdr.mjs", "server/index.mjs",
  "server/delegate.mjs", "server/install.mjs", "server/layout.mjs", "server/panel.mjs", "server/pi-inbox.mjs", "server/recall.mjs", "server/report.mjs", "server/return.mjs", "server/state.mjs", "server/transcript.mjs",
  "server/config.mjs", "server/lifecycle.mjs", "server/policy.mjs", "server/worktree.mjs",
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

function piLoader(env) {
  const override = env.PI_CODING_AGENT_DIR;
  const home = homedir();
  const dir = override ? resolve(override === "~" ? home : /^~[\\/]/.test(override) ? join(home, override.slice(2)) : override)
    : join(home, ".pi", "agent");
  return join(dir, "extensions", "herdgate-agents-inbox.js");
}

function loaderSource(bundlePath) {
  const specifier = JSON.stringify(pathToFileURL(join(bundlePath, "server", "pi-inbox.mjs")).href);
  return `// Herdgate Agents managed Pi inbox v1\nexport { default } from ${specifier};\n`;
}

function ownedLoader(file, root) {
  if (!stat(file)?.isFile()) return null;
  const source = readFileSync(file, "utf8");
  try {
    const specifier = /^export \{ default \} from (".+");$/m.exec(source)?.[1];
    const target = fileURLToPath(JSON.parse(specifier));
    const path = dirname(dirname(target));
    return pathKey(dirname(path)) === pathKey(root) && releaseName.test(basename(path)) && source === loaderSource(path) ? source : null;
  } catch { return null; }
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

export async function installCommand(command, args, env) {
  if (args.length && (command !== "install" || new Set(args).size !== args.length || args.some(arg => !["--disabled", "--with-pi"].includes(arg)))) {
    throw new Error("Use agents install [--disabled] [--with-pi] or agents uninstall");
  }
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
    const previousLoader = ownedLoader(loader, root);
    const withPi = args.includes("--with-pi");
    if (withPi && stat(loader) && !previousLoader) throw new Error(`Pi inbox extension was installed separately or changed; left untouched: ${loader}`);
    if (command === "uninstall") {
      if (current) {
        // `plugin uninstall` can also unregister a local plugin with no
        // running server. Herdr leaves all source, config and state in place.
        await herdr.text(["plugin", "uninstall", ID]);
        if (await registration(herdr)) throw new Error("Herdgate Agents is still registered in Herdr");
      }
      if (previousLoader) rmSync(loader);
      return { pluginId: ID, installed: false, changed: Boolean(current || previousLoader) };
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
    return { pluginId: ID, installed: true, enabled, version: plugin.version, path, changed: !unchanged || changedPi,
      ...(source ? { piInbox: loader, ...(changedPi ? { piReloadRequired: true } : {}) } : {}) };
  } finally { rmdirSync(lock); }
}
