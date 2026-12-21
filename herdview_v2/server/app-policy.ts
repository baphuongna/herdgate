/*
 * What the bridge puts on every answer of the app, decided from the request path alone — no `next` here, so the
 * packaged build's `static-app.ts` (served from an npm install, where Next is not present) answers by the same rules
 * as `app-handler.ts` does for Next:
 *   - the CSP (O9): each prerendered document is sent with its own `script-src 'self' 'sha256-…'`, read from the
 *     build's hash record; `/machines/<id>` is the document `/machines/_`, an unknown path is a 404 carrying the
 *     `/_not-found` document's hashes;
 *   - v1's three cache tiers (documents no-cache, hashed assets immutable, the rest 3600 s).
 */
import type { AppHandler } from "./bridge.ts";
import { cspFor } from "./csp.ts";

export type CspHashes = Readonly<Record<string, readonly string[]>>;

export interface App {
  readonly handler: AppHandler;
  close(): Promise<void>;
}

export const CACHE_DOCUMENT = "no-cache";
export const CACHE_HASHED = "public, max-age=31536000, immutable";
export const CACHE_OTHER = "public, max-age=3600";

const MACHINE_PATH = /^\/machines\/[^/]+$/;
const DOCUMENT_TYPES = /^(?:text\/html|text\/x-component)/i;
const HASHED_PREFIX = "/_next/static/";
const FILE_EXTENSION = /\.[a-z0-9]+$/i;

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

/** A public build file under `/_next/static/` whose name ends in an extension (and carries a content hash). */
export function isHashedAsset(pathname: string): boolean {
  return pathname.startsWith(HASHED_PREFIX) && FILE_EXTENSION.test(pathname);
}

/**
 * v1's tiers, decided from the content type an answer is about to carry. The operator's exception does not change
 * them: here every path under `/_next/static/` is hashed, and only the access layer asks the stricter `isHashedAsset`.
 */
export function cacheTier(pathname: string, contentType: string | undefined): string {
  if (contentType !== undefined && DOCUMENT_TYPES.test(contentType)) return CACHE_DOCUMENT;
  return pathname.startsWith(HASHED_PREFIX) ? CACHE_HASHED : CACHE_OTHER;
}
