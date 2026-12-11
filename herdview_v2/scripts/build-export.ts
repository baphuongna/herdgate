// O7: the static build served by the Gateway (`output: "export"` into out/). Skeleton only; ticket 11 owns the rest.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { writeCspHashes } from "./postbuild-csp-hashes.mjs";
import { writeLangBoot } from "./postbuild-lang-boot.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const next = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
// `--no-build`: the export's `next build` already ran (verify.mjs's `export` lane runs it itself with HERDVIEW_V2_EXPORT=1
// and calls this script as its post step); only the two writes below are left.
if (!process.argv.includes("--no-build")) {
  const result = spawnSync(process.execPath, [next, "build"], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, HERDVIEW_V2_EXPORT: "1" },
  });
  if (result.status !== 0) throw new Error(`export build failed (exit ${result.status})`);
}

// D19 for the export: the dictionary chunk's hash comes from THIS build, so lang-boot.js (a copy of public/ made at build
// time, naming the chunk of whichever build ran last) is rewritten against out-next and checked to point at a real file.
const outDir = join(root, "out-next");
const viChunk = writeLangBoot({ nextDir: join(outDir, "_next"), outFile: join(outDir, "lang-boot.js") });
if (!existsSync(join(outDir, viChunk))) throw new Error(`export: lang-boot.js preloads ${viChunk}, which is not in out-next`);
console.log(`export: lang-boot preloads ${viChunk}`);

// O9 for the export: the Gateway (src/cloud/static.ts) reads out-next/csp-hashes.json for each document's inline-script
// hashes. Written after lang-boot, so no document changes after it is hashed.
const hashed = writeCspHashes({ appDir: outDir, outFile: join(outDir, "csp-hashes.json") });
console.log(`export: csp-hashes.json for ${Object.keys(hashed).length} documents`);

