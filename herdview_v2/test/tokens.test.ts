import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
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

/** kit-first K2: src/screens/ holds forks of the kit's screens; their CSS is the vendor's, kept as it is (like vendor/). */
const KIT_FORKS = join(appRoot, "src", "screens");
const appCss = (): string[] => walk(join(appRoot, "src"), (f) => f.endsWith(".css")).filter((f) => f !== tokensFile && !f.startsWith(KIT_FORKS));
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

/**
 * Ticket 12 clean-up: every `#rrggbb` / `#rgb` colour literal anywhere under `src/`, `server/`, `adapter/` or
 * `public/` (excluding generated `public/catalog-docs/`) is either in `src/app/tokens.css` or in one of the
 * documented exception files that cannot read CSS custom properties at runtime.
 */
const HEX_EXCEPTIONS = new Set([
  "src/app/tokens.css",
  // SVG data-URI favicon cannot read CSS custom properties at runtime.
  "src/lib/client/back-layers.ts",
  // Metadata / standalone HTML / JSON / SVG data-URI previews that cannot load tokens.css (each token-synced by tests).
  "src/app/layout.tsx",
  "src/app/base/_ui/sample-props.ts",
  "server/operator.ts",
  "public/manifest.webmanifest",
  "public/offline.html",
]);

