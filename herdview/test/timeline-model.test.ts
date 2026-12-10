// Dòng thời gian theo request (components/agents/evidence/timeline-model.ts) — thuần, trên dữ liệu dựng
// tay theo đúng hình biên đã lọc (protocol/subagents.ts), mốc thật đo ở request d1ad29e0: `{eventId,
// kind:"message", role:"user", parentEventId:"4992c3d9"}` (nhài đi trước request). Luật: cha đứng ngay
// trước các con; thiếu giờ không vẽ 0; trang của request khác bị bỏ; con trỏ chỉ đi tới; trần 500 nói ra.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { durationText, MAX_TIMELINE_EVENTS, moreAvailable, spanOf, storyOf, storyText, timelineOf, windowOf } from "../src/components/agents/evidence/timeline-model.ts";
import type { RunEventKind, SubagentRunEvent, SubagentRunTrace, SubagentRunUsage } from "../src/lib/protocol/subagents.ts";

const W = "643e15f3-0000-4000-8000-000000000001";
const R3 = "d1ad29e0-0000-4000-8000-000000000003";
const R1 = "11111111-0000-4000-8000-000000000001";
const T0 = "2026-12-06T03:12:00.000Z";
const at = (ms: number): string => new Date(Date.parse(T0) + ms).toISOString();

function ev(eventId: string, kind: RunEventKind, extra: Partial<SubagentRunEvent> = {}): SubagentRunEvent {
  const start = extra.startAt === undefined ? T0 : extra.startAt;
  return { eventId, kind, role: null, toolName: null, status: "ok", startAt: start, endAt: extra.endAt === undefined ? (start == null ? null : at(12)) : extra.endAt, durationMs: 12, parentEventId: null, detailRef: `transcript.jsonl#${eventId}`, ...extra };
}
function trace(events: SubagentRunEvent[], page: Partial<SubagentRunTrace["page"]> = {}, meta: Partial<SubagentRunTrace> = {}): SubagentRunTrace {
  return { requestId: R3, workerId: W, workflowId: "wf-1", reason: null, usage: null, page: { events, next: null, truncated: false, inFlight: false, ...page }, ...meta };
}

describe("timelineOf — trạng thái", () => {
  test("chưa có trang là đang đọc; trang có lý do và không mốc là thiếu nguồn kèm mã; không mốc và đang chạy là inFlight; còn lại là empty", () => {
    assert.equal(timelineOf([], R3, W).status, "loading");
    const noSource = timelineOf([trace([], {}, { reason: "no_proof" })], R3, W);
    assert.equal(noSource.status, "noSource");
    assert.equal(noSource.reason, "no_proof");
    assert.equal(timelineOf([trace([], { inFlight: true })], R3, W).status, "inFlight");
    assert.equal(timelineOf([trace([])], R3, W).status, "empty");
    assert.equal(timelineOf([trace([ev("a", "message")])], R3, W).status, "ready");
  });
  test("trang của request khác hoặc worker khác không bao giờ thành dòng thời gian của request này", () => {
    const foreign = [trace([ev("x", "tool")], {}, { requestId: R1 })];
    assert.deepEqual(timelineOf(foreign, R3, W).nodes, []);
    assert.equal(timelineOf(foreign, R3, W).status, "loading");
    assert.equal(timelineOf([trace([ev("x", "tool")], {}, { workerId: "other" })], R3, W).status, "loading");
    // Nguồn không ghi worker (cũ) vẫn nhận cho đúng request.
    assert.equal(timelineOf([trace([ev("x", "tool")], {}, { workerId: null })], R3, W).nodes.length, 1);
  });
});

describe("timelineOf — thứ tự và cha/con", () => {
  test("mốc theo giờ; con đứng ngay dưới cha (tool dưới lượt, lượt dưới prompt); cùng giờ thì theo eventId; không giờ đi sau, giữ thứ tự nguồn", () => {
    const nodes = timelineOf([trace([
      ev("prompt", "message", { role: "user", parentEventId: "4992c3d9" }),
      ev("turn-2", "message", { role: "assistant", startAt: at(500), parentEventId: "prompt" }),
      ev("tool-b", "tool", { role: "toolResult", toolName: "bash", startAt: at(20), endAt: at(40), parentEventId: "turn-1" }),
      ev("turn-1", "message", { role: "assistant", startAt: at(10), parentEventId: "prompt" }),
      ev("tool-a", "tool", { role: "toolResult", toolName: "read", startAt: at(20), endAt: at(30), parentEventId: "turn-1" }),
      ev("compact", "compaction", { startAt: null, endAt: null, durationMs: null, tokensBefore: 120000 }),
      ev("no-time-2", "model_change", { startAt: null, endAt: null, durationMs: null, model: "x/y" }),
    ])], R3, W).nodes;
    assert.deepEqual(nodes.map((node) => node.event.eventId), ["prompt", "turn-1", "tool-a", "tool-b", "turn-2", "compact", "no-time-2"]);
    assert.deepEqual(nodes.map((node) => node.depth), [0, 1, 2, 2, 1, 0, 0]);
    assert.equal(nodes[2]!.parentId, "turn-1");
    assert.equal(nodes[0]!.parentId, null);
  });
  test("mốc tool mà cha không có trong các trang đã tải: đánh dấu chưa ràng buộc, vẫn vẽ; mốc message có nhài đi trước request không bị đánh dấu", () => {
    const state = timelineOf([trace([ev("prompt", "message", { role: "user", parentEventId: "4992c3d9" }), ev("tool", "tool", { parentEventId: "turn-missing" })])], R3, W);
    assert.deepEqual(state.nodes.map((node) => node.unbound), [false, true]);
    assert.equal(state.nodes[1]!.depth, 0);
  });
  test("nhài vòng (a→b→a) không làm mất mốc: mốc đi trước theo giờ/eventId thành gốc, mốc kia vẽ dưới nó", () => {
    const state = timelineOf([trace([ev("a", "message", { parentEventId: "b" }), ev("b", "message", { parentEventId: "a" })])], R3, W);
    assert.deepEqual(state.nodes.map((node) => node.event.eventId), ["a", "b"]);
    assert.deepEqual(state.nodes.map((node) => node.depth), [0, 1]);
  });
});

