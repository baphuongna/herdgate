// Đợt 5: tham số `agents.*` được kiểm ở biên server; bản ghi plugin chỉ đi qua danh sách trắng.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { classify, TUI_READ_METHODS, TUI_WRITE_METHODS } from "../src/lib/protocol/hv.ts";
import {
  isSubagentMethod, parseSubagentCall, readSubagentHistory, readSubagentList, readSubagentReport, SubagentParamError, toSubagent, toSubagentHistory, toSubagentList, toSubagentReport, toSubagentScreen,
} from "../src/lib/protocol/subagents.ts";

const worker = {
  id: "3f2a91c1-0000-4000-8000-000000000001",
  workflowId: "wf1",
  mode: "committee",
  role: "rca",
  name: "rca",
  cwd: "C:\\Users\\someone\\repo",
  status: "running",
  paneId: "w1-3",
  tabId: "w1:2",
  workspaceId: "w1",
  parent: { paneId: "w1-1", terminalId: "t1", workspaceId: "w1", tabId: "w1:1" },
  sessionModel: { model: "anthropic/claude", thinking: "high", source: "session" },
  worktree: { path: "C:\\Users\\someone\\wt", branch: "agents/x", state: "clean" },
  hold: { mode: "until", until: 1_700_000_000_000, untilText: "13:30" },
  evidence: { head: "abc123", reportHash: "h", exit: 0, transcript: "C:\\secret\\pi.jsonl" },
  request: { id: "r1", phase: "delivered", error: { class: "rate_limit", resetAt: "13:00" }, delivery: { phase: "accepted" }, autoRetire: { dueAt: 5 } },
};

describe("method lists", () => {
  test("agents.* reads and writes ride the tui backend; writes need act", () => {
    assert.ok((TUI_READ_METHODS as readonly string[]).includes("agents.list"));
    assert.ok((TUI_WRITE_METHODS as readonly string[]).includes("agents.close"));
    assert.equal(isSubagentMethod("agents.list"), true);
    assert.equal(isSubagentMethod("agent.list"), false);
    assert.equal(classify("tui", "agents.report"), "read");
    assert.equal(classify("tui", "agents.send"), "write");
  });
});

describe("parseSubagentCall", () => {
  test("accepts a short worker id and drops unknown params", () => {
    assert.deepEqual(parseSubagentCall("agents.read", { id: "3f2a", extra: 1 }), { method: "agents.read", id: "3f2a" });
  });

  test("refuses ids that are not hex prefixes", () => {
    for (const id of ["", "3f", "../x", "ZZZZ", 42]) assert.throws(() => parseSubagentCall("agents.read", { id }), SubagentParamError);
  });

  test("send needs a nonempty brief under 12 KiB; replace is opt-in", () => {
    assert.deepEqual(parseSubagentCall("agents.send", { id: "3f2a", text: "hi" }), { method: "agents.send", id: "3f2a", text: "hi", replace: false });
    assert.throws(() => parseSubagentCall("agents.send", { id: "3f2a", text: "  " }), SubagentParamError);
    assert.throws(() => parseSubagentCall("agents.send", { id: "3f2a", text: "x".repeat(12 * 1024 + 1) }), SubagentParamError);
  });

  test("close only forces when yes is literally true", () => {
    assert.equal((parseSubagentCall("agents.close", { id: "3f2a", yes: "true" }) as { yes: boolean }).yes, false);
    assert.equal((parseSubagentCall("agents.close", { id: "3f2a", yes: true }) as { yes: boolean }).yes, true);
  });

  test("hold defaults to manual; until takes only the plugin's time forms", () => {
    assert.deepEqual(parseSubagentCall("agents.hold", { id: "3f2a" }), { method: "agents.hold", id: "3f2a", mode: "manual" });
    assert.deepEqual(parseSubagentCall("agents.hold", { id: "3f2a", mode: "until", until: "+90m" }), { method: "agents.hold", id: "3f2a", mode: "until", until: "+90m" });
    assert.throws(() => parseSubagentCall("agents.hold", { id: "3f2a", mode: "until", until: "tomorrow; rm" }), SubagentParamError);
    assert.throws(() => parseSubagentCall("agents.hold", { id: "3f2a", mode: "forever" }), SubagentParamError);
  });

  test("report takes an optional request id", () => {
    assert.deepEqual(parseSubagentCall("agents.report", { id: "3f2a", requestId: "a1b2c3" }), { method: "agents.report", id: "3f2a", requestId: "a1b2c3" });
    assert.throws(() => parseSubagentCall("agents.report", { id: "3f2a", requestId: "../../x" }), SubagentParamError);
  });

  test("unknown methods are refused", () => {
    assert.throws(() => parseSubagentCall("agents.retire", { id: "3f2a" }), SubagentParamError);
  });
});

