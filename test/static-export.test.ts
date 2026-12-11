/**
 * O7: the Gateway's static handler serving a static export (herdview_v2 `out-next/`).
 *
 *   - pretty URLs: `/insights` → `insights.html`, `/` → `index.html`, `/machines/<id>` → `machines/_.html`;
 *   - the new candidates never open traversal or dotfiles;
 *   - each HTML document gets its own inline-script sha256 hashes in `script-src` (from `csp-hashes.json`
 *     when the root has one, else from the document), and nothing else in the policy moves;
 *   - a root without inline scripts and without a record (the v1 PWA) gets exactly the old CSP.
 */

import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { tmpdir } from "node:os";
import { resolveStatic, CSP, cspFor, inlineScriptHashes, HASH_RECORD } from "../src/cloud/static.ts";

const sha = (body: string): string => `'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`;
const INDEX_SCRIPT = "self.__boot=1";
const INSIGHTS_SCRIPT = "self.__insights=2";
const MACHINE_SCRIPT = "self.__machine=3";

/** A miniature export: documents with inline scripts, a chunk, a dotfile, and an outside secret. */
function withExport(fn: (dir: string) => void, record?: Record<string, string[]> | string): void {
  const dir = mkdtempSync(join(tmpdir(), "herdgate-export-"));
  try {
    writeFileSync(join(dir, "index.html"), `<!doctype html><script src="/_next/a.js"></script><script>${INDEX_SCRIPT}</script>`);
    writeFileSync(join(dir, "insights.html"), `<!doctype html><script>${INSIGHTS_SCRIPT}</script><script></script>`);
    writeFileSync(join(dir, "agents.html"), "<!doctype html><title>no inline</title>");
    mkdirSync(join(dir, "machines"));
    writeFileSync(join(dir, "machines", "_.html"), `<!doctype html><script>${MACHINE_SCRIPT}</script>`);
    mkdirSync(join(dir, "_next"));
    writeFileSync(join(dir, "_next", "a.js"), "export {};\n");
    writeFileSync(join(dir, ".secret.html"), "nope");
    if (record !== undefined) writeFileSync(join(dir, HASH_RECORD), typeof record === "string" ? record : JSON.stringify(record));
    fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const file = (dir: string, path: string): string | undefined => {
  const hit = resolveStatic(dir, path, { root: dir });
  return hit ? relative(dir, hit.filePath!).split("\\").join("/") : undefined;
};
const csp = (dir: string, path: string): string => resolveStatic(dir, path, { root: dir })!.headers["content-security-policy"];
/** An export document's policy: its own script hashes, and inline styles (elements and attributes) allowed. */
const DOC = (hashes: string[] = []): string => cspFor(hashes, { styleAttributes: true });
const DOC_BASE = DOC();
/** Scripts and the base `style-src` stay strict: only `style-src-elem` / `style-src-attr` may say unsafe-inline. */
const strict = (policy: string): boolean => !/(script-src|style-src|default-src|img-src|connect-src)\s[^;]*unsafe-inline/.test(policy) && !/unsafe-eval|\*/.test(policy)
  && /img-src 'self' data:;/.test(policy) && /default-src 'self';/.test(policy);

test("static export: extensionless paths map to <path>.html, / to index.html", () => {
  withExport((dir) => {
    assert.equal(file(dir, "/"), "index.html");
    assert.equal(file(dir, "/insights"), "insights.html");
    assert.equal(file(dir, "/insights?tab=cost"), "insights.html", "the query is ignored");
    assert.equal(file(dir, "/insights/"), "insights.html", "a trailing slash is the same route");
    assert.equal(file(dir, "/insights.html"), "insights.html", "the real file name still works");
    assert.equal(file(dir, "/_next/a.js"), "_next/a.js", "assets are served as before");
    assert.equal(resolveStatic(dir, "/insights", { root: dir })!.headers["content-type"], "text/html; charset=utf-8");
    assert.equal(file(dir, "/missing"), undefined, "no file, no fallback to index");
    assert.equal(file(dir, "/_next/a"), undefined, "only .html is tried, never another extension");
  });
});

test("static export: /machines/<id> maps to machines/_.html, and only that shape", () => {
  withExport((dir) => {
    assert.equal(file(dir, "/machines/abc"), "machines/_.html");
    assert.equal(file(dir, "/machines/host-01%20b"), "machines/_.html", "an encoded id");
    assert.equal(file(dir, "/machines/_"), "machines/_.html");
    assert.equal(file(dir, "/machines/abc/deeper"), undefined, "one id segment only");
    assert.equal(file(dir, "/machines"), undefined, "no machines.html in this export");
    assert.equal(file(dir, "/other/abc"), undefined, "the mapping is for /machines only");
  });
});

test("static export: pretty URLs only for an export root (holding _next/), or when asked", () => {
  withExport((dir) => {
    rmSync(join(dir, "_next"), { recursive: true });
    assert.equal(file(dir, "/insights"), undefined, "a hand-written root keeps 'no file: a 404'");
    assert.equal(file(dir, "/machines/abc"), undefined);
    assert.equal(resolveStatic(dir, "/insights", { root: dir, pretty: true })?.filePath, join(dir, "insights.html"), "explicitly on");
  });
  withExport((dir) => {
    assert.equal(resolveStatic(dir, "/insights", { root: dir, pretty: false }), null, "explicitly off");
  });
});

test("static export: the new candidates refuse traversal, dotfiles and encoded escapes", () => {
  withExport((dir) => {
    const outside = mkdtempSync(join(tmpdir(), "herdgate-export-outside-"));
    writeFileSync(join(outside, "secret.html"), "nope");
    try {
      const out = relative(dir, outside).split("\\").join("/");
      for (const attempt of [
        `/../${out}/secret`,
        `/%2e%2e/${out}/secret`,
        `/..%2f${out}%2fsecret`,
        "/machines/..",
        "/machines/%2e%2e",
        "/machines/../../etc/passwd",
        "/machines/.secret",
        "/.secret",
        "/%2esecret",
        "/insights%00",
        "/machines/abc%00",
      ]) {
        assert.equal(resolveStatic(dir, attempt, { root: dir }), null, `refused: ${attempt}`);
      }
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });
});

test("static export: each document's CSP carries its own inline-script hashes, computed when there is no record", () => {
  withExport((dir) => {
    assert.equal(csp(dir, "/"), DOC([sha(INDEX_SCRIPT)]));
    assert.equal(csp(dir, "/insights"), DOC([sha(INSIGHTS_SCRIPT)]), "the empty inline script adds nothing");
    assert.equal(csp(dir, "/machines/abc"), DOC([sha(MACHINE_SCRIPT)]));
    assert.equal(csp(dir, "/agents"), DOC_BASE, "no inline script: the base document policy");
    assert.equal(csp(dir, "/_next/a.js"), CSP, "non-HTML files carry the base policy");
    for (const path of ["/", "/insights", "/machines/abc"]) {
      const policy = csp(dir, path);
      assert.ok(strict(policy), `${path}: scripts and the base style-src never loosened: ${policy}`);
      assert.match(policy, /style-src 'self'; style-src-elem 'self' 'unsafe-inline'; style-src-attr 'unsafe-inline';/, `${path}: inline styles, not scripts`);
      assert.match(policy, /manifest-src 'self'/, `${path}: manifest-src kept`);
      assert.ok(!csp(dir, "/").includes(sha(INSIGHTS_SCRIPT)), "a document never gets another document's hash");
    }
  });
});

test("static export: a csp-hashes.json record is read instead of hashing at request time", () => {
  const recorded = sha("recorded-for-index");
  withExport(
    (dir) => {
      assert.equal(csp(dir, "/"), DOC([recorded]), "the record wins over the document's content");
      assert.equal(csp(dir, "/machines/zzz"), DOC([sha(MACHINE_SCRIPT)]), "keyed by route /machines/_");
      assert.equal(csp(dir, "/insights"), DOC_BASE, "a route missing from the record gets the bare policy, not computed hashes");
    },
    { "/": [recorded], "/machines/_": [sha(MACHINE_SCRIPT)] },
  );
});

test("static export: a record can never loosen the policy", () => {
  withExport(
    (dir) => {
      const policy = csp(dir, "/");
      assert.equal(policy, DOC_BASE, "non-hash sources are dropped");
      assert.ok(strict(policy) && !/evil/.test(policy));
    },
    { "/": ["'unsafe-inline'", "*", "https://evil.example", "'sha256-short'", "'sha256-x' 'unsafe-inline'"] },
  );
  withExport((dir) => assert.equal(csp(dir, "/"), DOC_BASE, "a malformed record fails closed"), "{ not json");
  withExport((dir) => assert.equal(csp(dir, "/"), DOC_BASE, "a wrongly shaped record fails closed"), JSON.stringify({ "/": "x" }));
});

test("static export: inlineScriptHashes matches the browser's model", () => {
  assert.deepEqual(inlineScriptHashes(`<script>a</script><script type="module">a</script><script src="/x.js">b</script>`), [sha("a")]);
  assert.deepEqual(inlineScriptHashes("<p>no scripts</p>"), []);
  assert.equal(cspFor([]), CSP);
  assert.equal(cspFor([], { styleAttributes: true }), CSP.replace("style-src 'self';", "style-src 'self'; style-src-elem 'self' 'unsafe-inline'; style-src-attr 'unsafe-inline';"));
});

test("static: the v1 PWA (src/web) and a root with no inline scripts keep exactly the old CSP", () => {
  const web = new URL("../src/web/", import.meta.url).pathname;
  for (const name of readdirSync(web).filter((n) => n.endsWith(".html"))) {
    assert.deepEqual(inlineScriptHashes(readFileSync(join(web, name), "utf8")), [], `${name} has no inline script`);
    const hit = resolveStatic(web, `/${name}`, { root: web })!;
    assert.equal(hit.headers["content-security-policy"], CSP, `${name}: unchanged CSP`);
  }
  assert.equal(resolveStatic(web, "/", { root: web })!.headers["content-security-policy"], CSP);
  assert.equal(resolveStatic(web, "/admin", { root: web, aliases: { "/admin": "/admin.html" } })!.headers["content-security-policy"], CSP);
  assert.equal(resolveStatic(web, "/machines/abc", { root: web }), null, "no machines/_.html in v1: still a 404");
  assert.equal(resolveStatic(web, "/admin", { root: web }), null, "no alias, no file: still a 404 (no pretty URLs in v1)");
  assert.ok(statSync(web).isDirectory());
});
