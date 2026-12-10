import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, posix } from "node:path";
import { gzipSync } from "node:zlib";
import { parseSync, Visitor, type Plugin } from "vite";

const ASSET_ID = "virtual:herdview-catalog-index";
const RESOLVED_ID = `\0${ASSET_ID}`;

/** Runtime imports only. Parsing TSX avoids counting mentions in text or comments. */
export function tavrixImports(filename: string, source: string): string[] {
  const { program, module } = parseSync(filename, source);
  const ids = new Set<string>();
  const add = (specifier: unknown) => {
    const key = typeof specifier === "string"
      ? /^@tavrix\/(components|screens|blocks|illustrations|motion)\/[a-z0-9-]+(?=\/|$)/.exec(specifier)?.[0]
      : undefined;
    if (key) ids.add(key.slice("@tavrix/".length));
  };
  for (const entry of module.staticImports) {
    if (!entry.entries.length || entry.entries.some((binding) => !binding.isType)) add(entry.moduleRequest.value);
  }
  for (const statement of module.staticExports) {
    for (const entry of statement.entries) if (!entry.isType) add(entry.moduleRequest?.value);
  }
  new Visitor({ ImportExpression(node) {
    if (node.source.type === "Literal") add(node.source.value);
  } }).visit(program);
  return [...ids].sort();
}

// Explicitly reviewed components that can render without a demo fixture. Do not guess from
// the first exported function: it may require data, render props or a compound component parent.
const STANDALONE: Readonly<Record<string, string>> = {
  "screens/agents": "default",
  "screens/agent-activity": "default",
  "blocks/metrics-dashboard": "default",
  "blocks/invoice-credit": "default",
  "blocks/kpi-board": "default",
  "blocks/client-context": "default",
  // TavrixUI's replacements expose sample data through optional props, not zero-argument signatures.
  "components/usage-meter": "UsageMeter",
  "components/kpi-chart": "KpiChart",
  "components/model-usage": "ModelUsage",
  "components/scheduled-runs": "ScheduledRuns",
  "components/tool-calls-network": "ToolCallsNetwork",
  "components/trace-waterfall": "TraceWaterfall",
  "components/skeleton": "Skeleton",
  "components/spinner": "Spinner",
  "illustrations/empty-calendar": "EmptyCalendar",
  "illustrations/enrichment-orbit": "EnrichmentOrbit",
  "illustrations/frost-cloud": "FrostCloud",
  "illustrations/ghosted-chat": "GhostedChat",
  "illustrations/glow-cloud": "GlowCloud",
  "illustrations/integration-beam": "IntegrationBeam",
  "illustrations/integration-grid": "IntegrationGrid",
  "illustrations/layer-stack": "LayerStack",
  "illustrations/lead-sourcing": "LeadSourcing",
  "illustrations/logo-cluster": "LogoCluster",
  "illustrations/model-wheel": "ModelWheel",
  "illustrations/region-dach": "RegionDach",
  "illustrations/side-folder": "SideFolder",
  "illustrations/tab-overload": "TabOverload",
  "motion/grid-background": "GridBackground",
  "motion/shimmer-loader": "Skeleton",
};
const FIXTURES: Readonly<Record<string, string>> = {
  "components/badge": "BadgeExample",
  "components/button": "ButtonExample",
  "components/dropdown-menu": "DropdownMenuExample",
  "components/switch": "SwitchExample",
};
const FIXTURE_PATH = "components/catalog/PreviewFixtures.tsx";
// This source is still available in the inspector. Never import its unbuildable module.
const BROKEN: Readonly<Record<string, string>> = {
  "illustrations/model-menu": "Its hoisted stylesheet interpolates a value; the static CSP transform cannot move it.",
  "components/billing-schedule": "The vendored demo attempts to reassign a constant.",
};

function standaloneExport(id: string, source: string): string | undefined {
  const { program, module } = parseSync("index.tsx", source);
  const namedDemo = module.staticExports.flatMap(({ entries }) => entries)
    .find(({ isType, exportName }) => !isType && exportName.name?.endsWith("Demo"))?.exportName.name;
  if (namedDemo) return namedDemo;
  // The simple demo-only examples often export a zero-argument function named after the item.
  // Do not guess at signatures or call helpers/compound components with missing inputs.
  for (const statement of program.body) {
    if (statement.type !== "ExportNamedDeclaration") continue;
    const fn = statement.declaration;
    if (fn?.type === "FunctionDeclaration" && !fn.async && !fn.generator && !fn.params.length
        && fn.id && fn.id.name.toLowerCase() === id.replaceAll("-", "")) return fn.id.name;
  }
}

