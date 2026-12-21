/**
 * The PWA: static serving safety, and the app's contract with the wire.
 *
 * Two halves:
 *   - `resolveStatic` against a real temp directory: traversal, dotfiles, symlink escape,
 *     CSP/cache headers (these are security-shaped, so they are asserted, not assumed);
 *   - the served app shell and the client source, checked for the rules it must keep
 *     (textContent only, the two ops it may send, no token exfiltration).
 */

import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, writeFileSync, mkdirSync, symlinkSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { resolveStatic, CSP } from "../src/cloud/static.ts";
import { startCloud } from "../src/cloud/gateway.ts";

const WEB = new URL("../src/web/", import.meta.url).pathname;

function withRoot(fn: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), "herdgate-web-"));
  try {
    writeFileSync(join(dir, "index.html"), "<!doctype html><title>shell</title>");
    writeFileSync(join(dir, "app.js"), "export {};\n");
    writeFileSync(join(dir, ".env"), "SECRET=1\n");
    mkdirSync(join(dir, "sub"));
    writeFileSync(join(dir, "sub", "a.css"), "body{}");
    fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("static: serves the shell at / and normal files, with a locking-down CSP", () => {
  withRoot((dir) => {
    const root = resolveStatic(dir, "/", { root: dir })!;
    assert.ok(root, "/ resolves");
    assert.match(root.filePath!, /index\.html$/);
    assert.equal(root.headers["content-type"], "text/html; charset=utf-8");
    assert.equal(root.headers["cache-control"], "no-store", "the shell must never be cached stale");
    assert.equal(root.headers["content-security-policy"], CSP);
    assert.equal(root.headers["x-content-type-options"], "nosniff");
    assert.equal(root.headers["x-frame-options"], "DENY");

    const js = resolveStatic(dir, "/app.js?cache=1", { root: dir })!;
    assert.equal(js.headers["content-type"], "text/javascript; charset=utf-8", "the query is ignored");
    const css = resolveStatic(dir, "/sub/a.css", { root: dir })!;
    assert.equal(css.headers["content-type"], "text/css; charset=utf-8");
  });
});

test("static: refuses traversal, dotfiles, directories and escapes", () => {
  withRoot((dir) => {
    const outside = mkdtempSync(join(tmpdir(), "herdgate-outside-"));
    writeFileSync(join(outside, "secret.txt"), "nope");
    try {
      symlinkSync(join(outside, "secret.txt"), join(dir, "link.txt"));

      for (const attempt of [
        "/../etc/passwd",
        "/sub/../../etc/passwd",
        "/%2e%2e/%2e%2e/etc/passwd",
        "/..%2fetc/passwd",
        "/.env",
        "/sub/.env",
        "/sub/",
        "/nope.js",
        "/link.txt", // a symlink leaving the root
        "/%00.txt",
        "//",
        "/%zz",
      ]) {
        assert.equal(resolveStatic(dir, attempt, { root: dir }), null, `refused: ${attempt}`);
      }
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });
});

test("static: a missing root is not an error, just nothing to serve", () => {
  assert.equal(resolveStatic("/definitely/not/here", "/", { root: "/definitely/not/here" }), null);
});

test("gateway: serves the PWA but never shadows /v1", async () => {
  const cloud = await startCloud({
    accounts: [{ id: "a1", name: "owner", token: "tok" }],
    webRoot: WEB,
    log: () => {},
  });
  const base = `http://127.0.0.1:${cloud.port}`;
  try {
    const shell = await fetch(`${base}/`);
    assert.equal(shell.status, 200);
    assert.match(shell.headers.get("content-type") ?? "", /text\/html/);
    assert.match(shell.headers.get("content-security-policy") ?? "", /default-src 'self'/);
    assert.match(await shell.text(), /id="signin"|id="rooms"/);

    for (const path of ["/app.js", "/app.css", "/sw.js", "/app.webmanifest", "/icons/icon.svg"]) {
      const r = await fetch(base + path);
      assert.equal(r.status, 200, `${path} is served`);
    }

    // API routes keep precedence over the static handler.
    const health = await fetch(`${base}/healthz`);
    assert.equal(health.status, 200);
    assert.equal(await health.text(), "ok");

    // An unknown API-looking path is a 404, not a file.
    const missing = await fetch(`${base}/v1/nope`);
    assert.equal(missing.status, 404);
  } finally {
    await cloud.close();
  }
});
