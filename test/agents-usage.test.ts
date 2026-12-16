// The usage across a worker's requests (plugin/agents/server/usage.mjs, learn-usage 05): the sum
// follows the one-request rule column by column (a column any request lacks is null, never zero;
// cost needs a figure from every request and one basis across them, else mixed), the context is the
// last request's, and a list over the reports directory plus the live request names what could not
// be read and why.
import type { RunUsage } from "../plugin/agents/server/run-trace.mjs";
import { test, type TestContext } from "node:test";
import { forgetReadings, sumUsage, usageList } from "../plugin/agents/server/usage.mjs";
import { randomUUID } from "node:crypto";
import type { UsageRow } from "../plugin/agents/server/usage.mjs";
import { writeFileSync, mkdtempSync, rmSync, mkdirSync, realpathSync } from "node:fs";
import { strict as assert } from "node:assert";

const T0 = Date.UTC(2026, 1, 3);
const TMP_ROOT = realpathSync.native(process.env.TMPDIR ?? "/tmp");
const removeDir = (dir: string): void => { rmSync(dir, { recursive: true, force: true }); };
const stampAt = (ms: number): string => new Date(ms).toISOString();
const TOKEN_COLUMNS = ["inputTokens", "outputTokens", "cacheReadTokens", "cacheWriteTokens", "reasoningTokens", "totalTokens"] as const;
const NO_TOKENS = Object.fromEntries(TOKEN_COLUMNS.map(column => [column, null]));
const WORKER = randomUUID();
const A = randomUUID();
const B = randomUUID();
const LIVE = randomUUID();

const reading = (over: Partial<RunUsage> = {}): RunUsage => ({
  v: 1, request: { workflowId: null, workerId: WORKER, requestId: null }, source: "pi-transcript", observedAt: stampAt(T0),
  complete: true, model: "zai/glm-5.4", thinking: "high", turns: 2, turnsWithoutUsage: 0,
  inputTokens: 1000, outputTokens: 50, cacheReadTokens: 200, cacheWriteTokens: 0, reasoningTokens: 0, totalTokens: 1250,
  cost: { total: 0.02, currency: null, basis: "pi-price-table", fromProvider: false },
  contextUsed: 1200, contextLimit: 200000, toolCalls: 1, toolErrors: 0, compactions: 0,
  startedAt: stampAt(T0), endedAt: stampAt(T0 + 3000), ...over,
});
const row = (requestId: string, usage: RunUsage | null, over: Partial<UsageRow> = {}): UsageRow => ({
  requestId, startedAt: stampAt(T0), endedAt: stampAt(T0 + 3000), usage, reason: usage === null ? "no_file" : null, ...over,
});

function fixture(t: TestContext) {
  forgetReadings();
  const dir = mkdtempSync(`${TMP_ROOT}/hg-agents-usage-`);
  t.after(() => { forgetReadings(); removeDir(dir); });
  return dir;
}
function report(dir: string, requestId: string, fields: object = {}) {
  mkdirSync(`${dir}/reports/${WORKER}`, { recursive: true });
  writeFileSync(`${dir}/reports/${WORKER}/${requestId}.json`, JSON.stringify({ v: 1, workerId: WORKER, requestId, startedAt: T0, phaseAt: T0 + 4000, phase: "settled", proof: null, ...fields }));
}

test("sumUsage adds the columns across requests, takes the context and the model from the last one, and keeps cost on one basis", () => {
  assert.equal(sumUsage([]), null, "no request on record: no sum at all");
  const one = reading();
  const two = reading({ turns: 4, inputTokens: 3000, outputTokens: 150, cacheReadTokens: 600, totalTokens: 3750, cost: { total: 0.06, currency: null, basis: "pi-price-table", fromProvider: false }, contextUsed: 4200, contextLimit: 400000, toolCalls: 3, model: "zai/glm-4.7", thinking: "low", startedAt: stampAt(T0 + 60_000), endedAt: stampAt(T0 + 65_000) });
  const sum = sumUsage([row(A, one), row(B, two, { startedAt: stampAt(T0 + 60_000), endedAt: stampAt(T0 + 65_000) })], { workflowId: "wf-1", workerId: WORKER });
  assert.ok(sum);
  assert.deepEqual([sum.turns, sum.inputTokens, sum.outputTokens, sum.cacheReadTokens, sum.totalTokens, sum.toolCalls, sum.complete], [6, 4000, 200, 800, 5000, 4, true]);
  assert.deepEqual(sum.cost, { total: 0.08, currency: null, basis: "pi-price-table", fromProvider: false });
  assert.deepEqual([sum.contextUsed, sum.contextLimit, sum.model, sum.thinking], [4200, 400000, "zai/glm-4.7", "low"], "the context is the last request's, never a total");
  assert.deepEqual([sum.startedAt, sum.endedAt], [stampAt(T0), stampAt(T0 + 65_000)]);
  assert.deepEqual(sum.request, { workflowId: "wf-1", workerId: WORKER, requestId: null });
  assert.equal(sum.source, "pi-transcript");
});

