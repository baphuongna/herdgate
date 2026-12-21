// server/static-app.ts: the pages an npm install carries, answered by the bridge's own policy — the CSP with each
// document's hashes, v1's three cache tiers, the 404 document, and the Gateway's path checks. A temporary directory
// stands in for out-pkg/, with one file per kind the server tells apart.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { CACHE_DOCUMENT, CACHE_HASHED, CACHE_OTHER } from "../server/app-policy.ts";
import { zlibCompressor, type CompressCacheOptions } from "../server/compress-cache.ts";
import { APP_CSP, cspFor } from "../server/csp.ts";
import { ALWAYS_REVALIDATED, createStaticApp, readStaticHashes, staticCacheTier, staticCsp } from "../server/static-app.ts";

const HASHES = { "/": ["'sha256-root'"], "/agents": ["'sha256-agents'"], "/machines/_": ["'sha256-machine'"], "/_not-found": ["'sha256-missing'"] };
const FILES: Readonly<Record<string, string>> = {
  "index.html": "ROOT", "agents.html": "AGENTS", "machines/_.html": "MACHINE", "_not-found.html": "NOTFOUND", "404.html": "404",
  "shell.json": "{}", "sw.js": "// worker", "lang-boot.js": "// boot",
  "_next/static/chunks/a.js": "// a", "icons/x.svg": "<svg/>", "secret.txt": "SECRET",
};
const BIG_JS = "x".repeat(50 * 1024);
const BIG_NOT_FOUND = `<html><body>${"not found ".repeat(200)}</body></html>`;
const COMPRESSED_FILES: Readonly<Record<string, string>> = {
  ...FILES,
  "_next/static/chunks/big.js": BIG_JS,
  "big.js": BIG_JS,
  "small.txt": "s".repeat(500),
  "font.woff2": "f".repeat(4096),
  "_not-found.html": BIG_NOT_FOUND,
};

type BuildOptions = { record?: string | false; files?: Readonly<Record<string, string>> };
type ServeOptions = BuildOptions & { compression?: CompressCacheOptions };
/** A build directory: the files above, and `csp-hashes.json` as `record` says (a string to write, false for none). */
function build(t: TestContext, { record = JSON.stringify(HASHES), files = FILES }: BuildOptions = {}) {
  const webRoot = mkdtempSync(join(tmpdir(), "hv-static-"));
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(join(webRoot, name, ".."), { recursive: true });
    writeFileSync(join(webRoot, name), body);
  }
  if (record !== false) writeFileSync(join(webRoot, "csp-hashes.json"), record);
  t.after(() => rmSync(webRoot, { recursive: true, force: true }));
  return webRoot;
}

/** The app behind a real HTTP server on a temporary port. `raw` sends the path as written (fetch would fold `%2e%2e` away). */
async function serve(t: TestContext, { compression, ...options }: ServeOptions = {}) {
  const webRoot = build(t, options);
  const app = createStaticApp({ webRoot, ...(compression === undefined ? {} : { compression }) });
  const server: Server = createServer(app.handler);
  server.listen(0, "127.0.0.1");
  await new Promise<void>((done) => server.once("listening", done));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  type Answer = { status: number; type: string; cache: string; csp: string; allow: string | null; body: string; encoding: string; vary: string; length: string };
  const read = (res: Response | IncomingMessage, body: string): Answer => {
    const header = (name: string): string => {
      if (res instanceof Response) return res.headers.get(name) ?? "";
      const value = res.headers[name];
      return value === undefined ? "" : Array.isArray(value) ? value.join(", ") : value;
    };
    return {
      status: res instanceof Response ? res.status : res.statusCode ?? 0,
      type: header("content-type"),
      cache: header("cache-control"),
      csp: header("content-security-policy"),
      allow: res instanceof Response ? res.headers.get("allow") : res.headers["allow"] ?? null,
      body,
      encoding: header("content-encoding"),
      vary: header("vary"),
      length: header("content-length"),
    };
  };
  const get = async (path: string, method = "GET"): Promise<Answer> => {
    const res = await fetch(`${base}${path}`, { method, redirect: "manual" });
    return read(res, Buffer.from(await res.arrayBuffer()).toString("utf8"));
  };
  const raw = (path: string, method = "GET"): Promise<Answer> => new Promise((done, fail) => {
    const req = request({ host: "127.0.0.1", port: (server.address() as AddressInfo).port, path, method }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => done(read(res, Buffer.concat(chunks).toString("utf8"))));
    });
    req.on("error", fail);
    req.end();
  });
  /** Raw bytes and caller-chosen headers, so a test can ask for br/gzip and inflate what came back. */
  const ask = (path: string, { method = "GET", headers = {} }: { method?: string; headers?: Record<string, string> } = {}): Promise<Answer & { bytes: Buffer }> => new Promise((done, fail) => {
    const req = request({ host: "127.0.0.1", port: (server.address() as AddressInfo).port, path, method, headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => {
        const bytes = Buffer.concat(chunks);
        done({ ...read(res, bytes.toString("utf8")), bytes });
      });
    });
    req.on("error", fail);
    req.end();
  });
  return { webRoot, app, get, raw, ask };
}

