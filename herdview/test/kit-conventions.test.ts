// Catalog gate: check actual Tavrix module specifiers (including CSS side effects and type imports)
// against the read-only catalog. Legacy primitive imports are measured, not yet forbidden.
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseSync, Visitor } from "vite";

const here = fileURLToPath(new URL("..", import.meta.url));
const srcRoot = join(here, "src");
const catalog = JSON.parse(readFileSync(join(here, "vendor/tavrix/catalog.json"), "utf8")) as {
  id: string;
  section: string;
  access: string;
}[];
const access = new Map(catalog.map((item) => [`${item.section}/${item.id}`, item.access]));
const PRIMITIVES = new Set(["button", "badge", "dialog", "dropdown-menu", "context-menu", "segmented-control"]);
const TAVRIX = /^@tavrix\/(components|screens|blocks|illustrations|motion)\/([a-z0-9-]+)(?=\/|$)/;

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
  const match = TAVRIX.exec(specifier);
  return match ? [{ file: relative(srcRoot, path), key: `${match[1]}/${match[2]}`, section: match[1], id: match[2] }] : [];
}));

test("every Tavrix import under src is catalogued and has a real source", () => {
  assert.ok(sources.length > 0, "the gate actually read imports");
  assert.deepEqual(sources.filter(({ key }) => !access.has(key)), [], "no uncatalogued item");
  // Many items TavrixUI flags `pro` are 0-byte placeholders upstream too (UPSTREAM.md): importing one renders nothing.
  const empty = sources.filter(({ section, id }) => {
    try {
      return statSync(join(here, "vendor/tavrix/code", section, id, "index.tsx")).size === 0;
    } catch {
      return true;
    }
  });
  assert.deepEqual(empty, [], "no empty placeholder item");
});

// 2026-12-03 (blueprint §13.4): items TavrixUI flags `pro` are usable again, but only a kit recipe may import one —
// screens get a herdview-shaped API and never the vendor's (often minified) types.
test("Tavrix items TavrixUI flags `pro` are imported only inside src/components/kit/", () => {
  const prefix = join("components", "kit") + sep;
  assert.deepEqual(sources.filter(({ key, file }) => access.get(key) === "pro" && !file.startsWith(prefix)), []);
});

// The complete TavrixUI image includes the directories TavrixUI flags `pro`. Verify that git tracks
// them and that .gitignore does not exclude the vendor code.
test("C1: the `pro`-flagged directories are tracked by git and no longer ignored", () => {
  const lines = readFileSync(new URL("../.gitignore", import.meta.url), "utf8").split("\n");
  assert.deepEqual(lines.filter((line) => line.includes("vendor/tavrix/code/")), [], "no `pro`-flag pattern remains in .gitignore");
  const flagged = catalog.filter((item) => item.access === "pro");
  assert.ok(flagged.length >= 190, `the catalog lists the items TavrixUI flags as pro (${flagged.length})`);
  const sample = flagged.slice(0, 5).map((item) => `vendor/tavrix/code/${item.section}/${item.id}/index.tsx`);
  const git = spawnSync("git", ["ls-files", "--", ...sample], { cwd: here, encoding: "utf8" });
  if (git.error && "code" in git.error && git.error.code === "ENOENT") return; // no git here: the text check above still ran
  assert.equal(git.status, 0, `git ls-files failed: ${git.stderr.trim()}`);
  assert.deepEqual(git.stdout.trim().split("\n").filter(Boolean).sort(), [...sample].sort(), "the sample `pro`-flagged sources are tracked");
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

// 2026-12-10 (W-settings, §5.4): a keyboard hint is drawn by one recipe, so a dialog, a footer and a
// help list cannot each invent their own chip — and the `kbd` primitive is reached only through it.
// Files that already imported `kbd` before the recipe existed are listed, and the list only shrinks.
const KBD_RECIPE = "components/kit/Keys.tsx";
const KBD_LEGACY = new Set([
  "App.tsx", // the palette chord in the header button
  "components/chat/ChatDock.tsx",
  "components/settings/KeyBindingsSection.tsx",
  "components/TerminalPane.tsx",
  "components/terminal/TerminalComposer.tsx",
]);
test("R6: a new `kbd` consumer goes through the kit Keys recipe", () => {
  const consumers = [...new Set(sources.filter(({ key }) => key === "components/kbd").map(({ file }) => file))].sort();
  const outside = consumers.filter((file) => !file.startsWith(join("components", "kit") + sep) && !KBD_LEGACY.has(file));
  assert.deepEqual(outside, [], "a new chord chip is the kit recipe, not a direct `kbd` import");
  // The legacy set is a record of what was already there: a file that stops importing `kbd` leaves it.
  assert.deepEqual([...KBD_LEGACY].filter((file) => file !== KBD_RECIPE && !consumers.includes(file)), [], "the legacy list only shrinks");
});

test("every kit recipe's exports are re-exported by the kit barrel", () => {
  const kitDir = join(srcRoot, "components", "kit");
  const barrel = readFileSync(join(kitDir, "index.ts"), "utf8");
  const files = readdirSync(kitDir).filter((name) => /\.(ts|tsx)$/.test(name) && name !== "index.ts");
  assert.ok(files.length >= 12, `the kit holds its recipes (${files.length} files)`);
  // A symbol another recipe imports from its sibling file is kit-internal, not a screen API.
  const internal = new Set<string>();
  for (const name of files) {
    const source = readFileSync(join(kitDir, name), "utf8");
    for (const match of source.matchAll(/import\s+{([^}]*)}\s+from\s+"\.\/[^"]+\.ts"?/g)) {
      for (const binding of match[1]!.split(",")) {
        const symbol = binding.trim().replace(/^type\s+/, "").split("\s+as\s+")[0]?.trim();
        if (symbol) internal.add(symbol);
      }
    }
  }
  const missing: string[] = [];
  for (const name of files) {
    const source = readFileSync(join(kitDir, name), "utf8");
    const exported = [
      ...source.matchAll(/export\s+(?:async\s+)?(?:function|const|class)\s+([A-Za-z_$][\w$]*)/g),
      ...source.matchAll(/export\s+type\s+([A-Za-z_$][\w$]*)/g),
    ].map((match) => match[1]!);
    for (const symbol of exported) {
      if (internal.has(symbol)) continue;
      if (!new RegExp(`\\b${symbol}\\b`).test(barrel)) missing.push(`${name}: ${symbol}`);
    }
  }
  assert.deepEqual(missing, [], "a new recipe reaches screens only through the barrel");
});
