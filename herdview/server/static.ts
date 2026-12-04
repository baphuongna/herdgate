import { createReadStream, realpathSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, resolve, sep } from "node:path";
import { pipeline } from "node:stream";
import { constants, createBrotliCompress, createGzip } from "node:zlib";

const MIME: ReadonlyMap<string, string> = new Map(Object.entries({
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
}));
const VENDOR_TEXT = new Set([".tsx", ".ts", ".jsx", ".js", ".mjs", ".css", ".json", ".md", ".txt"]);
const VITE_HASHED = /^\/assets\/[^/]+-[\w-]{8}\.[a-z0-9]+$/i;
const VENDOR_PREFIX = "/herdview/vendor/";

type Coding = "br" | "gzip" | "identity";

function encoding(header: string | undefined, compressible: boolean, bytes: number): Coding | undefined {
  // No preference advertised: keep the original representation. Explicit identity competes
  // with supported codings by q; implicit identity is a fallback (or preferred for tiny files).
  if (!header) return "identity";
  const weights = new Map<string, number>();
  for (const item of header.split(",")) {
    const [coding, ...params] = item.trim().toLowerCase().split(/\s*;\s*/);
    if (!coding) continue;
    const q = params.length === 0 ? 1 : Number(/^q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.exec(params[0] ?? "")?.[1]);
    const weight = params.length <= 1 && Number.isFinite(q) ? q : 0;
    weights.set(coding, Math.min(weights.get(coding) ?? 1, weight));
  }
  const wildcard = weights.get("*");
  const identity = weights.get("identity") ?? (wildcard === 0 ? 0 : undefined);
  const identityWeight = identity ?? (bytes < 1024 ? 1 : 0);
  const br = compressible ? weights.get("br") ?? wildcard ?? 0 : 0;
  const gzip = compressible ? weights.get("gzip") ?? wildcard ?? 0 : 0;
  if (identityWeight > 0 && identityWeight >= Math.max(br, gzip) && bytes < 1024) return "identity";
  if (br > 0 && br >= gzip && br >= identityWeight) return "br";
  if (gzip > 0 && gzip >= identityWeight) return "gzip";
  return identity !== 0 ? "identity" : undefined;
}

function withinRoot(root: string, path: string): string | undefined {
  const target = resolve(root, "." + path);
  return target === root || target.startsWith(root + sep) ? target : undefined;
}

/** Only serve regular files inside the corresponding asset root, even through a symlink. */
function asset(root: string, file: string): { file: string; size: number } | undefined {
  const stat = statSync(file, { throwIfNoEntry: false });
  if (!stat?.isFile()) return undefined;
  const real = realpathSync(file);
  if (!real.startsWith(realpathSync(root) + sep)) return undefined;
  return { file: real, size: stat.size };
}

export function staticFiles(dist: string, vendor: string) {
  return (req: IncomingMessage, res: ServerResponse, pathname: string, cacheOverride?: string): void => {
    const source = pathname.startsWith(VENDOR_PREFIX);
    if (source && !statSync(vendor, { throwIfNoEntry: false })?.isDirectory()) {
      res.writeHead(410, { "content-type": "text/plain; charset=utf-8", "x-herdview-source": "not-packaged" })
        .end("Catalog source ships with the checkout build, not in this package.");
      return;
    }
    const root = source ? vendor : dist;
    let path: string;
    try {
      path = decodeURIComponent(source ? pathname.slice(VENDOR_PREFIX.length - 1) : pathname);
    } catch {
      res.writeHead(403).end();
      return;
    }
    const target = withinRoot(root, path);
    if (!target || /[\x00\\]/.test(path)) {
      res.writeHead(403).end();
      return;
    }
    let ext = extname(target).toLowerCase();
    let found = !source || VENDOR_TEXT.has(ext) ? asset(root, target) : undefined;
    if (!found && !source && extname(path) === "") {
      found = asset(root, resolve(root, "index.html"));
      ext = ".html";
    }
    if (!found) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }).end("not found");
      return;
    }
    const type = source ? "text/plain; charset=utf-8" : MIME.get(ext) ?? "application/octet-stream";
    const compressible = /^(?:text\/|application\/(?:json|manifest\+json)|image\/svg\+xml)/.test(type);
    const coding = encoding(req.headers["accept-encoding"], compressible, found.size);
    if (!coding) {
      res.writeHead(406, { vary: "Accept-Encoding", "cache-control": "no-store" }).end();
      return;
    }
    const cache = !source && ext === ".html" ? "no-cache" : !source && VITE_HASHED.test(path)
      ? "public, max-age=31536000, immutable" : "public, max-age=3600";
    res.writeHead(200, {
      vary: "Accept-Encoding",
      "content-type": type,
      "x-content-type-options": "nosniff",
      "cache-control": cacheOverride ?? cache,
      ...(coding === "identity" ? { "content-length": found.size } : { "content-encoding": coding }),
    });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    const input = createReadStream(found.file);
    // pipeline propagates errors and closes the file/compressor on a disconnected client.
    if (coding === "br") pipeline(input, createBrotliCompress({ params: { [constants.BROTLI_PARAM_QUALITY]: 4 } }), res, () => {});
    else if (coding === "gzip") pipeline(input, createGzip(), res, () => {});
    else pipeline(input, res, () => {});
  };
}
