import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { createServer, request, type IncomingMessage } from "node:http";
import type { AddressInfo, Socket } from "node:net";
import test, { type TestContext } from "node:test";
import WebSocket, { WebSocketServer } from "ws";
import { startProxy, type ProxyOptions } from "../src/frontend/proxy.ts";

const publicHost = "frontend.example.test";
const secret = "f".repeat(64); // synthetic, not a deployed credential
const forwarding = ["forwarded", "via", "x-real-ip", "x-forwarded-host", "x-forwarded-for",
  "x-forwarded-proto", "x-forwarded-port", "x-forwarded-custom", "x-original-host", "x-original-url",
  "x-original-forwarded-for", "tailscale-user-login", "tailscale-funnel-request", "x-forwarded-server", "x-forwarded-scheme",
  "cf-connecting-ip", "true-client-ip", "x-client-ip", "fly-client-ip", "x-envoy-external-address", "cdn-loop"];

// Pinned Ovis server/machine-security.ts: request.url is reconstructed using Host,
// not the TCP destination. Keep the missing-Origin and wss branches of its policy, too.
function sameOrigin(req: IncomingMessage): boolean {
  const site = req.headers["sec-fetch-site"];
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = req.headers.origin;
  const expected = new URL(`http://${req.headers.host}${req.url}`);
  if (!origin) {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method ?? "")) return true;
    const cookies = new Set(req.headers.cookie?.split(";").map((pair) => pair.trim().split("=", 1)[0]));
    if (!["ovis_token", "herdr_web_token", "ovis_device", "herdr_web_device"].some((name) => cookies.has(name))) return true;
    if (req.headers["x-herdr-machine"] === "1" || req.headers["x-herdr-update"] === "1") return true;
    return expected.pathname === "/api/auth" || expected.pathname === "/api/push/subscribe";
  }
  try {
    const proto = req.headers["x-forwarded-proto"];
    const websocket = req.method === "GET" && expected.pathname === "/ws"
      && req.headers.upgrade?.toLowerCase() === "websocket"
      && req.headers.connection?.split(",").some((part) => part.trim().toLowerCase() === "upgrade");
    if (proto === "https" || (proto === "wss" && websocket)) expected.protocol = "https:";
    return new URL(origin).origin === expected.origin;
  } catch { return false; }
}

