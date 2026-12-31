// Codex's own rollout file, read passively. Located through codex-member.mjs (the owner's
// `$CODEX_HOME/sessions/.../rollout-*.jsonl`, matched by launch time and cwd, then cached).
//
// Rows that matter: `session_meta`; `response_item` messages (`role: "user" | "assistant"`, text in
// `input_text`/`output_text`/`text` blocks) and tool calls (`function_call`, `custom_tool_call`, with
// `*_output` results); `event_msg` `task_started` / `task_complete` (`last_agent_message`, `error`) /
// `turn_aborted` / `token_count` (`info.last_token_usage`, `info.total_token_usage`,
// `info.model_context_window`); `turn_context` (`model`); `token_usage_record` (`usage`, `model`).
// The file is appended while the session runs, so only complete lines are read. Proofs carry the file
// size and a hash of the bytes just before the turn's prompt row, like Pi's and Claude's proofs.
import { existsSync, statSync } from "node:fs";
import { basename } from "node:path";
import { plain } from "./herdr.mjs";
import { locateCodex, codexSessionId } from "./codex-member.mjs";
import { edgeHash, forEachRow, hashText, normalPrompt } from "./member-files.mjs";
import { classifyError } from "./transcript.mjs";

export const MAX_SCAN = 64 * 1024 * 1024;
const SYNTHETIC = /^\s*(?:<environment_context>|<permissions instructions>|<turn_aborted>|<subagent_notification>|<user_instructions>|<skills_instructions>|<collaboration_mode>|# AGENTS\.md instructions)/i;
const PASTED = /^<pasted_content id="([^"\n]{1,40})">\n([\s\S]*)\n<\/pasted_content id="\1">$/;
const unwrap = text => { const m = PASTED.exec(text); return m ? m[2].trim() : text; };
export const codexPromptHash = text => hashText(normalPrompt(unwrap(String(text ?? ""))));
const synthetic = text => SYNTHETIC.test(String(text ?? ""));
const clip = (text, max) => { const t = String(text).trim(); return t.length > max ? `${t.slice(0, max)}…` : t; };

function messageText(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return null;
  const parts = content.filter(b => b && typeof b === "object" && ["input_text", "output_text", "text"].includes(b.type) && typeof b.text === "string");
  if (!parts.length) return null;
  return parts.map(b => b.text).join("\n");
}

/** The user text a row carries, or null (assistant, tool, metadata, synthetic environment). */
export function codexUserText(row) {
  if (!row) return null;
  if (row.type === "response_item" && row.payload?.type === "message" && row.payload.role === "user") {
    const text = messageText(row.payload.content);
    if (text === null || synthetic(text)) return null;
    return text;
  }
  if (row.type === "event_msg" && row.payload?.type === "user_message") {
    const text = typeof row.payload.message === "string" ? row.payload.message : typeof row.payload.text === "string" ? row.payload.text : null;
    if (text === null || synthetic(text)) return null;
    return text;
  }
  return null;
}

function assistantText(row) {
  if (row?.type !== "response_item" || row.payload?.type !== "message" || row.payload.role !== "assistant") return null;
  const text = messageText(row.payload.content);
  return text === null || !text.trim() ? null : text;
}

const isCall = row => row?.type === "response_item" && ["function_call", "custom_tool_call", "local_shell_call"].includes(row.payload?.type);
const isOutput = row => row?.type === "response_item" && ["function_call_output", "custom_tool_call_output", "local_shell_call_output"].includes(row.payload?.type);
const tokenNumber = value => Number.isFinite(value) && value >= 0 ? value : 0;
const messageOf = error => typeof error === "string" ? error : error && typeof error === "object" ? String(error.message ?? JSON.stringify(error)) : String(error ?? "");
const atOf = row => { const ms = Date.parse(row?.timestamp ?? ""); return Number.isFinite(ms) ? ms : null; };

