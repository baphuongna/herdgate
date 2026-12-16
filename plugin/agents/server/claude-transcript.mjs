// Claude Code's own conversation file, read passively (herdgate-teams 02 §4, spike S1 in 05 §5).
//
// Where: `<CLAUDE_CONFIG_DIR or ~/.claude>/projects/<slug>/<session id>.jsonl`, the slug being the
// session's cwd with every character outside [A-Za-z0-9] turned into `-` (S1, Claude Code 2.1.347).
// The file is appended line by line while the session runs, so it is read like Pi's: complete lines
// only, a torn last line left for the next read.
//
// Rows that matter (S1): a prompt is `{type:"user", message:{role:"user", content:"<text>"}, promptId,
// uuid, parentUuid}` (content may also be text blocks); each content block of an answer is its own
// `{type:"assistant", message:{id, role:"assistant", model, content:[one block], stop_reason, usage}}`
// row, the blocks of one API message sharing `message.id`; a tool's result is a `type:"user"` row whose
// content is `tool_result` blocks. Everything else (attachments, queue operations, api-request
// bookkeeping, system rows) is skipped. `isSidechain: true` rows belong to a sub-agent and are skipped.
import { createHash } from "node:crypto";
import { closeSync, constants, existsSync, fstatSync, openSync, readdirSync, readSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { plain } from "./herdr.mjs";
import { classifyError } from "./transcript.mjs";

const MAX_SCAN = 64 * 1024 * 1024;
const CHUNK = 1024 * 1024;
const SESSION = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const INTERRUPTED = /^\[Request interrupted by user/;
const sha256 = text => createHash("sha256").update(text).digest("hex");
/** A prompt as typed into a TUI may lose trailing spaces and carriage returns; the rest must be the same. */
const normal = text => String(text ?? "").replace(/\r\n?/g, "\n").split("\n").map(line => line.replace(/[ \t]+$/, "")).join("\n").trim();
/**
 * Claude Code keeps a long pasted prompt — which is how `herdr agent prompt` delivers one — as
 * `<pasted_content id="X">\n<text>\n</pasted_content id="X">` (seen on a real pane, Claude Code 2.1). Exactly one such
 * wrapper around the whole prompt, the same id at both ends, is taken off; any other text is left as it is.
 */
const PASTED = /^<pasted_content id="([^"\n]{1,40})">\n([\s\S]*)\n<\/pasted_content id="\1">$/;
const unwrap = text => { const match = PASTED.exec(text); return match ? match[2].trim() : text; };
export const promptHash = text => sha256(unwrap(normal(text)));

/** Claude's per-user directory: `$CLAUDE_CONFIG_DIR`, else `~/.claude`. */
export const claudeHome = (env = process.env) => env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude");
/** The project directory name Claude derives from a cwd (S1). */
export const projectSlug = cwd => String(cwd).replace(/[^a-zA-Z0-9]/g, "-");

/** The session's file: under its cwd's slug, else (a long path is shortened by Claude) any project holding it; `null` when none yet. */
export function locateClaude(session, cwd, { home = claudeHome() } = {}) {
  if (!SESSION.test(session ?? "")) return null;
  const projects = join(home, "projects");
  if (cwd) {
    const direct = join(projects, projectSlug(cwd), `${session}.jsonl`);
    if (existsSync(direct)) return direct;
  }
  let dirs;
  try { dirs = readdirSync(projects, { withFileTypes: true }); } catch { return null; }
  for (const dir of dirs) {
    if (!dir.isDirectory()) continue;
    const path = join(projects, dir.name, `${session}.jsonl`);
    if (existsSync(path)) return path;
  }
  return null;
}

/** Complete lines from byte `offset`, a chunk at a time; `visit(line, start)` returns truthy to stop. */
function lines(path, offset, visit, { maxScan = MAX_SCAN } = {}) {
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const stat = fstatSync(fd);
    let carry = Buffer.alloc(0);
    let carryAt = offset;
    let read = 0;
    for (let at = offset; at < stat.size;) {
      const count = Math.min(CHUNK, stat.size - at);
      if ((read += count) > maxScan) return { stat, limit: true };
      const chunk = Buffer.alloc(count);
      let got = 0;
      while (got < count) { const n = readSync(fd, chunk, got, count - got, at + got); if (!n) break; got += n; }
      const data = carry.length ? Buffer.concat([carry, chunk.subarray(0, got)]) : chunk.subarray(0, got);
      let from = 0;
      for (let nl = data.indexOf(10); nl >= 0; nl = data.indexOf(10, from)) {
        if (visit(data.subarray(from, nl), carryAt + from)) return { stat, stopped: true };
        from = nl + 1;
      }
      carryAt += from;
      carry = Buffer.from(data.subarray(from));
      at += got;
      if (!got) break;
    }
    return { stat, torn: carry.length > 0 };
  } finally { closeSync(fd); }
}