export function catalogIndexPlugin(root: string): Plugin {
  const src = join(root, "src");
  const vendor = join(root, "vendor/tavrix");
  const manifest = join(vendor, "catalog.json");
  return {
    name: "herdview-catalog-index",
    resolveId(id) {
      if (id === ASSET_ID) return RESOLVED_ID;
    },
    load(id) {
      if (id !== RESOLVED_ID) return;
      const used = new Set<string>();
      const scan = (dir: string) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          const path = join(dir, entry.name);
          if (entry.isDirectory()) scan(path);
          else if (/\.[cm]?[jt]sx?$/.test(entry.name) && path !== join(src, FIXTURE_PATH)) {
            this.addWatchFile(path);
            for (const key of tavrixImports(path, readFileSync(path, "utf8"))) used.add(key);
          }
        }
      };
      scan(src);
      this.addWatchFile(manifest);
      const blockedPath = join(vendor, "BROKEN.json");
      this.addWatchFile(blockedPath);
      const blocked: Record<string, string> = { ...JSON.parse(readFileSync(blockedPath, "utf8")), ...BROKEN };
      const items: { section: string; id: string }[] = JSON.parse(readFileSync(manifest, "utf8"));
      const index = items.map(({ section, id }) => {
        const key = `${section}/${id}`;
        const dir = join(vendor, "code", key);
        const base = `/vendor/tavrix/code/${key}`;
        const read = (name: string) => {
          const path = join(dir, name);
          if (!existsSync(path)) return "";
          this.addWatchFile(path);
          return readFileSync(path, "utf8").trim();
        };
        const source = read("index.tsx");
        if (!source) return undefined;
        if (blocked[key]) return `${JSON.stringify(key)}:{reason:${JSON.stringify(blocked[key])}}`;
        const fixture = FIXTURES[key];
        // TavrixUI demos export `default` (47) or only a named `<Name>Demo` (10):
        // a demo file alone does not promise a default export, so take what the file really exports and fall
        // back to the reviewed export of index.tsx only when the demo has neither.
        const demoSource = read("demo.tsx");
        const demoExport = demoSource ? /^export default\b/m.test(demoSource) ? "default" : standaloneExport(id, demoSource) : undefined;
        // Keep the app interaction fixture for the dropdown workbench recipe.
        const useFixture = !demoExport || key === "components/dropdown-menu" ? fixture : undefined;
        const exportName = (useFixture || undefined) ?? demoExport ?? STANDALONE[key] ?? standaloneExport(id, source);
        if (!exportName) return `${JSON.stringify(key)}:{}`;
        const entry = JSON.stringify(useFixture ? `/src/${FIXTURE_PATH}` : `${base}/${demoExport ? "demo" : "index"}.tsx`);
        const sheets = ["index.css", ...(!useFixture && demoExport ? ["demo.css"] : [])].filter(read);
        const css = sheets.length ? `,css:()=>Promise.all([${sheets.map((name) => `import(${JSON.stringify(`${base}/${name}`)})`).join(",")}])` : "";
        return `${JSON.stringify(key)}:{load:()=>import(${entry}),exportName:${JSON.stringify(exportName)},demo:${Boolean(useFixture) || Boolean(demoExport) || exportName.endsWith("Demo")}${css}}`;
      }).filter(Boolean);
      return `export const usedKeys = ${JSON.stringify([...used].sort())};\nexport const previews = {${index.join(",\n")}};`;
    },
    configureServer(server) {
      // Recompute the index for import edits, including files outside the active dev route.
      const refreshIndex = (event: string, path: string) => {
        if (!["add", "change", "unlink"].includes(event) || !path.startsWith(`${src}/`)
            || !/\.[cm]?[jt]sx?$/.test(path) || path === join(src, FIXTURE_PATH)) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED_ID);
        if (!mod) return;
        server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: "full-reload" });
      };
      server.watcher.on("all", refreshIndex);
      server.httpServer?.once("close", () => server.watcher.off("all", refreshIndex));
    },
  };
}

