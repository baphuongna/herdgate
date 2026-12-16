// The trace of one request from a worker's saved Pi conversation (plugin/agents/server/run-trace.mjs, O.7 §3),
// on Pi JSONL v3 fixtures only: the same gate and budget as the outcome scan decide which rows are the
// request's; events carry times, ids and tool names and never text, arguments, results or thinking; the
// usage is Pi's own arithmetic, read back, not recomputed from a price list.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { beforePrompt, sessionDir } from "../plugin/agents/server/transcript.mjs";
import { contextLimit, modelsStorePath, traceRequest, type RunEvent, type RunTrace } from "../plugin/agents/server/run-trace.mjs";

const T0 = Date.parse("2026-01-01T00:00:00.000Z");
const iso = (ms: number) => new Date(ms).toISOString();
const jsonl = (rows: object[]) => rows.map(row => JSON.stringify(row)).join("\n") + "\n";
type Row = Record<string, unknown>;

function session(t: TestContext) {
  const state = mkdtempSync(join(tmpdir(), "hg-agents-trace-"));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  return {
    state,
    /** A fresh saved conversation with its header, and the proof taken before anything was appended. */
    open(prompt = PROMPT) {
      const id = randomUUID();
      const file = join(sessionDir(state, id), `2026-01-01T00-00-00_${id}.jsonl`);
      mkdirSync(sessionDir(state, id), { recursive: true });
      writeFileSync(file, JSON.stringify({ type: "session", version: 3, id, timestamp: iso(T0 - 1000), cwd: "/repo" }) + "\n");
      const proof = beforePrompt(state, id, prompt);
      assert.ok(proof, "the proof of an empty conversation is captured");
      return { id, file, proof };
    },
  };
}

const PROMPT = "Read only. What is 2+2?";
// Entries of one branch, each the child of the one before it.
function chain(rows: Row[], firstParent: string | null = null): Row[] {
  let parent = firstParent;
  return rows.map(row => { const entry = { ...row, parentId: parent }; parent = row["id"] as string; return entry; });
}
const user = (id: string, text = PROMPT, at = T0): Row => ({ type: "message", id, timestamp: iso(at + 12), message: { role: "user", content: text, timestamp: at } });
type Turn = { at: number; durationMs?: number; stopReason?: string; blocks?: object[]; usage?: object | null; model?: string; provider?: string; thinkingLevel?: string };
// As Pi writes an assistant row: `message.timestamp` is when generation started, the row's when it was written.
const turn = (id: string, { at, durationMs = 1000, stopReason = "toolUse", blocks = [], usage = usageOf(1, 1, 0, 0, 0, 0.0001), model = "glm-5.4", provider = "zai", thinkingLevel = "max" }: Turn): Row =>
  ({ type: "message", id, timestamp: iso(at + durationMs), message: { role: "assistant", content: blocks, api: "openai-completions", provider, model, usage, stopReason, timestamp: at, durationMs, thinkingLevel } });
const usageOf = (input: number, output: number, cacheRead: number, cacheWrite: number, reasoning: number, total: number, totalFromProvider = false) =>
  ({ input, output, cacheRead, cacheWrite, reasoning, totalTokens: input + output + cacheRead + cacheWrite, cost: { input: 0.01, output: 0.001, cacheRead: 0.001, cacheWrite: 0, total, totalFromProvider } });
const call = (callId: string, name = "bash") => ({ type: "toolCall", id: callId, name, arguments: { command: "SECRET ARGUMENT" } });
const thinking = () => ({ type: "thinking", thinking: "SECRET THINKING" });
const text = (value: string) => ({ type: "text", text: value });
const result = (id: string, callId: string, { at, durationMs = 100, isError = false, name = "bash" } = {} as { at: number; durationMs?: number; isError?: boolean; name?: string }): Row =>
  ({ type: "message", id, timestamp: iso(at), message: { role: "toolResult", toolCallId: callId, toolName: name, content: [{ type: "text", text: "SECRET RESULT" }], isError, durationMs, timestamp: at } });
