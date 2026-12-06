// The handoff edges of a worker (plugin/agents/server/handoffs.mjs, O.7 §4), on hand-made records only:
// every edge comes from a field the plugin already writes, no time is invented, and the same record gives
// the same array. The records here copy the shapes `reportRecord` and the registry keep.
import assert from "node:assert/strict";
import test from "node:test";
import { handoffLine, handoffsOf, type HandoffEvent } from "../plugin/agents/server/handoffs.mjs";

const T0 = Date.parse("2026-12-06T01:00:00.000Z");
const ms = (n: number) => T0 + n;
const iso = (n: number) => new Date(T0 + n).toISOString();
const WORKER = "e89bf7e3-f6f4-49b3-a3e4-d8a37c222710";
const REQUEST = "3711595e-c865-431a-94aa-e63acde63758";
const REQUEST2 = "4e691948-0000-4000-8000-000000000002";
const OTHER = "cea23b70-9ea5-47fc-a5a5-f80c6fe34df3";

function worker(extra: object = {}) {
  return { id: WORKER, workflowId: "5b7d1b5c-0000-4000-8000-000000000005", mode: "advisor", role: "advisor", status: "idle", createdAt: ms(0),
    parent: { paneId: "w1:p1", terminalId: "term_parent", workspaceId: "w1", tabId: "w1:t1" }, log: [], ...extra };
}
/** A request as `reportRecord` writes it (and as the current request's report is built). */
function report(extra: object = {}) {
  return { v: 1, workflowId: "5b7d1b5c-0000-4000-8000-000000000005", workerId: WORKER, requestId: REQUEST, startedAt: ms(1000), phaseAt: ms(20_000), phase: "settled",
    result: { status: "reply", reply: "SECRET REPLY" }, delivery: { phase: "accepted" }, brief: "SECRET BRIEF", ...extra };
}
const phases = (edges: HandoffEvent[]) => edges.map(e => e.phase);
const clock = (at: number) => new Date(at).toISOString();

