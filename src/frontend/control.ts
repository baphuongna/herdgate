import { chmodSync, lstatSync, type Stats } from "node:fs";
import { createConnection, createServer, type Socket } from "node:net";
import { join } from "node:path";
import { privateStateDir } from "./config.ts";
import { HttpFault, WATCHDOG_INTERVAL_MS, isToken } from "./session.ts";

const MAX_LINE = 4096;
const CONTROL_TIMEOUT_MS = 1_000;
type Command = "login" | "status";
/** `usage_vendors`: the running service's latched Usage vendor setting (src/frontend/config.ts); a stopped reply carries none. */
type Status = { status: "starting" | "ready" | "degraded" | "stopped"; address?: string; restarts?: number; role?: "drive" | "watch"; usage_vendors?: "off" | "on"; sessions?: number; reason?: string };
type Reply = { ok: true; status: Status } | { ok: true; code: string } | { ok: false; code: string };

function controlPath(dir: string) {
  const path = join(dir, "control.sock");
  if (Buffer.byteLength(path) > 100) throw new Error("Herdgate frontend control socket path is too long; shorten HERDGATE_FRONTEND_STATE_DIR");
  return path;
}

function verified(path: string): Stats {
  const entry = lstatSync(path);
  if (!entry.isSocket() || entry.uid !== process.getuid?.() || (entry.mode & 0o7777) !== 0o600) {
    throw new Error("Frontend control socket must be owned by the current user and mode 0600");
  }
  return entry;
}

function missing(err: unknown) { return (err as NodeJS.ErrnoException | undefined)?.code === "ENOENT"; }

function readLine(socket: Socket, receive: (line: string) => void, invalid: () => void) {
  let data = "";
  function collect(chunk: string) {
    data += chunk;
    if (Buffer.byteLength(data) > MAX_LINE) { socket.off("data", collect); invalid(); return; }
    const nl = data.indexOf("\n");
    if (nl !== -1) { socket.off("data", collect); receive(data.slice(0, nl)); }
  }
  socket.setEncoding("utf8").on("data", collect);
}

export async function serveControl(dir: string, handlers: { status: () => Status; login: () => string; lost: () => void }) {
  privateStateDir(dir, true);
  const path = controlPath(dir);
  try { lstatSync(path); throw new Error("A frontend control socket or stale file already exists; refusing to replace it"); }
  catch (err) { if (!missing(err)) throw err; }
  const connections = new Set<Socket>();
  const server = createServer((socket) => {
    connections.add(socket);
    socket.once("close", () => connections.delete(socket));
    socket.on("error", () => socket.destroy());
    const deadline = setTimeout(() => socket.destroy(), CONTROL_TIMEOUT_MS).unref();
    socket.once("close", () => clearTimeout(deadline));
    const send = (reply: Reply) => socket.end(`${JSON.stringify(reply)}\n`);
    readLine(socket, (line) => {
      let message: unknown;
      try { message = JSON.parse(line); } catch { /* handled below */ }
      const command = message && typeof message === "object" && "command" in message ? message.command : undefined;
      if (command === "status") send({ ok: true, status: handlers.status() });
      else if (command === "login") {
        try { send({ ok: true, code: handlers.login() }); }
        catch (err) { send({ ok: false, code: err instanceof HttpFault ? err.code : "frontend_starting" }); }
      } else send({ ok: false, code: "invalid_command" });
    }, () => send({ ok: false, code: "invalid_command" }));
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.once("listening", () => { server.off("error", reject); resolve(); });
    const oldMask = process.umask(0o077);
    try { server.listen(path); } finally { process.umask(oldMask); }
  });
  let identity: Stats;
  try { chmodSync(path, 0o600); identity = verified(path); }
  catch (error) { await new Promise<void>((done) => server.close(() => done())); throw error; }
  const watchdog = setInterval(() => {
    try {
      privateStateDir(dir);
      const current = verified(path);
      if (current.dev === identity.dev && current.ino === identity.ino) return;
    } catch { /* lost its private listener */ }
    handlers.lost();
  }, WATCHDOG_INTERVAL_MS).unref();
  return {
    close() {
      clearInterval(watchdog);
      return new Promise<void>((done) => {
        server.close(() => done());
        for (const socket of connections) socket.destroy();
      });
    },
  };
}

export function callControl(dir: string, command: "status"): Promise<Status>;
export function callControl(dir: string, command: "login"): Promise<string>;
export async function callControl(dir: string, command: Command): Promise<Status | string> {
  const path = controlPath(dir);
  try { privateStateDir(dir); verified(path); }
  catch (err) {
    if (!missing(err)) throw err;
    if (command === "status") return { status: "stopped" };
    throw new Error("Frontend is stopped; run herdgate frontend first");
  }
  return new Promise((resolve, reject) => {
    const socket = createConnection(path);
    const failure = () => { socket.destroy(); reject(new Error("Frontend control socket is not responding")); };
    const timer = setTimeout(failure, CONTROL_TIMEOUT_MS);
    socket.once("close", () => { clearTimeout(timer); failure(); });
    socket.once("error", failure);
    socket.once("connect", () => socket.write(`${JSON.stringify({ command })}\n`));
    readLine(socket, (line) => {
      try {
        const reply = JSON.parse(line) as Reply;
        if (reply.ok === true && command === "login" && "code" in reply && isToken(reply.code)) resolve(reply.code);
        else if (reply.ok === true && command === "status" && "status" in reply && reply.status && ["starting", "ready", "degraded"].includes(reply.status.status)) resolve(reply.status);
        else if (reply.ok === false && reply.code === "login_rate_limited") reject(new Error("Too many login codes requested; try again in one minute"));
        else if (reply.ok === false && reply.code === "frontend_starting") reject(new Error("Frontend is still starting"));
        else failure();
      } catch { failure(); }
      socket.destroy();
    }, failure);
  });
}
