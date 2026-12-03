import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { HerdviewCore } from "../adapter/core.ts";
import { Pacer } from "../adapter/pacer.ts";
import { FS_METHODS } from "../src/lib/protocol/fs.ts";
import { GIT_READ_METHODS, GIT_WRITE_METHODS } from "../src/lib/protocol/git.ts";
import { isDevicePayload } from "../src/lib/protocol/hv.ts";
import { SUBAGENT_READ_METHODS, SUBAGENT_WRITE_METHODS } from "../src/lib/protocol/subagents.ts";
import { createBridge } from "./bridge.ts";

/** The build's top-level files the page's <head> links to; everything else outside /assets is 404. */
export const SHELL_FILES: ReadonlySet<string> = new Set(["/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/icon-maskable-512.png", "/apple-touch-icon.png", "/offline.html", "/favicon.svg", "/favicon.ico"]);

const COOKIE = "__Host-herdview_operator";
export const METHODS = {
  // 01/12: the operator decision allows the five methods the composer needs (F16/F17/F26) —
  // `templates.list` reads, `file.read` reads but is gated as a write (any host path), and
  // `terminal.put`/`file.write`/`file.edit` write on herdr-core.
  // `machine.exec` stays out (it runs arbitrary programs; `terminal.run` already is the way to start
  // one, and it keeps its own rule below). `file.read` reaches any path the host can read, which is why
  // the browser's own path rule (`s7-files.ts`, `$HOME` unless `s7.anyPath`) is not the only gate: the
  // endpoint is behind Cloudflare Access and a password, and the caller still names the path.
  hc: new Set([
    "terminal.list", "doc.get", "terminal.get", "terminal.read", "terminal.run", "terminal.kill", "terminal.label", "terminal.send", "terminal.keys",
    // S6c (operator decision 01/12): managing the core's machines — add over ssh, dial, rename,
    // forget. The browser asks again before a removal; `machine.exec` (running programs there)
    // and `terminal.run --on` stay refused, here and below.
    "machine.add", "machine.connect", "machine.rename", "machine.rm",
    // 03/12: the core's machine list, which the Machines detail reads (MachineDetail); the list
    // only names machines — `terminal.run --on` and `machine.exec` are still refused below.
    "machine.list",
    // 01/12 (S7b): the composer's five methods (all reached at scope `act` here).
    "templates.list", "file.read", "terminal.put", "file.write", "file.edit"]),
  // Terminal and layout operations only; no machine.exec. (Until 03/12 also "no worktree.* — it
  // writes the filesystem"; see the note at the end of this list.)
  tui: new Set([
    "session.snapshot", "pane.read", "pane.layout", "layout.export",
    // F27: the agent manifests Herdr reports. Read-only and parameterless, so the endpoint learns
    // which definitions this Herdr knows and nothing about the machine beyond that.
    "server.agent_manifests",
    "workspace.create", "workspace.rename", "workspace.move", "workspace.close",
    "tab.create", "tab.rename", "tab.move", "tab.close",
    "pane.split", "pane.swap", "pane.move", "pane.zoom", "pane.rename", "pane.resize", "pane.close",
    "layout.set_split_ratio",
    "pane.send_text", "pane.send_keys", "pane.send_input", "agent.prompt",
    // 03/12 (owner's decision, blueprint §13 đợt 5–7): the methods the Git tab, the Files tab, the
    // Subagents view and the worktree picker were built on, opened on this endpoint as a whole —
    // the views were shipped, and a view whose every call is refused is worse than none.
    //   worktree.list/create/open  Herdr's own worktree API: list, create, open as a tab.
    //   agent.get / agent.start     the chat's session ref; starting a defined agent in a pane
    //                                (like agent.prompt, which was already here).
    //   agents.*                    Herdgate Agents subagents: four reads, five controls. The adapter
    //                                answers from the installed plugin (adapter/subagents.ts); the
    //                                plugin's own checks (Pi idle, not focused, …) still run.
    //   git.*                       every command of the pane's repo, reads and writes alike (stage,
    //                                commit, checkout, merge, stash, fetch/pull/push, gh prs), run on
    //                                this host in a cwd Herdr vouched for.
    //   fs.*                        files inside the pane's worktree only (adapter/fs.ts resolves
    //                                symlinks and refuses anything outside the root or under .git);
    //                                reads need `act` too, since a worktree can hold secrets.
    // Still refused: machine.exec, terminal.run/file.* naming another machine, layout.apply, the
    // manifest reload, and every method not named here (test/operator.test.ts keeps the list exact).
    "worktree.list", "worktree.create", "worktree.open",
    "agent.get", "agent.start",
    ...SUBAGENT_READ_METHODS, ...SUBAGENT_WRITE_METHODS,
    ...GIT_READ_METHODS, ...GIT_WRITE_METHODS,
    ...FS_METHODS,
  ]),
};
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
const HTML = `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Herdview · Terminal</title><style>body{color-scheme:dark;background:#12100e;color:#f2ebdf;font:16px system-ui;margin:0;display:grid;place-items:center;min-height:100dvh}main{box-sizing:border-box;width:min(calc(100% - 32px),420px);padding:24px;background:#211e1a;border:1px solid #3e3830;border-radius:12px}h1{font-size:22px;margin:0}p{color:#c1b6a6}label{display:block;margin-bottom:6px}input,button{box-sizing:border-box;width:100%;border-radius:6px;padding:.65em;font:inherit}input{background:#12100e;border:1px solid #6b6258}button{margin-top:12px;background:#f0a830;color:#1b1407;border:0;font-weight:600}</style><main><h1>Herdview · Terminal</h1><p>Phiên điều khiển riêng. Lệnh chạy trên máy chủ đã kết nối.</p><form method="post" action="/__operator/login"><label for="pass">Mật khẩu điều khiển</label><input id="pass" name="password" type="text" required autocomplete="new-password" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="96"><button type="submit">Mở Terminal</button></form></main></html>`;

