import { createReadStream, existsSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { catalogIndexPlugin } from "./scripts/catalog-vite.ts";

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

export default defineConfig({
  plugins: [react(), tailwindcss(), catalogIndexPlugin(here.replace(/\/$/, "")), vendorSourcePlugin],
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
  build: { outDir: "dist" },
});