test("a column any request lacks is null, never zero; one request without a usage row makes every column null and the sum incomplete", () => {
  const sparse = reading({ turnsWithoutUsage: 1, ...NO_TOKENS, cost: null, contextUsed: null });
  const sum = sumUsage([row(A, reading()), row(B, sparse)]);
  assert.ok(sum);
  assert.deepEqual([sum.inputTokens, sum.outputTokens, sum.cacheReadTokens, sum.cacheWriteTokens, sum.reasoningTokens, sum.totalTokens, sum.cost], [null, null, null, null, null, null, null], "a missing column is unknown, never zero");
  assert.equal(sum.turns, 4, "the turns Pi wrote are still counted");
  assert.equal(sum.complete, true, "the reading itself was complete");
  const blank = sumUsage([row(A, reading()), row(B, null, { reason: "no_file" })]);
  assert.ok(blank);
  assert.equal(blank.turns, null);
  assert.equal(blank.complete, false);
  assert.equal(blank.contextUsed, null);
  assert.equal(blank.model, null);
});

test("mixed cost bases are named mixed, a provider figure alone is named provider, and complete needs every reading complete", () => {
  const provider = reading({ cost: { total: 0.03, currency: null, basis: "provider", fromProvider: true } });
  const mixed = sumUsage([row(A, reading()), row(B, provider)]);
  assert.deepEqual(mixed?.cost, { total: 0.05, currency: null, basis: "mixed", fromProvider: false });
  const both = sumUsage([row(A, provider), row(B, reading({ cost: { total: 0.01, currency: null, basis: "provider", fromProvider: true } }))]);
  assert.deepEqual(both?.cost, { total: 0.04, currency: null, basis: "provider", fromProvider: true });
  assert.equal(sumUsage([row(A, provider)])?.cost?.basis, "provider");
  assert.equal(sumUsage([row(A, reading()), row(B, reading({ complete: false }))])?.complete, false, "complete only when every request's read was complete");
});

test("usageList enumerates the reports directory and the live request, names what could not be read, and caches an ended request's complete reading", t => {
  const dir = fixture(t);
  const C = randomUUID();
  report(dir, A, { startedAt: T0, phaseAt: T0 + 4000, phase: "settled" });
  report(dir, B, { startedAt: T0 + 60_000, phaseAt: T0 + 64_000, phase: "unverified" });
  writeFileSync(`${dir}/reports/${WORKER}/${C}.json`, "{ not json");
  const live = { id: LIVE, startedAt: T0 + 120_000, at: T0 + 120_000, phase: "sent", proof: { prompt: "live" } };
  const worker = { id: WORKER, workflowId: "wf-1", request: live };
  const calls: string[] = [];
  const read = (requestId: string) => {
    calls.push(requestId);
    if (requestId === A) return { usage: reading({ request: { workflowId: "wf-1", workerId: WORKER, requestId: A }, startedAt: stampAt(T0), endedAt: stampAt(T0 + 4000) }), reason: null };
    if (requestId === B) return { usage: null, reason: "no_file" };
    return { usage: reading({ request: { workflowId: "wf-1", workerId: WORKER, requestId: LIVE }, complete: false, startedAt: stampAt(T0 + 120_000), endedAt: stampAt(T0 + 125_000) }), reason: null };
  };
  const list = usageList({ state: dir, worker, read });
  assert.equal(list.workerId, WORKER);
  assert.deepEqual(list.requests.map(r => [r.requestId, r.reason]), [[A, null], [B, "no_file"], [LIVE, "incomplete"], [C, "no_report"]], "oldest first; the live request is a row when the worker has one, and a report that could not be read is one with no_report");
  assert.deepEqual(list.requests.map(r => r.endedAt), [stampAt(T0 + 4000), stampAt(T0 + 64_000), null, null]);
  assert.deepEqual(list.requests[2].startedAt, stampAt(T0 + 120_000));
  assert.deepEqual(list.partial, { requests: 2, reason: "no_file, no_report" }, "only the rows nothing was read from are partial; the live request's incomplete read is not");
  assert.equal(list.sum.complete, false, "an incomplete row still makes the sum incomplete");
  assert.equal(list.sum?.complete, false);
  assert.equal(list.sum?.turns, null, "one row without a usage makes every summed column unknown");
  assert.equal(list.sum?.cost, null);
  assert.deepEqual(calls, [A, B, LIVE], "the unreadable report is never handed to read");
  const again = usageList({ state: dir, worker, read });
  assert.deepEqual(calls, [A, B, LIVE, B, LIVE], "an ended request's complete reading is read once; an incomplete or failed one is read again");
  assert.deepEqual(again.requests.map(r => r.usage?.turns), list.requests.map(r => r.usage?.turns));
});

test("a worker with no live request has only the ended ones on record; an empty worker has no sum; a read that throws is unreadable", t => {
  const dir = fixture(t);
  report(dir, A);
  const none = usageList({ state: dir, worker: { id: WORKER, workflowId: null, request: null }, read: () => ({ usage: null, reason: "no_file" }) });
  assert.deepEqual(none.requests.map(r => r.requestId), [A]);
  assert.deepEqual(none.partial, { requests: 1, reason: "no_file" });
  const empty = usageList({ state: dir, worker: { id: randomUUID(), workflowId: null, request: null }, read: () => ({ usage: null, reason: "nope" }) });
  assert.deepEqual([empty.requests, empty.sum, empty.partial], [[], null, null]);
  const threw = usageList({ state: dir, worker: { id: WORKER, workflowId: null, request: null }, read: () => { throw new Error("boom"); } });
  assert.deepEqual([threw.requests[0].usage, threw.requests[0].reason, threw.partial], [null, "unreadable", { requests: 1, reason: "unreadable" }]);
});
