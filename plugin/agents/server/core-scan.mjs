#!/usr/bin/env node
// Run one Herdr Core reconcile pass inside a throwaway Pi runtime. Herdr TUI
// wakes the controller through the plugin's inbox-scan action; Herdr App has
// no plugin actions, so an agent event or parent pulse starts this process
// with the same extension and waits for its receipt.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const serverDir = dirname(fileURLToPath(import.meta.url));
const inbox = join(serverDir, "pi-inbox.mjs");

function piBin(env) {
  if (env.HERDGATE_PI_BIN) return env.HERDGATE_PI_BIN;
  const name = process.platform === "win32" ? "pi.cmd" : "pi";
  return [name, join(env.HOME || homedir(), ".local", "bin", name)].find(candidate => candidate === name || existsSync(candidate)) ?? name;
}

export async function scan(env = process.env, { timeout = 8_000 } = {}) {
  const root = mkdtempSync(join(tmpdir(), "hg-agents-core-scan-"));
  const receipt = join(root, "receipt");
  const childEnv = {
    ...env,
    HERDGATE_AGENTS_SCAN: "1",
    HERDGATE_AGENTS_SCAN_RECEIPT: receipt,
  };
  let child;
  try {
    child = spawn(piBin(env), [
      "--offline", "--no-approve", "--no-extensions", "-e", inbox,
      "--mode", "rpc", "--no-session",
    ], { env: childEnv, stdio: ["pipe", "ignore", "ignore"], windowsHide: true });
    let exited = false;
    child.once("exit", () => { exited = true; });
    child.once("error", () => { exited = true; });
    const deadline = performance.now() + timeout;
    while (performance.now() < deadline) {
      if (existsSync(receipt)) return true;
      if (exited) return false;
      await delay(50);
    }
    return false;
  } finally {
    try { child?.kill("SIGTERM"); } catch { /* already gone */ }
    await delay(30);
    try { if (child && child.exitCode === null) child.kill("SIGKILL"); } catch { /* gone */ }
    rmSync(root, { recursive: true, force: true });
  }
}

const SELF = fileURLToPath(import.meta.url);
if (process.argv[1] === SELF) {
  scan(process.env).then(ok => { if (!ok) process.exitCode = 1; }).catch(() => { process.exitCode = 1; });
}