async function fixture(t: TestContext, options: Partial<ProxyOptions> = {}) {
  let time = 1_000_000;
  let upstreamCalls = 0;
  let finishSse: (() => void) | undefined;
  const sockets = new Set<Socket>();
  const upstream = createServer(async (req, res) => {
    upstreamCalls++;
    const localMachine = req.url?.startsWith("/api/machines/local/");
    if ((req.method === "POST" || localMachine) && (!sameOrigin(req) ||
      (localMachine && req.method !== "GET" && req.headers["x-herdr-machine"] !== "1"))) { res.writeHead(403).end(); return; }
    if (req.url === "/sse-before") {
      res.writeHead(200, { "content-type": "text/event-stream" });
      res.flushHeaders();
      setTimeout(() => res.destroy(), 25).unref();
      return;
    }
    if (req.url === "/sse" || req.url === "/sse-after") {
      res.writeHead(200, { "content-type": "text/event-stream" });
      res.write("data: first\n\n");
      finishSse = () => {
        if (req.url === "/sse-after") res.destroy();
        else res.end("data: second\n\n");
      };
      return;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    res.setHeader("content-security-policy", "default-src 'self'");
    if (req.url === "/" || req.url === "/api/html") { res.setHeader("content-type", "text/html"); res.end("<html></html>"); return; }
    res.end(JSON.stringify({ headers: req.headers, body: Buffer.concat(chunks).toString(), path: req.url }));
  });
  upstream.on("connection", (socket) => { sockets.add(socket); socket.once("close", () => sockets.delete(socket)); });
  const wss = new WebSocketServer({ noServer: true });
  upstream.on("upgrade", (req, socket, head) => {
    upstreamCalls++;
    if (!sameOrigin(req)) { socket.end("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n"); return; }
    if (req.url === "/ws?refused") { socket.end("HTTP/1.1 409 Conflict\r\nContent-Length: 6\r\n\r\ndenied"); return; }
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.send(JSON.stringify(req.headers));
      ws.on("message", (data, binary) => ws.send(data, { binary }));
    });
  });
  upstream.listen(0, "127.0.0.1");
  await once(upstream, "listening");
  t.after(async () => {
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((done) => { upstream.close(() => done()); });
    wss.close();
  });
  const upstreamPort = (upstream.address() as AddressInfo).port;
  const proxy = await startProxy({ port: 0, upstreamPort: () => upstreamPort, secret, now: () => time, ...options });
  t.after(() => proxy.close());
  const host = `127.0.0.1:${proxy.port}`;
  function stream(path: string, headers: Record<string, string> = {}, method = "GET", body?: string) {
    return new Promise<IncomingMessage>((resolve, reject) => {
      const req = request({ host: "127.0.0.1", port: proxy.port, path, method, headers, agent: false }, resolve);
      req.setTimeout(5_000, () => req.destroy(new Error("fixture HTTP timeout")));
      req.once("error", reject);
      req.end(body);
    });
  }
  async function hit(path: string, headers: Record<string, string> = {}, method = "GET", body?: string) {
    const res = await stream(path, headers, method, body);
    const chunks: Buffer[] = [];
    for await (const chunk of res) chunks.push(chunk);
    return { status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() };
  }
  const redeem = (code: string, authority = host, extras: Record<string, string> = {}) => hit("/herdgate/login", {
    host: authority, origin: `${authority === publicHost ? "https" : "http"}://${authority}`,
    "content-type": "application/json", ...extras,
  }, "POST", JSON.stringify({ code }));
  const ws = (headers: Record<string, string>, path = "/ws") => {
    const conn = new WebSocket(`ws://${host}${path}`, { headers, handshakeTimeout: 5_000 });
    conn.on("error", () => {});
    t.after(() => conn.terminate());
    return conn;
  };
  return { proxy, host, hit, stream, redeem, ws, calls: () => upstreamCalls, advance: (ms: number) => { time += ms; },
    finishSse() { assert.ok(finishSse); finishSse(); finishSse = undefined; } };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;
function cookieOf(result: Awaited<ReturnType<Fixture["redeem"]>>): string {
  assert.equal(result.status, 200);
  const cookie = result.headers["set-cookie"]?.[0]?.split(";", 1)[0];
  assert.ok(cookie, "a session cookie was issued");
  return cookie;
}
async function wsStatus(ws: WebSocket) {
  const response = await new Promise<IncomingMessage>((resolve, reject) => {
    ws.once("unexpected-response", (_, res) => resolve(res));
    ws.once("open", () => reject(new Error("unexpected upgrade")));
    ws.once("error", reject);
  });
  response.resume();
  await once(response, "end");
  return response.statusCode;
}

for (const configured of [false, true]) {
  for (const isPublic of [false, true]) {
    test(`cookie authority matrix: public configured=${configured}, public request=${isPublic}`, async (t) => {
      const f = await fixture(t, { publicHost: configured ? publicHost : undefined });
      const host = isPublic ? publicHost : f.host;
      const response = await f.redeem(f.proxy.issueLoginCode(), host);
      if (isPublic && !configured) {
        assert.equal(response.status, 403);
        assert.equal(response.headers["set-cookie"], undefined);
        return;
      }
      const pair = cookieOf(response);
      assert.match(response.headers["set-cookie"]![0], /; Path=\/; HttpOnly; SameSite=Strict/);
      assert.doesNotMatch(response.headers["set-cookie"]![0], /;\s*Domain=/i);
      assert.equal(/^(?:__Host-)/.test(pair), isPublic);
      assert.equal(/; Secure(?:;|$)/.test(response.headers["set-cookie"]![0]), isPublic);
      assert.equal((await f.hit("/api/echo", { host, cookie: pair })).status, 200);
      assert.equal(/\b[0-9a-f]{64}\b/.test(response.body), false, "no token in response body");
      if (isPublic) {
        const wrongName = pair.replace(/^__Host-/, "");
        assert.equal((await f.hit("/api/echo", { host, cookie: wrongName })).status, 401);
      }
    });
  }
}

