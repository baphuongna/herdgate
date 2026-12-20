// Cross-area import graph over tracked source files. Usage: node depgraph.mjs <repo-root>
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync, statSync } from "node:fs";
import { dirname, resolve, relative, extname, join } from "node:path";
const root = resolve(process.argv[2]);
const files = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);
const SRC = /\.(ts|tsx|mts|mjs|js|cjs)$/;
const code = files.filter((f) => SRC.test(f) && !/\.d\.(ts|mts)$/.test(f)
  && !/^herdapp\//.test(f) && !/^herdview_v2\/vendor\//.test(f) && !/^docs\//.test(f) && !/^experiments\//.test(f)
  && !/\/test[s]?\//.test(f) && !/\/fixtures\//.test(f) && !/\/scripts\//.test(f));
function area(f) {
  const m = { "src/protocol": "src/protocol", "src/cloud": "src/cloud", "src/agent": "src/agent", "src/host": "src/host", "src/dev": "src/dev",
    "plugin/server": "plugin/server", "plugin/agents": "plugin/agents", "plugin/mirror": "plugin/mirror",
    "herdview_v2/server": "hv2/server", "herdview_v2/adapter": "hv2/adapter", "herdview_v2/src": "hv2/src", "herdview_v2/public": "hv2/public" };
  if (f.startsWith("src/web/")) return "src/web";
  for (const [p, a] of Object.entries(m)) if (f.startsWith(p + "/")) return a;
  if (f.startsWith("bin/")) return "bin"; if (f.startsWith("windows/")) return "windows"; if (f.startsWith("app-mod/")) return "app-mod";
  if (f === "src/index.ts") return "src(root)"; return "other:" + f.split("/")[0];
}
const fileSet = new Set(files);
function resolveImport(from, spec) {
  if (!spec.startsWith(".")) return null;
  const base = resolve(dirname(join(root, from)), spec.split("?")[0]);
  const rel = (p) => relative(root, p);
  const cands = [base, base + ".ts", base + ".tsx", base + ".mts", base + ".mjs", base + ".js"];
  for (const i of ["index.ts", "index.tsx", "index.mjs", "index.js"]) cands.push(join(base, i));
  for (const c of cands) { const r = rel(c); if (fileSet.has(r)) return r; }
  return "?" + rel(base);
}
const edges = new Map(); const bare = new Map(); const unresolved = []; const perAreaFiles = new Map(); const ext = new Map();
const RE = /(?:from\s+|import\s*\(\s*|require\s*\(\s*|import\s+)["']([^"']+)["']/g;
for (const f of code) {
  const a = area(f); if (a.startsWith("other:")) continue;
  perAreaFiles.set(a, (perAreaFiles.get(a) ?? 0) + 1);
  let txt; try { txt = readFileSync(join(root, f), "utf8"); } catch { continue; }
  ext.set(a, (ext.get(a) ?? 0) + txt.split("\n").length);
  for (const m of txt.matchAll(RE)) {
    const spec = m[1];
    if (!spec.startsWith(".")) { if (!spec.startsWith("node:") && !["fs","path","os","http","https","net","tls","crypto","util","child_process","events","stream","url","zlib","assert","timers","worker_threads","readline","tty","dns","buffer","string_decoder","module","process","v8","async_hooks","perf_hooks"].includes(spec.split("/")[0])) { const k = a + " -> " + spec.split("/")[0]; bare.set(k, (bare.get(k) ?? 0) + 1); } continue; }
    const r = resolveImport(f, spec);
    if (!r || r.startsWith("?")) { unresolved.push(f + " -> " + spec + (r ? " (" + r.slice(1) + ")" : "")); continue; }
    const b = area(r); if (b.startsWith("other:") || a === b) continue;
    const k = a + " -> " + b; edges.set(k, (edges.get(k) ?? 0) + 1);
  }
}
console.log("== files / lines per area (non-test, non-vendor, non-herdapp)");
for (const [a, n] of [...perAreaFiles].sort()) console.log(String(n).padStart(5), String(ext.get(a)).padStart(7), a);
console.log("\n== cross-area edges (import count)"); for (const [k, n] of [...edges].sort((x, y) => x[0].localeCompare(y[0]))) console.log(String(n).padStart(4), k);
console.log("\n== bare (npm) specifiers per area, non-builtin"); for (const [k, n] of [...bare].sort((x, y) => x[0].localeCompare(y[0]))) console.log(String(n).padStart(4), k);
console.log("\n== unresolved relative imports: " + unresolved.length); for (const u of unresolved.slice(0, 12)) console.log("  " + u);
