// Ticket 07: the first-load CSS/JS report and the Tailwind class check. The pure parts are tested against
// small fixtures; the real build is only read when a caller runs the script.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  brotliSize,
  checkBuild,
  checkClassTokens,
  collectFirstLoad,
  countCssRules,
  extractCssClasses,
  extractSourceClassTokens,
  formatCheck,
  identifyScript,
  isTailwindLikeToken,
  isTailwindUtilityToken,
  parseIndexReferences,
} from "../scripts/css-report.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const scratchDir = (): string => {
  const base = join(here, "../.tmp");
  mkdirSync(base, { recursive: true });
  return mkdtempSync(join(base, "css-report-"));
};

test("parseIndexReferences keeps local scripts, styles and fonts once, ignoring external and data URLs", () => {
  const html = [
    '<link rel="stylesheet" href="/_next/static/css/a.css" data-precedence="next">',
    '<link rel="preload" as="font" href="/_next/static/media/inter.woff2" crossorigin="anonymous">',
    '<script src="/_next/static/chunks/main.js" async=""></script>',
    '<script src="https://cdn.example/x.js"></script>',
    '<script src="//cdn.example/y.js"></script>',
    '<link rel="stylesheet" href="data:text/css,body{}">',
    '<link rel="stylesheet" href="/_next/static/css/a.css">',
    '<script src="/_next/static/chunks/main.js?dpl=1"></script>',
    '<link rel="icon" href="/icon.png">',
  ].join("\n");
  const refs = parseIndexReferences(html);
  assert.deepEqual(refs, [
    { kind: "style", url: "/_next/static/css/a.css" },
    { kind: "font", url: "/_next/static/media/inter.woff2" },
    { kind: "script", url: "/_next/static/chunks/main.js" },
  ]);
});

test("brotliSize uses quality 9 and shrinks repeated text", () => {
  const raw = Buffer.from("a".repeat(4096));
  assert.ok(brotliSize(raw) > 0);
  assert.ok(brotliSize(raw) < raw.length / 10);
});

test("countCssRules counts style rules, including inside at-rules, and ignores comments and strings", () => {
  const css = [
    "/* .fake { } */",
    "@media (min-width: 1px) { .a { color: red; } .b::after { content: '{'; } }",
    "@keyframes k { from { opacity: 0 } to { opacity: 1 } }",
    ".c { width: .5rem; }",
  ].join("\n");
  assert.equal(countCssRules(css), 5);
});

test("extractCssClasses unescapes Tailwind selectors and skips declarations", () => {
  const css = [
    ".hover\\:bg-red-500:hover{background:red}",
    ".w-\\[10px\\]{width:10px}",
    ".bg-\\(--aui-subtle\\){background:var(--aui-subtle)}",
    ".w-1\\/2{width:50%}",
    ".text-\\[color\\:red\\]{color:red}",
    "@media (min-width: 40rem){.md\\:flex{display:flex}}",
    ".group:hover .group-hover\\:block{display:block}",
    ".a{width:.5rem;content:\".fake{}.cls\"}",
  ].join("\n");
  const classes = extractCssClasses(css);
  for (const name of [
    "hover:bg-red-500",
    "w-[10px]",
    "bg-(--aui-subtle)",
    "w-1/2",
    "text-[color:red]",
    "md:flex",
    "group",
    "group-hover:block",
    "a",
  ]) {
    assert.ok(classes.has(name), `missing ${name}`);
  }
  assert.ok(!classes.has("fake"), "a selector inside a string is not a class");
});

test("isTailwindLikeToken accepts utilities and app class names, rejects prose, paths and CSS variables", () => {
  for (const token of [
    "flex",
    "bg-red-500",
    "hover:bg-(--aui-subtle)",
    "text-(length:--aui-text-12)",
    "w-[10px]",
    "pointer-coarse:min-h-11",
    "ui-as-side",
    "hv-agent-mark",
    "rounded-md",
    "group",
  ]) {
    assert.ok(isTailwindLikeToken(token), token);
  }
  for (const token of ["Settings", "src/app/globals.css", "--aui-ink", "[role=treeitem]", "http://x", "settings.title"]) {
    assert.ok(!isTailwindLikeToken(token), token);
  }
});

test("extractSourceClassTokens finds className, cn/clsx/cva and quoted utility strings, and lists dynamic templates", () => {
  const source = `
    const X = { a: "rounded-md shadow-card" };
    const prose = "not a class string";
    const sel = "[role=treeitem]";
    const cssVar = "--aui-ink";
    const view = <div className="flex gap-2" title="x">
      <span className={on ? "hidden" : "block"} />
      <span className={\`text-\${tone} p-1\`} />
      <span className={\`flex \${phone ? "min-h-13" : "min-h-9"} p-1\`} />
      <span className={cn("items-center", on && "justify-between")} />
      <span className={clsx("m-2")} />
      <span className={cva("px-3", { variants: { size: { sm: "text-xs" } } })} />
    </div>;
  `;
  const { tokens, dynamic } = extractSourceClassTokens(source, "fixture.tsx");
  for (const name of [
    "flex", "gap-2", "hidden", "block", "p-1", "items-center", "justify-between", "m-2", "px-3", "text-xs",
    "rounded-md", "shadow-card", "min-h-13", "min-h-9",
  ]) {
    assert.ok(tokens.has(name), `missing ${name}`);
  }
  assert.ok(!tokens.has("text-"), "a token cut by interpolation is not extracted");
  for (const name of ["not", "a", "class", "string", "[role=treeitem]", "--aui-ink"]) {
    assert.ok(!tokens.has(name), `unexpected ${name}`);
  }
  assert.ok(dynamic.some((d) => d.expression.includes("tone")), "the dynamic template expression is listed");
});

