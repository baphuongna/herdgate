/*
 * The Catalog's "read its source" lookup (ticket 10): `/herdview/vendor/<library>/<path>` -> a text file inside the
 * vendored images. Pure (no Next import) so a unit test drives it with a scratch directory.
 *
 * It is the containment logic of v1's `serveVendorSourceMiddleware` (vite.config.ts:33-41), kept: decode the path
 * once, resolve it against the vendor root, then require the result to be inside that root. Added here: the same
 * check on the real path, so a symlink inside `vendor/` cannot lead out of it, and a text-extension allow-list that
 * is checked before the disk is touched.
 */
import { existsSync, realpathSync, statSync } from "node:fs";
import { extname, resolve, sep } from "node:path";

export const VENDOR_PREFIX = "/herdview/vendor/";
export const VENDOR_TEXT_EXT: ReadonlySet<string> = new Set([".tsx", ".ts", ".jsx", ".js", ".mjs", ".css", ".json", ".md", ".txt"]);

export type VendorLookup =
  | { status: 200; file: string }
  | { status: 400 | 403 | 404 }
  /** The image is not on this machine (an installed package without `vendor/`): the Catalog says so instead of "not found". */
  | { status: 410 };

const isInside = (root: string, file: string): boolean => file === root || file.startsWith(root + sep);

/** `pathname` is the request path as the server saw it (still percent-encoded), e.g. `/herdview/vendor/tavrix/catalog.json`. */
export function resolveVendorFile(vendorRoot: string, pathname: string): VendorLookup {
  if (!pathname.startsWith(VENDOR_PREFIX)) return { status: 404 };
  const root = resolve(vendorRoot);
  if (!existsSync(root) || !statSync(root).isDirectory()) return { status: 410 };
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname.slice(VENDOR_PREFIX.length - 1));
  } catch {
    return { status: 400 };
  }
  if (decoded.includes("\0")) return { status: 400 };
  const file = resolve(root, `.${decoded.startsWith("/") ? decoded : `/${decoded}`}`);
  if (!isInside(root, file)) return { status: 403 };
  if (!VENDOR_TEXT_EXT.has(extname(file).toLowerCase()) || !existsSync(file) || !statSync(file).isFile()) return { status: 404 };
  return isInside(realpathSync(root), realpathSync(file)) ? { status: 200, file } : { status: 403 };
}