describe("timelineOf — trang, con trỏ, trần", () => {
  test("hai trang theo con trỏ: gộp theo thứ tự tải, bỏ trùng eventId, next của trang sau, truncated của bất kỳ trang nào", () => {
    const first = trace([ev("p1", "message"), ev("p2", "tool")], { next: "p2" });
    const second = trace([ev("p2", "tool"), ev("p3", "compaction")], { truncated: true }, { usage: null });
    const state = timelineOf([first, second], R3, W);
    assert.deepEqual(state.nodes.map((node) => node.event.eventId), ["p1", "p2", "p3"]);
    assert.equal(state.next, null);
    assert.equal(state.truncated, true);
    assert.equal(timelineOf([first], R3, W).next, "p2");
    assert.equal(timelineOf([second, first], R3, W).next, "p2");
  });
  test("trang sau mang lý do dừng của nguồn (no_file, busy, …): mốc đã có vẫn vẽ, lý do được mang ra thay vì bị nuốt, next là null", () => {
    // Plugin trả `reason` kèm trang rỗng cho MỌI lần đọc (run-trace.mjs `refused`), không chỉ trang đầu.
    const state = timelineOf([trace([ev("a", "message"), ev("b", "tool")], { next: "b" }), trace([], { next: null }, { reason: "no_file", usage: null })], R3, W);
    assert.equal(state.status, "ready");
    assert.deepEqual(state.nodes.map((node) => node.event.eventId), ["a", "b"]);
    assert.equal(state.reason, "no_file");
    assert.equal(state.next, null);
    // Trang đầu đủ, trang sau rỗng không lý do: không có gì để nói.
    const quiet = timelineOf([trace([ev("a", "message")], { next: "a" }), trace([], { next: null }, { usage: null })], R3, W);
    assert.equal(quiet.reason, null);
    // Trang đầu không nguồn, trang sau không thể có mốc: vẫn là noSource với lý do của trang có lý do cuối.
    assert.equal(timelineOf([trace([], { next: null }, { reason: "busy" })], R3, W).reason, "busy");
  });
  test("trên 500 mốc: giữ 500 mốc đầu theo thứ tự nguồn và nói capped; inFlight của trang sau được giữ", () => {
    const many = Array.from({ length: MAX_TIMELINE_EVENTS + 3 }, (_, index) => ev(`e${String(index).padStart(4, "0")}`, "tool", { startAt: at(index) }));
    const state = timelineOf([trace(many.slice(0, 250), { next: "e0249" }), trace(many.slice(250), { next: "x", inFlight: true })], R3, W);
    assert.equal(state.nodes.length, MAX_TIMELINE_EVENTS);
    assert.equal(state.capped, true);
    assert.equal(state.inFlight, true);
    assert.equal(state.next, "x");
    assert.equal(state.nodes[0]!.event.eventId, "e0000");
    // Chạm trần thì không còn gì để đọc thêm dù nguồn còn con trỏ: trang kế sẽ bị bỏ toàn bộ, không cho bấm vô ích.
    assert.equal(moreAvailable(state, false), false);
    assert.equal(moreAvailable({ ...state, capped: false }, false), true, "dưới trần, nguồn còn trang: còn đọc được");
    assert.equal(moreAvailable({ ...state, capped: false }, true), false, "lần đọc cuối thất bại: không đọc tiếp, đọc lại từ đầu");
    assert.equal(moreAvailable({ ...state, capped: false, next: null }, false), false, "hết trang");
  });
  test("observedAt lấy của trang sau khi có, của trang đầu khi không", () => {
    const usage: SubagentRunUsage = { v: 1, complete: true, model: null, thinking: null, turns: 1, turnsWithoutUsage: 0, inputTokens: 1, outputTokens: 1, cacheReadTokens: null, cacheWriteTokens: null, reasoningTokens: null, totalTokens: 2, cost: null, contextUsed: null, contextLimit: null, toolCalls: 0, toolErrors: 0, compactions: 0, startedAt: T0, endedAt: T0, observedAt: at(999) };
    assert.equal(timelineOf([trace([ev("a", "message")], {}, { usage })], R3, W).observedAt, at(999));
  });
});

