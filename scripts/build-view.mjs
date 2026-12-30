// FROZEN after 0.24.17: reference only, excluded from local releases. See docs/frozen/STATUS.md.
// What `herdgate view` serves from an npm install (src/host/view.mjs): Herdview v2 as v1 was packaged — built here,
// shipped by `files`, run by node with nothing but `ws`. Two outputs:
//   herdview_v2/out-pkg/   the pages: a static build of the same sources (herdview_v2's build:package)
//   dist/view-v2/          the server as plain JS (tsconfig.view.json): the bridge, the adapters, and the static pages' handler
// Needs herdview_v2's dependencies (`npm --prefix herdview_v2 ci`) and the root's TypeScript.
import { execFileSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";

const npm = process.env.npm_execpath;
if (!existsSync("herdview_v2/node_modules/next/package.json")) {
  console.error("Herdview build dependencies missing: run npm --prefix herdview_v2 ci");
  process.exit(1);
}
if (!npm || !existsSync("node_modules/typescript/bin/tsc")) {
  console.error("build:view runs through npm, from a checkout with its dependencies: npm ci && npm run build:view");
  process.exit(1);
}
execFileSync(process.execPath, [npm, "--prefix", "herdview_v2", "run", "build:package"], { stdio: "inherit" });
// The compiled server is replaced whole: a file of an older compile must not outlive it.
rmSync("dist/view-v2", { recursive: true, force: true });
execFileSync(process.execPath, ["node_modules/typescript/bin/tsc", "-p", "tsconfig.view.json"], { stdio: "inherit" });
