import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { parseSync, Visitor } from "vite";
import {
  docChunkName, docDigest, docModuleSource, docsIndexSource, gzBytes, readTavrixDocs, tavrixDocsPlugin, tavrixImports, vendorHoistedStyles,
} from "../scripts/catalog-vite.ts";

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

/*
 * Catalog docs (10/12/2026): vendor/tavrix/docs.json documents every item — when to use, props, accessibility — and
 * is one 1.49 MB file (347 206 B gz, as large as the app entry). These keep it out of every bundle as a whole: nothing
 * under src/ imports it, the build splits it per item, and each piece stays a small file.
 */
const appRoot = fileURLToPath(new URL("..", import.meta.url));
const walkSources = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const path = join(dir, entry.name);
  return entry.isDirectory() ? walkSources(path) : /\.[cm]?[jt]sx?$/.test(entry.name) ? [path] : [];
});

/** Every module specifier a file asks for: static imports, re-exports and literal dynamic imports (not comments, not strings). */
function importSpecifiers(path: string, source: string): string[] {
  const { program, module } = parseSync(path, source);
  const ids = module.staticImports.map((entry) => entry.moduleRequest.value);
  for (const statement of module.staticExports) for (const entry of statement.entries) if (entry.moduleRequest) ids.push(entry.moduleRequest.value);
  new Visitor({ ImportExpression(node) { if (node.source.type === "Literal") ids.push(String(node.source.value)); } }).visit(program);
  return ids;
}

test("nothing under src/ imports docs.json — the Catalog reads it one item per file", () => {
  const src = join(appRoot, "src");
  const offenders = walkSources(src).flatMap((path) => importSpecifiers(path, fs.readFileSync(path, "utf8"))
    .filter((specifier) => /(?:^|\/)docs\.json(?:$|\?)/.test(specifier)).map((specifier) => `${path.slice(src.length + 1)} → ${specifier}`));
  assert.deepEqual(offenders, [], "a static import, a re-export or a whole-file import() of docs.json puts all 269 items in one chunk");
});

test("docs.json is split per item: every catalog key once, one plain-data module each, each a few KB gz", () => {
  const catalog = JSON.parse(fs.readFileSync(join(appRoot, "vendor/tavrix/catalog.json"), "utf8")) as { section: string; id: string }[];
  const { keys, docs } = readTavrixDocs(appRoot);
  assert.deepEqual([...keys].sort(), catalog.map(({ section, id }) => `${section}/${id}`).sort(), "docs.json and catalog.json list the same items");
  assert.ok(keys.length >= 269, `the image at 7a8b511 documents ${keys.length} items`);
  const whole = gzipSync(fs.readFileSync(join(appRoot, "vendor/tavrix/docs.json")), { level: 9 }).length;
  const sizes: number[] = [];
  for (const key of keys) {
    const source = docModuleSource(docs[key]);
    // The module text is JavaScript (an object literal), and carries exactly the vendor's item.
    const roundTrip = new Function(`return ${source.slice("export default ".length, -2)}`)();
    assert.deepEqual(roundTrip, docs[key], key);
    assert.deepEqual(JSON.parse(JSON.stringify(roundTrip)), docs[key], `${key}: plain JSON data`);
    sizes.push(gzBytes(source));
  }
  const largest = Math.max(...sizes);
  assert.equal(docModuleSource({ a: 1 }), 'export default {"a":1};\n');
  assert.ok(largest <= 6000, `the largest item's module is ${largest} B gz (whole file: ${whole} B gz)`);
  assert.ok(largest * 40 < whole, `one item is a fraction of the file: ${largest} B of ${whole} B gz`);
  console.log(`docs.json → ${keys.length} modules: gz min ${Math.min(...sizes)} / median ${sizes.toSorted((a, b) => a - b)[sizes.length >> 1]} / max ${largest} B, total ${sizes.reduce((n, size) => n + size, 0)} B; the whole file is ${whole} B gz`);
});

test("the index names each item's file after it and maps every key once", () => {
  assert.equal(docChunkName("components/button"), "tavrix-doc-components-button");
  assert.equal(docChunkName("motion/tilt-card"), "tavrix-doc-motion-tilt-card");
  const source = docsIndexSource(["components/button", "screens/app-shell"], (key) => `URL(${key})`);
  assert.equal(source, 'export const docs = {\n"components/button": URL(components/button),\n"screens/app-shell": URL(screens/app-shell),\n};\n');
});

