// Codegen for `@tavrix/*` (D15): one re-export file per catalog id, read in place from herdview_v2/vendor/tavrix (moved there from v1 on 2026-12-20).
//
//   .tavrix/components/button.tsx        export * from "../../vendor/tavrix/code/components/button/index.tsx";
//   (+ `import ".../index.css";` first, for the items whose index.tsx does not import its own stylesheet: ticket 04)
//   .tavrix/demo/components/button.tsx   the item's demo.tsx, same shape (only where the item ships one)
//   .tavrix/previews.ts                  key -> { load, exportName } for the /base gallery
//   .tavrix/catalog-index.ts             `usedKeys` + `previews` in the shape src/lib/catalog.ts reads (ticket 10, D6)
//   .tavrix/docs-url.ts, docs-index.ts   where the per-item docs index is served, and its type (scripts/catalog-docs.mjs)
//
// The directory is gitignored and rebuilt by `prebuild`/`predev`. BROKEN.json is vendor data and is never
// edited. It records what the old Vite host could not import (53 items: 51 screens import `next/navigation`);
// under Next those are importable, so it is NOT consulted by default (ticket 10). LOCAL_DENY is this app's own
// list, `<section>/<id>` -> the measured reason, and it is empty: all 269 items emit and render.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { planDocs, writeDocsFiles } from "./catalog-docs.mjs";
import { dirname, isAbsolute, join, posix, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const SECTIONS = ["components", "screens", "blocks", "illustrations", "motion"];
/** Ids this app refuses, as `<section>/<id>` -> why. Ticket 10 measured all 269 and none needs it (see the ticket). */
export const LOCAL_DENY = {};

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(here, "..");
export const DEFAULT_VENDOR_DIR = resolve(appRoot, "vendor/tavrix");
export const DEFAULT_OUT_DIR = resolve(appRoot, ".tavrix");
export const DEFAULT_SRC_DIR = resolve(appRoot, "src");
export const DEFAULT_PUBLIC_DIR = resolve(appRoot, "public");

/** Blank out comments and string literals so a mention of `export default` in text is not an export. */
function stripNoise(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:\\])\/\/[^\n]*/g, "$1")
    .replace(/`(?:\\[\s\S]|[^`\\])*`/g, '""')
    .replace(/"(?:\\.|[^"\\\n])*"/g, '""')
    .replace(/'(?:\\.|[^'\\\n])*'/g, '""');
}

/** True when the module has a default export: `export default …` or `export { x as default }`. */
export function hasDefaultExport(source) {
  const code = stripNoise(source);
  return /^\s*export\s+default\b/m.test(code) || /^\s*export\s*\{[^}]*\bas\s+default\b[^}]*\}/m.test(code);
}

/** Named exports whose name ends in `Demo`, in source order. */
function demoExportNames(source) {
  const code = stripNoise(source);
  return [...code.matchAll(/^\s*export\s+(?:async\s+)?(?:function|const|class)\s+(\w*Demo)\b/gm)].map((m) => m[1]);
}

/**
 * The component named after the item (`empty-calendar` -> `EmptyCalendar`), exported as a declaration or in an
 * `export { x as EmptyCalendar }` list. It is rendered with no props: one that needs props throws, and the
 * gallery reports that as an error rather than hiding it.
 */
function standaloneExportName(id, source) {
  const code = stripNoise(source);
  const pascal = id.split("-").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join("");
  const declared = new RegExp(`^\\s*export\\s+(?:async\\s+)?(?:function|const|class)\\s+${pascal}\\b`, "m");
  const listed = new RegExp(`^\\s*export\\s*\\{[^}]*\\bas\\s+${pascal}\\b[^}]*\\}`, "m");
  if (declared.test(code) || listed.test(code)) return pascal;
  // One exported component under another name (`world-map` exports WorldMapContinental): that one.
  const components = [...code.matchAll(/^\s*export\s+(?:function|const|class)\s+([A-Z]\w*)\b/gm)].map((m) => m[1]);
  return components.length === 1 ? components[0] : undefined;
}

const toPosix = (path) => path.split(sep).join("/");

function specifierOf(fromFile, targetFile) {
  const raw = relative(dirname(fromFile), targetFile);
  if (isAbsolute(raw)) throw new Error(`codegen-tavrix: ${targetFile} is on another drive than ${fromFile}; no relative specifier exists`);
  const specifier = toPosix(raw);
  return specifier.startsWith(".") ? specifier : `./${specifier}`;
}

/**
 * True when index.tsx pulls its own stylesheet in (`import "./index.css"`: 108 of the 163 components do). The rest ship
 * an `index.css` next to the code and rely on the consumer to import it, so without that import they render unstyled.
 */
export function importsOwnCss(source) {
  return /^\s*import\s+["']\.\/index\.css["']/m.test(source);
}

/**
 * React 19 hoists a vendored file's `<style href precedence>` into <head> as an inline <style> element, which a strict
 * `style-src 'self'` (the Gateway's, O7) refuses. v1 moved that text into a CSS chunk at build; here the same text is
 * written once as a plain file and imported by the item's re-export, so the rules arrive as a stylesheet either way
 * (the inline element stays, redundant, and is blocked under the strict policy). Recognition as in v1's
 * vendorHoistedStyles: a text the file carries as a plain literal; anything built at runtime is left alone.
 */
const HOISTED_STYLE = /<style href="[^"]+" precedence="default">\s*\{(\w+)\}\s*<\/style>/g;
export function hoistedCssOf(source) {
  let css = "";
  for (const match of source.matchAll(HOISTED_STYLE)) {
    const declaration = new RegExp(`const ${match[1]}\\s*=\\s*(?:/\\*\\s*css\\s*\\*/\\s*)?(?:\`([^\`]*)\`|'([^']*)'|"([^"]*)");?`);
    const found = declaration.exec(source);
    const text = found?.[1] ?? found?.[2] ?? found?.[3];
    if (!text?.trim() || /\$\{/.test(text)) continue;
    css += `${text.trim()}\n`;
  }
  return css;
}

function tsxFilesUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return tsxFilesUnder(path);
    return entry.isFile() && entry.name.endsWith(".tsx") ? [path] : [];
  });
}

function reexport(fromFile, targetFile, withDefault, cssFiles) {
  const specifier = specifierOf(fromFile, targetFile);
  const lines = [];
  for (const cssFile of cssFiles) lines.push(`import "${specifierOf(fromFile, cssFile)}";`);
  lines.push(`export * from "${specifier}";`);
  if (withDefault) lines.push(`export { default } from "${specifier}";`);
  return `${lines.join("\n")}\n`;
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(`codegen-tavrix: cannot read ${path}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Pure plan: the files to write, keyed by path relative to the output dir, sorted for byte-stable output.
 * @param {{ vendorDir?: string, outDir?: string, srcDir?: string, localDeny?: Readonly<Record<string, string>> | readonly string[], honourBroken?: boolean }} [options]
 */
export function planCodegen(options = {}) {
  const vendorDir = resolve(options.vendorDir ?? DEFAULT_VENDOR_DIR);
  const outDir = resolve(options.outDir ?? DEFAULT_OUT_DIR);
  const deny = options.localDeny ?? LOCAL_DENY;
  const localDeny = new Set(Array.isArray(deny) ? deny : Object.keys(deny));
  const catalog = readJson(join(vendorDir, "catalog.json"));
  // Vendor data about the old host; only read when a caller asks for the old behaviour (tests do).
  const broken = options.honourBroken ? readJson(join(vendorDir, "BROKEN.json")) : {};
  const files = new Map();
  const previews = [];
  const skipped = [];
  const ids = catalog.map((item) => `${item.section}/${item.id}`).sort();
  for (const itemKey of ids) {
    const [section] = itemKey.split("/");
    if (!SECTIONS.includes(section)) throw new Error(`codegen-tavrix: unknown section in ${itemKey}`);
    if (itemKey in broken || localDeny.has(itemKey)) {
      skipped.push(itemKey);
      continue;
    }
    const dir = join(vendorDir, "code", itemKey);
    const indexFile = join(dir, "index.tsx");
    if (!existsSync(indexFile)) throw new Error(`codegen-tavrix: ${itemKey} has no index.tsx under ${dir}`);
    const indexSource = readFileSync(indexFile, "utf8");
    const target = `${itemKey}.tsx`;
    // A component that does not import its own stylesheet gets the import here, once, for every consumer (kit, screens).
    const cssFile = join(dir, "index.css");
    const needsCss = existsSync(cssFile) && !importsOwnCss(indexSource);
    const cssFiles = needsCss ? [cssFile] : [];
    const hoisted = tsxFilesUnder(dir).map((file) => hoistedCssOf(readFileSync(file, "utf8"))).join("");
    const hoistedFiles = [];
    if (hoisted) {
      const hoistedTarget = `hoisted/${itemKey}.css`;
      files.set(hoistedTarget, hoisted);
      hoistedFiles.push(join(outDir, hoistedTarget));
    }
    files.set(target, reexport(join(outDir, target), indexFile, hasDefaultExport(indexSource), [...cssFiles, ...hoistedFiles]));

    const demoFile = join(dir, "demo.tsx");
    let preview = { key: itemKey, kind: "none" };
    if (existsSync(demoFile)) {
      const demoSource = readFileSync(demoFile, "utf8");
      const demoTarget = `demo/${itemKey}.tsx`;
      files.set(demoTarget, reexport(join(outDir, demoTarget), demoFile, hasDefaultExport(demoSource), hoistedFiles));
      const exportName = hasDefaultExport(demoSource) ? "default" : demoExportNames(demoSource)[0];
      if (exportName) preview = { key: itemKey, kind: "demo", exportName };
    }
    if (preview.kind === "none") {
      const exportName = hasDefaultExport(indexSource) ? "default" : standaloneExportName(itemKey.split("/")[1], indexSource);
      if (exportName) preview = { key: itemKey, kind: "index", exportName };
    }
    previews.push(preview);
  }
  files.set("previews.ts", previewsModule(previews));
  const usedKeys = usedTavrixKeys(resolve(options.srcDir ?? DEFAULT_SRC_DIR));
  files.set("catalog-index.ts", catalogIndexModule());
  files.set("used-keys.ts", usedKeysModule(usedKeys));
  files.set("denied.ts", deniedModule(Array.isArray(deny) ? Object.fromEntries(deny.map((key) => [key, "denied locally"])) : deny));
  const docs = planDocs({ vendorDir });
  for (const [path, text] of docs.tsFiles) files.set(path, text);
  return { files: new Map([...files].sort(([a], [b]) => (a < b ? -1 : 1))), skipped, previews, docs, usedKeys };
}

const TAVRIX_SPEC = "@tavrix\\/(components|screens|blocks|illustrations|motion)\\/([a-z0-9-]+)(?=\\/|[\"'])";
const withoutComments = (source) => source.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:\\])\/\/[^\n]*/g, "$1");

/**
 * The catalog items one file imports at run time as `@tavrix/<section>/<id>`: static imports, side-effect imports,
 * re-exports and literal `import()`. Not comments, not a string that merely contains an import, not a type-only import
 * (`import type`, or every binding `type X`). v1 asked Vite's parser; the TypeScript package of this app (7.x) has no
 * JS API, so this is a statement-anchored pattern, kept honest by test/codegen-tavrix.test.ts.
 */
export function tavrixImportsOf(source) {
  const code = withoutComments(source);
  const found = new Set();
  const add = (section, id) => found.add(`${section}/${id}`);
  const statement = new RegExp(`^[ \\t]*(?:import|export)\\s+(type\\s+)?([^;'"]*?)\\bfrom\\s*["']${TAVRIX_SPEC}`, "gm");
  for (const m of code.matchAll(statement)) {
    const [, typeOnly, bindings, section, id] = m;
    if (typeOnly) continue;
    const named = /^\s*(?:[\w$]+\s*,\s*)?\{([^}]*)\}\s*$/.exec(bindings ?? "")?.[1];
    if (named !== undefined && named.split(",").map((part) => part.trim()).filter(Boolean).every((part) => /^type\s/.test(part))) continue;
    add(section, id);
  }
  for (const m of code.matchAll(new RegExp(`^[ \\t]*import\\s*["']${TAVRIX_SPEC}`, "gm"))) add(m[1], m[2]);
  for (const m of code.matchAll(new RegExp(`\\bimport\\(\\s*["']${TAVRIX_SPEC}`, "g"))) add(m[1], m[2]);
  return [...found].sort();
}

/** The items the app under `srcDir` imports, sorted: byte-stable generated output. */
export function usedTavrixKeys(srcDir) {
  const found = new Set();
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.[cm]?[jt]sx?$/.test(entry.name)) for (const key of tavrixImportsOf(readFileSync(path, "utf8"))) found.add(key);
    }
  };
  if (existsSync(srcDir)) walk(srcDir);
  return [...found].sort();
}

