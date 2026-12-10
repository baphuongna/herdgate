// O9: scripts/postbuild-csp-hashes.mjs — the sha256 of every inline script of every prerendered document.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { collectHashes, routeOf, writeCspHashes } from "../scripts/postbuild-csp-hashes.mjs";

const sha = (body: string): string => `'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`;

const FIXTURE = [
  "<!DOCTYPE html><html><head>",
  '<script src="/lang-boot.js"></script>',
  "<script>self.__next_f=self.__next_f||[]</script>",
  '<script>self.__next_f.push([1,"a"])</script>',
  "<script>self.__next_f.push([1,\"a\"])</script>", // a repeat: one hash
  "<script></script>", // empty: no hash
  "</head><body></body></html>",
].join("\n");

function appDirWith(t: TestContext, files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "hv2-csp-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [name, html] of Object.entries(files)) {
    mkdirSync(join(root, name, ".."), { recursive: true });
    writeFileSync(join(root, name), html);
  }
  return root;
}

test("a fixture document hashes each distinct inline script once, in order, and skips src and empty scripts", (t) => {
  const dir = appDirWith(t, { "index.html": FIXTURE });
  assert.deepEqual(collectHashes(dir), { "/": [sha("self.__next_f=self.__next_f||[]"), sha('self.__next_f.push([1,"a"])')] });
});

test("routes come from file paths: index.html is /, a folder's index is the folder, a file is its name", () => {
  assert.equal(routeOf("/app", "/app/index.html"), "/");
  assert.equal(routeOf("/app", "/app/agents.html"), "/agents");
  assert.equal(routeOf("/app", "/app/machines/_.html"), "/machines/_");
  assert.equal(routeOf("/app", "/app/w/index.html"), "/w");
});

test("_not-found keeps its entry (every unknown path is answered with that document); _global-error gets none; no pages is an error", (t) => {
  const dir = appDirWith(t, { "index.html": FIXTURE, "_not-found.html": FIXTURE, "_global-error.html": FIXTURE });
  assert.deepEqual(Object.keys(collectHashes(dir)).sort(), ["/", "/_not-found"]);
  assert.throws(() => collectHashes(appDirWith(t, { "_global-error.html": FIXTURE })), /no prerendered HTML/);
});

test("writeCspHashes writes one JSON file the handler can read back", (t) => {
  const dir = appDirWith(t, { "index.html": FIXTURE, "agents.html": "<script>x=1</script>" });
  const out = join(dir, "csp-hashes.json");
  writeCspHashes({ appDir: dir, outFile: out });
  assert.deepEqual(JSON.parse(readFileSync(out, "utf8")), { "/": collectHashes(dir)["/"], "/agents": [sha("x=1")] });
});
