#!/usr/bin/env node
// Refresh the complete pinned TavrixUI image. Never delete files; review any leftovers.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSync, Visitor } from "vite";

const REPO_URL = "https://github.com/cavaldos/TavrixUI";
const PIN_SHA = "76878b70c24581e98fbe53295d373f1c09a1547d";
const MEASURED_SHA = "76878b70c24581e98fbe53295d373f1c09a1547d";
const UA = "herdview-vendor-check (+https://github.com/bom0792/herdgate)";
const MANIFEST = "public/catalog/components.json";
const CODE = "src/catalog/code";
const out = fileURLToPath(new URL("../confluence/", import.meta.url));
const cache = join(process.env.HOME ?? ".", ".cache/herdview-vendor/tavrix");
const repo = join(cache, "repo");
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const keyOf = ({ section, id }) => `${section}/${id}`;
const sections = new Set(["components", "screens", "blocks", "illustrations", "motion"]);
const text = (path) => readFile(path, "utf8");
const optional = (promise, fallback) => promise.catch((error) => {
  if (error.code !== "ENOENT") throw error;
  return fallback;
});
async function files(dir) {
  const result = [];
  for (const entry of await optional(readdir(dir, { withFileTypes: true }), [])) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) result.push(...await files(path));
    else if (entry.isFile()) result.push(path);
    else throw new Error(`Unexpected non-file: ${path}`);
  }
  return result.sort();
}
function imports(name, source) {
  const result = new Set();
  const { program, module, errors } = parseSync(name, source);
  if (errors.length) return new Set(["(script could not be parsed)"]);
  for (const entry of module.staticImports) result.add(entry.moduleRequest.value);
  for (const statement of module.staticExports) {
    for (const entry of statement.entries) if (entry.moduleRequest) result.add(entry.moduleRequest.value);
  }
  const add = (node) => result.add(node?.type === "Literal" && typeof node.value === "string" ? node.value : "(non-literal import)");
  new Visitor({
    ImportExpression(node) { add(node.source); },
    CallExpression(node) { if (node.callee.type === "Identifier" && node.callee.name === "require") add(node.arguments[0]); },
  }).visit(program);
  return result;
}