function deniedModule(deny) {
  return [
    "// GENERATED by scripts/codegen-tavrix.mjs. Do not edit.",
    "/** Items this app refuses to emit (LOCAL_DENY), with why. Empty: all 269 emit. */",
    `export const denied: Readonly<Record<string, string>> = ${JSON.stringify(deny)};`,
    "",
  ].join("\n");
}

function usedKeysModule(usedKeys) {
  return [
    "// GENERATED by scripts/codegen-tavrix.mjs. Do not edit.",
    "/** Catalog items this app imports itself (v1's `virtual:herdview-catalog-index` `usedKeys`). */",
    `export const usedKeys: readonly string[] = ${JSON.stringify(usedKeys)};`,
    "",
  ].join("\n");
}

/** `virtual:herdview-catalog-index` as a module: `usedKeys` and `previews` in the shape src/lib/catalog.ts reads. */
function catalogIndexModule() {
  return [
    "// GENERATED by scripts/codegen-tavrix.mjs. Do not edit.",
    'import { previews as generated } from "./previews.ts";',
    'export { usedKeys } from "./used-keys.ts";',
    "",
    "export interface PreviewEntry {",
    "  load?: () => Promise<Record<string, unknown>>;",
    "  exportName?: string;",
    "  demo?: boolean;",
    "  css?: () => Promise<unknown>;",
    "  reason?: string;",
    "}",
    "",
    "/** Every item has a row: `{}` means source without a zero-argument preview (the Catalog says so). */",
    "export const previews: Readonly<Record<string, PreviewEntry>> = Object.fromEntries(",
    '  Object.entries(generated).map(([key, entry]) => [key, entry === null ? {} : { load: entry.load, exportName: entry.exportName, demo: entry.kind === "demo" }]),',
    ");",
    "",
  ].join("\n");
}

