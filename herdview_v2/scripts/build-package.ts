// The npm package's build of Herdview v2: the same static build as the Gateway's (build-export.ts), with the local
// bridge left in — no NEXT_PUBLIC_HV_GATEWAY, so the page dials /ws — into out-pkg/. From an install `herdgate view`
// serves it with the bridge's own server (server/static-app.ts), which root package.json's build:view compiles after
// this (tsconfig.view.json → dist/view-v2/). Run through `npm run build:package`.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { writeCspHashes } from "./postbuild-csp-hashes.mjs";
import { writeLangBoot } from "./postbuild-lang-boot.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const nextDir = join(root, ".next");
const outDir = join(root, "out-pkg");

// A stale export must not outlive a build that fails after this point.
rmSync(outDir, { recursive: true, force: true });

// `npm run build` with the package flag: its prebuild (lang-boot's placeholder, the Tavrix codegen) and postbuild
// (the hash record, lang-boot against .next, the shell files) belong to the build as much as `next build` does.
const npm = process.env.npm_execpath;
if (!npm) throw new Error("build-package runs through `npm run build:package` (it needs npm's lifecycle steps)");
const result = spawnSync(process.execPath, [npm, "run", "build"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, HERDVIEW_V2_PACKAGE: "1" },
});
if (result.status !== 0) throw new Error(`package build failed (exit ${result.status})`);

// As the export's: the dictionary chunk's hash comes from THIS build, so lang-boot.js (a copy of public/, naming the
// chunk of whichever build ran last) is rewritten against out-pkg and checked to point at a real file.
const viChunk = writeLangBoot({ nextDir: join(outDir, "_next"), outFile: join(outDir, "lang-boot.js") });
if (!existsSync(join(outDir, viChunk))) throw new Error(`package: lang-boot.js preloads ${viChunk}, which is not in out-pkg`);
console.log(`package: lang-boot preloads ${viChunk}`);

// The hash record the static server reads (static-app.ts), written after lang-boot so no document changes after it is
// hashed.
const hashed = writeCspHashes({ appDir: outDir, outFile: join(outDir, "csp-hashes.json") });
if (!existsSync(join(outDir, "_not-found.html"))) throw new Error("package: the export has no _not-found.html to answer an unknown path with");
console.log(`package: csp-hashes.json for ${Object.keys(hashed).length} documents`);

// Ticket 11's two files, as postbuild wrote them for this build, beside the pages they list.
for (const name of ["shell.json", "sw.js"]) {
  copyFileSync(join(nextDir, "shell", name), join(outDir, name));
}
console.log(`package: ${Object.keys(hashed).length} documents, shell.json and sw.js in ${outDir}`);
