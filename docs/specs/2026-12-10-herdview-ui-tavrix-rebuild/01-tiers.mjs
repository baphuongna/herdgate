// Usability tier of every non-screen TavrixUI item, read from its index.tsx exports (the W0 audit of 01-learn.md §3).
// Run from the checkout: node docs/specs/2026-12-10-herdview-ui-tavrix-rebuild/01-tiers.mjs
// W0 helper: usability tier of every non-screen catalog item from its index.tsx exports.
import fs from "node:fs";
const cat = JSON.parse(fs.readFileSync(new URL("../../../herdview/vendor/tavrix/catalog.json", import.meta.url), "utf8"));
const tiers = { T1typed: [], T2minified: [], T3demoOnly: [] };
const rows = [];
for (const it of cat) {
  if (it.section === "screens") continue;
  const src = fs.readFileSync(new URL(`../../../herdview/vendor/tavrix/code/${it.section}/${it.id}/index.tsx`, import.meta.url), "utf8");
  const names = new Set();
  for (const m of src.matchAll(/^export\s+(?:default\s+)?(?:async\s+)?(?:function|const|class|let|var)\s+([A-Za-z_$][\w$]*)/gm)) names.add(m[1]);
  for (const m of src.matchAll(/^export\s*\{([^}]*)\}/gm)) for (const b of m[1].split(",")) { const n = b.trim().split(/\s+as\s+/).pop(); if (n && /^[A-Za-z_$][\w$]*$/.test(n) && !/^type\s+/.test(b.trim())) names.add(n); }
  const defaultName = (src.match(/^export default ([A-Za-z_$][\w$]*)\s*;/m)?.[1]) ?? (src.match(/^export default (?:async\s+)?function\s+([A-Za-z_$][\w$]*)/m)?.[1]) ?? null;
  const comps = [...names].filter((n) => /^[A-Z]/.test(n));
  const real = comps.filter((n) => !/Demo$/.test(n));
  const demoOnly = real.length === 0 && (comps.some((n) => /Demo$/.test(n)) || /Demo$/.test(defaultName ?? ""));
  const nocheck = /@ts-nocheck/.test(src);
  const label = `${it.section}/${it.id}(${it.access[0]})`;
  const tier = demoOnly ? "T3demoOnly" : nocheck ? "T2minified" : "T1typed";
  tiers[tier].push(label);
  rows.push({ id: `${it.section}/${it.id}`, tier, exports: [...names].join(","), default: defaultName });
}
for (const k in tiers) { console.log(k, tiers[k].length); console.log("  " + tiers[k].join(", ")); }
if (process.env.HV_TIERS_JSON) fs.writeFileSync(process.env.HV_TIERS_JSON, JSON.stringify({ tiers, rows }, null, 1));
