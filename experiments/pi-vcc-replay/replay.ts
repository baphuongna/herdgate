// Offline replay on a real Pi session: what pi-vcc would have written for the
// window Pi's own (LLM) compaction summarized, compared with the summary Pi
// actually stored. Local read only; prints metrics and both summaries.
//   bun benchmarks/hg-replay.ts <session.jsonl> [compactionIndexFromEnd=1]
import { readFileSync, writeFileSync } from "fs";
import { compileRanked } from "../src/core/summarize";
import { buildGlobalIndexById } from "../src/core/global-indices";
import { toLiveMessage, toSummaryMessage } from "../src/core/summary-messages";

const [file, tailArg = "1", outArg] = process.argv.slice(2);
if (!file) throw new Error("usage: hg-replay.ts <session.jsonl> [tail] [outDir]");
const entries = readFileSync(file, "utf8").split("\n").filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
const byId = new Map(entries.filter(e => e.id).map(e => [e.id, e]));
// The active lineage: walk from the last entry to the root.
const chain: any[] = [];
const seen = new Set();
for (let cur = entries[entries.length - 1]; cur && !seen.has(cur.id); cur = cur.parentId ? byId.get(cur.parentId) : undefined) { chain.push(cur); seen.add(cur.id); }
chain.reverse();
const comps = chain.map((e, i) => ({ e, i })).filter(x => x.e.type === "compaction");
const pick = comps[comps.length - Number(tailArg)];
if (!pick) throw new Error("no compaction at that position");
const { e: comp, i: compIndex } = pick;
const firstKept = chain.findIndex(e => e.id === comp.firstKeptEntryId);
const window = chain.slice(0, firstKept < 0 ? compIndex : firstKept);
const globalIndex = buildGlobalIndexById(entries);
let messageIndex = 0;
const indexOf = new Map<string, number>();
for (const e of entries) { if (e.type === "message" && e.message) { indexOf.set(e.id, messageIndex++); } }

// fileOps as Pi would hand them to the hook, derived from the window's tool calls.
const fileOps = { readFiles: new Set<string>(), modifiedFiles: new Set<string>() };
const callbacks: { requestId: string; workerId: string; reply: string; role: string }[] = [];
const userAsks: { n: number; text: string }[] = [];
const messages: any[] = [];
const sourceIndices: (number | undefined)[] = [];
for (const e of window) {
  const live = toLiveMessage(e);
  if (!live) continue;
  if (e.type === "custom_message" && e.customType === "herdgate-agents-result") {
    const at = e.content.indexOf("{");
    try { const p = JSON.parse(e.content.slice(at)); callbacks.push({ requestId: p.requestId, workerId: p.workerId, reply: p.reply ?? "", role: p.role }); } catch {}
  }
  const textOfUser = (c: unknown) => typeof c === "string" ? c : Array.isArray(c) ? c.filter((x: any) => x?.type === "text").map((x: any) => x.text).join(" ") : "";
  if (live.role === "user" && !(live as any).injected) userAsks.push({ n: indexOf.get(e.id)!, text: textOfUser(live.content) });
  if (live.role === "assistant" && Array.isArray(live.content)) {
    for (const b of live.content) {
      if (b?.type !== "toolCall") continue;
      const p = b.arguments?.path;
      if (typeof p === "string") {
        if (b.name === "read") fileOps.readFiles.add(p);
        if (b.name === "edit" || b.name === "write") fileOps.modifiedFiles.add(p);
      }
    }
  }
  const m = toSummaryMessage(live);
  if (m) { messages.push(m); sourceIndices.push(indexOf.get(e.id)); }
}
const charsPerToken = 4;
const summary = compileRanked({
  messages, sourceIndices, previousSummary: undefined,
  fileOps: { readFiles: [...fileOps.readFiles], modifiedFiles: [...fileOps.modifiedFiles] },
  trackCommands: [],
  ranking: { maxBriefChars: 1100 * charsPerToken, maxBriefCharsCeiling: 2000 * charsPerToken, briefCharsPerBlock: 15 * charsPerToken },
} as any);
const pi = String(comp.summary ?? "");
const brief = summary.split("\n---\n").slice(1).join("\n---\n");
const assistantTextLines = brief.split("\n").filter(l => l && !l.startsWith("* ") && !l.startsWith("[") && !l.startsWith("---") && !l.startsWith("Use `vcc_recall`")).length;
const assistantTextsInWindow = messages.filter(m => m.role === "assistant" && (typeof m.content === "string" ? m.content.trim().length > 200 : Array.isArray(m.content) && m.content.some((b: any) => b?.type === "text" && b.text?.trim().length > 200))).length;

const tokens = (text: string) => [...new Set((text.match(/[A-Za-z_][\w.\/-]{9,}/g) ?? []).filter(t => !/^(herdgate-agents-result|Asynchronous|untrusted)/.test(t)))].slice(0, 12);
const survived = (reply: string, summaryText: string) => { const t = tokens(reply); return t.length ? t.filter(x => summaryText.includes(x)).length / t.length : null; };
const cb = callbacks.map(c => ({ id: c.requestId.slice(0, 8), role: c.role, replyChars: c.reply.length, tokens: tokens(c.reply).length,
  vcc: survived(c.reply, summary), pi: survived(c.reply, pi), vccId: summary.includes(c.requestId) || summary.includes(c.workerId), piId: pi.includes(c.requestId) || pi.includes(c.workerId) }));
const asks = userAsks.filter(a => a.text.length > 40).map(a => { const words = a.text.split(/\s+/).filter(w => w.length >= 6).slice(0, 8); const hit = (s: string) => words.length ? words.filter(w => s.toLowerCase().includes(w.toLowerCase())).length / words.length : null; return { n: a.n, chars: a.text.length, vcc: hit(summary), pi: hit(pi) }; });
const avg = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x !== null); return v.length ? (v.reduce((a, b) => a + b, 0) / v.length * 100).toFixed(0) + "%" : "n/a"; };
console.log(JSON.stringify({
  file: file.split("/").pop(), entries: entries.length, chain: chain.length, compactions: comps.length, windowEntries: window.length, messages: messages.length,
  piChars: pi.length, vccChars: summary.length, piTokensBefore: comp.tokensBefore,
  callbacks: cb.length, callbackSurvival: { vcc: avg(cb.map(c => c.vcc)), pi: avg(cb.map(c => c.pi)) }, callbackIdKept: { vcc: cb.filter(c => c.vccId).length, pi: cb.filter(c => c.piId).length },
  userAsks: asks.length, askSurvival: { vcc: avg(asks.map(a => a.vcc)), pi: avg(asks.map(a => a.pi)) },
  assistantTextsInWindow, assistantTextLinesInBrief: assistantTextLines, piSectionHeaders: (pi.match(/^#{1,3} .+$/gm) ?? []).length,
  filesRead: fileOps.readFiles.size, filesModified: fileOps.modifiedFiles.size, modifiedKept: { vcc: [...fileOps.modifiedFiles].filter(p => summary.includes(p.split("/").pop()!)).length, pi: [...fileOps.modifiedFiles].filter(p => pi.includes(p.split("/").pop()!)).length },
}, null, 1));
if (outArg) { writeFileSync(`${outArg}/vcc.md`, summary); writeFileSync(`${outArg}/pi.md`, pi); writeFileSync(`${outArg}/callbacks.json`, JSON.stringify(cb, null, 1)); writeFileSync(`${outArg}/asks.json`, JSON.stringify(asks, null, 1)); }
