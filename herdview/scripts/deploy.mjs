#!/usr/bin/env node
// One command to share Herdview: build the normal app, swap it into place atomically, write
// the window length, the checkout and the Node for run.sh, restart the systemd unit (the only way a window
// starts), then verify the public site against the build and print the deadline.
//
//   node scripts/deploy.mjs --expiry 2h [--share <dir>] [--origin <url>] [--no-verify] [--dry-run]
//   node scripts/deploy.mjs --resident [--checkout <herdview/> --sha <sha>] [--dry-run]
//
// The normal Herdview build is staged in <share>/dist for the authenticated listener. This does
// not overwrite an in-use local dist/ or restart the direct loopback listener.
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DEFAULT_ORIGIN } from "./verify-public.mjs";
import { toolFor } from "./verify.mjs";

export const MAX_WINDOW_MS = 2 * 60 * 60_000;
export const DEFAULT_SHARE = join(homedir(), ".local/share/herdview-operator");
export const HERDVIEW = fileURLToPath(new URL("../", import.meta.url)).replace(/\/$/, "");
const UNIT = "herdview-operator.service";
const DEFAULT_UNIT_DIR = join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "systemd/user");
const RESIDENT_UNIT = "[Service]\nRestart=always\nRestartSec=3\n";
const residentDropIn = unitDir => join(unitDir, `${UNIT}.d`, "resident.conf");

function pinnedCheckout(cwd, sha, tmpRoot) {
  const real = existsSync(cwd) ? realpathSync(cwd) : cwd;
  if ([cwd, real].some(path => path === tmpRoot || path.startsWith(`${tmpRoot}/`))) {
    throw new Error("--resident needs a pinned checkout outside /tmp");
  }
  if (sha === undefined) {
    const head = spawnSync("git", ["-C", real, "rev-parse", "HEAD"], { encoding: "utf8", timeout: 5000 });
    sha = head.status === 0 ? head.stdout.trim() : "";
  }
  if (!/^[a-f0-9]{7,64}$/i.test(sha)) throw new Error("--resident needs a checkout SHA (use --sha <sha> for a pinned export)");
  return { cwd: real, sha };
}
const UNITS = { s: ["seconds", 1000], m: ["minutes", 60_000], h: ["hours", 3_600_000], d: ["days", 86_400_000] };

/** The sha a share is pinned to, or null when it has no `pinned` file (a bounded window has none). */
export function readPin(share) {
  try { return readFileSync(join(share, "pinned"), "utf8").trim() || null; } catch { return null; }
}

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

export function plan({ expiry, resident = false, share = DEFAULT_SHARE, dist = join(share, "dist"), cwd = HERDVIEW, checkout, sha, unitDir = DEFAULT_UNIT_DIR, origin = DEFAULT_ORIGIN, verify = true, tmpRoot = "/tmp" }) {
  cwd = resolve(checkout ?? cwd);
  if (resident && expiry !== undefined) throw new Error("--resident and --expiry are mutually exclusive");
  if (resident) ({ cwd, sha } = pinnedCheckout(cwd, sha, tmpRoot));
  const window = resident ? { ms: null, text: "resident" } : parseWindow(expiry);
  const unitText = resident ? RESIDENT_UNIT : null;
  // Moving the pin is deliberate (a new build to serve), so it is reported, never refused: whoever reads
  // the plan is the one who needs to know the service will be serving a different tree.
  const previousPin = readPin(share);
  const moved = resident && previousPin !== null && sha !== undefined && !String(sha).startsWith(previousPin) && !previousPin.startsWith(String(sha));
  const pinMoved = moved ? [previousPin, String(sha)] : null;
  return { window, cwd, sha, previousPin, pinMoved, unitText, steps: [
    ...(pinMoved ? [`pin moves ${pinMoved[0]} → ${pinMoved[1]}`] : []),
    `build Herdview into ${dist}.new-${process.pid} (vite build)`,
    `swap it into ${dist}`,
    `write ${join(share, "window")} = ${window.text}, ${join(share, "checkout")} = ${cwd} and ${join(share, "node")} = ${process.execPath}`,
    `install ${join(share, "run.sh")} from scripts/operator-run.sh`,
    ...(resident ? [
      `write ${join(share, "pinned")} = ${sha}`,
      `install ${join(share, "smoke-public.mjs")}`,
      `install ${residentDropIn(unitDir)} (Restart=always, RestartSec=3)`,
      "systemctl --user daemon-reload",
    ] : []),
    `systemctl --user restart ${UNIT}`,
    ...(verify ? [`verify ${origin} against ${dist} (scripts/verify-public.mjs) and ${resident ? "check resident mode" : "print the window's deadline"}`] : []),
  ] };
}

// `allowExitCodes` is for the one step whose non-zero exit is a verdict to read rather than a crash: the
// public verifier's 2 means "blocked from here" (Cloudflare Access with no service token).
const defaultRun = (command, args, { cwd, env = process.env, allowExitCodes = [] } = {}) => {
  const r = spawnSync(command, args, { cwd, env, stdio: "inherit" });
  if (r.error) throw r.error;
  if (r.status !== 0 && !allowExitCodes.includes(r.status)) throw new Error(`${command} ${args.join(" ")}: exit ${r.status}`);
  return { status: r.status };
};

