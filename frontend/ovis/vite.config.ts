import { buildXtermSource } from "./scripts/build-xterm.ts";
import { compressedAssets } from "./scripts/compressed-assets.ts";
import { buildId, serviceWorkerBuild } from "./scripts/service-worker-build.ts";
import { themeBootstrapBuild } from "./scripts/theme-bootstrap-build.ts";
import { defineConfig, normalizePath, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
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
 * (src/lib/fork.ts); after bundling it stamps the page with the build id the worker will carry and rewrites the one
 * marker line of public/sw.js after Vite has copied it, the way serviceWorkerBuild stamps its lines; a build without the
 * variable leaves both as they are, byte for byte.
 *
 * The build id is `buildId` over the finished bundle's file names, the same computation serviceWorkerBuild runs on the
 * same bundle for sw.js's `BUILD`: the page (src/lib/fork.ts `FORK_BUILD_ID`, the page's side of the worker handshake)
 * and the worker carry one value from one computation. It cannot be a `define`: the id depends on the output's content
 * hashes, which a define would change. The build fails if the page's stamp and the worker's ever disagree.
 */
const HERDGATE_FORK = process.env["HERDGATE_FORK_BUILD"] === "1";
const SW_FORK_MARKER = "const HERDGATE_FORK = false;";
/** src/lib/fork.ts FORK_BUILD_ID as the bundler emits it: one string literal, in one chunk. */
const FORK_BUILD_ID_PLACEHOLDER = /["'`]__HERDGATE_FORK_BUILD_ID__["'`]/g;
let forkBuildId = "";
const swForkBuild: Plugin = {
  name: "herdgate-fork-sw",
  apply: "build",
  generateBundle(_options, bundle) {
    if (!HERDGATE_FORK) return;
    forkBuildId = buildId(Object.keys(bundle));
    const chunks = Object.values(bundle).flatMap((item) => (item.type === "chunk" ? [item] : []));
    const holders = chunks.filter((chunk) => { const found = FORK_BUILD_ID_PLACEHOLDER.test(chunk.code); FORK_BUILD_ID_PLACEHOLDER.lastIndex = 0; return found; });
    if (holders.length !== 1) throw new Error(`src/lib/fork.ts FORK_BUILD_ID must be in exactly one chunk of the fork build; found ${holders.length}`);
    const chunk = holders[0]!;
    const count = chunk.code.match(FORK_BUILD_ID_PLACEHOLDER)?.length ?? 0;
    FORK_BUILD_ID_PLACEHOLDER.lastIndex = 0;
    if (count !== 1) throw new Error(`src/lib/fork.ts FORK_BUILD_ID must appear once in ${chunk.fileName}; found ${count}`);
    // the file is already named: the id is a function of the names, so stamping it here changes no name
    chunk.code = chunk.code.replace(FORK_BUILD_ID_PLACEHOLDER, () => JSON.stringify(forkBuildId));
  },
  writeBundle(options) {
    const path = options.dir ? join(options.dir, "sw.js") : null;
    if (!HERDGATE_FORK || !path || !existsSync(path)) return;
    const source = readFileSync(path, "utf8");
    const at = source.indexOf(SW_FORK_MARKER);
    if (at === -1 || source.indexOf(SW_FORK_MARKER, at + 1) !== -1) throw new Error(`public/sw.js must hold exactly one \`${SW_FORK_MARKER}\` line`);
    const stamped = source.replace(SW_FORK_MARKER, () => "const HERDGATE_FORK = true;");
    // serviceWorkerBuild (earlier in the series) has stamped BUILD from the same bundle: the page and the worker must agree
    const workerBuild = /^const BUILD = "([0-9a-f]+)";$/m.exec(stamped)?.[1];
    if (workerBuild !== forkBuildId) throw new Error(`the worker's BUILD (${workerBuild ?? "unstamped"}) and the page's fork build id (${forkBuildId}) differ`);
    writeFileSync(path, stamped);
  },
};

export default defineConfig(async ({ mode }) => ({
  // the theme boot script is emitted before compressedAssets and serviceWorkerBuild read the bundle
  plugins: [react(), thirdPartyNotices, buildRevision, themeBootstrapBuild(undefined, HERDGATE_FORK), compressedAssets(), serviceWorkerBuild(mode === "shell"), swForkBuild,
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
