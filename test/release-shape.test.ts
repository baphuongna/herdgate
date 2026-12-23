import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, dirname, matchesGlob, relative, resolve } from "node:path";
import test from "node:test";

const ROOT = join(import.meta.dirname, "..");
const PLUGIN = join(ROOT, "plugin", "server");
const WEB = join(ROOT, "src", "web");
const ASSET = /\.(html|js|css|webmanifest|svg|png)$/;

// Shipped code must be self-contained: nothing under plugin/server may import
// from outside the shipped tree (experiments/, docs/, test/). The npm "files"
// list ships plugin/** and src/** — an import escaping them breaks every
// install from npm (the 0.9.39 laptop rollback: pi-wake imported
// experiments/pi-spawn/registry.mjs and the publisher crashed at load).
test("plugin/server modules never import from outside the shipped tree", () => {
  const offenders: string[] = [];
  for (const f of readdirSync(PLUGIN).filter((n) => n.endsWith(".mjs"))) {
    const src = readFileSync(join(PLUGIN, f), "utf8");
    for (const m of src.matchAll(/from\s+["'](\.[^"']+)["']/g)) {
      const spec = m[1];
      // plugin/server may reach sibling files and nothing else (src/host is
      // bundled into the release separately by build scripts).
      const depth = spec.split("/").filter((p) => p === "..").length;
      if (depth >= 2) offenders.push(`${f}: ${spec}`);
    }
  }
  assert.deepEqual(offenders, [], "imports escaping plugin/ break the npm install");
});

// The gate serves the PWA and /admin from src/web beside its entry point, on every
// install from npm. `files` is a whitelist, so a page listed nowhere is a 404
// on npm installs while the repo tests stay green (caught before the 0.14.0
// publish: admin.js/.css shipped through the *.js/*.css globs, admin.html did
// not). The tarball listing is the source of truth, not a regex over `files`.
// Versioned install bundles (herdgate-win-*.zip, *.tgz) sit beside the sources
// and are dropped on purpose via src/web/.npmignore — they are not assets.
// The package now carries the database engine for six platforms (about 145 MiB): npm builds the
// tarball to list it, which takes well over a minute on a laptop.
test("npm tarball ships every asset under src/web, the admin page included", { timeout: 300_000 }, () => {
  const out = execFileSync("npm", ["pack", "--dry-run", "--ignore-scripts", "--json"], {
    cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 280_000,
  });
  const packed = new Set((JSON.parse(out)[0].files as { path: string }[]).map((f) => f.path));
  const { files } = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { files: string[] };
  const npmDefaults = new Set(["package.json", "README.md", "LICENSE"]);
  assert.deepEqual([...packed].filter(p => !npmDefaults.has(p) && !files.some(glob => matchesGlob(p, glob.replace(/^\.\//, "")))), [], "unexpected tarball paths");
  assert.deepEqual([...packed].filter(p => /^herdview\//.test(p)), [], "Herdview v1 left the package (2026-12-20)");
  // npm-pack-boot runs this check after building its real tarball, so a clean checkout
  // need not build twice and parallel test workers never race to write dist/.
  if (process.env.HG_TEST_BUILT_PACKLIST) {
    const actual: string[] = JSON.parse(readFileSync(process.env.HG_TEST_BUILT_PACKLIST, "utf8"));
    assert.deepEqual([...packed].sort(), actual.sort(), "dry-run packlist matches the real tarball");
    for (const name of ["cloud/main.js", "protocol/envelope.js"]) {
      assert.ok(packed.has(`dist/cloud-runtime/${name}`), `dist/cloud-runtime/${name} must ship in the built tarball`);
    }
    // What `herdgate view` serves from an install (prepack's build:view): the server as plain JS, and the pages with
    // the files its start refuses to run without — herdview_v2/.npmignore keeps out-pkg/ in the package although
    // herdview_v2/.gitignore keeps it out of git, csp-hashes.json in it.
    for (const name of ["herdview_v2/server/main.js", "herdview_v2/server/operator-main.js", "herdview_v2/server/served-app.js", "herdview_v2/server/static-app.js", "src/cloud/static.js"]) {
      assert.ok(packed.has(`dist/view-v2/${name}`), `dist/view-v2/${name} must ship in the built tarball`);
    }
    for (const name of ["index.html", "csp-hashes.json", "_not-found.html", "shell.json", "sw.js", "lang-boot.js", "machines/_.html", "manifest.webmanifest"]) {
      assert.ok(packed.has(`herdview_v2/out-pkg/${name}`), `herdview_v2/out-pkg/${name} must ship in the built tarball`);
    }
    assert.deepEqual([...packed].filter((p) => /^herdview_v2\/(?!out-pkg\/)/.test(p)), [], "of herdview_v2, only the static build is shipped: no source, no .next");
  }
  const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name.startsWith(".")) return [];
    const abs = join(dir, e.name);
    return e.isDirectory() ? walk(abs) : e.isFile() ? [abs] : [];
  });
  const missing = walk(WEB)
    .filter((p) => ASSET.test(p))
    .map((p) => `src/web/${relative(WEB, p)}`)
    .filter((p) => !packed.has(p));
  assert.deepEqual(missing, [], "assets under src/web that the npm tarball would drop");
  for (const p of ["src/web/index.html", "src/web/admin.html", "src/web/admin.js", "src/web/sw.js", "src/web/icons/icon-192.png"]) {
    assert.ok(packed.has(p), `${p} must be in the npm tarball`);
  }
});

test("npm files list names neither Herdview v1 nor its view runtime", () => {
  const { files } = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  assert.deepEqual(files.filter((p: string) => /^(herdview\/|dist\/view-runtime\/)/.test(p)), []);
});

// And the npm file list must cover everything plugin/server needs transitively.
test("npm files list covers plugin/server", () => {
  const pkg = JSON.parse(readFileSync(join(import.meta.dirname, "..", "package.json"), "utf8"));
  const shipped = pkg.files.join("\n");
  assert.match(shipped, /plugin\/server\/\*\.mjs/);
});

// The mirror plugin ships its own manifest and server — same self-containment
// rule, same coverage check. Nothing under plugin/mirror reaches outside.
test("plugin/mirror is self-contained and shipped", () => {
  const pkg = JSON.parse(readFileSync(join(import.meta.dirname, "..", "package.json"), "utf8"));
  assert.match(pkg.files.join("\n"), /plugin\/mirror\/herdr-plugin\.toml/);
  assert.match(pkg.files.join("\n"), /plugin\/mirror\/server\/\*\.mjs/);
  const mirrorDir = join(import.meta.dirname, "..", "plugin", "mirror", "server");
  for (const f of readdirSync(mirrorDir).filter((n) => n.endsWith(".mjs"))) {
    const src = readFileSync(join(mirrorDir, f), "utf8");
    for (const m of src.matchAll(/from "(\.[^"]+)"/g)) {
      const target = join(mirrorDir, m[1]);
      assert.ok(existsSync(target), `plugin/mirror/server/${f} imports ${m[1]} — must be a shipped sibling`);
    }
    assert.ok(!/from "(\.\.\/){2,}/.test(src), `plugin/mirror/server/${f} must not reach outside plugin/mirror`);
  }
});