/** The proof taken just before a prompt leaves. */
export function codexProofBefore(state, member, text, { env } = {}) {
  const prompt = codexPromptHash(text);
  const session = locateCodex(state, member, env ? { env } : {});
  if (!session?.file) return { kind: "codex", session: session?.sessionId ?? null, prompt, offset: 0 };
  try {
    const stat = statSync(session.file);
    return { kind: "codex", session: codexSessionId(session), prompt, file: basename(session.file), offset: stat.size, dev: stat.dev, ino: stat.ino,
      edge: edgeHash(session.file, stat.size) };
  } catch { return { kind: "codex", session: codexSessionId(session), prompt, offset: 0 }; }
}

/** The proof of the last prompt row in the rollout (a turn typed in the pane), or null. */
export function codexAdopt(state, member) {
  const session = locateCodex(state, member);
  if (!session?.file) return null;
  let found = null;
  let walk;
  try {
    walk = forEachRow(session.file, {}, row => {
      const text = codexUserText(row.value);
      if (text !== null) found = { text, start: row.start };
      return false;
    });
  } catch { return null; }
  if (walk.torn || walk.limit || !found) return null;
  try {
    const stat = statSync(session.file);
    return { kind: "codex", session: codexSessionId(session), prompt: codexPromptHash(found.text), file: basename(session.file),
      offset: found.start, dev: stat.dev, ino: stat.ino, edge: edgeHash(session.file, found.start), text: found.text };
  } catch { return null; }
}

/**
 * Read one turn from its proof: `null` while nothing conclusive is on disk, `{kind:"reply",text,model?}`,
 * `interrupted`, `provider_error` (classified), or `unverified_reply` (file/session/edge mismatch, limit).
 * `task_complete` for the turn is the completion signal; `last_agent_message` is authoritative, else the
 * last assistant message before it.
 */
