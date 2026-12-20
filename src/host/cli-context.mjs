// What the command modules share: where the package is, the app's home, whether this machine is
// paired, and the ways a command runs another file or an installed release. Every command module
// exports `run(args, env, console, { version, entry, command })` and takes from this what it needs.
import { existsSync, realpathSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { join, dirname, basename } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { readConfig } from "../../plugin/server/common.mjs";
import { resolveCloud } from "../../bin/cloud-config.mjs";

export const ROOT = fileURLToPath(new URL("../../", import.meta.url)); // <pkg>
export const BIN = join(ROOT, "bin"); // <pkg>/bin

export function arg(name, fallback = undefined) {
  const i = process.argv.indexOf(`--${name}`);
  return (i > 0 && process.argv[i + 1]) || fallback;
}

export function appHome() {
  const forced = arg("app-home");
  if (forced) return forced;
  if (process.env.HERDR_APP_HOME) return process.env.HERDR_APP_HOME;
  // herdr-app keeps the same home everywhere: ~/.config/herdr-app ("Home:" line in
  // `herdr-app --help`) — Windows included.
  return join(homedir(), ".config", "herdr-app");
}

export function runNode(file, args, env = process.env) {
  const child = spawnSync(process.execPath, [file, ...args], { env, stdio: "inherit", shell: false, windowsHide: true });
  if (child.error) throw child.error;
  process.exitCode = child.status ?? 1;
}


/** A long-running node child that must die with this process. `runNode` blocks in spawnSync,
 *  which cannot forward a signal: a SIGTERM to `cloud serve` killed only this wrapper and left
 *  the gate running with no parent (found by test/npm-pack-boot.test.ts, 2026-11-25). */
export async function runNodeAttached(file, args, env = process.env, nodeArgs = []) {
  const child = spawn(process.execPath, [...nodeArgs, file, ...args], { env, stdio: "inherit", shell: false, windowsHide: true });
  const forward = (signal) => () => {
    if (child.exitCode === null && child.signalCode === null) child.kill(signal);
  };
  process.once("SIGINT", forward("SIGINT"));
  process.once("SIGTERM", forward("SIGTERM"));
  process.once("SIGHUP", forward("SIGHUP"));
  await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", () => resolve());
  });
  process.exitCode = child.exitCode ?? 1;
}


export function runInstalledTui(args, useSavedProfile = false) {
  if (!process.env.LOCALAPPDATA) throw new Error("the TUI publisher CLI is for Windows (%LOCALAPPDATA% is unset)");
  const root = join(process.env.LOCALAPPDATA, "Herdgate", "cli");
  const current = join(root, "current");
  if (!existsSync(current)) throw new Error("run herdgate install-tui first");
  const release = realpathSync(current);
  const releases = realpathSync(join(root, "releases"));
  const key = (p) => process.platform === "win32" ? p.toLowerCase() : p;
  if (!/^tui-[a-f0-9]{16}$/.test(basename(release)) || key(dirname(release)) !== key(releases)) {
    throw new Error("current does not point to an installed release; rerun install-tui");
  }
  runNode(join(release, "windows", useSavedProfile ? "setup-tui.mjs" : "cli.mjs"), args);
}


export function pairedConfig() {
  const base = join(appHome(), "herdgate");
  const config = join(base, "config");
  return { base, config, current: readConfig(join(config, "herdgate.env")) };
}

export function checkCloud(origin) {
  const { current } = pairedConfig();
  if (current.HERDGATE_ROOM_TOKEN && origin && resolveCloud(current.HERDGATE_URL) !== origin) {
    throw new Error("this machine is already paired to another cloud; adding a cloud does not move a pairing");
  }
  return Boolean(current.HERDGATE_ROOM_TOKEN);
}
