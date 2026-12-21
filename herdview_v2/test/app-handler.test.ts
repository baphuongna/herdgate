// The pure parts of server/app-handler.ts: which prerendered document a path is, which CSP it gets,
// which cache tier a response gets. The wiring through a real build is test/bridge-app.test.ts.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CACHE_DOCUMENT, CACHE_HASHED, CACHE_OTHER, cacheTier, cspForPath, documentRoute } from "../server/app-handler.ts";
import { isHashedAsset } from "../server/app-policy.ts";
import { scriptHash } from "../server/csp.ts";

const hashes = {
  "/": ["'sha256-root'"],
  "/agents": ["'sha256-agents'"],
  "/machines/_": ["'sha256-machine'"],
  "/_not-found": ["'sha256-missing'"],
};

test("a path maps to its own document; /machines/<id> to /machines/_; anything else to /_not-found", () => {
  assert.equal(documentRoute("/", hashes), "/");
  assert.equal(documentRoute("/agents", hashes), "/agents");
  assert.equal(documentRoute("/agents/", hashes), "/agents");
  assert.equal(documentRoute("/machines/host%201", hashes), "/machines/_");
  assert.equal(documentRoute("/machines/a/b", hashes), "/_not-found");
  assert.equal(documentRoute("/nope", hashes), "/_not-found");
});

test("a document's CSP adds its own hashes to script-src only; an asset gets the base policy", () => {
  assert.match(cspForPath("/agents", hashes), /script-src 'self' 'sha256-agents';/);
  assert.match(cspForPath("/machines/xyz", hashes), /'sha256-machine'/);
  assert.match(cspForPath("/nope", hashes), /'sha256-missing'/);
  for (const asset of ["/_next/static/chunks/a.js", "/manifest.webmanifest", "/lang-boot.js"]) {
    assert.doesNotMatch(cspForPath(asset, hashes), /sha256/, asset);
    assert.match(cspForPath(asset, hashes), /script-src 'self';/, asset);
  }
});

test("a machine id with dots (a Gate host name) still gets the document CSP, not the asset one", () => {
  for (const id of ["cloud%3Agate.example.com%3Adev1", "gate.example.com", "a.b"]) {
    assert.match(cspForPath(`/machines/${id}`, hashes), /'sha256-machine'/, id);
  }
  assert.doesNotMatch(cspForPath("/machines/x/logo.png", hashes), /sha256-machine/);
});

test("a changed script is a different hash, so a stale hash file cannot bless it", () => {
  assert.notEqual(scriptHash("self.__next_f.push([1])"), scriptHash("self.__next_f.push([2])"));
});

test("v1's three tiers: documents no-cache, hashed assets immutable, the rest 3600 s", () => {
  assert.equal(cacheTier("/agents", "text/html; charset=utf-8"), CACHE_DOCUMENT);
  assert.equal(cacheTier("/agents.rsc", "text/x-component"), CACHE_DOCUMENT);
  assert.equal(cacheTier("/_next/static/chunks/a.js", "application/javascript; charset=UTF-8"), CACHE_HASHED);
  assert.equal(cacheTier("/manifest.webmanifest", "application/manifest+json"), CACHE_OTHER);
  assert.equal(cacheTier("/icon-192.png", undefined), CACHE_OTHER);
  assert.equal(CACHE_HASHED, "public, max-age=31536000, immutable");
});

test("isHashedAsset: only a build file under /_next/static/ with a file extension", () => {
  assert.equal(isHashedAsset("/_next/static/chunks/a.js"), true);
  assert.equal(isHashedAsset("/_next/static/chunks/a.CSS"), true);
  assert.equal(isHashedAsset("/_next/static/media/font.woff2"), true);
  assert.equal(isHashedAsset("/_next/static/"), false);
  assert.equal(isHashedAsset("/_next/static/chunks/a"), false);
  assert.equal(isHashedAsset("/_next/static/chunks/"), false);
  assert.equal(isHashedAsset("/_next/static"), false);
  assert.equal(isHashedAsset("/_next/staticish/a.js"), false);
  assert.equal(isHashedAsset("/manifest.webmanifest"), false);
  assert.equal(isHashedAsset("/lang-boot.js"), false);
  assert.equal(isHashedAsset("/"), false);
  // The plain bridge's tier rule is the one it had before the operator's exception: any `/_next/static/` path is hashed.
  assert.equal(cacheTier("/_next/static/chunks/a", "application/javascript"), CACHE_HASHED);
});
