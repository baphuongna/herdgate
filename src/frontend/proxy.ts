import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { isIP, type AddressInfo, type Socket } from "node:net";
import { WebSocketServer, type WebSocket } from "ws";
import { forwardHttp, forwardUpgrade, rejectUpgrade, upstreamHeaders } from "./forward.ts";
import type { RemoteMachineTree } from "../../frontend/ovis/shared/herdgate-remote.ts";
import { LOGIN_CSP, loginPage } from "./login-page.ts";
import { SAVED_MACHINE_CATALOG_PATH, type SavedMachine } from "./machine-catalog.ts";
import { COOKIE, PUBLIC_COOKIE, HttpFault, WATCHDOG_INTERVAL_MS, createSessions, sessionCookie, sessionPairValue, type SessionTtl } from "./session.ts";

const MAX_LOGIN_BYTES = 16 * 1024;

export interface ProxyOptions {
  port: number;
  upstreamPort: () => number | undefined;
  secret: string;
  publicHost?: string;
  localLogin?: boolean;
  role?: "drive" | "watch";
  now?: () => number;
  sessionTtl?: SessionTtl;
  readSavedMachines?: () => Promise<readonly SavedMachine[]>;
  readRemoteTree?: (id: string, signal: AbortSignal) => Promise<RemoteMachineTree>;
  openRemoteTui?: (id: string, ws: WebSocket, signal: AbortSignal, touch: () => boolean) => Promise<void>;
  runtimeStatus?: () => { status: "ready" | "starting" | "degraded"; reason?: string; restarts: number };
}

export function validatePublicHost(value: string) {
  if (value.length > 253 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(value) || isIP(value)) {
    throw new Error("HERDGATE_FRONTEND_PUBLIC_HOST must be a plain hostname (no scheme, port, or IP)");
  }
  return value.toLowerCase();
}

function localHeaders(res: ServerResponse) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
}

function json(res: ServerResponse, status: number, body: object) {
  localHeaders(res);
  const text = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(text) }).end(text);
}

const unauthorized = () => new HttpFault(401, "login_required", "Herdgate login required");
const unavailable = () => new HttpFault(502, "upstream_unavailable", "Ovis is unavailable");
const invalidOrigin = () => new HttpFault(403, "invalid_origin", "Use controls from this origin");

function fault(res: ServerResponse, error: unknown) {
  if (res.destroyed) return;
  if (res.headersSent) { res.destroy(); return; }
  const err = error instanceof HttpFault ? error : new HttpFault(500, "internal_error", "Herdgate request failed");
  json(res, err.status, { error: { code: err.code, message: err.message } });
}

function sendLoginPage(res: ServerResponse, status: number, error?: Parameters<typeof loginPage>[0]) {
  localHeaders(res);
  // A native form POST under no-referrer sends Origin: null. Keep the
  // same-origin check intact and still withhold referrers cross-origin.
  res.setHeader("Referrer-Policy", "same-origin");
  res.writeHead(status, { "content-type": "text/html; charset=utf-8", "content-security-policy": LOGIN_CSP, "x-frame-options": "DENY" }).end(loginPage(error));
}

async function loginBody(req: IncomingMessage, form: boolean) {
  const tooLarge = () => new HttpFault(413, "request_too_large", "Login body exceeds 16 KiB");
  if (Number(req.headers["content-length"]) > MAX_LOGIN_BYTES) throw tooLarge();
  const body = await new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    const collect = (chunk: Buffer) => {
      size += chunk.length;
      if (size <= MAX_LOGIN_BYTES) chunks.push(chunk);
      else { req.off("data", collect); chunks.length = 0; reject(tooLarge()); }
    };
    req.on("data", collect);
    req.once("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.once("error", () => reject(new HttpFault(400, "invalid_request", "Login body could not be read")));
  });
  if (form) return new URLSearchParams(body).get("code");
  try {
    const payload: unknown = JSON.parse(body);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error();
    return "code" in payload ? payload.code : undefined;
  } catch { throw new HttpFault(400, "invalid_json", "Expected a JSON object"); }
}