test("only a well-formed hash record starts the app", (t) => {
  assert.deepEqual(readStaticHashes(build(t)), HASHES);
  assert.throws(() => readStaticHashes(build(t, { record: false })), { message: /no csp-hashes\.json in .*: not a build made with HERDVIEW_V2_PACKAGE=1/ });
  assert.throws(() => createStaticApp({ webRoot: build(t, { record: "{" }) }), { message: /csp-hashes\.json in .* is not JSON/ });
  for (const record of ["[]", '{"nope": "sha256"}', '{"nope": [1]}']) {
    assert.throws(() => readStaticHashes(build(t, { record })), { message: /csp-hashes\.json in .* is not \{ route: \[ hash \] \}/ }, record);
  }
});

test("a document is answered with its own hashes and no-cache; /machines/<id> with the /machines/_ document", async (t) => {
  const { get, webRoot } = await serve(t);
  const root = await get("/");
  assert.equal(root.status, 200);
  assert.match(root.type, /^text\/html/);
  assert.equal(root.cache, CACHE_DOCUMENT);
  assert.equal(root.csp, cspFor(HASHES["/"]));
  assert.equal(root.body, "ROOT");
  const machine = await get("/machines/cloud:gate.example.com:dev");
  assert.equal(machine.status, 200);
  assert.equal(machine.body, "MACHINE");
  assert.equal(machine.csp, cspFor(HASHES["/machines/_"]), "the machine document's hashes, though the path ends in an extension look-alike");
  assert.equal(machine.cache, CACHE_DOCUMENT);
  assert.equal((await get("/machines/_")).body, "MACHINE");
  assert.equal((await get("/agents/")).body, "AGENTS", "a trailing slash is the same document");
  // The record is read once, at the start: an install's files do not change under a running server; a new build is a new start.
  writeFileSync(join(webRoot, "csp-hashes.json"), JSON.stringify({ ...HASHES, "/": ["'sha256-changed'"] }));
  assert.equal((await get("/")).csp, cspFor(HASHES["/"]), "still the hashes read at the start");
});

test("an unknown path is a 404 carrying the _not-found document and that document's hashes, whatever the path looks like", async (t) => {
  const { get } = await serve(t);
  for (const path of ["/nope", "/nope.js", "/machines/a/b", "/icons/missing.png"]) {
    const answer = await get(path);
    assert.equal(answer.status, 404, path);
    assert.equal(answer.body, "NOTFOUND", path);
    assert.equal(answer.csp, cspFor(HASHES["/_not-found"]), `${path}: the body is the 404 document, so its hashes are sent, not the base policy`);
    assert.equal(answer.cache, CACHE_DOCUMENT, path);
  }
  assert.equal(staticCsp("/nope.js", false, HASHES), cspFor(HASHES["/_not-found"]));
  assert.equal(staticCsp("/agents", true, HASHES), cspFor(HASHES["/agents"]));
});

test("a root without _next/ is still served as a static export's pretty URLs (the mapping is said, not guessed)", async (t) => {
  const files = Object.fromEntries(Object.entries(FILES).filter(([name]) => !name.startsWith("_next/")));
  const { get } = await serve(t, { files });
  assert.equal((await get("/agents")).body, "AGENTS");
  assert.equal((await get("/machines/one")).body, "MACHINE");
  assert.equal((await get("/nope")).body, "NOTFOUND");
});

