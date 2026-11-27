import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { setTimeout as delay } from "node:timers/promises";
import { privateStateDir, preflightFrontend, PROXY_SECRET_FILE_ENV, type FrontendConfig } from "./config.ts";
import { startProxy } from "./proxy.ts";
import { createMachineCatalog } from "./machine-catalog.ts";
import { createRemoteTrees } from "./remote-tree.ts";
import { createRemoteTui } from "./remote-tui.ts";
import { createStderrTail } from "./stderr-tail.ts";

export { loadFrontendConfig } from "./config.ts";
const MAX_RESTARTS = 5;
const READY_TIMEOUT_MS = 10_000;
const CHILD_STOP_MS = 6_000;
const STABLE_READY_MS = 60_000;
const STDERR_DRAIN_MS = 250;

interface Hooks {
  readyTimeoutMs?: number;
  waitBackoff?: (ms: number, signal: AbortSignal) => Promise<void>;
  now?: () => number;
  logDegraded?: (message: string) => void;
}

function runChild(config: FrontendConfig, secret: string, now: () => number) {
  const path = join(config.stateDir, `.proxy-handoff-${randomBytes(16).toString("hex")}`);
  const disposeHandoff = () => rmSync(path, { force: true });
  const process = (() => {
    try {
      writeFileSync(path, secret, { flag: "wx", mode: 0o600 });
      // Bun auto-loads .env files without this flag, which would bypass the env allowlist.
      return spawn(config.bun, ["--no-env-file", "server/index.ts"], {
        cwd: config.ovisDir, env: { ...config.childEnv, [PROXY_SECRET_FILE_ENV]: path }, stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") disposeHandoff();
      throw error;
    }
  })();
  let port: number | undefined;
  let reason: string | undefined;
  let exitedAt: number | undefined;
  const stderr = createStderrTail();
  const stderrClosed = new Promise<void>((resolve) => process.stderr.once("close", resolve));
  process.stderr.setEncoding("utf8").on("data", stderr.append).on("error", () => {});
  const exit = new AbortController();
  const done = new Promise<void>((resolve) => {
    const finish = (why: string) => { reason = why; exitedAt = now(); exit.abort(); resolve(); };
    process.once("exit", (code, signal) => finish(`Ovis exited (${signal ?? `code ${code}`})`));
    process.once("error", () => finish("Ovis could not be executed"));
  });
  let line = "";
  let truncated = false;
  process.stdout.setEncoding("utf8").on("data", (chunk: string) => {
    // Only accept the pinned server's listen announcement, never forward its logs
    // or use arbitrary /api/health responders already listening on the target port.
    if (port !== undefined) return;
    for (const [i, piece] of chunk.split("\n").entries()) {
      if (i) {
        const match = !truncated && /^Ovis listening on http:\/\/127\.0\.0\.1:(\d{1,5})\r?$/.exec(line);
        if (match) {
          const found = Number(match[1]);
          if (found > 0 && found <= 65535 && (!config.ovisPort || config.ovisPort === found)) { port = found; return; }
        }
        line = "";
        truncated = false;
      }
      if (line.length + piece.length > 256) truncated = true;
      else if (!truncated) line += piece;
    }
  });
  let terminating: Promise<void> | undefined;
  return {
    get port() { return port; }, get reason() { return reason; }, get exitedAt() { return exitedAt; }, exited: exit.signal, done, disposeHandoff,
    async drainStderr() {
      // exit can precede the final pipe bytes. Never wait indefinitely for a
      // grandchild which still holds the fd, or let it keep the supervisor alive.
      const deadline = new AbortController();
      try { await Promise.race([stderrClosed, delay(STDERR_DRAIN_MS, undefined, { signal: deadline.signal })]); }
      finally { deadline.abort(); process.stderr.destroy(); process.stdout.destroy(); }
      return stderr.finish();
    },
    terminate() {
      if (exit.signal.aborted) return done;
      return terminating ??= (async () => {
        process.kill("SIGTERM");
        const timer = setTimeout(() => process.kill("SIGKILL"), CHILD_STOP_MS).unref();
        try { await done; }
        finally { clearTimeout(timer); }
      })();
    },
  };
}

async function awaitHealthy(child: ReturnType<typeof runChild>, timeout: number, cancel: AbortSignal, secret: string, role: FrontendConfig["role"]) {
  const deadline = performance.now() + timeout;
  const signal = AbortSignal.any([cancel, child.exited, AbortSignal.timeout(timeout)]);
  while (!signal.aborted && performance.now() < deadline) {
    if (child.port) {
      try {
        const response = await fetch(`http://127.0.0.1:${child.port}/api/health`, {
          signal: AbortSignal.any([signal, AbortSignal.timeout(500)]), redirect: "error",
          headers: { "x-herdgate-proxy": secret, "x-herdgate-access": role },
        });
        if (response.ok) {
          const body = await response.json() as { ok?: unknown; auth?: { via?: string; role?: string } } | null;
          if (!signal.aborted && body?.ok === true && body.auth?.via === "herdgate" && body.auth.role === role) return child.port;
        } else await response.body?.cancel();
      } catch { /* not ready */ }
    }
    await delay(50, undefined, { signal }).catch(() => {});
  }
  return undefined;
}

export function launchFrontend(config: FrontendConfig, hooks: Hooks = {}) {
  preflightFrontend(config);
  privateStateDir(config.stateDir, true);
  privateStateDir(config.ovisStateDir, true);
  const secret = randomBytes(32).toString("hex");
  const controller = new AbortController();
  const { signal } = controller;
  const readSavedMachines = createMachineCatalog(config.childEnv, signal, undefined, config.remoteRead);
  const readRemoteTree = config.remoteRead === undefined ? undefined : createRemoteTrees(readSavedMachines, signal);
  const openRemoteTui = config.remoteDrive ? createRemoteTui(readSavedMachines, config.ovisDir, signal) : undefined;
  let publishReady!: () => void;
  let rejectReady!: (error: unknown) => void;
  const ready = new Promise<void>((resolve, reject) => { publishReady = resolve; rejectReady = reject; });
  const backoff = hooks.waitBackoff ?? ((ms, signal) => delay(ms, undefined, { signal }));
  const now = hooks.now ?? (() => performance.now());
  const logDegraded = hooks.logDegraded ?? ((message) => console.error(message));
  let proxy: Awaited<ReturnType<typeof startProxy>> | undefined;
  let closing: Promise<void> | undefined;
  let upstream: number | undefined;
  let restarts = 0;
  let state: "ready" | "starting" | "degraded" = "starting";
  let reason: string | undefined;
  let stableWindow: { since: number; child: ReturnType<typeof runChild> } | undefined;

  function resetIfStable() {
    if (stableWindow && (stableWindow.child.exitedAt ?? now()) - stableWindow.since >= STABLE_READY_MS) restarts = 0;
  }
  function runtimeStatus() {
    resetIfStable();
    return { status: state, restarts, ...(reason === undefined ? {} : { reason }) };
  }
  function origin() { return proxy ? `http://127.0.0.1:${proxy.port}` : undefined; }
  async function publish() {
    if (!proxy) proxy = await startProxy({
      port: config.port, secret, publicHost: config.publicHost, localLogin: config.localLogin, role: config.role,
      upstreamPort: () => upstream, runtimeStatus, readSavedMachines, readRemoteTree, openRemoteTui,
    });
    if (!signal.aborted) publishReady();
  }

  const work = (async () => {
    try {
      for (;;) {
        if (signal.aborted) break;
        const child = runChild(config, secret, now);
        let stderrTail = "";
        const stop = () => { void child.terminate(); };
        signal.addEventListener("abort", stop, { once: true });
        try {
          upstream = await awaitHealthy(child, hooks.readyTimeoutMs ?? READY_TIMEOUT_MS, signal, secret, config.role);
          if (signal.aborted) break;
          if (upstream && !child.exited.aborted) {
            child.disposeHandoff();
            state = "ready";
            reason = undefined;
            stableWindow = { since: now(), child };
            await publish();
            await child.done;
            resetIfStable(); // Apply the reset even if nobody read health/status.
          }
          reason = child.reason ?? "Ovis readiness timed out (expected /api/health ok:true with Herdgate proof)";
          upstream = undefined;
          state = "starting";
        } finally {
          upstream = undefined;
          stableWindow = undefined;
          signal.removeEventListener("abort", stop);
          try { await child.terminate(); }
          finally {
            try { child.disposeHandoff(); }
            finally { stderrTail = await child.drainStderr(); }
          }
        }
        if (signal.aborted) break;
        if (restarts >= MAX_RESTARTS) {
          state = "degraded";
          reason = `Ovis restart budget exhausted: ${reason}`;
          // Keep child diagnostics out of the browser-accessible health endpoint.
          logDegraded(`herdgate frontend: ${reason}${stderrTail ? `\nOvis stderr tail:\n${stderrTail}` : ""}`);
          await publish();
          return;
        }
        await backoff(Math.min(1_000 * 2 ** restarts, 30_000), signal);
        if (!signal.aborted) restarts++;
      }
      rejectReady(new Error("Frontend stopped before startup finished"));
    } catch (error) {
      rejectReady(error);
      if (proxy && !signal.aborted) {
        state = "degraded";
        reason = "Ovis supervisor stopped monitoring the child";
      }
    }
  })();

  return {
    ready,
    status() { return { ...runtimeStatus(), address: origin(), role: config.role, usage_vendors: config.usageVendors, sessions: proxy?.sessionCount() ?? 0 }; },
    issueLoginCode() {
      if (!proxy) throw new Error("Frontend is still starting");
      return proxy.issueLoginCode();
    },
    close() {
      controller.abort();
      return closing ??= (async () => { await proxy?.close(); await work; await proxy?.close(); })();
    },
  };
}

export async function startFrontend(config: FrontendConfig, hooks: Hooks = {}) {
  const service = launchFrontend(config, hooks);
  try {
    await service.ready;
    const origin = service.status().address;
    if (!origin) throw new Error("Frontend listener did not start");
    return { ...service, origin };
  } catch (error) {
    await service.close();
    throw error;
  }
}
