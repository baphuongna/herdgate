import { createHash } from "node:crypto";
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { catalogIndexPlugin, vendorHoistedStylePlugin } from "./scripts/catalog-vite.ts";

/** herdview/ (the repository root's child, beside frontend/ and src/) */
const here = fileURLToPath(new URL(".", import.meta.url));
/** The vendored Confluence UI image (vendor/confluence/UPSTREAM.md): read-only, never edited. */
const confluence = `${here}vendor/confluence/code`;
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
 * App-shell manifest for the service worker (checklist I01, I02). The worker may not crawl the
 * network at install, so the build writes `/shell.json` — a version plus this build's exact hashed
 * files — and the worker precaches that list. The version hashes those names, so any deploy that
 * changes code or CSS changes the manifest; the worker file itself gets the same version appended,
 * which is what makes a browser install the new worker.
 *
 * Skipped for the remote-operator build (`VITE_HERDVIEW_OPERATOR=1`): `server/operator.ts` serves
 * the app under `default-src 'none'` with `private, no-store`, and an installable shell cache there
 * would fight that policy. Nothing is registered in the browser either (`src/lib/client/shell.ts`).
 */
const SHELL_STATIC = ["/index.html", "/manifest.webmanifest", "/offline.html", "/apple-touch-icon.png", "/icon-192.png", "/icon-512.png", "/icon-maskable-512.png"];

/**
 * The precache list: the static shell plus the entry chunk and its stylesheet. Lazy views (the
 * catalog's demos, the live attach chunk) are *not* precached — the worker caches them the first
 * time they are actually needed, which is what keeps a cold install small (checklist I13).
 */
export function shellAssets(entries: readonly string[]): string[] {
  return [...SHELL_STATIC, ...entries.map((name) => `/${name}`)].sort();
}

/** Entry JS plus the CSS Vite reports for it, from a rollup output bundle. */
function entryAssets(bundle: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const [name, item] of Object.entries(bundle)) {
    const chunk = item as { type?: string; isEntry?: boolean; viteMetadata?: { importedCss?: Set<string> } };
    if (chunk.type !== "chunk" || !chunk.isEntry) continue;
    out.push(name);
    for (const css of chunk.viteMetadata?.importedCss ?? []) out.push(css);
  }
  return out.sort();
}

function shellPlugin(root: string, operator: boolean): Plugin {
  let version = "";
  let assets: string[] = [];
  return {
    name: "herdview-shell",
    generateBundle(_options, bundle) {
      if (operator) return;
      assets = shellAssets(entryAssets(bundle as unknown as Record<string, unknown>));
      version = createHash("sha256").update(assets.join("\n")).digest("hex").slice(0, 12);
      this.emitFile({ type: "asset", fileName: "shell.json", source: JSON.stringify({ version, assets }, null, 2) });
    },
    // `public/sw.js` is copied verbatim into the real outDir; the stamp makes two builds differ.
    writeBundle(options) {
      if (operator || !version || !options.dir) return;
      const sw = join(options.dir, "sw.js");
      try {
        writeFileSync(sw, `${readFileSync(sw, "utf8")}\n/* shell ${version} */\n`, "utf8");
      } catch {
        /* a build without a public/ copy simply has no stamp */
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), catalogIndexPlugin(here.replace(/\/$/, "")), vendorHoistedStylePlugin(here.replace(/\/$/, "")), vendorSourcePlugin, shellPlugin(here.replace(/\/$/, ""), process.env["VITE_HERDVIEW_OPERATOR"] === "1")],
  resolve: {
    alias: [
      { find: /^react(\/.*)?$/, replacement: `${reactPath}$1` },
      { find: /^@confluence\//, replacement: `${confluence}/` },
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
    },
  },
  define: {
    // About section and the update chip show which build is running, without a network fetch.
    __HV_VERSION__: JSON.stringify(process.env["HV_BUILD_VERSION"] ?? "0.0.1"),
  },
  build: { outDir: "dist" },
});
