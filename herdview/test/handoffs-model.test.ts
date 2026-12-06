// Lanes bàn giao theo worker/request (components/agents/handoffs/handoffs-model.ts) — thuần, trên dữ liệu
// dựng tay theo hình biên đã lọc (protocol/subagents.ts) và mẫu 19 cạnh thật của worker 643e15f3 (cha đo:
// dispatched/replied/accepted/closed ×4, resumed ×3, ba cạnh `accepted` của request cũ không giờ, lane
// `parent:term_…` ↔ `worker:643e15f3…`). Không có `taken_over`/`delivery_waiting` thật → dựng từ hợp đồng.
// Luật: chỉ vẽ từ handoffs; cạnh request khác không vẽ; takeover tới id lạ không bịa lane; không bịa giờ.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { lanesOf, shortLane, type LanesInput } from "../src/components/agents/handoffs/handoffs-model.ts";
import type { SubagentHandoff } from "../src/lib/protocol/subagents.ts";

const W = "643e15f3-0000-4000-8000-000000000001";
const SUCCESSOR = "9999aaaa-0000-4000-8000-000000000002";
const PARENT = "parent:term_5294c291";
const R3 = "d1ad29e0-0000-4000-8000-000000000003";
const R2 = "22222222-0000-4000-8000-000000000002";
const R1 = "11111111-0000-4000-8000-000000000001";
const t = (min: number): string => new Date(Date.parse("2026-12-06T03:12:00.000Z") + min * 60_000).toISOString();

function edge(phase: SubagentHandoff["phase"], extra: Partial<SubagentHandoff> = {}): SubagentHandoff {
  const requestId = "requestId" in extra ? extra.requestId! : R3;
  const fromId = extra.fromId ?? PARENT, toId = extra.toId ?? `worker:${W}`;
  return {
    eventId: `${phase}:${extra.at ?? "-"}:${requestId ?? "-"}`, workflowId: "wf-1", workerId: W, requestId, fromId, toId, phase,
    at: t(0), origin: "plugin", waiting: null, outcome: null, note: null, reason: null, forced: false, ...extra,
  };
}
const input = (handoffs: SubagentHandoff[], extra: Partial<LanesInput> = {}): LanesInput => ({ handoffs, requestId: R3, workerId: W, workerIds: [W, SUCCESSOR], settledWithoutReply: false, ...extra });
const lanes = (state: ReturnType<typeof lanesOf>): string[] => state.lanes.map((lane) => `${lane.kind}:${shortLane(lane.id)}(${lane.edges.length})`);

// Mẫu thật (19 cạnh, 4 request đều đã đóng; ba cạnh accepted của request cũ không giờ) + 1 taken_over lạ.
function realSample(): SubagentHandoff[] {
  const ids = [R3, R2, R1, "00000000-0000-4000-8000-000000000000"];
  const edges: SubagentHandoff[] = [];
  ids.forEach((id, index) => {
    const base = index * 10;
    edges.push(edge("dispatched", { requestId: id, at: t(base), eventId: `dispatched:${t(base)}:${id}` }));
    edges.push(edge("replied", { requestId: id, at: t(base + 1), outcome: "reply", fromId: `worker:${W}`, toId: PARENT, eventId: `replied:${t(base + 1)}:${id}` }));
    edges.push(edge("accepted", { requestId: id, at: index === 0 ? t(base + 2) : null, eventId: `accepted:${index === 0 ? t(base + 2) : "-"}:${id}` }));
    // closed của request mang requestId (retirement); closed từ log (cha đóng worker) mới là cấp worker.
    edges.push(edge("closed", { requestId: id, at: t(base + 3), reason: "pane_gone", eventId: `closed:${t(base + 3)}:${id}` }));
  });
  for (const min of [5, 15, 25]) edges.push(edge("resumed", { requestId: null, at: t(min), note: "resume", eventId: `resumed:${t(min)}:-` }));
  // Như plugin: cũ trước, cạnh không giờ đi sau theo thứ tự dựng.
  return edges.sort((a, b) => Number(a.at === null) - Number(b.at === null) || (a.at ?? "").localeCompare(b.at ?? ""));
}

describe("lanesOf — cạnh nào được vẽ", () => {
  test("mẫu thật 19 cạnh: chỉ cạnh của R3 + cạnh cấp worker chạm worker; R2/R1 không vẽ; không có cạnh không giờ của R3", () => {
    const state = lanesOf(input(realSample()));
    // R3: dispatched, replied, accepted, closed (4) + resumed cấp worker (3) = 7 cạnh; mỗi cạnh nằm ở cả hai lane.
    assert.equal(realSample().length, 19);
    assert.equal(state.edges, 7);
    assert.deepEqual(lanes(state), [`parent:term_529(7)`, `worker:643e15f3(7)`]);
    assert.equal(state.unknownTime, 0);
    assert.equal(state.status, "closed");
    assert.equal(state.closedReason, "pane_gone");
  });
  test("chọn request cũ: cạnh của nó + cạnh cấp worker; cạnh không giờ của nó đi sau và được đánh dấu", () => {
    const state = lanesOf(input(realSample(), { requestId: R2 }));
    assert.equal(state.edges, 7);
    assert.equal(state.unknownTime, 1);
    const worker = state.lanes.find((lane) => lane.kind === "worker")!;
    assert.equal(worker.unknownTime, 1);
    // accepted của request cũ không giờ → đi sau trong nguồn; resumed (có giờ) đứng trước nó trong lane.
    assert.equal(worker.edges.at(-1)?.phase, "accepted");
    assert.equal(worker.edges.at(-1)?.at, null);
    assert.equal(state.status, "closed");
  });
  test("chưa chọn request: chỉ lane, không trạng thái", () => {
    const state = lanesOf(input(realSample(), { requestId: null }));
    assert.equal(state.status, null);
    assert.equal(state.edges, 3);
  });
});