describe("thời lượng: thiếu không vẽ 0", () => {
  test("durationText: null và thiếu giờ → null (không biết); 0 đã đo → \"0 ms\"; thiếu durationMs thì trừ giờ", () => {
    assert.equal(durationText(null, null, null), null);
    assert.equal(durationText(null, T0, null), null);
    assert.equal(durationText(0, T0, T0), "0 ms");
    assert.equal(durationText(null, T0, at(1500)), "1.5 s");
    assert.equal(durationText(1234, null, null), "1.2 s");
    assert.equal(durationText(12_340, null, null), "12 s");
  });
  test("spanOf/windowOf: chỉ mốc có cả startAt và endAt; cửa sổ = [min start, max end]; null khi không có mốc đủ giờ", () => {
    const state = timelineOf([trace([ev("a", "tool", { startAt: at(0), endAt: at(100) }), ev("b", "tool", { startAt: at(50), endAt: null, durationMs: null }), ev("c", "tool", { startAt: at(90), endAt: at(200) })])], R3, W);
    assert.equal(state.spans, 2);
    const window = windowOf(state.nodes);
    assert.deepEqual(window, { start: Date.parse(at(0)), end: Date.parse(at(200)) });
    assert.deepEqual(spanOf(state.nodes[0]!, window), { offset: 0, width: 50 });
    assert.equal(spanOf(state.nodes[1]!, window), null);
    assert.deepEqual(spanOf(state.nodes[2]!, window), { offset: 45, width: 55 });
    assert.equal(windowOf(timelineOf([trace([ev("b", "tool", { endAt: null })])], R3, W).nodes), null);
  });
});

describe("storyOf / storyText — chi tiết của MỘT mốc", () => {
  test("a tool event's story is exactly the fields the source sent, in one fixed order", () => {
    const tool = ev("ev-tool", "tool", { role: "toolResult", toolName: "bash", status: "error", parentEventId: "ev-turn" });
    assert.deepEqual(storyOf(tool).map((line) => line.field), [
      "eventId", "kind", "role", "toolName", "status", "startAt", "endAt", "durationMs", "parentEventId", "detailRef",
    ]);
    assert.equal(storyOf(tool).find((line) => line.field === "toolName")!.value, "bash");
  });

  test("a missing field is absent from the story, not drawn as one", () => {
    // A running call has no end and no duration: neither is invented, and neither shows as 0.
    const won = ev("ev-long", "tool", { toolName: "write", status: "running", endAt: null, durationMs: null, parentEventId: null });
    const fields = storyOf(won).map((line) => line.field);
    assert.ok(!fields.includes("endAt") && !fields.includes("durationMs") && !fields.includes("parentEventId"), `absent fields stay absent: ${fields}`);
    // An unnamed place is absent too: the panel says the source named none, rather than printing an empty field.
    const bare = ev("ev-bare", "message", { role: "assistant", detailRef: "" });
    assert.equal(storyOf(bare).some((line) => line.field === "detailRef"), false, "an unnamed place is not a field with no value");
  });

  test("each kind carries only its own extra field", () => {
    const compaction = ev("ev-c", "compaction", { tokensBefore: 180000 });
    assert.deepEqual(storyOf(compaction).filter((line) => ["tokensBefore", "model", "thinking"].includes(line.field)).map((line) => [line.field, line.value]), [["tokensBefore", 180000]]);
    const model = ev("ev-m", "model_change", { model: "zai/glm-5.3" });
    assert.deepEqual(storyOf(model).filter((line) => ["tokensBefore", "model", "thinking"].includes(line.field)).map((line) => [line.field, line.value]), [["model", "zai/glm-5.3"]]);
    const thinking = ev("ev-t", "thinking_change", { thinking: "high" });
    assert.deepEqual(storyOf(thinking).filter((line) => ["tokensBefore", "model", "thinking"].includes(line.field)).map((line) => [line.field, line.value]), [["thinking", "high"]]);
    // A value on the wrong kind never leaks in: the protocol only sets it for its own kind.
    assert.equal(storyOf(ev("ev-x", "message", { tokensBefore: 5 })).some((line) => line.field === "tokensBefore"), false);
  });

  test("storyText is one `field: value` line per field, with no copy of its own", () => {
    const text = storyText(ev("ev-1", "tool", { toolName: "read" }));
    const lines = text.split("\n");
    assert.deepEqual(lines.map((line) => line.split(":")[0]), storyOf(ev("ev-1", "tool", { toolName: "read" })).map((line) => line.field));
    assert.ok(lines.includes("toolName: read"));
    assert.ok(!/^(Copy|Step|Started at)/.test(lines[0]!), "the copy carries no interface words");
  });
});
