import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/** test/ui/kit/ — this page's own root. */
const here = fileURLToPath(new URL(".", import.meta.url));
/** herdview/ (the app root: vendor catalog, src/, node_modules). */
const appRoot = resolve(here, "..", "..", "..");
/** The vendored Confluence UI code (vendor/confluence/UPSTREAM.md): read-only, never edited. */
const confluence = resolve(appRoot, "vendor", "confluence", "code");
/** The catalog imports `react` from vendor/, so it resolves to this app's copy. */
const reactPath = resolve(appRoot, "node_modules", "react");

export default defineConfig({
  root: here,
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: /^react(\/.*)?$/, replacement: `${reactPath}$1` },
      { find: /^@confluence\//, replacement: `${confluence}/` },
      { find: /^@\//, replacement: `${resolve(appRoot, "src")}/` },
    ],
  },
  server: {
    fs: { allow: [appRoot] },
  },
});
