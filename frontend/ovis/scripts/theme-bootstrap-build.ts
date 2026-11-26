/**
 * The theme boot script (src/theme-bootstrap.ts) as the page loads it: one classic, blocking
 * <script src> in <head>, ahead of the stylesheet and the app's modules, so the saved theme is on
 * the document before anything is painted. A module, async or deferred script could run after the
 * first paint, and an inline one is refused by the app's `script-src 'self'`.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

// import.meta.url, not import.meta.dir: Vite bundles its config elsewhere and rewrites only the URL to this file's own
const ENTRY = fileURLToPath(new URL("../src/theme-bootstrap.ts", import.meta.url));
export const DEV_PATH = "@theme-bootstrap.js";

/** The one line of the entry that takes the regional relay redirect (src/theme-regional.ts). */
export const REGIONAL_IMPORT = 'import "./theme-regional.ts";';

/**
 * Herdgate's fork (docs/specs/2026-11-26-ovis-f3-f5-delivery.md F3 item 4; src/lib/fork.ts) has no regional relay: its
 * boot script is the entry without the line that takes that module, so the script holds none of the regional table and
 * the page never calls another origin. The entry must carry the line exactly once, or the build stops: a silently kept
 * redirect is worse than a failed build.
 */
export type ForkMode = boolean;

export async function bundleThemeBootstrap(entry: string = ENTRY, fork: ForkMode = false): Promise<string> {
  const source = readFileSync(entry, "utf8");
  if (fork && source.split(REGIONAL_IMPORT).length !== 2) throw new Error(`${entry} must carry \`${REGIONAL_IMPORT}\` exactly once`);
  const result = await Bun.build({ entrypoints: [entry], target: "browser", format: "iife", minify: true, plugins: fork ? [forkEntry] : [] });
  if (!result.success) throw new Error(`the theme boot script did not build:\n${result.logs.map(String).join("\n")}`);
  const [artifact] = result.outputs;
  if (!artifact || result.outputs.length !== 1) throw new Error(`the theme boot script built into ${result.outputs.length} files, not one`);
  return artifact.text();
}

/**
 * The fork's boot script takes src/theme-regional.ts as an empty module (it is not the entry: an entry replaced in place
 * bundles to nothing under Bun), so the script holds none of the regional table. The entry must still name that module
 * exactly once, or the build stops: a silently kept redirect is worse than a failed build.
 */
const forkEntry: import("bun").BunPlugin = {
  name: "herdgate-fork-theme-bootstrap",
  setup(build) {
    build.onLoad({ filter: /[\\/]src[\\/]theme-regional\.ts$/ }, () => ({ contents: "", loader: "ts" }));
  },
};

export function bootstrapFileName(source: string): string {
  return `assets/theme-bootstrap-${createHash("sha256").update(source).digest("hex").slice(0, 10)}.js`;
}

export function bootstrapUrl(base: string, file: string): string {
  if (base === "" || base === "./") return `./${file}`;
  return `${base.endsWith("/") ? base : `${base}/`}${file}`;
}

const TITLE_END = "</title>";

/**
 * The page with the script right after its <title>: below the theme-color meta it updates, above
 * the stylesheet and the module scripts Vite adds at the end of <head>.
 */
export function injectBootstrap(html: string, src: string): string {
  const at = html.indexOf(TITLE_END);
  if (at === -1) return html;
  const head = html.indexOf("</head>");
  if (html.indexOf(TITLE_END, at + 1) !== -1 || head === -1 || at > head) throw new Error(`index.html must hold exactly one ${TITLE_END} inside <head>`);
  const end = at + TITLE_END.length;
  return `${html.slice(0, end)}\n    <script src="${src}"></script>${html.slice(end)}`;
}

export function themeBootstrapBuild(entry: string = ENTRY, fork: ForkMode = false): Plugin {
  let base = "/";
  let command: "build" | "serve" = "build";
  let fileName = "";
  return {
    name: "theme-bootstrap-build",
    configResolved(config) { base = config.base; command = config.command; },
    async buildStart() {
      if (command !== "build") return;
      const source = await bundleThemeBootstrap(entry, fork);
      fileName = bootstrapFileName(source);
      this.emitFile({ type: "asset", fileName, source });
    },
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        if (request.url?.split("?")[0] !== `${base}${DEV_PATH}`) return next();
        try {
          response.setHeader("content-type", "text/javascript; charset=utf-8");
          response.setHeader("cache-control", "no-store");
          response.end(await bundleThemeBootstrap(entry, fork));
        } catch (error) {
          next(error);
        }
      });
    },
    transformIndexHtml: {
      // after Vite has written its own tags, which leaves a classic script it did not bundle as written
      order: "post",
      handler(html) {
        return injectBootstrap(html, command === "build" ? bootstrapUrl(base, fileName) : `${base}${DEV_PATH}`);
      },
    },
  };
}