const parse = line => { try { return JSON.parse(line.toString("utf8")); } catch { return null; } };

/** The text of a prompt row, or `null` for a tool result, a meta row or a sub-agent's row. */
export function promptText(row) {
  if (row?.type !== "user" || row.isSidechain || row.isMeta || row.message?.role !== "user") return null;
  const content = row.message.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content) && content.length && content.every(b => b?.type === "text" && typeof b.text === "string")) return content.map(b => b.text).join("\n");
  return null;
}
const toolResults = row => row?.type === "user" && !row.isSidechain && Array.isArray(row.message?.content)
  ? row.message.content.filter(b => b?.type === "tool_result" && typeof b.tool_use_id === "string") : [];
const assistantRow = row => row?.type === "assistant" && !row.isSidechain && row.message?.role === "assistant" && Array.isArray(row.message.content);

/** The proof taken just before a prompt leaves: the file's size and identity, and the prompt's hash. */
export function claudeProofBefore(path, text, session) {
  const prompt = promptHash(text);
  if (!path) return { kind: "claude", session, prompt, offset: 0 };
  try {
    const stat = statSync(path);
    return { kind: "claude", session, prompt, file: basename(path), offset: stat.size, dev: stat.dev, ino: stat.ino };
  } catch { return { kind: "claude", session, prompt, offset: 0 }; }
}

/**
 * The outcome of the turn `proof` started, read from `offset`: `null` while nothing conclusive is on
 * disk, else `{ kind: "reply", text, model? }`, `interrupted`, `provider_error` (classified, never the
 * provider's words), `response_limit`, or `unverified_reply` with a reason. `progress` gets
 * `promptRecorded` and the counts once the prompt row is found.
 */
export function claudeOutcome(path, proof, progress, limits) {
  const invalid = { kind: "unverified_reply" };
  if (!proof?.prompt) return invalid;
  if (!path) return null;
  if (proof.file && proof.file !== basename(path)) return { ...invalid, reason: "file" };
  let matched = false;
  let last = null; // the latest assistant API message: { id, stop, texts, model, calls, error }
  const pending = new Set();
  let interrupted = false;
  let assistantEntries = 0, toolCalls = 0, toolResultCount = 0;
  let walk;
  try {
    const stat = statSync(path);
    if (proof.offset && (stat.size < proof.offset || (proof.ino && (stat.ino !== proof.ino || stat.dev !== proof.dev)))) return { ...invalid, reason: "edge" };
    walk = lines(path, proof.offset ?? 0, line => {
      const row = parse(line);
      if (!row) return false;
      if (!matched) {
        const text = promptText(row);
        if (text !== null && promptHash(text) === proof.prompt) matched = true;
        return false;
      }
      const prompt = promptText(row);
      if (prompt !== null) {
        if (INTERRUPTED.test(prompt.trim())) { interrupted = true; return true; }
        return false; // a prompt queued while this turn ran: Claude answers it in the same run
      }
      for (const result of toolResults(row)) { pending.delete(result.tool_use_id); toolResultCount++; }
      if (assistantRow(row)) {
        const msg = row.message;
        if (!last || last.id !== msg.id) last = { id: msg.id, texts: [], calls: 0, model: msg.model, error: Boolean(row.isApiErrorMessage || row.error), stop: msg.stop_reason ?? null, at: Date.parse(row.timestamp) };
        last.stop = msg.stop_reason ?? last.stop;
        if (row.isApiErrorMessage || row.error) last.error = true;
        assistantEntries++;
        for (const block of msg.content) {
          if (block?.type === "text" && typeof block.text === "string") last.texts.push(block.text);
          else if (block?.type === "tool_use" && typeof block.id === "string") { pending.add(block.id); last.calls++; toolCalls++; }
        }
      }
      return false;
    }, { maxScan: limits?.maxScan });
  } catch { return { ...invalid, transient: true }; }
  if (walk.limit) return { ...invalid, reason: "scan_limit" };
  if (matched && progress) {
    const lastAssistantText = plain(last?.texts.join("\n").trim() ?? "").slice(0, 2_000);
    Object.assign(progress, { promptRecorded: true, assistantEntries, toolCalls, toolResults: toolResultCount, ...(lastAssistantText ? { lastAssistantText } : {}) });
  }
  if (!matched) return null;
  const used = last?.model && last.model !== "<synthetic>" ? { model: last.model } : {};
  if (interrupted) return { kind: "interrupted", ...used };
  if (!last) return null;
  const text = last.texts.join("\n").trim();
  if (last.error) return { kind: "provider_error", error: classifyError(text, last.at) };
  if (walk.torn) return null;
  if (last.stop === "max_tokens") return { kind: "response_limit", ...used };
  if (pending.size || last.calls || !["end_turn", "stop_sequence"].includes(last.stop)) return null;
  return text ? { kind: "reply", text, ...used } : null;
}