test("without a _not-found document an unknown path is a bare 404 with the base policy", async (t) => {
  const files = Object.fromEntries(Object.entries(FILES).filter(([name]) => name !== "_not-found.html"));
  const { get } = await serve(t, { files });
  const answer = await get("/nope");
  assert.equal(answer.status, 404);
  assert.equal(answer.body, "not found");
  assert.match(answer.type, /^text\/plain/);
  assert.equal(answer.cache, "no-store");
  assert.equal(answer.csp, APP_CSP);
});

test("v1's tiers: a hashed asset immutable, the rest an hour; shell.json and sw.js are always asked again for", async (t) => {
  const { get } = await serve(t);
  const asset = await get("/_next/static/chunks/a.js");
  assert.equal(asset.cache, CACHE_HASHED);
  assert.equal(asset.csp, APP_CSP, "an asset gets the base policy");
  assert.equal((await get("/icons/x.svg")).cache, CACHE_OTHER);
  assert.equal((await get("/lang-boot.js")).cache, CACHE_OTHER);
  assert.deepEqual([...ALWAYS_REVALIDATED], ["/shell.json", "/sw.js"]);
  for (const path of ALWAYS_REVALIDATED) {
    const answer = await get(path);
    assert.equal(answer.status, 200, path);
    assert.equal(answer.cache, CACHE_DOCUMENT, path);
  }
  assert.equal(staticCacheTier("/shell.json", "application/json"), CACHE_DOCUMENT);
  assert.equal(staticCacheTier("/_next/static/chunks/a.js", "text/javascript"), CACHE_HASHED);
  assert.equal(staticCacheTier("/manifest.webmanifest", "application/manifest+json"), CACHE_OTHER);
});

test("the Gateway's path checks hold: no traversal, no dotfile, no directory listing; only GET and HEAD", async (t) => {
  const { get, raw } = await serve(t);
  for (const path of ["/%2e%2e/secret.txt", "/..%2fsecret.txt", "/machines/%2e%2e/%2e%2e/secret.txt", "/.git/config", "/icons/"]) {
    const answer = await raw(path);
    assert.equal(answer.status, 404, path);
    assert.notEqual(answer.body, "SECRET", path);
  }
  assert.equal((await raw("/secret.txt")).body, "SECRET", "the same file by its own name is served");
  const post = await get("/", "POST");
  assert.equal(post.status, 405);
  assert.equal(post.allow, "GET, HEAD");
  assert.equal(post.cache, "no-store");
  assert.equal(post.body, "method not allowed");
  const head = await get("/", "HEAD");
  assert.equal(head.status, 200);
  assert.equal(head.body, "");
  assert.match(head.type, /^text\/html/);
});

test("a 50 KB .js asked for with br is brotli, with the same tier and CSP as the uncompressed answer", async (t) => {
  const { ask } = await serve(t, { files: COMPRESSED_FILES });
  const path = "/_next/static/chunks/big.js";
  const identity = await ask(path);
  assert.equal(identity.status, 200);
  assert.equal(identity.encoding, "");
  assert.equal(identity.vary, "accept-encoding");
  assert.equal(identity.bytes.toString("utf8"), BIG_JS);
  const br = await ask(path, { headers: { "accept-encoding": "br" } });
  assert.equal(br.status, 200);
  assert.equal(br.encoding, "br");
  assert.equal(br.vary, "accept-encoding");
  assert.equal(br.length, String(br.bytes.length));
  assert.ok(br.bytes.length < identity.bytes.length, "the compressed answer is smaller");
  assert.equal(brotliDecompressSync(br.bytes).toString("utf8"), BIG_JS);
  assert.equal(br.cache, identity.cache);
  assert.equal(br.csp, identity.csp);
  assert.equal(br.cache, CACHE_HASHED);
  assert.equal(br.csp, APP_CSP);
});

test("negotiation: gzip, br preferred, q=0 refused, no header or identity left as it is", async (t) => {
  const { ask } = await serve(t, { files: COMPRESSED_FILES });
  const path = "/big.js";
  const gzip = await ask(path, { headers: { "accept-encoding": "gzip" } });
  assert.equal(gzip.encoding, "gzip");
  assert.equal(gzip.vary, "accept-encoding");
  assert.equal(gzip.length, String(gzip.bytes.length));
  assert.equal(gunzipSync(gzip.bytes).toString("utf8"), BIG_JS);

  const both = await ask(path, { headers: { "accept-encoding": "gzip, br" } });
  assert.equal(both.encoding, "br");
  assert.equal(brotliDecompressSync(both.bytes).toString("utf8"), BIG_JS);

  const refused = await ask(path, { headers: { "accept-encoding": "gzip, br;q=0" } });
  assert.equal(refused.encoding, "gzip");
  assert.equal(gunzipSync(refused.bytes).toString("utf8"), BIG_JS);

  const plain = await ask(path);
  assert.equal(plain.encoding, "");
  assert.equal(plain.vary, "accept-encoding");
  assert.equal(plain.bytes.toString("utf8"), BIG_JS);

  const identity = await ask(path, { headers: { "accept-encoding": "identity" } });
  assert.equal(identity.encoding, "");
  assert.equal(identity.vary, "accept-encoding");
  assert.equal(identity.bytes.toString("utf8"), BIG_JS);
});

