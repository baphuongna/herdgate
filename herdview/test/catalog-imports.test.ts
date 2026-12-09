import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { tavrixImports, vendorHoistedStyles } from "../scripts/catalog-vite.ts";

test("usage badges track runtime imports, not comments, strings, or type-only imports", () => {
  assert.deepEqual(tavrixImports("Example.tsx", `
    // import { TreeView } from '@tavrix/components/tree-view/index';
    const example = "import '@tavrix/components/tooltip/index.css'";
    import { type BadgeTone } from '@tavrix/components/badge/index';
    import type { ReactNode } from 'react';
    import '@tavrix/components/button/index.css';
    import { Button, type ButtonProps } from '@tavrix/components/button/index';
    export { NumberTicker } from '@tavrix/motion/number-ticker';
    const café = () => import('@tavrix/components/tree-view/index');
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
  // TavrixUI 7a8b511 writes integration-picker's text as a plain string literal on the next line: moved the same way.
  const quoted = vendorHoistedStyles(`export const P = () => <style href="ui-p" precedence="default">\n        {CSS}\n      </style>;\nconst CSS =\n  '.ui-pc { color: blue }';\n`, "components/p");
  assert.deepEqual(quoted, { css: ".ui-pc { color: blue }\n", code: 'import "/@hv-vendor-style/components/p.css";\nexport const P = () => <></>;\n\n' });
  assert.equal(vendorHoistedStyles("export const A = () => null;\n", "components/a"), null, "a file without a hoisted style is left alone");
  assert.equal(vendorHoistedStyles('<style href="x" precedence="default">{elsewhere}</style>', "components/b"), null, "a style the file does not carry is not guessed at");
});

test("every hoisted style in the vendored image moves to a CSS chunk, and no file the app builds keeps one", () => {
  const readdirSync = fs.readdirSync, readFileSync = fs.readFileSync;
  const tavrix = fileURLToPath(new URL("../vendor/tavrix/code", import.meta.url));
  const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : /\.tsx$/.test(path) ? [path] : [];
  });
  const withStyle = walk(tavrix).filter((path) => /<style href="[^"]+" precedence="default">/.test(readFileSync(path, "utf8")));
  assert.ok(withStyle.length >= 23, `TavrixUI ships ${withStyle.length} files with a hoisted style`);
  // Styles interpolated at runtime stay in their files: Catalog-only items, off the app's path. Named, so a
  // new one on the app's path fails here rather than silently losing its rules under the Gateway CSP.
  // (agent-branches is new at 7a8b511: its row height is interpolated at runtime. integration-picker's
  // text, a plain string there, is moved like the others — the Insights shelf loads its demo.)
  const kept = ["components/agent-branches/index", "components/agent-findings/index", "components/agent-issue-stack/index", "components/agent-org-chart/index", "illustrations/model-menu/index"];
  const nameOf = (path: string) => /code\/((?:components|blocks|screens|illustrations|motion)\/[a-z0-9-]+)\/(.+)\.tsx$/.exec(path)?.slice(1).join("/");
  const left = withStyle.filter((path) => vendorHoistedStyles(readFileSync(path, "utf8"), "x") === null).map(nameOf);
  assert.deepEqual(left.sort(), kept);
  for (const path of withStyle) {
    const name = nameOf(path);
    assert.ok(name, path);
    if (kept.includes(name)) continue;
    const moved = vendorHoistedStyles(readFileSync(path, "utf8"), name);
    assert.ok(moved && moved.css.trim().length > 0, `${name}: its style text is carried into CSS`);
    // An element, with a body — not the header comment that mentions it (integration-picker's does).
    assert.doesNotMatch(moved.code, /<style href="[^"]+" precedence="default">\s*\{\w+\}\s*<\/style>/, `${name}: no <style> element remains in the module`);
  }
});
