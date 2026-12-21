// Ticket 02: the bridge in front of Next's production build (`npm run build` first). One Next handler
// serves both the plain bridge and the operator; the assertions are the ticket's acceptance list.
import assert from "node:assert/strict";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { request, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";
import { HerdviewCore } from "../adapter/core.ts";
import { createApp, type App } from "../server/app-handler.ts";
import { createBridge } from "../server/bridge.ts";
import { inlineScriptHashes } from "../server/csp.ts";
import { createOperator } from "../server/operator.ts";
import { decode, encode } from "../src/lib/protocol/envelope.ts";
import { FakeBackend, stubHandler, until } from "./helpers.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const skip = existsSync(fileURLToPath(new URL("../.next/BUILD_ID", import.meta.url))) && existsSync(fileURLToPath(new URL("../.next/csp-hashes.json", import.meta.url)))
  ? false
  : "no production web build: run `npm run build`";
const OPERATOR_ORIGIN = "https://hv.example.test";
const OPERATOR_HOST = new URL(OPERATOR_ORIGIN).host;
const PASSWORD = "p".repeat(43);
const FORWARDED = { host: OPERATOR_HOST, "cf-visitor": '{"scheme":"https"}', "x-forwarded-proto": "https" };

interface Reply { status: number; headers: IncomingHttpHeaders; body: string }
type Fetch = (path: string, headers?: Record<string, string>) => Promise<Reply>;

const fetcher = (port: number, base: Record<string, string> = {}): Fetch => (path, headers = {}) => new Promise((resolve, reject) => {
  const req = request({ host: "127.0.0.1", port, path, headers: { ...base, ...headers } }, (res) => {
    const chunks: Buffer[] = [];
    res.on("data", (chunk: Buffer) => chunks.push(chunk));
    res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }));
  });
  req.on("error", reject);
  req.end();
});