for (const role of ["watch", "drive"] as const) {
  test(`saved machine catalog: ${role} sees labels only after same-authority login`, async (t) => {
    const machines = [{ id: "opaque", label: "Saved box", enabled: false }];
    let reads = 0;
    const f = await fixture(t, { publicHost, role, readSavedMachines: async () => { reads++; return machines; } });
    const path = "/api/herdgate/machine-catalog";
    assert.equal((await f.hit(path, { host: publicHost })).status, 401);
    const cookie = cookieOf(await f.redeem(f.proxy.issueLoginCode(), publicHost));
    const headers = { host: publicHost, origin: `https://${publicHost}`, cookie };
    assert.equal((await f.hit(path, { ...headers, origin: "https://other.example.test" })).status, 403);
    assert.equal((await f.hit(path, headers, "POST")).status, 405);
    assert.equal((await f.hit(`${path}?target=ignored`, headers)).status, 400);
    assert.equal(reads, 0);
    const reply = await f.hit(path, headers);
    assert.equal(reply.status, 200);
    assert.equal(reply.headers["cache-control"], "no-store");
    assert.deepEqual(JSON.parse(reply.body), { machines });
    assert.equal(reads, 1);
    assert.equal(f.calls(), 0, "the catalog is not forwarded to Ovis");
  });
}

test("one-use code expires at 120s, five wrong attempts invalidate it, five issues per minute", async (t) => {
  const f = await fixture(t, { localLogin: true });
  const redeemed = f.proxy.issueLoginCode();
  cookieOf(await f.redeem(redeemed));
  assert.equal((await f.redeem(redeemed)).status, 401);
  const exhausted = f.proxy.issueLoginCode();
  for (let i = 0; i < 5; i++) assert.equal((await f.redeem("z")).status, 401);
  assert.equal((await f.redeem(exhausted)).status, 401);
  for (let i = 0; i < 2; i++) f.proxy.issueLoginCode();
  const expired = f.proxy.issueLoginCode();
  assert.throws(() => f.proxy.issueLoginCode(), { code: "login_rate_limited" });
  f.advance(120_000);
  assert.equal((await f.redeem(expired)).status, 401);
  assert.equal((await f.redeem(f.proxy.issueLoginCode())).status, 200);
});

test("public redeem budget is per IP, falls back to peer and never applies to loopback", async (t) => {
  const f = await fixture(t, { publicHost });
  for (const headers of [{ "cf-connecting-ip": "192.0.2.4" }, {}] as Record<string, string>[]) {
    for (let i = 0; i < 10; i++) assert.equal((await f.redeem("z", publicHost, headers)).status, 401);
    assert.equal((await f.redeem("z", publicHost, { ...headers, "x-forwarded-for": "192.0.2.99" })).status, 429);
  }
  for (let i = 0; i < 11; i++) assert.equal((await f.redeem("z", f.host, { "cf-connecting-ip": "192.0.2.4" })).status, 401);
  cookieOf(await f.redeem(f.proxy.issueLoginCode(), publicHost, { "cf-connecting-ip": "192.0.2.5" }));
  f.advance(600_000);
  cookieOf(await f.redeem(f.proxy.issueLoginCode(), publicHost, { "cf-connecting-ip": "192.0.2.4" }));
});

test("sessions expire at idle and absolute limits and the oldest is evicted at 32", async (t) => {
  const f = await fixture(t, { localLogin: true, sessionTtl: { idleMs: 100, absoluteMs: 250 } });
  const session = (cookie: string) => f.hit("/herdgate/session", { cookie });
  const idle = cookieOf(await f.redeem(f.proxy.issueLoginCode()));
  f.advance(100);
  assert.equal((await session(idle)).status, 401);
  const absolute = cookieOf(await f.redeem(f.proxy.issueLoginCode()));
  for (let i = 0; i < 3; i++) {
    f.advance(80);
    assert.equal((await session(absolute)).status, 200);
  }
  f.advance(10);
  assert.equal((await session(absolute)).status, 401);
  const cap = await fixture(t, { localLogin: true });
  const capCookies = [];
  for (let i = 0; i < 33; i++) {
    if (i % 5 === 0) cap.advance(60_000);
    capCookies.push(cookieOf(await cap.redeem(cap.proxy.issueLoginCode())));
  }
  assert.equal(cap.proxy.sessionCount(), 32);
  assert.equal((await cap.hit("/api/echo", { cookie: capCookies[0] })).status, 401);
  assert.equal((await cap.hit("/api/echo", { cookie: capCookies[1] })).status, 200);
});

