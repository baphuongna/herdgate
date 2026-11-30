import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { buildCore } from "../adapter/index.ts";
import { createBridge } from "../server/bridge.ts";

const script = Buffer.from('export const ready = true;\n'.repeat(2_000));
const css = Buffer.from('.sample{color:green;margin:1rem}\n'.repeat(3_000));
const html = Buffer.from('<!doctype html><title>Herdview test</title>');
const source = Buffer.from('export const element = <div>example</div>;\n'.repeat(100));

async function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "hv-static-"));
  const dist = join(root, "dist");
  const vendor = join(root, "vendor");
  const bridge = createBridge({ core: buildCore({ backends: [] }), dist, vendor, scope: "act", token: null, loopback: true });
  t.after(async () => {
    try {
      const closed = once(bridge.server, "close");
      bridge.close();
      await closed;
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
  mkdirSync(join(dist, "assets"), { recursive: true });
  mkdirSync(join(vendor, "catalog"), { recursive: true });
  writeFileSync(join(dist, "index.html"), html);
  writeFileSync(join(dist, "assets", "index-A1b2C3d4.js"), script);
  writeFileSync(join(dist, "assets", "index-abcdefgh.css"), css);
  writeFileSync(join(dist, "plain.js"), script);
  writeFileSync(join(dist, "icon.png"), "fake binary");
  writeFileSync(join(vendor, "catalog", "index.tsx"), source);
  bridge.server.listen(0, "127.0.0.1");
  await once(bridge.server, "listening");
  const { port } = bridge.server.address() as AddressInfo;
  return (path: string, accept?: string, method = "GET") => new Promise<{ status?: number; headers: import("node:http").IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path, method, headers: accept === undefined ? {} : { "Accept-Encoding": accept } }, (res) => {
      const parts: Buffer[] = [];
      res.on("data", (part) => parts.push(part));
      res.on("error", reject);
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) }));
    });
    req.on("error", reject);
    req.end();
  });
}

test("GET serves gzip JS and Brotli CSS with the correct MIME and immutable hash caching", async (t) => {
  const get = await fixture(t);
  const js = await get("/assets/index-A1b2C3d4.js?fixture=1", "br;q=0.5, GZIP;q=0.8");
  assert.equal(js.status, 200);
  assert.equal(js.headers["content-encoding"], "gzip");
  assert.equal(js.headers["content-type"], "text/javascript; charset=utf-8");
  assert.equal(js.headers["cache-control"], "public, max-age=31536000, immutable");
  assert.equal(js.headers.vary, "Accept-Encoding");
  assert.equal(js.headers["content-length"], undefined);
  assert.deepEqual(gunzipSync(js.body), script);
  assert.ok(js.body.length < script.length);

  const styles = await get("/assets/index-abcdefgh.css", "gzip, br");
  assert.equal(styles.status, 200);
  assert.equal(styles.headers["content-encoding"], "br");
  assert.equal(styles.headers["content-type"], "text/css; charset=utf-8");
  assert.equal(styles.headers["cache-control"], "public, max-age=31536000, immutable");
  assert.deepEqual(brotliDecompressSync(styles.body), css);
  assert.ok(styles.body.length < css.length);
});

test("Accept-Encoding weights, wildcard, explicit exclusions and identity fallback", async (t) => {
  const get = await fixture(t);
  for (const [accept, expected] of [
    [undefined, "identity"], ["", "identity"], ["zstd", "identity"],
    ["identity;q=0.8, gzip;q=0.1", "identity"], ["gzip;q=bogus", "identity"],
    ["br;q=0, *;q=0.4", "gzip"], ["gzip;q=1, *;q=0", "gzip"], ["*;q=0, identity;q=0.5", "identity"],
    ["gzip;q=0, br;q=0, identity;q=0", "406"], ["*;q=0", "406"],
  ]) {
    const res = await get("/plain.js", accept);
    assert.equal(res.headers.vary, "Accept-Encoding");
    assert.equal(res.status, expected === "406" ? 406 : 200, accept);
    assert.equal(res.headers["content-encoding"], expected === "gzip" ? "gzip" : undefined, accept);
    if (expected === "identity") {
      assert.deepEqual(res.body, script);
      assert.equal(res.headers["content-length"], String(script.length));
      assert.equal(res.headers["cache-control"], "public, max-age=3600");
    }
  }
  const binary = await get("/icon.png", "gzip, br");
  assert.equal(binary.headers["content-type"], "image/png");
  assert.equal(binary.headers["content-encoding"], undefined);
  assert.equal((await get("/icon.png", "gzip, identity;q=0")).status, 406);
});

test("HEAD chooses the GET representation without a body; HTML and SPA fallback are not immutable", async (t) => {
  const get = await fixture(t);
  const js = await get("/assets/index-A1b2C3d4.js", "br", "HEAD");
  assert.equal(js.status, 200);
  assert.equal(js.headers["content-encoding"], "br");
  assert.equal(js.headers["cache-control"], "public, max-age=31536000, immutable");
  assert.equal(js.headers.vary, "Accept-Encoding");
  assert.equal(js.body.length, 0);
  for (const path of ["/", "/index.html", "/catalog/example"]) {
    const page = await get(path, "gzip");
    assert.equal(page.status, 200);
    assert.equal(page.headers["cache-control"], "no-cache");
    assert.equal(page.headers["content-encoding"], undefined);
    assert.deepEqual(page.body, html);
    const head = await get(path, undefined, "HEAD");
    assert.equal(head.headers["content-type"], "text/html; charset=utf-8");
    assert.equal(head.headers["content-length"], String(html.length));
    assert.equal(head.body.length, 0);
  }
  const compressedSmall = await get("/", "gzip, identity;q=0");
  assert.deepEqual(gunzipSync(compressedSmall.body), html);
  assert.equal((await get("/missing.js")).status, 404);
  assert.equal((await get("/", undefined, "POST")).headers.allow, "GET, HEAD");
});

test("vendor source remains plain text and nosniff, never falls back to the SPA", async (t) => {
  const get = await fixture(t);
  const url = "/herdview/vendor/catalog/index.tsx";
  const code = await get(url, "gzip");
  assert.equal(code.status, 200);
  assert.equal(code.headers["content-type"], "text/plain; charset=utf-8");
  assert.equal(code.headers["x-content-type-options"], "nosniff");
  assert.equal(code.headers["cache-control"], "public, max-age=3600");
  assert.deepEqual(gunzipSync(code.body), source);
  const head = await get(url, undefined, "HEAD");
  assert.equal(head.headers["content-length"], String(source.length));
  assert.equal(head.body.length, 0);
  assert.equal((await get("/herdview/vendor/catalog/missing")).status, 404);
});

test("The local bridge classifies every S5 layout method the operator allow-list names", async () => {
  // Rule 3 of slice S5: a method the UI can call must be classified by the core (read/write) and be
  // in a backend's method list. The operator's narrower allow-list is asserted in operator.test.ts.
  const { classify } = await import("../src/lib/protocol/hv.ts");
  const writes = ["workspace.rename", "workspace.move", "workspace.close", "tab.rename", "tab.move", "tab.close", "pane.move", "pane.swap", "pane.zoom", "pane.rename", "layout.set_split_ratio", "worktree.create", "worktree.open"];
  for (const method of writes) assert.equal(classify("tui", method), "write", method);
  for (const method of ["worktree.list", "pane.layout", "layout.export"]) assert.equal(classify("tui", method), "read", method);
  // herdr-core has no workspace/tab/layout surface at all: the same names are unknown there.
  for (const method of writes) assert.equal(classify("hc", method), "unknown", method);
});
