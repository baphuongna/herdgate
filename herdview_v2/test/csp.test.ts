import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BASE_CSP } from "../server/csp-base.ts";
import { APP_CSP, cspFor, inlineScriptHashes, scriptHash } from "../server/csp.ts";

test("BASE_CSP is the operator build's policy, byte for byte", () => {
  // This app's operator, not v1's: the policy served must be the one defined here, byte for byte.
  const source = readFileSync(new URL("../server/operator.ts", import.meta.url), "utf8");
  assert.ok(source.includes(`"content-security-policy", ${JSON.stringify(BASE_CSP)}`));
});

test("inlineScriptHashes hashes inline scripts and skips src scripts", () => {
  const html = `<script src="/a.js"></script><script>self.x=1</script><script async src="/b.js"></script>`;
  assert.deepEqual(inlineScriptHashes(html), [scriptHash("self.x=1")]);
});

test("cspFor only widens script-src, and only with hashes", () => {
  const hash = scriptHash("a");
  const csp = cspFor([hash]);
  assert.ok(csp.includes(`script-src 'self' ${hash};`));
  assert.equal(csp.replace(` ${hash}`, ""), APP_CSP);
  assert.equal(cspFor([]), APP_CSP);
});

test("the app CSP is the operator CSP plus manifest-src 'self', and nothing else (Chrome blocked the manifest under default-src 'none')", () => {
  assert.equal(APP_CSP, `${BASE_CSP}; manifest-src 'self'`);
  assert.equal(APP_CSP.replace("; manifest-src 'self'", ""), BASE_CSP, "removing the one directive gives the byte-for-byte operator policy back");
  assert.ok(APP_CSP.includes("default-src 'none'"), "the default stays closed");
  assert.doesNotMatch(APP_CSP, /unsafe-eval|script-src[^;]*unsafe-inline|manifest-src[^;]*(\*|https?:|data:)/);
});

test("a changed byte changes the hash", () => {
  assert.notEqual(scriptHash("self.x=1"), scriptHash("self.x=2"));
});