export async function startProxy(options: ProxyOptions) {
  const role = options.role ?? "drive";
  const publicHost = options.publicHost === undefined ? undefined : validatePublicHost(options.publicHost);
  const sessions = createSessions(options.now, options.sessionTtl);
  const sockets = new Set<Socket>();
  let port = options.port;
  const openRemoteTui = role === "drive" ? options.openRemoteTui : undefined;
  const nativeWss = openRemoteTui ? new WebSocketServer({ noServer: true, clientTracking: false, maxPayload: 100 * 1024 }) : undefined;

  function context(req: IncomingMessage) {
    const authority = req.headers.host?.toLowerCase();
    const isPublic = publicHost !== undefined && authority === publicHost;
    if (!authority || (!isPublic && authority !== `127.0.0.1:${port}` && authority !== `localhost:${port}`)) {
      throw new HttpFault(403, "host_denied", "Host is not a configured Herdgate authority");
    }
    const origin = `http${isPublic ? "s" : ""}://${authority}`;
    const raw = req.url ?? "";
    if (!raw.startsWith("/") || raw.startsWith("//") || raw.split("?", 1)[0].includes("\\")) {
      throw new HttpFault(400, "invalid_target", "Expected an origin-form request target");
    }
    const path = new URL(raw, origin).pathname;
    const cookie = sessionPairValue(req.headers.cookie, isPublic ? PUBLIC_COOKIE : COOKIE);
    const otherCookie = sessionPairValue(req.headers.cookie, isPublic ? COOKIE : PUBLIC_COOKIE);
    const site = req.headers["sec-fetch-site"];
    if (site !== undefined && site !== "same-origin" && site !== "none") throw invalidOrigin();
    const sentOrigin = req.headers.origin;
    if (sentOrigin !== undefined && sentOrigin !== new URL(origin).origin) throw invalidOrigin();
    return { authority, isPublic, path, cookie, hasCookie: cookie.present || otherCookie.present,
      originPresent: sentOrigin !== undefined, required: isPublic || options.localLogin === true };
  }

  function redirect(res: ServerResponse, location: string) {
    localHeaders(res);
    res.writeHead(303, { location }).end();
  }

  async function route(req: IncomingMessage, res: ServerResponse) {
    const c = context(req);
    const { path } = c;
    const read = req.method === "GET" || req.method === "HEAD";
    if (!read && !c.originPresent && (c.hasCookie || c.required)) throw invalidOrigin();
    if (path === "/herdgate/health" && req.method === "GET") {
      const runtime = options.runtimeStatus?.() ?? { status: options.upstreamPort() ? "ready" : "degraded", restarts: 0 };
      return json(res, runtime.status === "ready" ? 200 : 503, { ...runtime, role });
    }
    if (path === "/herdgate/login" && req.method === "GET") {
      return sendLoginPage(res, 200);
    }
    if (path === "/herdgate/login" && req.method === "POST") {
      if (!c.originPresent) throw invalidOrigin();
      const mime = req.headers["content-type"]?.split(";", 1)[0].trim().toLowerCase();
      const form = mime === "application/x-www-form-urlencoded";
      let token: string;
      try {
        if (c.isPublic) {
          const supplied = req.headers["cf-connecting-ip"];
          sessions.budget(typeof supplied === "string" && isIP(supplied) ? supplied : req.socket.remoteAddress ?? "loopback");
        }
        if (!form && mime !== "application/json") throw new HttpFault(415, "unsupported_media_type", "Use a login form or application/json");
        token = sessions.redeem(await loginBody(req, form), c.authority);
      } catch (error) {
        if (!form || !(error instanceof HttpFault) || (error.code !== "invalid_code" && error.code !== "login_rate_limited")) throw error;
        req.resume();
        return sendLoginPage(res, error.status, error.code);
      }
      res.setHeader("Set-Cookie", sessionCookie(c.isPublic, token));
      if (form) return redirect(res, "/");
      return json(res, 200, { authenticated: true, role });
    }
    const session = sessions.authenticate(c.cookie.value, c.authority);
    if (path === "/herdgate/session" && req.method === "GET") {
      if (c.required && !session) throw unauthorized();
      return json(res, 200, { authenticated: !!session, required: c.required, role });
    }
    if (path === "/herdgate/logout" && req.method === "POST") {
      if (!c.originPresent) throw invalidOrigin();
      if (!session) throw unauthorized();
      sessions.remove(session);
      localHeaders(res);
      return res.writeHead(204, { "set-cookie": sessionCookie(c.isPublic, "") }).end();
    }
    if (path === "/herdgate" || path.startsWith("/herdgate/")) throw new HttpFault(404, "not_found", "Unknown Herdgate route");

    const acceptsHtml = req.headers.accept?.split(",").some((range) => {
      const [type, ...params] = range.split(";");
      return type.trim().toLowerCase() === "text/html" && !params.some((param) => /^\s*q\s*=\s*0(?:\.0*)?\s*$/i.test(param));
    });
    const navigation = req.method === "GET" && path !== "/ws" && path !== "/api" && !path.startsWith("/api/") &&
      (req.headers["sec-fetch-mode"] === "navigate" || acceptsHtml);
    if (c.required && !session) {
      if (navigation) return redirect(res, "/herdgate/login");
      throw unauthorized();
    }
    if (path === SAVED_MACHINE_CATALOG_PATH) {
      if (req.method !== "GET") {
        res.setHeader("Allow", "GET");
        throw new HttpFault(405, "method_not_allowed", "Use GET for the saved machine catalog");
      }
      if (req.url !== path || req.headers["transfer-encoding"] !== undefined || Number(req.headers["content-length"] ?? 0) !== 0) {
        throw new HttpFault(400, "invalid_target", "Use the saved machine catalog without parameters");
      }
      let machines: readonly SavedMachine[] | undefined;
      try { machines = await options.readSavedMachines?.(); } catch { /* no CLI diagnostic or address in HTTP */ }
      if (c.required && sessions.authenticate(c.cookie.value, c.authority) !== session) throw unauthorized();
      if (!machines) throw new HttpFault(503, "machine_catalog_unavailable", "Could not read saved Herdr machines");
      // The ordinary loopback Ovis session is not a remote access grant.
      if (!session || sessions.authenticate(c.cookie.value, c.authority, true) !== session) {
        machines = machines.map(({ id, label, enabled }) => ({ id, label, enabled }));
      }
      return json(res, 200, { machines, ...(openRemoteTui && machines.some((m) => m.remote_read === true) ? { remote_drive: true } : {}) });
    }
    if (path.startsWith(SAVED_MACHINE_CATALOG_PATH + "/")) {
      if (!session || sessions.authenticate(c.cookie.value, c.authority, true) !== session) throw unauthorized();
      const hit = /^([a-f0-9]{64})\/tree$/.exec(path.slice(SAVED_MACHINE_CATALOG_PATH.length + 1));
      if (!hit || !options.readRemoteTree) throw new HttpFault(404, "not_found", "Unknown machine endpoint");
      if (req.method !== "GET") {
        res.setHeader("Allow", "GET");
        throw new HttpFault(405, "method_not_allowed", "Use GET to read the remote tree");
      }
      if (req.url !== path || req.headers["transfer-encoding"] !== undefined || Number(req.headers["content-length"] ?? 0) !== 0) {
        throw new HttpFault(400, "invalid_target", "Use the remote tree endpoint without parameters");
      }
      const controller = new AbortController();
      const cancel = () => controller.abort();
      res.once("close", cancel);
      const untrack = sessions.track(session, cancel);
      try {
        const tree = await options.readRemoteTree(hit[1]!, controller.signal);
        if (sessions.authenticate(c.cookie.value, c.authority) !== session) throw unauthorized();
        if (!res.destroyed) json(res, 200, tree);
        return;
      } finally {
        untrack();
        res.off("close", cancel);
      }
    }
    const upstream = options.upstreamPort();
    if (!upstream) throw unavailable();
    const headers = upstreamHeaders(req, c.isPublic, role, options.secret);
    forwardHttp(req, res, upstream, headers,
      (close) => session ? sessions.track(session, close) : () => {},
      () => fault(res, unavailable()),
      (upstream, responseHeaders) => {
        // Default loopback access needs no code. A successful page load still gets a
        // short-lived browser session so every WS handshake requires a cookie.
        const isHtml = upstream.headers["content-type"]?.split(";", 1)[0].trim().toLowerCase() === "text/html";
        if (!session && !c.required && navigation && acceptsHtml && upstream.statusCode === 200 && isHtml) {
          const existing = responseHeaders["set-cookie"];
          responseHeaders["set-cookie"] = [...(Array.isArray(existing) ? existing : []), sessionCookie(false, sessions.mint(c.authority))];
          responseHeaders["cache-control"] = "no-store";
        } else if (c.required) {
          const allowPrivate = upstream.headers["cache-control"]?.split(",").map((directive) => directive.trim())
            .filter((directive) => directive && !/^(?:public|private|s-maxage)(?:=|$)/i.test(directive));
          responseHeaders["cache-control"] = `private, ${allowPrivate?.join(", ") || "no-store"}`;
        }
      });
  }

  const server = createServer({ headersTimeout: 5_000, requestTimeout: 225_000, keepAliveTimeout: 5_000 }, (req, res) => {
    void route(req, res).catch((err) => { req.resume(); fault(res, err); });
  });
  server.on("connection", (socket) => { sockets.add(socket); socket.once("close", () => sockets.delete(socket)); });
  server.on("upgrade", (req, socket, head) => {
    socket.on("error", () => socket.destroy());
    try {
      const c = context(req);
      if (req.method !== "GET" || req.headers.upgrade?.toLowerCase() !== "websocket" ||
        req.headers["transfer-encoding"] !== undefined || Number(req.headers["content-length"] ?? 0) !== 0) {
        throw new HttpFault(400, "invalid_upgrade", "Invalid WebSocket upgrade");
      }
      const tui = c.path.startsWith(SAVED_MACHINE_CATALOG_PATH + "/") && /^([a-f0-9]{64})\/tui$/.exec(c.path.slice(SAVED_MACHINE_CATALOG_PATH.length + 1));
      if (tui) {
        if (req.url !== c.path) throw new HttpFault(400, "invalid_upgrade", "Expected a literal remote TUI route");
        if (!c.originPresent) throw invalidOrigin();
        const key = sessions.authenticate(c.cookie.value, c.authority, true);
        if (!key) throw unauthorized();
        if (!openRemoteTui || !nativeWss) throw new HttpFault(403, "remote_drive_locked", "Remote control is not granted");
        nativeWss.handleUpgrade(req, socket, head, (ws) => {
          const cancel = new AbortController();
          const untrack = sessions.track(key, () => { cancel.abort(); ws.terminate(); });
          const finished = () => { cancel.abort(); untrack(); };
          ws.once("close", finished);
          ws.on("error", () => ws.terminate());
          void openRemoteTui(tui[1]!, ws, cancel.signal, () => sessions.touch(key)).catch(() => ws.terminate()).finally(finished);
        });
        return;
      }
      if (c.path !== "/ws") {
        throw new HttpFault(400, "invalid_upgrade", "Only /ws WebSocket upgrades are supported");
      }
      if (!c.originPresent && (c.hasCookie || c.required)) throw invalidOrigin();
      const key = sessions.authenticate(c.cookie.value, c.authority);
      if (!key) throw unauthorized();
      const upstream = options.upstreamPort();
      if (!upstream) throw unavailable();
      forwardUpgrade(req, socket, head, upstream, upstreamHeaders(req, c.isPublic, role, options.secret),
        (close) => sessions.track(key, close), () => sessions.touch(key));
    } catch (err) {
      rejectUpgrade(socket, err instanceof HttpFault ? err.status : 502, err instanceof HttpFault ? err.code : "upstream_unavailable");
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.off("error", reject);
      port = (server.address() as AddressInfo).port;
      resolve();
    });
  });
  const watchdog = setInterval(sessions.expire, WATCHDOG_INTERVAL_MS).unref();
  let closing: Promise<void> | undefined;
  return {
    port,
    issueLoginCode: sessions.issue,
    sessionCount: sessions.count,
    close() {
      return closing ??= new Promise<void>((resolveClose) => {
        clearInterval(watchdog);
        sessions.clear();
        nativeWss?.close();
        server.close(() => resolveClose());
        for (const socket of sockets) socket.destroy();
      });
    },
  };
}
