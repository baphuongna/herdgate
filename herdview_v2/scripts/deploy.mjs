#!/usr/bin/env node
// Deploy herdview_v2 (D27): its own systemd user unit, its own share directory and its own port.
// It was v1's scripts/deploy.mjs (gone with v1 on 2026-12-20) with three differences, and nothing else:
//   1. what is built and staged: `next build` (+ its postbuild), and `.next/` + `public/` + `package.json` + `next.config.ts`
//      go where v1 stages `dist/`. `next` itself is resolved from the checkout's node_modules at run time, so
//      the checkout stays on disk and pinned (run.sh refuses a checkout that moved).
//   2. its own names: unit `herdview-v2-operator.service`, share `~/.local/share/herdview-v2-operator`. v1's unit, share
//      and port 7847 are never read, written or restarted here.
//   3. no public verifier: v2's own probe (`--probe`) fetches `/`, `/manifest.webmanifest` and `/shell.json` from the
//      listener the unit starts and compares the shell id with the staged build.
//
//   node scripts/deploy.mjs --resident --checkout <herdview_v2/> --sha <sha> --dry-run      (always first)
//   node scripts/deploy.mjs --resident --checkout <herdview_v2/> --sha <sha> [--port 7485] [--origin <url>]
//   node scripts/deploy.mjs --expiry 2h [--share <dir>] [--dry-run]
//
// Never run under `env -i`: the build needs PATH to find node and npm.
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const MAX_WINDOW_MS = 2 * 60 * 60_000;
export const UNIT = "herdview-v2-operator.service";
export const DEFAULT_SHARE = join(homedir(), ".local/share/herdview-v2-operator");
export const HERDVIEW_V2 = fileURLToPath(new URL("../", import.meta.url)).replace(/[\\/]$/, "");
/** The operator refuses 7474 and 7475 (the direct loopback listeners); 7847 is v1's. This one is v2's own. */
export const DEFAULT_PORT = 7485;
const FORBIDDEN_PORTS = new Set([7474, 7475, 7847]);
const DEFAULT_UNIT_DIR = join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "systemd/user");
const RESIDENT_UNIT = "[Service]\nRestart=always\nRestartSec=3\n";
/** What the production server needs from the project directory besides `node_modules` (resolved from the checkout). */
export const STAGED = [".next", "public", "package.json", "next.config.ts"];
const residentDropIn = (unitDir) => join(unitDir, `${UNIT}.d`, "resident.conf");
const UNITS = { s: ["seconds", 1000], m: ["minutes", 60_000], h: ["hours", 3_600_000], d: ["days", 86_400_000] };

/** A resident deploy serves a pinned checkout: one outside the temp directory, on a named commit. */
function pinnedCheckout(cwd, sha, tmpRoot) {
  const real = existsSync(cwd) ? realpathSync(cwd) : cwd;
  const inside = (path) => { const flat = path.replace(/\\/g, "/"); return flat === tmpRoot || flat.startsWith(`${tmpRoot}/`); };
  if (inside(cwd) || inside(real)) throw new Error("--resident needs a pinned checkout outside /tmp");
  let pinned = sha;
  if (pinned === undefined) {
    const head = spawnSync("git", ["-C", real, "rev-parse", "HEAD"], { encoding: "utf8", timeout: 5000 });
    pinned = head.status === 0 ? head.stdout.trim() : "";
  }
  if (!/^[a-f0-9]{7,64}$/i.test(pinned)) throw new Error("--resident needs a checkout SHA (use --sha <sha> for a pinned export)");
  return { cwd: real, sha: pinned };
}

/** The sha a share is pinned to, or null when it has no `pinned` file. */
export function readPin(share) {
  try { return readFileSync(join(share, "pinned"), "utf8").trim() || null; } catch { return null; }
}

/** `2h`, `90m`, `45s`: the length of a window. Over two hours is refused. */
export function parseWindow(text) {
  const match = /^(\d{1,4})\s*([smhd])$/.exec(String(text ?? "").trim());
  if (!match) throw new Error("Give --expiry as a length: 90m, 2h (the server refuses a window over 2 h)");
  const [word, unit] = UNITS[match[2]];
  const ms = Number(match[1]) * unit;
  if (!(ms > 0)) throw new Error("--expiry must be longer than zero");
  if (ms > MAX_WINDOW_MS) throw new Error(`--expiry ${text} is over the ${MAX_WINDOW_MS / 3_600_000} h a window may stay open`);
  return { ms, text: `${Number(match[1])} ${word}` };
}

