import { createHash } from "node:crypto";
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { catalogIndexPlugin, tavrixDocsPlugin, vendorHoistedStylePlugin } from "./scripts/catalog-vite.ts";

/** herdview/ (the repository root's child, beside frontend/ and src/) */
const here = fileURLToPath(new URL(".", import.meta.url));
/** The vendored TavrixUI image (vendor/tavrix/UPSTREAM.md): read-only, never edited. */
const tavrix = `${here}vendor/tavrix/code`;
const vendorRoot = resolve(here, "vendor");
/** herdgate's protocol (src/protocol/*.ts): pure TypeScript with no Node import, the one source of truth for the envelope. */
const herdgate = `${here}../src`;
/** The catalog imports `react` from vendor/, where no node_modules sits above it: it resolves to this app's copy. */
const reactPath = `${here}node_modules/react`;

const VENDOR_TEXT_EXT = new Set([".tsx", ".ts", ".jsx", ".js", ".mjs", ".css", ".json", ".md", ".txt"]);

function serveVendorSourceMiddleware(req: IncomingMessage, res: ServerResponse, next: () => void): void {
  const url = req.url ? new URL(req.url, "http://herdview.local") : null;
  if (!url?.pathname.startsWith("/herdview/vendor/")) return next();
  let decoded: string;
  try {
    decoded = decodeURIComponent(url.pathname.slice("/herdview/vendor".length));
  } catch {
    res.writeHead(400).end("bad path");
    return;
  }
  const file = resolve(vendorRoot, "." + (decoded.startsWith("/") ? decoded : "/" + decoded));
  if (file !== vendorRoot && !file.startsWith(vendorRoot + sep)) {
    res.writeHead(403).end("forbidden");
    return;
  }
  if (!VENDOR_TEXT_EXT.has(extname(file).toLowerCase()) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404).end("not found");
    return;
  }
  res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "x-content-type-options": "nosniff" });
  createReadStream(file).pipe(res);
}

const vendorSourcePlugin: Plugin = {
  name: "herdview-vendor-source",
  configureServer(server) {
    server.middlewares.use(serveVendorSourceMiddleware);
  },
  configurePreviewServer(server) {
    server.middlewares.use(serveVendorSourceMiddleware);
  },
};

/*
 * O8-3d: `/lang-boot.ts` has to stay a module of its own — fetched from index.html in parallel with the entry and executed before
 * it, so a device that asks for Vietnamese gets the dictionary chunk without waiting for the entry — but Vite folds every module
 * script a page references into that page's entry. So index.html marks the tag `vite-ignore` (it keeps its place in <head>, ahead
 * of the entry tag Vite injects at the end of the head), the file is a named input below, and this hook points the tag at the chunk
 * that input produced. The dev server needs none of it: it serves the source path as written.
 */
const LANG_BOOT_TAG = /<script type="module"\s+src="\/lang-boot\.ts"\s*>/;
const LANG_BOOT_INPUT = "lang-boot";
/** The built index.html with the language boot pointed at its chunk; null when the tag is not in `html`. */
export function pointLangBootAtChunk(html: string, fileName: string): string | null {
  return LANG_BOOT_TAG.test(html) ? html.replace(LANG_BOOT_TAG, `<script type="module" crossorigin src="/${fileName}">`) : null;
}

function langBootPlugin(): Plugin {
  return {
    name: "herdview-lang-boot",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        const boot = Object.values(ctx.bundle ?? {}).find((item) => item.type === "chunk" && item.name === LANG_BOOT_INPUT);
        if (!boot) {
          if (LANG_BOOT_TAG.test(html)) this.error("index.html references /lang-boot.ts but the build produced no lang-boot chunk");
          return html;
        }
        const out = pointLangBootAtChunk(html, boot.fileName);
        if (out === null) this.error("index.html: the `/lang-boot.ts` script tag was not found after the build");
        return out;
      },
    },
  };
}

/*
 * App-shell manifest for the service worker (checklist I01, I02). The worker may not crawl the
 * network at install, so the build writes `/shell.json` — a version plus this build's exact hashed
 * files — and the worker precaches that list. The version hashes those names, so any deploy that
 * changes code or CSS changes the manifest; the worker file itself gets the same version appended,
 * which is what makes a browser install the new worker.
 *
 * There is one build. The worker respects `no-store` on an authenticated origin at runtime.
 */
const SHELL_STATIC = ["/index.html", "/manifest.webmanifest", "/offline.html", "/apple-touch-icon.png", "/icon-192.png", "/icon-512.png", "/icon-maskable-512.png"];

/**
 * The precache list: the static shell plus, per entry chunk, the chunk itself, what it imports statically and its
 * stylesheet. Lazy views (the catalog's demos, the live attach chunk) are *not* precached — the worker caches them the first
 * time they are actually needed, which is what keeps a cold install small (checklist I13).
 */
