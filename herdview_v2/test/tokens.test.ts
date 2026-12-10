import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(here, "..");
const repoRoot = resolve(appRoot, "..");
const vendorCode = join(repoRoot, "herdview/vendor/tavrix/code");
const tokensFile = join(appRoot, "src/app/tokens.css");
const tokensCss = readFileSync(tokensFile, "utf8");

function walk(dir: string, accept: (file: string) => boolean): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === "node_modules" || name === ".next" || name === ".tavrix" || name === ".tmp" || name === "out-next") return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path, accept) : accept(path) ? [path] : [];
  });
}

/** `--aui-*` names read as `var(--aui-x` anywhere under vendor/tavrix/code. */
const namesReadByVendor = (): string[] => {
  const names = new Set<string>();
  for (const file of walk(vendorCode, (f) => /\.(css|tsx?)$/.test(f))) {
    for (const [, name] of readFileSync(file, "utf8").matchAll(/var\(\s*(--aui-[a-z0-9-]+)/g)) names.add(name as string);
  }
  return [...names].sort();
};
/** Written by a vendor component onto its own element at runtime: a binding, not theme input. */
const isRuntimeBinding = (name: string): boolean => name.startsWith("--aui-tw-");
const definitionsIn = (css: string): Set<string> => new Set([...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/(--aui-[a-z0-9-]+)\s*:/g)].map((m) => m[1] as string));

test("vendor reads 67 --aui-* names: 26 runtime bindings, 41 tokens", () => {
  const read = namesReadByVendor();
  assert.equal(read.length, 67);
  assert.equal(read.filter(isRuntimeBinding).length, 26);
});

test("tokens.css defines every --aui-* token the vendor reads, in dark and in light", () => {
  const read = namesReadByVendor().filter((name) => !isRuntimeBinding(name));
  const [dark, light] = tokensCss.split('[data-theme="light"] {');
  assert.ok(dark && light, "tokens.css has a dark block and a light block");
  const darkNames = definitionsIn(dark);
  const lightNames = definitionsIn(light);
  assert.deepEqual(read.filter((n) => !darkNames.has(n)), [], "read by vendor, missing from dark");
  // Light overrides the dark block: shape, type and motion tokens are theme-independent and live in dark only.
  const effectiveLight = new Set([...darkNames, ...lightNames]);
  assert.deepEqual(read.filter((n) => !effectiveLight.has(n)), [], "read by vendor, missing from light");
  assert.deepEqual([...lightNames].filter((n) => !darkNames.has(n)), [], "light-only token has no dark value");
});

test("tokens.css does not define a runtime binding (--aui-tw-*)", () => {
  assert.deepEqual([...definitionsIn(tokensCss)].filter(isRuntimeBinding), []);
});

const appCss = (): string[] => walk(join(appRoot, "src"), (f) => f.endsWith(".css")).filter((f) => f !== tokensFile);
const stripComments = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, "");

test("lint: no #rrggbb, rgb(, hsl( or oklch( in app CSS outside tokens.css", () => {
  const offenders = appCss().flatMap((file) =>
    [...stripComments(readFileSync(file, "utf8")).matchAll(/#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\(/g)].map(
      (m) => `${relative(appRoot, file)}: ${m[0]}`,
    ),
  );
  assert.deepEqual(offenders, []);
});

test("lint: no --aui-* definition outside tokens.css, and no other colour namespace", () => {
  const offenders: string[] = [];
  for (const file of appCss()) {
    const css = stripComments(readFileSync(file, "utf8"));
    for (const [, name] of css.matchAll(/(--aui-[a-z0-9-]+)\s*:/g)) offenders.push(`${relative(appRoot, file)}: defines ${name}`);
    // `@theme inline { --color-x: var(--aui-y) }` is a Tailwind name for a token; any other colour property is a palette.
    for (const [, name, value] of css.matchAll(/(--(?:color|colour|palette|hv-color|hv-bg|hv-fg)[a-z0-9-]*)\s*:\s*([^;}]+)/g)) {
      if (!/^var\(--aui-[a-z0-9-]+\)$/.test((value as string).trim())) offenders.push(`${relative(appRoot, file)}: ${name}: ${value}`);
    }
  }
  assert.deepEqual(offenders, []);
});

test("lint: the lint scans the CSS it is meant to (globals.css is in scope, vendor is not)", () => {
  const files = appCss().map((f) => relative(appRoot, f).split(sep).join("/"));
  assert.ok(files.includes("src/app/globals.css"));
  assert.ok(files.every((f) => !f.includes("vendor/")));
});

test("lint: no !important in app CSS (architecture section 5)", () => {
  const offenders = appCss().filter((f) => /!important/.test(stripComments(readFileSync(f, "utf8"))));
  assert.deepEqual(offenders.map((f) => relative(appRoot, f)), []);
});

test("globals.css imports Tailwind and tokens.css, and maps tokens to Tailwind names", () => {
  const css = readFileSync(join(appRoot, "src/app/globals.css"), "utf8");
  assert.match(css, /@import "tailwindcss";/);
  assert.match(css, /@import "\.\/tokens\.css";/);
  assert.match(css, /@theme inline \{/);
  for (const name of ["--color-surface", "--color-muted", "--color-line"]) assert.match(css, new RegExp(`${name}: var\\(--aui-`));
});

/** Specifiers of static imports, `export … from`, dynamic imports and require calls. */
function specifiers(source: string): string[] {
  return [...source.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["']([^"']+)["']/g)].map((m) => m[1] as string);
}

test("lint: nothing under herdview_v2/ imports from herdview/src/components or herdview/src/styles", () => {
  const forbidden = [join(repoRoot, "herdview/src/components"), join(repoRoot, "herdview/src/styles")];
  const thisFile = fileURLToPath(import.meta.url);
  const files = ["src", "server", "scripts", "test", "adapter"].flatMap((dir) => {
    try {
      return walk(join(appRoot, dir), (f) => /\.(m?[jt]sx?|css)$/.test(f) && f !== thisFile);
    } catch {
      return []; // a tree another ticket has not copied yet
    }
  });
  assert.ok(files.length > 0);
  const offenders: string[] = [];
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    const imports = file.endsWith(".css") ? [...source.matchAll(/@import\s+(?:url\()?["']([^"']+)["']/g)].map((m) => m[1] as string) : specifiers(source);
    for (const specifier of imports) {
      const target = specifier.startsWith(".") ? resolve(dirname(file), specifier) : specifier;
      const hit = forbidden.some((dir) => target === dir || target.startsWith(dir + sep) || target.startsWith(dir + "/"))
        || /(^|\/)herdview\/src\/(components|styles)(\/|$)/.test(specifier);
      if (hit) offenders.push(`${relative(appRoot, file)} -> ${specifier}`);
    }
  }
  assert.deepEqual(offenders, []);
});

test("the import lint recognises every import form it claims to", () => {
  const sample = `import a from "x"; import "y"; export * from "z"; const b = await import("w"); const c = require("v");`;
  assert.deepEqual(specifiers(sample), ["x", "y", "z", "w", "v"]);
});