export function codexOutcome(state, member, proof, progress) {
  const invalid = { kind: "unverified_reply" };
  if (!proof?.prompt) return invalid;
  const session = locateCodex(state, member);
  if (!session?.file) return null;
  const currentId = codexSessionId(session);
  if (proof.session && currentId && proof.session !== currentId) return { ...invalid, reason: "session" };
  if (proof.session && !currentId) return { ...invalid, reason: "session" };
  if (proof.file && basename(session.file) !== proof.file) return { ...invalid, reason: "file" };
  let matched = false;
  let assistantEntries = 0, toolCalls = 0, toolResults = 0;
  let lastAssistantText = "", lastFinalText = "";
  let turnId = null;
  let completed = null, aborted = null, abortedAt = null;
  let model = null;
  let rows = 0;
  let walk;
  try {
    const stat = statSync(session.file);
    if (proof.offset && (stat.size < proof.offset || (proof.ino && (stat.ino !== proof.ino || stat.dev !== proof.dev))
      || edgeHash(session.file, proof.offset) !== proof.edge)) return { ...invalid, reason: "edge" };
    walk = forEachRow(session.file, { offset: proof.offset ?? 0, maxScan: MAX_SCAN }, entry => {
      const row = entry.value;
      rows++;
      const payload = row?.payload ?? {};
      const user = codexUserText(row);
      if (!matched) {
        if (user !== null && codexPromptHash(user) === proof.prompt) { matched = true; }
        return false;
      }
      // The same prompt may be written twice by Codex (response_item + event_msg). A second copy
      // before any answer/tool activity belongs to this turn; anything else ends the scan.
      if (user !== null) {
        if (codexPromptHash(user) === proof.prompt && !assistantEntries && !toolCalls && !toolResults) return false;
        return true;
      }
      if (row?.type === "turn_context" || row?.type === "token_usage_record") {
        if (typeof payload.model === "string" && payload.model) model = payload.model;
        if (!turnId && typeof payload.turn_id === "string" && payload.turn_id) turnId = payload.turn_id;
        return false;
      }
      if (row?.type === "event_msg") {
        const type = payload.type;
        if (type === "task_started" || type === "turn_started") {
          if (typeof payload.turn_id === "string" && payload.turn_id) turnId = payload.turn_id;
          return false;
        }
        if (type === "task_complete" || type === "turn_complete") {
          if (turnId && typeof payload.turn_id === "string" && payload.turn_id && payload.turn_id !== turnId) return false;
          completed = payload;
          return true;
        }
        if (type === "turn_aborted" || type === "task_aborted") {
          if (turnId && typeof payload.turn_id === "string" && payload.turn_id && payload.turn_id !== turnId) return false;
          aborted = payload; abortedAt = atOf(row);
          return true;
        }
        if (type === "token_count") {
          const info = payload.info;
          if (info && typeof info.model_context_window === "number") { /* context use reads it; model may be beside it */ }
          return false;
        }
        if (type === "item_completed" || type === "agent_message" || type === "agent_reasoning") return false;
        return false;
      }
      if (row?.type === "turn_aborted") { aborted = payload; abortedAt = atOf(row); return true; }
      if (isCall(row)) { toolCalls++; return false; }
      if (isOutput(row)) { toolResults++; return false; }
      const text = assistantText(row);
      if (text !== null) {
        assistantEntries++;
        lastAssistantText = text;
        if (payload.phase !== "commentary" && payload.phase !== "analysis") lastFinalText = text;
      }
      return false;
    });
  } catch { return { ...invalid, transient: true }; }
  if (walk.limit) return { ...invalid, reason: "scan_limit" };
  if (matched && progress) {
    Object.assign(progress, { promptRecorded: true, assistantEntries, toolCalls, toolResults: toolResults,
      ...(lastAssistantText ? { lastAssistantText: plain(lastAssistantText.trim()).slice(0, 2_000) } : {}) });
  }
  if (!matched) return null;
  if (aborted) {
    const error = aborted.error;
    if (error) return { kind: "provider_error", error: classifyError(messageOf(error), abortedAt) };
    const reason = String(aborted.reason ?? aborted.termination_reason ?? "").toLowerCase();
    if (reason === "error") return { kind: "provider_error", error: classifyError(messageOf(aborted.message ?? "turn aborted with error"), abortedAt) };
    return { kind: "interrupted", ...(model ? { model } : {}) };
  }
  if (!completed) return null;
  if (completed.error) {
    const completedAt = Number.isFinite(completed.completed_at) ? (completed.completed_at > 1e12 ? completed.completed_at : completed.completed_at * 1000) : null;
    return { kind: "provider_error", error: classifyError(messageOf(completed.error), completedAt) };
  }
  const text = typeof completed.last_agent_message === "string" && completed.last_agent_message.trim()
    ? completed.last_agent_message : (lastFinalText || lastAssistantText).trim();
  if (!text) return null;
  return { kind: "reply", text, ...(model ? { model } : {}) };
}

/** `{ used, window, model }` from the last `token_count` (or usage record) in the rollout; null when none. */
export function codexContextUse(state, member) {
  const session = locateCodex(state, member);
  if (!session?.file) return null;
  let last = null, total = null, model = null, window = null;
  try {
    forEachRow(session.file, {}, entry => {
      const row = entry.value, payload = row?.payload ?? {};
      if (row?.type === "response_item" && row.payload?.type === "message" && row.payload.role === "assistant" && typeof row.payload.model === "string") model = row.payload.model;
      if (row?.type === "turn_context" || row?.type === "token_usage_record") {
        if (typeof payload.model === "string" && payload.model) model = payload.model;
      }
      if (row?.type === "event_msg" && payload.type === "task_started" && typeof payload.model_context_window === "number") window = payload.model_context_window;
      if (row?.type === "event_msg" && payload.type === "token_count" && payload.info && typeof payload.info === "object") {
        const info = payload.info;
        if (typeof info.model_context_window === "number" && info.model_context_window > 0) window = info.model_context_window;
        if (info.last_token_usage && typeof info.last_token_usage === "object") last = info.last_token_usage;
        if (info.total_token_usage && typeof info.total_token_usage === "object") total = info.total_token_usage;
      }
      if (row?.type === "token_usage_record" && payload.usage && typeof payload.usage === "object") {
        if (typeof payload.model === "string" && payload.model) model = payload.model;
        if (!last) last = payload.usage;
      }
      return false;
    });
  } catch { return null; }
  const usage = last ?? total;
  if (!usage) return null;
  const used = tokenNumber(usage.total_tokens) || tokenNumber(usage.input_tokens) + tokenNumber(usage.cached_input_tokens) + tokenNumber(usage.cache_write_input_tokens) + tokenNumber(usage.output_tokens);
  return { used, window: window && window > 0 ? window : 200_000, ...(model ? { model } : {}) };
}