/** A port the unit may listen on: a free-standing loopback port that is not v1's or either direct listener. */
export function parsePort(text) {
  const port = Number(text);
  if (!Number.isSafeInteger(port) || port < 1024 || port > 65535) throw new Error(`--port ${text} is not a usable port`);
  if (FORBIDDEN_PORTS.has(port)) throw new Error(`--port ${port} belongs to v1 or to a direct listener; v2 takes its own`);
  return port;
}

/** A staged directory takes the place of the old one in two renames; a failed second one rolls back. */
export function swapDir(target, staging) {
  const old = `${target}.old-${process.pid}`;
  rmSync(old, { recursive: true, force: true });
  const hadOld = existsSync(target);
  if (hadOld) renameSync(target, old);
  try { renameSync(staging, target); }
  catch (error) { if (hadOld) renameSync(old, target); throw error; }
  rmSync(old, { recursive: true, force: true });
}

/** Copy the build into `staging`: the files in STAGED, and nothing else (no node_modules, no source). */
export function stageBuild(source, staging) {
  if (!existsSync(join(source, ".next", "BUILD_ID"))) throw new Error(`${source}/.next/BUILD_ID is missing: the build did not finish`);
  mkdirSync(staging, { recursive: true });
  for (const name of STAGED) {
    if (!existsSync(join(source, name))) throw new Error(`${join(source, name)} is missing; the server needs it at run time`);
    cpSync(join(source, name), join(staging, name), { recursive: true, filter: (path) => !/[\\/]\.next[\\/]cache([\\/]|$)/.test(path) });
  }
  // The compiled server chunks `require("next/...")` from where they sit, so the staged directory must see the checkout's
  // node_modules (measured: without the link every dynamic route answers 500). A link, not a copy: one `next` on disk.
  symlinkSync(join(source, "node_modules"), join(staging, "node_modules"), "junction");
}

export function plan({ expiry, resident = false, share = DEFAULT_SHARE, app = join(share, "app"), cwd = HERDVIEW_V2, checkout, sha, port = DEFAULT_PORT, unitDir = DEFAULT_UNIT_DIR, tmpRoot = "/tmp" }) {
  cwd = resolve(checkout ?? cwd);
  if (resident && expiry !== undefined) throw new Error("--resident and --expiry are mutually exclusive");
  if (resident) ({ cwd, sha } = pinnedCheckout(cwd, sha, tmpRoot));
  port = parsePort(port);
  const window = resident ? { ms: null, text: "resident" } : parseWindow(expiry);
  const previousPin = readPin(share);
  const moved = resident && previousPin !== null && !String(sha).startsWith(previousPin) && !previousPin.startsWith(String(sha));
  const pinMoved = moved ? [previousPin, String(sha)] : null;
  return { window, cwd, sha, port, previousPin, pinMoved, unitText: resident ? RESIDENT_UNIT : null, steps: [
    ...(pinMoved ? [`pin moves ${pinMoved[0]} -> ${pinMoved[1]}`] : []),
    `npm run build in ${cwd} (codegen, next build, postbuild)`,
    `stage ${STAGED.join(", ")} into ${app}.new-${process.pid} and swap it into ${app}`,
    `write ${join(share, "window")} = ${window.text}, ${join(share, "checkout")} = ${cwd}, ${join(share, "app-dir")} = ${app}, ${join(share, "port")} = ${port} and ${join(share, "node")} = ${process.execPath}`,
    `install ${join(share, "run.sh")} from scripts/operator-run.sh`,
    ...(resident ? [`write ${join(share, "pinned")} = ${sha}`, `install ${residentDropIn(unitDir)} (Restart=always, RestartSec=3)`, "systemctl --user daemon-reload"] : []),
    `systemctl --user restart ${UNIT}   (v1's herdview-operator.service is not touched)`,
    `probe http://127.0.0.1:${port}/ and compare /shell.json with ${join(app, ".next/shell/shell.json")}`,
  ] };
}

