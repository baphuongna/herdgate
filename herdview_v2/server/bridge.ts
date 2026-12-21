import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import type { HerdviewCore } from "../adapter/core.ts";
import { Pacer } from "../adapter/pacer.ts";
import { decode, encode, HELLO_TIMEOUT_MS, MAX_FRAME_BYTES, RATE_BURST, RATE_MSG_PER_S, type Scope } from "../src/lib/protocol/envelope.ts";
import { CACHE_HASHED, isHashedAsset } from "./app-policy.ts";
import type { DeviceStore } from "./device-store.ts";

/** What `next().getRequestHandler()` is: it owns the response, so a failure is a rejected promise. */
export type AppHandler = (req: IncomingMessage, res: ServerResponse) => void | Promise<void>;

interface BridgeAccess {
  http(req: IncomingMessage, res: ServerResponse, serve: (path: string) => void): void;
  upgrade(req: IncomingMessage): { valid(): boolean } | null;
}

interface BridgeOptions {
  core: HerdviewCore;
  /** D9: answers every request the bridge's own routes do not (Next's request handler). */
  handler: AppHandler;
  scope: Scope;
  token: string | null;
  loopback: boolean;
  devOrigin?: string;
  /**
   * D9, dev only: an upgrade that is not `/ws` (Next's HMR socket) is left to the handler's own
   * upgrade listener instead of being refused. Never set it behind `access` (the operator refuses dev mode).
   */
  passUpgrades?: boolean;
  helloTimeoutMs?: number;
  access?: BridgeAccess;
  /** §14.O.3: the pairings this machine remembers; without one the page keeps them in its browser only. */
  credentials?: DeviceStore;
  log?: (line: string) => void;
}

const LOCAL_NAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);
const HTTP_ORIGIN = /^(https?):\/\/(\[[\da-f:]+\]|[a-z\d.-]+)(?::\d+)?$/i;
/** §14.O.3: the pairings this machine remembers, read and changed by the pages this server serves. */
export const CREDENTIALS_PATH = "/herdview/credentials";
/** One entry is at most 4 KiB (device-store.ts); the JSON envelope around it stays well inside this. */
const CREDENTIALS_BODY_MAX = 8192;
/** Failed hellos one address may make in a window before its new sockets are refused. */
const HELLO_FAILURE_LIMIT = 10;
const HELLO_FAILURE_WINDOW_MS = 60_000;
/** Bounds the throttle's memory: one entry per address, the oldest is dropped past this. */
const MAX_THROTTLED_ADDRESSES = 1024;
/** Close code for a peer throttled after too many failed hellos (application range). */
const TOO_MANY_ATTEMPTS = 4029;
const digest = (value: string): Buffer => createHash("sha256").update(value).digest();

type Hello = Awaited<ReturnType<HerdviewCore["hello"]>>;

/** Health probe data: backend names and online flags only, never host details. */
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

/** `writeHead` takes an object, a flat array or an array of pairs; header names are case-insensitive. */
function withoutCacheControl(headers: unknown): unknown {
  if (Array.isArray(headers)) {
    if (headers.length > 0 && Array.isArray(headers[0])) return headers.filter((pair) => String(pair[0]).toLowerCase() !== "cache-control");
    const kept: unknown[] = [];
    for (let i = 0; i < headers.length; i += 2) if (String(headers[i]).toLowerCase() !== "cache-control") kept.push(headers[i], headers[i + 1]);
    return kept;
  }
  if (headers === null || typeof headers !== "object") return headers;
  return Object.fromEntries(Object.entries(headers).filter(([name]) => name.toLowerCase() !== "cache-control"));
}

/**
 * Sets `cache-control` and turns every later change to it, by whoever writes the response, into a no-op.
 * An error answer (status 400 or more) is never cacheable, whatever tier was pinned: it goes out as
 * `private, no-store`.
 */
