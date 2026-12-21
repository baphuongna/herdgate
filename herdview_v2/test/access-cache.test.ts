// Ticket 01: behind the operator a content-hashed asset under /_next/static/ keeps the public
// immutable tier, every other answer stays private, no-store, and an error is never cacheable.
// A stub handler stands in for Next so this suite needs no production build.
import assert from "node:assert/strict";
import { once } from "node:events";
import { request, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import { HerdviewCore } from "../adapter/core.ts";
import { CACHE_HASHED } from "../server/app-policy.ts";
import type { AppHandler } from "../server/bridge.ts";
import { createOperator } from "../server/operator.ts";

const OPERATOR_ORIGIN = "https://hv.example.test";
const OPERATOR_HOST = new URL(OPERATOR_ORIGIN).host;
const PASSWORD = "p".repeat(43);
const FORWARDED = { host: OPERATOR_HOST, "cf-visitor": '{"scheme":"https"}', "x-forwarded-proto": "https" };
const NO_STORE = "private, no-store";

interface Reply { status: number; headers: IncomingHttpHeaders; body: string }
type Fetch = (path: string, headers?: Record<string, string>, method?: string) => Promise<Reply>;

const fetcher = (port: number, base: Record<string, string> = {}): Fetch => (path, headers = {}, method = "GET") => new Promise((resolve, reject) => {
  const req = request({ host: "127.0.0.1", port, path, method, headers: { ...base, ...headers } }, (res) => {
    const chunks: Buffer[] = [];
    res.on("data", (chunk: Buffer) => chunks.push(chunk));
    res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }));
  });
  req.on("error", reject);
  req.end();
});

async function start(t: TestContext, handler: AppHandler): Promise<{ port: number; cookie: string }> {
  const operator = createOperator({ core: new HerdviewCore({ backends: [] }), handler, origin: OPERATOR_ORIGIN, password: PASSWORD, expiresAt: Date.now() + 60 * 60_000 });
  operator.server.listen(0, "127.0.0.1");
  await once(operator.server, "listening");
  t.after(() => operator.close());
  const port = (operator.server.address() as AddressInfo).port;
  const reply = await new Promise<IncomingHttpHeaders>((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path: "/__operator/login", method: "POST", headers: { ...FORWARDED, origin: OPERATOR_ORIGIN, "content-type": "application/x-www-form-urlencoded" } }, (res) => { res.resume(); resolve(res.headers); });
    req.on("error", reject);
    req.end(`password=${PASSWORD}`);
  });
  const cookie = reply["set-cookie"]?.[0]?.split(";", 1)[0];
  assert.ok(cookie?.startsWith("__Host-herdview_operator="), "login sets the session cookie");
  return { port, cookie: cookie as string };
}

const stub: AppHandler = (req, res) => {
  const pathname = (req.url ?? "/").split("?", 1)[0];
  const status = pathname === "/_next/static/nope.js" ? 404 : pathname === "/_next/static/boom.js" ? 500 : 200;
  // An error answer tries to carry the immutable tier; the pin must still make it private, no-store.
  res.writeHead(status, { "content-type": "text/plain; charset=utf-8", ...(status >= 400 ? { "cache-control": CACHE_HASHED } : {}) });
  res.end(req.method === "HEAD" ? undefined : "stub");
};

test("operator: a hashed asset is immutable; every other answer and every error is private, no-store", async (t) => {
  const { port, cookie } = await start(t, stub);
  const get = fetcher(port, { ...FORWARDED, cookie });
  const asset = await get("/_next/static/chunks/a.js");
  assert.equal(asset.status, 200);
  assert.equal(asset.headers["cache-control"], CACHE_HASHED);
  const head = await get("/_next/static/chunks/a.js", {}, "HEAD");
  assert.equal(head.status, 200);
  assert.equal(head.headers["cache-control"], CACHE_HASHED);
  for (const [path, status] of [["/_next/static/nope.js", 404], ["/_next/static/boom.js", 500], ["/x", 200], ["/manifest.webmanifest", 200]] as const) {
    const reply = await get(path);
    assert.equal(reply.status, status, path);
    assert.equal(reply.headers["cache-control"], NO_STORE, path);
  }
});

test("operator: a handler cannot loosen a pinned answer with setHeader after the fact", async (t) => {
  const handler: AppHandler = (req, res) => {
    const pathname = (req.url ?? "/").split("?", 1)[0];
    if (pathname.startsWith("/_next/static/")) res.setHeader("cache-control", "no-store");
    else res.setHeader("cache-control", "public, max-age=31536000, immutable");
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
    res.end("stub");
  };
  const { port, cookie } = await start(t, handler);
  const get = fetcher(port, { ...FORWARDED, cookie });
  assert.equal((await get("/x")).headers["cache-control"], NO_STORE);
  assert.equal((await get("/_next/static/chunks/a.js")).headers["cache-control"], CACHE_HASHED);
});
