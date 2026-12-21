// server/compress-cache.ts: one file compressed once per encoding, remembered by path, mtime and size, concurrent
// first asks sharing one promise, and an LRU byte cap. The compressor is injected so these tests can count calls
// and hold a slow one open without touching zlib.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { CompressCache, chooseEncoding, type Compressor } from "../server/compress-cache.ts";

function tempFile(t: TestContext, name: string, body: string): string {
  const dir = mkdtempSync(join(tmpdir(), "hv-compress-"));
  const file = join(dir, name);
  writeFileSync(file, body);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return file;
}

/** Set both mtimes to a fixed second, so the test can change only the mtime. */
function setMtime(file: string, second: number): void {
  const time = new Date(Date.UTC(2020, 0, 1, 0, 0, second));
  utimesSync(file, time, time);
}

test("the compressor runs once for two asks of one file, and again when the file's mtime changes", async (t) => {
  const file = tempFile(t, "a.js", "first version");
  setMtime(file, 1);
  let calls = 0;
  const compress: Compressor = async (data, encoding) => {
    calls++;
    return Buffer.from(`${encoding}:${data.toString()}`);
  };
  const cache = new CompressCache({ compress });
  const first = await cache.compressFile(file, "br");
  assert.equal(first?.encoding, "br");
  assert.equal(first?.body.toString(), "br:first version");
  const second = await cache.compressFile(file, "br");
  assert.equal(second?.body.toString(), "br:first version");
  assert.equal(calls, 1, "the second ask is served from the cache");
  const gzip = await cache.compressFile(file, "gzip");
  assert.equal(gzip?.body.toString(), "gzip:first version");
  assert.equal(calls, 2, "each encoding has its own key");

  writeFileSync(file, "second versio"); // same size as the first version, only the mtime changes
  setMtime(file, 2);
  const changed = await cache.compressFile(file, "br");
  assert.equal(changed?.body.toString(), "br:second versio");
  assert.equal(calls, 3, "a changed mtime compresses again");
});

test("two concurrent first asks share one compression promise", async (t) => {
  const file = tempFile(t, "b.js", "concurrent body");
  let calls = 0;
  const compress: Compressor = (data, encoding) => {
    calls++;
    return new Promise((resolve) => {
      setTimeout(() => resolve(Buffer.from(`${encoding}:${data.toString()}`)), 25);
    });
  };
  const cache = new CompressCache({ compress });
  const [a, b] = await Promise.all([cache.compressFile(file, "gzip"), cache.compressFile(file, "gzip")]);
  assert.equal(calls, 1, "one call, shared by both asks");
  assert.equal(a?.body.toString(), "gzip:concurrent body");
  assert.equal(b?.body.toString(), "gzip:concurrent body");
});

test("the cache stays under its byte cap and evicts the least recently used entry", async (t) => {
  const files = ["a.js", "b.js", "c.js"].map((name) => tempFile(t, name, name));
  const calls = new Map<string, number>();
  const compress: Compressor = async (data) => {
    const name = data.toString();
    calls.set(name, (calls.get(name) ?? 0) + 1);
    return Buffer.alloc(60, name.charCodeAt(0));
  };
  const cache = new CompressCache({ compress, maxBytes: 120 });
  await cache.compressFile(files[0], "br"); // a
  await cache.compressFile(files[1], "br"); // b; a is now the least recently used
  assert.equal(cache.totalBytes, 120);
  await cache.compressFile(files[0], "br"); // touch a: b becomes the least recently used
  await cache.compressFile(files[2], "br"); // c: evicts b
  assert.equal(cache.totalBytes, 120, "the total stays under the 120-byte cap");
  await cache.compressFile(files[0], "br"); // still cached
  assert.equal(calls.get("a.js"), 1, "a was the most recently used and survived");
  await cache.compressFile(files[1], "br"); // evicted, compressed again
  assert.equal(calls.get("b.js"), 2, "b was the least recently used and was evicted");
});

test("a file over the size limit is not compressed and not cached", async (t) => {
  const file = tempFile(t, "big.js", "0123456789");
  let calls = 0;
  const cache = new CompressCache({
    compress: async () => { calls++; return Buffer.from("x"); },
    maxFileBytes: 5,
  });
  assert.equal(await cache.compressFile(file, "br"), null);
  assert.equal(calls, 0);
  assert.equal(cache.totalBytes, 0);
});

test("Accept-Encoding is parsed as a list with q values, not substring-matched", () => {
  assert.equal(chooseEncoding("gzip, br"), "br");
  assert.equal(chooseEncoding("gzip, br;q=0"), "gzip");
  assert.equal(chooseEncoding("br;q=0.0, gzip;q=0"), null);
  assert.equal(chooseEncoding("identity"), null);
  assert.equal(chooseEncoding(undefined), null);
  assert.equal(chooseEncoding("xbr, brx"), null);
  assert.equal(chooseEncoding("BR; q=0.5, gzip"), "br");
});