/** The status of a refused upgrade, or "open" when it succeeded. */
function upgradeOutcome(port: number, headers: Record<string, string>, path = "/ws"): Promise<number | "open"> {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`, { headers });
    ws.on("error", () => {});
    ws.once("open", () => { ws.terminate(); resolve("open"); });
    ws.once("unexpected-response", (req, res) => { res.resume(); req.destroy(); resolve(res.statusCode ?? 0); });
  });
}

let app: App;
let plainCore: HerdviewCore;
let dropped = 0;
let plain: ReturnType<typeof createBridge>;
let operator: ReturnType<typeof createOperator>;
let plainPort = 0;
let operatorPort = 0;

before(async () => {
  if (skip) return;
  app = await createApp({ dir: root, dev: false });
  plainCore = new HerdviewCore({ backends: [new FakeBackend("hc")] });
  const drop = plainCore.dropDevice.bind(plainCore);
  plainCore.dropDevice = (device) => { dropped += 1; drop(device); };
  plain = createBridge({ core: plainCore, handler: app.handler, scope: "act", token: null, loopback: true });
  operator = createOperator({ core: new HerdviewCore({ backends: [new FakeBackend("hc")] }), handler: app.handler, origin: OPERATOR_ORIGIN, password: PASSWORD, expiresAt: Date.now() + 60 * 60_000 });
  plain.server.listen(0, "127.0.0.1");
  operator.server.listen(0, "127.0.0.1");
  await Promise.all([once(plain.server, "listening"), once(operator.server, "listening")]);
  plainPort = (plain.server.address() as AddressInfo).port;
  operatorPort = (operator.server.address() as AddressInfo).port;
});

after(async () => {
  if (skip) return;
  if (plain) {
    const closed = once(plain.server, "close");
    plain.close();
    await closed;
  }
  operator?.close();
  await app?.close();
});

const loginCookie = async (): Promise<string> => {
  const reply = await new Promise<IncomingHttpHeaders>((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port: operatorPort, path: "/__operator/login", method: "POST", headers: { ...FORWARDED, origin: OPERATOR_ORIGIN, "content-type": "application/x-www-form-urlencoded" } }, (res) => { res.resume(); resolve(res.headers); });
    req.on("error", reject);
    req.end(`password=${PASSWORD}`);
  });
  const cookie = reply["set-cookie"]?.[0]?.split(";", 1)[0];
  assert.ok(cookie?.startsWith("__Host-herdview_operator="), "login sets the session cookie");
  return cookie as string;
};

const assetOf = (html: string): string => {
  const match = /\/_next\/static\/[^"']+\.(?:js|css)/.exec(html);
  assert.ok(match, "the document links a hashed asset");
  return match[0];
};

test("the bridge answers /herdview/health, /herdview/credentials and /__operator/* itself, not Next", { skip }, async () => {
  const get = fetcher(plainPort);
  const health = await get("/herdview/health");
  assert.equal(health.status, 200);
  assert.equal(health.headers["cache-control"], "no-store");
  assert.deepEqual(JSON.parse(health.body), { ok: true, backends: [{ name: "hc", online: true }] });
  assert.equal(health.headers["x-powered-by"], undefined, "Next adds x-powered-by; the bridge does not");
  assert.equal((await get("/herdview/credentials")).status, 404);
  assert.equal((await get("/__operator/session")).status, 204);
  assert.equal((await get("/__operator/login")).status, 404);
  const gated = fetcher(operatorPort, FORWARDED);
  assert.equal((await gated("/__operator/session")).status, 401, "no cookie, no lease");
  assert.equal((await gated("/herdview/health")).status, 401);
});

test("plain bridge: documents no-cache, hashed assets immutable, the rest 3600 s (v1's three tiers)", { skip }, async (t) => {
  const get = fetcher(plainPort);
  const document = await get("/");
  assert.equal(document.status, 200);
  assert.match(String(document.headers["content-type"]), /text\/html/);
  const asset = await get(assetOf(document.body));
  const rest = await get("/manifest.webmanifest");
  const boot = await get("/lang-boot.js");
  t.diagnostic(`cache-control: document=${document.headers["cache-control"]} | /_next/static asset=${asset.headers["cache-control"]} | manifest=${rest.headers["cache-control"]} | lang-boot.js=${boot.headers["cache-control"]}`);
  assert.equal(document.headers["cache-control"], "no-cache");
  assert.equal(asset.headers["cache-control"], "public, max-age=31536000, immutable");
  assert.equal(rest.headers["cache-control"], "public, max-age=3600");
  assert.equal(boot.headers["cache-control"], "public, max-age=3600");
  assert.equal((await get("/definitely-not-a-page")).status, 404);
});

test("each document is sent with the hashes of its own inline scripts; /machines/<id> and a 404 use their documents", { skip }, async () => {
  const get = fetcher(plainPort);
  for (const [path, status] of [["/", 200], ["/agents", 200], ["/w", 200], ["/machines/host%201", 200], ["/machines/abc?x=1", 200], ["/nope", 404]] as const) {
    const reply = await get(path);
    const csp = String(reply.headers["content-security-policy"]);
    assert.equal(reply.status, status, path);
    const hashes = inlineScriptHashes(reply.body);
    assert.ok(hashes.length > 0, `${path} has inline scripts`);
    for (const hash of hashes) assert.ok(csp.includes(hash), `${path}: CSP names ${hash}`);
    assert.match(csp, /script-src 'self' 'sha256-/, path);
    assert.doesNotMatch(csp, /unsafe-eval|script-src[^;]*unsafe-inline/, `${path}: never a looser policy`);
  }
});

test("operator: a hashed asset is immutable; a document, a static file, a missing asset and a 404 carry private, no-store; the CSP is still per-document", { skip }, async () => {
  const cookie = await loginCookie();
  const get = fetcher(operatorPort, { ...FORWARDED, cookie });
  const document = await get("/");
  assert.equal(document.status, 200);
  const hashed = await get(assetOf(document.body));
  assert.equal(hashed.status, 200);
  assert.equal(hashed.headers["cache-control"], "public, max-age=31536000, immutable");
  const paths = ["/", "/manifest.webmanifest", "/sw.js", "/shell.json", "/nope", "/machines/abc"];
  const seen: string[] = [];
  for (const path of paths) {
    const reply = await get(path);
    seen.push(`${path} ${reply.status} ${reply.headers["cache-control"]}`);
    assert.equal(reply.headers["cache-control"], "private, no-store", path);
  }
  const missing = await get("/_next/static/nope.js");
  assert.equal(missing.status, 404);
  assert.equal(missing.headers["cache-control"], "private, no-store");
  const csp = String(document.headers["content-security-policy"]);
  for (const hash of inlineScriptHashes(document.body)) assert.ok(csp.includes(hash), `operator CSP names ${hash}`);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.equal(document.headers["strict-transport-security"], "max-age=86400");
});

test("/ws opens with a valid origin; hello -> first byte, measured", { skip }, async (t) => {
  const times: number[] = [];
  for (let i = 0; i < 20; i += 1) {
    const ws = new WebSocket(`ws://127.0.0.1:${plainPort}/ws`, { headers: { origin: `http://127.0.0.1:${plainPort}` } });
    await once(ws, "open");
    const started = performance.now();
    const reply = once(ws, "message");
    ws.send(encode({ t: "hello" }));
    const [raw] = await reply;
    times.push(performance.now() - started);
    assert.equal(decode(String(raw))?.["t"], "hello");
    ws.close();
  }
  const sorted = [...times].sort((a, b) => a - b);
  t.diagnostic(`hello -> first byte over 20 sockets: min ${sorted[0]?.toFixed(2)} ms, median ${sorted[10]?.toFixed(2)} ms, max ${sorted[19]?.toFixed(2)} ms`);
  assert.ok((sorted[19] ?? Infinity) < 1000);
});

