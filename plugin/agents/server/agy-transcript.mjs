// agy's own transcript (`<brain>/<conversationId>/.system_generated/logs/transcript_full.jsonl`), read
// passively. The SessionStart/PreInvocation/Stop hooks report the conversation id and path (agy-member.mjs
// writes it under <state>/agy/<member>/session.json); if a hook was missed, the member's private
// `--gemini_dir` brain directory is scanned for the newest transcript since the launch.
//
// Rows: `USER_INPUT` (`content` wraps the prompt in `<USER_REQUEST>…</USER_REQUEST>`, with a TUI mode
// prefix such as `/plan ` when agy adds one); `PLANNER_RESPONSE` (model, input/cache_read/output tokens,
// optional `content` and `tool_calls` — a final answer has content and no tool calls); `GENERIC` (tool
// results and intermediate notes); `SYSTEM_MESSAGE` (injected context; ignored). The Stop hook adds a
// terminationReason/error record; it decides cancellation and provider errors, and the transcript
// decides the answer.
import { existsSync, statSync } from "node:fs";
import { basename } from "node:path";
import { plain } from "./herdr.mjs";
import { agyStopPath, locateAgy, readAgyStop } from "./agy-member.mjs";
import { edgeHash, forEachRow, hashText, normalPrompt, removeFile } from "./member-files.mjs";
import { classifyError } from "./transcript.mjs";

export const MAX_SCAN = 64 * 1024 * 1024;
const MODE_PREFIX = /^\s*\/plan\s+/;

/** The prompt inside a USER_INPUT content string, without `<USER_REQUEST>` or agy's `/plan` mode prefix. */
export function agyStripMode(text) {
  return MODE_PREFIX.test(text) ? text.replace(MODE_PREFIX, "") : text;
}

export function agyPromptFromContent(content) {
  if (typeof content !== "string") return null;
  let text = content;
  const request = /<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/.exec(text);
  if (request) text = request[1];
  else if (/^\s*<USER_REQUEST>/.test(text)) text = text.replace(/^\s*<USER_REQUEST>/, "");
  return agyStripMode(text).trim() ? agyStripMode(text) : null;
}

export function agyUserText(row) {
  if (row?.type !== "USER_INPUT") return null;
  return agyPromptFromContent(row.content);
}
export const agyPromptHash = text => hashText(normalPrompt(text));

const clip = (text, max) => { const t = String(text).trim(); return t.length > max ? `${t.slice(0, max)}…` : t; };
const n = value => Number.isFinite(value) && value >= 0 ? value : 0;
const atOf = row => { const ms = Date.parse(row?.created_at ?? ""); return Number.isFinite(ms) ? ms : null; };
const callsOf = row => Array.isArray(row?.tool_calls) ? row.tool_calls.filter(call => call && typeof call === "object") : [];
const tokenUse = row => n(row?.input_tokens) + n(row?.cache_read_tokens) + n(row?.output_tokens);
const windowOfModel = model => /^claude/i.test(String(model ?? "")) ? 200_000 : 1_000_000;

export function agyTranscriptPath(state, member) {
  const session = locateAgy(state, member);
  return session?.transcriptPath && existsSync(session.transcriptPath) ? session.transcriptPath : null;
}

/** The proof taken just before a prompt leaves. */
export function agyProofBefore(state, member, text) {
  const prompt = agyPromptHash(text);
  removeFile(agyStopPath(state, member?.id ?? member));
  const session = locateAgy(state, member);
  const at = Date.now();
  if (!session?.transcriptPath || !existsSync(session.transcriptPath)) {
    return { kind: "agy", conversationId: session?.conversationId ?? null, prompt, offset: 0, at };
  }
  try {
    const stat = statSync(session.transcriptPath);
    return { kind: "agy", conversationId: session.conversationId ?? null, prompt, file: basename(session.transcriptPath),
      offset: stat.size, dev: stat.dev, ino: stat.ino, edge: edgeHash(session.transcriptPath, stat.size), at };
  } catch {
    return { kind: "agy", conversationId: session.conversationId ?? null, prompt, offset: 0, at };
  }
}