await mkdir(cache, { recursive: true });
if (!(await optional(readdir(repo), null))) git("-c", `http.userAgent=${UA}`, "clone", "--depth", "1", REPO_URL, repo);
const upstream = (...args) => git("-C", repo, ...args);
if (upstream("rev-parse", "HEAD") !== PIN_SHA) {
  upstream("fetch", "--depth", "1", REPO_URL, PIN_SHA);
  upstream("checkout", "--detach", PIN_SHA);
}
if (upstream("rev-parse", "HEAD") !== PIN_SHA || upstream("status", "--porcelain", "--untracked-files=all")) {
  throw new Error("Expected a clean TavrixUI checkout at PIN_SHA");
}
const manifest = JSON.parse(await text(join(repo, MANIFEST)));
const catalogPath = join(out, "catalog.json");
const previous = JSON.parse(await optional(text(catalogPath), "null"));
const keys = new Set(manifest.map(keyOf));
if (keys.size !== manifest.length || (previous && previous.length !== manifest.length)) throw new Error("Catalog identity/count mismatch");
for (const [i, item] of manifest.entries()) {
  if (!sections.has(item.section) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id) || !["free", "pro"].includes(item.access) || typeof item.name !== "string"
    || (previous && ["id", "name", "section", "access"].some((field) => previous[i]?.[field] !== item[field]))) {
    throw new Error(`Catalog identity mismatch: ${keyOf(item)}`);
  }
}
const notice = await text(join(repo, "public/catalog/AFFECTUI-LICENSE.txt"));
const readme = await text(join(repo, "README.md"));
if (!/^MIT License$/m.test(notice) || !readme.includes("not the upstream Pro source") ||
    upstream("ls-files").split("\n").some((name) => /^(?:licen[cs]e|copying)[^/]*$/i.test(name))) {
  throw new Error("Upstream license/provenance changed; review before refreshing");
}
const script = /\.[cm]?[jt]sx?$/;
const chunk = /-(?=[\w-]{0,7}[A-Z])[\w-]{8}\.js$/;
const catalog = [], missing = [], left = [];
const reasons = new Map();
const edges = new Map();
let added = 0, overwritten = 0, same = 0, scriptCount = 0;
const codeRoot = join(out, "code");
const sourceRoot = join(repo, CODE);
const sourceFiles = await files(sourceRoot);
const tracked = new Set(upstream("ls-files", "--", CODE).split("\n"));
if (sourceFiles.length !== tracked.size || sourceFiles.some((file) => !tracked.has(relative(repo, file)))) throw new Error("Source tree differs from tracked files");
const sourceNames = new Set(sourceFiles.map((file) => relative(sourceRoot, file)));
for (const file of sourceNames) {
  if (!keys.has(file.split("/").slice(0, 2).join("/"))) throw new Error(`Uncatalogued upstream file: ${file}`);
}
for (const file of await files(codeRoot)) {
  const name = relative(codeRoot, file);
  if (!sourceNames.has(name)) left.push(name);
}
for (const file of sourceNames) {
  const bytes = await readFile(join(sourceRoot, file));
  const target = join(codeRoot, file);
  const current = await optional(readFile(target), null);
  if (current?.equals(bytes)) { same++; continue; }
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, bytes);
  if (current) overwritten++; else added++;
}
for (const { id, name, section, access, status, description } of manifest) {
  const key = keyOf({ section, id });
  const names = (await files(join(codeRoot, key))).map((file) => relative(codeRoot, file));
  const path = (name) => `/catalog/code/${key}/${name}`;
  const discover = (name) => names.includes(`${key}/${name}`) ? path(name) : null;
  catalog.push({ id, name, section, codePath: discover("index.tsx"), access, status, stylePath: discover("index.css"), description: description ?? "", sourceFiles: names.map((file) => `/catalog/code/${file}`) });
  const issues = new Set();
  const links = new Set();
  let hasSource = false;
  for (const file of names) {
    const bytes = await readFile(join(codeRoot, file));
    if (sourceNames.has(file) && bytes.length) hasSource = true;
    if (!script.test(file)) continue;
    scriptCount++;
    const leaf = relative(key, file);
    if (/(?:^|\/)(?:shim-(?:jsx|react)|(?:jsx|react)-shim)\.js$/.test(file)) issues.add(`${leaf}: captured demo shim`);
    if ((key === "blocks/revenue-chat" && file.endsWith(".js")) || chunk.test(file)) issues.add("Captured demo bundle (hashed JS chunks), not source modules for Herdview.");
    for (const spec of imports(file, bytes.toString("utf8"))) {
      if (["react", "react/jsx-runtime"].includes(spec)) continue;
      if (spec.startsWith(".")) {
        const target = relative(codeRoot, resolve(codeRoot, dirname(file), spec));
        const sibling = target.split("/").slice(0, 2).join("/");
        const found = [target, ...[".tsx", ".ts", ".jsx", ".js", ".json", "/index.tsx", "/index.ts", "/index.js"].map((suffix) => target + suffix)].some((candidate) => sourceNames.has(candidate));
        if (!keys.has(sibling) || !found || chunk.test(target)) issues.add(`${leaf}: unsupported relative import ${spec}`);
        else if (sibling !== key) links.add(sibling);
      } else issues.add(`${leaf}: unsupported import ${spec} (only the react package is allowed)`);
    }
  }
  if (!hasSource && access === "pro") missing.push({ key, name });
  if (issues.size) reasons.set(key, [...issues].join("; "));
  edges.set(key, links);
}
for (let changed = true; changed;) {
  changed = false;
  for (const [key, links] of edges) {
    if (reasons.has(key)) continue;
    const dependency = [...links].find((link) => reasons.has(link));
    if (dependency) { reasons.set(key, `Depends on blocked catalog item ${dependency}.`); changed = true; }
  }
}
const put = async (name, bytes) => {
  const target = join(out, name);
  const data = Buffer.from(bytes);
  if (!(await optional(readFile(target), null))?.equals(data)) await writeFile(target, data);
};
const json = (value) => JSON.stringify(value, null, 2) + "\n";
for (const name of ["AFFECTUI-LICENSE.txt", "INTER-LICENSE.txt", "inter.woff2"]) await put(name, await readFile(join(repo, "public/catalog", name)));
await put("catalog.json", json(catalog));
await put("BROKEN.json", json(Object.fromEntries([...reasons].sort(([a], [b]) => a.localeCompare(b, "en")))));
const free = catalog.filter((item) => item.access === "free").length;
const pro = catalog.length - free;
await put("UPSTREAM.md", `# Confluence UI catalog (vendored image)

- Upstream: ${REPO_URL} at \`${PIN_SHA}\`. The fetch tool copies every file under \`${CODE}\` byte-for-byte, including zero-byte placeholders, in all ${catalog.length} catalog folders. The old confluenceUI \`8dc811ad\` image is superseded.
- \`catalog.json\` takes identity, description and workflow \`status\` from TavrixUI's \`${MANIFEST}\` for every entry (not its UI status overrides). File paths are derived from the image on disk. \`access\` is an upstream flag, not source availability, license, or preview status.
- **${free} Free items: MIT** per the upstream README and the registry's bundled Affect UI notice, retained as \`AFFECTUI-LICENSE.txt\` (Florian Höller / adfects). Keep the notice when copying Free code. Inter's font and separate notice are also retained.
- **${pro} Pro-labeled items:** ${pro - missing.length} have TavrixUI local demos/reconstructions, not the original Affect UI Pro source. TavrixUI has no root LICENSE/COPYING file and states no license for this material; public visibility is not permission to redistribute. ${missing.length} lack source in TavrixUI (see [NOT-OBTAINED.md](NOT-OBTAINED.md)).${PIN_SHA === MEASURED_SHA ? " Of the 144 nonempty Pro index.tsx files, 66 matched the previous image, 45 changed and 33 replaced empty placeholders (T3 migration measurement)." : ""}
- Runtime previews are an app integration, not a modification of vendor files. \`BROKEN.json\` reports imports outside the supported module graph. Revenue Chat's captured hashed demo assets stay in the image, never in the bundle; App Directory's shims are preserved but not bundled. Project Flow's content.ts and the dashboard/card/chart/task-board sibling files and styles are included as published.

Run \`node herdview/vendor/tools/fetch-confluence.mjs\` from the checkout after installing Herdview's existing dependencies. Re-pin only after reviewing license, identity, and migration facts. The tool does not delete leftovers. Leftover code files: ${left.length ? left.map((name) => `\`${name}\``).join(", ") : "none"}.

