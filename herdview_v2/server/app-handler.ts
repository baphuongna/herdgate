/*
 * The Next side of the bridge (D9): `next({ dev, dir })` prepared once, wrapped into the `handler`
 * `createBridge` calls where v1 called `serveStatic`. In production it adds what Next does not:
 *   - the CSP (O9): each prerendered document is sent with its own `script-src 'self' 'sha256-…'`,
 *     read from `.next/csp-hashes.json` (written by `postbuild`); `/machines/<id>` is the document
 *     `/machines/_`, an unknown path is a 404 carrying `/_not-found`'s hashes;
 *   - v1's three cache tiers (documents no-cache, hashed assets immutable, the rest 3600 s). Behind the
 *     operator the bridge has already pinned `private, no-store`; the writes below are then no-ops.
 * `dev` sends neither: dev inline scripts change per request and cannot be hashed.
 */
import { existsSync, readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import next from "next";
import type { AppHandler } from "./bridge.ts";
import { cspFor } from "./csp.ts";

export type CspHashes = Readonly<Record<string, readonly string[]>>;

export interface AppOptions {
  /** The Next project directory (holds `.next/`). */
  dir: string;
  dev: boolean;
  hostname?: string;
  port?: number;
}

export interface App {
  readonly handler: AppHandler;
  close(): Promise<void>;
}

export const CACHE_DOCUMENT = "no-cache";
export const CACHE_HASHED = "public, max-age=31536000, immutable";
export const CACHE_OTHER = "public, max-age=3600";

const MACHINE_PATH = /^\/machines\/[^/]+$/;
const DOCUMENT_TYPES = /^(?:text\/html|text\/x-component)/i;

/** The hash-file key of the prerendered document a path is answered with. */
export function documentRoute(pathname: string, hashes: CspHashes): string {
  const route = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (hashes[route] !== undefined) return route;
  if (MACHINE_PATH.test(route) && hashes["/machines/_"] !== undefined) return "/machines/_";
  return "/_not-found";
}

/** CSP for one request path. Assets get the base policy; documents add their own hashes. */
export function cspForPath(pathname: string, hashes: CspHashes): string {
  // A machine id carries its Gate's host name (`cloud:<gate>:<device>`), so `/machines/gate.example.com...` ends in a
  // ".ext"-looking tail yet is a document: the machine route is decided before the extension test.
  const isDocument = !pathname.startsWith("/_next/") && (MACHINE_PATH.test(pathname.replace(/\/+$/, "")) || !/\.[a-z0-9]+$/i.test(pathname));
  return cspFor(isDocument ? hashes[documentRoute(pathname, hashes)] ?? [] : []);
}

/** v1's tiers, decided from what Next is about to send. */
export function cacheTier(pathname: string, contentType: string | undefined): string {
  if (contentType !== undefined && DOCUMENT_TYPES.test(contentType)) return CACHE_DOCUMENT;
  return pathname.startsWith("/_next/static/") ? CACHE_HASHED : CACHE_OTHER;
}

export function readHashes(dir: string, dev: boolean): CspHashes {
  const file = join(dir, ".next", "csp-hashes.json");
  if (!existsSync(file)) {
    if (!dev) throw new Error("no .next/csp-hashes.json: run `npm run build` (its postbuild writes it)");
    return {};
  }
  return JSON.parse(readFileSync(file, "utf8")) as CspHashes;
}

/** Cache-control is chosen when the head is written, when the content type is known. */
function applyTierAtHead(req: IncomingMessage, res: ServerResponse, pathname: string): void {
  const writeHead = res.writeHead.bind(res) as (...args: unknown[]) => ServerResponse;
  res.writeHead = ((status: number, ...rest: unknown[]) => {
    if (status === 200 || status === 304) {
      const type = [res.getHeader("content-type"), ...rest.flatMap((part) => (part !== null && typeof part === "object" && !Array.isArray(part) ? [(part as Record<string, unknown>)["content-type"]] : []))]
        .find((value): value is string => typeof value === "string");
      const tier = cacheTier(pathname, type);
      res.setHeader("cache-control", tier);
      rest = rest.map((part) => (part !== null && typeof part === "object" && !Array.isArray(part)
        ? Object.fromEntries(Object.entries(part).filter(([name]) => name.toLowerCase() !== "cache-control")) : part));
    }
    return writeHead(status, ...rest);
  }) as typeof res.writeHead;
}

/** The two files `postbuild-shell` writes into `.next/shell/` (ticket 11): the build's manifest and its stamped worker. */
const SHELL_FILES: Readonly<Record<string, string>> = {
  "/shell.json": "application/json; charset=utf-8",
  "/sw.js": "text/javascript; charset=utf-8",
};

/** `/shell.json` and `/sw.js` as the build wrote them (empty in dev, or before a build with the postbuild step). */
export function readShellFiles(dir: string): ReadonlyMap<string, Buffer> {
  const files = new Map<string, Buffer>();
  for (const pathname of Object.keys(SHELL_FILES)) {
    const file = join(dir, ".next", "shell", pathname.slice(1));
    if (existsSync(file)) files.set(pathname, readFileSync(file));
  }
  return files;
}

export async function createApp({ dir, dev, hostname = "127.0.0.1", port = 0 }: AppOptions): Promise<App> {
  const hashes = readHashes(dir, dev);
  const shellFiles = dev ? new Map<string, Buffer>() : readShellFiles(dir);
  const app = next({ dev, dir, hostname, port, turbopack: true });
  const handle = app.getRequestHandler();
  await app.prepare();
  const handler: AppHandler = async (req, res) => {
    if (!dev) {
      const pathname = (req.url ?? "/").split("?", 1)[0] ?? "/";
      res.setHeader("content-security-policy", cspForPath(pathname, hashes));
      const shellFile = req.method === "GET" || req.method === "HEAD" ? shellFiles.get(pathname) : undefined;
      if (shellFile !== undefined) {
        // The worker and its list must always be revalidated: a cached copy is the "no UI change" bug (ticket 11).
        res.setHeader("cache-control", "no-cache");
        res.writeHead(200, { "content-type": SHELL_FILES[pathname] ?? "application/octet-stream", "content-length": shellFile.length });
        res.end(req.method === "HEAD" ? undefined : shellFile);
        return;
      }
      applyTierAtHead(req, res, pathname);
    }
    await handle(req, res);
  };
  return { handler, close: () => app.close() };
}