function previewsModule(previews) {
  const rows = previews.map((p) => {
    if (p.kind === "none") return `  ${JSON.stringify(p.key)}: null,`;
    const module = p.kind === "demo" ? `./demo/${p.key}.tsx` : `./${p.key}.tsx`;
    return `  ${JSON.stringify(p.key)}: { load: () => import(${JSON.stringify(module)}), exportName: ${JSON.stringify(p.exportName)}, kind: ${JSON.stringify(p.kind)} },`;
  });
  return [
    "// GENERATED by scripts/codegen-tavrix.mjs. Do not edit.",
    "export interface Preview {",
    "  load: () => Promise<Record<string, unknown>>;",
    "  exportName: string;",
    "  kind: \"demo\" | \"index\";",
    "}",
    "",
    "/** `null` = the item ships no zero-argument preview: the gallery shows its source and docs only. */",
    "export const previews: Readonly<Record<string, Preview | null>> = {",
    ...rows,
    "};",
    "",
  ].join("\n");
}

function listFiles(dir, base = dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? listFiles(join(dir, entry.name), base) : [toPosix(relative(base, join(dir, entry.name)))],
  );
}

/**
 * Writes the plan, removes generated files the plan no longer has, and returns the written paths (sorted).
 * A file whose content is already right is not rewritten, so watchers stay quiet.
 */
export function writeCodegen(options = {}) {
  const outDir = resolve(options.outDir ?? DEFAULT_OUT_DIR);
  const { files, docs } = planCodegen({ ...options, outDir });
  mkdirSync(outDir, { recursive: true });
  writeDocsFiles(docs.publicFiles, resolve(options.publicDir ?? DEFAULT_PUBLIC_DIR));
  for (const stale of listFiles(outDir)) {
    if (!files.has(stale)) rmSync(join(outDir, stale), { force: true });
  }
  for (const [path, content] of files) {
    const file = join(outDir, path);
    if (existsSync(file) && readFileSync(file, "utf8") === content) continue;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  return [...files.keys()];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const written = writeCodegen();
    const emitted = written.filter((p) => SECTIONS.includes(p.split("/")[0] ?? "")).length;
    console.log(`codegen-tavrix: ${emitted} items, ${written.length} files -> ${posix.relative(process.cwd().split(sep).join("/"), toPosix(DEFAULT_OUT_DIR)) || "."}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
