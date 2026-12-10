// D19-D22: which dictionary keys can a source tree reach? Resolves string literals AND template families
// (`agents5.phase.${p}`) against the keys declared in src/lib/i18n.ts, and prints the keys reachable from a tree.
//
//   node scripts/alive-keys.mjs <dir> [--dict src/lib/i18n.ts] [--list] [--json]
//
// Prints `declared`, `reachable`, `via literal`, `family-only` and, with --list, one key per line. The dictionaries
// themselves (i18n.ts, i18n.vi.ts) are never scanned: they would "reach" every key.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DICTIONARY_FILES = new Set(["i18n.ts", "i18n.vi.ts"]);
const SOURCE = /\.(?:ts|tsx|mts|mjs|js|jsx)$/;

/** The declared keys: every `"key":` at the top level of the `EN` object. */
/** @param {string} dictionarySource @returns {string[]} */
export function declaredKeys(dictionarySource) {
  const start = dictionarySource.indexOf("const EN = {");
  const end = dictionarySource.indexOf("} as const;", start);
  if (start < 0 || end < 0) throw new Error("alive-keys: could not find `const EN = { … } as const;`");
  const keys = [];
  for (const match of dictionarySource.slice(start, end).matchAll(/^\s*"((?:[^"\\]|\\.)+)":/gm)) keys.push(match[1]);
  return keys;
}

function sourceFiles(dir) {
  return readdirSync(dir).sort().flatMap((name) => {
    if (name === "node_modules" || name.startsWith(".")) return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return SOURCE.test(name) && !DICTIONARY_FILES.has(name) ? [path] : [];
  });
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A family needs a fixed head that looks like a key namespace (`agents5.phase.`): `${a}px` is not one. */
const FAMILY_HEAD = /^[A-Za-z][\w-]*(?:\.[\w-]+)*\.?$/;

/**
 * The strings and templates of one file, comments skipped: plain literals, and families (a template with
 * `${…}` holes) as anchored regexes. One pass; code inside a `${…}` hole is scanned like any other code.
 */
export function tokensOf(source) {
  const literals = new Set();
  const families = [];
  const templates = []; // open template literals: { parts, inText, depth }
  const n = source.length;
  let i = 0;
  while (i < n) {
    const c = source[i];
    const top = templates[templates.length - 1];
    if (top?.inText) {
      if (c === "\\") { top.parts[top.parts.length - 1] += source[i + 1] ?? ""; i += 2; continue; }
      if (c === "`") {
        templates.pop();
        if (top.parts.length === 1) literals.add(top.parts[0]);
        else if (FAMILY_HEAD.test(top.parts[0]) && top.parts[0].includes(".")) families.push(new RegExp(`^${top.parts.map(escapeRegExp).join(".+")}$`));
        i++;
        continue;
      }
      if (c === "$" && source[i + 1] === "{") { top.inText = false; top.depth = 0; i += 2; continue; }
      top.parts[top.parts.length - 1] += c;
      i++;
      continue;
    }
    if (c === "/" && source[i + 1] === "/") { while (i < n && source[i] !== "\n") i++; continue; }
    if (c === "/" && source[i + 1] === "*") { const end = source.indexOf("*/", i + 2); i = end < 0 ? n : end + 2; continue; }
    if (c === '"' || c === "'") {
      let j = i + 1;
      let text = "";
      while (j < n && source[j] !== c && source[j] !== "\n") { if (source[j] === "\\") { text += source[j + 1] ?? ""; j += 2; } else text += source[j++]; }
      literals.add(text);
      i = j + 1;
      continue;
    }
    if (c === "`") { templates.push({ parts: [""], inText: true, depth: 0 }); i++; continue; }
    if (top && c === "{") top.depth++;
    if (top && c === "}") {
      if (top.depth === 0) { top.inText = true; top.parts.push(""); } else top.depth--;
    }
    i++;
  }
  return { literals, families };
}

/**
 * The keys of `declared` that the tree under `dir` reaches, split by how.
 * @param {string} dir
 * @param {string[]} declared
 * @returns {{ declared: number, reachable: string[], viaLiteral: string[], familyOnly: string[] }}
 */
export function aliveKeys(dir, declared) {
  const declaredSet = new Set(declared);
  const viaLiteral = new Set();
  const viaFamily = new Set();
  for (const file of sourceFiles(dir)) {
    const { literals, families } = tokensOf(readFileSync(file, "utf8"));
    for (const literal of literals) if (declaredSet.has(literal)) viaLiteral.add(literal);
    for (const family of families) for (const key of declared) if (family.test(key)) viaFamily.add(key);
  }
  const familyOnly = [...viaFamily].filter((key) => !viaLiteral.has(key));
  const reachable = declared.filter((key) => viaLiteral.has(key) || viaFamily.has(key));
  return { declared: declared.length, reachable, viaLiteral: [...viaLiteral], familyOnly };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const dir = args.find((arg) => !arg.startsWith("--") && args[args.indexOf(arg) - 1] !== "--dict");
  const dictAt = args.indexOf("--dict");
  const dictionary = dictAt >= 0 ? args[dictAt + 1] : fileURLToPath(new URL("../src/lib/i18n.ts", import.meta.url));
  if (!dir) {
    console.error("usage: node scripts/alive-keys.mjs <dir> [--dict src/lib/i18n.ts] [--list] [--json]");
    process.exit(2);
  }
  const result = aliveKeys(resolve(dir), declaredKeys(readFileSync(dictionary, "utf8")));
  if (args.includes("--json")) console.log(JSON.stringify(result, null, 2));
  else {
    console.log(`dictionary ${basename(dictionary)}  declared ${result.declared}`);
    // A key with no dot (`attach`, `outcome`) is reached by any unrelated string that happens to spell it: shown apart, never dropped.
    const dotless = result.reachable.filter((key) => !key.includes("."));
    console.log(`tree ${dir}  reachable ${result.reachable.length}  via literal ${result.reachable.length - result.familyOnly.length}  family-only ${result.familyOnly.length}`);
    console.log(`  of the reachable: dotted ${result.reachable.length - dotless.length}, dotless ${dotless.length}${dotless.length ? " (" + dotless.join(", ") + ")" : ""}`);
    if (args.includes("--list")) for (const key of result.reachable) console.log(key);
  }
}
