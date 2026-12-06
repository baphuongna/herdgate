/*
 * D05 §2 — bộ từ kết quả request của worker (`request-outcome.ts`, `request-words.ts`): đang chạy ·
 * chờ nhận · đã giao tin · đã kiểm · phán quyết; "đã giao tin" ≠ "đã duyệt"; thiếu → "chưa biết".
 * Thuần: translate thật của i18n, không DOM.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Subagent, SubagentReport, SubagentRequest } from "../src/lib/protocol/subagents.ts";
import { isResultSettled, outcomeOf, verdictOf, type RequestOutcome } from "../src/lib/client/request-outcome.ts";
import { outcomeWord, requestLine, verdictLine } from "../src/lib/client/request-words.ts";
import { loadLang, translate } from "../src/lib/i18n.ts";
// O8-3c: Vietnamese is its own chunk now — bring it in before the tests read it.
await loadLang("vi");

const t = (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate("vi", key, vars);
const te = (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate("en", key, vars);

function worker(overrides: Partial<Subagent> = {}, request: Partial<SubagentRequest> | null = { id: "r1", phase: "working" }): Subagent {
  return {
    id: "aaaa1111", workflowId: "wf-1", mode: "advisor", role: "advisor", status: "working", paneId: "w1-2", tabId: null, workspaceId: null,
    parentPaneId: "w1-1", parentTabId: null, createdAt: 1000, model: null, thinking: null, modelSource: null, profileModel: null, branch: null,
    worktree: null, hold: null, keep: false, attention: null, error: null, errorStage: null, stale: false, evidence: null, takesOver: null,
    handedOff: null,
    request: request && {
      id: "r1", phase: "working", startedAt: null, outcome: null, errorClass: null, resetAt: null, model: null, delivery: null, waiting: null,
      retirement: null, retiredBy: null, autoRetireAt: null, autoRetireHeld: null, retry: null, verdict: null, ...request,
    },
    ...overrides,
  };
}
const request = (id: string, phase: string, extra: Partial<SubagentRequest> = {}): Partial<SubagentRequest> => ({ id, phase, ...extra });

test("đang chạy: request sống ở một phase đang chạy; lần thử lại đã hẹn vẫn là đang chạy; worker đã đóng thì không", () => {
  for (const phase of ["dispatching", "submitted", "working", "blocked"]) {
    assert.equal(outcomeOf(worker({}, request("r", phase))).lane, "running", phase);
  }
  assert.equal(outcomeOf(worker({}, request("r", "unverified", { retry: { phase: "scheduled", n: 2, of: 3 } }))).lane, "running");
  assert.equal(outcomeOf(worker({ status: "closed" }, request("r", "working"))).lane, "unknown", "a hung request on a closed pane is not running");
  assert.equal(outcomeOf(worker({ status: "gone" }, request("r", "working"))).lane, "unknown");
});

test("chờ nhận: kết quả đang chờ vì pane cha không còn ở đó — kèm lý do khi nguồn nói", () => {
  assert.deepEqual(outcomeOf(worker({}, request("r", "settled", { outcome: "reply", delivery: "pending", waiting: "parent_gone" }))),
    { lane: "awaiting", verdict: null, waiting: "parent_gone" });
  assert.deepEqual(outcomeOf(worker({}, request("r", "settled", { outcome: "reply", delivery: "pending", waiting: "parent_session" }))),
    { lane: "awaiting", verdict: null, waiting: "parent_session" });
  assert.deepEqual(outcomeOf(worker({}, request("r", "settled", { outcome: "reply", delivery: "pending", waiting: "somewhere_else" }))),
    { lane: "awaiting", verdict: null, waiting: null }, "an unknown reason is not repeated, but the wait is still a wait");
});

test("đã giao tin ≠ đã duyệt: delivery `accepted` chỉ nói cha đã nhận; không có verdict thì không có phán quyết", () => {
  const delivered = outcomeOf(worker({}, request("r", "settled", { outcome: "reply", delivery: "accepted" })));
  assert.deepEqual(delivered, { lane: "delivered", verdict: null, waiting: null });
  assert.equal(delivered.verdict, null, "an accepted delivery is not a verdict");
  assert.equal(outcomeWord(t, delivered), "Đã giao tin");
  assert.equal(outcomeWord(te, delivered), "Delivered");
  assert.notEqual(outcomeWord(t, delivered), "Đã duyệt");
});

test("đã kiểm: câu trả lời đã xác minh (report) hoặc một request kết thúc với outcome `reply` chưa giao", () => {
  assert.equal(outcomeOf(worker({}, request("r", "settled", { outcome: "reply", delivery: "sending" }))).lane, "verified");
  assert.equal(outcomeOf(worker({}, request("r", "response_observed", { outcome: "reply" }))).lane, "verified");
  // `settled` with another outcome (provider_error, interrupted) is not a verified answer.
  assert.equal(outcomeOf(worker({}, request("r", "settled", { outcome: "provider_error" }))).lane, "unknown");
  const report: SubagentReport = { requestId: "r1", phase: "settled", outcome: "reply", reply: "the answer", truncated: false, errorClass: null, progress: null, verdict: null };
  assert.equal(outcomeOf(worker({}, request("r1", "unverified")), report).lane, "verified", "agents.report confirmed the reply");
});

test("phán quyết: đúng bốn quyết định plugin gửi, kèm ghi chú; chữ lạ giữ nguyên dạng thô", () => {
  assert.deepEqual(verdictOf("accept", null), { decision: "accept", raw: "accept", note: null });
  assert.deepEqual(verdictOf("need evidence", "show the log"), { decision: "need_evidence", raw: "need evidence", note: "show the log" });
  assert.equal(verdictOf("reject", null)?.decision, "reject");
  assert.equal(verdictOf("defer", null)?.decision, "defer");
  assert.deepEqual(verdictOf("postpone", null), { decision: "other", raw: "postpone", note: null });
  assert.equal(verdictOf("", null), null);
  assert.equal(verdictOf(null, null), null);
  assert.equal(verdictOf("  ", null), null);
});

test("phán quyết đứng đầu, bất kể tin đã giao hay chưa; verdict của report thắng verdict của list", () => {
  const listed = worker({}, request("r1", "settled", { outcome: "reply", delivery: "accepted", verdict: "accept" }));
  const outcome = outcomeOf(listed);
  assert.equal(outcome.lane, "verdict");
  assert.deepEqual(outcome.verdict, { decision: "accept", raw: "accept", note: null });
  const report: SubagentReport = { requestId: "r1", phase: "settled", outcome: "reply", reply: "ok", truncated: false, errorClass: null, progress: null, verdict: { decision: "need evidence", note: "cite the file" } };
  assert.deepEqual(outcomeOf(listed, report).verdict, { decision: "need_evidence", raw: "need evidence", note: "cite the file" });
  assert.equal(outcomeWord(t, outcomeOf(listed, report)), "Phán quyết: cần bằng chứng — cite the file");
  assert.equal(outcomeWord(te, outcomeOf(listed, report)), "Verdict: need evidence — cite the file");
  assert.equal(verdictLine(t, { decision: "other", raw: "postpone", note: null }), "Phán quyết: postpone");
});

test("thiếu → chưa biết: không có request, phase lạ, hoặc một kết thúc không phải trả lời", () => {
  assert.equal(outcomeOf(worker({}, null)).lane, "unknown");
  assert.equal(outcomeOf(worker({}, request("r", "some_new_phase"))).lane, "unknown");
  assert.equal(outcomeWord(t, outcomeOf(worker({}, null))), "Chưa biết");
  assert.equal(outcomeWord(te, outcomeOf(worker({}, null))), "Unknown");
  assert.equal(isResultSettled("unknown"), false);
  assert.equal(isResultSettled("running"), false);
  for (const lane of ["awaiting", "delivered", "verified", "verdict"] as const) assert.equal(isResultSettled(lane), true, lane);
});

test("một làn một từ, tiếng Việt và tiếng Anh, không trùng nhau", () => {
  const lanes: RequestOutcome["lane"][] = ["running", "awaiting", "delivered", "verified", "verdict", "unknown"];
  const vi = lanes.map((lane) => outcomeWord(t, { lane, verdict: null, waiting: null }));
  const en = lanes.map((lane) => outcomeWord(te, { lane, verdict: null, waiting: null }));
  assert.deepEqual(vi, ["Đang chạy", "Chờ nhận", "Đã giao tin", "Đã kiểm", "Phán quyết", "Chưa biết"]);
  assert.deepEqual(en, ["Running", "Awaiting receipt", "Delivered", "Verified", "Verdict", "Unknown"]);
  assert.equal(new Set(vi).size, 6);
  assert.equal(new Set(en).size, 6);
});

test("dòng của cây: cờ cần chú ý > lỗi model > lỗi worker > kết quả đã có > phase > chưa biết; worker chưa có request thì không có dòng", () => {
  const gone = worker({ attention: "parent_gone" }, request("r", "settled", { outcome: "reply", delivery: "accepted" }));
  assert.equal(requestLine(t, gone), "Pane cha không còn", "an attention flag is the operator's question and comes first");
  assert.equal(requestLine(t, worker({}, request("r", "working", { errorClass: "rate_limit" }))), "Lỗi model: rate_limit");
  assert.equal(requestLine(t, worker({ error: "pi exited 1" }, request("r", "working"))), "pi exited 1");
  assert.equal(requestLine(t, worker({}, request("r", "settled", { outcome: "reply", delivery: "pending", waiting: "parent_gone" }))), "Chờ nhận (pane cha không còn)");
  assert.equal(requestLine(t, worker({}, request("r", "settled", { outcome: "reply", delivery: "accepted" }))), "Đã giao tin");
  assert.equal(requestLine(t, worker({}, request("r", "response_observed", { outcome: "reply" }))), "Đã kiểm");
  assert.equal(requestLine(t, worker({}, request("r", "settled", { outcome: "reply", delivery: "accepted", verdict: "reject" }))), "Phán quyết: từ chối");
  // Still running: the phase is the line (it says more than the lane), as before D05.
  assert.equal(requestLine(t, worker({}, request("r", "dispatching"))), "Đang gửi brief");
  assert.equal(requestLine(t, worker({}, request("r", "working"))), "Đang làm brief");
  // A phase this page has no word for is shown as the plugin's own word, never guessed into a lane word.
  assert.equal(requestLine(t, worker({}, request("r", "some_new_phase"))), "Request: some_new_phase");
  assert.equal(outcomeOf(worker({}, request("r", "some_new_phase"))).lane, "unknown");
  assert.equal(requestLine(t, worker({}, null)), undefined, "no request, nothing to say");
  assert.equal(requestLine(t, worker({ status: "closed" }, request("r", "working"))), "Chưa biết", "a hung request on a closed pane is unknown, not running");
  // In the detail, the running lane says its word and then the phase.
  assert.equal(outcomeWord(t, outcomeOf(worker({}, request("r", "dispatching"))), worker({}, request("r", "dispatching"))), "Đang chạy · Đang gửi brief");
  assert.equal(outcomeWord(te, outcomeOf(worker({}, request("r", "dispatching"))), worker({}, request("r", "dispatching"))), "Running · Sending the brief");
});
