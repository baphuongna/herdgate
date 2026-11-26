import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileManifest } from "./vendor-manifest.mjs";

const prefix = "frontend/ovis/";
const ignored = ["UPSTREAM.md", "SOURCE-MANIFEST.txt", "dist", "node_modules"];
const lines = (text) => text === "" ? [] : text.replace(/\n$/, "").split("\n");

function optional(read, fallback) {
  try { return read(); } catch (error) { if (error.code === "ENOENT") return fallback; throw error; }
}

function parseManifest(text) {
  const files = new Map();
  for (const line of lines(text)) {
    const match = /^([a-f0-9]{64})  (.+)$/.exec(line);
    assert.ok(match, "Invalid source manifest line");
    assert.ok(!files.has(match[2]), `Duplicate manifest path: ${match[2]}`);
    files.set(match[2], match[1]);
  }
  return files;
}

// Git paths in patches are relative to the Herdgate repo. Limit reverse apply to
// that subtree in a disposable tree, never the checked-out vendor sources.
export function verifyVendor(frontend) {
  frontend = resolve(frontend);
  const image = join(frontend, "ovis");
  const upstream = readFileSync(join(image, "UPSTREAM.md"), "utf8");
  const patchesDir = join(frontend, "patches");
  const patches = optional(() => readdirSync(patchesDir).filter((p) => p.endsWith(".patch")).sort(), []);
  for (const patch of patches) assert.match(patch, /^[0-9]{4}-[\w.-]+\.patch$/);
  const expectedLine = `- Herdgate patches: ${patches.length ? patches.map((p) => `\`frontend/patches/${p}\``).join(", ") : "none."}`;
  assert.deepEqual(lines(upstream).filter((line) => line.startsWith("- Herdgate patches:")), [expectedLine], "Declare the patch series in UPSTREAM.md");

  const pristineText = readFileSync(join(image, "SOURCE-MANIFEST.txt"), "utf8");
  const actualText = fileManifest(image, ignored);
  const pristine = parseManifest(pristineText);
  const actual = parseManifest(actualText);
  const declared = lines(optional(() => readFileSync(join(frontend, "PATCHED-FILES.txt"), "utf8"), ""));
  const delta = [...new Set([...pristine.keys(), ...actual.keys()])].filter((p) => pristine.get(p) !== actual.get(p));
  assert.deepEqual(delta.sort(), [...declared].sort(), "Vendor path/hash delta differs from PATCHED-FILES.txt");
  if (!delta.length && !patches.length) {
    assert.equal(pristineText, actualText, "Expected a pristine, byte-sorted SOURCE-MANIFEST.txt");
    return [...actual.keys()];
  }
  assert.ok(delta.length && patches.length, "Declare both patched paths and patch files");

  const scratch = mkdtempSync(join(tmpdir(), "hg-vendor-patches-"));
  try {
    function apply(args, patch) {
      return execFileSync("git", ["apply", ...args, join(patchesDir, patch)], {
        cwd: scratch, env: { PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null" }, encoding: "utf8",
      });
    }
    const touched = new Set();
    for (const patch of patches) {
      for (const entry of apply(["--numstat", "-z"], patch).split("\0").filter(Boolean)) {
        const match = /^[\d-]+\t[\d-]+\t(frontend\/ovis\/.+)$/.exec(entry);
        assert.ok(match, `Patch must use repository-relative vendor paths, without renames: ${patch}`);
        const path = match[1].slice(prefix.length);
        assert.ok(declared.includes(path), `Patch touches an undeclared path: ${path}`);
        touched.add(path);
      }
    }
    assert.deepEqual([...touched].sort(), delta, "Patch series does not cover exactly the declared vendor delta");
    const scratchImage = join(scratch, prefix);
    mkdirSync(scratchImage, { recursive: true });
    for (const path of delta) {
      if (!actual.has(path)) continue;
      const dest = join(scratchImage, path);
      mkdirSync(dirname(dest), { recursive: true });
      copyFileSync(join(image, path), dest);
    }
    for (const patch of patches.toReversed()) apply(["--reverse", "--whitespace=nowarn"], patch);
    const restored = fileManifest(scratchImage);
    const expected = pristineText.split("\n").filter((line) => touched.has(line.slice(66))).map((line) => `${line}\n`).join("");
    assert.equal(restored, expected, "Reversing the patch series did not recover pristine source hashes");
    // A patched path may differ from SOURCE-MANIFEST.txt only when re-applying the series to the pinned
    // bytes reproduces the working tree exactly. The reversal above has just recovered those pinned bytes,
    // so apply the series forward, the way UPSTREAM.md tells a re-importer to, and compare byte hashes.
    for (const patch of patches) apply(["--whitespace=nowarn"], patch);
    const reapplied = fileManifest(scratchImage);
    for (const path of touched) {
      const line = reapplied.split("\n").find((one) => one.slice(66) === path);
      assert.ok(line, `The patch series did not reproduce ${path}`);
      assert.equal(line.slice(0, 64), actual.get(path), `The patch series did not reproduce the patched bytes of ${path}`);
    }
    return [...actual.keys()];
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
