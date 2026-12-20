import { readFileSync } from "node:fs"; import { dirname, resolve, relative, join } from "node:path"; import { execFileSync } from "node:child_process";
const root = "/tmp/hv-main-docs"; const files = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);
const code = files.filter(f => /\.(ts|tsx|mts|mjs|js)$/.test(f) && !/\.d\.(ts|mts)$/.test(f) && !/^herdapp\/|^herdview_v2\/vendor\/|^docs\/|\/test[s]?\//.test(f));
const RE = /(?:from\s+|import\s*\(\s*|require\s*\(\s*|import\s+)["']([^"']+)["']/g; const indeg = new Map(); const outdeg = new Map(); const set = new Set(files);
for (const f of code) { let t; try { t = readFileSync(join(root, f), "utf8"); } catch { continue; } const seen = new Set();
  for (const m of t.matchAll(RE)) { const s = m[1]; if (!s.startsWith(".")) continue; const base = resolve(dirname(join(root, f)), s.split("?")[0]);
    const r = [base, base+".ts", base+".tsx", base+".mts", base+".mjs", base+".js", join(base,"index.ts"), join(base,"index.tsx"), join(base,"index.mjs"), join(base,"index.js")].map(c=>relative(root,c)).find(c=>set.has(c)); if (!r || r===f) continue;
    indeg.set(r, (indeg.get(r) ?? new Set()).add(f)); seen.add(r); } outdeg.set(f, seen.size); } 
const rows = [...indeg].map(([f, s]) => [s.size, f]).sort((a,b)=>b[0]-a[0]);
console.log("== fan-in hubs (importers -> module), excluding i18n dictionaries"); for (const [n,f] of rows.filter(([,f])=>!/i18n/.test(f)).slice(0,22)) console.log(String(n).padStart(4), f);
const vals = [...outdeg.values()].sort((a,b)=>a-b); const q = (p) => vals[Math.floor((vals.length-1)*p)];
console.log(`\n== relative-import fan-out per module (n=${vals.length}): median ${q(.5)}, p90 ${q(.9)}, max ${vals[vals.length-1]}`);
const iv = [...indeg.values()].map(s=>s.size).sort((a,b)=>a-b); console.log(`== fan-in over imported modules (n=${iv.length}): modules imported by exactly 1 file: ${iv.filter(x=>x===1).length} (${Math.round(100*iv.filter(x=>x===1).length/iv.length)}%), by 0: ${code.length - [...indeg.keys()].filter(k=>code.includes(k)).length} of ${code.length} modules are never imported`);