export function shellAssets(entries: readonly string[]): string[] {
  return [...SHELL_STATIC, ...entries.map((name) => `/${name}`)].sort();
}

/** From a rollup output bundle: each entry chunk with the chunks it imports statically and the CSS Vite reports for it. */
export function entryAssets(bundle: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const [name, item] of Object.entries(bundle)) {
    const chunk = item as { type?: string; isEntry?: boolean; imports?: string[]; viteMetadata?: { importedCss?: Set<string> } };
    if (chunk.type !== "chunk" || !chunk.isEntry) continue;
    out.push(name);
    // O8-3d: with two entries (the page and the language boot) the preload helper is a chunk of its own that both import. A page
    // cannot run without what its entry imports, so offline it has to come from the precache like the entry (the dictionary chunk
    // stays out: it is a dynamic import, fetched when a device asks for it).
    for (const imported of chunk.imports ?? []) out.push(imported);
    for (const css of chunk.viteMetadata?.importedCss ?? []) out.push(css);
  }
  return [...new Set(out)].sort(); // both entries import the helper: once
}

function shellPlugin(): Plugin {
  let version = "";
  return {
    name: "herdview-shell",
    generateBundle(_options, bundle) {
      const assets = shellAssets(entryAssets(bundle as unknown as Record<string, unknown>));
      version = createHash("sha256").update(assets.join("\n")).digest("hex").slice(0, 12);
      this.emitFile({ type: "asset", fileName: "shell.json", source: JSON.stringify({ version, assets }, null, 2) });
    },
    // `public/sw.js` is copied verbatim into the real outDir; the stamp makes two builds differ.
    writeBundle(options) {
      if (!version || !options.dir) return;
      const sw = join(options.dir, "sw.js");
      try {
        writeFileSync(sw, `${readFileSync(sw, "utf8")}\n/* shell ${version} */\n`, "utf8");
      } catch {
        /* a build without a public/ copy simply has no stamp */
      }
    },
  };
}

/** A verify run (scripts/verify.mjs) builds into its own --out directory and names its cache here: Vite 8
 *  keeps a per-project command lock at `<cacheDir>/lock`, so two runs in one checkout would otherwise refuse
 *  each other. Unset — `vite build` / `vite dev` by hand — keeps Vite's default. */
const cacheDir = process.env["HV_VITE_CACHE_DIR"] || undefined;

export default defineConfig({
  ...(cacheDir ? { cacheDir } : {}),
  plugins: [react(), tailwindcss(), catalogIndexPlugin(here.replace(/\/$/, "")), tavrixDocsPlugin(here.replace(/\/$/, "")), vendorHoistedStylePlugin(here.replace(/\/$/, "")), vendorSourcePlugin, langBootPlugin(), shellPlugin()],
  resolve: {
    alias: [
      { find: /^react(\/.*)?$/, replacement: `${reactPath}$1` },
      { find: /^@tavrix\//, replacement: `${tavrix}/` },
      { find: /^@herdgate\//, replacement: `${herdgate}/` },
      { find: /^@\//, replacement: `${here}src/` },
    ],
  },
  server: {
    port: 5174,
    // the protocol files live outside this app's root (the catalog is inside it)
    fs: { allow: [here, `${herdgate}/protocol`] },
    proxy: {
      // herdgate's cloud gate (`npm start` listens on :8787); HERDGATE_GATE_URL=http://host:port points elsewhere.
      // changeOrigin stays off: the gate compares the browser's Origin with the Host it receives.
      "/v1": { target: process.env["HERDGATE_GATE_URL"] ?? "http://localhost:8787", ws: true, changeOrigin: false },
      // the local bridge (node server/main.ts) runs the adapter core itself; HERDVIEW_URL=ws://host:port/ws points elsewhere.
      "/ws": { target: process.env["HERDVIEW_URL"] ?? "ws://127.0.0.1:7474", ws: true, changeOrigin: false },
      // the pairings the bridge's machine remembers (§14.O.3): same bridge as /ws, over HTTP
      "/herdview/credentials": { target: (process.env["HERDVIEW_URL"] ?? "ws://127.0.0.1:7474").replace(/^ws/, "http").replace(/\/ws$/, ""), changeOrigin: false },
    },
  },
  define: {
    // About section and the update chip show which build is running, without a network fetch.
    __HV_VERSION__: JSON.stringify(process.env["HV_BUILD_VERSION"] ?? "0.0.1"),
  },
  // O8-3d: the page plus the language boot as a named input, so `/lang-boot.ts` is a chunk of its own (langBootPlugin points
  // index.html's `vite-ignore` tag at it). Named like this, the page's own entry chunk is still `assets/index-*.js`.
  build: {
    outDir: "dist",
    rolldownOptions: { input: { index: resolve(here, "index.html"), [LANG_BOOT_INPUT]: resolve(here, "lang-boot.ts") } },
  },
});
