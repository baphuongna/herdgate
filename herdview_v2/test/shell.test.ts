// Ticket 11: scripts/postbuild-shell.mjs — the shell list and version the service worker precaches.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { collectShell, linkedFiles, shellVersion, stampWorker, writeShell } from "../scripts/postbuild-shell.mjs";

const DOC = (extra = "") => [
  "<!DOCTYPE html><html><head>",
  '<link rel="preload" href="/_next/static/media/f.woff2" as="font"/>',
  '<link rel="stylesheet" href="/_next/static/chunks/a.css"/>',
  '<script src="/_next/static/chunks/a.js" async=""></script>',
  '<script src="/lang-boot.js"></script>',
  '<link rel="manifest" href="/manifest.webmanifest"/>',
  '<link rel="icon" href="/icon-192.png?v=2" sizes="192x192"/>',
  extra,
  '</head><body><a href="/agents">x</a><script>self.__next_f=[]</script></body></html>',
].join("\n");

function build(t: TestContext, docs: Record<string, string>, files: Record<string, string>): { nextDir: string; publicDir: string } {
  const root = mkdtempSync(join(tmpdir(), "hv2-shell-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (path: string, body: string): void => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, body); };
  for (const [name, html] of Object.entries(docs)) put(join(root, ".next", "server", "app", name), html);
  for (const [path, body] of Object.entries(files)) {
    put(path.startsWith("/_next/static/") ? join(root, ".next", "static", path.slice("/_next/static/".length)) : join(root, "public", path.slice(1)), body);
  }
  return { nextDir: join(root, ".next"), publicDir: join(root, "public") };
}

const FILES = {
  "/_next/static/media/f.woff2": "font", "/_next/static/chunks/a.css": "css", "/_next/static/chunks/a.js": "js",
  "/lang-boot.js": "boot", "/manifest.webmanifest": "{}", "/icon-192.png": "i1", "/offline.html": "off",
  "/icon-512.png": "i2", "/icon-maskable-512.png": "i3", "/sw.js": "// worker",
};

test("linkedFiles reads script and link tags, drops queries, ignores anchors and inline scripts", () => {
  assert.deepEqual(linkedFiles(DOC()), [
    "/_next/static/media/f.woff2", "/_next/static/chunks/a.css", "/_next/static/chunks/a.js", "/lang-boot.js", "/manifest.webmanifest", "/icon-192.png",
  ]);
});

test("the list is the union of the app's route documents, sorted; the design-system and base demos add nothing", (t) => {
  const dirs = build(t, {
    "index.html": DOC(), "agents.html": DOC('<script src="/_next/static/chunks/b.js"></script>'),
    "machines/_.html": DOC(), "base/index.html": DOC('<script src="/_next/static/chunks/demo.js"></script>'),
  }, FILES);
  const shell = collectShell({ appDir: join(dirs.nextDir, "server", "app") });
  assert.deepEqual(shell.documents, ["/", "/agents", "/machines/_"]);
  assert.ok(shell.assets.includes("/_next/static/chunks/b.js"));
  assert.ok(!shell.assets.includes("/_next/static/chunks/demo.js"));
  assert.ok(shell.assets.includes("/offline.html"));
  assert.deepEqual([...shell.assets], [...shell.assets].sort());
});

test("a build with no app document is an error", (t) => {
  const dirs = build(t, { "base/index.html": DOC() }, FILES);
  assert.throws(() => collectShell({ appDir: join(dirs.nextDir, "server", "app") }), /no app document/);
});

test("version: the same files give the same version, in any order", () => {
  const a = shellVersion([["/a.js", "1"], ["/b.js", "2"]]);
  assert.equal(shellVersion([["/b.js", "2"], ["/a.js", "1"]]), a);
  assert.equal(shellVersion([["/a.js", "1"], ["/b.js", "2"]]), a);
  assert.match(a, /^[0-9a-f]{12}$/);
});

test("version: changing ONE BYTE of one listed file changes it; so does a renamed or added or removed file", () => {
  const base = shellVersion([["/a.js", "abc"], ["/b.js", "xyz"]]);
  assert.notEqual(shellVersion([["/a.js", "abd"], ["/b.js", "xyz"]]), base, "one byte");
  assert.notEqual(shellVersion([["/a2.js", "abc"], ["/b.js", "xyz"]]), base, "a name");
  assert.notEqual(shellVersion([["/a.js", "abc"]]), base, "a removed file");
  assert.notEqual(shellVersion([["/a.js", "abc"], ["/b.js", "xyz"], ["/c.js", ""]]), base, "an added file");
});

test("writeShell: touching nothing keeps the version; one byte of an icon changes it; the worker is stamped", (t) => {
  const dirs = build(t, { "index.html": DOC(), "agents.html": DOC() }, FILES);
  const first = writeShell(dirs);
  assert.equal(writeShell(dirs).version, first.version, "rebuilding an identical tree");
  writeFileSync(join(dirs.publicDir, "icon-192.png"), "i1!");
  const second = writeShell(dirs);
  assert.notEqual(second.version, first.version, "an icon that kept its name but not its bytes");
  const sw = readFileSync(join(dirs.nextDir, "shell", "sw.js"), "utf8");
  assert.equal(sw, stampWorker("// worker", second.version));
  assert.match(sw, new RegExp(`/\\* shell ${second.version} \\*/\\n$`));
  assert.deepEqual(JSON.parse(readFileSync(join(dirs.nextDir, "shell", "shell.json"), "utf8")), second);
});

test("writeShell names the file that is listed but missing", (t) => {
  const dirs = build(t, { "index.html": DOC() }, { ...FILES });
  rmSync(join(dirs.publicDir, "lang-boot.js"));
  assert.throws(() => writeShell(dirs), /\/lang-boot\.js is listed but/);
});

const built = existsSync(fileURLToPath(new URL("../.next/shell/shell.json", import.meta.url)));
const skip = built ? false : "no production build with the shell step: run `npm run build`";

test("every path in the built shell.json is served by the built app with a 200, and /sw.js carries the same stamp", { skip }, async () => {
  const { startApp } = await import("./helpers.ts");
  const app = await startApp({ fixture: "fake" });
  try {
    const shell = JSON.parse(readFileSync(fileURLToPath(new URL("../.next/shell/shell.json", import.meta.url)), "utf8")) as { version: string; assets: string[]; documents: string[] };
    assert.ok(shell.assets.length > 5);
    for (const path of [...shell.assets, ...shell.documents]) {
      const reply = await fetch(app.url + path);
      assert.equal(reply.status, 200, path);
      await reply.arrayBuffer();
    }
    const served = await (await fetch(`${app.url}/shell.json`)).json() as { version: string };
    assert.equal(served.version, shell.version, "the server answers /shell.json from the build");
    const worker = await fetch(`${app.url}/sw.js`);
    assert.equal(worker.headers.get("cache-control"), "no-cache", "a cached worker is the bug");
    assert.match(await worker.text(), new RegExp(`/\\* shell ${shell.version} \\*/\\s*$`));
  } finally {
    await app.close();
  }
});
