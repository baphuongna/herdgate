// Passive Pi JSONL evidence. Only reads files in this plugin's private worker
// directory; no hook, model call, marker in the brief, or transcript export.
import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, openSync, readSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, join, normalize } from "node:path";
import { plain } from "./herdr.mjs";

const MAX_SUFFIX = 2 * 1024 * 1024;
const HEADER = 8192;
const pathKey = path => process.platform === "win32" ? normalize(path).toLowerCase() : normalize(path);
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const promptHash = text => hash(text.replace(/\r\n/g, "\n"));
export const sessionDir = (state, id) => join(state, "pi", id);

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

export function beforePrompt(state, id, text) {
  try {
    const prompt = promptHash(text);
    const path = locate(state, id);
    if (!path) return { prompt, offset: 0, leaf: null };
    return withSnapshot(path, id, (fd, stat) => {
      let tail = edge(fd, stat.size);
      if (tail.at(-1) !== 10) throw new Error("Pi session is not at a line boundary");
      const fingerprint = hash(tail);
      let start = tail.lastIndexOf(10, tail.length - 2) + 1;
      if (!start && stat.size > tail.length) {
        // Reasoning and tool results routinely exceed the fingerprint window.
        const length = Math.min(stat.size, MAX_SUFFIX);
        tail = segment(fd, length, stat.size - length);
        start = tail.lastIndexOf(10, tail.length - 2) + 1;
        if (!start && stat.size > length) throw new Error("Pi session entry exceeds the proof limit");
      }
      const last = JSON.parse(tail.subarray(start, -1).toString("utf8"));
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

/** Read only the terminal outcome of this exact prompt on an unambiguous
 * appended branch. Native completion is a signal to inspect, not evidence of
 * success. Never scrape the terminal or return model error strings.
 * `null` means nothing conclusive is on disk yet; `transient` marks a read
 * that raced a concurrent append. Both are re-read, never treated as final. */
export function outcome(state, id, proof, progress) {
  const invalid = { kind: "unverified_reply" };
  const racing = { kind: "unverified_reply", transient: true };
  if (!proof) return invalid;
  try {
    const path = locate(state, id);
    if (!path) return null;
    if (proof.file && proof.file !== basename(path)) return invalid;
    let saved;
    const result = withSnapshot(path, id, (fd, stat, head) => {
      if (proof.offset && (stat.dev !== proof.dev || stat.ino !== proof.ino || stat.size < proof.offset || hash(edge(fd, proof.offset)) !== proof.edge)) return invalid;
      const offset = proof.offset || head;
      const bytes = stat.size - offset;
      if (bytes <= 0) return null;
      if (bytes > MAX_SUFFIX) return invalid;
      const suffix = segment(fd, bytes, offset);
      const complete = suffix.at(-1) === 10;
      const end = suffix.lastIndexOf(10);
      // A report can show a verified prefix after a torn final append. Never
      // promote it to an outcome or deliver it as an answer.
      if (end < 0 || (!complete && !progress)) return null;
      let leaf = proof.leaf;
      let matched = false;
      let answer;
      let assistantEntries = 0, toolCalls = 0, toolResults = 0;
      const pending = new Set();
      const ids = new Set(leaf ? [leaf] : []);
      for (const line of suffix.subarray(0, end).toString("utf8").split("\n")) {
        const row = JSON.parse(line);
        if (typeof row?.id !== "string" || ids.has(row.id) || row.parentId !== leaf) return invalid;
        leaf = row.id;
        ids.add(leaf);
        if (row.type !== "message") {
          // Entries Pi 1.6.1 appends to the same branch that are not an answer or
          // a new user turn: bookkeeping, a compaction checkpoint, an extension
          // message (for example a nested delegation's result), an operator's
          // context edit or branch summary. Never forward their text.
          if (!["label", "custom", "custom_message", "model_change", "thinking_level_change", "session_info", "usage",
            "compaction", "context_edit", "branch_summary"].includes(row.type)) return invalid;
          continue;
        }
        const msg = row.message;
        if (msg?.role === "system") continue;
        if (msg?.role === "user") {
          const text = textContent(msg.content);
          if (matched || text === null || promptHash(text) !== proof.prompt) return invalid;
          matched = true;
        } else if (!matched) return invalid;
        else if (msg?.role === "assistant") {
          answer = msg;
          assistantEntries++;
          for (const block of Array.isArray(msg.content) ? msg.content : []) {
            if (block?.type === "toolCall") { pending.add(block.id); toolCalls++; }
          }
        } else if (msg?.role !== "toolResult" || !pending.delete(msg.toolCallId)) return invalid;
        else toolResults++;
      }
      if (matched && progress) {
        const content = Array.isArray(answer?.content) ? answer.content : [];
        const lastAssistantText = plain(content.filter(block => block?.type === "text" && typeof block.text === "string").map(block => block.text).join("\n"))
          .trim().slice(0, 2_000).replace(/[\uD800-\uDBFF]$/, "");
        saved = { promptRecorded: true, assistantEntries, toolCalls, toolResults, ...(lastAssistantText ? { lastAssistantText } : {}) };
      }
      if (!complete || !matched || !answer) return null;
      if (answer.stopReason === "error") return { kind: "provider_error" };
      if (answer.stopReason === "aborted") return { kind: "interrupted" };
      if (answer.stopReason === "length") return { kind: "response_limit" };
      if (pending.size || answer.stopReason !== "stop" || !Array.isArray(answer.content)
        || answer.content.some(block => block?.type === "toolCall")) return null;
      const text = answer.content.filter(block => block?.type === "text" && typeof block.text === "string").map(block => block.text).join("\n").trim();
      return text ? { kind: "reply", text } : null;
    });
    // Only expose progress after withSnapshot confirms the file stayed still.
    if (saved && result?.kind !== "reply") Object.assign(progress, saved);
    return result;
  } catch (error) { return error?.transient === true ? racing : invalid; }
}