const defaultRun = (command, args, { cwd, env = process.env } = {}) => {
  const r = spawnSync(command, args, { cwd, env, stdio: "inherit" });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${command} ${args.join(" ")}: exit ${r.status}`);
  return { status: r.status };
};

/** The listener answers `/` and serves the shell id the staged build carries. */
export async function probe({ port, app, fetchImpl = fetch, wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), attempts = 20 }) {
  const staged = JSON.parse(readFileSync(join(app, ".next", "shell", "shell.json"), "utf8"));
  let last = "no answer";
  for (let i = 0; i < attempts; i++) {
    try {
      const shell = await fetchImpl(`http://127.0.0.1:${port}/shell.json`);
      if (shell.ok) {
        const served = await shell.json();
        if (served.version === staged.version) return { ok: true, id: served.version };
        last = `serves shell ${served.version}, the staged build is ${staged.version}`;
      } else last = `/shell.json answered ${shell.status}`;
    } catch (error) { last = error instanceof Error ? error.message : String(error); }
    await wait(500);
  }
  throw new Error(`probe failed on port ${port}: ${last}`);
}

export async function deploy({ expiry, resident = false, share = DEFAULT_SHARE, app = join(share, "app"), cwd = HERDVIEW_V2, checkout, sha, port = DEFAULT_PORT, unitDir = DEFAULT_UNIT_DIR, dryRun = false, log = (line) => console.log(line), run = defaultRun, tmpRoot = "/tmp", probeIt = probe }) {
  const planned = plan({ expiry, resident, share, app, cwd, checkout, sha, port, unitDir, tmpRoot });
  const { window, steps, cwd: source, sha: pinned, unitText, pinMoved } = planned;
  const dropIn = residentDropIn(unitDir);
  if (!resident && (existsSync(dropIn) || (existsSync(join(share, "window")) && readFileSync(join(share, "window"), "utf8").trim() === "resident"))) {
    throw new Error("Remove the resident configuration before a bounded deploy");
  }
  if (dryRun) { for (const step of steps) log(`would ${step}`); return { dryRun: true, window, steps }; }
  if (pinMoved) log(`pin moves ${pinMoved[0]} -> ${pinMoved[1]}`);
  const runScript = join(source, "scripts", "operator-run.sh");
  if (!readFileSync(runScript, "utf8").includes("server/operator-main.ts")) throw new Error(`${runScript} is not the operator's run script`);
  mkdirSync(share, { recursive: true, mode: 0o700 });
  run("npm", ["run", "build"], { cwd: source });
  const staging = `${app}.new-${process.pid}`;
  rmSync(staging, { recursive: true, force: true });
  stageBuild(source, staging);
  swapDir(app, staging);
  writeFileSync(join(share, "window"), `${window.text}\n`, { mode: 0o600 });
  writeFileSync(join(share, "checkout"), `${source}\n`, { mode: 0o600 });
  writeFileSync(join(share, "app-dir"), `${app}\n`, { mode: 0o600 });
  writeFileSync(join(share, "port"), `${planned.port}\n`, { mode: 0o600 });
  // The unit's PATH has no nvm, and the system node may not run a .ts entry: the server runs on the node that built it.
  writeFileSync(join(share, "node"), `${process.execPath}\n`, { mode: 0o600 });
  copyFileSync(runScript, join(share, "run.sh"));
  chmodSync(join(share, "run.sh"), 0o700);
  if (unitText !== null) {
    writeFileSync(join(share, "pinned"), `${pinned}\n`, { mode: 0o600 });
    mkdirSync(join(unitDir, `${UNIT}.d`), { recursive: true });
    writeFileSync(dropIn, unitText);
    run("systemctl", ["--user", "daemon-reload"]);
  }
  run("systemctl", ["--user", "restart", UNIT]);
  const result = await probeIt({ port: planned.port, app });
  log(`v2 serves shell ${result.id} on 127.0.0.1:${planned.port}`);
  return { ok: true, window, app, share, port: planned.port };
}

async function main(argv) {
  const options = { dryRun: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--resident") options.resident = true;
    else if (["--expiry", "--share", "--cwd", "--checkout", "--sha", "--port"].includes(arg)) { const value = argv[++i]; if (value === undefined) throw new Error(`${arg} needs a value`); options[arg.slice(2)] = value; }
    else if (arg === "--dry-run") options.dryRun = true;
    else throw new Error(`Unexpected argument ${arg}`);
  }
  if (options.help || (!options.expiry && !options.resident)) {
    console.log("node scripts/deploy.mjs (--expiry <90m|2h> | --resident --checkout <herdview_v2/> --sha <sha>) [--share <dir>] [--port <n>] [--dry-run]");
    return options.help ? 0 : 2;
  }
  const { help: _help, ...given } = options;
  await deploy(given);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (error) => { console.error(error.message); process.exit(2); });
}
