// Tests that assert on source text.
//
// A test "reads source" when a readFileSync() in it is given a path into this package's own code: built from
// the repository root (ROOT, REPO, HERE, PKG, import.meta.url, import.meta.dirname, fileURLToPath, __dirname —
// directly or through an UPPER-CASE constant defined from them), a literal naming a code file (.ts .tsx .mts
// .mjs .js .html .css .sh .toml .yml), or a code directory (src, plugin, bin, windows, scripts, server, adapter,
// herdview_v2, herdapp) joined onto such a path. A fixture repository's own `src` is not.
// A test "asserts on source" when an `assert.…()` statement in it names the variable that holds such a read
// (not a property of the same name: `request.source` is not the variable `source`), or the read itself inline.
// Reading a file the code under test wrote — keys.json, a log, an installed SKILL.md — is behaviour, not counted;
// neither is reading a declarative interface (package.json, a plugin's herdr-plugin.toml) or a fixture under test/.
//
//   node test-on-source.mjs <repo>            counts
//   node test-on-source.mjs <repo> --list     every assertion: file:line  the statement's first 120 characters
//   node test-on-source.mjs <repo> --files    the files that read source, with their assertion counts (0 = read only)
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = process.argv[2];
const list = process.argv.includes("--list");
const perFileOut = process.argv.includes("--files");
const files = readdirSync(join(root, "test")).filter((f) => f.endsWith(".test.ts")).sort();

const FROM_ROOT = /\b(ROOT|REPO|HERE|PKG|import\.meta\.(url|dirname|filename)|fileURLToPath|__dirname)\b/;
const CODE_DIR = /["'`](src|plugin|bin|windows|scripts|server|adapter|herdview_v2|herdapp|herdview|frontend)["'`]/;
const CODE_EXT = /\.(ts|tsx|mts|mjs|js|html|css|sh|toml|yml|yaml)["'`]/;
const UPPER = /^[A-Z][A-Z0-9_]*$/;

function makeIsSourceRead(text) {
  const defs = new Map();
  for (const m of text.matchAll(/(?:const|let)\s+([A-Z][A-Z0-9_]*)\s*(?::[^=]+)?=\s*([^;\n]+(?:\n[^;\n]+)*?);/g)) defs.set(m[1], m[2]);
  const rootish = (name, seen = new Set()) => {
    const d = defs.get(name);
    if (d === undefined || seen.has(name)) return false;
    seen.add(name);
    if (FROM_ROOT.test(d) || CODE_DIR.test(d) || CODE_EXT.test(d)) return true;
    return [...d.matchAll(/\b([A-Z][A-Z0-9_]*)\b/g)].some((x) => x[1] !== name && rootish(x[1], seen));
  };
  // A declarative interface (package.json, a plugin's .toml) or a file under test/ (a fixture) is not source text.
  const NOT_SOURCE = /\.(json|toml|md)["'`]|["'`]test["'`]|fake-|fixture|helper/;
  return (call) => {
    if (NOT_SOURCE.test(call)) return false;
    if (FROM_ROOT.test(call) || CODE_EXT.test(call)) return true;
    if (CODE_DIR.test(call)) {
      const j = call.match(/\bjoin\(\s*([A-Za-z_$][\w$.]*)/);
      return j ? rootish(j[1].split(".")[0]) || FROM_ROOT.test(call) : true;
    }
    const f = call.match(/^\(\s*([A-Za-z_$][\w$]*)\s*[,)]/);
    return f !== null && UPPER.test(f[1]) && rootish(f[1]);
  };
}

/** The argument text of each readFileSync( call, up to its closing paren. */
function calls(text) {
  const out = [];
  let i = 0;
  while ((i = text.indexOf("readFileSync(", i)) >= 0) {
    let depth = 0;
    let j = i + "readFileSync".length;
    for (; j < text.length && j < i + 400; j++) {
      if (text[j] === "(") depth++;
      else if (text[j] === ")" && --depth === 0) break;
    }
    out.push({ at: i, call: text.slice(i + "readFileSync".length, j) });
    i = j;
  }
  return out;
}

let reading = 0;
const rows = [];
const readers = [];
for (const f of files) {
  const text = readFileSync(join(root, "test", f), "utf8");
  if (!text.includes("readFileSync(")) continue;
  const isSourceRead = makeIsSourceRead(text);
  const names = new Set();
  const sourceCalls = calls(text).filter((c) => isSourceRead(c.call));
  for (const c of sourceCalls) {
    const before = text.slice(Math.max(0, c.at - 160), c.at);
    const m = [...before.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:await\s+)?(?:JSON\.parse\(|\(\(|)?$/g)];
    if (m.length) names.add(m[m.length - 1][1]);
  }
  if (!sourceCalls.length) continue;
  reading++;
  const re = names.size ? new RegExp(`(?<![\\w$.])(?:${[...names].map((n) => n.replace(/\$/g, "\\$")).join("|")})(?![\\w$])`) : null;
  const lines = text.split("\n");
  const stmts = [];
  let pending = null;
  lines.forEach((line, i) => {
    if (pending) {
      pending.buffer.push(line);
      if (/;\s*(?:\/\/.*)?$/.test(line) || /^\s*\}\);?\s*$/.test(line)) { stmts.push(pending); pending = null; }
      return;
    }
    const at = line.search(/\bassert\.\w+\(/);
    if (at >= 0) {
      pending = { start: i + 1, buffer: [line.slice(at)] };
      if (/;\s*(?:\/\/.*)?$/.test(line)) { stmts.push(pending); pending = null; }
    }
  });
  let n = 0;
  for (const s of stmts) {
    const stmt = s.buffer.join("\n");
    const namesVar = re !== null && re.test(stmt);
    const inline = /assert\.\w+\(\s*!?\s*readFileSync\(/.test(stmt) && calls(stmt).some((c) => isSourceRead(c.call));
    if (namesVar || inline) { n++; rows.push([f, s.start, stmt.replace(/\s+/g, " ").slice(0, 120)]); }
  }
  readers.push([f, n, names.size]);
}
const perFile = new Map();
for (const r of rows) perFile.set(r[0], (perFile.get(r[0]) ?? 0) + 1);
if (list) for (const r of rows) console.log(`${r[0]}:${r[1]}  ${r[2]}`);
if (perFileOut) for (const r of readers) console.log(`${r[0]}  ${r[1]}`);
console.log(`root tests: ${files.length} files; reading source text: ${reading}; asserting on it: ${perFile.size} files, ${rows.length} assertions`);
