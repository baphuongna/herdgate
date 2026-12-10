// O9: sha256 of each inline script of each prerendered route, written to .next/csp-hashes.json.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { inlineScriptHashes } from "../server/csp.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const appDir = join(root, ".next", "server", "app");

function htmlFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return htmlFiles(path);
    return name.endsWith(".html") ? [path] : [];
  });
}

function routeOf(file: string): string {
  const rel = relative(appDir, file).replaceAll("\\", "/").replace(/\.html$/, "");
  const route = "/" + rel.replace(/(^|\/)index$/, "");
  return route === "/" ? "/" : route.replace(/\/$/, "");
}

const routes: Record<string, string[]> = {};
for (const file of htmlFiles(appDir)) {
  if (file.includes("_not-found") || file.includes("_global-error")) continue;
  routes[routeOf(file)] = inlineScriptHashes(readFileSync(file, "utf8"));
}
if (Object.keys(routes).length === 0) throw new Error(`postbuild: no prerendered HTML under ${appDir}`);
writeFileSync(join(root, ".next", "csp-hashes.json"), JSON.stringify(routes, null, 2) + "\n");
for (const [route, hashes] of Object.entries(routes)) console.log(`postbuild: ${route} -> ${hashes.length} inline script hashes`);
