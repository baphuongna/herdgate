import { spawn, type ChildProcess } from "node:child_process";
import { constants } from "node:fs";
import { access, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { isAbsolute, join } from "node:path";
import type WebSocket from "ws";
import type { RawData } from "ws";
import type { createMachineCatalog } from "./machine-catalog.ts";

const BWRAP = "/usr/bin/bwrap";
const MAX_QUEUE = 512 * 1024;
const PUBLISHER_READY = Buffer.from("herdgate-browser-tui-ready-v1\n");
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

/** Borrow one running machine. No local server, install, bootstrap, or connection replay. */
export function createRemoteTui(catalog: ReturnType<typeof createMachineCatalog>, ovisDir: string, stopped: AbortSignal) {
  let active = false;
  let next = 0;
  return async (id: string, ws: WebSocket, lease: AbortSignal, touch: () => boolean): Promise<void> => {
    if (active || performance.now() < next) { ws.close(1013, "Remote TUI busy"); return; }
    active = true;
    next = performance.now() + 2_000;
    const cancel = new AbortController();
    const signal = AbortSignal.any([lease, stopped, cancel.signal, AbortSignal.timeout(30 * 60_000)]);
    const children: Promise<void>[] = [];
    let dir: string | undefined;
    let pty: ChildProcess | undefined;
    let listening: ReturnType<typeof createServer> | undefined;
    let recheck: ReturnType<typeof setInterval> | undefined;
    let pendingCheck = false;
    let connected = false;
    let publisherReady = false;
    let ready = false;
    const early: Buffer[] = [];
    let earlyBytes = 0;
    const stop = () => { cancel.abort(); ws.terminate(); };
    const handshake = setTimeout(stop, 15_000).unref();
    signal.addEventListener("abort", stop, { once: true });
    ws.once("close", stop);
    ws.once("error", stop);
    const start = (args: string[], env: NodeJS.ProcessEnv) => {
      signal.throwIfAborted();
      const child = spawn(BWRAP, args, { env, stdio: ["pipe", "pipe", "ignore"], signal, killSignal: "SIGKILL" });
      children.push(untilDead(child, stop));
      child.stdin.on("error", stop);
      child.stdout.on("error", stop);
      return child;
    };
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
      dir = await mkdtemp("/tmp/hg-tui-web-");
      await writeFile(join(dir, "herdr.toml"), "onboarding = false\n[remote]\nmanage_ssh_config = false\n", { mode: 0o600 });
      signal.throwIfAborted();
      const socket = join(dir, "client.sock");
      listening = createServer(peer => {
        peer.once("error", stop);
        peer.once("close", stop);
        if (connected || signal.aborted) { peer.destroy(); return; }
        connected = true;
        signal.addEventListener("abort", () => peer.destroy(), { once: true });
        try {
          // The saved alias and known_hosts belong to the operator. Do not reuse
          // a mux or allow routing options from the WebSocket or its headers.
          const ssh = start(["--unshare-pid", "--die-with-parent", "--new-session", "--ro-bind", "/", "/", "--dev", "/dev", "--proc", "/proc", "--",
            "ssh", "-T", "-oBatchMode=yes", "-oStrictHostKeyChecking=yes", "-oClearAllForwardings=yes", "-oControlPath=none", "-oControlMaster=no",
            "-oForwardAgent=no", "-oForwardX11=no", "-oPermitLocalCommand=no", "-oConnectTimeout=8", "-oServerAliveInterval=15", "-oServerAliveCountMax=2",
            "--", profile.target, `herdgate-herdr-client-v1 ${profile.session}`], catalog.env);
          let matched = 0;
          const readMarker = (chunk: Buffer) => {
            const consumed = Math.min(chunk.length, PUBLISHER_READY.length - matched);
            if (!chunk.subarray(0, consumed).equals(PUBLISHER_READY.subarray(matched, matched + consumed))) return stop();
            matched += consumed;
            if (matched !== PUBLISHER_READY.length) return;
            ssh.stdout.off("data", readMarker);
            publisherReady = true;
            const rest = chunk.subarray(consumed);
            if (rest.length) peer.write(rest);
            ssh.stdout.pipe(peer);
          };
          peer.pipe(ssh.stdin);
          ssh.stdout.on("data", readMarker);
        } catch { stop(); }
      });
      listening.on("error", stop);
      await new Promise<void>((resolve, reject) => {
        signal.throwIfAborted();
        listening!.once("error", reject).listen(socket, resolve);
      });
      signal.throwIfAborted();
      // The client sees an empty home, no network or live Herdr sockets, a
      // disposable config and one attach socket. It may render untrusted ANSI.
      pty = start(["--unshare-all", "--die-with-parent", "--new-session", "--ro-bind", "/usr", "/usr",
        "--symlink", "usr/bin", "/bin", "--symlink", "usr/lib", "/lib", "--symlink", "usr/lib64", "/lib64",
        "--dev", "/dev", "--proc", "/proc", "--bind", dir, "/work", "--ro-bind", process.execPath, "/hg/node",
        "--ro-bind", bin, "/hg/herdr", "--ro-bind", join(ovisDir, "server/pty/pty-host.mjs"), "/hg/pty-host.mjs",
        "--ro-bind", join(ovisDir, "node_modules"), "/hg/node_modules", "--chdir", "/work", "--",
        "/hg/node", "/hg/pty-host.mjs", "100", "32", "/hg/herdr", "client"], {
        PATH: "/hg:/usr/bin:/bin", HOME: "/work", TMPDIR: "/work", XDG_CONFIG_HOME: "/work/config", XDG_STATE_HOME: "/work/state",
        LANG: "C.UTF-8", HERDR_CONFIG_PATH: "/work/herdr.toml", HERDR_CLIENT_SOCKET_PATH: "/work/client.sock", HERDR_REMOTE_KEYBINDINGS: "server",
      });
      pty.stdout!.on("data", (chunk: Buffer) => {
        if (signal.aborted || ws.readyState !== ws.OPEN || ws.bufferedAmount + chunk.length > MAX_QUEUE) return stop();
        if (!ready) {
          if (earlyBytes + chunk.length > MAX_QUEUE) return stop();
          if (!publisherReady) { early.push(chunk); earlyBytes += chunk.length; return; }
          ready = true;
          clearTimeout(handshake);
          ws.send('{"type":"ready"}', (err) => { if (err) stop(); });
          if (earlyBytes) ws.send(Buffer.concat(early, earlyBytes), { binary: true }, (err) => { if (err) stop(); });
          early.length = 0;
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
      listening?.close();
      try {
        await Promise.all(children);
        if (dir) await rm(dir, { recursive: true, force: true });
      } finally { active = false; }
    }
  };
}
