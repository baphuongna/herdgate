import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";

const ROOT = join(import.meta.dirname, "..");
const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
const MANIFESTS = ["plugin/herdr-plugin.toml", "plugin/mirror/herdr-plugin.toml", "plugin/agents/herdr-plugin.toml"];
const RELATIVE = /(?:\bfrom|\bimport)\s*\(?\s*["'](\.[^"']+)["']/g;
const RUNTIME_URL = /new URL\(\s*["'](\.[^"']+)["']\s*,\s*import\.meta\.url\s*\)/g;

// The plugin manifests ship inside the package and Herdr shows their version in its plugin list:
// each says what the package says (they said 0.13.3 while the package was 0.21.0).
test("the plugin manifests carry the package's version", () => {
  execFileSync(process.execPath, [join(ROOT, "scripts/sync-plugin-versions.mjs"), "--check"], { encoding: "utf8" });
  const line = new RegExp(`^version = "${pkg.version.replace(/\./g, "\\.")}"$`, "m");
  for (const file of MANIFESTS) assert.match(readFileSync(join(ROOT, file), "utf8"), line, file);
});

// An install runs no TypeScript (ADR 0005): the package ships what is compiled — the cloud, the
// standalone host, Herdview v2's server — and neither the sources nor the configs that compile them.
test("npm files list ships no TypeScript and names the three compiled runtimes", () => {
  const files: string[] = pkg.files;
  assert.deepEqual(files.filter((p) => !p.startsWith("!") && /\.ts$|tsconfig/.test(p)), [], "TypeScript or a tsconfig in files");
  for (const runtime of ["dist/cloud-runtime/**/*.js", "dist/host-runtime/**/*.js", "dist/view-v2/**/*.js"]) {
    assert.ok(files.includes(runtime), `${runtime} is in files`);
  }
});

// The standalone host, compiled: both entries are built, and every relative specifier in the output lands
// on a file — inside the output for what TypeScript compiled, in the shipped tree for the rest
// (src/host/ssh.ts reaches plugin/server/ssh.mjs: the one SSH policy the plugin also uses).
test("build:host: the compiled host's relative imports all resolve", { timeout: 60_000 }, () => {
  const out = mkdtempSync(join(tmpdir(), "herdgate-build-host-"));
  try {
    execFileSync(process.execPath, [join(ROOT, "scripts/build-host.mjs"), "--outDir", out], { encoding: "utf8" });
    for (const entry of ["src/host/main.js", "src/host/mobile-tui.js", "src/protocol/envelope.js"]) {
      assert.ok(existsSync(join(out, entry)), `${entry} is built`);
    }
    assert.ok(!existsSync(join(out, "src/cloud")), "the cloud is not built into the host: it has its own runtime");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else files.push(path);
      }
    };
    walk(out);
    const js = files.filter((f) => f.endsWith(".js"));
    assert.equal(js.length, 11, "the host, the agent SDK and the wire contract, as plain JS");
    const unresolved: string[] = [];
    let outside = 0;
    for (const file of js) {
      for (const m of readFileSync(file, "utf8").matchAll(RELATIVE)) {
        const target = resolve(dirname(file), m[1]);
        if (!target.startsWith(out)) outside++;
        if (!existsSync(target)) unresolved.push(`${file.slice(out.length)} -> ${m[1]}`);
      }
    }
    assert.deepEqual(unresolved, [], "a relative import that would not resolve in an install");
    assert.equal(outside, 2, "the two specifiers that leave src/ reach the plugin's ssh.mjs");
    // The compiled mobile publisher reads its TUI Core adapter through `new URL(..., import.meta.url)`: that file
    // URL is re-pointed for the output's depth too, so it lands on the shim the package ships (`src/host/*.mjs`).
    const shim = join(ROOT, "src", "host", "mobile-tui-core.mjs");
    const badUrls: string[] = [];
    let urlsOutside = 0;
    for (const file of js) {
      for (const m of readFileSync(file, "utf8").matchAll(RUNTIME_URL)) {
        const target = resolve(dirname(file), m[1]);
        if (!existsSync(target) || realpathSync(target) !== realpathSync(shim)) badUrls.push(`${file.slice(out.length)} -> ${m[1]}`);
        if (!target.startsWith(out)) urlsOutside++;
      }
    }
    assert.deepEqual(badUrls, [], "a runtime file URL that would not reach the shipped TUI Core adapter");
    assert.equal(urlsOutside, 1, "the one runtime file URL that leaves the compiled output reaches src/host/mobile-tui-core.mjs");
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
