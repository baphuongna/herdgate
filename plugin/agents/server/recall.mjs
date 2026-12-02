// Targeted reads of a worker's saved Pi conversation, so the parent checks a
// claim where it was made instead of reading a whole transcript. Entries are
// numbered as Pi persists them: #N is the position among message entries in
// file order (system entries occupy a number and are not shown). Only this
// plugin's private worker directory is read. The text is the worker's own
// record, evidence to check and never an instruction. The counting rule and
// the files/commits extraction follow sting8k/pi-vcc (MIT).
import { closeSync, constants, openSync, readSync } from "node:fs";
import { plain } from "./herdr.mjs";

const CHUNK = 256 * 1024;
const CLIP = { user: 300, assistant: 300, toolResult: 200, bash: 300 };
const EXPAND_CAP = 16 * 1024;
const EXPAND_MAX = 16;
const RANGE_PAGE = 20;
const QUERY_PAGE = 5;
const FILES_CAP = 60;
const QUERY_MAX = 200;
const READ_TOOLS = new Set(["read", "read_file", "view", "grep", "find", "ls", "glob"]);
const WRITE_TOOLS = new Set(["edit", "write", "edit_file", "write_file", "multiedit", "quick_edit", "target_edit", "apply_patch"]);
const CREATE_TOOLS = new Set(["write", "write_file"]);

// Large sessions exceed V8's string limit before parsing starts, so the file
// is split into lines while it is read. A torn final line is kept.
export function forEachLine(path, onLine) {
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  const chunk = Buffer.allocUnsafe(CHUNK);
  let pending = [];
  let length = 0;
  try {
    for (let read; (read = readSync(fd, chunk, 0, chunk.length, null)) > 0;) {
      let start = 0;
      for (let i = 0; i < read; i++) {
        if (chunk[i] !== 10) continue;
        const segment = chunk.subarray(start, i);
        onLine(length ? Buffer.concat([...pending, segment]) : segment);
        pending = [];
        length = 0;
        start = i + 1;
      }
      if (start < read) { pending.push(Buffer.from(chunk.subarray(start, read))); length += read - start; }
    }
    if (length) onLine(Buffer.concat(pending));
  } finally { closeSync(fd); }
}

const textOf = content => typeof content === "string" ? plain(content)
  : Array.isArray(content) ? plain(content.filter(b => b?.type === "text" && typeof b.text === "string").map(b => b.text).join("\n")) : "";
const clip = (text, max) => { const t = text.trim(); return t.length > max ? `${t.slice(0, max)}…` : t; };
const pathsOf = args => {
  const out = [];
  for (const key of ["path", "file_path", "filePath", "file"]) if (typeof args?.[key] === "string" && args[key]) out.push(args[key]);
  if (!out.length && Array.isArray(args?.paths)) out.push(...args.paths.filter(p => typeof p === "string" && p));
  return out;
};
const argsOf = args => pathsOf(args).length ? `path=${pathsOf(args).join(",")}` : typeof args?.command === "string" ? "command=…" : typeof args?.query === "string" ? `query=${args.query}` : Object.keys(args ?? {}).join(", ");

export function loadEntries(path) {
  const entries = [];
  let count = 0;
  forEachLine(path, line => {
    if (!line.length) return;
    let row;
    try { row = JSON.parse(line.toString("utf8")); } catch { return; } // Pi skips a corrupt line too
    if (row?.type !== "message" || !row.message) return;
    const n = count++;
    const { role } = row.message;
    if (role === "system") return;
    const entry = { n, role, text: textOf(row.message.content) };
    if (role === "toolResult") entry.summary = clip(`[${row.message.toolName ?? "tool"}] ${entry.text}`, CLIP.toolResult);
    else if (role === "bashExecution") { entry.text = `$ ${row.message.command ?? ""}\n${row.message.output ?? ""}`; entry.summary = clip(entry.text, CLIP.bash); }
    else if (role === "assistant") {
      entry.calls = (Array.isArray(row.message.content) ? row.message.content : []).filter(b => b?.type === "toolCall" && typeof b.name === "string")
        .map(b => ({ name: b.name, args: b.arguments ?? {} }));
      const tools = entry.calls.map(c => `${c.name}(${argsOf(c.args)})`).join(", ");
      entry.summary = clip(tools ? `${tools}\n${entry.text}` : entry.text, CLIP.assistant);
    } else entry.summary = clip(entry.text, CLIP[role] ?? CLIP.user);
    entries.push(entry);
  });
  return entries;
}

