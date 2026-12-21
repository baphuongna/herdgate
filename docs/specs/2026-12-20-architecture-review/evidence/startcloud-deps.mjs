// Ticket 02 (architecture review): what startCloud's body is made of. Read-only.
// For each top-level declaration inside `export function startCloud` (indent 2): its name, kind, span (lines), and
// which other top-level names its text mentions. From that: the shared mutable lets, the hubs, and the clusters.
//   node docs/specs/2026-12-20-architecture-review/evidence/startcloud-deps.mjs [path/to/gateway.ts]
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const file = process.argv[2] ?? fileURLToPath(new URL("../../../../src/cloud/gateway.ts", import.meta.url));
const lines = readFileSync(file, "utf8").split("\n");
const start = lines.findIndex((l) => /^export function startCloud\(/.test(l));
if (start < 0) throw new Error("startCloud not found");
let end = start;
// The function ends at the first line that is exactly "}" after start.
while (end < lines.length && lines[end] !== "}") end++;
const body = lines.slice(start + 1, end);

const declRe = /^  (const|let|function|async function) \[?([A-Za-z_$][\w$, ]*)/;
const decls = [];
body.forEach((line, i) => {
  const m = declRe.exec(line);
  if (m) decls.push({ kind: m[1], name: m[2].split(",")[0].trim(), at: i + start + 2 });
});
decls.forEach((d, i) => { d.to = (i + 1 < decls.length ? decls[i + 1].at : end + 1) - 1; d.text = body.slice(d.at - start - 2, d.to - start - 1).join("\n"); });
const names = new Set(decls.map((d) => d.name));
for (const d of decls) {
  d.deps = [...names].filter((n) => n !== d.name && new RegExp(`(?<![\\w$.])${n.replace(/\$/g, "\\$")}(?![\\w$])`).test(d.text));
  d.assigned = (d.text.match(new RegExp(`(?<![\\w$.])${d.name.replace(/\$/g, "\\$")}(?=\\s*=[^=])`, "g")) ?? []).length;
}
const usedBy = (name) => decls.filter((d) => d.deps.includes(name)).map((d) => d.name);
const width = Math.max(...decls.map((d) => d.name.length));
console.log(`startCloud: lines ${start + 1}-${end + 1} (${end - start + 1} lines), ${decls.length} top-level declarations (${decls.filter((d) => d.kind === "let").length} let)`);
console.log(`\nlets (shared mutable state):`);
for (const d of decls.filter((d) => d.kind === "let")) console.log(`  ${d.name.padEnd(width)}  L${d.at}-${d.to} (${d.to - d.at + 1})  used by ${usedBy(d.name).length}: ${usedBy(d.name).slice(0, 12).join(", ")}${usedBy(d.name).length > 12 ? ", …" : ""}`);
console.log(`\nhubs (used by 8+ declarations):`);
for (const d of decls.map((x) => ({ ...x, by: usedBy(x.name) })).filter((d) => d.by.length >= 8).sort((a, b) => b.by.length - a.by.length)) console.log(`  ${d.name.padEnd(width)}  used by ${d.by.length}`);
console.log(`\ndeclarations over 60 lines:`);
for (const d of decls.filter((d) => d.to - d.at + 1 > 60)) console.log(`  ${d.name.padEnd(width)}  L${d.at}-${d.to} (${d.to - d.at + 1} lines)  deps ${d.deps.length}`);
console.log(`\nthe rest (under 60 lines): ${decls.filter((d) => d.to - d.at + 1 <= 60).length}`);
