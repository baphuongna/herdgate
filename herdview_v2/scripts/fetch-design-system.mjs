// Brings TavrixUI's design-system pages (D18, the ratchet) into herdview_v2/vendor/design-system/, byte for byte,
// from the same PIN_SHA as vendor/tools/fetch-tavrix.mjs (it moved here with the vendor on 2026-12-20), so this is its own tool.
//
//   node scripts/fetch-design-system.mjs          fetch (GitHub raw, by the pinned commit) and write
//   node scripts/fetch-design-system.mjs --check  re-hash what is on disk against vendor/design-system/SOURCE-MANIFEST.sha256
//
// Source: https://github.com/cavaldos/TavrixUI, `src/app/(catalog)/design-system/**` (the page, layout, the 10 page
// modules and dsx.css). Nothing is edited; a file whose bytes differ from the manifest fails --check.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PIN_SHA = "7a8b51195f37babeda61cd55e07f9706f8a549fd";
const REPO = "cavaldos/TavrixUI";
const PREFIX = "src/app/(catalog)/design-system/";
const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, "../vendor/design-system");
const manifestFile = join(outDir, "SOURCE-MANIFEST.sha256");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function getJson(url) {
  const response = await fetch(url, { headers: { accept: "application/vnd.github+json", "user-agent": "herdview-v2-fetch-design-system" } });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.json();
}

async function getBytes(url) {
  const response = await fetch(url, { headers: { "user-agent": "herdview-v2-fetch-design-system" } });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

function check() {
  const lines = readFileSync(manifestFile, "utf8").trim().split("\n");
  const bad = [];
  for (const line of lines) {
    const [hash, ...rest] = line.split("  ");
    const name = rest.join("  ");
    if (sha256(readFileSync(join(outDir, name))) !== hash) bad.push(name);
  }
  if (bad.length) throw new Error(`design-system files differ from the manifest: ${bad.join(", ")}`);
  console.log(`fetch-design-system: ${lines.length} files match SOURCE-MANIFEST.sha256 (pin ${PIN_SHA.slice(0, 8)})`);
}

async function fetchAll() {
  const tree = await getJson(`https://api.github.com/repos/${REPO}/git/trees/${PIN_SHA}?recursive=1`);
  if (tree.truncated) throw new Error("GitHub truncated the tree; cannot list the design-system files reliably");
  const wanted = tree.tree.filter((entry) => entry.type === "blob" && entry.path.startsWith(PREFIX));
  if (wanted.length === 0) throw new Error(`no files under ${PREFIX} at ${PIN_SHA}`);
  const manifest = [];
  for (const entry of wanted.sort((a, b) => (a.path < b.path ? -1 : 1))) {
    const name = entry.path.slice(PREFIX.length);
    const bytes = await getBytes(`https://raw.githubusercontent.com/${REPO}/${PIN_SHA}/${entry.path.split("/").map(encodeURIComponent).join("/")}`);
    if (bytes.length !== entry.size) throw new Error(`${name}: got ${bytes.length} bytes, the tree says ${entry.size}`);
    mkdirSync(dirname(join(outDir, name)), { recursive: true });
    writeFileSync(join(outDir, name), bytes);
    manifest.push(`${sha256(bytes)}  ${name}`);
  }
  writeFileSync(manifestFile, `${manifest.join("\n")}\n`);
  console.log(`fetch-design-system: ${manifest.length} files from ${REPO}@${PIN_SHA.slice(0, 8)} -> vendor/design-system/`);
}

try {
  if (process.argv.includes("--check")) check();
  else await fetchAll();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
