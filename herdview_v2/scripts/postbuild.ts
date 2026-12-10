// After `next build`: (1) O9, the sha256 of each inline script of each prerendered route → .next/csp-hashes.json;
// (2) D19, the URL of the Vietnamese dictionary chunk → the generated public/lang-boot.js.
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { writeCspHashes } from "./postbuild-csp-hashes.mjs";
import { writeLangBoot } from "./postbuild-lang-boot.mjs";
import { writeShell } from "./postbuild-shell.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const nextDir = join(root, ".next");

const routes = writeCspHashes({ appDir: join(nextDir, "server", "app"), outFile: join(nextDir, "csp-hashes.json") });
for (const [route, hashes] of Object.entries(routes)) console.log(`postbuild: ${route} -> ${hashes.length} inline script hashes`);

const viChunk = writeLangBoot({ nextDir, outFile: join(root, "public", "lang-boot.js") });
console.log(`postbuild: lang-boot preloads ${viChunk}`);

// Ticket 11: the service worker's shell list and the stamped worker, after lang-boot.js exists (it is one of the files listed).
const shell = writeShell({ nextDir, publicDir: join(root, "public") });
console.log(`postbuild: shell ${shell.version}, ${shell.assets.length} assets, ${shell.documents.length} documents`);
