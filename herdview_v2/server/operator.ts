import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { HerdviewCore } from "../adapter/core.ts";
import { Pacer } from "../adapter/pacer.ts";
import { CREDENTIALS_PATH, createBridge, type AppHandler } from "./bridge.ts";
import type { DeviceStore } from "./device-store.ts";

const COOKIE = "__Host-herdview_operator";
const IDLE_MS = 12 * 60 * 60_000;
const ABSOLUTE_MS = 30 * 24 * 60 * 60_000;
const digest = (value: string): Buffer => createHash("sha256").update(value).digest();
/** Login attempts a client may make in a burst, refilled at this rate per second. */
const LOGIN_RATE_PER_S = 0.25;
const LOGIN_BURST = 12;
/** Bounds the per-client budgets kept in memory; the least recently used client is dropped past this. */
const MAX_LOGIN_CLIENTS = 1024;
/**
 * A ceiling over every client together. The per-client key trusts `cf-connecting-ip`, which a caller
 * that reaches this port without the tunnel can rotate; this keeps password guessing bounded anyway.
 */
const LOGIN_GLOBAL_RATE_PER_S = 1;
const LOGIN_GLOBAL_BURST = 30;

/** The caller's address: Cloudflare's header when the tunnel sets it, else the socket's own. */
function clientKey(req: IncomingMessage): string {
  const forwarded = req.headers["cf-connecting-ip"];
  if (typeof forwarded === "string" && forwarded.trim() !== "") return forwarded.trim();
  return req.socket.remoteAddress ?? "unknown";
}
// The login page carries its own copy of the TavrixUI tokens it uses (values from src/app/tokens.css, dark by default,
// light under prefers-color-scheme). test/operator-brand.test.ts fails when a copy drifts from tokens.css. Inline
// <style> is allowed by this page's CSP (`style-src 'self' 'unsafe-inline'`); the page has no script.
const HTML = `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Herdview · Terminal</title><style>:root{color-scheme:dark;--aui-page:#111113;--aui-surface:#1c1c1e;--aui-border-strong:rgba(255, 255, 255, 0.2);--aui-ink:rgba(255, 255, 255, 0.9);--aui-muted:rgba(255, 255, 255, 0.46);--aui-placeholder:rgba(255, 255, 255, 0.3);--aui-primary:rgba(255, 255, 255, 0.9);--aui-on-primary:#161618;--aui-focus:rgba(77, 141, 255, 0.8)}@media (prefers-color-scheme:light){:root{color-scheme:light;--aui-page:#f7f7f8;--aui-surface:#ffffff;--aui-border-strong:rgba(0, 0, 0, 0.13);--aui-ink:rgba(0, 0, 0, 0.88);--aui-muted:rgba(0, 0, 0, 0.56);--aui-placeholder:rgba(0, 0, 0, 0.3);--aui-primary:rgba(0, 0, 0, 0.88);--aui-on-primary:#ffffff;--aui-focus:rgba(0, 96, 226, 0.7)}}body{background:var(--aui-page);color:var(--aui-ink);font:16px system-ui;margin:0;display:grid;place-items:center;min-height:100dvh}main{box-sizing:border-box;width:min(calc(100% - 32px),420px);padding:24px;background:var(--aui-surface);border:1px solid var(--aui-border-strong);border-radius:12px}h1{font-size:22px;margin:0}p{color:var(--aui-muted)}label{display:block;margin-bottom:6px}input,button{box-sizing:border-box;width:100%;border-radius:6px;padding:.65em;font:inherit}input{background:var(--aui-page);color:var(--aui-ink);border:1px solid var(--aui-placeholder)}button{margin-top:12px;background:var(--aui-primary);color:var(--aui-on-primary);border:0;font-weight:600}input:focus-visible,button:focus-visible{outline:2px solid var(--aui-focus);outline-offset:2px}</style><main><h1>Herdview · Terminal</h1><p>Phiên điều khiển riêng. Lệnh chạy trên máy chủ đã kết nối.</p><form method="post" action="/__operator/login"><label for="pass">Mật khẩu điều khiển</label><input id="pass" name="password" type="text" required autocomplete="new-password" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="96"><button type="submit">Mở Terminal</button></form></main></html>`;

interface OperatorOptions {
  core: HerdviewCore;
  /** D9: Next's request handler, production only (the operator refuses dev mode). */
  handler: AppHandler;
  origin: string;
  password: string;
  /** Fixed deadline, or null for a resident operator. */
  expiresAt: number | null;
  now?: () => number;
  /** §14.O.3: the pairings this machine remembers for whoever signs in here. */
  credentials?: DeviceStore;
}

/** The local app behind an authenticated Cloudflare Tunnel origin. Bind only to loopback. */
/** A top-level page load: the browser says so (`Sec-Fetch-Mode: navigate`), or, without that header, a GET for HTML that is not an App Router fetch. */
function navigation(req: IncomingMessage): boolean {
  if (req.method !== "GET" && req.method !== "HEAD") return false;
  const mode = req.headers["sec-fetch-mode"];
  if (typeof mode === "string") return mode === "navigate";
  if (req.headers.rsc !== undefined || req.url?.includes("_rsc=")) return false;
  return /\btext\/html\b/i.test(req.headers.accept ?? "");
}

