import { buildXtermSource } from "./scripts/build-xterm.ts";
import { compressedAssets } from "./scripts/compressed-assets.ts";
import { forkBuild, forkWorkerSource } from "./scripts/fork-build.ts";
import { herdgateBrandBuild } from "./scripts/herdgate-brand-build.ts";
import { serviceWorkerBuild } from "./scripts/service-worker-build.ts";
import { themeBootstrapBuild } from "./scripts/theme-bootstrap-build.ts";
import { defineConfig, normalizePath, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const patchedXtermSource = normalizePath(buildXtermSource(fileURLToPath(new URL(".", import.meta.url))));

let revision: string | null = null;
try { revision = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8", timeout: 5000, stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch {}
// whether the tree differs from that commit, an untracked (not ignored) file included: it can go into the build, so such a
// build is not that revision (server/app-revision.ts trusts no dirty one)
let dirty = true;
try { dirty = execFileSync("git", ["status", "--porcelain", "--untracked-files=normal"], { encoding: "utf8", timeout: 5000, stdio: ["ignore", "pipe", "ignore"] }).trim() !== ""; } catch { /* non-Git build: unverified */ }

// agentSvgMarks.ts carries LobeHub Icons paths (MIT): their notice ships with every built client
const thirdPartyNotices: Plugin = {
  name: "third-party-notices",
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "THIRD_PARTY_NOTICES.md", source: readFileSync("THIRD_PARTY_NOTICES.md", "utf8") });
  },
};

const buildRevision: Plugin = {
  name: "build-revision",
  generateBundle() {
    if (revision !== null) this.emitFile({ type: "asset", fileName: "build.json", source: `${JSON.stringify({ revision, dirty })}\n` });
  },
};

/**
 * Herdgate's fork build (docs/specs/2026-11-26-ovis-f3-f5-delivery.md F3 item 4): named by `HERDGATE_FORK_BUILD=1` in the
 * environment of scripts/frontend/build-frontend.sh's fork mode alone. It defines `__HERDGATE_FORK__` for the bundle
 * (src/lib/fork.ts); after bundling, scripts/fork-build.ts stamps the page's build id into index.html and rewrites the one
 * marker line of public/sw.js after serviceWorkerBuild has stamped its lines. The build id is `buildId` over the finished
 * bundle's file names and the fork worker's own bytes (scripts/build-id.ts), the one computation serviceWorkerBuild runs
 * for sw.js's `BUILD`: the page (src/lib/fork.ts `servedBuildId`, the page's side of the worker handshake) and the worker
 * carry one value from one computation. It is not a `define` (it depends on the output's content-addressed names, which a
 * define would change) and it is not written into a content-named chunk (its bytes would change under an unchanged URL,
 * and the entry is imported by other chunks, so its name could not follow): it rides in index.html, the one served file
 * that is not named after its contents and that the worker fetches from the network first. The build fails if the page's
 * stamp and the worker's `BUILD` ever disagree.
 */
const HERDGATE_FORK = process.env["HERDGATE_FORK_BUILD"] === "1";
/** The fork worker's own bytes for the id (scripts/fork-build.ts); the app build hands nothing (upstream's computation). */
const forkWorker = (publicDir: string) => forkWorkerSource(readFileSync(join(publicDir, "sw.js"), "utf8"));

export default defineConfig(async ({ mode }) => ({
  // the theme boot script is emitted before compressedAssets and serviceWorkerBuild read the bundle
  plugins: [react(), thirdPartyNotices, buildRevision, themeBootstrapBuild(undefined, HERDGATE_FORK), compressedAssets(),
    ...(HERDGATE_FORK ? [herdgateBrandBuild()] : []),
    serviceWorkerBuild(mode === "shell", HERDGATE_FORK ? forkWorker : undefined), ...(HERDGATE_FORK ? [forkBuild()] : []),
    ...(mode === "shell" ? [(await import("./scripts/shell-build.ts")).shellBuild()] : [])],
  define: {
    __APP_REVISION__: JSON.stringify(revision),
    __APP_VERSION__: JSON.stringify((JSON.parse(readFileSync("package.json", "utf8")) as { version: string }).version),
    // test hooks (src/lib/crashProbe.ts): on only in the browser lane's demo build (scripts/demo-build.ts)
    __HERDR_TEST_HOOKS__: JSON.stringify(process.env["HERDR_TEST_HOOKS"] === "1"),
    // Herdgate's fork build (src/lib/fork.ts): on only in the fork mode of the build, never from a runtime input
    __HERDGATE_FORK__: JSON.stringify(HERDGATE_FORK),
  },
  server: {
    port: 5173,
    proxy: {
      // not the string shorthand: Vite gives that changeOrigin, and the server's same-origin check
      // compares the browser's Origin (:5173) with the Host it was sent, which must stay :5173
      "/api": { target: "http://localhost:7317", changeOrigin: false },
      "/ws": { target: "ws://localhost:7317", ws: true },
    },
  },
  // Keep Vite 6's syntax targets when changing the bundler, including installed mobile clients.
  build: { outDir: mode === "shell" ? "dist-shell" : "dist", target: ["es2020", "edge88", "firefox78", "chrome87", "safari14"] },
  // The Bun patch targets xterm's readable source, not its minified distribution. Build that
  // source so dev, production and the website use the same reviewed IME backport.
  resolve: { alias: [
    { find: /^@xterm\/xterm$/, replacement: `${patchedXtermSource}/browser/public/Terminal.js` },
    { find: /^browser\//, replacement: `${patchedXtermSource}/browser/` },
    { find: /^common\//, replacement: `${patchedXtermSource}/common/` },
    { find: /^vs\/nls$/, replacement: `${patchedXtermSource}/vs/patches/nls.js` },
    { find: /^vs\//, replacement: `${patchedXtermSource}/vs/` },
    { find: "@shared", replacement: new URL("./shared", import.meta.url).pathname },
  ] },
}));