function pinCacheControl(res: ServerResponse, value: string): void {
  res.setHeader("cache-control", value);
  const pinned = (name: unknown): boolean => String(name).toLowerCase() === "cache-control";
  const setHeader = res.setHeader.bind(res);
  const appendHeader = res.appendHeader.bind(res);
  const removeHeader = res.removeHeader.bind(res);
  const writeHead = res.writeHead.bind(res) as (...args: unknown[]) => ServerResponse;
  res.setHeader = (name, v) => (pinned(name) ? res : setHeader(name, v));
  res.appendHeader = (name, v) => (pinned(name) ? res : appendHeader(name, v));
  res.removeHeader = (name) => { if (!pinned(name)) removeHeader(name); };
  res.writeHead = ((status: number, ...rest: unknown[]) => {
    if (status >= 400) setHeader("cache-control", "private, no-store");
    return writeHead(status, ...rest.map(withoutCacheControl));
  }) as typeof res.writeHead;
}

export function createBridge({ core, handler, scope, token, loopback, devOrigin, passUpgrades = false, helloTimeoutMs = HELLO_TIMEOUT_MS, access, credentials, log = () => {} }: BridgeOptions) {
  const allowedDevOrigin = devOrigin === undefined ? undefined : httpOrigin(devOrigin)?.origin;
  if (devOrigin !== undefined && allowedDevOrigin === undefined) throw new Error("HERDVIEW_DEV_ORIGIN must be a single HTTP(S) origin without a path");

  const expectedToken = token === null ? null : digest(token);
  // Compare digests, so the lengths match and the check does not leak the token's prefix by timing.
  const tokenMatches = (presented: unknown): boolean =>
    expectedToken === null || (typeof presented === "string" && timingSafeEqual(digest(presented), expectedToken));
  const throttle = helloThrottle();
  // Share a status check while it is in progress, not a stale snapshot. This is independent
  // of the protocol's deadline for the peer to send hello.
  let pendingStatus: ReturnType<HerdviewCore["hello"]> | undefined;
  const status = () => pendingStatus ??= core.hello(scope).finally(() => { pendingStatus = undefined; });
  /** The Host names a loopback server answers to; a name that merely resolves here (rebinding) is not one. */
  const loopbackHost = (host: string | undefined): boolean => {
    try {
      return LOCAL_NAMES.has(new URL(`http://${host}`).hostname);
    } catch {
      return false;
    }
  };
  // §14.O.3. Reading is a GET like any file on this origin — and on a loopback server the Host must be a
  // loopback name, so a page that rebound a name to this port cannot read the memory. A change (PUT,
  // DELETE) also needs an `Origin` the upgrade path would accept: a browser always sends one with
  // these methods. Behind an access layer (the operator) that layer has authenticated the call and
  // checked the origin itself. Never cached: the answer is different for every machine and moment.
  const credentialsCall = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const end = (status: number, body = "", headers: Record<string, string> = {}): void => {
      if (!res.destroyed) res.writeHead(status, { "cache-control": "no-store", ...headers }).end(body);
    };
    if (!credentials) return end(404);
    if (!access && loopback && !loopbackHost(req.headers.host)) return end(403);
    if (!access && req.headers.origin !== undefined && !browserOriginAllowed(req.headers.origin, req.headers.host, loopback, allowedDevOrigin)) return end(403);
    if (req.method === "GET" || req.method === "HEAD") {
      const body = JSON.stringify({ entries: credentials.entries() });
      return end(200, req.method === "HEAD" ? "" : body, { "content-type": "application/json; charset=utf-8", "content-length": String(Buffer.byteLength(body)) });
    }
    if (req.method !== "PUT" && req.method !== "DELETE") return end(405, "", { allow: "GET, HEAD, PUT, DELETE" });
    if (!access && (req.headers.origin === undefined || !browserOriginAllowed(req.headers.origin, req.headers.host, loopback, allowedDevOrigin))) return end(403);
    if (req.method === "DELETE") {
      const key = new URL(req.url ?? "/", "http://x").searchParams.get("key");
      return key ? end(credentials.remove(key) ? 204 : 500) : end(400);
    }
    const type = req.headers["content-type"]?.split(";", 1)[0];
    if (type !== "application/json") return end(415);
    const chunks: Buffer[] = [];
    let size = 0;
    // Do not destroy the request before the 413 has gone out.
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > CREDENTIALS_BODY_MAX) return end(413);
      chunks.push(chunk);
    }
    let body: unknown = null;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      return end(400);
    }
    const { key, value } = (body ?? {}) as { key?: unknown; value?: unknown };
    if (typeof key !== "string" || typeof value !== "string") return end(400);
    const result = credentials.put(key, value);
    return end(result === "stored" ? 204 : result === "invalid" ? 400 : result === "full" ? 507 : 500);
  };
  // After admission, both listeners serve the same app routes and files.
  const serve = (req: IncomingMessage, res: ServerResponse, pathname: string | undefined, cacheOverride?: string) => {
    // Origin-form HTTP targets only. Use the path without parsing a client-controlled authority.
    if (!pathname?.startsWith("/") || pathname.startsWith("//")) {
      res.writeHead(400).end();
      return;
    }
    if (pathname === "/herdview/health") {
      void status().then((hello) => {
        if (res.destroyed) return;
        res.writeHead(200, { "content-type": "application/json", "cache-control": cacheOverride ?? "no-store" }).end(JSON.stringify(healthOf(hello)));
      });
      return;
    }
    if (pathname === CREDENTIALS_PATH) {
      void credentialsCall(req, res).catch(() => {
        if (!res.destroyed) res.destroy();
      });
      return;
    }
    // The sharing layer handles its own routes. Local has no expiring session to report.
    if (pathname.startsWith("/__operator/")) {
      res.writeHead(pathname === "/__operator/session" ? 204 : 404, { "cache-control": "no-store" }).end();
      return;
    }
    // The handler (Next) sets its own cache headers; the access layer's override wins over them.
    if (cacheOverride !== undefined) pinCacheControl(res, cacheOverride);
    const fail = (): void => {
      if (res.headersSent) res.destroy();
      else res.writeHead(500, { "content-type": "text/plain; charset=utf-8" }).end("read error");
    };
    try {
      void Promise.resolve(handler(req, res)).catch(fail);
    } catch {
      fail();
    }
  };
  const server = createServer({ headersTimeout: 5_000, requestTimeout: 10_000, connectionsCheckingInterval: 2_000, maxHeaderSize: 8192 }, (req, res) => {
    if (access) {
      access.http(req, res, (pathname) => {
        const override = (req.method === "GET" || req.method === "HEAD") && isHashedAsset(pathname) ? CACHE_HASHED : "private, no-store";
        serve(req, res, pathname, override);
      });
      return;
    }
    if (req.method !== "GET" && req.method !== "HEAD" && !(credentials && req.url?.split("?", 1)[0] === CREDENTIALS_PATH)) {
      res.writeHead(405, { allow: "GET, HEAD" }).end();
      return;
    }
    serve(req, res, req.url?.split("?", 1)[0]);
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
    if (passUpgrades && req.url?.split("?", 1)[0] !== "/ws") return; // dev: the handler's own listener answers (HMR)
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
      // Internal flag (never from the payload): search is allowed only on a loopback bridge or behind the
      // operator's access lease; a paired Gate host passes neither and is refused in the core.
      const localSearch = access !== undefined || loopback === true;
      core.handle({ device, scope, send: (payload) => send({ t: "frame", payload }), localSearch }, envelope["payload"]);
    });
  }

  return {
    server,
    status,
    revoke,
    /** Test seam (ticket 07): cut every open socket, keep the server, so a suite can watch the client reconnect. */
    dropConnections(): void {
      for (const ws of sockets.clients) ws.terminate();
    },
    close(): void {
      clearInterval(heartbeat);
      for (const ws of sockets.clients) ws.terminate();
      sockets.close();
      server.close();
      core.close();
    },
  };
}
