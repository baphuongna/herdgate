import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import type { HerdviewCore } from "../adapter/core.ts";
import { Pacer } from "../adapter/pacer.ts";
import { decode, encode, HELLO_TIMEOUT_MS, MAX_FRAME_BYTES, RATE_BURST, RATE_MSG_PER_S, type Scope } from "../src/lib/protocol/envelope.ts";
import { staticFiles } from "./static.ts";

interface BridgeAccess {
  http(req: IncomingMessage, res: ServerResponse, serve: (path: string) => void): void;
  upgrade(req: IncomingMessage): { valid(): boolean } | null;
  allow(payload: unknown): boolean;
}

interface BridgeOptions {
  core: HerdviewCore;
  dist: string;
  vendor: string;
  scope: Scope;
  token: string | null;
  loopback: boolean;
  devOrigin?: string;
  helloTimeoutMs?: number;
  access?: BridgeAccess;
  log?: (line: string) => void;
}

const LOCAL_NAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);
const HTTP_ORIGIN = /^(https?):\/\/(\[[\da-f:]+\]|[a-z\d.-]+)(?::\d+)?$/i;
/** Failed hellos one address may make in a window before its new sockets are refused. */
const HELLO_FAILURE_LIMIT = 10;
const HELLO_FAILURE_WINDOW_MS = 60_000;
/** Bounds the throttle's memory: one entry per address, the oldest is dropped past this. */
const MAX_THROTTLED_ADDRESSES = 1024;
/** Close code for a peer throttled after too many failed hellos (application range). */
const TOO_MANY_ATTEMPTS = 4029;
const digest = (value: string): Buffer => createHash("sha256").update(value).digest();

type Hello = Awaited<ReturnType<HerdviewCore["hello"]>>;

/** The probe is open to anyone who reaches the port: backend names and online flags only. */
export function healthOf(hello: Hello): { ok: true; backends: Array<{ name: string; online: boolean }> } {
  return { ok: true, backends: hello.backends.map(({ backend, online }) => ({ name: backend, online })) };
}

/** Failed hellos per address in a fixed window, so a throttled peer may retry after the window. */
function helloThrottle() {
  const windows = new Map<string, { failures: number; resetAt: number }>();
  const prune = (now: number): void => {
    if (windows.size < MAX_THROTTLED_ADDRESSES) return;
    for (const [address, window] of windows) if (window.resetAt <= now) windows.delete(address);
    if (windows.size >= MAX_THROTTLED_ADDRESSES) windows.delete(windows.keys().next().value!);
  };
  return {
    blocked(address: string, now = Date.now()): boolean {
      const window = windows.get(address);
      return window !== undefined && window.resetAt > now && window.failures >= HELLO_FAILURE_LIMIT;
    },
    fail(address: string, now = Date.now()): void {
      prune(now);
      const window = windows.get(address);
      if (window === undefined || window.resetAt <= now) windows.set(address, { failures: 1, resetAt: now + HELLO_FAILURE_WINDOW_MS });
      else window.failures += 1;
    },
  };
}

function httpOrigin(value: string): URL | undefined {
  if (!HTTP_ORIGIN.test(value)) return undefined;
  try {
    return new URL(value);
  } catch {
    return undefined;
  }
}

function browserOriginAllowed(origin: string | undefined, host: string | undefined, loopback: boolean, devOrigin?: string): boolean {
  if (origin === undefined) return true; // native clients still require hello and any configured token
  const browser = httpOrigin(origin);
  if (!browser) return false; // opaque (null), multiple origins, or not an HTTP(S) origin
  if (browser.origin === devOrigin) return true;
  const target = host ? httpOrigin(`http://${host}`) : undefined;
  // Trust the HTTP Host, not forwarded headers. Vite preserves Host and Origin. When bound
  // locally, require a loopback name too; matching an arbitrary DNS name is not sufficient.
  return target !== undefined && browser.origin === target.origin && (!loopback || LOCAL_NAMES.has(target.hostname));
}