\`SOURCE-MANIFEST.sha256\` hashes every file in this image except itself.
`);
await put("NOT-OBTAINED.md", `# NOT-OBTAINED — original Confluence UI Pro source

The ${pro} Pro-labeled entries link to Affect UI. No original Pro source was obtained; TavrixUI publishes local demos/reconstructions for ${pro - missing.length} of them, not the upstream Pro source. No authenticated API or paywall bypass was used.

## ${missing.length} entries without source

These entries contain only placeholders at the pinned TavrixUI commit. No source was identified in the three upstream snapshots surveyed for T3 (Affect UI, confluenceUI and TavrixUI).

${missing.map(({ key, name }) => `- ${name} — \`${key}\` — https://www.affectui.com/${key}`).join("\n")}
`);
const hashes = [];
for (const file of await files(out)) {
  const name = relative(out, file);
  if (name !== "SOURCE-MANIFEST.sha256") hashes.push(`${createHash("sha256").update(await readFile(file)).digest("hex")}  ./${name}`);
}
await put("SOURCE-MANIFEST.sha256", hashes.join("\n") + "\n");
console.log(`${catalog.length} items; ${same} unchanged, ${overwritten} overwritten, ${added} added, ${left.length} left (${left.join(", ")}); ${scriptCount} scripts scanned, ${reasons.size} blocked, ${hashes.length} hashes`);
