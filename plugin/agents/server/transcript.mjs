// Passive Pi JSONL evidence. Only reads files in this plugin's private worker
// directory; no hook, model call, marker in the brief, or transcript export.
import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, openSync, readSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, join, normalize } from "node:path";
import { performance } from "node:perf_hooks";
import { plain } from "./herdr.mjs";

// A turn is read in chunks, backwards from the proof: screenshots and other
// base64 payloads make a single tool result several MiB, so the proof budget
// is a cap on what is scanned (bytes and time), never on the answer's size.
const MAX_SCAN = 64 * 1024 * 1024;
const MAX_SCAN_MS = 2_000;
const HEADER = 8192;
const CHUNK = 1024 * 1024;
const pathKey = path => process.platform === "win32" ? normalize(path).toLowerCase() : normalize(path);
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const promptHash = text => hash(text.replace(/\r\n/g, "\n"));
export const sessionDir = (state, id) => join(state, "pi", id);
const LIMIT = Symbol("limit");

export function matchingSession(agent, worker, state) {
  const ref = agent.agent_session;
  // Without Herdr's Pi integration no session is reported; identity then rests
  // on the managed agent name and the terminal Herdr started it in.
  if (!ref) return true;
  if (ref.agent !== "pi") return false;
  if (ref.kind === "id") return ref.value === worker.id;
  const path = ref.value;
  return ref.kind === "path" && typeof path === "string" && isAbsolute(path)
    && basename(path).toLowerCase().endsWith(`_${worker.id}.jsonl`)
    && pathKey(dirname(path)) === pathKey(sessionDir(state, worker.id));
}

function locate(state, id) {
  const dir = sessionDir(state, id);
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }).filter(file => file.name.endsWith(`_${id}.jsonl`)); }
  catch (error) { if (error.code === "ENOENT") return null; throw error; }
  if (!entries.length) return null;
  if (entries.length !== 1 || !entries[0].isFile()) throw new Error("Saved Pi conversation is not unique or not a regular file");
  return join(dir, entries[0].name);
}

function segment(fd, count, offset) {
  const bytes = Buffer.alloc(count);
  let cursor = 0;
  while (cursor < count) {
    const n = readSync(fd, bytes, cursor, count - cursor, offset + cursor);
    if (!n) throw Object.assign(new Error("Truncated Pi snapshot"), { transient: true });
    cursor += n;
  }
  return bytes;
}
const sameStamp = (a, b) => a.dev === b.dev && a.ino === b.ino && a.size === b.size && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs;

function withSnapshot(path, id, use) {
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile()) throw new Error("Saved Pi conversation is not a regular file");
    const start = segment(fd, Math.min(stat.size, HEADER), 0);
    const end = start.indexOf(10);
    let header;
    try { if (end >= 0) header = JSON.parse(start.subarray(0, end).toString("utf8")); } catch { /* invalid */ }
    if (header?.type !== "session" || header.version !== 3 || header.id !== id) throw new Error("Saved Pi conversation identity does not match");
    const value = use(fd, stat, end + 1);
    // A concurrent append is not evidence of anything. The caller re-reads it
    // inside its grace window instead of deciding from a torn snapshot.
    if (!sameStamp(stat, fstatSync(fd)) || !sameStamp(stat, statSync(path))) {
      throw Object.assign(new Error("Pi conversation changed during the read"), { transient: true });
    }
    return value;
  } finally { closeSync(fd); }
}

export function savedSession(state, id) {
  const path = locate(state, id);
  if (!path) throw new Error("No unique saved Pi conversation; cannot restore it");
  return withSnapshot(path, id, () => path);
}

function edge(fd, offset) {
  const start = Math.max(0, offset - HEADER);
  return segment(fd, offset - start, start);
}

// Start offset of the last complete line of a file that ends with a newline.
// Entries grow with their payloads, so the line is looked for backwards in
// growing windows rather than inside one fixed-size tail; the floor is the
// first entry (or the header when it is the only line).
function lastLineStart(fd, size, head) {
  const floor = size > head ? head : 0;
  let upper = size - 1;
  let width = HEADER;
  while (upper > floor) {
    const from = Math.max(floor, upper - width);
    const index = segment(fd, upper - from, from).lastIndexOf(10);
    if (index >= 0) return from + index + 1;
    if (size - 1 - from >= MAX_SCAN) throw LIMIT;
    upper = from;
    width = CHUNK;
  }
  return floor;
}

export function beforePrompt(state, id, text) {
  try {
    const prompt = promptHash(text);
    const path = locate(state, id);
    if (!path) return { prompt, offset: 0, leaf: null };
    return withSnapshot(path, id, (fd, stat, head) => {
      const tail = edge(fd, stat.size);
      if (tail.at(-1) !== 10) throw new Error("Pi session is not at a line boundary");
      const fingerprint = hash(tail);
      const start = lastLineStart(fd, stat.size, head);
      const last = JSON.parse(segment(fd, stat.size - 1 - start, start).toString("utf8"));
      if (last.type !== "session" && typeof last.id !== "string") throw new Error("Missing Pi entry identity");
      return { prompt, file: basename(path), offset: stat.size, dev: stat.dev, ino: stat.ino, edge: fingerprint, leaf: last.type === "session" ? null : last.id };
    });
  } catch { return null; } // Native state remains available when no file proof can be captured.
}

function textContent(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content) && content.every(p => p?.type === "text" && typeof p.text === "string")) return content.map(p => p.text).join("\n");
  return null;
}

// Entries Pi 1.6.1 appends to the same branch that are not an answer or a new
// user turn: bookkeeping, a compaction checkpoint, an extension message (for
// example a nested delegation's result), an operator's context edit or branch
// summary. Never forward their text.
const BOOKKEEPING = new Set(["label", "custom", "custom_message", "model_change", "thinking_level_change", "session_info", "usage",
  "compaction", "context_edit", "branch_summary"]);

