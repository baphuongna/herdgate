/**
 * A small static file server for the PWA, deliberately boring:
 *
 *   - only files under one root, resolved through `realpath` (no traversal, no symlink escape);
 *   - no directory listings, no dotfiles;
 *   - a fixed content-type table, `no-store` for the app shell and long cache for hashed assets;
 *   - a strict CSP: same-origin only; an HTML document's own inline scripts (a static export's
 *     bootstrap) are allowed by their sha256 alone, read from the root's `csp-hashes.json` when
 *     there is one, else hashed from the document. No inline script, no hash: the base policy.
 *
 * The PWA lives at `src/web/` in this repo and is served by the same process that runs the
 * gateway, so a device that opens the public hostname gets the app and the WS endpoint from
 * one origin (no CORS, no second deployment).
 */

import { createHash } from "node:crypto";
import { createReadStream, readFileSync, realpathSync, statSync, type Stats } from "node:fs";
import { extname, join, relative, resolve, sep } from "node:path";
import type { ServerResponse } from "node:http";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".zip": "application/zip",
  ".md": "text/markdown; charset=utf-8",
  ".woff2": "font/woff2",
};

/** Same-origin only, no inline style; inline script only by per-document hash (see `cspFor`). */
export const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; " +
  "connect-src 'self' ws: wss:; manifest-src 'self'; base-uri 'none'; form-action 'none'; " +
  "frame-ancestors 'none'";

export interface StaticResult {
  status: number;
  body?: Buffer;
  filePath?: string;
  headers: Record<string, string>;
}

export interface StaticOptions {
  /** Absolute or relative directory holding the PWA. */
  root: string;
  /** Served for `/` and for a directory-looking path. Default `index.html`. */
  index?: string;
  /** Pretty URLs → real files, e.g. `{ "/admin": "/admin.html" }`. The target goes through
   *  the same checks as any request; an alias never widens what the root may serve. */
  aliases?: Record<string, string>;
  /** Pretty URLs of a static export (O7): `/x` → `x.html`, `/machines/<id>` → `machines/_.html`.
   *  Default: on only when the root is a Next static export (it holds a `_next/` directory), so a
   *  hand-written root such as `src/web` keeps "no alias, no file: a 404". */
  pretty?: boolean;
}

/** A Next static export always carries its chunks in `_next/`; nothing else served here does. */
function isStaticExport(rootReal: string): boolean {
  try {
    return statSync(join(rootReal, "_next")).isDirectory();
  } catch {
    return false;
  }
}

/** One `'sha256-<base64>'` CSP source and nothing else: a record can never smuggle in `'unsafe-inline'` or a host. */
const HASH_SOURCE = /^'sha256-[A-Za-z0-9+/]{43}='$/;
/** An inline (no `src`) script element and its body, as the browser hashes it. */
const INLINE_SCRIPT = /<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gi;
/** The per-document hash record a static export may carry beside its `index.html` (herdview_v2's O9 format). */
export const HASH_RECORD = "csp-hashes.json";

/** `'sha256-…'` of every distinct, non-empty inline script of a document. */
export function inlineScriptHashes(html: string): string[] {
  const found = new Set<string>();
  for (const match of html.matchAll(INLINE_SCRIPT)) {
    const body = match[1] ?? "";
    if (body.length > 0) found.add(`'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`);
  }
  return [...found];
}

/**
 * The CSP with a document's own inline-script hashes added to `script-src`, and to nothing else.
 * `styleAttributes` (a static export's documents only, owner decisions 2026-12-11): inline styles are allowed, scripts are
 * not. React writes `style="…"` attributes into prerendered HTML (the base toaster, the design-system pages), and xterm
 * draws its theme, ANSI colours, cursor and cell sizes through `<style>` elements it creates and rewrites at run time
 * (no nonce option, content changes, so no hash fits); `style-src 'self'` blocked both. CSP3's `style-src-attr` and
 * `style-src-elem` 'unsafe-inline' allow them, the level herdview's own servers already run at. `script-src` (self plus
 * per-document hashes), `img-src`, `font-src` (via default-src) and `connect-src` are unchanged, so injected CSS can
 * neither run code nor load from another origin. `src/web` (no export root) keeps the exact base policy.
 */
