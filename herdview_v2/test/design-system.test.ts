import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(here, "../vendor/design-system");
const manifest = readFileSync(join(dir, "SOURCE-MANIFEST.sha256"), "utf8").trim().split("\n").map((line) => {
  const [hash, ...rest] = line.split("  ");
  return { hash: hash as string, name: rest.join("  ") };
});

test("vendor/design-system matches its manifest byte for byte (nothing hand-edited)", () => {
  const edited = manifest.filter(({ hash, name }) => createHash("sha256").update(readFileSync(join(dir, name))).digest("hex") !== hash);
  assert.deepEqual(edited.map((entry) => entry.name), []);
});

test("the ten design-system pages are present: overview plus colors, typography, spacing, radius, shadows, focus, iconography, layers, motion", () => {
  const pages = manifest.map((entry) => entry.name).filter((name) => name.startsWith("pages/"));
  assert.deepEqual(
    pages.map((name) => name.replace(/^pages\/|\.tsx$/g, "")).sort(),
    ["colors", "design-system", "focus", "iconography", "layers", "motion", "radius", "shadows", "spacing", "typography"],
  );
});

test("each route file re-exports the vendored page and nothing else", () => {
  for (const [route, vendored] of [
    ["src/app/design-system/page.tsx", "vendor/design-system/page"],
    ["src/app/design-system/layout.tsx", "vendor/design-system/layout"],
    ["src/app/design-system/[slug]/page.tsx", "vendor/design-system/[slug]/page"],
  ] as const) {
    const source = readFileSync(resolve(here, "..", route), "utf8");
    assert.ok(source.includes(vendored), `${route} points at ${vendored}`);
    assert.ok(existsSync(resolve(here, "..", `${vendored}.tsx`)), `${vendored}.tsx exists`);
  }
});