describe("whitelisted records", () => {
  test("a worker keeps what the UI needs and never a local path", () => {
    const view = toSubagent(worker)!;
    assert.equal(view.parentPaneId, "w1-1");
    assert.equal(view.model, "anthropic/claude");
    assert.deepEqual(view.worktree, { branch: "agents/x", state: "clean" });
    assert.deepEqual(view.hold, { mode: "until", until: 1_700_000_000_000 });
    assert.equal(view.request?.errorClass, "rate_limit");
    assert.equal(view.request?.delivery, "accepted");
    assert.equal(view.request?.autoRetireAt, 5);
    const json = JSON.stringify(view);
    assert.doesNotMatch(json, /Users|secret|jsonl/);
  });

  test("control characters are stripped from text fields", () => {
    assert.equal(toSubagent({ ...worker, error: "bad\u001b[31m\u202Ething" })!.error, "bad[31mthing");
  });

  test("a list skips rows that are not workers and keeps the online flag", () => {
    const list = toSubagentList({ online: false, workers: [worker, null, { id: "x" }] });
    assert.equal(list.online, false);
    assert.equal(list.workers.length, 1);
  });

  test("a report carries the reply or, when Pi stopped early, its last progress", () => {
    const done = toSubagentReport({ requestId: "r1", phase: "delivered", result: { status: "ok", reply: "fixed", truncated: true }, reportPath: "C:\\x" });
    assert.equal(done.reply, "fixed");
    assert.equal(done.truncated, true);
    assert.equal(done.outcome, "ok");
    assert.doesNotMatch(JSON.stringify(done), /C:/);
    const partial = toSubagentReport({ progress: { lastAssistantText: "halfway" } });
    assert.equal(partial.reply, null);
    assert.equal(partial.progress, "halfway");
  });

  test("history keeps the last 200 well-formed events", () => {
    const events = Array.from({ length: 250 }, (_, i) => ({ at: i, kind: "request", phase: "done" }));
    const out = toSubagentHistory({ events: [...events, { kind: "broken" }] });
    assert.equal(out.length, 200);
    assert.equal(out[0]!.at, 50);
  });

  test("screen text is stripped and capped at 16 KiB", () => {
    assert.equal(toSubagentScreen({ text: "a\r\nb\u0007" }), "a\nb");
    assert.equal(toSubagentScreen({ text: "x".repeat(20_000) }).length, 16 * 1024);
    assert.equal(toSubagentScreen(null), "");
  });
});

// Adapter gửi dạng đã lọc; thiết bị đọc lại đúng dạng đó. Chạy lại bộ lọc thô ở thiết bị từng làm
// mất pane cha, model và câu trả lời — test này giữ hai nửa khớp nhau.
describe("device readers round-trip what the adapter sends", () => {
  const overTheWire = <T>(value: T): unknown => JSON.parse(JSON.stringify(value));

  test("a worker list survives the wire unchanged", () => {
    const sent = toSubagentList({ online: true, workers: [worker] });
    assert.deepEqual(readSubagentList(overTheWire(sent)), sent);
    assert.equal(readSubagentList(overTheWire(sent)).workers[0]!.parentPaneId, "w1-1");
  });

  test("a report keeps its reply and an event keeps its error class", () => {
    const report = toSubagentReport({ requestId: "r1", phase: "delivered", result: { status: "ok", reply: "fixed", error: { class: "rate_limit" } } });
    assert.deepEqual(readSubagentReport(overTheWire(report)), report);
    const events = toSubagentHistory({ events: [{ at: 1, kind: "request", error: { class: "usage_limit" }, by: "user" }] });
    assert.deepEqual(readSubagentHistory(overTheWire({ events })), events);
  });

  test("device readers still refuse junk and strip controls", () => {
    assert.deepEqual(readSubagentList({ workers: [null, { id: 1 }, "x"] }).workers, []);
    const list = readSubagentList({ workers: [{ id: "ab12", role: "rca\u0007", parentPaneId: { evil: true } }] });
    assert.equal(list.workers[0]!.role, "rca");
    assert.equal(list.workers[0]!.parentPaneId, null);
  });
});