export function cspFor(hashes: readonly string[] = [], { styleAttributes = false }: { styleAttributes?: boolean } = {}): string {
  const valid = hashes.filter((h) => HASH_SOURCE.test(h));
  let csp = valid.length === 0 ? CSP : CSP.replace("script-src 'self'", `script-src 'self' ${valid.join(" ")}`);
  if (styleAttributes) csp = csp.replace("style-src 'self';", "style-src 'self'; style-src-elem 'self' 'unsafe-inline'; style-src-attr 'unsafe-inline';");
  return csp;
}

/** Small caches keyed by path, invalidated by mtime+size, so a redeploy into the same root is picked up. */
const recordCache = new Map<string, { key: string; record: Record<string, string[]> | "invalid" }>();
const hashCache = new Map<string, { key: string; hashes: string[] }>();
const statKey = (st: Stats): string => `${st.mtimeMs}:${st.size}`;

/**
 * The root's hash record: `undefined` when there is none (compute from the document), `"invalid"` when it exists but
 * is not `{ route: string[] }` (fail closed: no hashes), else the record.
 */
function readRecord(rootReal: string): Record<string, string[]> | "invalid" | undefined {
  const file = join(rootReal, HASH_RECORD);
  let st: Stats;
  try {
    st = statSync(file);
  } catch {
    return undefined;
  }
  if (!st.isFile()) return undefined;
  const cached = recordCache.get(file);
  if (cached?.key === statKey(st)) return cached.record;
  let record: Record<string, string[]> | "invalid" = "invalid";
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)
      && Object.values(parsed).every((v) => Array.isArray(v) && v.every((h) => typeof h === "string"))) {
      record = parsed as Record<string, string[]>;
    }
  } catch {
    // stays "invalid"
  }
  recordCache.set(file, { key: statKey(st), record });
  return record;
}

/** `insights.html` → `/insights`, `machines/_.html` → `/machines/_`, `index.html` → `/` (the record's keys). */
function routeOf(rootReal: string, real: string): string {
  const rel = relative(rootReal, real).split(sep).join("/").replace(/\.html$/i, "");
  const route = "/" + rel.replace(/(^|\/)index$/, "");
  return route === "/" ? "/" : route.replace(/\/$/, "");
}

/** The hashes a document is allowed: from the record when the root has one, else from the document itself. */
function documentHashes(rootReal: string, real: string, st: Stats): string[] {
  const record = readRecord(rootReal);
  if (record === "invalid") return [];
  if (record) return Object.hasOwn(record, routeOf(rootReal, real)) ? record[routeOf(rootReal, real)] : [];
  const cached = hashCache.get(real);
  if (cached?.key === statKey(st)) return cached.hashes;
  const hashes = inlineScriptHashes(readFileSync(real, "utf8"));
  hashCache.set(real, { key: statKey(st), hashes });
  return hashes;
}

/** A regular file under `rootReal` named by already-checked segments, or `null`. Symlinks leaving the root are refused. */
function locate(rootReal: string, segments: string[]): { real: string; stat: Stats } | null {
  const candidate = resolve(rootReal, ...segments);
  if (candidate !== rootReal && !candidate.startsWith(rootReal + sep)) return null;
  try {
    const real = realpathSync(candidate);
    if (real !== rootReal && !real.startsWith(rootReal + sep)) return null;
    const stat = statSync(real);
    return stat.isFile() ? { real, stat } : null;
  } catch {
    return null;
  }
}