test("checkClassTokens reports missing tokens but not Tailwind marker classes", () => {
  const tokens = new Map([
    ["flex", ["a.tsx:1"]],
    ["group", ["a.tsx:2"]],
    ["missing-thing", ["a.tsx:3"]],
  ]);
  const css = new Set(["flex"]);
  assert.deepEqual(checkClassTokens(tokens, css), [{ token: "missing-thing", files: ["a.tsx:3"] }]);
});

test("identifyScript names the library or dictionary a bundle mostly holds", () => {
  assert.equal(identifyScript("var x=1;__reactFiber$abc").label, "react-dom");
  assert.equal(identifyScript("xterm-helper-textarea").label, "xterm");
  assert.equal(identifyScript("cm-content cm-editor").label, "CodeMirror");
  assert.equal(identifyScript("katex-display").label, "KaTeX");
  assert.equal(identifyScript("mermaid.render").label, "Mermaid");
  assert.equal(identifyScript("framer-motion").label, "Framer Motion");
  assert.equal(identifyScript('"Tùy chọn theo thiết bị, chỉ lưu trong trình duyệt này"').label, "Vietnamese dictionary");
  assert.equal(identifyScript('"Per-device preferences, stored in this browser only"').label, "English dictionary");
  assert.equal(identifyScript("next-hmr-refresh").label, "Next.js App Router runtime");
  assert.equal(identifyScript("__core-js_shared__").label, "core-js polyfills");
  assert.equal(identifyScript("function app(){}").label, "app code / other");
});

test("isTailwindUtilityToken separates Tailwind utilities from app custom classes and invalid radii", () => {
  for (const token of ["flex", "hover:bg-red-500", "rounded-md", "text-(length:--aui-text-12)", "bg-red-500/50"]) {
    assert.ok(isTailwindUtilityToken(token), token);
  }
  for (const token of ["ui-as-side", "hv-agent-mark", "rounded-2", "border-accent", "hover:text-fg", "settings.title"]) {
    assert.ok(!isTailwindUtilityToken(token), token);
  }
});

test("collectFirstLoad counts by type and finds the largest stylesheet's rules and the five largest scripts", () => {
  const dir = scratchDir();
  try {
    mkdirSync(join(dir, "_next/static/css"), { recursive: true });
    mkdirSync(join(dir, "_next/static/chunks"), { recursive: true });
    mkdirSync(join(dir, "_next/static/media"), { recursive: true });
    writeFileSync(join(dir, "index.html"), [
      '<link rel="stylesheet" href="/_next/static/css/a.css">',
      '<link rel="stylesheet" href="/_next/static/css/b.css">',
      '<link rel="preload" as="font" href="/_next/static/media/f.woff2">',
      '<script src="/_next/static/chunks/a.js"></script>',
      '<script src="/_next/static/chunks/b.js"></script>',
      '<script src="/_next/static/chunks/c.js"></script>',
      '<script src="/_next/static/chunks/d.js"></script>',
      '<script src="/_next/static/chunks/e.js"></script>',
      '<script src="/_next/static/chunks/f.js"></script>',
    ].join("\n"));
    writeFileSync(join(dir, "_next/static/css/a.css"), ".a{color:red}.b{color:blue}");
    writeFileSync(join(dir, "_next/static/css/b.css"), ".c{color:green}");
    writeFileSync(join(dir, "_next/static/media/f.woff2"), Buffer.alloc(64, 7));
    for (const [name, size] of [["a", 10], ["b", 20], ["c", 30], ["d", 40], ["e", 50], ["f", 60]] as const) {
      writeFileSync(join(dir, `_next/static/chunks/${name}.js`), `${name}${"x".repeat(size)}__reactFiber`);
    }
    const report = collectFirstLoad(dir);
    assert.equal(report.byType.style.count, 2);
    assert.equal(report.byType.script.count, 6);
    assert.equal(report.byType.font.count, 1);
    assert.equal(report.byType.font.raw, 64);
    assert.equal(report.largestStyle.url, "/_next/static/css/a.css");
    assert.equal(report.largestStyle.rules, 2);
    assert.deepEqual(report.topScripts.map((s) => s.url), [
      "/_next/static/chunks/f.js",
      "/_next/static/chunks/e.js",
      "/_next/static/chunks/d.js",
      "/_next/static/chunks/c.js",
      "/_next/static/chunks/b.js",
    ]);
    assert.equal(report.topScripts[0]?.label, "react-dom");
    assert.ok(report.byType.script.brotli > 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// Ticket 07's guard on a real build: the trees `globals.css` names with `@source` are the ones this check reads.
const SOURCE_TREES = ["src", ".tavrix", "vendor/tavrix/code", "vendor/design-system"];
const PACKAGE_BUILD = join(here, "../out-pkg");
const noPackageBuild = existsSync(join(PACKAGE_BUILD, "index.html")) ? false : "no package build: run `npm run build:package` first";

test("the package build's CSS has every Tailwind utility the four scanned trees use", { skip: noPackageBuild }, () => {
  const result = checkBuild(PACKAGE_BUILD, SOURCE_TREES, join(here, "../"));
  // A utility that is used but missing is a screen that lost its style: the whole list is the message.
  assert.deepEqual(result.missingUtilities.map((item) => `${item.token} (${item.files.slice(0, 3).join(", ")})`), []);
  assert.ok(result.sourceFileCount > 100, formatCheck(result, SOURCE_TREES));
  assert.ok(result.cssFiles > 10, "the check read the build's stylesheets");
});