const stripCodeComments = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
const HEX_RE = /(?<![.\w])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;
const hexColoursIn = (text: string, isCode: boolean): string[] => {
  const clean = stripCodeComments(text).replace(/&#x?[0-9a-fA-F]+;/g, "");
  // In JS/TS, hex colours only appear inside strings/templates; unquoted `#add(...)` or `#ace = 1` is a private class member.
  const body = isCode ? [...clean.matchAll(/(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)/g)].map((m) => m[0]).join(" ") : clean;
  return [...body.matchAll(HEX_RE)].map((m) => m[0]);
};

/** Files under `roots` that git does not track (a sketch kept only on this machine, a scratch file): not the repo's to measure. */
function untrackedUnder(roots: string[]): Set<string> {
  const out = new Set<string>();
  try {
    // Without --exclude-standard, ignored files are listed too: what is not committed is not shipped.
    for (const line of execFileSync("git", ["ls-files", "--others", "--", ...roots], { cwd: appRoot, encoding: "utf8" }).split("\n")) if (line) out.add(line);
  } catch { /* not a git checkout: everything on disk counts */ }
  return out;
}

/** Every file under `roots`, minus `skip`, that holds a colour literal, as `"path: #hex, …"`. */
function colourOffenders(roots: string[], skip: Set<string> = new Set()): string[] {
  const offenders: string[] = [];
  for (const dir of roots) {
    for (const file of walk(join(appRoot, dir), (f) => /\.(m?[jt]sx?|css|html|webmanifest)$/.test(f))) {
      const rel = relative(appRoot, file).split(sep).join("/");
      if (rel.startsWith("public/catalog-docs/") || rel.startsWith("src/screens/app-shell/") || HEX_EXCEPTIONS.has(rel) || skip.has(rel)) continue;
      const hits = hexColoursIn(readFileSync(file, "utf8"), /\.(m?[jt]sx?)$/.test(rel));
      if (hits.length > 0) offenders.push(`${rel}: ${[...new Set(hits)].join(", ")}`);
    }
  }
  return offenders;
}

test("lint: no #rrggbb colour literal outside tokens.css and the documented non-CSS exceptions", () => {
  const roots = ["src", "server", "adapter", "public"];
  // The lint measures what the repo ships. A file git does not track — a review sketch under public/review/ kept by
  // .git/info/exclude on one machine — is not shipped, and left this suite red there while main was clean.
  const untracked = untrackedUnder(roots);
  assert.equal(untracked.has("src/app/tokens.css"), false, "a tracked file is never skipped");
  assert.equal(untracked.has("public/manifest.webmanifest"), false, "a tracked file is never skipped");
  assert.deepEqual(colourOffenders(roots, untracked), []);
  // Both ways: the same colour literal is measured in a tracked file's place and ignored in an untracked one.
  const probe = join(appRoot, "public", `zz-colour-lint-probe-${process.pid}.css`);
  writeFileSync(probe, "a { color: #abcdef; }\n");
  try {
    const line = (list: string[]) => list.find(entry => entry.startsWith("public/zz-colour-lint-probe-"));
    assert.match(line(colourOffenders(["public"])) ?? "", /^public\/zz-colour-lint-probe-.*: #abcdef$/, "measured when nothing is skipped");
    assert.equal(line(colourOffenders(["public"], untrackedUnder(["public"]))), undefined, "not measured when git does not track it");
  } finally {
    rmSync(probe, { force: true });
  }
  // Positive & negative controls: catches hex colours in strings/templates/CSS; ignores comments and JS private members.
  assert.deepEqual(hexColoursIn("class X { #add() {} #ace = 1; f() { this.#add(); return '#111113'; } } /* #ffffff */", true), ["#111113"]);
  assert.deepEqual(hexColoursIn("body { color: #abc; /* #def */ }", false), ["#abc"]);
});

test("lint: sample-props.ts and public/offline.html stay synced to tokens.css", () => {
  const [dark, light] = tokensCss.split('[data-theme="light"] {');
  assert.ok(dark && light);
  const tokenOf = (block: string, name: string): string => {
    const match = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{3,8})`).exec(block);
    assert.ok(match, `missing ${name}`);
    return match[1]!.toLowerCase();
  };
  const samples = readFileSync(join(appRoot, "src/app/base/_ui/sample-props.ts"), "utf8").toLowerCase();
  for (const name of ["--aui-blue", "--aui-green", "--aui-purple"]) {
    assert.ok(samples.includes(tokenOf(dark, name)), `sample-props.ts mirrors ${name}`);
  }
  const offline = readFileSync(join(appRoot, "public/offline.html"), "utf8").toLowerCase();
  for (const [block, label] of [[dark, "dark"], [light, "light"]] as const) {
    for (const name of ["--aui-page", "--aui-surface", "--aui-on-primary"]) {
      assert.ok(offline.includes(tokenOf(block, name)), `offline.html mirrors ${label} ${name}`);
    }
  }
});

test("lint: no legacy/, old/ or _bak directories anywhere under herdview_v2/ (D4)", () => {
  const dirs: string[] = [];
  const scan = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      if (name === "node_modules" || name === ".next" || name === ".tavrix" || name === "out-next") continue;
      const full = join(dir, name);
      if (!statSync(full).isDirectory()) continue;
      if (/^(legacy|old|_bak|bak)$/i.test(name)) dirs.push(relative(appRoot, full));
      scan(full);
    }
  };
  scan(appRoot);
  assert.deepEqual(dirs, []);
});

// Tavrix base stylesheets declare unlayered `min-width: 0` on these primitives, which wins over Tailwind's
// `@layer utilities` `min-w-<size>` unless forced with `!` (or replaced by a flex basis like `flex-[1_1_12rem]`).
const MIN_WIDTH_ZERO_PRIMITIVES = new Set(["Button", "TextField", "Select", "Badge", "Dialog", "SegmentedControl"]);

test("lint: no un-forced non-zero min-w-* utility on Tavrix primitives whose base CSS sets min-width: 0", () => {
  const offenders: string[] = [];
  for (const file of walk(join(appRoot, "src"), (f) => f.endsWith(".tsx"))) {
    const source = stripCodeComments(readFileSync(file, "utf8"));
    const imported = new Set<string>();
    for (const m of source.matchAll(/import\s+\{([^}]+)\}\s+from\s+["']@tavrix\/components\/[^"']+["']/g)) {
      for (const part of m[1]!.split(",")) {
        const local = part.trim().split(/\s+as\s+/).pop()!.trim();
        if (MIN_WIDTH_ZERO_PRIMITIVES.has(local)) imported.add(local);
      }
    }
    if (imported.size === 0) continue;
    const lines = source.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const tag = /<([A-Z][A-Za-z0-9]*)\b/.exec(lines[i]!);
      if (!tag || !imported.has(tag[1]!)) continue;
      let chunk = lines[i]!;
      for (let j = i; !/>/.test(chunk) && j + 1 < lines.length && j - i < 15; j++) chunk += " " + lines[j + 1]!.trim();
      const cls = /className=(?:"([^"]*)"|\{([^}]*)\})/.exec(chunk);
      if (!cls) continue;
      const value = cls[1] ?? cls[2] ?? "";
      // Match `(?:[a-z-]+:)*min-w-(?!0\b)[^\s"'`]+` that does NOT end with `!`.
      for (const hit of value.matchAll(/\b(?:[a-z0-9-]+:)*min-w-(?!0(?:\b|!))[\w.[\]-]+(!?)/g)) {
        if (hit[1] !== "!") offenders.push(`${relative(appRoot, file)}:${i + 1} <${tag[1]}> ${hit[0]}`);
      }
    }
  }
  assert.deepEqual(offenders, []);
});
