// C1 gate: check actual Confluence module specifiers (including CSS side effects and type imports)
// against the read-only catalog. Legacy primitive imports are measured, not yet forbidden.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseSync, Visitor } from "vite";

const here = fileURLToPath(new URL("..", import.meta.url));
const srcRoot = join(here, "src");
const catalog = JSON.parse(readFileSync(join(here, "vendor/confluence/catalog.json"), "utf8")) as {
  id: string;
  section: string;
  access: string;
}[];
const access = new Map(catalog.map((item) => [`${item.section}/${item.id}`, item.access]));
const PRIMITIVES = new Set(["button", "badge", "dialog", "dropdown-menu", "context-menu", "segmented-control"]);
const CONFLUENCE = /^@confluence\/(components|screens|blocks|illustrations|motion)\/([a-z0-9-]+)(?=\/|$)/;

function* walk(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if ([".ts", ".tsx", ".css"].includes(extname(entry.name))) yield path;
  }
}

function imports(path: string, source: string): string[] {
  if (extname(path) === ".css") {
    return Array.from(source.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/@import\s+(?:url\(\s*)?(?:"([^"]+)"|'([^']+)'|([^\s;)]+))/g),
      (match) => match[1] ?? match[2] ?? match[3]);
  }
  const { program, module } = parseSync(path, source);
  const specifiers = module.staticImports.map((entry) => entry.moduleRequest.value);
  for (const entry of module.staticExports) {
    for (const request of new Set(entry.entries.map((binding) => binding.moduleRequest?.value))) {
      if (request) specifiers.push(request);
    }
  }
  new Visitor({ ImportExpression(node) {
    if (node.source.type === "Literal" && typeof node.source.value === "string") specifiers.push(node.source.value);
  } }).visit(program);
  return specifiers;
}

const sources = [...walk(srcRoot)].flatMap((path) => imports(path, readFileSync(path, "utf8")).flatMap((specifier) => {
  const match = CONFLUENCE.exec(specifier);
  return match ? [{ file: relative(srcRoot, path), key: `${match[1]}/${match[2]}`, section: match[1], id: match[2] }] : [];
}));

test("C1: no Pro or uncatalogued Confluence imports under src", () => {
  assert.ok(sources.length > 0, "the gate actually read imports");
  assert.deepEqual(sources.filter(({ key }) => access.get(key) !== "free"), []);
});

test("report: primitive imports outside the kit (does not fail on legacy consumers)", (t) => {
  const counts = new Map<string, number>();
  const prefix = join("components", "kit") + sep;
  let total = 0;
  for (const { file, section, id } of sources) {
    if (file.startsWith(prefix) || section !== "components" || !PRIMITIVES.has(id)) continue;
    counts.set(id, (counts.get(id) ?? 0) + 1);
    total += 1;
  }
  const detail = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => `${id} ${n}`).join(", ");
  t.diagnostic(`kit-conventions: ${total} primitive imports outside src/components/kit/ (${detail || "none"})`);
});
