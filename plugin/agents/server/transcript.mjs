// Passive Pi JSONL evidence. Only reads files in this plugin's private worker
// directory; no hook, model call, marker in the brief, or transcript export.
import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, openSync, readFileSync, readSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, normalize } from "node:path";
import { performance } from "node:perf_hooks";
import { plain } from "./herdr.mjs";
import { forEachLine } from "./recall.mjs";

// A turn is read in chunks, backwards from the proof: screenshots and other
// base64 payloads make a single tool result several MiB, so the proof budget
// is a cap on what is scanned (bytes and time), never on the answer's size.
const MAX_SCAN = 64 * 1024 * 1024;
const MAX_SCAN_MS = 2_000;
const HEADER = 8192;
const CHUNK = 1024 * 1024;
// How far back a proof may be searched for (the last user row of a turn typed
// in the pane): a bound on the walk, never the whole session.
const ADOPT_SCAN = 8 * 1024 * 1024;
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

// Spec 2026-12-19-herdview-v2-performance 03: a conversation's model is read from its file once per change of the
// file. `agents.list` asks for every Pi worker's model on every poll (311 workers, 312 MiB of conversations, 1.3 s a
// sweep on the machine this was measured on) and between two polls almost no conversation changes. The key is the
// stamp `sameStamp` compares: a file whose stamp did not move is answered from memory and never opened. A read that
// gave up inside its budget is remembered too (the same file gives up again); a file that changes is read as before.
// What is remembered is what the file said; `source` also depends on the caller's log, so it is said per call.
const MODEL_CACHE_MAX = 512;
const modelCache = new Map();
const fileStamp = stat => `${stat.dev}:${stat.ino}:${stat.size}:${stat.mtimeMs}:${stat.ctimeMs}`;
const modelAnswer = (read, log) => !read || "unknown" in read ? read && { ...read } : {
  model: read.model, thinking: read.thinking, modelChangedAt: read.modelChangedAt, thinkingChangedAt: read.thinkingChangedAt,
  source: read.change ? modelSource({ model: read.change.value, thinking: null, at: read.change.at, root: read.change.root, log }) : null,
};
// Ticket 18 (2026-12-23): a CLI call is a new Node process, so the cache above is empty every time `herdgate
// agents ls` runs and the same conversations were read again on every call. The cache file in the plugin's
// private state directory carries the answers across calls, keyed by the same stamp: a file that changed is
// read again and its entry rewritten. It holds answers only — model, thinking, times, never a message — and
// is written atomically as `model-cache.json` (0600), at most MODEL_CACHE_MAX entries.
const MODEL_CACHE_FILE = "model-cache.json";
const diskCaches = new Map();
function diskCache(state) {
  let cache = diskCaches.get(state);
  if (cache) return cache;
  cache = { entries: new Map(), dirty: false, timer: null };
  diskCaches.set(state, cache);
  try {
    const parsed = JSON.parse(readFileSync(join(state, MODEL_CACHE_FILE), "utf8"));
    if (parsed?.v === 1 && parsed.entries && typeof parsed.entries === "object")
      for (const [path, entry] of Object.entries(parsed.entries))
        if (typeof entry?.stamp === "string" && (entry.value === null || (typeof entry.value === "object" && !Array.isArray(entry.value))))
          cache.entries.set(path, { stamp: entry.stamp, value: entry.value });
  } catch { /* no cache yet, or one a crash left unreadable: the conversations are the truth */ }
  return cache;
}
function rememberModel(state, path, entry) {
  modelCache.set(path, entry);
  while (modelCache.size > MODEL_CACHE_MAX) modelCache.delete(modelCache.keys().next().value);
  const cache = diskCache(state);
  if (cache.entries.get(path)?.stamp === entry.stamp) return;
  cache.entries.delete(path);
  cache.entries.set(path, entry);
  while (cache.entries.size > MODEL_CACHE_MAX) cache.entries.delete(cache.entries.keys().next().value);
  cache.dirty = true;
  if (cache.timer) return;
  // A batch of new answers (a first sweep has hundreds) is written once, on the next turn of the event
  // loop; the timer is not unref'd, so a short CLI call still writes it before exiting.
  cache.timer = setTimeout(() => {
    cache.timer = null;
    if (!cache.dirty) return;
    cache.dirty = false;
    const file = join(state, MODEL_CACHE_FILE);
    const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp`;
    try {
      writeFileSync(tmp, JSON.stringify({ v: 1, entries: Object.fromEntries(cache.entries) }), { mode: 0o600 });
      renameSync(tmp, file);
    } catch { try { rmSync(tmp, { force: true }); } catch { /* a cache that cannot be written costs time, never an answer */ } }
  }, 0);
}
// A Pi row says its type — and an assistant message its role — in its first bytes, before any tool result or
// screenshot: over the 76,267 rows of a 336 MiB corpus `"role":"assistant"` starts at or before byte 106. A tool
// result can be several MiB, so the token is looked for in the first 4 KiB of the line instead of all of it; the
// parsed row is still checked for its exact type and role.
const TOKEN_HEAD = 4096;
const mentions = (line, token) => (line.length > TOKEN_HEAD ? line.subarray(0, TOKEN_HEAD) : line).includes(token);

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

// A provider's error text is network data: it can carry keys, account details
// or URLs, and it is never forwarded. The parent applies its own rule by the
// class, the code the provider used and, when it states one, the time its
// limit lifts — all derived here, none of it the provider's own words.
const ERROR_CLASSES = [
  ["billing", /\b1308\b|insufficient[_ -]?(balance|funds|credits?)|insufficient_quota|payment required|\b402\b|credit balance|billing/i, "insufficient balance or quota"],
  // An organisation's block of a subscription, or a CLI that is not logged in (Claude Code's own words for both), is
  // an access refusal: seen on a real pane, unclassified it read "unknown: provider error" and nothing acted on it.
  ["auth", /\b40[13]\b|invalid[_ -]?(api[_ -]?)?key|incorrect api key|unauthori[sz]ed|forbidden|authentication|permission denied|api key not found|no access|organi[sz]ation has disabled|subscription access|enable access|not logged in|run \/login/i, "credential or access refused"],
  ["context_overflow", /context[_ -]?(length|window|size)|too many tokens|max(imum)? (context|tokens)|prompt (is )?too long|maximum context|request too large|input is too large|exceeds the model'?s? (maximum|context)/i, "request exceeds what the model accepts"],
  // "rate limit reached" is a rate limit; any other "limit reached" is a cap.
  ["usage_limit", /usage limit|(reached|exceeded|hit|exhausted).{0,60}limit|(?<!rate )limit (reached|exceeded)|try again at|resets? at|quota|\b5[ -]?hours?\b|\b(weekly|monthly|daily)\b.{0,30}(limit|quota|token)|token budget|requests? per (day|minute|second)/i, "usage cap reached"],
  ["rate_limit", /\b429\b|\b1302\b|rate[_ -]?limit|too many requests|throttl|concurrency limit|requests per (minute|second)/i, "rate limited"],
];
const ERROR_LABELS = { billing: "billing", auth: "auth", context_overflow: "context_overflow", usage_limit: "usage_limit", rate_limit: "rate_limit", unknown: "unknown" };
const UNIT_MS = { s: 1_000, sec: 1_000, secs: 1_000, second: 1_000, seconds: 1_000, m: 60_000, min: 60_000, minute: 60_000, minutes: 60_000, h: 3_600_000, hr: 3_600_000, hour: 3_600_000, hours: 3_600_000, d: 86_400_000, day: 86_400_000, days: 86_400_000 };
const iso = ms => Number.isFinite(ms) ? new Date(ms).toISOString() : null;

// The time a provider says its limit lifts: an absolute stamp, or a wait
// ("in 20 minutes", "in 2h30m") counted from the error itself. Unknown stays
// absent rather than guessed.
export function resetAt(text, at) {
  const s = String(text ?? "");
  const stamp = s.match(/\b(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?)\b/);
  if (stamp) { const ms = Date.parse(stamp[1].replace(" ", "T") + (/(Z|[+-]\d{2}:?\d{2})$/.test(stamp[1]) ? "" : "Z")); if (Number.isFinite(ms)) return ms; }
  const unit = "(d|days?|h|hours?|hr|m|minutes?|min|s|seconds?|secs?)(?![a-z])";
  const wait = s.match(new RegExp(`\\b(?:in|after) (\\d+) ?${unit}(?: ?(\\d+) ?${unit})?`, "i"));
  if (wait && Number.isFinite(at)) return at + Number(wait[1]) * (UNIT_MS[wait[2].toLowerCase()] ?? 0) + (wait[3] ? Number(wait[3]) * (UNIT_MS[wait[4].toLowerCase()] ?? 0) : 0);
  return null;
}

/** `error: { class, message, resetAt? }` for a provider error Pi saved. The
 * message is written here from the class, the code and the reset time; the
 * provider's text is matched, never copied. */
export function classifyError(text, at) {
  const s = String(text ?? "").replace(/\s+/g, " ");
  const [name, , detail] = ERROR_CLASSES.find(([, pattern]) => pattern.test(s)) ?? ["unknown", null, "provider error"];
  const code = s.match(/\b(4\d\d|5\d\d|1[23]\d\d)\b/)?.[1] ?? null;
  const reset = resetAt(s, Number.isFinite(at) ? at : Date.now());
  const message = `${ERROR_LABELS[name]}${code ? ` (${code})` : ""}: ${detail}${reset ? `; lifts at ${iso(reset)}` : ""}`.slice(0, 200);
  return { class: name, message, ...(reset ? { resetAt: iso(reset) } : {}) };
}

// The model an assistant message actually ran on, as Pi recorded it.
const modelOf = msg => typeof msg?.model === "string" && msg.model
  ? { model: typeof msg.provider === "string" && msg.provider ? `${msg.provider}/${msg.model}` : msg.model, ...(typeof msg.thinkingLevel === "string" && msg.thinkingLevel ? { thinking: msg.thinkingLevel } : {}) } : null;

// Entries Pi 1.6.1 appends to the same branch that are not an answer or a new
// user turn: bookkeeping, a compaction checkpoint, an extension message (for
// example a nested delegation's result), an operator's context edit or branch
// summary. Never forward their text.
const BOOKKEEPING = new Set(["label", "custom", "custom_message", "model_change", "thinking_level_change", "session_info", "usage",
  "compaction", "context_edit", "branch_summary"]);

/** Reads complete lines forward from `offset`, a chunk at a time, inside the proof's budget. `visit(line)`
 *  returns a truthy value to stop (handed back as `stop`); `exhausted` is `"bytes"` or `"time"` when the
 *  budget ended the walk first. `complete` says the file ended on a line boundary. The outcome scan and
 *  the run trace (run-trace.mjs) read a request through this same loop. */
function forwardLines(fd, stat, offset, budget, visit) {
  const started = performance.now();
  let carry = Buffer.alloc(0);
  let read = 0;
  for (let at = offset; at < stat.size;) {
    const count = Math.min(CHUNK, stat.size - at);
    if (read + count > budget.bytes) return { stop: null, exhausted: "bytes", complete: carry.length === 0 };
    if (performance.now() - started > budget.ms) return { stop: null, exhausted: "time", complete: carry.length === 0 };
    const chunk = segment(fd, count, at);
    read += count;
    at += count;
    const data = carry.length ? Buffer.concat([carry, chunk]) : chunk;
    let from = 0;
    for (let nl = data.indexOf(10); nl >= 0; nl = data.indexOf(10, from)) {
      const stop = visit(data.subarray(from, nl));
      if (stop) return { stop, exhausted: null, complete: true };
      from = nl + 1;
    }
    carry = from < data.length ? Buffer.from(data.subarray(from)) : Buffer.alloc(0);
  }
  return { stop: null, exhausted: null, complete: carry.length === 0 };
}

/** The gate every entry after the proof passes, shared by the outcome scan and the run trace: the branch
 *  is straight and new (each row's parent is the row before it; no id twice); a row that is not a message
 *  is bookkeeping or refused; the first user row carries the prompt the proof hashed; a tool result answers
 *  a call made after it. `admit(line)` returns a reason (`structure`, `lineage`, `entry_type`, `prompt`,
 *  `tool_result`) or `{ role, row }` with the role `system`, `user` (the prompt itself), `assistant`,
 *  `toolResult` or `bookkeeping`. Calls made by assistant rows are kept until their result arrives. */
function entryGate(proof) {
  let leaf = proof.leaf;
  const ids = new Set(leaf ? [leaf] : []);
  const calls = new Set();
  let matched = false;
  return {
    get matched() { return matched; },
    get pending() { return calls; },
    admit(line) {
      let row;
      try { row = JSON.parse(line.toString("utf8")); } catch { return "structure"; }
      if (typeof row?.id !== "string" || ids.has(row.id) || row.parentId !== leaf) return "lineage";
      leaf = row.id;
      ids.add(leaf);
      if (row.type !== "message") return BOOKKEEPING.has(row.type) ? { role: "bookkeeping", row } : "entry_type";
      const msg = row.message;
      if (msg?.role === "system") return { role: "system", row };
      if (msg?.role === "user") {
        const text = textContent(msg.content);
        if (matched || text === null || promptHash(text) !== proof.prompt) return "prompt";
        matched = true;
        return { role: "user", row };
      }
      if (!matched) return "prompt";
      if (msg?.role === "assistant") {
        for (const block of Array.isArray(msg.content) ? msg.content : []) if (block?.type === "toolCall") calls.add(block.id);
        return { role: "assistant", row };
      }
      if (msg?.role !== "toolResult" || !calls.delete(msg.toolCallId)) return "tool_result";
      return { role: "toolResult", row };
    },
  };
}

// One pass over the entries appended after the proof, a chunk at a time. Only
// the fields the verdict needs are kept from each row; a base64 screenshot
// is parsed and dropped, never accumulated.
function scan(fd, stat, offset, proof, limits) {
  let saved;
  const done = result => ({ result, saved });
  const budget = { bytes: limits?.maxScan ?? MAX_SCAN, ms: limits?.maxMs ?? MAX_SCAN_MS };
  const gate = entryGate(proof);
  let answer = null;
  let assistantEntries = 0, toolCalls = 0, toolResults = 0;
  const visit = line => {
    const verdict = gate.admit(line);
    if (typeof verdict === "string") return verdict;
    const { row } = verdict;
    const msg = row.message;
    if (verdict.role === "assistant") {
      const blocks = Array.isArray(msg.content) ? msg.content : [];
      const texts = [];
      answer = { stopReason: msg.stopReason, array: Array.isArray(msg.content), call: false, text: "", model: modelOf(msg), error: typeof msg.errorMessage === "string" ? msg.errorMessage : null, at: Date.parse(row.timestamp) };
      for (const block of blocks) {
        if (block?.type === "toolCall") { answer.call = true; toolCalls++; }
        else if (block?.type === "text" && typeof block.text === "string") texts.push(block.text);
      }
      answer.text = texts.join("\n").trim();
      assistantEntries++;
    } else if (verdict.role === "toolResult") toolResults++;
    return null;
  };
  const walk = forwardLines(fd, stat, offset, budget, visit);
  if (walk.stop) return done({ kind: "unverified_reply", reason: walk.stop });
  if (walk.exhausted === "bytes") return done({ kind: "unverified_reply", reason: "scan_limit" });
  if (walk.exhausted === "time") return done({ kind: "unverified_reply", reason: "time_limit", transient: true });
  // A line still being written is left out; the complete prefix may feed the
  // progress view but is never an outcome. The progress is handed back rather
  // than written, so the caller exposes it only once the snapshot proved still.
  const complete = walk.complete;
  const matched = gate.matched;
  if (matched) {
    const lastAssistantText = plain(answer?.text ?? "").slice(0, 2_000).replace(/[\uD800-\uDBFF]$/, "");
    saved = { promptRecorded: true, assistantEntries, toolCalls, toolResults, ...(lastAssistantText ? { lastAssistantText } : {}) };
  }
  if (!complete || !matched || !answer) return done(null);
  const used = answer.model ? { model: answer.model } : {};
  if (answer.stopReason === "error") return done({ kind: "provider_error", ...used, error: classifyError(answer.error, answer.at) });
  if (answer.stopReason === "aborted") return done({ kind: "interrupted", ...used });
  if (answer.stopReason === "length") return done({ kind: "response_limit", ...used });
  if (gate.pending.size || answer.stopReason !== "stop" || !answer.array || answer.call) return done(null);
  return done(answer.text ? { kind: "reply", text: answer.text, ...used } : null);
}

export { MAX_SCAN, MAX_SCAN_MS, edge, entryGate, forwardLines, hash as sha256, locate, modelOf, withSnapshot };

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

// Complete lines from the last one backwards; the torn last line of a file
// being appended to is skipped. `visit(line, end, start)` returns true to stop;
// `start` is the line's first byte and `end` the newline that closes it, so a
// caller can name the offset a proof must read from.
function backwardLines(fd, size, head, visit) {
  let end = size;
  let carry = Buffer.alloc(0);
  // Whether `carry` ends at a newline already read: false until one is seen, so
  // only the file's own torn tail is skipped, never a line a chunk cut in two.
  let closed = false;
  while (end > head) {
    const start = Math.max(head, end - CHUNK);
    const width = end - start;
    const data = Buffer.concat([segment(fd, width, start), carry]);
    // `carry` begins exactly at `start`, so the buffer is contiguous from there.
    const at = index => start + index;
    const last = data.lastIndexOf(10);
    if (last < 0) { carry = data; end = start; continue; }
    // The bytes after this chunk's last newline, with the carry, are one whole
    // line whose newline the previous chunk held: the line across the boundary.
    if (closed && last + 1 < data.length && visit(data.subarray(last + 1), at(data.length), at(last + 1))) return;
    closed = true;
    const first = data.indexOf(10);
    carry = data.subarray(0, first);
    for (let to = last; to > first;) {
      const from = data.lastIndexOf(10, to - 1) + 1;
      if (visit(data.subarray(from, to), at(to), at(from))) return;
      to = from - 1;
    }
    end = start;
  }
  if (carry.length && closed) visit(carry, end + carry.length, end);
}
/** The proof of a turn typed in the pane: the plugin never saw that prompt leave,
 *  so its evidence is built backwards from the last user row Pi saved — the row
 *  itself, its offset and the identity of the entry before it. `null` when the
 *  tail is torn, when no plain-text user row is near the end, or when that row
 *  does not pass the gate every outcome read passes (then it is not evidence of
 *  a turn, just a line that looks like one). */
export function adoptPrompt(state, id) {
  try {
    const path = locate(state, id);
    if (!path) return null;
    return withSnapshot(path, id, (fd, stat, head) => {
      // A line still being appended leaves the tail unusable as evidence.
      if (stat.size <= head || segment(fd, 1, stat.size - 1)[0] !== 10) return null;
      let read = 0;
      let found = null;
      try {
        backwardLines(fd, stat.size, head, (line, _end, start) => {
          read += line.length;
          if (read > ADOPT_SCAN) throw LIMIT;
          const row = parseLine(line);
          if (row?.type !== "message" || row.message?.role !== "user") return false;
          const text = textContent(row.message.content);
          const rooted = typeof row.parentId === "string" || row.parentId === null;
          found = { line, start, leaf: row.parentId ?? null, text: rooted ? text : null };
          return true;
        });
      } catch (error) { if (error === LIMIT) return null; throw error; }
      if (!found || typeof found.text !== "string") return null;
      const proof = { prompt: promptHash(found.text), file: basename(path), offset: found.start, dev: stat.dev, ino: stat.ino,
        edge: hash(edge(fd, found.start)), leaf: found.leaf };
      const gate = entryGate(proof);
      const verdict = gate.admit(found.line);
      return gate.matched && verdict?.role === "user" ? { ...proof, text: found.text } : null;
    });
  } catch { return null; }
}

const parseLine = line => { try { return JSON.parse(line.toString("utf8")); } catch { return null; } };
const stampOf = row => { const ms = Date.parse(row?.timestamp ?? ""); return Number.isFinite(ms) ? ms : null; };

// Who changed the model: the plugin's own `model`/`resume` calls are in the
// record's log; the session's first entry (the root of its tree) is its
// launch; any other change was made in the pane by a person.
function modelSource({ model, thinking, at, root, log }) {
  if (at !== null && log?.some(entry => (entry.kind === "model" || entry.kind === "resume") && Math.abs(entry.at - at) <= MODEL_LOG_SLOP_MS
    && (model ? entry.model === model : thinking && entry.thinking === thinking))) return "cli";
  return root ? "launch" : "pane";
}
const MODEL_LOG_SLOP_MS = 30_000;

/** The model and thinking level the worker's Pi conversation runs on now:
 * the latest of its model entries and its last assistant message, read
 * backwards so a long session costs little. `source` names who changed it;
 * `unknown` says the read gave up inside its budget. */
export function sessionModel(state, id, { log } = {}) {
  try {
    const path = locate(state, id);
    if (!path) return null;
    let before;
    try { before = statSync(path); } catch (error) { if (error.code === "ENOENT") return null; throw error; }
    const stampNow = fileStamp(before);
    const remembered = modelCache.get(path);
    if (remembered?.stamp === stampNow) {
      modelCache.delete(path);
      modelCache.set(path, remembered);
      return modelAnswer(remembered.value, log);
    }
    const saved = diskCache(state).entries.get(path);
    if (saved?.stamp === stampNow) {
      modelCache.delete(path);
      modelCache.set(path, saved);
      while (modelCache.size > MODEL_CACHE_MAX) modelCache.delete(modelCache.keys().next().value);
      return modelAnswer(saved.value, log);
    }
    let stamp;
    const value = withSnapshot(path, id, (fd, stat, head) => {
      stamp = fileStamp(stat);
      if (stat.size <= head) return null;
      const found = { model: null, thinking: null, rowModel: null, rowThinking: null };
      let read = 0;
      try {
        backwardLines(fd, stat.size, head, line => {
          read += line.length;
          if (read > MAX_SCAN) throw LIMIT;
          // A change entry is the record of a change and carries its time; an
          // assistant row only confirms what a turn ran on, so it is used when
          // no entry exists at all and leaves the change time unknown.
          if (mentions(line, '"model_change"')) {
            const row = parseLine(line);
            if (!found.model && row?.type === "model_change" && typeof row.provider === "string" && typeof row.modelId === "string" && row.modelId) found.model = { value: `${row.provider}/${row.modelId}`, at: stampOf(row), root: row.parentId === null };
          } else if (!found.thinking && mentions(line, '"thinking_level_change"')) {
            const row = parseLine(line);
            if (row?.type === "thinking_level_change" && typeof row.thinkingLevel === "string") found.thinking = { value: row.thinkingLevel, at: stampOf(row) };
          } else if (mentions(line, '"role":"assistant"')) {
            const row = parseLine(line);
            const msg = row?.message;
            if (row?.type === "message" && msg?.role === "assistant") {
              if (!found.rowModel && modelOf(msg)?.model) found.rowModel = { value: modelOf(msg).model, at: null };
              if (!found.rowThinking && typeof msg.thinkingLevel === "string") found.rowThinking = { value: msg.thinkingLevel, at: null };
            }
          }
          return Boolean(found.model && found.thinking);
        });
      } catch (error) { if (error === LIMIT) return { unknown: "scan_limit" }; throw error; }
      const model = found.model ?? found.rowModel, thinking = found.thinking ?? found.rowThinking;
      return {
        model: model?.value ?? null, thinking: thinking?.value ?? null,
        modelChangedAt: iso(model?.at), thinkingChangedAt: iso(thinking?.at),
        // The change entry the source is said from; from an assistant row alone nothing says who set the model.
        change: found.model,
      };
    });
    // The stamp is the one taken inside the read, which `withSnapshot` checked against the file after it.
    if (stamp) rememberModel(state, path, { stamp, value });
    return modelAnswer(value, log);
  } catch { return null; }
}

/** Model and thinking changes of the whole saved conversation, oldest first,
 * with who made each change; compactions are counted per gap between changes
 * so a request can be placed in the context it ran in. */
export function transcriptEvents(state, id, { log, limits } = {}) {
  const path = locate(state, id);
  // No saved conversation is an empty list of changes, in the same shape (measured 06/12: `history` of a
  // worker without a transcript died on "transcript.events is not iterable").
  if (!path) return { events: [] };
  const budget = { bytes: limits?.maxScan ?? MAX_SCAN, ms: limits?.maxMs ?? MAX_SCAN_MS };
  const started = performance.now();
  let read = 0;
  let current = null;
  let lastModel = null;
  let compactions = 0;
  const events = [];
  let truncated = false;
  forEachLine(path, line => {
    if (truncated) return;
    read += line.length;
    if (read > budget.bytes || performance.now() - started > budget.ms) { truncated = true; return; }
    if (line.length > 4096 && !line.subarray(0, 4096).includes('"model_change"') && !line.subarray(0, 4096).includes('"thinking_level_change"') && !line.subarray(0, 4096).includes('"compaction"')) return;
    const row = parseLine(line);
    if (!row) return;
    const at = stampOf(row);
    if (row.type === "compaction") compactions++;
    else if (row.type === "model_change" || row.type === "thinking_level_change") {
      const isModel = row.type === "model_change";
      const model = isModel && typeof row.provider === "string" && typeof row.modelId === "string" ? `${row.provider}/${row.modelId}` : current?.model ?? null;
      const thinking = !isModel && typeof row.thinkingLevel === "string" ? row.thinkingLevel : current?.thinking ?? null;
      // A thinking level written right after a model change belongs to that change.
      const source = !isModel && lastModel && lastModel.id === row.parentId ? lastModel.source
        : modelSource(isModel ? { model, thinking: null, at, root: row.parentId === null, log } : { model: null, thinking, at, root: false, log });
      current = { kind: isModel ? "model" : "thinking", at: iso(at), model, thinking, source, compactions };
      if (isModel) lastModel = { id: row.id, source };
      events.push(current);
    }
  });
  return { events, ...(truncated ? { truncated: true } : {}) };
}
