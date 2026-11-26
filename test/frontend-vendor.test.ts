import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileManifest, gitignoreRenames, listFiles } from "../scripts/frontend/vendor-manifest.mjs";

const root = join(import.meta.dirname, "..");
const image = join(root, "frontend/ovis");
const admin = ["SOURCE-MANIFEST.txt", "UPSTREAM.md"];
const generated = ["node_modules", "dist"];
const excluded = ["docs", "relay", "site", ".github", "app"];
const read = (path: string) => readFileSync(join(image, path), "utf8");

test("frontend vendor: SOURCE-MANIFEST.txt covers every source file, in byte order, with its SHA-256", () => {
  const recorded = read("SOURCE-MANIFEST.txt");
  assert.equal(recorded, fileManifest(image, [...admin, ...generated]));
});

test("frontend vendor: UPSTREAM.md documents the pin, exclusions, original .gitignore hashes and no Herdgate patches", () => {
  for (const path of excluded) assert.equal(lstatSync(join(image, path), { throwIfNoEntry: false }), undefined, path);
  const paths = listFiles(image, generated);
  assert.ok(!paths.some((p) => p.split("/").at(-1) === ".gitignore"), "no active upstream .gitignore");
  const renames = gitignoreRenames(image);
  assert.ok(renames.some(({ from }) => from === ".gitignore"));
  const upstream = read("UPSTREAM.md").split("\n");
  const version = (JSON.parse(read("package.json")) as { version: string }).version;
  for (const line of [
    "- Repository: https://github.com/devswha/ovis",
    "- Commit: `fe3058a39947f73fdcca3ef50aaacb55dc5f326b`",
    "- Commit date: `2026-11-26T11:49:40+09:00`",
    `- Version: \`${version}\``,
    "- License: [MIT](LICENSE)",
    `- Excluded: ${excluded.map((path) => `\`${path}/\``).join(", ")}`,
    "- Herdgate patches: none (F2a).",
  ]) assert.ok(upstream.includes(line), `missing: ${line}`);
  assert.match(read("LICENSE"), /^MIT License/);
  assert.deepEqual(upstream.filter((line) => /^\| `/.test(line)), renames.map(({ from, to, hash }) => `| \`${from}\` | \`${to}\` | \`${hash}\` |`));
});

test("frontend vendor: Git tracks exactly the manifest plus the two administrative files", () => {
  const tracked = new Set(execFileSync("git", ["ls-files", "-z", "--", "frontend/ovis"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean));
  const source = read("SOURCE-MANIFEST.txt").trimEnd().split("\n").map((line) => line.slice(66));
  const expected = new Set([...source, ...admin].map((path) => `frontend/ovis/${path}`));
  assert.deepEqual([...expected].filter((path) => !tracked.has(path)), [], "missing from Git (check ignore rules)");
  assert.deepEqual([...tracked].filter((path) => !expected.has(path)), [], "tracked outside the source manifest");
});

test("frontend vendor: npm pack never includes frontend/", { timeout: 60_000 }, () => {
  const result = execFileSync("npm", ["pack", "--dry-run", "--ignore-scripts", "--json"], { cwd: root, encoding: "utf8" });
  const [{ files }] = JSON.parse(result) as [{ files: { path: string }[] }];
  assert.deepEqual(files.filter(({ path }) => path.startsWith("frontend/")), []);
});
