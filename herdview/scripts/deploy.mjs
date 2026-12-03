#!/usr/bin/env node
// One command for an operator window: build the operator app, swap it into place atomically, write
// the window length, the checkout and the Node for run.sh, restart the systemd unit (the only way a window
// starts), then verify the public site against the build and print the deadline.
//
//   node scripts/deploy.mjs --expiry 2h [--share <dir>] [--origin <url>] [--no-verify] [--dry-run]
//
// Nothing here touches the `act` bridge or the local dist/ the bridge serves: the operator build
// goes to <share>/dist, the directory the unit's HERDVIEW_OPERATOR_DIST names.
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_ORIGIN } from "./verify-public.mjs";
import { toolFor } from "./verify.mjs";

export const MAX_WINDOW_MS = 2 * 60 * 60_000;
export const DEFAULT_SHARE = join(homedir(), ".local/share/herdview-operator");
export const HERDVIEW = fileURLToPath(new URL("../", import.meta.url)).replace(/\/$/, "");
const UNIT = "herdview-operator.service";
const UNITS = { s: ["seconds", 1000], m: ["minutes", 60_000], h: ["hours", 3_600_000], d: ["days", 86_400_000] };

/** `2h`, `90m`, `45s`: the length of a window, as `date -d` will read it back. Days never fit. */
export function parseWindow(text) {
  const match = /^(\d{1,4})\s*([smhd])$/.exec(String(text ?? "").trim());
  if (!match) throw new Error("Give --expiry as a length: 90m, 2h (the server refuses a window over 2 h)");
  const n = Number(match[1]);
  const [word, unit] = UNITS[match[2]];
  const ms = n * unit;
  if (!(ms > 0)) throw new Error("--expiry must be longer than zero");
  if (ms > MAX_WINDOW_MS) throw new Error(`--expiry ${text} is over the ${MAX_WINDOW_MS / 3_600_000} h a window may stay open`);
  return { ms, text: `${n} ${word}` };
}

/** A built directory takes the place of the old one in two renames; a failed second one rolls back. */
export function swapDist(dist, staging) {
  const old = `${dist}.old-${process.pid}`;
  rmSync(old, { recursive: true, force: true });
  const hadOld = existsSync(dist);
  if (hadOld) renameSync(dist, old);
  try { renameSync(staging, dist); }
  catch (error) { if (hadOld) renameSync(old, dist); throw error; }
  rmSync(old, { recursive: true, force: true });
}

export function plan({ expiry, share, dist, cwd, origin, verify }) {
  const window = parseWindow(expiry);
  return { window, steps: [
    `build the operator app into ${dist}.new-${process.pid} (VITE_HERDVIEW_OPERATOR=1 vite build)`,
    `swap it into ${dist}`,
    `write ${join(share, "window")} = ${window.text}, ${join(share, "checkout")} = ${cwd} and ${join(share, "node")} = ${process.execPath}`,
    `install ${join(share, "run.sh")} from scripts/operator-run.sh`,
    `systemctl --user restart ${UNIT}`,
    ...(verify ? [`verify ${origin} against ${dist} (scripts/verify-public.mjs) and print the window's deadline`] : []),
  ] };
}

const defaultRun = (command, args, { cwd, env = process.env } = {}) => {
  const r = spawnSync(command, args, { cwd, env, stdio: "inherit" });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${command} ${args.join(" ")}: exit ${r.status}`);
};

export async function deploy({ expiry, share = DEFAULT_SHARE, dist = join(share, "dist"), origin = DEFAULT_ORIGIN, cwd = HERDVIEW, verify = true, dryRun = false, log = line => console.log(line), run = defaultRun }) {
  cwd = resolve(cwd);
  const { window, steps } = plan({ expiry, share, dist, cwd, origin, verify });
  if (dryRun) { for (const step of steps) log(`would ${step}`); return { dryRun: true, window, steps }; }
  mkdirSync(share, { recursive: true, mode: 0o700 });
  const staging = `${dist}.new-${process.pid}`;
  rmSync(staging, { recursive: true, force: true });
  const built = readFileSync(join(cwd, "scripts", "operator-run.sh"), "utf8");
  if (!built.includes("server/operator-main.ts")) throw new Error(`${join(cwd, "scripts", "operator-run.sh")} is not the operator's run script`);
  run(toolFor(cwd, "vite"), ["build", "--outDir", staging], { cwd, env: { ...process.env, VITE_HERDVIEW_OPERATOR: "1" } });
  swapDist(dist, staging);
  writeFileSync(join(share, "window"), `${window.text}\n`, { mode: 0o600 });
  writeFileSync(join(share, "checkout"), `${cwd}\n`, { mode: 0o600 });
  // The server runs on the Node this checkout was built and verified with: the unit's PATH has no nvm,
  // and the system node may be one that cannot run a .ts entry at all (measured: /usr/bin/node 18).
  writeFileSync(join(share, "node"), `${process.execPath}\n`, { mode: 0o600 });
  copyFileSync(join(cwd, "scripts", "operator-run.sh"), join(share, "run.sh"));
  chmodSync(join(share, "run.sh"), 0o700);
  run("systemctl", ["--user", "restart", UNIT]);
  // Behind the tunnel the window needs a moment; verify-public's own waits cover it.
  if (verify) run(process.execPath, [join(cwd, "scripts", "verify-public.mjs"), "--origin", origin, "--dist", dist], { cwd });
  return { ok: true, window, dist, share, origin };
}

async function main(argv) {
  const options = { verify: true, dryRun: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") options.help = true;
    else if (["--expiry", "--share", "--origin", "--cwd"].includes(arg)) { const value = argv[++i]; if (value === undefined) throw new Error(`${arg} needs a value`); options[arg.slice(2)] = value; }
    else if (arg === "--no-verify") options.verify = false;
    else if (arg === "--dry-run") options.dryRun = true;
    else throw new Error(`Unexpected argument ${arg}`);
  }
  if (options.help || !options.expiry) {
    console.log("node scripts/deploy.mjs --expiry <90m|2h> [--share <dir>] [--origin <url>] [--cwd <herdview/>] [--no-verify] [--dry-run]");
    return options.help ? 0 : 2;
  }
  const { help: _help, ...given } = options;
  await deploy(given);
  return 0;
}


if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(code => process.exit(code), error => { console.error(error.message); process.exit(2); });
}