test("Host, Origin, fetch metadata and WS gates fail before reaching Ovis", async (t) => {
  const f = await fixture(t, { publicHost });
  assert.equal((await f.hit("/api/echo", { host: publicHost })).status, 401);
  assert.equal((await f.hit("/api/echo", { host: "stranger.invalid" })).status, 403);
  assert.equal((await f.hit("/api/echo", { host: "127.0.0.1:1" })).status, 403);
  assert.equal((await f.hit("/api/echo", { origin: "http://stranger.invalid" }, "POST")).status, 403);
  assert.equal((await f.hit("/api/echo", { "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await f.hit("/api/echo", { "sec-fetch-site": "same-site" })).status, 403);
  assert.equal(await wsStatus(f.ws({ origin: `http://${f.host}` })), 401);
  const cookie = cookieOf(await f.redeem(f.proxy.issueLoginCode()));
  assert.equal((await f.hit("/api/echo", { host: publicHost, cookie })).status, 401);
  assert.equal((await f.hit("/api/echo", { cookie }, "POST")).status, 403);
  assert.equal(await wsStatus(f.ws({ cookie })), 403);
  assert.equal(await wsStatus(f.ws({ cookie, origin: `http://${f.host}`, "sec-fetch-site": "cross-site" })), 403);
  assert.equal(f.calls(), 0);
  assert.equal((await f.hit("/api/echo")).status, 200);
  assert.equal((await f.hit("/api/echo", {}, "POST")).status, 200);
  assert.equal((await f.hit("/api/echo", { host: `localhost:${f.proxy.port}` })).status, 200);
});

for (const role of ["drive", "watch"] as const) {
  test(`POST and bidirectional WS pass pinned sameOrigin (${role})`, async (t) => {
    const f = await fixture(t, { publicHost, role, localLogin: true });
    for (const host of [`LOCALHOST:${f.proxy.port}`, publicHost]) {
      const isPublic = host === publicHost;
      const origin = isPublic ? `https://${host}` : `http://localhost:${f.proxy.port}`;
      const cookie = cookieOf(await f.redeem(f.proxy.issueLoginCode(), host, { origin }));
      const supplied = {
        ...Object.fromEntries(forwarding.map((name) => [name, "client-supplied"])),
        host, origin, cookie: `${cookie}; unrelated=kept`, "x-herdr-machine": "1", "cf-access-jwt-assertion": "fixture",
        "x-herdgate-access": "client-supplied", "x-herdgate-proxy": "client-supplied", "sec-fetch-site": "same-origin",
      };
      function verify(headers: Record<string, string>) {
        assert.equal(headers.host, host);
        assert.equal(headers.origin, origin);
        for (const name of forwarding) {
          assert.equal(headers[name], isPublic && name === "x-forwarded-proto" ? "https" : undefined, name);
        }
        assert.equal(headers["x-herdgate-access"], role);
        assert.ok(headers["x-herdgate-proxy"] === secret, "proxy credential was replaced");
        assert.ok(headers.cookie === "unrelated=kept", "Herdgate session cookie stays in proxy");
        assert.equal(headers["x-herdr-machine"], "1");
        assert.equal(headers["cf-access-jwt-assertion"], "fixture");
      }
      const post = await f.hit("/api/machines/local/echo?exact=%2f", supplied, "POST", "body bytes");
      assert.equal(post.status, 200);
      const echoed = JSON.parse(post.body);
      verify(echoed.headers);
      assert.equal(echoed.body, "body bytes");
      assert.equal(echoed.path, "/api/machines/local/echo?exact=%2f");
      assert.equal(post.headers["content-security-policy"], "default-src 'self'");
      const ws = f.ws(supplied);
      const [upstreamHeaders] = await once(ws, "message");
      verify(JSON.parse(String(upstreamHeaders)));
      const echoedMessage = once(ws, "message");
      ws.send(Buffer.from([1, 0, 255]));
      const [bytes, binary] = await echoedMessage;
      assert.equal(binary, true);
      assert.deepEqual(bytes, Buffer.from([1, 0, 255]));
      assert.equal(await wsStatus(f.ws(supplied, "/ws?refused")), 409);
    }
    const health = await f.hit("/herdgate/health");
    assert.equal(health.status, 200);
    assert.equal(health.body.includes(secret), false);
    assert.equal(JSON.parse(health.body).role, role);
  });
}

test("login page has standalone CSP, browser form works, logout closes authenticated WS", async (t) => {
  const f = await fixture(t, { localLogin: true });
  const nav = await f.hit("/", { accept: "text/html" });
  assert.equal(nav.status, 303);
  assert.equal(nav.headers.location, "/herdgate/login");
  const login = await f.hit("/herdgate/login");
  assert.equal(login.status, 200);
  assert.match(login.body, /<form[^>]*action="\/herdgate\/login"/);
  const css = /<style>([\s\S]+?)<\/style>/.exec(login.body)?.[1];
  assert.ok(css, "the login card styles are self-contained");
  const hash = createHash("sha256").update(css).digest("base64");
  assert.equal(login.headers["content-security-policy"], `default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'; style-src 'sha256-${hash}'`);
  assert.equal(login.headers["x-frame-options"], "DENY");
  assert.equal(login.headers["cache-control"], "no-store");
  // Native form navigation with no-referrer serializes Origin as null.
  assert.equal(login.headers["referrer-policy"], "same-origin");
  const origin = `http://${f.host}`;
  const form = await f.hit("/herdgate/login", { origin, "content-type": "application/x-www-form-urlencoded" }, "POST", `code=${f.proxy.issueLoginCode()}`);
  assert.equal(form.status, 303);
  const cookie = form.headers["set-cookie"]![0].split(";", 1)[0];
  const ws = f.ws({ cookie, origin });
  await once(ws, "open");
  const closed = once(ws, "close");
  const logout = await f.hit("/herdgate/logout", { cookie, origin }, "POST");
  assert.equal(logout.status, 204);
  assert.match(logout.headers["set-cookie"]![0], /Max-Age=0/);
  await closed;
  assert.equal((await f.hit("/herdgate/session", { cookie })).status, 401);
  assert.equal((await f.hit("/herdgate/unknown", { cookie })).status, 404);
});

test("form errors stay in the login card without echoing the submitted code; JSON and Origin rules are unchanged", async (t) => {
  const f = await fixture(t, { publicHost });
  const origin = `https://${publicHost}`;
  const form = { host: publicHost, origin, "content-type": "application/x-www-form-urlencoded" };
  const invalid = "invalid-fixture-code";
  const failed = await f.hit("/herdgate/login", form, "POST", `code=${invalid}`);
  const login = await f.hit("/herdgate/login", { host: publicHost });
  assert.equal(failed.status, 401);
  assert.match(String(failed.headers["content-type"]), /^text\/html/);
  assert.equal(failed.headers["cache-control"], "no-store");
  assert.equal(failed.headers["referrer-policy"], "same-origin");
  assert.equal(failed.headers["content-security-policy"], login.headers["content-security-policy"]);
  assert.equal(failed.headers["set-cookie"], undefined);
  assert.match(failed.body, /role="alert"[^>]*>That code is invalid or expired\./);
  assert.match(failed.body, /aria-describedby="login-error" aria-invalid="true"/);
  assert.equal(failed.body.includes(invalid), false);
  const badOrigin = await f.hit("/herdgate/login", { ...form, origin: "null" }, "POST", `code=${invalid}`);
  assert.equal(badOrigin.status, 403);
  assert.equal(JSON.parse(badOrigin.body).error.code, "invalid_origin");

  const api = { ...form, "content-type": "application/json" };
  const badJsonLogin = await f.hit("/herdgate/login", api, "POST", JSON.stringify({ code: invalid }));
  assert.equal(badJsonLogin.status, 401);
  assert.equal(JSON.parse(badJsonLogin.body).error.code, "invalid_code");
  for (let attempt = 0; attempt < 8; attempt++) {
    assert.equal((await f.hit("/herdgate/login", form, "POST", `code=${invalid}`)).status, 401);
  }
  const limited = await f.hit("/herdgate/login", form, "POST", `code=${invalid}`);
  assert.equal(limited.status, 429);
  assert.match(limited.body, /role="alert"[^>]*>Too many sign-in attempts\./);
  assert.doesNotMatch(limited.body, /<input[^>]*aria-invalid="true"/);
  const limitedApi = await f.hit("/herdgate/login", api, "POST", JSON.stringify({ code: invalid }));
  assert.equal(limitedApi.status, 429);
  assert.equal(JSON.parse(limitedApi.body).error.code, "login_rate_limited");
  assert.equal(f.calls(), 0);
});

test("ordinary local navigation starts a cookie-backed WS without a login code", async (t) => {
  const f = await fixture(t);
  const nav = { "sec-fetch-mode": "navigate", "sec-fetch-site": "none" };
  assert.equal((await f.hit("/api/html", { ...nav, accept: "text/html" })).headers["set-cookie"], undefined);
  assert.equal((await f.hit("/", { ...nav, accept: "application/json" })).headers["set-cookie"], undefined);
  assert.equal(f.proxy.sessionCount(), 0);
  const navigation = await f.hit("/", { ...nav, accept: "text/html" });
  const cookie = cookieOf(navigation);
  await once(f.ws({ cookie, origin: `http://${f.host}` }), "open");
});

for (const role of ["watch", "drive"] as const) test(`remote tree requires explicit login, literal route and same authority (${role})`, async (t) => {
  const id = "a".repeat(64);
  const catalog = "/api/herdgate/machine-catalog";
  const path = `${catalog}/${id}/tree`;
  let calls = 0;
  let begin!: () => void;
  const began = new Promise<void>((resolve) => { begin = resolve; });
  let cancelled = false;
  const f = await fixture(t, { role, publicHost,
    readSavedMachines: async () => [{ id, enabled: true, label: "Fixture", remote_read: true }],
    async readRemoteTree(machine, signal) {
      assert.equal(machine, id);
      if (++calls === 1) return { workspaces: [] };
      await new Promise<void>((resolve) => {
        signal.addEventListener("abort", () => { cancelled = true; resolve(); }, { once: true });
        begin();
      });
      return { workspaces: [] };
    },
  });
  assert.equal((await f.hit(path)).status, 401);
  const local = { cookie: cookieOf(await f.hit("/", { accept: "text/html" })) };
  assert.equal((await f.hit(path, local)).status, 401);
  assert.equal(JSON.parse((await f.hit(catalog, local)).body).machines[0].remote_read, undefined);
  const headers = { host: publicHost, origin: `https://${publicHost}`, cookie: cookieOf(await f.redeem(f.proxy.issueLoginCode(), publicHost)) };
  assert.equal((await f.hit(path, { ...headers, origin: "https://other.example.test" })).status, 403);
  assert.equal((await f.hit(path, { ...headers, host: "bad.example.test" })).status, 403);
  assert.equal((await f.hit(path, { ...headers, "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await f.hit(path, headers, "HEAD")).status, 405);
  assert.equal((await f.hit(path, headers, "POST")).status, 405);
  assert.equal((await f.hit(path + "?wrong=1", headers)).status, 400);
  assert.equal((await f.hit(path.replace("/tree", "/./tree"), headers)).status, 400);
  assert.equal((await f.hit(path.replace(id, "short"), headers)).status, 404);
  assert.equal(await wsStatus(f.ws(headers, path)), 400);
  assert.equal(calls, 0);
  assert.equal(JSON.parse((await f.hit(catalog, headers)).body).machines[0].remote_read, true);
  const read = await f.hit(path, headers);
  assert.equal(read.status, 200);
  assert.equal(read.headers["cache-control"], "no-store");
  assert.deepEqual(JSON.parse(read.body), { workspaces: [] });
  const pending = f.hit(path, headers);
  await began;
  assert.equal((await f.hit("/herdgate/logout", headers, "POST")).status, 204);
  assert.equal((await pending).status, 401);
  assert.equal(cancelled, true);
  assert.equal(calls, 2);
  assert.equal(f.calls(), 1, "only the local shell reached Ovis");
});

for (const mode of ["off", "watch", "drive"] as const) test(`native TUI upgrade requires an explicit, same-authority drive session (${mode})`, { timeout: 10_000 }, async (t) => {
  const id = "d".repeat(64);
  const path = `/api/herdgate/machine-catalog/${id}/tui`;
  let started = 0;
  let stopped = 0;
  const f = await fixture(t, {
    role: mode === "watch" ? "watch" : "drive", publicHost, sessionTtl: { idleMs: 500, absoluteMs: 1_000 },
    openRemoteTui: mode === "off" ? undefined : async (machine, _ws, signal) => {
      assert.equal(machine, id);
      started++;
      await new Promise<void>((resolve) => signal.addEventListener("abort", () => { stopped++; resolve(); }, { once: true }));
    },
  });
  const origin = `http://${f.host}`;
  assert.equal(await wsStatus(f.ws({ origin }, path)), 401);
  const implicit = cookieOf(await f.hit("/", { accept: "text/html" }));
  assert.equal(await wsStatus(f.ws({ origin, cookie: implicit }, path)), 401);
  const cookie = cookieOf(await f.redeem(f.proxy.issueLoginCode()));
  assert.equal(await wsStatus(f.ws({ cookie }, path)), 403);
  assert.equal(await wsStatus(f.ws({ origin: "http://other.invalid", cookie }, path)), 403);
  assert.equal(await wsStatus(f.ws({ origin, cookie, "sec-fetch-site": "same-site" }, path)), 403);
  assert.equal(await wsStatus(f.ws({ origin: `https://${publicHost}`, host: publicHost, cookie }, path)), 401);
  assert.equal(await wsStatus(f.ws({ origin, cookie }, path + "?unexpected=1")), 400);
  assert.equal(started, 0);
  if (mode !== "drive") {
    assert.equal(await wsStatus(f.ws({ origin, cookie }, path)), 403);
    assert.equal(started, 0);
  } else {
    const ws = f.ws({ origin, cookie }, path);
    await once(ws, "open");
    assert.equal(started, 1);
    const closed = once(ws, "close");
    f.advance(500);
    await closed; // idle watchdog, without a follow-up HTTP request
    assert.equal(stopped, 1);
    assert.equal(await wsStatus(f.ws({ origin, cookie }, path)), 401);
  }
  assert.equal(f.calls(), 1, "only the ordinary loopback shell reached Ovis");
});

test("no remote tree route is forwarded to Ovis when disabled", async (t) => {
  const f = await fixture(t);
  const cookie = cookieOf(await f.redeem(f.proxy.issueLoginCode()));
  assert.equal((await f.hit(`/api/herdgate/machine-catalog/${"e".repeat(64)}/tree`, { cookie })).status, 404);
  assert.equal(f.calls(), 0);
});

test("SSE delivers each chunk without buffering, 502 before first byte, and abort after it", async (t) => {
  const f = await fixture(t);
  const good = await f.stream("/sse");
  const events = good[Symbol.asyncIterator]();
  assert.equal(String((await events.next()).value), "data: first\n\n");
  f.finishSse(); // The first chunk reached the client before the second was even sent.
  assert.equal(String((await events.next()).value), "data: second\n\n");
  assert.equal((await events.next()).done, true);
  assert.equal((await f.hit("/sse-before")).status, 502);
  const cut = await f.stream("/sse-after");
  const partial = cut[Symbol.asyncIterator]();
  assert.equal(String((await partial.next()).value), "data: first\n\n");
  f.finishSse();
  await assert.rejects(partial.next());
  assert.equal(cut.complete, false);
  assert.equal(f.calls(), 3, "the proxy never reconnects an event stream");
});