/** Tokens the rollout spent: the latest cumulative `total_token_usage`, else the sum of usage records. Null when none. */
export function codexTokensSpent(state, member) {
  const session = locateCodex(state, member);
  if (!session?.file) return null;
  let total = null, sum = 0, seen = new Set(), any = false;
  try {
    forEachRow(session.file, {}, entry => {
      const row = entry.value, payload = row?.payload ?? {};
      if (row?.type === "event_msg" && payload.type === "token_count" && payload.info?.total_token_usage) {
        const n = tokenNumber(payload.info.total_token_usage.total_tokens);
        if (n > 0) total = n;
      }
      if (row?.type === "token_usage_record" && payload.usage) {
        const key = typeof payload.response_id === "string" && payload.response_id ? payload.response_id : `${payload.turn_id ?? ""}:${entry.start}`;
        if (!seen.has(key)) {
          seen.add(key);
          const u = payload.usage;
          sum += tokenNumber(u.total_tokens) || tokenNumber(u.input_tokens) + tokenNumber(u.cached_input_tokens) + tokenNumber(u.cache_write_input_tokens) + tokenNumber(u.output_tokens);
          any = true;
        }
      }
      return false;
    });
  } catch { return null; }
  const tokens = total !== null ? total : any ? sum : null;
  return tokens === null ? null : { tokens, estimated: false, source: session.file };
}

function argsOf(raw) {
  if (raw && typeof raw === "object") return raw;
  if (typeof raw !== "string" || !raw) return {};
  try { const value = JSON.parse(raw); return value && typeof value === "object" ? value : { input: raw }; } catch { return { input: raw }; }
}

/** Recall's entries of a rollout: user prompts, assistant messages/calls and tool results. */
export function codexEntries(path) {
  const entries = [];
  let n = 0;
  let lastUser = null;
  const push = (role, text, extra = {}) => entries.push({ n: n++, role, text, ...extra });
  try {
    forEachRow(path, {}, entry => {
      const row = entry.value, payload = row?.payload ?? {};
      if (row?.type === "response_item" && payload.type === "message") {
        if (payload.role === "user") {
          const text = codexUserText(row);
          if (text !== null) {
            const hash = codexPromptHash(text);
            if (lastUser !== hash) { push("user", plain(text), { summary: clip(plain(text), 300) }); lastUser = hash; }
          }
          return false;
        }
        if (payload.role === "assistant") {
          const text = assistantText(row);
          if (text !== null) {
            lastUser = null;
            push("assistant", plain(text), { calls: [], summary: clip(plain(text), 300) });
          }
          return false;
        }
        return false;
      }
      if (row?.type === "event_msg" && payload.type === "user_message") {
        const text = codexUserText(row);
        if (text !== null) {
          const hash = codexPromptHash(text);
          if (lastUser !== hash) { push("user", plain(text), { summary: clip(plain(text), 300) }); lastUser = hash; }
        }
        return false;
      }
      if (isCall(row)) {
        lastUser = null;
        const name = String(payload.name ?? (payload.type === "local_shell_call" ? "shell" : "tool")).toLowerCase();
        const args = argsOf(payload.arguments ?? payload.input ?? payload.action);
        push("assistant", "", { calls: [{ name, args }], summary: clip(name, 300) });
        return false;
      }
      if (isOutput(row)) {
        lastUser = null;
        const raw = payload.output ?? payload.result ?? "";
        const text = plain(typeof raw === "string" ? raw : JSON.stringify(raw));
        push("toolResult", text, { summary: clip(`[tool] ${text}`, 200) });
      }
      return false;
    });
  } catch { return entries; }
  return entries;
}
