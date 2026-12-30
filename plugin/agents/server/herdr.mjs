import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { promisify } from "node:util";
import { setTimeout as delay } from "node:timers/promises";

export const ID = "dev.herdgate.agents";
const exec = promisify(execFile);

export class HerdrError extends Error {
  constructor(args, error) {
    let code;
    try { code = JSON.parse(error.stderr).error?.code; } catch { /* not an API error */ }
    const apiCode = typeof code === "string" && /^[a-z_]{1,60}$/.test(code) ? code : null;
    code = apiCode ?? (error.killed ? "timeout" : "command_failed");
    // execFile errors and Herdr's messages can echo the submitted brief.
    super(`Herdr ${args.slice(0, 2).join(" ")}: ${code}`);
    this.code = code;
    this.apiCode = apiCode;
  }
}

export function herdrCli(env) {
  // Herdr's installer puts `herdr` in `~/.local/bin`, and a desktop-session terminal — herdr-app's
  // own panes among them — can have a PATH without that folder. With no HERDR_BIN_PATH the plain
  // name is tried first, then the folders, so a read from a thin environment still finds Herdr.
  const name = process.platform === "win32" ? "herdr.exe" : "herdr";
  const home = env.HOME || homedir();
  const bins = env.HERDR_BIN_PATH ? [env.HERDR_BIN_PATH]
    : ["herdr", join(home, ".local", "bin", name), join("/usr/local/bin", name), join("/opt/homebrew/bin", name)];
  async function text(args, timeout = 5_000) {
    let error;
    for (const bin of bins) {
      try {
        const result = await exec(bin, args, { env, encoding: "utf8", timeout, maxBuffer: 16 * 1024 * 1024, windowsHide: true });
        return result.stdout;
      } catch (e) {
        error = e;
        // Only a program that was not there is worth another place to look; a Herdr that ran and refused is the answer.
        if (env.HERDR_BIN_PATH || e?.code !== "ENOENT") break;
      }
    }
    throw new HerdrError(args, error);
  }
  async function json(args, timeout) {
    const raw = await text(args, timeout);
    let value;
    try { value = JSON.parse(raw).result; } catch { /* do not leak raw terminal output */ }
    if (!value || typeof value !== "object") throw new Error(`Herdr ${args.slice(0, 2).join(" ")}: unexpected response`);
    return value;
  }
  return { text, json };
}

export function client(env) {
  const socket = env.HERDR_SOCKET_PATH;
  if (!socket || !isAbsolute(socket)) throw new Error("Use a Herdr pane with an explicit local HERDR_SOCKET_PATH");
  const key = createHash("sha256").update(process.platform === "win32" ? socket.toLowerCase() : socket).digest("hex");
  const cli = herdrCli(env);
  async function snapshot() {
    const { snapshot } = await cli.json(["api", "snapshot"]);
    if (![snapshot?.panes, snapshot?.agents, snapshot?.workspaces].every(Array.isArray)) {
      throw new Error("Herdr session snapshot is incomplete");
    }
    return snapshot;
  }
  return { ...cli, snapshot, key };
}

export function context(env, source) {
  if (source === "panel") return { workspace: env.HG_AGENTS_WORKSPACE, pane: env.HG_AGENTS_PANE, terminal: env.HG_AGENTS_PARENT_TERMINAL, tab: env.HG_AGENTS_PARENT_TAB };
  if (source === "action") {
    let data;
    try { data = JSON.parse(env.HERDR_PLUGIN_CONTEXT_JSON ?? "{}"); } catch { /* invalid invocation */ }
    return { workspace: data?.workspace_id, pane: data?.focused_pane_id, tab: data?.tab_id, source: data?.invocation_source };
  }
  return {};
}

export async function installedAgents(herdr) {
  const { plugins } = await herdr.json(["plugin", "list", "--plugin", ID, "--json"]);
  const plugin = plugins?.find(plugin => plugin.plugin_id === ID && plugin.enabled === true);
  if (!plugin) throw new Error("Herdgate Agents is not linked and enabled in Herdr. Enable the plugin or run herdgate agents install (add --with-pi for Pi inbox delivery)");
  if (!isAbsolute(plugin.plugin_root ?? "") || !plugin.actions?.some(action => action.id === "inbox-scan")) {
    throw new Error("Update the installed Herdgate Agents plugin for draft-safe Pi result delivery");
  }
  return plugin;
}

// Ordinary panes don't receive HERDR_PLUGIN_STATE_DIR. The installed plugin
// publishes the actual server-injected path on demand, without opening UI.
export async function paths(herdr, env, { publish = false } = {}) {
  const injected = env.HERDR_ENV === "1" && env.HERDR_PLUGIN_ID === ID;
  const config = injected ? env.HERDR_PLUGIN_CONFIG_DIR : (await herdr.text(["plugin", "config-dir", ID])).trim();
  if (typeof config !== "string" || !isAbsolute(config)) throw new Error("Herdr plugin config directory unavailable");
  const locator = join(config, `session-${herdr.key}.json`);
  let base = injected ? env.HERDR_PLUGIN_STATE_DIR : undefined;
  if (!injected) {
    if (!existsSync(locator)) {
      await herdr.json(["plugin", "action", "invoke", `${ID}.prepare`]);
      const deadline = performance.now() + 4_000;
      while (!existsSync(locator) && performance.now() < deadline) await delay(40);
      if (!existsSync(locator)) throw new Error("Herdgate Agents could not initialize this Herdr session; inspect the prepare action log");
    }
    const pointer = JSON.parse(readFileSync(locator, "utf8"));
    if (pointer?.v === 1) base = pointer.state;
  }
  if (typeof base !== "string" || !isAbsolute(base)) throw new Error("Herdr plugin state directory unavailable");
  if (publish && injected) {
    const file = `${locator}.${randomUUID()}.tmp`;
    try {
      writeFileSync(file, JSON.stringify({ v: 1, state: base }) + "\n", { flag: "wx", mode: 0o600 });
      renameSync(file, locator);
    } finally { rmSync(file, { force: true }); }
  }
  return { config, state: join(base, "sessions", herdr.key) };
}

// Plain terminal text can still contain C0/C1 or bidi controls. No agent
// output, paths or error messages may inject terminal control sequences.
export const plain = value => String(value ?? "").replace(/[\x00-\x08\x0B-\x1F\x7F-\x9F\u202A-\u202E\u2066-\u2069]/g, "");