/** The proof of the last user row in the transcript (a turn typed in the pane), or null. */
export function agyAdopt(state, member) {
  removeFile(agyStopPath(state, member?.id ?? member));
  const path = agyTranscriptPath(state, member);
  if (!path) return null;
  const session = locateAgy(state, member);
  let found = null;
  let walk;
  try {
    walk = forEachRow(path, { maxScan: MAX_SCAN }, row => {
      const text = agyUserText(row.value);
      if (text !== null) found = { text, start: row.start };
      return false;
    });
  } catch { return null; }
  if (!found || walk.limit) return null;
  // A torn last line means the transcript is mid-write; a prompt row is still a whole line, but adopt
  // waits for the file to settle the way the other drivers do.
  if (walk.torn) return null;
  try {
    const stat = statSync(path);
    return { kind: "agy", conversationId: session?.conversationId ?? null, prompt: agyPromptHash(found.text), file: basename(path),
      offset: found.start, dev: stat.dev, ino: stat.ino, edge: edgeHash(path, found.start), text: found.text, at: Date.now() };
  } catch { return null; }
}

/**
 * Read one turn from its proof: `null` while nothing conclusive is on disk, `{kind:"reply",text,model?}`,
 * `interrupted`, `provider_error` (classified), or `unverified_reply`. A Stop record for this turn
 * decides error/cancel; otherwise the last final `PLANNER_RESPONSE` (content, no tool_calls) is the reply.
 */
export function agyOutcome(state, member, proof, progress) {
  const invalid = { kind: "unverified_reply" };
  if (!proof?.prompt) return invalid;
  const session = locateAgy(state, member);
  if (!session?.transcriptPath || !existsSync(session.transcriptPath)) return null;
  if (proof.conversationId && session.conversationId && proof.conversationId !== session.conversationId) return { ...invalid, reason: "session" };
  if (proof.conversationId && !session.conversationId) return { ...invalid, reason: "session" };
  const path = session.transcriptPath;
  if (proof.offset && proof.file && basename(path) !== proof.file) return { ...invalid, reason: "file" };
  let matched = false;
  let assistantEntries = 0, toolCalls = 0, toolResults = 0;
  let final = null, lastText = "", model = null, providerError = null;
  let rerouted = false;
  let walk;
  try {
    const stat = statSync(path);
    if (proof.offset) {
      if (stat.size < proof.offset || (proof.ino && (stat.ino !== proof.ino || stat.dev !== proof.dev)) || edgeHash(path, proof.offset) !== proof.edge) {
        return { ...invalid, reason: "edge" };
      }
    }
    walk = forEachRow(path, { offset: proof.offset ?? 0, maxScan: MAX_SCAN }, entry => {
      const row = entry.value;
      if (!row || typeof row !== "object") return false;
      const user = agyUserText(row);
      if (!matched) {
        if (user !== null && agyPromptHash(user) === proof.prompt) matched = true;
        return false;
      }
      if (user !== null) {
        // A second copy of the same prompt before any response belongs to this turn; another prompt starts
        // the next turn (the reply seen before it still stands).
        if (agyPromptHash(user) === proof.prompt && !assistantEntries && !toolCalls && !toolResults) return false;
        rerouted = true;
        return true;
      }
      if (row.type === "PLANNER_RESPONSE") {
        if (typeof row.model === "string" && row.model) model = row.model;
        if (row.status === "ERROR" || row.error) {
          providerError = { message: String(row.error ?? row.content ?? "provider error"), at: atOf(row) };
          return false;
        }
        if (row.status === "RUNNING") return false;
        const calls = callsOf(row);
        const content = typeof row.content === "string" ? row.content : "";
        if (calls.length) {
          toolCalls += calls.length;
          if (content.trim()) lastText = content;
          return false;
        }
        if (content.trim()) {
          assistantEntries++;
          lastText = content;
          final = { text: content, model: typeof row.model === "string" && row.model ? row.model : model };
        }
        return false;
      }
      if (row.type === "GENERIC") { if (row.status === "DONE" || row.status === undefined) toolResults++; return false; }
      return false;
    });
  } catch { return { ...invalid, transient: true }; }
  if (walk.limit) return { ...invalid, reason: "scan_limit" };
  if (matched && progress) {
    Object.assign(progress, { promptRecorded: true, assistantEntries, toolCalls, toolResults,
      ...(lastText ? { lastAssistantText: plain(lastText.trim()).slice(0, 2_000) } : {}) });
  }
  if (!matched) return null;
  const stop = readAgyStop(state, member);
  // A Stop record belongs to this turn when it is this conversation's, not older than the proof, and —
  // when it names the prompt its turn answered (agy's Stop payload carries lastUserInput) — that prompt
  // is this one. A record left by a turn typed by hand after ours is not ours.
  const currentStop = stop && stop.conversationId && session.conversationId && stop.conversationId !== session.conversationId ? null
    : stop && typeof stop.prompt === "string" && stop.prompt !== proof.prompt ? null
    : stop && (!proof.at || (Number.isFinite(stop.at) && stop.at >= proof.at)) ? stop : null;
  if (currentStop) {
    if (currentStop.error || currentStop.terminationReason === "ERROR") {
      return { kind: "provider_error", error: classifyError(currentStop.error || "agy stopped with an error", currentStop.at), ...(model ? { model } : {}) };
    }
    if (currentStop.terminationReason === "USER_CANCELED") return { kind: "interrupted", ...(model ? { model } : {}) };
    if (currentStop.terminationReason === "MAX_TOKEN_BUDGET_EXCEEDED") return { kind: "response_limit", ...(model ? { model } : {}) };
    if (currentStop.terminationReason === "TERMINAL_CUSTOM_HOOK" && !final) return { kind: "interrupted", ...(model ? { model } : {}) };
  }
  if (providerError && !final) return { kind: "provider_error", error: classifyError(providerError.message, providerError.at), ...(model ? { model } : {}) };
  if (final) return { kind: "reply", text: final.text.trim(), ...(final.model || model ? { model: final.model ?? model } : {}) };
  if (providerError) return { kind: "provider_error", error: classifyError(providerError.message, providerError.at), ...(model ? { model } : {}) };
  if (rerouted) return null;
  return null;
}

