import { createHash } from "node:crypto";
import { BASE_CSP } from "./csp-base.ts";

const INLINE_SCRIPT = /<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g;

/** `'sha256-…'` source of one inline script body, exactly as the browser hashes it. */
export function scriptHash(body: string): string {
  return `'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`;
}

/** Every distinct, non-empty inline script of a document, as CSP hash sources. */
export function inlineScriptHashes(html: string): string[] {
  const found = new Set<string>();
  for (const match of html.matchAll(INLINE_SCRIPT)) {
    const body = match[1] ?? "";
    if (body.length > 0) found.add(scriptHash(body));
  }
  return [...found];
}

/**
 * The policy the app's own documents and files are sent with: the operator's `BASE_CSP` plus `manifest-src 'self'`.
 * Under `default-src 'none'` Chrome refuses `/manifest.webmanifest` (a console error on every page, and no install prompt);
 * Firefox does not fetch it for a tab at all. `manifest-src 'self'` lets exactly that one origin's manifest load and
 * widens nothing else: scripts, styles, connections, frames and forms are untouched (ticket 11, finding of ticket 07).
 */
export const APP_CSP = `${BASE_CSP}; manifest-src 'self'`;

/** The app CSP with the document's own inline-script hashes added to `script-src` only (O9). */
export function cspFor(hashes: readonly string[]): string {
  if (hashes.length === 0) return APP_CSP;
  const withHashes = APP_CSP.replace("script-src 'self'", `script-src 'self' ${hashes.join(" ")}`);
  if (withHashes === APP_CSP) throw new Error("BASE_CSP has no `script-src 'self'` directive to extend");
  return withHashes;
}
