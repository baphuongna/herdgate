import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { confluenceImports, vendorHoistedStyles } from "../scripts/catalog-vite.ts";

test("usage badges track runtime imports, not comments, strings, or type-only imports", () => {
  assert.deepEqual(confluenceImports("Example.tsx", `
    // import { TreeView } from '@confluence/components/tree-view/index';
    const example = "import '@confluence/components/tooltip/index.css'";
    import { type BadgeTone } from '@confluence/components/badge/index';
    import type { ReactNode } from 'react';
    import '@confluence/components/button/index.css';
    import { Button, type ButtonProps } from '@confluence/components/button/index';
    export { NumberTicker } from '@confluence/motion/number-ticker';
    const café = () => import('@confluence/components/tree-view/index');
    export const UI = () => <Button />;
  `), ["components/button", "components/tree-view", "motion/number-ticker"]);
});

test("a vendored item's React-hoisted <style> becomes a CSS chunk the Gateway CSP allows", () => {
  const source = `import * as React from "react";
export const Popover = () => (
  <div popover="manual">
    {/* React 19 hoists this into <head> once */}
    <style href="ui-popover-clean" precedence="default">
      {css}
    </style>
    {children}
  </div>
);
const css = /* css */ \`
.ui-popc { color: red }
\`;
`;
  const moved = vendorHoistedStyles(source, "components/popover");
  assert.ok(moved, "the file carries its own style text");
  assert.equal(moved.css, ".ui-popc { color: red }\n");
  assert.match(moved.code, /^import "\/@hv-vendor-style\/components\/popover\.css";\n/);
  assert.doesNotMatch(moved.code, /<style|const css/, "neither the element nor the text stays in the module");
  assert.equal(vendorHoistedStyles("export const A = () => null;\n", "components/a"), null, "a file without a hoisted style is left alone");
  assert.equal(vendorHoistedStyles('<style href="x" precedence="default">{elsewhere}</style>', "components/b"), null, "a style the file does not carry is not guessed at");
});

test("every hoisted style in the vendored image moves to a CSS chunk, and no file the app builds keeps one", () => {
  const readdirSync = fs.readdirSync, readFileSync = fs.readFileSync;
  const confluence = fileURLToPath(new URL("../vendor/confluence/code", import.meta.url));
  const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : /\.tsx$/.test(path) ? [path] : [];
  });
  const withStyle = walk(confluence).filter((path) => /<style href="[^"]+" precedence="default">/.test(readFileSync(path, "utf8")));
  assert.ok(withStyle.length >= 23, `the overwrite left ${withStyle.length} files with a hoisted style`);
  // Styles interpolated at runtime stay in their files: Catalog-only items, off the app's path. Named, so a
  // new one on the app's path fails here rather than silently losing its rules under the Gateway CSP.
  const kept = ["components/agent-findings/index", "components/agent-issue-stack/index", "components/agent-org-chart/index", "illustrations/model-menu/index"];
  const nameOf = (path: string) => /code\/((?:components|blocks|screens|illustrations|motion)\/[a-z0-9-]+)\/(.+)\.tsx$/.exec(path)?.slice(1).join("/");
  const left = withStyle.filter((path) => vendorHoistedStyles(readFileSync(path, "utf8"), "x") === null).map(nameOf);
  assert.deepEqual(left.sort(), kept);
  for (const path of withStyle) {
    const name = nameOf(path);
    assert.ok(name, path);
    if (kept.includes(name)) continue;
    const moved = vendorHoistedStyles(readFileSync(path, "utf8"), name);
    assert.ok(moved && moved.css.trim().length > 0, `${name}: its style text is carried into CSS`);
    assert.doesNotMatch(moved.code, /<style href=/, `${name}: no <style> element remains in the module`);
  }
});