/*
 * TavrixUI keeps some items' styles in a
 * React-hoisted `<style href precedence>` element inside item TSX files, with an index.css that
 * is only a comment. A <style> element is an inline style: the cloud Gateway serves the app under
 * `style-src 'self'` (src/cloud/static.ts), which blocks it, so those items would lose every rule there.
 * The vendored files stay byte-identical to upstream; the build moves the hoisted text into a CSS
 * chunk instead — the same rules, loaded as a file, which every CSP in the product allows.
 */
const HOISTED_STYLE = /<style href="[^"]+" precedence="default">\s*\{(\w+)\}\s*<\/style>/g;
const STYLE_VIRTUAL = "/@hv-vendor-style";
const VENDOR_KEYS = "(?:components|blocks|screens|illustrations|motion)/[a-z0-9-]+";

/** One vendored file: its hoisted styles as CSS, and the file without the <style> element and its text. */
export function vendorHoistedStyles(source: string, key: string): { css: string; code: string } | null {
  let css = "";
  let code = source;
  for (const match of [...source.matchAll(HOISTED_STYLE)]) {
    // The text is a template literal or, since TavrixUI 7a8b511 (integration-picker), a plain string literal.
    const declaration = new RegExp(`const ${match[1]}\\s*=\\s*(?:/\\*\\s*css\\s*\\*/\\s*)?(?:\`([^\`]*)\`|'([^']*)'|"([^"]*)");?`);
    const found = declaration.exec(code);
    const text = found?.[1] ?? found?.[2] ?? found?.[3];
    // A style the file does not carry as plain text (built elsewhere, or interpolated at runtime)
    // is left alone: the files that do so are Catalog-only items, never on the app's path.
    if (!text?.trim() || /\$\{/.test(text)) return null;
    css += `${text.trim()}\n`;
    // A fragment stands in for the element: valid both as a JSX child and as a component's only return value.
    code = code.replace(declaration, "").replace(match[0], "<></>");
  }
  if (!css) return null;
  return { css, code: `import "${STYLE_VIRTUAL}/${key}.css";\n${code}` };
}

export function vendorHoistedStylePlugin(root: string): Plugin {
  const vendor = `${join(root, "vendor/tavrix/code")}/`;
  const styles = new Map<string, string>();
  return {
    name: "herdview-vendor-hoisted-styles",
    enforce: "pre",
    resolveId(id) {
      const match = id.startsWith(`${STYLE_VIRTUAL}/`) ? /^\/@hv-vendor-style\/(.+\.css)$/.exec(id) : null;
      return match ? `\0hv-vendor-style/${match[1]}` : null;
    },
    load(id) {
      const match = /^\0hv-vendor-style\/(.+)\.css$/.exec(id);
      return match ? (styles.get(match[1]) ?? "") : null;
    },
    transform(source, id) {
      const file = id.split("?")[0];
      if (!file.startsWith(vendor)) return null;
      const match = new RegExp(`(?:^|/)(${VENDOR_KEYS})/(.+)\\.tsx$`).exec(file);
      if (!match) return null;
      const key = `${match[1]}/${match[2]}`;
      const moved = vendorHoistedStyles(source, key);
      if (!moved) return null;
      styles.set(key, moved.css);
      return { code: moved.code, map: null };
    },
  };
}

/*
 * TavrixUI documents every catalog item in ONE `docs.json` (vendor/tavrix/docs.json: 1 489 901 B, 347 206 B gz at
 * 7a8b511 — a chunk as large as the whole app entry). The Catalog shows one item at a time, so since 10/12/2026 the
 * build splits that file per item instead of shipping it whole:
 *   - `virtual:tavrix-docs-index` maps every `section/id` to its documentation. The app imports the index when the
 *     first item is opened; nothing of it sits in the entry or in the Catalog view's chunk (test/catalog-imports.test.ts
 *     refuses a `src/` import of docs.json and bounds each item's chunk).
 *   - `virtual:tavrix-doc/<section>/<id>` is that item's documentation alone: measured on the image, 859 B gz for the
 *     smallest, 1 952 B median, 5 226 B for the largest (screens/agent-thread) — against 347 KB for the whole file.
 * A build emits each item's module text as a content-hashed asset (`assets/tavrix-doc-<section>-<id>-<hash>.js`,
 * nothing but `export default {…}`) and writes its URL into the index, so the app imports by URL and "Read again"
 * can ask for the same file under a new query. That is deliberate: a browser does not re-fetch a module whose
 * import failed (measured 10/12/2026 — Firefox 152 and Chrome 150 both answer the second `import()` of the same
 * URL from the failed module map, without a request). An asset, not an emitted chunk: a chunk Rolldown may
 * tree-shake to nothing (nobody imports its export) and it counts as an entry, which `shellPlugin` (vite.config.ts)
 * would put in the service worker's install-time precache — these files are opened one item at a time and belong
 * in the runtime cache only. Since 11/12/2026 the index is an asset too, named after its content, and
 * `virtual:tavrix-docs-url` says where it is — so that "Read again" can ask for a new copy of the index as well
 * (it used to be a chunk reached by `import("virtual:tavrix-docs-index")`, which the same rule left poisoned for
 * good after one failed fetch). The index stores each item's URL relative to itself, so the two move together
 * under any base. The dev server has no such URLs; there the index holds the loader itself and the module's URL
 * is built from the dev server's own id (`/@id/__x00__…`). Vite's SSR runner cannot import a URL at all: there
 * `virtual:tavrix-docs-url` hands the loader over. The vendor file stays byte-identical; it is only read here.
 */
const DOCS_FILE = join("vendor", "tavrix", "docs.json");
export const DOCS_INDEX_ID = "virtual:tavrix-docs-index";
export const DOCS_URL_ID = "virtual:tavrix-docs-url";
export const DOCS_MODULE_PREFIX = "virtual:tavrix-doc/";
const DOCS_KEY = /^(?:components|screens|blocks|illustrations|motion)\/[a-z0-9-]+$/;
const docsIndexResolved = `\0${DOCS_INDEX_ID}`;
const docsUrlResolved = `\0${DOCS_URL_ID}`;
const docsUrlLoaderResolved = `${docsUrlResolved}?loader`;
const docsModuleId = (key: string) => `\0${DOCS_MODULE_PREFIX}${key}`;
/** The dev server keeps a null byte in an id as this (vite's `wrapId`), so one virtual module can name another. */
const DEV_NULL_BYTE = "__x00__";

/** 12 hex digits of a module's text: stands in for its file name until the build knows it (see `generateBundle`). */
export function docDigest(source: string): string {
  return createHash("sha1").update(source).digest("hex").slice(0, 12);
}

/** The vendor file, validated: one object, every key a catalog `section/id`. Keys keep the file's own order. */
export function readTavrixDocs(root: string): { keys: string[]; docs: Record<string, unknown> } {
  const docs: unknown = JSON.parse(readFileSync(join(root, DOCS_FILE), "utf8"));
  if (!docs || typeof docs !== "object" || Array.isArray(docs)) throw new Error(`${DOCS_FILE}: expected one object keyed by section/id`);
  const record = docs as Record<string, unknown>;
  for (const key of Object.keys(record)) if (!DOCS_KEY.test(key)) throw new Error(`${DOCS_FILE}: "${key}" is not a section/id`);
  return { keys: Object.keys(record), docs: record };
}

/** One item's module text: its documentation and nothing else (the app normalises the shape; this stays plain data). */
export function docModuleSource(doc: unknown): string {
  return `export default ${JSON.stringify(doc)};\n`;
}

/** `tavrix-doc-components-button` — a file name a Network panel can be read by (the build appends its content hash). */
export const docChunkName = (key: string): string => `tavrix-doc-${key.replace("/", "-")}`;

/** The index module: `export const docs = { "<key>": <what urlOf(key) returns>, … }`. */
export function docsIndexSource(keys: readonly string[], urlOf: (key: string) => string): string {
  return `export const docs = {\n${keys.map((key) => `${JSON.stringify(key)}: ${urlOf(key)}`).join(",\n")},\n};\n`;
}

/** What the hooks below need of the bundler's plugin context (vite does not re-export that type under its own name). */
type EmitContext = {
  addWatchFile(file: string): unknown;
  emitFile(file: { type: "asset"; name: string; source: string }): string;
  getFileName(referenceId: string): string;
  environment?: { name?: string; config?: { consumer?: string } };
};

export function tavrixDocsPlugin(root: string): Plugin {
  const file = join(root, DOCS_FILE);
  let build = false;
  let read = false;
  let keys: string[] = [];
  let docs: Record<string, unknown> = {};
  const refs = new Map<string, string>();
  let indexRef: string | null = null;
  /** Read and validate the vendor file once per build; in dev again after it changed. */
  const ensureRead = function (this: EmitContext) {
    this.addWatchFile(file);
    if (read) return;
    ({ keys, docs } = readTavrixDocs(root));
    read = true;
  };
  return {
    name: "herdview-tavrix-docs",
    configResolved(config) {
      build = config.command === "build";
    },
    buildStart() {
      // One asset per item, named after it. Re-emitted per build: a reference id lives for one build only.
      if (!build) return;
      ensureRead.call(this);
      for (const key of keys) refs.set(key, this.emitFile({ type: "asset", name: `${docChunkName(key)}.js`, source: docModuleSource(docs[key]) }));
      // The index is emitted before any file name exists, so each item's digest stands in for its URL: the hash in
      // the index's own name then follows the content of every item, and a cached index can never point at a file
      // of an older build. `generateBundle` swaps the digests for the names.
      indexRef = this.emitFile({ type: "asset", name: "tavrix-docs-index.js", source: docsIndexSource(keys, (key) => JSON.stringify(docDigest(docModuleSource(docs[key])))) });
    },
    generateBundle(_options, bundle) {
      if (indexRef === null) return;
      const indexFile = this.getFileName(indexRef);
      const index = bundle[indexFile];
      if (!index || index.type !== "asset") return;
      const dir = posix.dirname(indexFile);
      index.source = docsIndexSource(keys, (key) => JSON.stringify(posix.relative(dir, this.getFileName(refs.get(key)!))));
    },
    resolveId(id) {
      if (id === DOCS_URL_ID) {
        // Under Vite's SSR runner (the tests) no URL can be imported: the loader is handed over instead.
        const environment = this.environment;
        return environment?.config?.consumer === "server" || environment?.name === "ssr" ? docsUrlLoaderResolved : docsUrlResolved;
      }
      if (id === DOCS_INDEX_ID) return docsIndexResolved;
      if (!id.startsWith(DOCS_MODULE_PREFIX)) return null;
      const key = id.slice(DOCS_MODULE_PREFIX.length);
      ensureRead.call(this);
      return DOCS_KEY.test(key) && Object.hasOwn(docs, key) ? docsModuleId(key) : null;
    },
    load(id) {
      // Where the index is: the path a build names it by (`/assets/tavrix-docs-index-<hash>.js`, with the
      // deployment's base in it), or the dev server's URL of it — a URL either way, so a failed import can be asked
      // for again under `?retry=n`.
      if (id === docsUrlResolved) {
        return build && indexRef
          ? `export default import.meta.ROLLUP_FILE_URL_${indexRef};\n`
          : `const index = ${JSON.stringify(`${DEV_NULL_BYTE}${DOCS_INDEX_ID}`)};\nexport default new URL(index, import.meta.url).href;\n`;
      }
      if (id === docsUrlLoaderResolved) return `export default () => import(${JSON.stringify(DOCS_INDEX_ID)});\n`;
      if (id === docsIndexResolved) {
        ensureRead.call(this);
        // In a build the index is an asset (above); importing the module here would make a chunk of every item again.
        if (build) throw new Error(`${DOCS_INDEX_ID} is an asset in a build: take its location from ${DOCS_URL_ID}`);
        return docsIndexSource(keys, (key) => `() => import(${JSON.stringify(`${DOCS_MODULE_PREFIX}${key}`)})`);
      }
      if (!id.startsWith(`\0${DOCS_MODULE_PREFIX}`)) return null;
      ensureRead.call(this);
      const key = id.slice(1 + DOCS_MODULE_PREFIX.length);
      return Object.hasOwn(docs, key) ? docModuleSource(docs[key]) : null;
    },
    configureServer(server) {
      // A changed docs.json is re-read, and the index (the map every item module hangs from) is dropped with it.
      const refresh = (event: string, path: string) => {
        if (!["add", "change", "unlink"].includes(event) || path !== file) return;
        read = false;
        const mod = server.moduleGraph.getModuleById(docsIndexResolved);
        if (!mod) return;
        server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: "full-reload" });
      };
      server.watcher.on("all", refresh);
      server.httpServer?.once("close", () => server.watcher.off("all", refresh));
    },
  };
}

/** gzip -9 of a module's source, the unit the chunk budgets are written in. */
export const gzBytes = (source: string | Buffer): number => gzipSync(Buffer.isBuffer(source) ? source : Buffer.from(source, "utf8"), { level: 9 }).length;