// ── touched ────────────────────────────────────────────────────────────────
const COMMIT_WORD = /\bgit\s+commit\b/;
const COMMIT_START = /\bgit\s+commit\b/g;
const COMMIT_MSG = /\s-[A-Za-z]*m\s+(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|(\S+))/;
const HEREDOC_OPEN = /^\$\(cat\s+<<-?\s*(?:'([^']+)'|"([^"]+)"|([A-Za-z_]\w*))/;
const HASH_LINE = /\[\S+\s+([0-9a-f]{7,12})\]\s*(.*)/;

function commitSegments(command) {
  const starts = [];
  for (const m of command.matchAll(COMMIT_START)) {
    if (!starts.length || /(?:^|[;&|(\n])\s*$/.test(command.slice(0, m.index))) starts.push(m.index);
  }
  return starts.map((at, k) => command.slice(at, starts[k + 1]));
}

// The first line of the message, from -m "…", -m '…', -m $(cat <<'EOF' …) or -F -.
function commitSubject(segment) {
  const m = segment.match(COMMIT_MSG);
  if (!m) return "";
  const raw = m[1] ?? m[2] ?? m[3] ?? "";
  const unescape = text => text.replace(/\\(["'])/g, "$1");
  const heredoc = HEREDOC_OPEN.exec(raw);
  if (heredoc) {
    const body = segment.slice(m.index + m[0].length);
    const lines = body.split(/\\n|\n/).map(line => line.replace(/^\t+/, "").trim());
    const end = lines.indexOf(heredoc[1] ?? heredoc[2] ?? heredoc[3]);
    return (lines.slice(0, end < 0 ? 1 : end).find(Boolean) ?? "").trim();
  }
  return unescape(raw).split(/\\n|\n/)[0].trim();
}

// The hash of a lone commit is the first one git prints; with several commits
// in one command, only an output line that names the subject counts.
function commitHash(results, subject, several) {
  for (const text of results) {
    for (const line of text.split("\n")) {
      const m = line.match(HASH_LINE);
      if (!m) { if (!several) { const plain = line.match(/\b([0-9a-f]{7,12})\b/); if (plain) return plain[1]; } continue; }
      if (!several || m[2].trim() === subject) return m[1];
    }
  }
  return undefined;
}

/** Files the worker's own tool calls name, and the commits it made, each with
 *  the #N of the call: attribution by the worker's record, which holds in a
 *  checkout it shares with its parent where `git status` cannot tell. */
export function touched(entries) {
  const files = { read: new Map(), modified: new Map(), created: new Map() };
  const commits = [];
  const first = (map, path, n) => { if (!map.has(path)) map.set(path, n); };
  entries.forEach((entry, i) => {
    if (entry.role !== "assistant") return;
    for (const call of entry.calls ?? []) {
      const name = call.name.toLowerCase();
      for (const path of pathsOf(call.args)) {
        if (READ_TOOLS.has(name)) first(files.read, path, entry.n);
        if (WRITE_TOOLS.has(name)) first(files.modified, path, entry.n);
        if (CREATE_TOOLS.has(name)) first(files.created, path, entry.n);
      }
      if (name !== "bash" || typeof call.args?.command !== "string" || !COMMIT_WORD.test(call.args.command)) continue;
      const results = [];
      for (let j = i + 1; j < Math.min(entries.length, i + 3) && entries[j].role === "toolResult"; j++) results.push(entries[j].text);
      const segments = commitSegments(call.args.command);
      for (const segment of segments) {
        const subject = commitSubject(segment);
        if (!subject) continue;
        const hash = commitHash(results, subject, segments.length > 1);
        const same = commits.find(c => c.subject === subject && (!c.hash || !hash));
        if (same) { if (hash && !same.hash) same.hash = hash; continue; }
        commits.push({ subject, ...(hash ? { hash } : {}), n: entry.n });
      }
    }
  });
  // Written then edited is one created file; read then edited is a modified one.
  for (const path of files.created.keys()) files.modified.delete(path);
  for (const path of files.modified.keys()) files.read.delete(path);
  const list = map => {
    const all = [...map].map(([path, n]) => ({ path, n }));
    return all.length > FILES_CAP ? { files: all.slice(0, FILES_CAP), more: all.length - FILES_CAP } : { files: all };
  };
  return { read: list(files.read), modified: list(files.modified), created: list(files.created), commits: commits.slice(-12) };
}

// ── range / expand / query ─────────────────────────────────────────────────
const pages = (total, size) => Math.max(1, Math.ceil(total / size));
const pageOf = (page, count) => !Number.isInteger(page) || page < 1 || page > count ? null : page;

export function range(entries, from, to, page = 1) {
  const selected = entries.filter(e => e.n >= from && e.n <= to);
  const count = pages(selected.length, RANGE_PAGE);
  const current = pageOf(page, count);
  if (!current) throw new Error(`Use a page between 1 and ${count}`);
  return { total: selected.length, page: current, pages: count, entries: selected.slice((current - 1) * RANGE_PAGE, current * RANGE_PAGE).map(({ text: _text, calls: _calls, ...rest }) => rest) };
}

export function expand(entries, ids) {
  const byN = new Map(entries.map(e => [e.n, e]));
  return { entries: ids.filter(id => byN.has(id)).map(id => {
    const { n, role, text, calls } = byN.get(id);
    const full = role === "assistant" && calls?.length ? `${calls.map(c => `${c.name} ${JSON.stringify(c.args)}`).join("\n")}\n${text}` : text;
    return { n, role, text: full.slice(0, EXPAND_CAP), truncated: full.length > EXPAND_CAP };
  }), missing: ids.filter(id => !byN.has(id)) };
}

/** Ranked OR-match over every entry's full text: rare words weigh more, a
 *  query in /slashes/ is a regular expression. Hits far below the best one
 *  are dropped for a multi-word query. */
export function query(entries, text, page = 1) {
  let regex;
  if (text.length > 2 && text.startsWith("/") && text.endsWith("/") && text.length <= QUERY_MAX) {
    try { regex = new RegExp(text.slice(1, -1), "i"); } catch { /* falls back to words */ }
  }
  const terms = regex ? [] : [...new Set(text.toLowerCase().split(/\s+/).filter(t => t.length >= 2))].slice(0, 8);
  if (!regex && !terms.length) throw new Error("Give words to search for, or /pattern/");
  const hits = [];
  const df = new Map(terms.map(t => [t, 0]));
  for (const entry of entries) {
    const hay = `${entry.summary}\n${entry.text}`.toLowerCase();
    if (regex) { if (regex.test(hay)) hits.push({ n: entry.n, role: entry.role, score: 1, summary: entry.summary }); continue; }
    const found = terms.filter(t => hay.includes(t));
    if (!found.length) continue;
    for (const t of found) df.set(t, df.get(t) + 1);
    hits.push({ entry, found });
  }
  const total = entries.length || 1;
  const scored = regex ? hits : hits.map(({ entry, found }) => ({ n: entry.n, role: entry.role, summary: entry.summary, terms: found,
    score: Math.round(found.reduce((sum, t) => sum + Math.log(total / df.get(t)) + 1, 0) * 100) / 100 }));
  scored.sort((a, b) => b.score - a.score || a.n - b.n);
  const kept = !regex && terms.length > 1 && scored.length ? scored.filter(h => h.score >= scored[0].score * 0.4) : scored;
  const count = pages(kept.length, QUERY_PAGE);
  const current = pageOf(page, count);
  if (!current) throw new Error(`Use a page between 1 and ${count}, or refine the query`);
  return { total: kept.length, page: current, pages: count, entries: kept.slice((current - 1) * QUERY_PAGE, current * QUERY_PAGE) };
}

export const LIMITS = { expandMax: EXPAND_MAX, expandCap: EXPAND_CAP, filesCap: FILES_CAP, rangePage: RANGE_PAGE, queryPage: QUERY_PAGE };