test("a spawn, one request answered and accepted, and a close by auto-retire: dispatched → replied → accepted → closed, parent → worker → parent", () => {
  const edges = handoffsOf({ worker: worker({ request: { id: REQUEST, delivery: { session: {}, phase: "accepted", acceptedAt: ms(30_000) } } }),
    requests: [{ report: report({ retirement: { phase: "closed", by: "auto", reason: "pane_gone", at: ms(60_000) } }), current: true }] });
  assert.deepEqual(phases(edges), ["dispatched", "replied", "accepted", "closed"]);
  assert.deepEqual(edges[0], { eventId: `dispatched:${iso(1000)}:${REQUEST}`, workflowId: "5b7d1b5c-0000-4000-8000-000000000005", workerId: WORKER, requestId: REQUEST, fromId: "parent:term_parent", toId: `worker:${WORKER}`, phase: "dispatched", at: iso(1000), origin: "cli" });
  assert.deepEqual([edges[1].phase, edges[1].at, edges[1].fromId, edges[1].toId, edges[1].origin, edges[1].outcome, edges[1].eventId],
    ["replied", iso(20_000), `worker:${WORKER}`, "parent:term_parent", "plugin", "reply", `replied:${iso(20_000)}:${REQUEST}`], "the answer's edge is dated by the end of the request's last phase");
  assert.deepEqual([edges[2].at, edges[2].origin, edges[2].eventId], [iso(30_000), "plugin", `accepted:${iso(30_000)}:${REQUEST}`], "the acceptance is dated by the record's acceptedAt");
  assert.deepEqual([edges[3].at, edges[3].origin, edges[3].reason, edges[3].requestId], [iso(60_000), "auto", "pane_gone", REQUEST], "the retirement sits on the request it closed after");
  assert.doesNotMatch(JSON.stringify(edges), /SECRET|brief|reply":|session/, "ids, phases, times and codes only");
});

test("a historical request keeps only its delivery phase: accepted without a time; its reply and dispatch are dated by the report", () => {
  const edges = handoffsOf({ worker: worker(), requests: [{ report: report({ phase: "response_observed", phaseAt: ms(25_000) }), current: false }] });
  assert.deepEqual(phases(edges), ["dispatched", "replied", "accepted"]);
  assert.deepEqual([edges[1].at, edges[2].at, edges[2].eventId], [iso(25_000), null, `accepted:-:${REQUEST}`], "no acceptedAt on file: the edge has no time, and says so");
  assert.equal(edges.indexOf(edges.find(e => e.at === null)!), 2, "an edge without a time sorts after the dated ones");
});

test("a result queued for a parent conversation that is gone waits: delivery_waiting carries the waiting the worker is shown with, only for the current request", () => {
  const current = worker({ request: { id: REQUEST, delivery: { session: {}, phase: "pending", outcome: "reply", result: { status: "reply" } } } });
  const waiting = handoffsOf({ worker: current, requests: [{ report: report({ delivery: undefined, phaseAt: ms(20_000) }), current: true }], liveWaiting: "parent_gone" });
  assert.deepEqual(phases(waiting), ["dispatched", "replied", "delivery_waiting"]);
  assert.deepEqual([waiting[2].at, waiting[2].waiting, waiting[2].eventId, waiting[2].origin], [null, "parent_gone", `delivery_waiting:-:${REQUEST}`, "plugin"]);
  assert.equal(handoffsOf({ worker: current, requests: [{ report: report(), current: true }], liveWaiting: "parent_session" })[2]!.waiting, "parent_session");
  // Live again, or an earlier request's report: nothing says why it would wait.
  assert.equal(handoffsOf({ worker: current, requests: [{ report: report(), current: true }], liveWaiting: null })[2]!.waiting, null);
  assert.equal(handoffsOf({ worker: current, requests: [{ report: report({ delivery: { phase: "pending" } }), current: false }], liveWaiting: "parent_gone" })[2]!.waiting, null, "the shown waiting is the current request's");
  assert.equal("waiting" in handoffsOf({ worker: worker(), requests: [{ report: report(), current: false }] })[0]!, false, "no waiting key on other edges");
});

test("a request still running has only its dispatched edge: the delivery starts pending for every request, so pending alone is not waiting", () => {
  const running = worker({ status: "working", request: { id: REQUEST, phase: "working", delivery: { session: {}, phase: "pending" } } });
  const edges = handoffsOf({ worker: running, requests: [{ report: report({ phase: "working", phaseAt: ms(2000), result: undefined }), current: true }], liveWaiting: null });
  assert.deepEqual(phases(edges), ["dispatched"]);
  assert.equal(edges[0]!.at, iso(1000));
});

test("an uncertain delivery is an edge without a time; a reply that ended on a provider error says so as its outcome", () => {
  const edges = handoffsOf({ worker: worker({ request: { id: REQUEST, delivery: { session: {}, phase: "uncertain" } } }),
    requests: [{ report: report({ result: { status: "provider_error", error: { class: "rate_limit" } }, phase: "unverified", phaseAt: ms(9_000) }), current: true }] });
  assert.deepEqual(phases(edges), ["dispatched", "replied", "delivery_uncertain"]);
  assert.deepEqual([edges[1].at, edges[1].outcome, edges[2].at, edges[2].eventId], [iso(9_000), "provider_error", null, `delivery_uncertain:-:${REQUEST}`]);
});

test("a takeover names the successor from the record's handedOff, or from the log alone; resume and restore are edges of the parent's hand, a restore with its note", () => {
  const taken = worker({ handedOff: { to: OTHER, at: ms(70_000) }, log: [{ at: ms(69_999), kind: "handoff", to: OTHER }, { at: ms(80_000), kind: "restore", then: "send" }, { at: ms(90_000), kind: "resume" }] });
  const edges = handoffsOf({ worker: taken, requests: [{ report: report(), current: true }] });
  // The request's acceptance is on file without a time, so it goes last; the dated edges go by their time.
  assert.deepEqual(phases(edges), ["dispatched", "replied", "taken_over", "resumed", "resumed", "accepted"]);
  assert.equal(edges[5]!.at, null);
  const [taken_edge, restore, resume] = edges.slice(2, 5) as [HandoffEvent, HandoffEvent, HandoffEvent];
  assert.deepEqual([taken_edge.at, taken_edge.fromId, taken_edge.toId, taken_edge.requestId, taken_edge.origin], [iso(70_000), `worker:${WORKER}`, `worker:${OTHER}`, null, "cli"], "one edge for the takeover, dated by handedOff, not by its log line");
  assert.deepEqual([restore.at, restore.fromId, restore.toId, restore.note, restore.eventId, resume.at, resume.note, resume.eventId],
    [iso(80_000), "parent:term_parent", `worker:${WORKER}`, "send", `resumed:${iso(80_000)}:-`, iso(90_000), undefined, `resumed:${iso(90_000)}:-`]);
  const logged = handoffsOf({ worker: worker({ log: [{ at: ms(70_000), kind: "handoff", to: OTHER }] }), requests: [] });
  assert.deepEqual([logged[0]!.phase, logged[0]!.at, logged[0]!.toId], ["taken_over", iso(70_000), `worker:${OTHER}`]);
});

test("a close is dated and attributed: the parent's close log is cli, a forced one says so, one for a policy's retry is auto; a retirement by the parent is cli", () => {
  const closed = handoffsOf({ worker: worker({ log: [{ at: ms(50_000), kind: "close", forced: true }, { at: ms(55_000), kind: "close", for: "retry" }] }),
    requests: [{ report: report({ retirement: { phase: "closed", by: "parent", at: ms(40_000) } }), current: true }] });
  assert.deepEqual(closed.filter(e => e.phase === "closed").map(e => [e.at, e.origin, e.requestId, e.forced, e.reason]),
    [[iso(40_000), "cli", REQUEST, undefined, undefined], [iso(50_000), "cli", null, true, undefined], [iso(55_000), "auto", null, undefined, undefined]]);
});

test("a worker with no request has no edge; a request whose reply is still being written has none but its dispatch; two requests are told apart and ordered by their start", () => {
  assert.deepEqual(handoffsOf({ worker: worker(), requests: [] }), []);
  assert.deepEqual(handoffsOf({ worker: worker(), requests: [{ report: report({ requestId: REQUEST2, startedAt: ms(1000), phase: "working", phaseAt: ms(1500), result: undefined, delivery: undefined }), current: true }] }).map(e => e.phase), ["dispatched"]);
  // The earlier request's file is read after the later one's (ids are random): the edges still go by time.
  const two = handoffsOf({ worker: worker({ request: { id: REQUEST, delivery: { phase: "accepted", acceptedAt: ms(45_000) } } }), requests: [
    { report: report({ requestId: REQUEST, startedAt: ms(30_000), phaseAt: ms(40_000) }), current: true },
    { report: report({ requestId: REQUEST2, startedAt: ms(1000), phaseAt: ms(20_000) }), current: false },
  ] });
  assert.deepEqual(two.map(e => [e.phase, e.requestId === REQUEST2 ? "first" : "second", e.at]), [
    ["dispatched", "first", iso(1000)], ["replied", "first", iso(20_000)],
    ["dispatched", "second", iso(30_000)], ["replied", "second", iso(40_000)], ["accepted", "second", iso(45_000)],
    ["accepted", "first", null]], "the first request's acceptance, on file without a time, goes last");
  assert.equal(new Set(two.map(e => e.eventId)).size, two.length, "every edge has its own id");
});

test("the same record gives the same array; junk in the log or the report is skipped, a record without a parent lane still names one", () => {
  const odd = worker({ parent: undefined, log: [null, { kind: "restore" }, { at: "soon", kind: "close" }, { at: ms(1), kind: "verify" }], request: null });
  const requests = [{ report: report({ startedAt: "later", phaseAt: "x", result: "not an object", delivery: { phase: "sending" }, retirement: { phase: "closing" } }), current: true }];
  const once = handoffsOf({ worker: odd, requests }), twice = handoffsOf({ worker: JSON.parse(JSON.stringify(odd)), requests: JSON.parse(JSON.stringify(requests)) });
  assert.deepEqual(once, twice);
  // An edge is real even where its stamp is missing or unreadable; its time is then null, never invented.
  assert.deepEqual(once.map(e => [e.phase, e.at, e.fromId, e.toId]), [["dispatched", null, "parent:-", `worker:${WORKER}`], ["resumed", null, "parent:-", `worker:${WORKER}`], ["closed", null, `worker:${WORKER}`, "parent:-"]], "a `sending` delivery and a `closing` retirement are no edge; other log kinds are skipped");
  assert.deepEqual(handoffsOf({}), []);
});

test("the CLI line names the lanes, the request and the origin; an edge without a time still lines up", () => {
  const edges = handoffsOf({ worker: worker({ request: { id: REQUEST, delivery: { phase: "pending", result: {} } } }), requests: [{ report: report({ delivery: undefined }), current: true }], liveWaiting: "parent_gone" });
  assert.equal(handoffLine(edges[0]!, clock), `   ${iso(1000)} dispatched request ${REQUEST.slice(0, 8)} · parent → worker ${WORKER.slice(0, 8)} (cli)`);
  assert.equal(handoffLine(edges[2]!, clock), `   ??-?? ??:??:?? delivery_waiting request ${REQUEST.slice(0, 8)} · worker ${WORKER.slice(0, 8)} → parent · waiting: parent_gone (plugin)`);
  const taken = handoffsOf({ worker: worker({ handedOff: { to: OTHER, at: ms(1) } }) })[0]!;
  assert.equal(handoffLine(taken, clock), `   ${iso(1)} taken_over · worker ${WORKER.slice(0, 8)} → worker ${OTHER.slice(0, 8)} (cli)`);
});
