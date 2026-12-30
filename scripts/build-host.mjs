#!/usr/bin/env node
// FROZEN after 0.24.17: reference only, excluded from local releases. See docs/frozen/STATUS.md.
// The standalone host as plain JS: `npm run build:host` → dist/host-runtime/, laid out like the checkout
// (src/host/main.ts → dist/host-runtime/src/host/main.js), the way build:view lays out Herdview v2's server.
// An install then runs no TypeScript for the host, as it runs none for the cloud (C34).
//
// TypeScript re-points the specifiers that end in .ts; the others it copies verbatim — and a specifier
// that leaves src/ (src/host/ssh.ts reaches plugin/server/ssh.mjs, the one SSH policy the plugin also
// uses) would then point two directories short of its file, because the output sits two levels deeper.
// So every relative specifier that still names a non-TypeScript file is resolved against the source tree
// and written again for the output's own depth. Those files ship beside dist/ (`files` in package.json).
// A `new URL("./x.mjs", import.meta.url)` names a file the code reads at run time, not an import, and
// leaves src/ the same way (src/host/mobile-tui.ts finds src/host/mobile-tui-core.mjs, the TUI Core
// adapter shim); it gets the same treatment so a release's compiled entry finds the shipped file.
//
//   node scripts/build-host.mjs                 → dist/host-runtime/
//   node scripts/build-host.mjs --outDir <dir>  → <dir> (the test does this into a temporary directory)
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const OUT = resolve(process.cwd(), args.includes("--outDir") ? args[args.indexOf("--outDir") + 1] : join(ROOT, "dist", "host-runtime"));

execFileSync(process.execPath, [join(ROOT, "node_modules", "typescript", "bin", "tsc"), "-p", "tsconfig.host.json", "--outDir", OUT], { cwd: ROOT, stdio: "inherit" });

function* walk(dir) {
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else yield path;
  }
}
// `from "…"`, `import "…"` and `import("…")` with a relative specifier. TypeScript emits nothing else
// that carries a module path.
const SPECIFIER = /((?:\bfrom|\bimport)\s*\(?\s*["'])(\.[^"']+)(["'])/g;
// `new URL("./file", import.meta.url)`: a file path read at run time, resolved from the source file's directory.
const RUNTIME_URL = /(new URL\(\s*["'])(\.[^"']+)(["']\s*,\s*import\.meta\.url\s*\))/g;
let repointed = 0;
let urls = 0;
let emitted = 0;
for (const file of walk(OUT)) {
  if (!file.endsWith(".js")) continue;
  emitted++;
  // The file TypeScript read for this output: the same path under the checkout, .js → .ts.
  const source = join(ROOT, relative(OUT, file).replace(/\.js$/, ".ts"));
  const text = readFileSync(file, "utf8");
  const out = text
    .replace(SPECIFIER, (whole, lead, spec, quote) => {
      if (spec.endsWith(".js")) return whole; // already re-pointed by TypeScript: a compiled sibling
      const target = resolve(dirname(source), spec);
      if (!existsSync(target)) return whole; // TypeScript would have failed on it; leave its error alone
      let again = relative(dirname(file), target).split("\\").join("/");
      if (!again.startsWith(".")) again = `./${again}`;
      repointed++;
      return `${lead}${again}${quote}`;
    })
    .replace(RUNTIME_URL, (whole, lead, spec, quote) => {
      const target = resolve(dirname(source), spec);
      if (!existsSync(target)) return whole; // not a file beside the source: leave it alone
      let again = relative(dirname(file), target).split("\\").join("/");
      if (!again.startsWith(".")) again = `./${again}`;
      urls++;
      return `${lead}${again}${quote}`;
    });
  if (out !== text) writeFileSync(file, out);
}
const entries = ["src/host/main.js", "src/host/mobile-tui.js"].filter((e) => existsSync(join(OUT, e)));
console.log(`build:host: ${emitted} files -> ${relative(process.cwd(), OUT) || "."}; ${repointed} specifier(s) and ${urls} runtime file URL(s) re-pointed for the output's depth; entries: ${entries.join(", ")}`);
