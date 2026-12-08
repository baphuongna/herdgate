import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/** test/ui/kit/ — this page's own root. */
const here = fileURLToPath(new URL(".", import.meta.url));
/** herdview/ (the app root: vendor catalog, src/, node_modules). */
const appRoot = resolve(here, "..", "..", "..");
/** The vendored TavrixUI code (vendor/tavrix/UPSTREAM.md): read-only, never edited. */
const tavrix = resolve(appRoot, "vendor", "tavrix", "code");
/** The catalog imports `react` from vendor/, so it resolves to this app's copy. */
const reactPath = resolve(appRoot, "node_modules", "react");

// The kit build is run by scripts/verify.mjs too: the same HV_VITE_CACHE_DIR law as the app's vite.config.ts.
const cacheDir = process.env["HV_VITE_CACHE_DIR"] || undefined;

export default defineConfig({
  root: here,
  ...(cacheDir ? { cacheDir } : {}),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: /^react(\/.*)?$/, replacement: `${reactPath}$1` },
      { find: /^@tavrix\//, replacement: `${tavrix}/` },
      { find: /^@\//, replacement: `${resolve(appRoot, "src")}/` },
    ],
  },
  server: {
    fs: { allow: [appRoot] },
  },
});