/**
 * Map a URL path onto a file under the root. Returns `null` when the request must not be
 * served (traversal attempt, dotfile, missing file, directory). Pure enough to test without
 * a server: it only touches the filesystem to `realpath`, `stat` and read an HTML document's hashes.
 *
 * A static export (herdview_v2, O7) has pretty URLs (see `pretty`): when the exact file is missing, an
 * extensionless path is tried as `<path>.html`, and `/machines/<id>` as the one prerendered
 * `/machines/_.html`. Both candidates are built from the already-checked segments and go through the
 * same checks.
 */
export function resolveStatic(root: string, urlPath: string, o: StaticOptions = { root }): StaticResult | null {
  // Strip the query and decode once: `%2e%2e%2f` must not become `../`.
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath.split("?")[0].split("#")[0]);
  } catch {
    return null; // malformed escape
  }
  if (decoded.includes("\0")) return null;
  // An alias is a plain file name under the root (the admin page's pretty URL); it is
  // looked up by the exact, already-decoded path and then checked like any other request.
  const alias = o.aliases?.[decoded];
  if (alias) decoded = alias.startsWith("/") ? alias : `/${alias}`;

  const index = o.index ?? "index.html";
  const wanted = decoded === "/" || decoded === "" ? `/${index}` : decoded;
  if (!wanted.startsWith("/")) return null;

  const rootAbs = resolve(o.root);
  let rootReal: string;
  try {
    rootReal = realpathSync(rootAbs);
  } catch {
    return null; // no web root configured or missing on disk
  }

  // Reject dotfiles anywhere in the path: `.env`, `.git`, editor droppings.
  const segments = wanted.split("/").filter((s) => s !== "");
  if (segments.length === 0) return null;
  if (segments.some((s) => s.startsWith("."))) return null;
  if (segments.some((s) => s === ".." || s === "\\")) return null;

  const last = segments[segments.length - 1];
  let found = locate(rootReal, segments);
  if (!found && (o.pretty ?? isStaticExport(rootReal))) {
    found =
      (last.includes(".") ? null : locate(rootReal, [...segments.slice(0, -1), `${last}.html`])) ??
      (segments.length === 2 && segments[0] === "machines" ? locate(rootReal, ["machines", "_.html"]) : null);
  }
  if (!found) return null;
  const { real, stat } = found;

  const ext = extname(real).toLowerCase();
  const type = TYPES[ext] ?? "application/octet-stream";
  // The shell must never be cached stale; icon/svg assets may be.
  const cache = /\.(svg|png|ico|woff2)$/i.test(real) ? "public, max-age=604800" : "no-store";
  // An HTML document may carry its own inline scripts (a static export's bootstrap); each is allowed by its
  // sha256 only. A document without inline scripts gets exactly the base CSP, as before.
  let csp = CSP;
  if (ext === ".html") {
    try {
      csp = cspFor(documentHashes(rootReal, real, stat), { styleAttributes: isStaticExport(rootReal) });
    } catch {
      csp = CSP; // unreadable document: the base policy, never a looser one
    }
  }
  return {
    status: 200,
    filePath: real,
    headers: {
      "content-type": type,
      "cache-control": cache,
      "content-length": String(stat.size),
      "content-security-policy": csp,
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
    },
  };
}

/** Stream a resolved static file to a response. */
export function sendStatic(res: ServerResponse, hit: StaticResult): void {
  res.writeHead(hit.status, hit.headers);
  if (!hit.filePath) return void res.end();
  const stream = createReadStream(hit.filePath);
  stream.on("error", () => res.destroy());
  stream.pipe(res);
}

/** Convenience wrapper: serve `urlPath` or answer 404. Returns whether it answered. */
export function serveStatic(res: ServerResponse, root: string | undefined, urlPath: string, o: Pick<StaticOptions, "aliases"> = {}): boolean {
  if (!root) return false;
  const hit = resolveStatic(root, urlPath, { root, aliases: o.aliases });
  if (!hit) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
    res.end("not found");
    return true;
  }
  sendStatic(res, hit);
  return true;
}