const compaction = (id: string, tokensBefore: number, at: number): Row => ({ type: "compaction", id, timestamp: iso(at), summary: "SECRET SUMMARY", firstKeptEntryId: "u1", tokensBefore });
const modelChange = (id: string, at: number, provider = "zai", modelId = "glm-5.4"): Row => ({ type: "model_change", id, timestamp: iso(at), provider, modelId });
const thinkingChange = (id: string, at: number, thinkingLevel = "high"): Row => ({ type: "thinking_level_change", id, timestamp: iso(at), thinkingLevel });

const REF = { workflowId: "wf-1", requestId: "rq-1" };
const ids = (trace: RunTrace) => trace.page.events.map(e => e.eventId);

/** Request 1: three turns around two tool calls (one in error), ending on a text reply; then bookkeeping, then request 2. */
function twoRequests(t: TestContext) {
  const s = session(t);
  const first = s.open("first prompt");
  const rows1 = chain([
    user("u1", "first prompt"),
    turn("a1", { at: T0 + 1000, durationMs: 2000, blocks: [thinking(), call("c1", "bash")], usage: usageOf(1000, 50, 200, 0, 10, 0.02) }),
    result("t1", "c1", { at: T0 + 3100, durationMs: 100 }),
    turn("a2", { at: T0 + 3200, durationMs: 1500, blocks: [call("c2", "read")], usage: usageOf(1100, 60, 300, 0, 20, 0.03) }),
    result("t2", "c2", { at: T0 + 4800, durationMs: 100, isError: true, name: "read" }),
    turn("a3", { at: T0 + 4900, durationMs: 800, stopReason: "stop", blocks: [text("SECRET ANSWER")], usage: usageOf(1200, 200, 400, 0, 5, 0.04) }),
  ]);
  // The proof of the second request is taken on the same conversation, once request 1 and the compaction are written.
  const secondProof = () => beforePrompt(s.state, first.id, "second prompt");
  const rows2 = chain([compaction("c9", 99_000, T0 + 6000)], "a3");
  const rows3 = chain([user("u2", "second prompt", T0 + 7000), turn("a4", { at: T0 + 7012, durationMs: 500, stopReason: "stop", blocks: [text("SECOND ANSWER")], usage: usageOf(500, 10, 0, 0, 0, 0.005) })], "c9");
  let second: ReturnType<typeof beforePrompt> = null;
  return { ...s, first, get second() { return second; }, write: () => { appendFileSync(first.file, jsonl([...rows1, ...rows2])); second = secondProof(); appendFileSync(first.file, jsonl(rows3)); } };
}

test("two requests in one file are traced apart: each from its own proof, and rows after a request's reply are not its own", t => {
  const s = twoRequests(t);
  s.write();
  const one = traceRequest(s.state, s.first.id, s.first.proof, { request: REF, modelsStore: null });
  assert.equal(one.reason, null);
  assert.deepEqual(ids(one), ["u1", "a1", "a1#1", "a2", "a2#0", "a3"], "the prompt, each turn, each call block by its index in the row; the compaction after the reply and request 2 are not in it");
  assert.equal(one.page.inFlight, false, "the first assistant row without a tool call ended the request");
  assert.equal(one.page.truncated, false);
  assert.equal(one.usage?.complete, true);
  assert.equal(one.usage?.compactions, 0, "a compaction after the reply belongs to no request");
  const two = traceRequest(s.state, s.first.id, s.second, { request: REF });
  assert.equal(two.reason, null);
  assert.deepEqual(ids(two), ["u2", "a4"], "request 2 starts at its own prompt; the compaction before the prompt is not its event");
  assert.equal(two.usage?.turns, 1);
  assert.equal(two.usage?.totalTokens, 510);
  assert.equal(two.page.inFlight, false);
  // Nothing of the content travelled.
  assert.doesNotMatch(JSON.stringify([one, two]), /SECRET|ANSWER|first prompt|second prompt|2\+2/);
});

