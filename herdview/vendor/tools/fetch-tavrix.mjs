#!/usr/bin/env node
// Refresh the complete pinned TavrixUI image. Never delete files; review any leftovers.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSync, Visitor } from "vite";

const REPO_URL = "https://github.com/cavaldos/TavrixUI";
/** `main` on 2026-12-10 (the default branch; `master` still points at the previous pin, 76878b70). */
const PIN_SHA = "7a8b51195f37babeda61cd55e07f9706f8a549fd";
const UA = "herdview-vendor-check (+https://github.com/bom0792/herdgate)";
const MANIFEST = "public/catalog/components.json";
const CODE = "src/catalog/code";
const out = fileURLToPath(new URL("../tavrix/", import.meta.url));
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
if (keys.size !== manifest.length) throw new Error("Catalog identity mismatch: duplicate section/id");
for (const item of manifest) {
  if (!sections.has(item.section) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id) || !["free", "pro"].includes(item.access) || typeof item.name !== "string"
    || !item.docs || typeof item.docs.usage !== "string") {
    throw new Error(`Catalog identity mismatch: ${keyOf(item)}`);
  }
}
// Against the previous image, by key and not by position (upstream inserts items where it likes): an item
// may be added; an item may not vanish, be renamed, move section or change its access flag without a review.
const before = new Map((previous ?? []).map((item) => [keyOf(item), item]));
const arrived = manifest.filter((item) => !before.has(keyOf(item))).map(keyOf);
const gone = [...before.keys()].filter((key) => !keys.has(key));
const moved = manifest.filter((item) => before.has(keyOf(item)) && ["name", "section", "access"].some((field) => before.get(keyOf(item))[field] !== item[field])).map(keyOf);
if (gone.length || moved.length) throw new Error(`Catalog identity mismatch: gone [${gone.join(", ")}]; renamed/moved/re-flagged [${moved.join(", ")}]`);
const notice = await text(join(repo, "public/catalog/AFFECTUI-LICENSE.txt"));
const readme = await text(join(repo, "README.md"));
// What TavrixUI states about itself (README, 2026-12-10): "free for everyone", registry components "adapted
// from MIT-licensed source", the MIT notice kept when copying — and still no root LICENSE/COPYING file and no
// `license` field in package.json. A change in any of these is a review, not a refresh.
const licenseSection = readme.split(/^## License$/m)[1] ?? "";
if (!/^MIT License$/m.test(notice) || !/^## License$/m.test(readme) || !/MIT-licensed source/.test(licenseSection) || !/AFFECTUI-LICENSE\.txt/.test(licenseSection)
  || !/free for everyone/i.test(readme)
  || upstream("ls-files").split("\n").some((name) => /^(?:licen[cs]e|copying)[^/]*$/i.test(name))
  || JSON.parse(await text(join(repo, "package.json"))).license !== undefined) {
  throw new Error("Upstream license/provenance changed; review before refreshing");
}
// The registry (`/r/<id>.json`, src/app/r/[file]/route.ts) packages exactly the `free` items with the notice.
const registry = await text(join(repo, "src/app/r/[file]/route.ts"));
if (!/catalog\.filter\(\(\{ access \}\) => access === "free"\)/.test(registry)) throw new Error("The registry no longer packages exactly the free items; review BROKEN/NOT-OBTAINED wording");
const script = /\.[cm]?[jt]sx?$/;
const chunk = /-(?=[\w-]{0,7}[A-Z])[\w-]{8}\.js$/;
const catalog = [], missing = [], left = [];
/** Upstream's per-item documentation (whenToUse, whenNotToUse, usage, props, accessibility) — kept beside the catalog, not inside `catalog.json` (that file is imported into the app bundle). */
const docs = {};
const publishedDocs = new Map(manifest.map((item) => [keyOf(item), item.docs]));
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
  docs[key] = publishedDocs.get(key);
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
const flagged = catalog.length - free;
const sectionsCount = Object.fromEntries([...sections].map((section) => [section, catalog.filter((item) => item.section === section).length]));
const statuses = Object.fromEntries(["waiting", "pending", "ready", "done"].map((status) => [status, catalog.filter((item) => item.status === status).length]));
await put("UPSTREAM.md", `# TavrixUI catalog (vendored image)

- Upstream: ${REPO_URL} at \`${PIN_SHA}\` (branch \`main\`, committed 2026-12-04; \`master\` still points at the previous pin \`76878b70\`). Against that pin this refresh adds one item (\`components/agent-branches\`), gives source to the 49 items that had none (every screen), documents every item (\`docs\` in the manifest), and drops the name "Affect UI" from file headers.
- What TavrixUI says about itself (README at this pin): "React components for building AI products … free for everyone, with no paid tier or account required." Install: React 19 + Tailwind CSS v4, \`npx shadcn@latest add https://tavrixui.vercel.app/r/<id>.json\` (or the \`@tavrixui\` registry alias); "copy the React and Tailwind source where available". "Local demos are not source code from upstream paid products."
- Its documentation site (tavrixui.vercel.app/docs) has three guides — explore the library, installation, use with MCP ("Connect Cursor, Claude Code, or VS Code to the TavrixUI registry") — and a design-system section (colors, focus, iconography, layers, motion, radius, shadows, spacing, typography).
- The repository is a Next.js catalog app. An item lives in \`src/catalog/code/<section>/<id>/\`: \`index.tsx\` + \`index.css\`, often \`demo.tsx\`/\`demo.css\`; \`${MANIFEST}\` lists every item with \`access\`, a workflow \`status\` and, since this pin, \`docs\`. The fetch tool copies every file under \`${CODE}\` byte-for-byte, including zero-byte placeholders, in all ${catalog.length} catalog folders: ${Object.entries(sectionsCount).map(([section, count]) => `${count} ${section}`).join(", ")}.
- Workflow \`status\` (waiting / pending / ready / done, edited in dev mode and kept in \`.status-overrides.json\`; "Review status does not publish an item to the registry"): ${Object.entries(statuses).map(([status, count]) => `${count} ${status}`).join(", ")}. \`catalog.json\` takes identity, description and this status for every entry; file paths are derived from the image on disk.
- \`access\` is upstream's flag for registry membership: the shadcn registry (\`src/app/r/[file]/route.ts\`) packages exactly the ${free} items flagged \`free\`, each with \`AFFECTUI-LICENSE.txt\` (MIT). It is recorded in \`catalog.json\` as provenance only; Herdview shows no access mark.
- **${flagged} items flagged \`pro\` are not in the registry.** ${flagged - missing.length} have local demos/reconstructions in the image; every script's header now reads "Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT)" (CSS: "upstream styling, MIT"), and the README says local demos "carry their own source headers". TavrixUI still has no root LICENSE/COPYING file and no \`license\` field in package.json: the notice is per file. ${missing.length} lack source in TavrixUI (see [NOT-OBTAINED.md](NOT-OBTAINED.md)).
- \`docs.json\` keeps upstream's \`docs\` per item (when to use, when not, a usage snippet, props, accessibility) as published in the manifest — for a later Documentation tab; \`catalog.json\` stays small because the app imports it.
- Runtime previews are an app integration, not a modification of vendor files. \`BROKEN.json\` (${reasons.size} items) reports imports outside the supported module graph: the whole-page screens import Next.js (\`next/navigation\`, \`react-dom\`) or depend on \`screens/app-shell\`, so they are shown as source, not run; App Directory's and Agent Overview's captured demo shims are preserved but not bundled. Project Flow's content.ts and the dashboard/card/chart/task-board sibling files and styles are included as published. Gone upstream since the previous pin, so gone here: the captured hashed chunks of Revenue Chat (source modules now) and the two \`trend-chart\` pairs.

Run \`node herdview/vendor/tools/fetch-tavrix.mjs\` from the checkout after installing Herdview's existing dependencies. Re-pin only after reviewing license, catalog identity, and source availability: the tool refuses a vanished, renamed, moved or re-flagged item and any change in the license statements. The tool does not delete leftovers. Leftover code files: ${left.join(", ") || "none"}.

\`SOURCE-MANIFEST.sha256\` hashes every file in this image except itself.
`);
await put("NOT-OBTAINED.md", `# ${missing.length} TavrixUI entries without source

${missing.map(({ key, name }) => `- ${name} — \`${key}\``).join("\n")}
`);
await put("docs.json", json(docs));
const hashes = [];
for (const file of await files(out)) {
  const name = relative(out, file);
  if (name !== "SOURCE-MANIFEST.sha256") hashes.push(`${createHash("sha256").update(await readFile(file)).digest("hex")}  ./${name}`);
}
await put("SOURCE-MANIFEST.sha256", hashes.join("\n") + "\n");
console.log(`${catalog.length} items (${arrived.length} new: ${arrived.join(", ") || "none"}); ${same} unchanged, ${overwritten} overwritten, ${added} added, ${left.length} left (${left.join(", ")}); ${scriptCount} scripts scanned, ${reasons.size} blocked, ${missing.length} without source, ${hashes.length} hashes`);