/** The proof of a turn typed in the pane: the last prompt row, with its offset. `null` when none or the tail is torn. */
export function claudeAdopt(path, session) {
  if (!path) return null;
  let found = null;
  try {
    const walk = lines(path, 0, (line, start) => {
      const row = parse(line);
      const text = promptText(row);
      if (text !== null && !INTERRUPTED.test(text.trim())) found = { text, start };
      return false;
    });
    if (walk.torn || walk.limit || !found) return null;
    const stat = statSync(path);
    return { kind: "claude", session, prompt: promptHash(found.text), file: basename(path), offset: found.start, dev: stat.dev, ino: stat.ino, text: found.text };
  } catch { return null; }
}

/** How full the context is: the last main-chain answer's input (cached or not) plus its output. `window` from the hook's report, else by model. */
export function claudeContextUse(path, { window = null } = {}) {
  if (!path) return null;
  let usage = null, model = null;
  try {
    lines(path, 0, line => {
      if (!line.includes('"usage"')) return false;
      const row = parse(line);
      if (assistantRow(row) && row.message.usage && row.message.model !== "<synthetic>") { usage = row.message.usage; model = row.message.model; }
      return false;
    });
  } catch { return null; }
  if (!usage) return null;
  const n = key => Number.isFinite(usage[key]) ? usage[key] : 0;
  const used = n("input_tokens") + n("cache_read_input_tokens") + n("cache_creation_input_tokens") + n("output_tokens");
  return { used, window: Number.isFinite(window) && window > 0 ? window : windowOf(model), model };
}
/** Claude's context window by model name when no hook has reported it: `[1m]` models have a million tokens. */
export const windowOf = model => /\[1m\]/i.test(String(model ?? "")) ? 1_000_000 : 200_000;

/** Entries in the shape recall.mjs reads (numbered by their position among prompt, answer and result rows). */
export function claudeEntries(path) {
  const entries = [];
  let n = 0;
  lines(path, 0, line => {
    const row = parse(line);
    if (!row || row.isSidechain) return false;
    const prompt = promptText(row);
    const clip = (t, max) => { const s = String(t).trim(); return s.length > max ? `${s.slice(0, max)}…` : s; };
    if (prompt !== null) { entries.push({ n: n++, role: "user", text: plain(prompt), summary: clip(plain(prompt), 300) }); return false; }
    const results = toolResults(row);
    if (results.length) {
      for (const result of results) {
        const text = plain(typeof result.content === "string" ? result.content : Array.isArray(result.content) ? result.content.filter(b => b?.type === "text").map(b => b.text).join("\n") : "");
        entries.push({ n: n++, role: "toolResult", text, summary: clip(`[tool] ${text}`, 200) });
      }
      return false;
    }
    if (assistantRow(row)) {
      const calls = row.message.content.filter(b => b?.type === "tool_use" && typeof b.name === "string").map(b => ({ name: b.name.toLowerCase(), args: b.input ?? {} }));
      const text = plain(row.message.content.filter(b => b?.type === "text").map(b => b.text).join("\n"));
      if (!calls.length && !text) return false;
      const tools = calls.map(c => c.name).join(", ");
      entries.push({ n: n++, role: "assistant", text, calls, summary: clip(tools ? `${tools}\n${text}` : text, 300) });
    }
    return false;
  });
  return entries;
}
