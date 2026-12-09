import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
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
