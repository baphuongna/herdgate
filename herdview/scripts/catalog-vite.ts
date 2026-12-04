import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parseSync, Visitor, type Plugin } from "vite";

const ASSET_ID = "virtual:herdview-catalog-index";
const RESOLVED_ID = `\0${ASSET_ID}`;

/** Runtime imports only. Parsing TSX avoids counting mentions in text or comments. */
export function confluenceImports(filename: string, source: string): string[] {
  const { program, module } = parseSync(filename, source);
  const ids = new Set<string>();
  const add = (specifier: unknown) => {
    const key = typeof specifier === "string"
      ? /^@confluence\/(components|screens|blocks|illustrations|motion)\/[a-z0-9-]+(?=\/|$)/.exec(specifier)?.[0]
      : undefined;
    if (key) ids.add(key.slice("@confluence/".length));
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
  "components/billing-schedule": "The vendored demo attempts to reassign a constant.",
};

function standaloneExport(id: string, source: string): string | undefined {
  const { program, module } = parseSync("index.tsx", source);
  const namedDemo = module.staticExports.flatMap(({ entries }) => entries)
    .find(({ isType, exportName }) => !isType && exportName.name?.endsWith("Demo"))?.exportName.name;
  if (namedDemo) return namedDemo;
  // The simple Pro examples often export a zero-argument function named after the item.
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
  const vendor = join(root, "vendor/confluence");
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
            for (const key of confluenceImports(path, readFileSync(path, "utf8"))) used.add(key);
          }
        }
      };
      scan(src);
      this.addWatchFile(manifest);
      const items: { section: string; id: string }[] = JSON.parse(readFileSync(manifest, "utf8"));
      const index = items.map(({ section, id }) => {
        const key = `${section}/${id}`;
        const dir = join(vendor, "code", key);
        const base = `/vendor/confluence/code/${key}`;
        const read = (name: string) => {
          const path = join(dir, name);
          if (!existsSync(path)) return "";
          this.addWatchFile(path);
          return readFileSync(path, "utf8").trim();
        };
        const source = read("index.tsx");
        if (!source) return undefined;
        if (BROKEN[key]) return `${JSON.stringify(key)}:{reason:${JSON.stringify(BROKEN[key])}}`;
        const fixture = FIXTURES[key];
        // TavrixUI demos (the 2026-12-04 overwrite) export `default` (47) or only a named `<Name>Demo` (10):
        // a demo file alone does not promise a default export, so take what the file really exports and fall
        // back to the reviewed export of index.tsx only when the demo has neither.
        const demoSource = read("demo.tsx");
        const demoExport = demoSource ? /^export default\b/m.test(demoSource) ? "default" : standaloneExport(id, demoSource) : undefined;
        const exportName = fixture ?? demoExport ?? STANDALONE[key] ?? standaloneExport(id, source);
        if (!exportName) return `${JSON.stringify(key)}:{}`;
        const entry = JSON.stringify(fixture ? `/src/${FIXTURE_PATH}` : `${base}/${demoExport ? "demo" : "index"}.tsx`);
        const css = read("index.css") ? `,css:()=>import(${JSON.stringify(`${base}/index.css`)})` : "";
        return `${JSON.stringify(key)}:{load:()=>import(${entry}),exportName:${JSON.stringify(exportName)},demo:${Boolean(fixture) || Boolean(demoSource) || exportName.endsWith("Demo")}${css}}`;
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
