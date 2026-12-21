/*
 * The packaged Herdview v2's app side, where `app-handler.ts` puts Next. `herdgate view` runs the server from an npm
 * install, where there is no `next` to prepare: HERDVIEW_V2_STATIC names the static build's directory (the package's
 * `herdview_v2/out-pkg/`, built with HERDVIEW_V2_PACKAGE=1) and the pages are read from disk.
 *   - The policy is `app-policy.ts`'s: the app's CSP with each document's own hashes, read once from the build's
 *     `csp-hashes.json`; `/machines/<id>` answered with the document `/machines/_`; v1's three cache tiers.
 *     `/shell.json` and `/sw.js` are always revalidated (ticket 11: a cached copy is the "no UI change" bug), as
 *     `app-handler.ts` has it. An unknown path is a 404 answered with the `/_not-found` document and that document's
 *     hashes — whatever the path looks like, since the body is always that document.
 *   - The path → file mapping is the Gateway's (`src/cloud/static.ts`): one root, `realpath` under it, no dotfile, no
 *     traversal, and a static export's pretty URLs. Its headers are not used: the Gate's policy is the PWA's.
 *   - A compressible answer (text, JavaScript, JSON, the manifest, SVG; 1 KB or more) is compressed on demand, once
 *     per file and encoding in the process (brotli quality 9 when asked, else gzip level 9), and carries
 *     `vary: accept-encoding`; a non-compressible or tiny file streams as before.
 * Nothing here loads Next, so `main.ts` imports this module only when HERDVIEW_V2_STATIC is set.
 */
import { existsSync, readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { resolveStatic, sendStatic, type StaticResult } from "../../src/cloud/static.ts";
import type { AppHandler } from "./bridge.ts";
import { CACHE_DOCUMENT, type App, type CspHashes, cacheTier, cspForPath } from "./app-policy.ts";
import {
  CompressCache,
  MIN_COMPRESSIBLE_BYTES,
  chooseEncoding,
  isCompressibleType,
  type CompressCacheOptions,
} from "./compress-cache.ts";
import { cspFor } from "./csp.ts";

export interface StaticAppOptions {
  /** The static build's directory: its documents, `_next/`, `csp-hashes.json`, `shell.json` and `sw.js`. */
  webRoot: string;
  /** The compression cache's budget and compressor; the zlib defaults are used when omitted. */
  compression?: CompressCacheOptions;
}

export const HASH_RECORD = "csp-hashes.json";
/** The document an unknown path is answered with (the record's key for `_not-found.html`). */
export const NOT_FOUND_ROUTE = "/_not-found";
/** The two files the build writes beside the pages (ticket 11); a browser must ask again for them every time. */
export const ALWAYS_REVALIDATED: ReadonlySet<string> = new Set(["/shell.json", "/sw.js"]);

/**
 * The build's hash record, `{ route: [ "'sha256-…'" ] }`. A directory without a well-formed one is refused at the
 * start: under the base policy alone every page would come up blank, which is worse than not starting.
 */
export function readStaticHashes(webRoot: string): CspHashes {
  const file = join(webRoot, HASH_RECORD);
  if (!existsSync(file)) {
    throw new Error(`no ${HASH_RECORD} in ${webRoot}: not a build made with HERDVIEW_V2_PACKAGE=1`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new Error(`${HASH_RECORD} in ${webRoot} is not JSON: ${(error as Error).message}`);
  }
  const wellFormed = parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
    && Object.values(parsed).every((hashes) => Array.isArray(hashes) && hashes.every((hash) => typeof hash === "string"));
  if (!wellFormed) throw new Error(`${HASH_RECORD} in ${webRoot} is not { route: [ hash ] }`);
  return parsed as CspHashes;
}

/** The cache tier of one static answer. */
export function staticCacheTier(pathname: string, contentType: string | undefined): string {
  return ALWAYS_REVALIDATED.has(pathname) ? CACHE_DOCUMENT : cacheTier(pathname, contentType);
}

/** The CSP of one static answer: the 404 document's own hashes whenever that document is the body. */
export function staticCsp(pathname: string, found: boolean, hashes: CspHashes): string {
  return found ? cspForPath(pathname, hashes) : cspFor(hashes[NOT_FOUND_ROUTE] ?? []);
}

export function createStaticApp({ webRoot, compression }: StaticAppOptions): App {
  const hashes = readStaticHashes(webRoot);
  const compressCache = new CompressCache(compression);
  // `pretty` is said, not left to the Gate's guess from a `_next/` directory: this root is a static export by definition.
  const find = (pathname: string): StaticResult | null => resolveStatic(webRoot, pathname, { root: webRoot, pretty: true });
  const notFound = find(NOT_FOUND_ROUTE);
  const send = async (
    req: IncomingMessage,
    res: ServerResponse,
    status: number,
    hit: StaticResult,
    cache: string,
    csp: string,
  ): Promise<void> => {
    const contentType = hit.headers["content-type"] ?? "application/octet-stream";
    const rawLength = Number(hit.headers["content-length"] ?? "0");
    const compressible = isCompressibleType(contentType);
    const headers: Record<string, string> = {
      "content-type": contentType,
      "content-length": hit.headers["content-length"] ?? "0",
      "cache-control": cache,
      "content-security-policy": csp,
    };
    if (compressible) headers.vary = "accept-encoding";
    const encoding = compressible && rawLength >= MIN_COMPRESSIBLE_BYTES
      ? chooseEncoding(req.headers["accept-encoding"])
      : null;
    if (encoding !== null && hit.filePath !== undefined) {
      try {
        const compressed = await compressCache.compressFile(hit.filePath, encoding);
        if (compressed !== null) {
          headers["content-encoding"] = encoding;
          headers["content-length"] = String(compressed.body.length);
          res.writeHead(status, headers);
          if (req.method === "HEAD") res.end();
          else res.end(compressed.body);
          return;
        }
      } catch {
        // A failed compression falls back to the file as it is; the page must still be answered.
      }
    }
    sendStatic(res, { status, filePath: hit.filePath, headers });
  };
  const handler: AppHandler = async (req, res) => {
    const pathname = (req.url ?? "/").split("?", 1)[0] ?? "/";
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", allow: "GET, HEAD", "content-security-policy": cspFor([]) });
      res.end("method not allowed");
      return;
    }
    const hit = find(pathname);
    if (hit?.filePath === undefined) {
      if (notFound?.filePath === undefined) {
        res.writeHead(404, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "content-security-policy": cspFor([]) });
        res.end("not found");
        return;
      }
      return send(req, res, 404, notFound, CACHE_DOCUMENT, staticCsp(pathname, false, hashes));
    }
    return send(req, res, 200, hit, staticCacheTier(pathname, hit.headers["content-type"]), staticCsp(pathname, true, hashes));
  };
  return { handler, close: async () => {} };
}