test("the plain bridge refuses an upgrade for a foreign Origin or any path but /ws", { skip }, async () => {
  assert.equal(await upgradeOutcome(plainPort, { origin: "http://evil.example" }), 403);
  assert.equal(await upgradeOutcome(plainPort, { origin: `http://127.0.0.1:${plainPort}` }, "/other"), 400);
  assert.equal(await upgradeOutcome(plainPort, { origin: `http://127.0.0.1:${plainPort}` }, "/_next/hmr"), 400, "prod: no HMR socket");
  assert.equal(await upgradeOutcome(plainPort, { origin: `http://127.0.0.1:${plainPort}` }), "open");
});

test("the operator refuses an upgrade when Host, url, Origin, secure or the lease is wrong (five cases, each alone)", { skip }, async () => {
  const cookie = await loginCookie();
  const good = { ...FORWARDED, origin: OPERATOR_ORIGIN, cookie };
  assert.equal(await upgradeOutcome(operatorPort, good), "open", "control: all five right");
  assert.equal(await upgradeOutcome(operatorPort, { ...good, host: "other.example.test" }), 403, "Host does not match");
  assert.equal(await upgradeOutcome(operatorPort, good, "/ws2"), 400, "url is not /ws");
  assert.equal(await upgradeOutcome(operatorPort, { ...good, origin: "https://other.example.test" }), 403, "Origin does not match");
  const { "x-forwarded-proto": _proto, ...notSecure } = good;
  assert.equal(await upgradeOutcome(operatorPort, notSecure), 403, "secure is wrong");
  const { cookie: _cookie, ...noLease } = good;
  assert.equal(await upgradeOutcome(operatorPort, noLease), 403, "the lease is not held");
});