export function createOperator({ core, handler, origin, password, expiresAt, now = Date.now, credentials }: OperatorOptions) {
  const url = new URL(origin);
  if (url.origin !== origin || url.protocol !== "https:") throw new Error("An exact HTTPS origin is required");
  if (!/^[\w-]{32,96}$/.test(password)) throw new Error("Use a random base64url operator password (at least 32 chars)");
  const lifetime = expiresAt === null ? null : expiresAt - now();
  if (lifetime !== null && (!Number.isFinite(lifetime) || lifetime <= 0 || lifetime > 2 * 60 * 60_000)) throw new Error("Invalid operator lifetime");
  const expected = digest(password);
  // One login budget per client: a shared one would let any caller lock out the real operator.
  const paces = new Map<string, Pacer>();
  const globalPace = new Pacer(LOGIN_GLOBAL_RATE_PER_S, LOGIN_GLOBAL_BURST);
  const paceFor = (req: IncomingMessage): Pacer => {
    const key = clientKey(req);
    const known = paces.get(key);
    if (known) {
      paces.delete(key); // re-insert to mark it most recently used
      paces.set(key, known);
      return known;
    }
    if (paces.size >= MAX_LOGIN_CLIENTS) paces.delete(paces.keys().next().value!);
    const pacer = new Pacer(LOGIN_RATE_PER_S, LOGIN_BURST);
    paces.set(key, pacer);
    return pacer;
  };
  type Session = { loginAt: number; lastSeen: number };
  const sessions = new Map<string, Session>();
  let stopped = false;
  const active = () => !stopped && (expiresAt === null || now() < expiresAt);
  const ended = (entry: Session, at: number) => at - entry.lastSeen >= IDLE_MS || at - entry.loginAt >= ABSOLUTE_MS;
  const sweep = () => {
    const at = now();
    for (const [key, entry] of sessions) if (ended(entry, at)) sessions.delete(key);
  };
  const session = (req: IncomingMessage): string | undefined => {
    const value = req.headers.cookie?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    return value && /^[\w-]{43}$/.test(value) ? digest(value).toString("hex") : undefined;
  };
  const secure = (req: IncomingMessage): boolean => {
    if (req.headers["x-forwarded-proto"] !== "https" || typeof req.headers["cf-visitor"] !== "string") return false;
    try { return JSON.parse(req.headers["cf-visitor"])?.scheme === "https"; }
    catch { return false; }
  };
  const lookup = (key: string | undefined, touch = false): Session | undefined => {
    if (!active() || key === undefined) return;
    const entry = sessions.get(key);
    if (!entry || expiresAt !== null) return entry;
    const at = now();
    if (ended(entry, at)) return;
    if (touch) {
      entry.lastSeen = at;
      sessions.delete(key);
      sessions.set(key, entry); // resident LRU; bounded windows retain login order
    }
    return entry;
  };
  const setCookie = (value: string, age: number) => `${COOKIE}=${value}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Strict`;
  const handle = async (req: IncomingMessage, res: ServerResponse, serve: (path: string) => void): Promise<void> => {
    if (expiresAt === null) sweep();
    res.setHeader("cache-control", "private, no-store");
    res.setHeader("strict-transport-security", "max-age=86400");
    res.setHeader("x-content-type-options", "nosniff");
    // Browsers can turn POST Origin into null under no-referrer (including this same-site form).
    res.setHeader("referrer-policy", "same-origin");
    // The same app can pair/reconnect to a user-selected HTTPS Gate. Keep scripts and the
    // shell worker same-origin; `no-store` tells the worker not to cache this session's assets.
    res.setHeader("content-security-policy", "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; connect-src 'self' https: wss:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'");
    // Ticket 14: an error never goes out bare. A body with no content type is what Safari (and Chrome, now and then)
    // saves as a download instead of showing, which is what an expired session looked like on a phone.
    const end = (status: number, body = "") => {
      if (status >= 400 && !res.hasHeader("content-type")) {
        res.setHeader("content-type", "text/plain; charset=utf-8");
        body ||= `${status}`;
      }
      res.writeHead(status).end(body);
    };
    if (req.headers.host !== url.host) return end(421);
    if (!secure(req)) {
      if (req.method !== "GET" && req.method !== "HEAD") return end(403);
      res.setHeader("location", origin + "/");
      return end(308);
    }
    if (!active()) return end(410, "Operator session expired.");
    const path = req.url;
    if (req.method === "POST" && (path === "/__operator/login" || path === "/__operator/logout")) {
      if (req.headers.origin !== origin) return end(403);
      if (path === "/__operator/logout") {
        const key = session(req);
        if (key) sessions.delete(key);
        bridge.revoke();
        res.setHeader("set-cookie", setCookie("", 0));
      } else {
        if (req.headers["content-type"]?.split(";", 1)[0] !== "application/x-www-form-urlencoded") return end(403);
        if (!paceFor(req).take() || !globalPace.take()) return end(429, "Please try again shortly.");
        let size = 0;
        const body: Buffer[] = [];
        // Do not destroy the request before the 413 has gone out.
        for await (const chunk of req.iterator({ destroyOnReturn: false })) {
          size += chunk.length;
          if (size > 512) { res.setHeader("connection", "close"); return end(413); }
          body.push(chunk);
        }
        const submitted = (new URLSearchParams(Buffer.concat(body).toString("utf8")).get("password") ?? "").trim();
        if (!active() || !timingSafeEqual(digest(submitted), expected)) return end(403, "Incorrect operator password.");
        const old = session(req);
        if (old) sessions.delete(old);
        if (expiresAt === null) sweep(); // reading the login body may have taken time
        if (sessions.size >= 8) sessions.delete(sessions.keys().next().value!);
        const next = randomBytes(32).toString("base64url");
        const at = now();
        sessions.set(digest(next).toString("hex"), { loginAt: at, lastSeen: at });
        bridge.revoke();
        const age = expiresAt === null ? ABSOLUTE_MS / 1000 : Math.max(0, Math.floor((expiresAt - now()) / 1000));
        res.setHeader("set-cookie", setCookie(next, age));
      }
      res.setHeader("location", "/");
      return end(303);
    }
    const pathname = path?.split("?", 1)[0];
    // §14.O.3: the machine's remembered pairings change through PUT/DELETE on one path — behind the
    // same lease as everything else below, and from this origin only (the bridge checks the entry).
    const remembered = pathname === CREDENTIALS_PATH && (req.method === "PUT" || req.method === "DELETE");
    if (req.method !== "GET" && req.method !== "HEAD" && !remembered) return end(405);
    if (remembered && req.headers.origin !== origin) return end(403);
    if (!pathname?.startsWith("/") || pathname.startsWith("//")) return end(400);
    // S3c: the page cannot read its HttpOnly cookie, so the endpoint answers the one number the
    // session banner needs — when this lease ends. Same lease as the upgrade path; `no-store` is
    // already set, and nothing here is logged.
    if (req.method === "GET" && pathname === "/__operator/session") {
      const entry = lookup(session(req), true);
      if (!entry) return end(401);
      res.setHeader("content-type", "application/json; charset=utf-8");
      return end(200, JSON.stringify(expiresAt === null
        ? { resident: true, expiresAt: null, idleMs: IDLE_MS, absoluteMs: ABSOLUTE_MS, lastSeenAt: new Date(entry.lastSeen).toISOString() }
        : { expiresAt: new Date(expiresAt).toISOString() }));
    }
    // S3c: the banner's "Extend" lands here. There is no renewal API (the ≤ 2 h lifetime is fixed
    // at start), so signing in again is the whole action: GET shows the same password page the
    // root shows an unauthenticated visitor, and POST re-issues the cookie for the time left.
    if (req.method === "GET" && pathname === "/__operator/login") {
      if (expiresAt === null) lookup(session(req), true);
      res.setHeader("content-type", "text/html; charset=utf-8");
      return end(200, HTML);
    }
    if (!lookup(session(req), true)) {
      // Ticket 14: a page opened without a session (expired, signed out, or a reload of a deep link) goes to the
      // sign-in page instead of a blank 401. An App Router fetch (RSC) and every asset keep the 401: the router then
      // loads the page itself, which lands here as a navigation.
      if (pathname !== "/" && navigation(req)) {
        res.setHeader("location", "/");
        return end(303);
      }
      if (pathname !== "/") return end(401, "Sign in required.");
      res.setHeader("content-type", "text/html; charset=utf-8");
      return end(200, HTML);
    }
    serve(pathname);
  };
  const bridge = createBridge({ core, handler, scope: "act", token: null, loopback: true, credentials, access: {
    http: (req, res, serve) => { void handle(req, res, serve).catch(() => res.headersSent ? res.destroy() : res.writeHead(400).end()); },
    upgrade: (req) => {
      if (req.headers.host !== url.host || req.url !== "/ws" || req.headers.origin !== origin || !secure(req)) return null;
      if (expiresAt === null) sweep();
      const key = session(req);
      // The upgrade is a request. Subsequent lease checks (including server heartbeats) are not.
      return lookup(key, true) ? { valid: () => lookup(key) !== undefined } : null;
    },
  } });
  const timer = lifetime === null
    ? setInterval(() => { sweep(); bridge.revoke(); }, 60_000).unref()
    : setTimeout(() => { sessions.clear(); bridge.revoke(); }, lifetime).unref();
  return { server: bridge.server, close() {
    if (stopped) return;
    stopped = true;
    if (lifetime === null) clearInterval(timer); else clearTimeout(timer);
    sessions.clear();
    bridge.close();
  } };
}
