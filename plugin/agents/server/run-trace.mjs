// RunUsage and RunEvent of one request, from the worker's saved Pi conversation (O.7 §3): what the
// request ran — its turns, tool calls, compactions and model changes, in order, with the times Pi
// recorded — and what it used — tokens, cost and context. Read-only, through the same gate and budget
// as the outcome scan (transcript.mjs): the proof taken before the prompt says where the request
// starts, the lineage and the prompt hash say which rows are its own, and the first assistant row
// without a tool call says where it ends. An event names its entry and says when it ran; no text,
// arguments, results or thinking is ever kept or returned. Token counts and cost are what Pi computed
// (its price table unless the provider billed), not an invoice.
import { closeSync, constants, fstatSync, openSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { MAX_SCAN, MAX_SCAN_MS, edge, entryGate, forwardLines, locate, modelOf, sha256, withSnapshot } from "./transcript.mjs";

const SOURCE = "pi-transcript";
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
/** An event ID as this module hands it out: `<entry id>` or `<entry id>#<block number>`. */
const EVENT_ID = /^[A-Za-z0-9#@._-]{1,80}$/;
/** Pi's models store on this machine is ~100 KiB; anything past 2 MiB is not read. */
const MAX_MODELS_STORE = 2 * 1024 * 1024;
const STOP_STATUS = { stop: "ok", toolUse: "ok", error: "error", aborted: "aborted", length: "limit" };
/** What the walk returns once the request's last assistant row (the first without a tool call) is read. */
const END = Symbol("end");
/** transcript.mjs's own refusals of a saved conversation that is not there or not one file with this identity. */
const NOT_SAVED = /^Saved Pi conversation/;

const iso = ms => Number.isFinite(ms) ? new Date(ms).toISOString() : null;
/** A time Pi recorded: epoch milliseconds (a number) or an ISO string; null when neither. */
const stamp = value => {
  const ms = typeof value === "number" ? value : typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(ms) ? ms : null;
};
const nonNegative = value => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
const clip = (value, max = 240) => typeof value === "string" && value ? value.slice(0, max) : null;
const isRecord = value => typeof value === "object" && value && !Array.isArray(value);

/** Where Pi keeps its models store: `<PI_CODING_AGENT_DIR or ~/.pi/agent>/models-store.json`
 *  (pi-coding-agent `config.js` `getAgentDir`). */
export function modelsStorePath(env = process.env) {
  const dir = env.PI_CODING_AGENT_DIR;
  const base = dir ? (dir.startsWith("~") ? join(homedir(), dir.slice(1)) : dir) : join(homedir(), ".pi", "agent");
  return join(base, "models-store.json");
}

/** `contextWindow` of `provider/model` as Pi's models store lists it: `{ "<provider>": { models: [{ id,
 *  contextWindow, … }] } }`. Null when there is no file to read, it is over 2 MiB, malformed, or names
 *  no such provider and model. Read only, never written. */
export function contextLimit(file, model) {
  if (!file || typeof model !== "string") return null;
  const slash = model.indexOf("/");
  if (slash <= 0 || slash === model.length - 1) return null;
  let fd;
  try {
    fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > MAX_MODELS_STORE) return null;
    const store = JSON.parse(readFileSync(fd, "utf8"));
    const models = isRecord(store) ? store[model.slice(0, slash)] : null;
    const list = isRecord(models) ? models.models : null;
    if (!Array.isArray(list)) return null;
    const found = list.find(item => isRecord(item) && item.id === model.slice(slash + 1));
    return Number.isSafeInteger(found?.contextWindow) && found.contextWindow > 0 ? found.contextWindow : null;
  } catch { return null; }
  finally { if (fd !== undefined) closeSync(fd); }
}

/** One pass over the request's rows (the walk stops at its end, or the budget, or the file's end). Only
 *  numbers, times, entry ids and tool names are kept. */
function collect(fd, stat, offset, proof, budget, ref, file) {
  const gate = entryGate(proof);
  const events = [];
  const turns = [];
  const calls = new Map();
  let toolCalls = 0, toolErrors = 0, compactions = 0, startedAt = null, endedAt = null, ended = false;
  const detailRef = entry => `${file}#${entry.id}`;
  const event = (entry, fields) => ({ eventId: entry.id, request: ref, ...fields, parentEventId: entry.parentId ?? null, detailRef: detailRef(entry) });
  // Pi's `message.timestamp` is when a message started (the user's submission, the assistant's
  // generation, a tool result's write); the row's `timestamp` is when the entry was written.
  const messageAt = entry => stamp(entry.message?.timestamp);
  const writtenAt = entry => stamp(entry.timestamp);
  const span = (startMs, endMs, said) => nonNegative(said) ?? (startMs !== null && endMs !== null ? Math.max(0, endMs - startMs) : null);
  const visit = line => {
    const verdict = gate.admit(line);
    if (typeof verdict === "string") return { reason: verdict };
    const { role, row: entry } = verdict;
    const msg = entry.message;
    if (role === "system") return null;
    if (role === "bookkeeping") {
      // Bookkeeping between the proof and the prompt is not the request's.
      if (!gate.matched) return null;
      const at = iso(writtenAt(entry));
      const facts = { role: null, toolName: null, status: "ok", startAt: at, endAt: at, durationMs: null };
      if (entry.type === "compaction") {
        compactions++;
        events.push(event(entry, { kind: "compaction", ...facts, tokensBefore: nonNegative(entry.tokensBefore) }));
      } else if (entry.type === "model_change") {
        events.push(event(entry, { kind: "model_change", ...facts, model: typeof entry.provider === "string" && typeof entry.modelId === "string" ? `${entry.provider}/${entry.modelId}` : clip(entry.modelId) }));
      } else if (entry.type === "thinking_level_change") events.push(event(entry, { kind: "thinking_change", ...facts, thinking: clip(entry.thinkingLevel) }));
      return null;
    }
    if (role === "user") {
      const start = iso(messageAt(entry)), end = iso(writtenAt(entry)) ?? start;
      startedAt = start ?? end;
      events.push(event(entry, { kind: "message", role: "user", toolName: null, status: "ok", startAt: start ?? end, endAt: end, durationMs: span(messageAt(entry), writtenAt(entry), null) }));
      return null;
    }
    if (role === "toolResult") {
      const call = calls.get(msg.toolCallId);
      if (!call) return null;
      const endMs = messageAt(entry) ?? writtenAt(entry);
      if (msg.isError === true) toolErrors++;
      const startMs = stamp(call.startAt);
      Object.assign(call, { status: msg.isError === true ? "error" : "ok", endAt: iso(endMs), durationMs: span(startMs, endMs, msg.durationMs) });
      return null;
    }
    // An assistant row: one message event, one tool event per call block; the first row without a
    // call block ends the request whatever its stop reason (a reply, an error, an interruption).
    const startMs = messageAt(entry), endMs = writtenAt(entry);
    const start = iso(startMs), end = iso(endMs) ?? start;
    const model = modelOf(msg);
    turns.push({ usage: isRecord(msg.usage) ? msg.usage : null, model: model?.model ?? null, thinking: clip(msg.thinkingLevel, 40) });
    events.push(event(entry, { kind: "message", role: "assistant", toolName: null, status: STOP_STATUS[msg.stopReason] ?? "unknown", startAt: start ?? end, endAt: end, durationMs: span(startMs, endMs, msg.durationMs) }));
    let called = false;
    (Array.isArray(msg.content) ? msg.content : []).forEach((block, index) => {
      if (block?.type !== "toolCall") return;
      called = true;
      toolCalls++;
      // A call starts when its assistant row was written; it ends when its result is written.
      const tool = { eventId: `${entry.id}#${index}`, request: ref, kind: "tool", role: "toolResult", toolName: clip(block.name), status: "running", startAt: end ?? start, endAt: null, durationMs: null, parentEventId: entry.id, detailRef: detailRef(entry) };
      calls.set(block.id, tool);
      events.push(tool);
    });
    endedAt = end ?? start;
    if (!called) { ended = true; return END; }
    return null;
  };
  const walk = forwardLines(fd, stat, offset, budget, visit);
  const reason = walk.stop && typeof walk.stop === "object" ? walk.stop.reason ?? null : null;
  return { reason, events, turns, walk, ended, startedAt, endedAt, toolCalls, toolErrors, compactions };
}

/** RunUsage over the request's assistant rows. A turn Pi wrote without `usage` makes `turnsWithoutUsage`
 *  count it and every token total `null`; a column any turn lacks is `null` on its own. `cost` is Pi's
 *  arithmetic on its price table (`totalFromProvider: false`), the provider's own figure when it gave
 *  one, or `mixed` when both appear — never a bill. */
function usageOf(read, ref, modelsStore, complete) {
  const turns = read.turns;
  const last = turns.at(-1) ?? null;
  const core = ["input", "output", "cacheRead", "cacheWrite", "totalTokens"];
  const hasUsage = turn => core.every(key => nonNegative(turn.usage?.[key]) !== null);
  const turnsWithoutUsage = turns.filter(turn => !hasUsage(turn)).length;
  // No turn read yet (the request is in flight): nothing was measured, so no total is stated.
  const column = key => !turns.length || turnsWithoutUsage || turns.some(turn => nonNegative(turn.usage?.[key]) === null) ? null : turns.reduce((total, turn) => total + turn.usage[key], 0);
  const costs = turns.map(turn => turn.usage && nonNegative(turn.usage.cost?.total) !== null ? turn.usage.cost : null);
  const flags = costs.map(cost => cost ? cost.totalFromProvider === true : null);
  const basis = !flags.length || flags.some(flag => flag === null) ? null : flags.every(flag => flag === false) ? "pi-price-table" : flags.every(flag => flag === true) ? "provider" : "mixed";
  const lastUsage = last && hasUsage(last) ? last.usage : null;
  return {
    v: 1, request: ref, source: SOURCE, observedAt: new Date().toISOString(), complete,
    model: last?.model ?? null, thinking: last?.thinking ?? null,
    turns: turns.length, turnsWithoutUsage,
    inputTokens: column("input"), outputTokens: column("output"), cacheReadTokens: column("cacheRead"), cacheWriteTokens: column("cacheWrite"),
    reasoningTokens: column("reasoning"), totalTokens: column("totalTokens"),
    cost: basis ? { total: costs.reduce((total, cost) => total + cost.total, 0), currency: null, basis, fromProvider: basis === "provider" } : null,
    // The size of the last turn's prompt, as Pi's compaction decision sees it.
    contextUsed: lastUsage ? lastUsage.input + lastUsage.cacheRead + lastUsage.cacheWrite : null,
    contextLimit: contextLimit(modelsStore, last?.model),
    toolCalls: read.toolCalls, toolErrors: read.toolErrors, compactions: read.compactions,
    startedAt: read.startedAt, endedAt: read.endedAt,
  };
}

/** The trace of one request: `usage` (RunUsage) and one page of its events (oldest first), or a `reason`
 *  why nothing could be read — `no_proof` (sent before proofs were kept), `no_file` (no saved
 *  conversation, or not the one the proof names), `busy` (Pi was writing during the read: read again),
 *  or the gate's own refusal (`lineage`, `prompt`, `structure`, `entry_type`, `tool_result`; also a
 *  proof whose bytes are gone). `cursor` is the last event ID of the page before; one not in this
 *  request's timeline throws `Unknown cursor`, so the client reads again from the start. `truncated`
 *  says the budget (64 MiB / 2 s, as the outcome scan's) ended the read; `inFlight` says the request
 *  has not ended yet or its last line is still being written. */
export function traceRequest(state, id, proof, { cursor, limit = DEFAULT_LIMIT, limits, modelsStore, request } = {}) {
  const ref = { workflowId: clip(request?.workflowId, 64), workerId: id, requestId: clip(request?.requestId, 64) };
  const head = { request: ref, source: SOURCE };
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) throw new Error(`limit must be a whole number from 1 to ${MAX_LIMIT}`);
  if (cursor !== undefined && (typeof cursor !== "string" || !EVENT_ID.test(cursor))) throw new Error("cursor must be an event ID (<entry id> or <entry id>#<block number>), as `next` gave it");
  const refused = reason => ({ ...head, usage: null, page: { ...head, events: [], next: null, truncated: false, inFlight: false }, reason });
  if (!proof) return refused("no_proof");
  let path;
  try { path = locate(state, id); }
  catch (error) { if (NOT_SAVED.test(error?.message ?? "")) return refused("no_file"); throw error; }
  if (!path || (proof.file && proof.file !== basename(path))) return refused("no_file");
  const budget = { bytes: limits?.maxScan ?? MAX_SCAN, ms: limits?.maxMs ?? MAX_SCAN_MS };
  const file = basename(path);
  let read;
  try {
    read = withSnapshot(path, id, (fd, stat, afterHeader) => {
      // The bytes the proof was taken at are gone (rewritten, or another file with the same name): it leads nowhere.
      if (proof.offset && (stat.dev !== proof.dev || stat.ino !== proof.ino || stat.size < proof.offset || sha256(edge(fd, proof.offset)) !== proof.edge)) return { reason: "lineage" };
      const offset = proof.offset || afterHeader;
      if (stat.size <= offset) return { reason: null, events: [], turns: [], walk: { complete: true, exhausted: null }, ended: false, startedAt: null, endedAt: null, toolCalls: 0, toolErrors: 0, compactions: 0 };
      return collect(fd, stat, offset, proof, budget, ref, file);
    });
  } catch (error) {
    if (error?.transient === true) return refused("busy");
    // No unique regular file with this session's identity is no file to read; anything else is a fault worth seeing.
    if (NOT_SAVED.test(error?.message ?? "")) return refused("no_file");
    throw error;
  }
  if (read.reason) return refused(read.reason);
  const truncated = read.walk.exhausted !== null;
  const inFlight = !read.ended || !read.walk.complete;
  const usage = usageOf(read, ref, modelsStore === undefined ? modelsStorePath() : modelsStore, read.ended && !truncated);
  const all = read.events;
  let from = 0;
  if (cursor !== undefined) {
    from = all.findIndex(item => item.eventId === cursor);
    if (from < 0) throw new Error(`Unknown cursor ${cursor}: no such event in this request's timeline (the request or the file changed); read again from the start`);
    from++;
  }
  const events = all.slice(from, from + limit);
  return { ...head, usage, page: { ...head, events, next: from + limit < all.length ? events.at(-1).eventId : null, truncated, inFlight }, reason: null };
}
