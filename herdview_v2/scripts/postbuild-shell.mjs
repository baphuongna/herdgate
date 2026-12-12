// Ticket 11, 03-architecture §7: the app-shell manifest the service worker precaches, written after `next build`.
//
//   .next/shell/shell.json   { version, assets[], documents[] }   (v1's shape plus `documents`, see below)
//   .next/shell/sw.js        public/sw.js with `/* shell <version> */` appended, so two builds differ and the browser installs the new worker
//
// The server (server/app-handler.ts) answers `/shell.json` and `/sw.js` from `.next/shell/`; the Gateway export copies them.
//
// Which manifest names the client files is NOT assumed. Next 16 under Turbopack writes no `app-build-manifest.json`; what
// every browser actually loads first is what each prerendered app document links: `<script src>` and `<link href>`. So the
// asset list is read from those documents (the chunks, the stylesheet, the preloaded fonts, `/lang-boot.js`, the manifest and
// the icons), restricted to the routes of the app itself (`/`, `/w`, `/agents`, `/machines`, `/machines/_`, `/insights`,
// `/catalog`) so the design-system and base demo pages add nothing. Lazy chunks are not listed: the worker caches them the
// first time they are fetched, which keeps a cold install small.
//
// `version`: v1 hashed the asset *names*. Next names chunks by content, but the icons, the manifest and offline.html keep
// their names when their bytes change, so the version here hashes name and content of every listed file:
//   version = sha256(assets.map((path) => `${path} ${sha256(bytes)}`).join("\n")).slice(0, 12)
// It changes if and only if a listed file changed. Documents are not hashed: each embeds the per-build id, so they would
// change the version on every build.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { htmlFiles, routeOf } from "./postbuild-csp-hashes.mjs";

/** The routes whose documents the worker precaches, and whose links define the shell. First segment of every view in route.ts. */
export const APP_ROUTES = ["/", "/w", "/agents", "/needs-you", "/machines", "/machines/_", "/insights", "/activity", "/settings", "/catalog"];

/** Files the app always needs that no document links (the offline page; the install row's icons are linked). */
const STATIC_EXTRA = ["/offline.html", "/icon-512.png", "/icon-maskable-512.png"];

const LINK = /<(?:script|link)\b[^>]*?\b(?:src|href)="(\/[^"#?]+)(?:[?#][^"]*)?"/g;

const sha256 = (data) => createHash("sha256").update(data).digest("hex");

/** Every same-origin file a document's `<script>` and `<link>` tags name, in document order, once. */
export function linkedFiles(html) {
  const found = new Set();
  for (const match of html.matchAll(LINK)) if (!match[1].startsWith("//")) found.add(match[1]);
  return [...found];
}

/**
 * The sorted asset list of a build: what the app's documents link, plus the always-needed statics.
 * @param {{ appDir: string }} options  `.next/server/app`
 * @returns {{ assets: string[], documents: string[] }}
 */
export function collectShell({ appDir }) {
  const assets = new Set(STATIC_EXTRA);
  const documents = [];
  for (const file of htmlFiles(appDir)) {
    const route = routeOf(appDir, file);
    if (!APP_ROUTES.includes(route)) continue;
    documents.push(route);
    for (const path of linkedFiles(readFileSync(file, "utf8"))) assets.add(path);
  }
  if (documents.length === 0) throw new Error(`postbuild-shell: no app document under ${appDir}`);
  return { assets: [...assets].sort(), documents: documents.sort() };
}

/** Where a served path lives on disk: `/_next/static/…` under `.next/static`, everything else under `public/`. */
export function fileOf(path, { nextDir, publicDir }) {
  return path.startsWith("/_next/static/") ? join(nextDir, "static", path.slice("/_next/static/".length)) : join(publicDir, path.slice(1));
}

/**
 * The shell version: changes if and only if the name or the bytes of a listed file changed.
 * @param {ReadonlyArray<readonly [string, Uint8Array | string]>} files [served path, bytes]
 */
export function shellVersion(files) {
  const lines = [...files].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(([path, bytes]) => `${path} ${sha256(bytes)}`);
  return sha256(lines.join("\n")).slice(0, 12);
}

/** The worker source with the shell stamp appended (v1: `${source}\n/* shell <version> *\/\n`). */
export function stampWorker(source, version) {
  return `${source}\n/* shell ${version} */\n`;
}

/**
 * Writes `.next/shell/shell.json` and the stamped `sw.js`; returns the manifest.
 * @param {{ nextDir: string, publicDir: string }} options
 */
export function writeShell({ nextDir, publicDir }) {
  const { assets, documents } = collectShell({ appDir: join(nextDir, "server", "app") });
  const files = assets.map((path) => {
    const file = fileOf(path, { nextDir, publicDir });
    if (!existsSync(file)) throw new Error(`postbuild-shell: ${path} is listed but ${file} does not exist`);
    return /** @type {const} */ ([path, readFileSync(file)]);
  });
  const version = shellVersion(files);
  const outDir = join(nextDir, "shell");
  mkdirSync(outDir, { recursive: true });
  const manifest = { version, assets, documents };
  writeFileSync(join(outDir, "shell.json"), JSON.stringify(manifest, null, 2) + "\n");
  writeFileSync(join(outDir, "sw.js"), stampWorker(readFileSync(join(publicDir, "sw.js"), "utf8"), version));
  return manifest;
}
