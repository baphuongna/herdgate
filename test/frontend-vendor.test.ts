import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import test from "node:test";
import { checkImport, fileManifest, gitignoreRenames, listFiles } from "../scripts/frontend/vendor-manifest.mjs";
import { verifyVendor } from "../scripts/frontend/vendor-patches.mjs";

const root = join(import.meta.dirname, "..");
const image = join(root, "frontend/ovis");
const admin = ["SOURCE-MANIFEST.txt", "UPSTREAM.md"];
const generated = ["node_modules", "dist"];
const excluded = ["docs", ".github", "app"];
const read = (path: string) => readFileSync(join(image, path), "utf8");

test("frontend vendor: pristine SHA-256 manifest plus the declared patch series covers every source file", () => {
  assert.deepEqual(verifyVendor(join(root, "frontend")), listFiles(image, [...admin, ...generated]));
});

test("frontend vendor: UPSTREAM.md documents the pin, exclusions, original .gitignore hashes and build baselines", () => {
  for (const path of excluded) assert.equal(lstatSync(join(image, path), { throwIfNoEntry: false }), undefined, path);
  for (const path of ["relay/bun.ts", "site/demo/fixtures/machines.json"]) assert.ok(lstatSync(join(image, path)).isFile(), path);
  const paths = listFiles(image, generated);
  assert.ok(!paths.some((p) => p.split("/").at(-1) === ".gitignore"), "no active upstream .gitignore");
  const renames = gitignoreRenames(image);
  assert.ok(renames.some(({ from }) => from === ".gitignore"));
  const upstreamText = read("UPSTREAM.md");
  const upstream = upstreamText.split("\n");
  const version = (JSON.parse(read("package.json")) as { version: string }).version;
  for (const line of [
    "- Repository: https://github.com/devswha/ovis",
    "- Commit: `fe3058a39947f73fdcca3ef50aaacb55dc5f326b`",
    "- Commit date: `2026-11-26T11:49:40+09:00`",
    `- Version: \`${version}\``,
    "- License: [MIT](LICENSE)",
    `- Excluded: ${excluded.map((path) => `\`${path}/\``).join(", ")}`,
  ]) assert.ok(upstream.includes(line), `missing: ${line}`);
  assert.match(read("LICENSE"), /^MIT License/);
  for (const note of ["DIST-MANIFEST.sha256", "PATCHED-DIST-MANIFEST.sha256", "ovis-build.git", "four measured", "app/electron"]) {
    assert.ok(upstreamText.includes(note), `missing note: ${note}`);
  }
  assert.deepEqual(upstream.filter((line) => /^\| `/.test(line)), renames.map(({ from, to, hash }) => `| \`${from}\` | \`${to}\` | \`${hash}\` |`));
});

