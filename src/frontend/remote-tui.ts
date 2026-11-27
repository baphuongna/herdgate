import { spawn, type ChildProcess } from "node:child_process";
import { constants } from "node:fs";
import { access, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import type WebSocket from "ws";
import type { RawData } from "ws";
import type { createMachineCatalog } from "./machine-catalog.ts";

const BWRAP = "/usr/bin/bwrap";
const MAX_QUEUE = 512 * 1024;
// Herdr probes discovery, status and the bridge over separate SSH sessions.
const HANDSHAKE_MS = 60_000;
const VALID_SESSION = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/;
const VALID_TARGET = /^(?!-)(?:[a-zA-Z0-9_.-]+@)?[a-zA-Z0-9][a-zA-Z0-9_.-]{0,252}$/;
const isDimension = (n: unknown, cap: number) => typeof n === "number" && Number.isInteger(n) && n >= 2 && n <= cap;

function untilDead(child: ChildProcess, stop: () => void) {
  return new Promise<void>((resolve) => {
    child.once("error", stop);
    child.once("close", () => { stop(); resolve(); });
  });
}

async function herdrExecutable(path: string | undefined) {
  for (const dir of path?.split(":") ?? []) {
    if (!isAbsolute(dir)) continue;
    const bin = join(dir, "herdr");
    try { await access(bin, constants.X_OK); return bin; } catch { /* fall through */ }
  }
  throw new Error("Herdr unavailable");
}

/**
 * Run Herdr's own remote client for one saved machine, exactly as
 * `herdr --remote <target> --session <session>` does on the operator's
 * terminal: Herdr discovers the remote binary, checks its server and opens
 * its client bridge itself, so the publisher needs nothing beyond what it
 * already accepts from Herdr. Nothing here starts, installs or configures.
 */
export function createRemoteTui(catalog: ReturnType<typeof createMachineCatalog>, ovisDir: string, stopped: AbortSignal) {
  let active = false;
  let next = 0;
  return async (id: string, ws: WebSocket, lease: AbortSignal, touch: () => boolean): Promise<void> => {
    if (active || performance.now() < next) { ws.close(1013, "Remote TUI busy"); return; }
    active = true;
    next = performance.now() + 2_000;
    const cancel = new AbortController();
    const signal = AbortSignal.any([lease, stopped, cancel.signal]);
    const children: Promise<void>[] = [];
    let dir: string | undefined;
    let pty: ChildProcess | undefined;
    let recheck: ReturnType<typeof setInterval> | undefined;
    let pendingCheck = false;
    let ready = false;
    const stop = () => { cancel.abort(); ws.terminate(); };
    const handshake = setTimeout(stop, HANDSHAKE_MS).unref();
    signal.addEventListener("abort", stop, { once: true });
    ws.once("close", stop);
    ws.once("error", stop);
    ws.on("message", (raw: RawData, binary) => {
      if (!ready || !pty?.stdin || signal.aborted || !touch()) return stop();
      if (binary || !Buffer.isBuffer(raw) || pty.stdin.writableLength > MAX_QUEUE) return stop();
      try {
        const msg = JSON.parse(raw.toString());
        if (msg?.t === "i" && typeof msg.d === "string" && msg.d.length > 0 && msg.d.length <= 16_384) {
          pty.stdin.write(JSON.stringify({ t: "i", d: msg.d }) + "\n");
        } else if (msg?.t === "r" && isDimension(msg.c, 350) && isDimension(msg.r, 120)) {
          pty.stdin.write(JSON.stringify({ t: "r", c: msg.c, r: msg.r }) + "\n");
        } else stop();
      } catch { stop(); }
    });
    try {
      signal.throwIfAborted();
      const profile = await catalog.resolveRemote(id, signal);
      if (!profile || !VALID_TARGET.test(profile.target) || !VALID_SESSION.test(profile.session)) throw new Error();
      const bin = await herdrExecutable(catalog.env.PATH);
      dir = await mkdtemp("/tmp/hg-tui-web-"); // short private path for Herdr's temporary Unix sockets
      const config = join(dir, "herdr.toml");
      await mkdir(join(dir, "herdr/client"), { mode: 0o700, recursive: true });
      for (const part of ["config", "state", "data"]) await mkdir(join(dir, part), { mode: 0o700 });
      await writeFile(config, "onboarding = false\n[remote]\nmanage_ssh_config = false\n", { mode: 0o600 });
      await writeFile(join(dir, "herdr/client/endpoints.json"), JSON.stringify({ version: 1, ssh: [profile] }), { mode: 0o600 });
      signal.throwIfAborted();
      // Same containment as the saved-machine reader: a PID namespace, a
      // read-only system, the operator's SSH setup, and nothing writable
      // outside this directory. The client sees no live Herdr socket or
      // configuration of its own host, and may render untrusted ANSI.
      const env: NodeJS.ProcessEnv = {};
      for (const [key, value] of Object.entries({ ...catalog.env, TMPDIR: dir, XDG_CONFIG_HOME: join(dir, "config"), XDG_STATE_HOME: dir,
        XDG_DATA_HOME: join(dir, "data"), HERDR_CONFIG_PATH: config, LANG: catalog.env.LANG || "C.UTF-8" })) {
        if (value !== undefined) env[key] = value;
      }
      const child = spawn(BWRAP, ["--unshare-pid", "--die-with-parent", "--new-session", "--ro-bind", "/", "/",
        "--dev", "/dev", "--proc", "/proc", "--bind", dir, dir, "--chdir", dir, "--",
        process.execPath, join(ovisDir, "server/pty/pty-host.mjs"), "100", "32",
        bin, "--remote", profile.target, "--session", profile.session], {
        env, stdio: ["pipe", "pipe", "ignore"], signal, killSignal: "SIGKILL",
      });
      pty = child;
      children.push(untilDead(child, stop));
      child.stdin.on("error", stop);
      child.stdout.on("error", stop);
      child.stdout.on("data", (chunk: Buffer) => {
        if (signal.aborted || ws.readyState !== ws.OPEN || ws.bufferedAmount + chunk.length > MAX_QUEUE) return stop();
        if (!ready) {
          ready = true;
          clearTimeout(handshake);
          ws.send('{"type":"ready"}', (err) => { if (err) return stop(); });
        }
        ws.send(chunk, { binary: true }, (err) => { if (err) stop(); });
      });
      recheck = setInterval(async () => {
        if (pendingCheck || signal.aborted) return;
        pendingCheck = true;
        try { if (!await catalog.resolveRemote(id, signal)) stop(); }
        catch { stop(); }
        finally { pendingCheck = false; }
      }, 1_500).unref();
      await new Promise<void>((resolve) => {
        if (signal.aborted) resolve();
        else signal.addEventListener("abort", () => resolve(), { once: true });
      });
    } catch { stop(); }
    finally {
      clearTimeout(handshake);
      clearInterval(recheck);
      try {
        await Promise.all(children);
        if (dir) await rm(dir, { recursive: true, force: true });
      } finally { active = false; }
    }
  };
}
