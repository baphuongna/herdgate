import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveVendorFile } from "../src/lib/vendor-source.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
let base: string;
let root: string;

before(() => {
  mkdirSync(join(here, "../.tmp"), { recursive: true });
  base = mkdtempSync(join(here, "../.tmp/vendor-"));
  root = join(base, "vendor");
  mkdirSync(join(root, "tavrix/code/components/button"), { recursive: true });
  writeFileSync(join(root, "tavrix/catalog.json"), "[]");
  writeFileSync(join(root, "tavrix/code/components/button/index.tsx"), "export const B = 1;");
  writeFileSync(join(root, "tavrix/logo.png"), "x");
  writeFileSync(join(base, "secret.txt"), "outside");
});
after(() => rmSync(base, { recursive: true, force: true }));

test("a text file inside the vendor root is served", () => {
  const found = resolveVendorFile(root, "/herdview/vendor/tavrix/code/components/button/index.tsx");
  assert.equal(found.status, 200);
  assert.equal(resolveVendorFile(root, "/herdview/vendor/tavrix/catalog.json").status, 200);
});

test("a path that leaves the root is 403, encoded or not", () => {
  assert.equal(resolveVendorFile(root, "/herdview/vendor/..%2Fsecret.txt").status, 403);
  assert.equal(resolveVendorFile(root, "/herdview/vendor/tavrix/..%2F..%2Fsecret.txt").status, 403);
  assert.equal(resolveVendorFile(root, "/herdview/vendor/%2e%2e/secret.txt").status, 403);
});

test("a symlink inside the root that points outside is 403", (context) => {
  try {
    symlinkSync(join(base, "secret.txt"), join(root, "tavrix/link.txt"));
  } catch {
    context.skip("symlinks need a privilege on this host");
    return;
  }
  assert.equal(resolveVendorFile(root, "/herdview/vendor/tavrix/link.txt").status, 403);
});

test("a binary extension, a missing file and a directory are 404; a bad escape and a NUL are 400", () => {
  assert.equal(resolveVendorFile(root, "/herdview/vendor/tavrix/logo.png").status, 404);
  assert.equal(resolveVendorFile(root, "/herdview/vendor/tavrix/nope.tsx").status, 404);
  assert.equal(resolveVendorFile(root, "/herdview/vendor/tavrix/code.tsx").status, 404);
  assert.equal(resolveVendorFile(root, "/herdview/vendor/tavrix/%E0%A4%A").status, 400);
  assert.equal(resolveVendorFile(root, "/herdview/vendor/tavrix/a%00.tsx").status, 400);
  assert.equal(resolveVendorFile(root, "/elsewhere/x.tsx").status, 404);
});

test("no vendor directory at all is 410 (not packaged), which the Catalog words differently from 404", () => {
  assert.equal(resolveVendorFile(join(base, "absent"), "/herdview/vendor/tavrix/catalog.json").status, 410);
});