test("the plugin hands the dev server a loader per item, and a build one asset per item plus an index that names them", () => {
  const { keys, docs } = readTavrixDocs(appRoot);
  type File = { type: string; name?: string; source?: string };
  type Ctx = { addWatchFile(): void; emitFile?(file: File): string; getFileName?(referenceId: string): string; environment?: { name?: string; config?: { consumer?: string } } };
  type Hook = (this: Ctx, ...args: unknown[]) => unknown;
  const ctx = (overrides: Partial<Ctx> = {}): Ctx => ({ addWatchFile() {}, ...overrides });
  const call = (hook: unknown, self: Ctx, ...args: unknown[]) => (hook as Hook).call(self, ...args);
  const INDEX = "\0virtual:tavrix-docs-index";
  const WHERE = "\0virtual:tavrix-docs-url";
  const BUTTON = "\0virtual:tavrix-doc/components/button";

  // Dev: the index holds `() => import("virtual:tavrix-doc/<key>")`; each module loads on demand; an unknown key stays unresolved.
  const dev = tavrixDocsPlugin(appRoot);
  call(dev.configResolved, ctx({}), { command: "serve" });
  assert.equal(call(dev.resolveId, ctx({}), "virtual:tavrix-docs-index"), INDEX);
  assert.equal(call(dev.resolveId, ctx({}), "virtual:tavrix-doc/components/button"), BUTTON);
  assert.equal(call(dev.resolveId, ctx({}), "virtual:tavrix-doc/components/no-such-item"), null);
  assert.equal(call(dev.resolveId, ctx({}), "virtual:tavrix-doc/../../etc/passwd"), null, "the key has to be a catalog section/id");
  assert.equal(call(dev.load, ctx({}), BUTTON), docModuleSource(docs["components/button"]));
  assert.equal(call(dev.load, ctx({}), "\0virtual:tavrix-doc/components/no-such-item"), null);
  const devIndex = call(dev.load, ctx({}), INDEX) as string;
  assert.equal((devIndex.match(/: \(\) => import\(/g) ?? []).length, keys.length, "one loader per item");
  assert.ok(devIndex.includes('"components/button": () => import("virtual:tavrix-doc/components/button")'));
  assert.doesNotMatch(devIndex, /ROLLUP_FILE_URL|\/assets\//, "no chunk URL exists on the dev server");

  // Where the index is: the dev server's browser builds its URL from the module's own (so `?retry=n` makes a new
  // import of a failed one); Vite's SSR runner, which cannot import a URL, gets the loader.
  assert.equal(call(dev.resolveId, ctx({}), "virtual:tavrix-docs-url"), WHERE);
  const devWhere = call(dev.load, ctx({}), WHERE) as string;
  assert.equal(devWhere, 'const index = "__x00__virtual:tavrix-docs-index";\nexport default new URL(index, import.meta.url).href;\n');
  assert.equal(call(dev.resolveId, ctx({ environment: { name: "ssr", config: { consumer: "server" } } }), "virtual:tavrix-docs-url"), `${WHERE}?loader`);
  assert.equal(call(dev.resolveId, ctx({ environment: { name: "client", config: { consumer: "client" } } }), "virtual:tavrix-docs-url"), WHERE);
  assert.equal(call(dev.load, ctx({}), `${WHERE}?loader`), 'export default () => import("virtual:tavrix-docs-index");\n');

  // Build: one asset per item, named after it, and the index is an asset too — emitted with each item's digest where
  // its file name goes (no name exists yet, and the hash in the index's own name then follows every item's content),
  // `generateBundle` swapping the digests for the names, relative to the index.
  const build = tavrixDocsPlugin(appRoot);
  call(build.configResolved, ctx({}), { command: "build" });
  assert.equal(call(build.resolveId, ctx({ environment: { name: "client", config: { consumer: "client" } } }), "virtual:tavrix-docs-url"), WHERE, "a build is the browser's side");
  const emitted: File[] = [];
  call(build.buildStart, ctx({ emitFile: (file) => { emitted.push(file as never); return `ref${emitted.length}`; } }));
  assert.equal(emitted.length, keys.length + 1);
  assert.ok(emitted.every((file) => file.type === "asset"), "an asset, never a chunk: a chunk would be an entry of the precache list (shell.json)");
  assert.deepEqual(emitted.slice(0, 2).map((file) => file.name), ["tavrix-doc-components-ai-answer.js", "tavrix-doc-components-chat-composer.js"], "the first two, in the file's order");
  const button = keys.indexOf("components/button");
  assert.equal(emitted[button].source, docModuleSource(docs["components/button"]));
  const [indexFile] = emitted.slice(keys.length);
  assert.equal(indexFile.name, "tavrix-docs-index.js");
  const buttonDigest = docDigest(docModuleSource(docs["components/button"]));
  assert.match(buttonDigest, /^[0-9a-f]{12}$/);
  assert.notEqual(buttonDigest, docDigest(docModuleSource(docs["components/alert"])), "a digest follows the item's text");
  assert.ok((indexFile.source as string).includes(`"components/button": "${buttonDigest}"`), "the digest stands in for the file name");
  assert.throws(() => call(build.load, ctx({}), INDEX), /is an asset in a build/, "importing the index module in a build would make a chunk of every item again");
  const named: Record<string, string> = { ref1: "assets/tavrix-doc-components-ai-answer-9b1c.js", [`ref${button + 1}`]: "assets/tavrix-doc-components-button-4d2e.js", [`ref${keys.length + 1}`]: "assets/tavrix-docs-index-7a0b3c.js" };
  const fileName = (referenceId: string): string => named[referenceId] ?? `assets/other-${referenceId}.js`;
  const bundle: Record<string, { type: string; fileName: string; source: string }> = { "assets/tavrix-docs-index-7a0b3c.js": { type: "asset", fileName: "assets/tavrix-docs-index-7a0b3c.js", source: indexFile.source as string } };
  call(build.generateBundle, ctx({ getFileName: fileName }), {}, bundle);
  const buildIndex = bundle["assets/tavrix-docs-index-7a0b3c.js"].source;
  assert.equal(buildIndex, docsIndexSource(keys, (key) => JSON.stringify(fileName(`ref${keys.indexOf(key) + 1}`).replace("assets/", ""))));
  assert.ok(buildIndex.includes('"components/button": "tavrix-doc-components-button-4d2e.js"'), "the file name its emission returned, relative to the index");
  assert.ok(buildIndex.includes('"components/ai-answer": "tavrix-doc-components-ai-answer-9b1c.js"'));
  assert.doesNotMatch(buildIndex, /"[0-9a-f]{12}"/, "no digest is left");
  assert.equal(call(build.load, ctx({}), WHERE), "export default import.meta.ROLLUP_FILE_URL_ref" + (keys.length + 1) + ";\n", "the build says where the index is by the reference its emission returned");
  assert.equal(call(build.load, ctx({}), BUTTON), docModuleSource(docs["components/button"]), "the same module text in both modes");
});