export function createBridge({ core, dist, vendor, scope, token, loopback, devOrigin, helloTimeoutMs = HELLO_TIMEOUT_MS, access, log = () => {} }: BridgeOptions) {
  const allowedDevOrigin = devOrigin === undefined ? undefined : httpOrigin(devOrigin)?.origin;
  if (devOrigin !== undefined && allowedDevOrigin === undefined) throw new Error("HERDVIEW_DEV_ORIGIN must be a single HTTP(S) origin without a path");

  const serveStatic = staticFiles(dist, vendor);
  const expectedToken = token === null ? null : digest(token);
  // Compare digests, so the lengths match and the check does not leak the token's prefix by timing.
  const tokenMatches = (presented: unknown): boolean =>
    expectedToken === null || (typeof presented === "string" && timingSafeEqual(digest(presented), expectedToken));
  const throttle = helloThrottle();
  // Share a status check while it is in progress, not a stale snapshot. This is independent
  // of the protocol's deadline for the peer to send hello.
  let pendingStatus: ReturnType<HerdviewCore["hello"]> | undefined;
  const status = () => pendingStatus ??= core.hello(scope).finally(() => { pendingStatus = undefined; });
  const server = createServer({ headersTimeout: 5_000, requestTimeout: 10_000, connectionsCheckingInterval: 2_000, maxHeaderSize: 8192 }, (req, res) => {
    if (access) {
      access.http(req, res, (pathname) => serveStatic(req, res, pathname, "private, no-store"));
      return;
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { allow: "GET, HEAD" }).end();
      return;
    }
    // Origin-form HTTP targets only. Use the path without parsing a client-controlled authority.
    const pathname = req.url?.split("?", 1)[0];
    if (!pathname?.startsWith("/") || pathname.startsWith("//")) {
      res.writeHead(400).end();
      return;
    }
    if (pathname === "/herdview/health") {
      void status().then((hello) => {
        if (res.destroyed) return;
        res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(healthOf(hello)));
      });
      return;
    }
    try {
      serveStatic(req, res, pathname);
    } catch {
      if (res.headersSent) res.destroy();
      else res.writeHead(500, { "content-type": "text/plain; charset=utf-8" }).end("read error");
    }
  });

  // The operator uses this bridge too. Keep dictionaries isolated per message, and retain the
  // same inbound limit on inflated data (ws checks maxPayload after decompression as well).
  const sockets = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_FRAME_BYTES,
    perMessageDeflate: {
      threshold: 1024,
      concurrencyLimit: 2,
      clientNoContextTakeover: true,
      serverNoContextTakeover: true,
    },
  });
  const leases = new Map<WebSocket, { valid(): boolean; disconnect(): void }>();
  const revoke = (): void => {
    for (const lease of leases.values()) if (!lease.valid()) lease.disconnect();
  };
  if (access) {
    server.maxConnections = 64;
    server.setTimeout(12_000, (socket) => socket.destroy());
  }
  const alive = new Set<WebSocket>();
  const heartbeat = setInterval(() => {
    revoke();
    for (const ws of sockets.clients) {
      if (ws.readyState !== ws.OPEN) continue;
      if (alive.delete(ws)) ws.ping();
      else ws.terminate();
    }
  }, 25_000).unref();
  server.on("upgrade", (req, socket, head) => {
    if (req.url?.split("?", 1)[0] !== "/ws" || req.method !== "GET" || req.headers.upgrade?.toLowerCase() !== "websocket") {
      socket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
      return;
    }
    const lease = access?.upgrade(req);
    if (access ? (!lease || sockets.clients.size >= 8) : !browserOriginAllowed(req.headers.origin, req.headers.host, loopback, allowedDevOrigin)) {
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
      return;
    }
    const address = req.socket.remoteAddress ?? "unknown";
    sockets.handleUpgrade(req, socket, head, (ws) => openSocket(ws, address, lease ?? undefined));
  });

  function openSocket(ws: WebSocket, address: string, lease?: { valid(): boolean }): void {
    if (throttle.blocked(address)) {
      ws.close(TOO_MANY_ATTEMPTS, "too many attempts");
      return;
    }
    alive.add(ws);
    ws.on("pong", () => alive.add(ws));
    const device = randomUUID();
    const pacer = new Pacer(RATE_MSG_PER_S, RATE_BURST);
    let phase: "hello" | "status" | "ready" = "hello";
    let dropped = false;
    const open = (): boolean => !dropped && ws.readyState === ws.OPEN;
    const send = (message: Record<string, unknown>): void => {
      if (!open()) return;
      if (lease && !lease.valid()) return disconnect(4003, "Sign in again");
      if (ws.bufferedAmount > 1024 * 1024) { ws.terminate(); return; }
      ws.send(encode(message));
    };
    const helloTimer = setTimeout(() => disconnect(4001, "hello timeout"), helloTimeoutMs);
    const cleanup = (): void => {
      if (dropped) return;
      dropped = true;
      clearTimeout(helloTimer);
      alive.delete(ws);
      leases.delete(ws);
      core.dropDevice(device);
      if (phase === "ready") log(`${device} left`);
    };
    const disconnect = (code: number, reason: string): void => {
      if (code === 4003 && lease) setTimeout(() => ws.terminate(), 1_000).unref();
      ws.close(code, reason);
      cleanup(); // do not wait for the peer to acknowledge closing before dropping its state
    };
    if (lease) leases.set(ws, { valid: lease.valid, disconnect: () => disconnect(4003, "Sign in again") });
    ws.on("close", cleanup);
    ws.on("error", cleanup);
    ws.on("message", (data, binary) => {
      if (!open()) return;
      if (lease && !lease.valid()) return disconnect(4003, "Sign in again");
      if (!pacer.take()) return disconnect(1008, "rate");
      if (binary) return disconnect(1002, "text envelope required");
      const envelope = decode(String(data));
      if (envelope === null) return disconnect(1002, "invalid envelope");
      if (phase === "hello") {
        if (envelope.t !== "hello") return disconnect(1002, "hello first");
        if (!tokenMatches(envelope["token"])) {
          throttle.fail(address);
          send({ t: "error", code: "unauthorized", message: "wrong token" });
          return disconnect(4003, "unauthorized");
        }
        phase = "status";
        clearTimeout(helloTimer);
        void status().then((hello) => {
          if (!open()) return;
          send({ t: "hello", ...hello });
          phase = "ready";
          log(`${device} connected (${scope})`);
        });
        return;
      }
      if (phase === "status") return disconnect(1002, "wait for hello");
      if (envelope.t === "hello") return disconnect(1002, "duplicate hello");
      if (envelope.t === "ping") return send({ t: "pong", n: envelope["n"] });
      if (envelope.t !== "frame") return send({ t: "error", code: "unknown_type", message: envelope.t });
      const payload = envelope["payload"];
      if (access && !access.allow(payload)) {
        if (typeof payload === "object" && payload !== null && "kind" in payload && payload.kind === "rpc" && "id" in payload && typeof payload.id === "string") {
          const backend = "backend" in payload ? payload.backend : undefined;
          send({ t: "frame", payload: { hv: 1, kind: "rpc.result", id: payload.id, ok: false, error: { ...(backend === "hc" || backend === "tui" ? { backend } : {}), code: "operator_method_denied", message: "This endpoint does not allow this method." } } });
          return;
        }
        return disconnect(1002, "invalid payload");
      }
      core.handle({ device, scope, send: (payload) => send({ t: "frame", payload }) }, payload);
    });
  }

  return {
    server,
    status,
    revoke,
    close(): void {
      clearInterval(heartbeat);
      for (const ws of sockets.clients) ws.terminate();
      sockets.close();
      server.close();
      core.close();
    },
  };
}