test("a reload mid-attach: the socket closes, the device is dropped once, and a new socket completes hello", { skip }, async () => {
  const before = dropped;
  const first = new WebSocket(`ws://127.0.0.1:${plainPort}/ws`, { headers: { origin: `http://127.0.0.1:${plainPort}` } });
  await once(first, "open");
  const hello = once(first, "message");
  first.send(encode({ t: "hello" }));
  await hello;
  const closed = once(first, "close");
  first.terminate(); // what a page unload does to its socket
  await closed;
  await until(() => dropped === before + 1);
  const second = new WebSocket(`ws://127.0.0.1:${plainPort}/ws`, { headers: { origin: `http://127.0.0.1:${plainPort}` } });
  await once(second, "open");
  const reply = once(second, "message");
  second.send(encode({ t: "hello" }));
  assert.equal(decode(String((await reply)[0]))?.["t"], "hello");
  second.close();
  await until(() => dropped === before + 2);
  assert.equal(dropped, before + 2, "each socket is dropped exactly once");
});

test("cacheOverride wins over a handler that sets cache-control four ways; a failing handler is a 500, not a hang", { skip }, async (t) => {
  const stubs: Array<[string, (req: Parameters<typeof stubHandler>[0], res: Parameters<typeof stubHandler>[1]) => void | Promise<void>]> = [
    ["setHeader + writeHead object", stubHandler],
    ["appendHeader", (_req, res) => { res.appendHeader("Cache-Control", "max-age=5"); res.end("x"); }],
    ["removeHeader", (_req, res) => { res.removeHeader("cache-control"); res.writeHead(200, ["Cache-Control", "max-age=7"]); res.end("x"); }],
    ["writeHead pairs", (_req, res) => { res.writeHead(200, [["cache-control", "max-age=9"]]); res.end("x"); }],
  ];
  for (const [name, handler] of stubs) {
    const core = new HerdviewCore({ backends: [] });
    const gated = createOperator({ core, handler, origin: OPERATOR_ORIGIN, password: PASSWORD, expiresAt: Date.now() + 60_000 });
    gated.server.listen(0, "127.0.0.1");
    await once(gated.server, "listening");
    t.after(() => gated.close());
    const port = (gated.server.address() as AddressInfo).port;
    const login = await new Promise<string>((resolve, reject) => {
      const req = request({ host: "127.0.0.1", port, path: "/__operator/login", method: "POST", headers: { ...FORWARDED, origin: OPERATOR_ORIGIN, "content-type": "application/x-www-form-urlencoded" } }, (res) => { res.resume(); resolve(String(res.headers["set-cookie"]?.[0]).split(";", 1)[0]); });
      req.on("error", reject);
      req.end(`password=${PASSWORD}`);
    });
    const reply = await fetcher(port, { ...FORWARDED, cookie: login })("/x");
    assert.equal(reply.headers["cache-control"], "private, no-store", name);
    const hashed = await fetcher(port, { ...FORWARDED, cookie: login })("/_next/static/chunks/a.js");
    assert.equal(hashed.headers["cache-control"], "public, max-age=31536000, immutable", `${name}: a hashed asset keeps its tier`);
  }
  const failing = createBridge({ core: new HerdviewCore({ backends: [] }), handler: () => Promise.reject(new Error("boom")), scope: "act", token: null, loopback: true });
  failing.server.listen(0, "127.0.0.1");
  await once(failing.server, "listening");
  t.after(() => failing.close());
  assert.equal((await fetcher((failing.server.address() as AddressInfo).port)("/")).status, 500);
});

test("passUpgrades (dev) leaves a non-/ws upgrade to the handler's own listener; /ws stays gated", { skip }, async (t) => {
  const bridge = createBridge({ core: new HerdviewCore({ backends: [] }), handler: stubHandler, scope: "act", token: null, loopback: true, passUpgrades: true });
  bridge.server.on("upgrade", (req, socket) => {
    if (req.url === "/_next/hmr") socket.end("HTTP/1.1 418 Teapot\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
  });
  bridge.server.listen(0, "127.0.0.1");
  await once(bridge.server, "listening");
  t.after(() => bridge.close());
  const port = (bridge.server.address() as AddressInfo).port;
  assert.equal(await upgradeOutcome(port, {}, "/_next/hmr"), 418);
  assert.equal(await upgradeOutcome(port, { origin: "http://evil.example" }), 403);
});