export async function deploy({ expiry, resident = false, share = DEFAULT_SHARE, dist = join(share, "dist"), origin = DEFAULT_ORIGIN, cwd = HERDVIEW, checkout, sha, unitDir = DEFAULT_UNIT_DIR, verify = true, dryRun = false, log = line => console.log(line), run = defaultRun, tmpRoot = "/tmp" }) {
  const { window, steps, cwd: source, sha: pinned, unitText, pinMoved } = plan({ expiry, resident, share, dist, cwd, checkout, sha, unitDir, origin, verify, tmpRoot });
  cwd = source;
  const dropIn = residentDropIn(unitDir);
  if (!resident && (existsSync(dropIn) || (existsSync(join(share, "window")) && readFileSync(join(share, "window"), "utf8").trim() === "resident"))) {
    throw new Error("Remove the resident configuration before a bounded deploy (see DEPLOY.md: Resident window)");
  }
  if (dryRun) { for (const step of steps) log(`would ${step}`); return { dryRun: true, window, steps }; }
  // Said out loud at the point it happens, not only in a dry run: the pin is what run.sh will refuse to start on.
  if (pinMoved) log(`pin moves ${pinMoved[0]} → ${pinMoved[1]}`);
  mkdirSync(share, { recursive: true, mode: 0o700 });
  const staging = `${dist}.new-${process.pid}`;
  rmSync(staging, { recursive: true, force: true });
  const built = readFileSync(join(cwd, "scripts", "operator-run.sh"), "utf8");
  if (!built.includes("server/operator-main.ts")) throw new Error(`${join(cwd, "scripts", "operator-run.sh")} is not the operator's run script`);
  run(toolFor(cwd, "vite"), ["build", "--outDir", staging], { cwd });
  swapDist(dist, staging);
  writeFileSync(join(share, "window"), `${window.text}\n`, { mode: 0o600 });
  writeFileSync(join(share, "checkout"), `${cwd}\n`, { mode: 0o600 });
  // The server runs on the Node this checkout was built and verified with: the unit's PATH has no nvm,
  // and the system node may be one that cannot run a .ts entry at all (measured: /usr/bin/node 18).
  writeFileSync(join(share, "node"), `${process.execPath}\n`, { mode: 0o600 });
  copyFileSync(join(cwd, "scripts", "operator-run.sh"), join(share, "run.sh"));
  chmodSync(join(share, "run.sh"), 0o700);
  if (unitText !== null) {
    writeFileSync(join(share, "pinned"), `${pinned}\n`, { mode: 0o600 });
    const probe = pathToFileURL(join(cwd, "scripts", "verify-public.mjs")).href;
    writeFileSync(join(share, "smoke-public.mjs"), `import { verifyPublic, accessFromEnv, DEFAULT_PASSWORD_FILE } from ${JSON.stringify(probe)};\nimport { readFileSync } from "node:fs";\nconst password = readFileSync(process.env.HERDVIEW_OPERATOR_PASSWORD_FILE || DEFAULT_PASSWORD_FILE, "utf8").trim();\n// The Access service token comes from this run's environment, never from a file beside the build.\nconst access = accessFromEnv(process.env);\nconst result = await verifyPublic({ resident: true, origin: ${JSON.stringify(origin)}, dist: ${JSON.stringify(resolve(dist))}, password, access });\nprocess.exitCode = result.blocked ? 2 : result.ok ? 0 : 1;\n`, { mode: 0o600 });
    mkdirSync(join(unitDir, `${UNIT}.d`), { recursive: true });
    writeFileSync(dropIn, unitText);
    run("systemctl", ["--user", "daemon-reload"]);
  }
  run("systemctl", ["--user", "restart", UNIT]);
  // Behind the tunnel the window needs a moment; verify-public's own waits cover it. Its exit 2 means
  // "cannot check from here" (Cloudflare Access in front, no service token) — not a wrong build — so it
  // is reported as such and nothing pretends the site failed.
  if (verify) {
    const verifier = join(cwd, "scripts", "verify-public.mjs");
    const args = [verifier, "--origin", origin, "--dist", dist, ...(resident ? ["--resident"] : [])];
    const checked = run(process.execPath, args, { cwd, allowExitCodes: [2] });
    if (checked?.status === 2) throw new Error(`verify-public: exit 2 — ${origin} is behind Cloudflare Access; set HERDVIEW_ACCESS_CLIENT_ID + HERDVIEW_ACCESS_CLIENT_SECRET (DEPLOY.md: Resident window). The deploy finished; the public site is unverified`);
  }
  return { ok: true, window, dist, share, origin };
}

async function main(argv) {
  const options = { verify: true, dryRun: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--resident") options.resident = true;
    else if (["--expiry", "--share", "--origin", "--cwd", "--checkout", "--sha"].includes(arg)) { const value = argv[++i]; if (value === undefined) throw new Error(`${arg} needs a value`); options[arg.slice(2)] = value; }
    else if (arg === "--no-verify") options.verify = false;
    else if (arg === "--dry-run") options.dryRun = true;
    else throw new Error(`Unexpected argument ${arg}`);
  }
  if (options.help || (!options.expiry && !options.resident)) {
    console.log("node scripts/deploy.mjs (--expiry <90m|2h> | --resident [--checkout <herdview/> --sha <sha>]) [--share <dir>] [--origin <url>] [--cwd <herdview/>] [--no-verify] [--dry-run]");
    return options.help ? 0 : 2;
  }
  const { help: _help, ...given } = options;
  await deploy(given);
  return 0;
}


if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(code => process.exit(code), error => { console.error(error.message); process.exit(2); });
}
