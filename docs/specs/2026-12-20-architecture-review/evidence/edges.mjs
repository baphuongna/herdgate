import { readFileSync } from "node:fs"; import { dirname, resolve, relative, join } from "node:path";
const root = "/tmp/hv-main-docs";
const want = process.argv.slice(2);
const { execFileSync } = await import("node:child_process");
const files = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean).filter(f=>/\.(ts|tsx|mts|mjs|js)$/.test(f));
const RE = /(?:from\s+|import\s*\(\s*|require\s*\(\s*|import\s+)["']([^"']+)["']/g;
for (const f of files) { let t; try { t = readFileSync(join(root,f),"utf8"); } catch { continue; }
  for (const m of t.matchAll(RE)) { const s = m[1]; if (!s.startsWith(".")) continue;
    const base = resolve(dirname(join(root,f)), s.split("?")[0]); const cands=[base,base+".ts",base+".tsx",base+".mts",base+".mjs",base+".js",join(base,"index.ts"),join(base,"index.tsx"),join(base,"index.mjs"),join(base,"index.js")];
    const r = cands.map(c=>relative(root,c)).find(c=>files.includes(c)); if (!r) continue;
    for (const w of want) { const [a,b] = w.split("->"); if (f.startsWith(a+"/") && r.startsWith(b+"/")) { const line = t.slice(0, m.index).split("\n").length; console.log(`${f}:${line}  ->  ${r}`); } } } }