test("frontend vendor: Git tracks exactly the manifest plus the two administrative files", () => {
  const tracked = new Set(execFileSync("git", ["ls-files", "-z", "--", "frontend/ovis"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean));
  const source = listFiles(image, [...admin, ...generated]);
  const expected = new Set([...source, ...admin].map((path) => `frontend/ovis/${path}`));
  assert.deepEqual([...expected].filter((path) => !tracked.has(path)), [], "missing from Git (check ignore rules)");
  assert.deepEqual([...tracked].filter((path) => !expected.has(path)), [], "tracked outside the source manifest");
});

test("frontend vendor: npm pack never includes frontend/", { timeout: 60_000 }, () => {
  const result = execFileSync("npm", ["pack", "--dry-run", "--ignore-scripts", "--offline", "--no-update-notifier", "--json"], { cwd: root, encoding: "utf8" });
  const [{ files }] = JSON.parse(result) as [{ files: { path: string }[] }];
  assert.deepEqual(files.filter(({ path }) => path.startsWith("frontend/")), []);
});

test("frontend import: ignores only root output dirs, and refuses executable-bit drift", () => {
  const scratch = mkdtempSync(join(tmpdir(), "hg-vendor-import-test-"));
  try {
    const fresh = join(scratch, "staged");
    const existing = join(scratch, "existing");
    for (const tree of [fresh, existing]) {
      mkdirSync(tree);
      writeFileSync(join(tree, "script"), "#!/bin/sh\n");
    }
    for (const path of generated) {
      mkdirSync(join(existing, path));
      writeFileSync(join(existing, path, "artifact"), "output");
    }
    checkImport(fresh, existing);
    for (const path of generated) {
      const nested = join(existing, "nested", path);
      mkdirSync(nested, { recursive: true });
      writeFileSync(join(nested, "unexpected"), "source, not output");
      assert.throws(() => checkImport(fresh, existing), /Existing image differs/);
      rmSync(join(existing, "nested"), { recursive: true });
    }
    chmodSync(join(existing, "script"), 0o755);
    assert.throws(() => checkImport(fresh, existing), /Existing image differs/);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test("frontend vendor: a declared patch must exactly reproduce the changed source bytes", () => {
  const frontend = mkdtempSync(join(tmpdir(), "hg-vendor-patch-test-"));
  try {
    const tree = join(frontend, "ovis");
    const path = join(tree, "source.ts");
    mkdirSync(tree);
    writeFileSync(path, "original\n");
    writeFileSync(join(tree, "SOURCE-MANIFEST.txt"), fileManifest(tree));
    writeFileSync(join(tree, "UPSTREAM.md"), "- Herdgate patches: `frontend/patches/0001-demo.patch`\n");
    mkdirSync(join(frontend, "patches"));
    writeFileSync(join(frontend, "patches/0001-demo.patch"), [
      "diff --git a/frontend/ovis/source.ts b/frontend/ovis/source.ts",
      "--- a/frontend/ovis/source.ts",
      "+++ b/frontend/ovis/source.ts",
      "@@ -1 +1 @@",
      "-original",
      "+patched", "",
    ].join("\n"));
    writeFileSync(join(frontend, "PATCHED-FILES.txt"), "source.ts\n");
    writeFileSync(path, "patched\n");
    assert.deepEqual(verifyVendor(frontend), ["source.ts"]);
    writeFileSync(join(tree, "other.ts"), "unrecorded change\n");
    assert.throws(() => verifyVendor(frontend), /delta differs/);
    rmSync(join(tree, "other.ts"));
    writeFileSync(path, "patched\nunlisted extra bytes\n");
    assert.throws(() => verifyVendor(frontend), /patch does not apply|did not recover pristine source hashes/);
  } finally {
    rmSync(frontend, { recursive: true, force: true });
  }
});

test("frontend vendor: a patched path is accepted only when the series, applied to the pinned bytes, reproduces it", () => {
  const frontend = mkdtempSync(join(tmpdir(), "hg-vendor-patch-test-"));
  try {
    const tree = join(frontend, "ovis");
    const path = join(tree, "source.ts");
    mkdirSync(tree);
    writeFileSync(path, "original\n");
    writeFileSync(join(tree, "SOURCE-MANIFEST.txt"), fileManifest(tree));
    writeFileSync(join(tree, "UPSTREAM.md"), "- Herdgate patches: `frontend/patches/0001-demo.patch`\n");
    mkdirSync(join(frontend, "patches"));
    writeFileSync(join(frontend, "patches/0001-demo.patch"), [
      "diff --git a/frontend/ovis/source.ts b/frontend/ovis/source.ts",
      "--- a/frontend/ovis/source.ts",
      "+++ b/frontend/ovis/source.ts",
      "@@ -1 +1 @@",
      "-original",
      "+patched", "",
    ].join("\n"));
    writeFileSync(join(frontend, "PATCHED-FILES.txt"), "source.ts\n");
    writeFileSync(path, "patched\n");
    // A forward `git apply` that changes nothing: reversing still recovers the pristine hash, so only a
    // re-application onto the pinned bytes can tell that the series does not reproduce the patched source.
    const git = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
    const bin = join(frontend, "bin");
    mkdirSync(bin);
    writeFileSync(join(bin, "git"), `#!/bin/sh\ncase "$2" in --reverse|--numstat) exec ${git} "$@";; esac\nexit 0\n`, { mode: 0o755 });
    const saved = process.env.PATH;
    process.env.PATH = `${bin}${delimiter}${saved}`;
    try {
      assert.throws(() => verifyVendor(frontend), /did not reproduce/);
    } finally {
      process.env.PATH = saved;
    }
  } finally {
    rmSync(frontend, { recursive: true, force: true });
  }
});
