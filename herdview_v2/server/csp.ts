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

/** The operator CSP with the document's own inline-script hashes added to `script-src` only (O9). */
export function cspFor(hashes: readonly string[]): string {
  if (hashes.length === 0) return BASE_CSP;
  const withHashes = BASE_CSP.replace("script-src 'self'", `script-src 'self' ${hashes.join(" ")}`);
  if (withHashes === BASE_CSP) throw new Error("BASE_CSP has no `script-src 'self'` directive to extend");
  return withHashes;
}
