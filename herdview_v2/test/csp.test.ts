import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BASE_CSP } from "../server/csp-base.ts";
import { cspFor, inlineScriptHashes, scriptHash } from "../server/csp.ts";

test("BASE_CSP is the operator build's policy, byte for byte", () => {
  const source = readFileSync(new URL("../../herdview/server/operator.ts", import.meta.url), "utf8");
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
  assert.equal(csp.replace(` ${hash}`, ""), BASE_CSP);
  assert.equal(cspFor([]), BASE_CSP);
});

test("a changed byte changes the hash", () => {
  assert.notEqual(scriptHash("self.x=1"), scriptHash("self.x=2"));
});