// One pass over the entries appended after the proof, a chunk at a time. Only
// the fields the verdict needs are kept from each row; a base64 screenshot
// is parsed and dropped, never accumulated.
function scan(fd, stat, offset, proof, limits) {
  const started = performance.now();
  let saved;
  const done = result => ({ result, saved });
  const budget = { bytes: limits?.maxScan ?? MAX_SCAN, ms: limits?.maxMs ?? MAX_SCAN_MS };
  let leaf = proof.leaf;
  const ids = new Set(leaf ? [leaf] : []);
  const calls = new Set();
  let matched = false;
  let answer = null;
  let assistantEntries = 0, toolCalls = 0, toolResults = 0;
  let carry = Buffer.alloc(0);
  let read = 0;
  const visit = line => {
    let row;
    try { row = JSON.parse(line.toString("utf8")); } catch { return "structure"; }
    if (typeof row?.id !== "string" || ids.has(row.id) || row.parentId !== leaf) return "lineage";
    leaf = row.id;
    ids.add(leaf);
    if (row.type !== "message") return BOOKKEEPING.has(row.type) ? null : "entry_type";
    const msg = row.message;
    if (msg?.role === "system") return null;
    if (msg?.role === "user") {
      const text = textContent(msg.content);
      if (matched || text === null || promptHash(text) !== proof.prompt) return "prompt";
      matched = true;
      return null;
    }
    if (!matched) return "prompt";
    if (msg?.role === "assistant") {
      const blocks = Array.isArray(msg.content) ? msg.content : [];
      const texts = [];
      answer = { stopReason: msg.stopReason, array: Array.isArray(msg.content), call: false, text: "" };
      for (const block of blocks) {
        if (block?.type === "toolCall") { calls.add(block.id); answer.call = true; toolCalls++; }
        else if (block?.type === "text" && typeof block.text === "string") texts.push(block.text);
      }
      answer.text = texts.join("\n").trim();
      assistantEntries++;
      return null;
    }
    if (msg?.role !== "toolResult" || !calls.delete(msg.toolCallId)) return "tool_result";
    toolResults++;
    return null;
  };
  for (let at = offset; at < stat.size;) {
    const count = Math.min(CHUNK, stat.size - at);
    if (read + count > budget.bytes) return done({ kind: "unverified_reply", reason: "scan_limit" });
    if (performance.now() - started > budget.ms) return done({ kind: "unverified_reply", reason: "time_limit", transient: true });
    const chunk = segment(fd, count, at);
    read += count;
    at += count;
    let data = carry.length ? Buffer.concat([carry, chunk]) : chunk;
    let from = 0;
    for (let nl = data.indexOf(10); nl >= 0; nl = data.indexOf(10, from)) {
      const verdict = visit(data.subarray(from, nl));
      if (verdict) return done({ kind: "unverified_reply", reason: verdict });
      from = nl + 1;
    }
    carry = from < data.length ? Buffer.from(data.subarray(from)) : Buffer.alloc(0);
  }
  // A line still being written is left out; the complete prefix may feed the
  // progress view but is never an outcome. The progress is handed back rather
  // than written, so the caller exposes it only once the snapshot proved still.
  const complete = carry.length === 0;
  if (matched) {
    const lastAssistantText = plain(answer?.text ?? "").slice(0, 2_000).replace(/[\uD800-\uDBFF]$/, "");
    saved = { promptRecorded: true, assistantEntries, toolCalls, toolResults, ...(lastAssistantText ? { lastAssistantText } : {}) };
  }
  if (!complete || !matched || !answer) return done(null);
  if (answer.stopReason === "error") return done({ kind: "provider_error" });
  if (answer.stopReason === "aborted") return done({ kind: "interrupted" });
  if (answer.stopReason === "length") return done({ kind: "response_limit" });
  if (calls.size || answer.stopReason !== "stop" || !answer.array || answer.call) return done(null);
  return done(answer.text ? { kind: "reply", text: answer.text } : null);
}

/** Read only the terminal outcome of this exact prompt on an unambiguous
 * appended branch. Native completion is a signal to inspect, not evidence of
 * success. Never scrape the terminal or return model error strings.
 * `null` means nothing conclusive is on disk yet; `transient` marks a read
 * that raced a concurrent append. Both are re-read, never treated as final.
 * An `unverified_reply` carries the `reason` the branch was refused for. */
export function outcome(state, id, proof, progress, limits) {
  const invalid = { kind: "unverified_reply" };
  if (!proof) return invalid;
  try {
    const path = locate(state, id);
    if (!path) return null;
    if (proof.file && proof.file !== basename(path)) return { ...invalid, reason: "file" };
    const pass = withSnapshot(path, id, (fd, stat, head) => {
      if (proof.offset && (stat.dev !== proof.dev || stat.ino !== proof.ino || stat.size < proof.offset || hash(edge(fd, proof.offset)) !== proof.edge)) return { result: { ...invalid, reason: "edge" } };
      const offset = proof.offset || head;
      if (stat.size <= offset) return { result: null };
      try { return scan(fd, stat, offset, proof, limits); }
      catch (error) { if (error === LIMIT) return { result: { ...invalid, reason: "scan_limit" } }; throw error; }
    });
    // Only expose progress after withSnapshot confirms the file stayed still.
    if (progress && pass.saved && pass.result?.kind !== "reply") Object.assign(progress, pass.saved);
    return pass.result;
  } catch (error) { return error?.transient === true ? { ...invalid, transient: true } : invalid; }
}