test("events carry the times Pi recorded: a message from its generation start to its write, a tool call from its turn's write to its result", t => {
  const s = twoRequests(t);
  s.write();
  const { page: { events } } = traceRequest(s.state, s.first.id, s.first.proof, { request: REF });
  const by = Object.fromEntries(events.map(e => [e.eventId, e]));
  assert.deepEqual([by["u1"].kind, by["u1"].role, by["u1"].status, by["u1"].startAt, by["u1"].endAt, by["u1"].durationMs, by["u1"].parentEventId], ["message", "user", "ok", iso(T0), iso(T0 + 12), 12, null]);
  assert.deepEqual([by["a1"].role, by["a1"].status, by["a1"].startAt, by["a1"].endAt, by["a1"].durationMs, by["a1"].parentEventId], ["assistant", "ok", iso(T0 + 1000), iso(T0 + 3000), 2000, "u1"], "toolUse is a turn that went well");
  assert.deepEqual([by["a1#1"].kind, by["a1#1"].role, by["a1#1"].toolName, by["a1#1"].status, by["a1#1"].startAt, by["a1#1"].endAt, by["a1#1"].durationMs, by["a1#1"].parentEventId],
    ["tool", "toolResult", "bash", "ok", iso(T0 + 3000), iso(T0 + 3100), 100, "a1"], "the call starts when its turn was written and ends when its result was written");
  assert.deepEqual([by["a2#0"].toolName, by["a2#0"].status, by["a2#0"].startAt, by["a2#0"].endAt], ["read", "error", iso(T0 + 4700), iso(T0 + 4800)]);
  assert.deepEqual([by["a3"].status, by["a3"].startAt, by["a3"].endAt, by["a3"].durationMs, by["a3"].parentEventId], ["ok", iso(T0 + 4900), iso(T0 + 5700), 800, "t2"]);
  for (const e of events) {
    assert.equal(e.request.workerId, s.first.id);
    assert.equal(e.request.requestId, "rq-1");
    assert.match(e.detailRef, /^2026-01-01T00-00-00_[0-9a-f-]+\.jsonl#[a-z0-9]+$/);
  }
  assert.equal(by["a1#1"].detailRef, by["a1"].detailRef, "a call's entry is its turn's");
});

test("the usage is the sum over the request's turns, as Pi wrote them: tokens, cost basis, the last turn's context, tool counts, start and end", t => {
  const s = twoRequests(t);
  s.write();
  const { usage: u } = traceRequest(s.state, s.first.id, s.first.proof, { request: REF, modelsStore: null });
  assert.ok(u);
  assert.deepEqual([u.v, u.source, u.request, u.turns, u.turnsWithoutUsage, u.model, u.thinking, u.complete], [1, "pi-transcript", { ...REF, workerId: s.first.id }, 3, 0, "zai/glm-5.4", "max", true]);
  assert.deepEqual([u.inputTokens, u.outputTokens, u.cacheReadTokens, u.cacheWriteTokens, u.reasoningTokens, u.totalTokens], [3300, 310, 900, 0, 35, 4510]);
  assert.deepEqual(u.cost, { total: 0.09, currency: null, basis: "pi-price-table", fromProvider: false }, "Pi's price table: totalFromProvider was false on every turn");
  assert.equal(u.contextUsed, 1600, "the last turn's prompt: input + cacheRead + cacheWrite");
  assert.equal(u.contextLimit, null, "no models store to read: the limit is unknown, never Pi's 128000 default");
  assert.deepEqual([u.toolCalls, u.toolErrors, u.compactions], [2, 1, 0]);
  assert.deepEqual([u.startedAt, u.endedAt], [iso(T0), iso(T0 + 5700)], "the prompt's timestamp to the last turn's write");
  assert.match(u.observedAt, /^\d{4}-\d{2}-\d{2}T/);
});

test("a turn Pi wrote without usage makes every token total null and counts in turnsWithoutUsage; the cost needs a figure from every turn", t => {
  const s = session(t);
  const { id, file, proof } = s.open();
  appendFileSync(file, jsonl(chain([
    user("u1"), turn("a1", { at: T0 + 20, blocks: [call("c1")], usage: usageOf(10, 1, 0, 0, 0, 0.001) }), result("t1", "c1", { at: T0 + 1100 }),
    turn("a2", { at: T0 + 1200, stopReason: "stop", blocks: [text("x")], usage: null }),
  ])));
  const { usage: u, reason } = traceRequest(s.state, id, proof, { request: REF, modelsStore: null });
  assert.equal(reason, null);
  assert.deepEqual([u?.turns, u?.turnsWithoutUsage, u?.inputTokens, u?.outputTokens, u?.totalTokens, u?.reasoningTokens, u?.cost], [2, 1, null, null, null, null, null]);
  assert.equal(u?.contextUsed, null, "the last turn has no usage to size");
  assert.deepEqual([u?.toolCalls, u?.turns], [1, 2], "the counts do not need usage");
  // A column one turn lacks is null on its own; the others still add up.
  const partial = usageOf(10, 1, 0, 0, 0, 0.001);
  delete (partial as Partial<typeof partial>).reasoning;
  const s2 = session(t);
  const opened = s2.open();
  appendFileSync(opened.file, jsonl(chain([user("u1"), turn("a1", { at: T0 + 20, blocks: [call("c1")], usage: partial }), result("t1", "c1", { at: T0 + 1100 }), turn("a2", { at: T0 + 1200, stopReason: "stop", usage: usageOf(5, 1, 0, 0, 2, 0.001) })])));
  const both = traceRequest(s2.state, opened.id, opened.proof, { request: REF, modelsStore: null }).usage!;
  assert.deepEqual([both.turnsWithoutUsage, both.inputTokens, both.reasoningTokens], [0, 15, null]);
  // The cost basis follows totalFromProvider: the provider's figure on every turn, or mixed.
  const s3 = session(t);
  const opened3 = s3.open();
  appendFileSync(opened3.file, jsonl(chain([user("u1"), turn("a1", { at: T0 + 20, blocks: [call("c1")], usage: usageOf(10, 1, 0, 0, 0, 0.001, true) }), result("t1", "c1", { at: T0 + 1100 }), turn("a2", { at: T0 + 1200, stopReason: "stop", usage: usageOf(5, 1, 0, 0, 0, 0.002, true) })])));
  assert.deepEqual(traceRequest(s3.state, opened3.id, opened3.proof, { request: REF, modelsStore: null }).usage?.cost, { total: 0.003, currency: null, basis: "provider", fromProvider: true });
  const s4 = session(t);
  const opened4 = s4.open();
  appendFileSync(opened4.file, jsonl(chain([user("u1"), turn("a1", { at: T0 + 20, blocks: [call("c1")], usage: usageOf(10, 1, 0, 0, 0, 0.001, true) }), result("t1", "c1", { at: T0 + 1100 }), turn("a2", { at: T0 + 1200, stopReason: "stop", usage: usageOf(5, 1, 0, 0, 0, 0.002) })])));
  assert.deepEqual(traceRequest(s4.state, opened4.id, opened4.proof, { request: REF, modelsStore: null }).usage?.cost, { total: 0.003, currency: null, basis: "mixed", fromProvider: false });
});

test("a compaction, a model change and a thinking change inside the request are events of their kind, with the fact each carries and nothing of its text", t => {
  const s = session(t);
  const { id, file, proof } = s.open();
  appendFileSync(file, jsonl(chain([
    user("u1"), turn("a1", { at: T0 + 20, blocks: [call("c1")] }), result("t1", "c1", { at: T0 + 1200 }),
    compaction("k1", 123_456, T0 + 1300), modelChange("m1", T0 + 1400, "zai", "glm-5.4"), thinkingChange("h1", T0 + 1500, "high"),
    turn("a2", { at: T0 + 1600, stopReason: "stop", blocks: [text("SECRET ANSWER")] }),
  ])));
  const trace = traceRequest(s.state, id, proof, { request: REF });
  const [k, m, h] = trace.page.events.slice(3, 6);
  assert.deepEqual([k.kind, k.role, k.status, k.startAt, k.endAt, k.durationMs, k.tokensBefore, k.parentEventId], ["compaction", null, "ok", iso(T0 + 1300), iso(T0 + 1300), null, 123_456, "t1"]);
  assert.deepEqual([m.kind, m.model, m.startAt, m.parentEventId], ["model_change", "zai/glm-5.4", iso(T0 + 1400), "k1"]);
  assert.deepEqual([h.kind, h.thinking, h.startAt, h.parentEventId], ["thinking_change", "high", iso(T0 + 1500), "m1"]);
  assert.equal(trace.usage?.compactions, 1);
  assert.doesNotMatch(JSON.stringify(trace), /SECRET/);
});

test("the status of a turn follows its stop reason; any first turn without a tool call ends the request, an error included", t => {
  for (const [stopReason, status] of [["stop", "ok"], ["toolUse", "ok"], ["error", "error"], ["aborted", "aborted"], ["length", "limit"], ["mystery", "unknown"]] as const) {
    const s = session(t);
    const { id, file, proof } = s.open();
    appendFileSync(file, jsonl(chain([user("u1"), turn("a1", { at: T0 + 20, stopReason, blocks: stopReason === "error" ? [] : [text("x")], usage: usageOf(1, 1, 0, 0, 0, 0) })])));
    const trace = traceRequest(s.state, id, proof, { request: REF });
    assert.deepEqual([trace.reason, ids(trace), trace.page.inFlight, trace.page.events[1]!.status], [null, ["u1", "a1"], false, status], String(stopReason));
  }
});

test("a request still being written is in flight: a call without its result stays running, a torn last line is left out until it is whole", t => {
  const s = session(t);
  const { id, file, proof } = s.open();
  appendFileSync(file, jsonl(chain([user("u1"), turn("a1", { at: T0 + 20, blocks: [call("c1", "bash")] })])));
  const opts = { request: REF, modelsStore: null };
  const running = traceRequest(s.state, id, proof, opts);
  assert.deepEqual([running.reason, running.page.inFlight, running.usage?.complete, ids(running)], [null, true, false, ["u1", "a1", "a1#0"]]);
  assert.deepEqual([running.page.events[2]!.status, running.page.events[2]!.endAt, running.page.events[2]!.durationMs, running.page.events[2]!.toolName], ["running", null, null, "bash"]);
  assert.equal(running.usage?.endedAt, iso(T0 + 1020), "the last turn written so far");
  // The result arrives in two writes: the torn half is not an event yet.
  const whole = JSON.stringify({ ...result("t1", "c1", { at: T0 + 1100 }), parentId: "a1" }) + "\n";
  appendFileSync(file, whole.slice(0, 40));
  const torn = traceRequest(s.state, id, proof, opts);
  assert.deepEqual([torn.page.inFlight, ids(torn), torn.page.events[2]!.status], [true, ["u1", "a1", "a1#0"], "running"]);
  appendFileSync(file, whole.slice(40));
  const done = traceRequest(s.state, id, proof, opts);
  assert.deepEqual([done.page.events[2]!.status, done.page.events[2]!.endAt, done.page.events[2]!.durationMs], ["ok", iso(T0 + 1100), 100]);
  assert.equal(done.page.inFlight, true, "still no turn without a call: the request goes on");
});

test("the budget of the outcome scan bounds the read: past it the page is truncated and the usage incomplete, never whole", t => {
  const s = twoRequests(t);
  s.write();
  const whole = traceRequest(s.state, s.first.id, s.first.proof, { request: REF, limits: { maxScan: 1_000_000 } });
  assert.equal(whole.page.truncated, false);
  const cut = traceRequest(s.state, s.first.id, s.first.proof, { request: REF, limits: { maxScan: 64 } });
  assert.deepEqual([cut.reason, cut.page.truncated, cut.page.inFlight, cut.page.events, cut.usage?.turns, cut.usage?.complete, cut.usage?.totalTokens, cut.usage?.cost], [null, true, true, [], 0, false, null, null], "nothing read: no total is stated");
  const timed = traceRequest(s.state, s.first.id, s.first.proof, { request: REF, limits: { maxMs: -1 } });
  assert.equal(timed.page.truncated, true);
});

test("a branch the gate refuses gives the scan's own reason, no usage and no events", t => {
  const cases: Array<[string, (file: string) => void, string]> = [
    ["a row whose parent is not the row before it", file => appendFileSync(file, jsonl([...chain([user("u1")]), { ...turn("a1", { at: T0 + 20, stopReason: "stop" }), parentId: "nowhere" }])), "lineage"],
    ["a prompt that is not the one the proof hashed", file => appendFileSync(file, jsonl(chain([user("u1", "another prompt entirely"), turn("a1", { at: T0 + 20, stopReason: "stop" })]))), "prompt"],
    ["a line that is not JSON", file => appendFileSync(file, "{not json\n" + jsonl(chain([user("u1")]))), "structure"],
    ["a row of a type Pi does not write", file => appendFileSync(file, jsonl(chain([user("u1"), { type: "mystery", id: "x1" }]))), "entry_type"],
    ["a tool result no call asked for", file => appendFileSync(file, jsonl(chain([user("u1"), result("t1", "c9", { at: T0 + 50 })]))), "tool_result"],
    ["an id written twice", file => appendFileSync(file, jsonl([...chain([user("u1")]), { ...user("u2"), parentId: "u1", id: "u1" }])), "lineage"],
  ];
  for (const [name, write, reason] of cases) {
    const s = session(t);
    const { id, file, proof } = s.open();
    write(file);
    const trace = traceRequest(s.state, id, proof, { request: REF });
    assert.deepEqual([trace.reason, trace.usage, trace.page.events, trace.page.inFlight], [reason, null, [], false], name);
  }
  // A bookkeeping row between the proof and the prompt is fine; an unknown row there is not the request's.
  const s = session(t);
  const { id, file, proof } = s.open();
  appendFileSync(file, jsonl([...chain([{ type: "label", id: "l1", label: "SECRET LABEL" }]), ...chain([user("u1"), turn("a1", { at: T0 + 20, stopReason: "stop" })], "l1")]));
  assert.deepEqual(ids(traceRequest(s.state, id, proof, { request: REF })), ["u1", "a1"]);
});

test("no proof, no file, a proof naming another file, and a proof whose bytes are gone each say why", t => {
  const s = session(t);
  const { id, file, proof } = s.open();
  assert.equal(traceRequest(s.state, id, null, { request: REF }).reason, "no_proof");
  assert.equal(traceRequest(s.state, id, undefined, { request: REF }).reason, "no_proof");
  assert.equal(traceRequest(s.state, id, { ...proof!, file: "other.jsonl" }, { request: REF }).reason, "no_file");
  assert.equal(traceRequest(s.state, randomUUID(), proof, { request: REF }).reason, "no_file", "a worker without a saved conversation");
  const empty = traceRequest(s.state, id, proof, { request: REF, modelsStore: null });
  assert.deepEqual([empty.reason, empty.page.inFlight, empty.page.events, empty.usage?.turns, empty.usage?.totalTokens, empty.usage?.cost, empty.usage?.complete], [null, true, [], 0, null, null, false], "a proof with nothing after it yet: an empty timeline, in flight");
  // The proof was taken, then an earlier row changed under the same length: its edge no longer matches.
  appendFileSync(file, jsonl(chain([user("u1"), turn("a1", { at: T0 + 20, stopReason: "stop" })])));
  const later = beforePrompt(s.state, id, "next");
  assert.ok(later);
  writeFileSync(file, readFileSync(file, "utf8").replace("glm-5.4", "glm-5.5"));
  assert.equal(traceRequest(s.state, id, later, { request: REF }).reason, "lineage");
  rmSync(sessionDir(s.state, id), { recursive: true, force: true });
  assert.equal(traceRequest(s.state, id, later, { request: REF }).reason, "no_file");
});

test("pages: oldest first, `limit` events (50 by default, 1 to 100), `next` is the last event of the page; a cursor returns what follows it", t => {
  const s = twoRequests(t);
  s.write();
  const opts = { request: REF, modelsStore: null };
  const all = traceRequest(s.state, s.first.id, s.first.proof, opts);
  assert.equal(all.page.next, null);
  const page = traceRequest(s.state, s.first.id, s.first.proof, { ...opts, limit: 4 });
  assert.deepEqual([ids(page), page.page.next, page.page.truncated, page.page.inFlight], [["u1", "a1", "a1#1", "a2"], "a2", false, false]);
  const { observedAt: _o, ...usage } = page.usage!, { observedAt: _o2, ...whole } = all.usage!;
  assert.deepEqual(usage, whole, "the usage is the request's whatever the page");
  const rest = traceRequest(s.state, s.first.id, s.first.proof, { ...opts, limit: 4, cursor: "a2" });
  assert.deepEqual([ids(rest), rest.page.next], [["a2#0", "a3"], null]);
  assert.equal(traceRequest(s.state, s.first.id, s.first.proof, { ...opts, limit: 1, cursor: "a3" }).page.events.length, 0, "a cursor at the end gives an empty page");
  assert.throws(() => traceRequest(s.state, s.first.id, s.first.proof, { ...opts, cursor: "a9" }), /Unknown cursor a9: no such event in this request's timeline .* read again from the start/);
  assert.throws(() => traceRequest(s.state, s.first.id, s.first.proof, { request: REF, cursor: "a2; rm -rf" }), /cursor must be an event ID/);
  assert.throws(() => traceRequest(s.state, s.first.id, s.first.proof, { request: REF, limit: 0 }), /limit must be a whole number from 1 to 100/);
  assert.throws(() => traceRequest(s.state, s.first.id, s.first.proof, { request: REF, limit: 101 }), /limit must be a whole number from 1 to 100/);
  assert.throws(() => traceRequest(s.state, s.first.id, s.first.proof, { request: REF, limit: 2.5 }), /limit must be/);
  assert.equal(traceRequest(s.state, s.first.id, s.first.proof, { ...opts, limit: 100 }).page.events.length, 6);
});

test("the context limit comes from Pi's models store by the last turn's provider and model; unreadable, malformed or absent gives null", t => {
  const dir = mkdtempSync(join(tmpdir(), "hg-agents-models-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const good = join(dir, "good.json"), other = join(dir, "other.json"), malformed = join(dir, "malformed.json"), big = join(dir, "big.json");
  writeFileSync(good, JSON.stringify({ zai: { models: [{ id: "glm-4.7", contextWindow: 202_752 }, { id: "glm-5.4", contextWindow: 1_000_000, cost: { input: 1.4 } }], lastModified: "x" }, minimax: { models: [{ id: "MiniMax-M3", contextWindow: 1_000_000 }] } }));
  writeFileSync(other, JSON.stringify({ zai: { models: [{ id: "glm-4.7", contextWindow: 202_752 }] } }));
  writeFileSync(malformed, "{not json");
  writeFileSync(big, " ".repeat(2 * 1024 * 1024 + 1));
  assert.equal(contextLimit(good, "zai/glm-5.4"), 1_000_000);
  assert.equal(contextLimit(good, "zai/glm-4.7"), 202_752);
  assert.equal(contextLimit(good, "minimax/MiniMax-M3"), 1_000_000);
  assert.equal(contextLimit(good, "zai/glm-6"), null);
  assert.equal(contextLimit(good, "nope/glm-5.4"), null);
  assert.equal(contextLimit(good, "glm-5.4"), null, "no provider named");
  assert.equal(contextLimit(other, "zai/glm-5.4"), null);
  for (const bad of [malformed, big, join(dir, "missing.json"), null, undefined]) assert.equal(contextLimit(bad, "zai/glm-5.4"), null, String(bad));
  assert.equal(contextLimit(good, null), null);
  assert.equal(modelsStorePath({ PI_CODING_AGENT_DIR: "/elsewhere" }), "/elsewhere/models-store.json");
  assert.equal(modelsStorePath({ PI_CODING_AGENT_DIR: "~/pi" }), join(process.env.HOME!, "pi", "models-store.json").replace(/\\/g, "/"));
  assert.equal(modelsStorePath({}), join(process.env.HOME!, ".pi", "agent", "models-store.json"));
  const s = twoRequests(t);
  s.write();
  assert.equal(traceRequest(s.state, s.first.id, s.first.proof, { request: REF, modelsStore: good }).usage?.contextLimit, 1_000_000);
  assert.equal(traceRequest(s.state, s.first.id, s.first.proof, { request: REF, modelsStore: other }).usage?.contextLimit, null);
  assert.equal(traceRequest(s.state, s.first.id, s.first.proof, { request: REF, modelsStore: null }).usage?.contextLimit, null);
});

test("rows Pi wrote without timestamps still make events; their times are null, never invented", t => {
  const s = session(t);
  const { id, file, proof } = s.open();
  appendFileSync(file, jsonl(chain([
    { type: "message", id: "u1", message: { role: "user", content: PROMPT } },
    { type: "message", id: "a1", message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text: "4" }] } },
  ])));
  const trace = traceRequest(s.state, id, proof, { request: REF });
  assert.deepEqual([trace.reason, ids(trace), trace.page.events[0]!.startAt, trace.page.events[0]!.endAt, trace.page.events[0]!.durationMs, trace.usage?.startedAt, trace.usage?.endedAt, trace.usage?.turnsWithoutUsage],
    [null, ["u1", "a1"], null, null, null, null, null, 1]);
});
