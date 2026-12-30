import { execFile, spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { stripVTControlCharacters } from "node:util";

// --app-home must also select the window for status, layout actions and checks.
function options(home, timeout = 5000) {
  return {
    encoding: "utf8", windowsHide: true, timeout, killSignal: "SIGKILL",
    env: home ? { ...process.env, HERDR_APP_HOME: home } : process.env,
  };
}

export function app(home, ...args) {
  return spawnSync("herdr-app", args, options(home));
}

export function appLive(home) {
  return app(home, "status").status === 0;
}

let cached;
function probe() {
  // The picker redraws frequently; don't spawn a version probe on every frame.
  if (cached && cached.path === process.env.PATH) return cached;
  const r = app(null, "--version");
  const version = r.status === 0 ? `${r.stdout}\n${r.stderr}`.match(/\b\d+\.\d+\.\d+\b/)?.[0] ?? null : null;
  cached = { path: process.env.PATH, version, missing: r.error?.code === "ENOENT" };
  return cached;
}

export function herdrVersion() { return probe().version; }
export function versionLabel() { return herdrVersion() ?? (probe().missing ? "not found on PATH" : "unknown version"); }

const CHECK_TIMEOUT = 30000;

// Remove only editor stubs created by this check, not arbitrary user declarations.
function prepare(dir) {
  return ["gpui-kit.d.ts", "jsconfig.json"].map((n) => join(dir, n)).filter((f) => !existsSync(f));
}

function report(stubs, { status, stdout, stderr, signal, error }) {
  for (const file of stubs) {
    try { rmSync(file, { force: true }); } catch { /* best effort */ }
  }
  if (error?.code === "ENOENT") return { ok: false, missing: true, reasons: ["herdr-app not found on PATH"] };
  const reasons = stripVTControlCharacters(`${stdout ?? ""}\n${stderr ?? ""}`).split("\n")
    .map((s) => s.trim()).filter((s) => s && !/^check (passed|failed):/.test(s))
    .map((s) => s.replace(/herdr\?m=[0-9a-f]+/gi, "herdr"));
  if (error?.code === "ETIMEDOUT" || error?.killed) reasons.push(`herdr-app check timed out after ${CHECK_TIMEOUT / 1000}s`);
  else if (typeof error?.code === "string") reasons.push(`herdr-app check: ${error.message}`);
  else if (signal) reasons.push(`herdr-app check stopped by ${signal}`);
  else if (status !== 0 && !reasons.length) reasons.push(`herdr-app check exited with code ${status}`);
  return { ok: status === 0 && !error, reasons: [...new Set(reasons)] };
}

export function checkMod(dir) {
  return report(prepare(dir), spawnSync("herdr-app", ["check", dir], options(null, CHECK_TIMEOUT)));
}

// A version string isn't required to run a check. Older/custom builds can still load mods.
export function checkModAsync(dir, home) {
  const stubs = prepare(dir);
  return new Promise((resolve) => {
    const child = execFile("herdr-app", ["check", dir], options(home, CHECK_TIMEOUT), (error, stdout, stderr) => {
      resolve(report(stubs, { status: error ? error.code : 0, signal: error?.signal, error, stdout, stderr }));
    });
    child.stdin?.end();
  });
}