/** `{ used, window, model }` from the last PLANNER_RESPONSE with token counts; null without usage. */
export function agyContextUse(state, member) {
  const path = agyTranscriptPath(state, member);
  if (!path) return null;
  let used = null, model = null;
  try {
    forEachRow(path, { maxScan: MAX_SCAN }, entry => {
      const row = entry.value;
      if (row?.type !== "PLANNER_RESPONSE") return false;
      if (typeof row.model === "string" && row.model) model = row.model;
      if (row.status === "DONE" || row.status === undefined || row.status === "RUNNING") {
        if (Number.isFinite(row.input_tokens) || Number.isFinite(row.cache_read_tokens) || Number.isFinite(row.output_tokens)) {
          used = tokenUse(row);
        }
      }
      return false;
    });
  } catch { return null; }
  if (used === null) return null;
  return { used, window: windowOfModel(model), ...(model ? { model } : {}) };
}

/** Tokens the agy conversation spent: every PLANNER_RESPONSE row's input + cache_read + output. */
export function agyTokensSpent(state, member) {
  const path = agyTranscriptPath(state, member);
  if (!path) return null;
  let total = 0, seen = false;
  try {
    forEachRow(path, { maxScan: MAX_SCAN }, entry => {
      const row = entry.value;
      if (row?.type !== "PLANNER_RESPONSE") return false;
      if (Number.isFinite(row.input_tokens) || Number.isFinite(row.cache_read_tokens) || Number.isFinite(row.output_tokens)) {
        total += tokenUse(row);
        seen = true;
      }
      return false;
    });
  } catch { return null; }
  return seen ? { tokens: total, estimated: false, source: path } : null;
}

function argsOf(raw) { return raw && typeof raw === "object" ? raw : {}; }

/** Recall's entries of an agy conversation: user prompts, planner replies/calls and tool results. */
export function agyEntries(path) {
  const entries = [];
  let nEntries = 0;
  const push = (role, text, extra = {}) => entries.push({ n: nEntries++, role, text, ...extra });
  try {
    forEachRow(path, { maxScan: MAX_SCAN }, entry => {
      const row = entry.value;
      if (!row || typeof row !== "object") return false;
      if (row.type === "USER_INPUT") {
        const text = agyUserText(row);
        if (text !== null) push("user", plain(text), { summary: clip(plain(text), 300) });
        return false;
      }
      if (row.type === "PLANNER_RESPONSE") {
        const calls = callsOf(row).map(call => ({ name: String(call.name ?? "tool").toLowerCase(), args: argsOf(call.args ?? call.arguments ?? call.input) }));
        const text = plain(typeof row.content === "string" ? row.content : "");
        if (!calls.length && !text.trim()) return false;
        const tools = calls.map(call => call.name).join(", ");
        push("assistant", text, { calls, summary: clip(tools ? `${tools}\n${text}` : text, 300) });
        return false;
      }
      if (row.type === "GENERIC") {
        const text = plain(typeof row.content === "string" ? row.content : "");
        if (!text.trim()) return false;
        push("toolResult", text, { summary: clip(`[tool] ${text}`, 200) });
      }
      return false;
    });
  } catch { return entries; }
  return entries;
}
