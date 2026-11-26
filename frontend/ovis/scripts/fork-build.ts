import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";
import { FORK_BUILD_META } from "../src/lib/fork.ts";
import { buildId } from "./build-id.ts";

/** public/sw.js's one marker line; the fork build serves the worker with it rewritten (src/lib/fork.ts HERDGATE_FORK is the bundler's copy of the same fact). */
export const SW_FORK_MARKER = "const HERDGATE_FORK = false;";
const FORKED_MARKER = "const HERDGATE_FORK = true;";
const BUILD_LINE = /^const BUILD = "([0-9a-f]+)";$/m;

/**
 * The fork worker's own bytes, for the build id: public/sw.js with its marker rewritten, as the build serves it
 * otherwise. Its two stamped lines (`BUILD`, `BUILD_FILES`) are left as the source holds them: the id must not be a
 * function of itself. Exactly one marker, or there is no build.
 */
export function forkWorkerSource(source: string): string {
  const at = source.indexOf(SW_FORK_MARKER);
  if (at === -1 || source.indexOf(SW_FORK_MARKER, at + 1) !== -1) throw new Error(`public/sw.js must hold exactly one \`${SW_FORK_MARKER}\` line`);
  return source.replace(SW_FORK_MARKER, () => FORKED_MARKER);
}

/**
 * The shell with the page's build id: one `<meta name="herdgate-fork-build">` right after `<head>`, read by the page at
 * module load (src/lib/fork.ts servedBuildId). index.html is the one served file that is not named after its contents
 * and that the worker's navigation handler fetches from the network first (public/sw.js), so a page never carries a
 * stale id: the id is not written into any content-named chunk, whose bytes would then change under an unchanged URL.
 * The template carries no such meta: a second stamp is an error.
 */
export function stampShell(html: string, id: string): string {
  if (!/^[0-9a-f]{12}$/.test(id)) throw new Error(`not a build id: ${id}`);
  const head = html.indexOf("<head>");
  if (head === -1 || html.indexOf("<head>", head + 1) !== -1) throw new Error("index.html must hold exactly one <head> tag");
  if (html.includes(`name="${FORK_BUILD_META}"`)) throw new Error(`index.html already carries a ${FORK_BUILD_META} meta`);
  const at = head + "<head>".length;
  return `${html.slice(0, at)}\n    <meta name="${FORK_BUILD_META}" content="${id}" />${html.slice(at)}`;
}

/**
 * Herdgate's fork build (docs/specs/2026-11-26-ovis-f3-f5-delivery.md F3 item 4): after vite:build-html put the shell
 * into the bundle, the page's build id is stamped into it, from the one computation serviceWorkerBuild runs for the
 * worker's `BUILD` (buildId over the finished bundle's file names and the fork worker's own bytes); in writeBundle the
 * worker's marker is rewritten and its `BUILD` is checked against the page's. A build without the marker is refused.
 */
export function forkBuild(): Plugin {
  let publicDir = "";
  let forkBuildId = "";
  return {
    name: "herdgate-fork-build",
    apply: "build",
    enforce: "post",
    configResolved(config) { publicDir = config.publicDir; },
    generateBundle: { order: "post", handler(_options, bundle) {
      const worker = forkWorkerSource(readFileSync(join(publicDir, "sw.js"), "utf8"));
      forkBuildId = buildId(Object.keys(bundle), worker);
      const shell = bundle["index.html"];
      if (!shell || shell.type !== "asset") throw new Error("index.html is not in the bundle: the fork build stamps the page's build id into the shell after vite:build-html");
      shell.source = stampShell(String(shell.source), forkBuildId);
    } },
    writeBundle(options) {
      const path = options.dir ? join(options.dir, "sw.js") : null;
      if (!path || !existsSync(path)) return;
      const source = readFileSync(path, "utf8");
      // serviceWorkerBuild (earlier in the series) stamped BUILD from the same computation: the page and the worker must agree
      const workerBuild = BUILD_LINE.exec(source)?.[1];
      if (workerBuild !== forkBuildId) throw new Error(`the worker's BUILD (${workerBuild ?? "unstamped"}) and the page's fork build id (${forkBuildId}) differ`);
      writeFileSync(path, forkWorkerSource(source));
    },
  };
}