interface OperatorOptions {
  core: HerdviewCore;
  dist: string;
  origin: string;
  password: string;
  expiresAt: number;
}

/** A private, short-lived Cloudflare Tunnel origin. Bind only to loopback. */
export function createOperator({ core, dist, origin, password, expiresAt }: OperatorOptions) {
  const url = new URL(origin);
  if (url.origin !== origin || url.protocol !== "https:") throw new Error("An exact HTTPS origin is required");
  if (!/^[\w-]{32,96}$/.test(password)) throw new Error("Use a random base64url operator password (at least 32 chars)");
  const lifetime = expiresAt - Date.now();
  if (!Number.isFinite(lifetime) || lifetime <= 0 || lifetime > 2 * 60 * 60_000) throw new Error("Invalid operator lifetime");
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
  const sessions = new Set<string>();
  let stopped = false;
  const active = () => !stopped && Date.now() < expiresAt;
  const session = (req: IncomingMessage): string | undefined => {
    const value = req.headers.cookie?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    return value && /^[\w-]{43}$/.test(value) ? digest(value).toString("hex") : undefined;
  };
  const secure = (req: IncomingMessage): boolean => {
    if (req.headers["x-forwarded-proto"] !== "https" || typeof req.headers["cf-visitor"] !== "string") return false;
    try { return JSON.parse(req.headers["cf-visitor"])?.scheme === "https"; }
    catch { return false; }
  };
  const lease = (req: IncomingMessage) => {
    const key = session(req);
    return { valid: () => active() && key !== undefined && sessions.has(key) };
  };
  const setCookie = (value: string, age: number) => `${COOKIE}=${value}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Strict`;
  const handle = async (req: IncomingMessage, res: ServerResponse, serve: (path: string) => void): Promise<void> => {
    res.setHeader("cache-control", "private, no-store");
    res.setHeader("strict-transport-security", "max-age=86400");
    res.setHeader("x-content-type-options", "nosniff");
    // Browsers can turn POST Origin into null under no-referrer (including this same-site form).
    res.setHeader("referrer-policy", "same-origin");
    res.setHeader("content-security-policy", `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; connect-src 'self' wss://${url.host}; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'`);
    const end = (status: number, body = "") => { res.writeHead(status).end(body); };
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
        if (sessions.size >= 8) sessions.delete(sessions.values().next().value!);
        const next = randomBytes(32).toString("base64url");
        sessions.add(digest(next).toString("hex"));
        bridge.revoke();
        res.setHeader("set-cookie", setCookie(next, Math.max(0, Math.floor((expiresAt - Date.now()) / 1000))));
      }
      res.setHeader("location", "/");
      return end(303);
    }
    if (req.method !== "GET" && req.method !== "HEAD") return end(405);
    const pathname = path?.split("?", 1)[0];
    // S3c: the page cannot read its HttpOnly cookie, so the endpoint answers the one number the
    // session banner needs — when this lease ends. Same lease as the upgrade path; `no-store` is
    // already set, and nothing here is logged.
    if (req.method === "GET" && pathname === "/__operator/session") {
      if (!lease(req).valid()) return end(401);
      res.setHeader("content-type", "application/json; charset=utf-8");
      return end(200, JSON.stringify({ expiresAt: new Date(expiresAt).toISOString() }));
    }
    // S3c: the banner's "Extend" lands here. There is no renewal API (the ≤ 2 h lifetime is fixed
    // at start), so signing in again is the whole action: GET shows the same password page the
    // root shows an unauthenticated visitor, and POST re-issues the cookie for the time left.
    if (req.method === "GET" && pathname === "/__operator/login") {
      res.setHeader("content-type", "text/html; charset=utf-8");
      return end(200, HTML);
    }
    // Behind the gate: the page, its hashed assets, and the shell files its <head> names (manifest and
    // icons — verify-public compares every href of the page with the build, byte for byte). No vendor
    // tree, no health route, and no service worker: a window is not installed, and a worker would
    // keep serving a two-hour build after its lease ended.
    if (pathname !== "/" && !SHELL_FILES.has(pathname ?? "") && !/^\/assets\/[\w.-]+\.[a-z0-9]+$/.test(pathname ?? "")) return end(404);
    if (!lease(req).valid()) {
      if (pathname !== "/") return end(401);
      res.setHeader("content-type", "text/html; charset=utf-8");
      return end(200, HTML);
    }
    serve(pathname!);
  };
  const bridge = createBridge({ core, dist, vendor: dist, scope: "act", token: null, loopback: true, access: {
    http: (req, res, serve) => { void handle(req, res, serve).catch(() => res.headersSent ? res.destroy() : res.writeHead(400).end()); },
    upgrade: (req) => {
      if (req.headers.host !== url.host || req.url !== "/ws" || req.headers.origin !== origin || !secure(req)) return null;
      const auth = lease(req);
      return auth.valid() ? auth : null;
    },
    allow: (payload) => {
      if (!isDevicePayload(payload)) return false;
      if (payload.kind !== "rpc") return true;
      if (!METHODS[payload.backend].has(payload.method)) return false;
      if (payload.method === "doc.get") return payload.params?.name === "ovis-layout";
      // Operator shell creation is local to the connected hc. No direct machine management.
      if (payload.method === "terminal.run" && payload.params?.on !== undefined) return false;
      // F16/F17: the file methods take the same `on` (another machine) as terminal.run. This endpoint
      // reaches the connected hc only, so a call naming another machine is refused here for the same
      // reason terminal.run's is — it is machine management, not a terminal on this host.
      if ((payload.method === "file.read" || payload.method === "file.write" || payload.method === "file.edit") && payload.params?.on !== undefined) return false;
      return true;
    },
  } });
  const timer = setTimeout(() => { sessions.clear(); bridge.revoke(); }, lifetime).unref();
  return { server: bridge.server, close() { if (stopped) return; stopped = true; clearTimeout(timer); sessions.clear(); bridge.close(); } };
}