describe("lanesOf — takeover và lane", () => {
  test("taken_over tới worker còn tồn tại: lane thứ ba (worker nhận bàn giao) sau Cha và worker", () => {
    const state = lanesOf(input([...realSample().slice(0, 3), edge("taken_over", { requestId: null, fromId: `worker:${W}`, toId: `worker:${SUCCESSOR}`, at: t(40) })]));
    // R3: dispatched, replied, accepted (mỗi cạnh ở cả Cha và worker) + taken_over của worker.
    assert.deepEqual(lanes(state), [`parent:term_529(3)`, `worker:643e15f3(4)`, `successor:9999aaaa(1)`]);
    assert.equal(state.unlinked.length, 0);
    assert.equal(state.status, "delivered");
  });
  test("taken_over tới id lạ: không bịa lane, đánh dấu chưa đối chiếu, cạnh vẫn vẽ trên lane của worker", () => {
    const state = lanesOf(input([edge("dispatched"), edge("taken_over", { requestId: null, fromId: `worker:${W}`, toId: "worker:deadbeef-0000-4000-8000-0000000000ff", at: t(40) })], { workerIds: [W] }));
    assert.deepEqual(lanes(state), [`parent:term_529(1)`, `worker:643e15f3(2)`]);
    assert.deepEqual(state.unlinked.map((e) => e.phase), ["taken_over"]);
    assert.equal(state.status, "heldBy");
  });
  test("taken_over TỪ worker lạ tới worker đang xem (nó là người nhận): vẽ trên lane của worker này, đánh dấu chưa đối chiếu, không bịa lane — chiều giữ nguyên trên cạnh", () => {
    const state = lanesOf(input([edge("dispatched"), edge("taken_over", { requestId: null, fromId: "worker:deadbeef-0000-4000-8000-0000000000ff", toId: `worker:${W}`, at: t(40) })], { workerIds: [W] }));
    assert.deepEqual(lanes(state), [`parent:term_529(1)`, `worker:643e15f3(2)`]);
    assert.deepEqual(state.unlinked.map((e) => [e.fromId.slice(0, 15), e.toId.slice(0, 15)]), [["worker:deadbeef", "worker:643e15f3"]]);
  });
  test("cạnh của request khác (cùng cha, worker khác) không vẽ: chỉ còn lane của worker này, rỗng, không trạng thái", () => {
    const state = lanesOf(input([edge("dispatched", { requestId: "other-request", toId: `worker:${SUCCESSOR}` })]));
    assert.deepEqual(lanes(state), [`worker:643e15f3(0)`]);
    assert.equal(state.edges, 0);
    assert.equal(state.status, null);
  });
});

describe("lanesOf — trạng thái của request", () => {
  test("thứ tự ưu tiên: closed > accepted (delivered) > delivery_waiting/uncertain (awaitingParent) > heldBy", () => {
    assert.equal(lanesOf(input([edge("dispatched")])).status, "heldBy");
    assert.equal(lanesOf(input([edge("dispatched"), edge("replied", { fromId: `worker:${W}`, toId: PARENT })])).status, "heldBy");
    const waiting = lanesOf(input([edge("dispatched"), edge("delivery_waiting", { at: null, waiting: "parent_gone" })]));
    assert.equal(waiting.status, "awaitingParent");
    assert.equal(waiting.waiting, "parent_gone");
    const uncertain = lanesOf(input([edge("dispatched"), edge("delivery_uncertain", { at: null })]));
    assert.equal(uncertain.status, "awaitingParent");
    assert.equal(uncertain.waiting, "delivery_uncertain");
    assert.equal(lanesOf(input([edge("dispatched"), edge("delivery_waiting", { at: null, waiting: "parent_gone" }), edge("accepted", { at: t(2) })])).status, "delivered");
    assert.equal(lanesOf(input([edge("dispatched"), edge("accepted"), edge("closed", { at: t(3), reason: "pane_gone", forced: true })])).closedReason, "pane_gone");
  });
  test("request đã kết thúc mà thiếu replied: cờ qua nguyên, không bị statuses nuốt", () => {
    const state = lanesOf(input([edge("dispatched"), edge("closed", { at: t(3) })], { settledWithoutReply: true }));
    assert.equal(state.settledWithoutReply, true);
    assert.equal(state.status, "closed");
  });
  test("cùng dữ liệu → cùng kết quả (thuần, không đổi mảng vào)", () => {
    const sample = realSample();
    const before = JSON.stringify(sample);
    const a = lanesOf(input(sample)), b = lanesOf(input([...sample]));
    assert.deepEqual(a, b);
    assert.equal(JSON.stringify(sample), before);
    assert.equal(shortLane(PARENT), "term_529");
    assert.equal(shortLane(`worker:${W}`), "643e15f3");
  });
});
