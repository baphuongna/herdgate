// O2 heap probe: where does a page's live heap go? Loads one URL in the CDP Chrome lane (same helper and wait as
// scripts/budget.mjs), forces a GC, takes a V8 heap snapshot and prints the self size grouped by node type and
// constructor/function name, the largest strings, and the loaded scripts. Same script for v1 and v2.
//   node scripts/heap-snapshot.mjs <url> [--warm 1] [--wait 1500] [--top 25] [--save file.heapsnapshot]
import { writeFileSync } from "node:fs";
import { chrome } from "../../herdview/test/perf/chrome.mjs";

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const url = process.argv[2];
const wait = Number(arg("--wait", 1500));
const top = Number(arg("--top", 25));
const save = arg("--save", null);
// --warm N: load and close the URL N times first in the same browser, as budget.mjs's runs 2..5 do (HTTP cache,
// V8 code cache, service worker in place). The cold first load and a warm load differ on v2.
const warm = Number(arg("--warm", 0));

const browser = await chrome({ flags: ["--password-store=basic"] }); // see budget.mjs
try {
  for (let i = 0; i < warm; i++) { const w = await browser.newPage(); await w.navigate(url); await new Promise((r) => setTimeout(r, wait)); await w.close(); }
  const page = await browser.newPage();
  await page.navigate(url);
  await new Promise((r) => setTimeout(r, wait));
  const scripts = await page.eval(() => performance.getEntriesByType("resource").filter((e) => /\.js(\?|$)/.test(e.name)).map((e) => [e.name.replace(location.origin, ""), e.encodedBodySize, e.decodedBodySize]));
  await page.gc();
  const heap = (await page.heap()).usedSize;
  const chunks = [];
  const off = page.cdp.on("HeapProfiler.addHeapSnapshotChunk", (p) => chunks.push(p.chunk));
  await page.cdp.send("HeapProfiler.takeHeapSnapshot", { reportProgress: false, captureNumericValue: false }, 120_000);
  off();
  const text = chunks.join("");
  if (save) writeFileSync(save, text);
  const snap = JSON.parse(text);
  const meta = snap.snapshot.meta;
  const nf = meta.node_fields.length;
  const types = meta.node_types[0];
  const iType = meta.node_fields.indexOf("type"), iName = meta.node_fields.indexOf("name"), iSize = meta.node_fields.indexOf("self_size");
  const byType = new Map(), byName = new Map(), strings = [];
  let total = 0;
  for (let i = 0; i < snap.nodes.length; i += nf) {
    const type = types[snap.nodes[i + iType]];
    const name = snap.strings[snap.nodes[i + iName]];
    const size = snap.nodes[i + iSize];
    total += size;
    byType.set(type, (byType.get(type) ?? 0) + size);
    const key = type === "string" || type === "concatenated string" || type === "sliced string" ? `(${type})` : `${type}:${name.slice(0, 80)}`;
    const e = byName.get(key) ?? [0, 0];
    e[0] += size; e[1] += 1;
    byName.set(key, e);
    if (type === "string" && size > 2048) strings.push([size, name.slice(0, 100).replace(/\s+/g, " ")]);
  }
  const kb = (n) => Math.round(n / 102.4) / 10;
  console.log(JSON.stringify({
    url,
    usedHeapMB: Math.round(heap / 10485.76) / 100,
    snapshotSelfMB: Math.round(total / 10485.76) / 100,
    nodes: snap.nodes.length / nf,
    byTypeKB: Object.fromEntries([...byType].sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, kb(v)])),
    topKB: [...byName].sort((a, b) => b[1][0] - a[1][0]).slice(0, top).map(([k, [s, c]]) => `${kb(s)} KB x${c} ${k}`),
    largestStrings: strings.sort((a, b) => b[0] - a[0]).slice(0, top).map(([s, n]) => `${kb(s)} KB ${n}`),
    scripts: scripts.map(([n, enc, dec]) => `${n} ${kb(dec)} KB`),
  }, null, 2));
  await page.close();
} finally {
  await browser.close();
}