test("a file under 1 KB and a .woff2 are never compressed", async (t) => {
  const { ask } = await serve(t, { files: COMPRESSED_FILES });
  const small = await ask("/small.txt", { headers: { "accept-encoding": "br, gzip" } });
  assert.equal(small.status, 200);
  assert.equal(small.encoding, "");
  assert.equal(small.vary, "accept-encoding");
  assert.equal(small.bytes.toString("utf8"), "s".repeat(500));
  const font = await ask("/font.woff2", { headers: { "accept-encoding": "br, gzip" } });
  assert.equal(font.status, 200);
  assert.equal(font.encoding, "");
  assert.match(font.type, /^font\/woff2/);
  assert.equal(font.bytes.toString("utf8"), "f".repeat(4096));
});

test("HEAD with br answers the same headers as GET and no body", async (t) => {
  const { ask } = await serve(t, { files: COMPRESSED_FILES });
  const path = "/big.js";
  const get = await ask(path, { headers: { "accept-encoding": "br" } });
  const head = await ask(path, { method: "HEAD", headers: { "accept-encoding": "br" } });
  assert.equal(head.status, 200);
  assert.equal(head.encoding, "br");
  assert.equal(head.vary, "accept-encoding");
  assert.equal(head.length, get.length);
  assert.equal(head.type, get.type);
  assert.equal(head.cache, get.cache);
  assert.equal(head.csp, get.csp);
  assert.equal(head.bytes.length, 0, "no body on HEAD");
  assert.equal(head.length, String(get.bytes.length));
});

test("the 404 document with br is compressed and keeps no-cache and the _not-found CSP", async (t) => {
  const { ask } = await serve(t, { files: COMPRESSED_FILES });
  const answer = await ask("/nope.js", { headers: { "accept-encoding": "br" } });
  assert.equal(answer.status, 404);
  assert.equal(answer.encoding, "br");
  assert.equal(answer.vary, "accept-encoding");
  assert.equal(answer.cache, CACHE_DOCUMENT);
  assert.equal(answer.cache, "no-cache");
  assert.equal(answer.csp, cspFor(HASHES["/_not-found"]));
  assert.equal(answer.length, String(answer.bytes.length));
  assert.equal(brotliDecompressSync(answer.bytes).toString("utf8"), BIG_NOT_FOUND);
});

test("a second ask for a file is served from the compression cache", async (t) => {
  let calls = 0;
  const compression: CompressCacheOptions = {
    compress: async (data, encoding) => {
      calls++;
      return zlibCompressor(data, encoding);
    },
  };
  const { ask } = await serve(t, { files: COMPRESSED_FILES, compression });
  for (let i = 0; i < 2; i++) {
    const answer = await ask("/big.js", { headers: { "accept-encoding": "br" } });
    assert.equal(answer.encoding, "br");
    assert.equal(brotliDecompressSync(answer.bytes).toString("utf8"), BIG_JS);
  }
  assert.equal(calls, 1, "the second ask is served from the cache");
});

test("a file over the compression cache's size limit is sent as it is", async (t) => {
  const { ask } = await serve(t, { files: COMPRESSED_FILES, compression: { maxFileBytes: 1024 } });
  const answer = await ask("/big.js", { headers: { "accept-encoding": "br" } });
  assert.equal(answer.encoding, "");
  assert.equal(answer.vary, "accept-encoding");
  assert.equal(answer.bytes.toString("utf8"), BIG_JS);
});

test("the app is only the handler: closing it leaves nothing to wait for", async (t) => {
  const { app } = await serve(t);
  await app.close();
  assert.equal(await app.close(), undefined, "and may be closed again");
});
