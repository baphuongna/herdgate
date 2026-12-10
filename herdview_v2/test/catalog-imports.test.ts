// Catalog import hygiene, rebuilt without vite (D26; ticket 10). Three of v1's checks live elsewhere now:
//   usage badges track runtime imports          -> test/codegen-tavrix.test.ts (tavrixImportsOf)
//   a hoisted <style> becomes a stylesheet      -> test/codegen-tavrix.test.ts (hoistedCssOf), image-wide below
//   the per-item docs split and its index       -> test/catalog-docs.test.ts
// What is left here: nothing in src/ imports docs.json, the image's hoisted styles are all carried or named, and
// every split module is a few KB gz.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { hoistedCssOf } from "../scripts/codegen-tavrix.mjs";
import { planDocs } from "../scripts/catalog-docs.mjs";

const appRoot = fileURLToPath(new URL("..", import.meta.url));
const vendorDir = fileURLToPath(new URL("../../herdview/vendor/tavrix", import.meta.url));
const walk = (dir: string, extension: RegExp): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const path = join(dir, entry.name);
  return entry.isDirectory() ? walk(path, extension) : extension.test(entry.name) ? [path] : [];
});
const itemOf = (path: string): string => /code[\\/]((?:components|blocks|screens|illustrations|motion)[\\/][a-z0-9-]+)[\\/]/.exec(path)?.[1]?.replace("\\", "/") ?? path;

test("every hoisted style in the vendored image is carried into a stylesheet, except the named runtime-built ones", () => {
  const withStyle = walk(join(vendorDir, "code"), /\.tsx$/)
    .filter((path) => /<style href="[^"]+" precedence="default">\s*\{\w+\}\s*<\/style>/.test(readFileSync(path, "utf8")));
  assert.ok(withStyle.length >= 23, `TavrixUI ships ${withStyle.length} files with a hoisted style`);
  // Styles interpolated at runtime stay inline: Catalog-only items, off the app's path. Named, so a new one on the
  // app's path fails here rather than silently losing its rules under the Gateway's strict style-src.
  const kept = ["components/agent-branches", "components/agent-findings", "components/agent-issue-stack", "components/agent-org-chart", "illustrations/model-menu"];
  const left = withStyle.filter((path) => hoistedCssOf(readFileSync(path, "utf8")) === "").map(itemOf);
  assert.deepEqual([...new Set(left)].sort(), kept);
});

test("nothing under src/ imports docs.json — the Catalog reads it one item per file", () => {
  const src = join(appRoot, "src");
  const offenders = walk(src, /\.[cm]?[jt]sx?$/).filter((path) => /(?:from\s+|import\s*\(\s*|import\s+)["'][^"']*docs\.json(?:\?[^"']*)?["']/.test(readFileSync(path, "utf8")))
    .map((path) => path.slice(src.length + 1));
  assert.deepEqual(offenders, [], "a static import, a re-export or a whole-file import() of docs.json puts all 269 items in one chunk");
});

test("docs.json is split per item: one plain-data module each, each a few KB gz", () => {
  const plan = planDocs({ vendorDir });
  const whole = gzipSync(readFileSync(join(vendorDir, "docs.json")), { level: 9 }).length;
  const sizes = [...plan.publicFiles].filter(([name]) => name !== plan.indexFile).map(([, source]) => gzipSync(source, { level: 9 }).length);
  assert.ok(sizes.length >= 269, `${sizes.length} item modules`);
  const largest = Math.max(...sizes);
  assert.ok(largest <= 6000, `the largest item's module is ${largest} B gz (whole file: ${whole} B gz)`);
  assert.ok(largest * 40 < whole, `one item is a fraction of the file: ${largest} B of ${whole} B gz`);
});
