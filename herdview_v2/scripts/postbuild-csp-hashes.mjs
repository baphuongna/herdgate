// O9: the sha256 of every inline script of every prerendered document, written to ONE JSON file
// ({ "<route>": ["'sha256-…'", …] }) that the bridge handler (ticket 02) and the Gateway export
// (O7, ticket 11) both read. Never a looser policy: a route missing from the file gets bare `script-src 'self'`.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { inlineScriptHashes } from "../server/csp.ts";

/** Documents no visitor is served by a route: `_global-error` is the root-layout failure page. `_not-found` is NOT skipped: Next answers every unknown path with that one prerendered document, so a 404 needs its hashes too. */
const SKIPPED = ["_global-error"];

/** Every `.html` under `dir`, sorted so the output file is stable. */
export function htmlFiles(dir) {
  return readdirSync(dir)
    .sort()
    .flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return htmlFiles(path);
      return name.endsWith(".html") ? [path] : [];
    });
}

/** `.next/server/app/machines/_.html` → `/machines/_`; `index.html` → `/`. */
export function routeOf(appDir, file) {
  const rel = relative(appDir, file).replaceAll("\\", "/").replace(/\.html$/, "");
  const route = "/" + rel.replace(/(^|\/)index$/, "");
  return route === "/" ? "/" : route.replace(/\/$/, "");
}

/**
 * { route → hashes } for every prerendered document under `appDir`. Throws when there is none: a build without pages is a failed build.
 * @param {string} appDir
 * @returns {Record<string, string[]>}
 */
export function collectHashes(appDir) {
  const routes = {};
  for (const file of htmlFiles(appDir)) {
    if (SKIPPED.some((name) => file.includes(name))) continue;
    routes[routeOf(appDir, file)] = inlineScriptHashes(readFileSync(file, "utf8"));
  }
  if (Object.keys(routes).length === 0) throw new Error(`postbuild-csp-hashes: no prerendered HTML under ${appDir}`);
  return routes;
}

/**
 * Writes the file and returns what it wrote.
 * @param {{ appDir: string, outFile: string }} options
 * @returns {Record<string, string[]>}
 */
export function writeCspHashes({ appDir, outFile }) {
  const routes = collectHashes(appDir);
  writeFileSync(outFile, JSON.stringify(routes, null, 2) + "\n");
  return routes;
}
