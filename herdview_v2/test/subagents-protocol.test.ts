// Đợt 5: tham số `agents.*` được kiểm ở biên server; bản ghi plugin chỉ đi qua danh sách trắng.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { classify, TUI_READ_METHODS, TUI_WRITE_METHODS } from "../src/lib/protocol/hv.ts";
import {
  isSubagentMethod, parseSubagentCall, readReviewPage, readRunTrace, readSubagentHandoffs, readSubagentHistory, readSubagentList, readSubagentReport, readSubagentUsage, SubagentParamError, toReviewPage, toRunTrace, toRunUsage, toSubagent, toSubagentHandoffs, toSubagentHistory, toSubagentList,
  toSubagentReport, toSubagentScreen, toSubagentUsageList, toTree, toVerification, toVerificationFull, VERIFY_SKIP_KINDS, VERIFY_STATUSES, HANDOFF_PHASES, type SubagentRunEvent,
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
    // `agents.retire` became a real method in ticket 21; a name the protocol never had is still refused.
    assert.throws(() => parseSubagentCall("agents.restore", { id: "3f2a91c1" }), SubagentParamError);
    assert.throws(() => parseSubagentCall("agents.gc", {}), SubagentParamError);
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

// O7-1: cây git của request và VerifyProof. Biên chặn như mọi hàm cùng file: sha 40 hex, hash sha256,
// 5 trạng thái, 5 skipKind, suites ≤ 400, findings ≤ 50, chuỗi cắt 240; không bao giờ đường dẫn máy cha.
const HEAD = "595dceb141a038788efa5578fa73f428de97f50c";
const proof = {
  v: 1, request: { workflowId: "wf-1", workerId: "3f2a91c1-0000-4000-8000-000000000001", requestId: "r-000000000001" }, source: "attach",
  reportHash: `sha256:${"a".repeat(64)}`, headSha: HEAD, dirty: false, at: null, worktree: "/home/someone/repo", exit: 0, dryRun: false,
  ranAt: "2026-12-06T03:12:00.000Z", finishedAt: "2026-12-06T03:20:00.000Z", runner: { node: "v22.23.5", platform: "linux" },
  summary: { pass: 2, fail: 1, timeout: 0, refused: 0, skipped: 1, total: 4 },
  suites: [
    { name: "roster", build: "web", status: "pass", exit: 0, durationMs: 1500, skipKind: null, reason: null },
    { name: "kit", build: null, status: "skipped", exit: null, durationMs: null, skipKind: "builds", reason: "builds kit not in --builds" },
    { name: "s5", build: "web", status: "fail", exit: 1, durationMs: 3000, skipKind: null, reason: "not ok 3 - it renders", log: "/home/someone/logs/s5.log" },
    { name: "odd", build: "web", status: "queued", exit: 0, durationMs: 1, skipKind: "later", reason: "x".repeat(300) },
  ],
  findings: [{ suite: "s5", build: "web", status: "fail", reason: "not ok 3 - it renders", log: "logs/s5-web.log" }, { suite: "", status: "fail" }, "junk"],
  status: "verified", headMatch: true, boundAt: "2026-12-06T03:21:00.000Z",
};
const compactOf = (extra: Record<string, unknown> = {}) => ({ status: "partial", source: "attach", headSha: HEAD, headMatch: false, reportHash: `sha256:${"b".repeat(64)}`, exit: 0,
  summary: { pass: 1, fail: 0, timeout: 0, refused: 0, skipped: 1, total: 2 }, findings: [{ suite: "s5", build: "web", status: "fail", reason: "✖ broke", log: null }], ...extra });

describe("O7-1: the request's tree and its verification", () => {
  test("a request carries its tree (shas or null) and the compact verification, never a local path", () => {
    const view = toSubagent({ ...worker, request: { id: "r1", phase: "settled", tree: { cwd: "C:\\Users\\someone\\repo", branch: "main", headAtStart: HEAD, headAtEnd: "abc", dirtyAtEnd: false }, verification: compactOf() } })!;
    assert.deepEqual(view.request!.tree, { branch: "main", headAtStart: HEAD, headAtEnd: null, dirtyAtEnd: false }, "a short sha is null; cwd never crosses the boundary");
    assert.deepEqual(view.request!.verification, compactOf());
    const json = JSON.stringify(view);
    assert.doesNotMatch(json, /someone|Users/);
    assert.equal(toSubagent({ ...worker, request: { id: "r1", phase: "working" } })!.request!.tree, null, "not read yet: null, not a guess");
    assert.equal(toSubagent({ ...worker, request: { id: "r1", phase: "working", verification: { status: "approved" } } })!.request!.verification!.status, "unbound", "a status outside the five reads as unbound");
    assert.equal(toSubagent({ ...worker, request: { id: "r1", phase: "working", verification: "nope" } })!.request!.verification, null);
  });

  test("the compact form is bounded: a bad hash or sha is null, a malformed summary null, findings cut at 20 and shaped", () => {
    const v = toVerification({ ...compactOf(), reportHash: "sha256:short", headSha: "595dceb1", exit: 1.5, summary: { pass: 1 }, findings: [{ suite: "a", status: "timeout" }, { status: "fail" }, { suite: "b", status: "pass" }, null] })!;
    assert.deepEqual(v, { status: "partial", source: "attach", headSha: null, headMatch: false, reportHash: null, exit: null, summary: null, findings: [{ suite: "a", build: null, status: "timeout", reason: null, log: null }] });
    assert.equal(toVerification({ ...compactOf(), source: "elsewhere" })!.source, null);
    const many = toVerification(compactOf({ findings: Array.from({ length: 40 }, (_, i) => ({ suite: `s${i}`, status: "fail", reason: "r".repeat(300) })) }))!;
    assert.equal(many.findings.length, 20);
    assert.ok(many.findings.every(f => f.reason!.length === 240));
    assert.deepEqual(toVerification({ ...compactOf(), findings: "none" })!.findings, []);
    assert.equal(toVerification("verified"), null);
    assert.equal(toVerification(null), null);
  });

  test("the full form of a report keeps the suites (≤ 400, well-formed rows only) and findings (≤ 50), and drops the worktree path", () => {
    const full = toSubagentReport({ requestId: "r1", phase: "settled", verification: proof, tree: { branch: "main", headAtStart: HEAD, headAtEnd: HEAD, dirtyAtEnd: true, cwd: "/home/someone/repo" } });
    const v = full.verification!;
    assert.equal(v!.v, 1);
    assert.deepEqual(v!.request, { workflowId: "wf-1", workerId: "3f2a91c1-0000-4000-8000-000000000001", requestId: "r-000000000001" });
    assert.equal(v!.status, "verified");
    assert.equal(v!.reportHash, `sha256:${"a".repeat(64)}`);
    assert.equal(v!.dryRun, false);
    assert.deepEqual(v!.runner, { node: "v22.23.5", platform: "linux" });
    assert.equal(v!.ranAt, "2026-12-06T03:12:00.000Z");
    assert.equal(v!.finishedAt, "2026-12-06T03:20:00.000Z");
    assert.deepEqual(v!.suites.map(s => [s.name, s.status, s.skipKind]), [["roster", "pass", null], ["kit", "skipped", "builds"], ["s5", "fail", null]], "a `queued` status is not one of the five: the row is dropped");
    assert.equal(v!.suites[2]!.reason, "not ok 3 - it renders");
    assert.equal(v!.suitesTruncated, false);
    assert.deepEqual(v!.findings, [{ suite: "s5", build: "web", status: "fail", reason: "not ok 3 - it renders", log: "logs/s5-web.log" }]);
    assert.equal(v!.headMatch, true);
    assert.equal(full.tree!.dirtyAtEnd, true);
    const json = JSON.stringify(full);
    assert.doesNotMatch(json, /someone|Users/);
    const cut = toVerificationFull({ ...proof, suites: Array.from({ length: 450 }, (_, i) => ({ name: `s${i}`, status: "pass" })), findings: Array.from({ length: 60 }, (_, i) => ({ suite: `f${i}`, status: "refused" })), suitesTruncated: true })!;
    assert.equal(cut.suites.length, 400);
    assert.equal(cut.suitesTruncated, true);
    assert.equal(cut.findings.length, 50);
    assert.equal(toVerificationFull({ status: "verified" })!.suites.length, 0, "no suite list is an empty one");
    assert.equal(toVerificationFull(null), null);
    assert.equal(toSubagentReport({ requestId: "r1" }).verification, null);
    assert.equal(toSubagentReport({ requestId: "r1" }).tree, null);
  });

  test("the five statuses and skip kinds are the plugin's", () => {
    assert.deepEqual([...VERIFY_STATUSES], ["verified", "partial", "failed", "dry_run", "unbound"]);
    assert.deepEqual([...VERIFY_SKIP_KINDS], ["selected", "builds", "known_fail", "real_fixture", "changed"]);
    assert.deepEqual(toTree({ branch: "x".repeat(300), headAtStart: HEAD, headAtEnd: HEAD.toUpperCase(), dirtyAtEnd: "yes" }), { branch: "x".repeat(240), headAtStart: HEAD, headAtEnd: null, dirtyAtEnd: null });
    assert.equal(toTree("main"), null);
  });

  test("a history event of a verify carries the proof's status as its outcome", () => {
    const [attach, run, request] = toSubagentHistory({ events: [
      { at: 1, kind: "verify", source: "attach", status: "verified" },
      { at: 2, kind: "verify", source: "run", exit: 0, status: "unbound" },
      { at: 3, kind: "request", requestId: "r1", phase: "settled", outcome: "reply" },
    ] });
    assert.deepEqual([attach.outcome, attach.source, run.outcome, request.outcome], ["verified", "attach", "unbound", "reply"]);
  });

  test("O7-4a: a history `request` event carries its requestId, whether it is current and its end — the three are null when absent or malformed, never invented", () => {
    const overTheWire = <T>(value: T): unknown => JSON.parse(JSON.stringify(value));
    const events = toSubagentHistory({ events: [
      { at: 1, kind: "request", requestId: "r1", current: false, endedAt: 2, phase: "settled", outcome: "reply" },
      { at: 3, kind: "request", requestId: "r2", current: true, endedAt: null, phase: "working" },
      { at: 4, kind: "spawn" },
      { at: 5, kind: "request", requestId: 7, current: "yes", endedAt: "soon" },
      { at: 6, kind: "verify", requestId: "r1", status: "verified" },
    ] });
    assert.deepEqual(events.map((e) => [e.requestId, e.current, e.endedAt]), [["r1", false, 2], ["r2", true, null], [null, null, null], [null, null, null], ["r1", null, null]]);
    assert.deepEqual(readSubagentHistory(overTheWire({ events })), events);
  });

  test("both halves read the same shape: a request with tree and verification, and a report with the full proof, survive the wire unchanged", () => {
    const overTheWire = <T>(value: T): unknown => JSON.parse(JSON.stringify(value));
    const sent = toSubagentList({ online: true, workers: [{ ...worker, request: { id: "r1", phase: "settled", tree: { branch: "main", headAtStart: HEAD, headAtEnd: null, dirtyAtEnd: false }, verification: compactOf() } }] });
    assert.deepEqual(readSubagentList(overTheWire(sent)), sent);
    const report = toSubagentReport({ requestId: "r1", verification: proof, tree: { branch: "main", headAtStart: HEAD, headAtEnd: HEAD, dirtyAtEnd: false } });
    assert.deepEqual(readSubagentReport(overTheWire(report)), report);
    const events = toSubagentHistory({ events: [{ at: 1, kind: "verify", source: "attach", status: "partial" }] });
    assert.deepEqual(readSubagentHistory(overTheWire({ events })), events);
  });
});

describe("O7-2: agents.timeline — the params and the trace shape", () => {
  const HEAD_ISO = "2026-12-06T01:00:00.000Z";

  test("it is a read; the id is required, requestId, cursor and limit are checked", () => {
    assert.ok((TUI_READ_METHODS as readonly string[]).includes("agents.timeline"));
    assert.equal(classify("tui", "agents.timeline"), "read");
    assert.deepEqual(parseSubagentCall("agents.timeline", { id: "3f2a" }), { method: "agents.timeline", id: "3f2a" });
    assert.deepEqual(parseSubagentCall("agents.timeline", { id: "3f2a", requestId: "a1b2c3", cursor: "a1b2c3d#0", limit: 20 }), { method: "agents.timeline", id: "3f2a", requestId: "a1b2c3", cursor: "a1b2c3d#0", limit: 20 });
    for (const bad of ["", "a b", "x".repeat(81), "a;b", "a/b\n"]) assert.throws(() => parseSubagentCall("agents.timeline", { id: "3f2a", cursor: bad }), SubagentParamError, JSON.stringify(bad));
    for (const bad of [0, 101, -1, 2.5, "5", null, true]) assert.throws(() => parseSubagentCall("agents.timeline", { id: "3f2a", limit: bad }), SubagentParamError, String(bad));
    assert.throws(() => parseSubagentCall("agents.timeline", { id: "3f2a", requestId: "../../x" }), SubagentParamError);
    assert.throws(() => parseSubagentCall("agents.timeline", { requestId: "a1b2c3" }), SubagentParamError);
  });

  test("toRunTrace bounds a trace: ≤ 100 events, kinds and statuses outside the lists, ISO times or null, numbers ≥ 0 or null, strings cut at 240, never a local path", () => {
    const event = { eventId: "a1#0", kind: "tool", role: "toolResult", toolName: "bash", status: "ok", startAt: HEAD_ISO, endAt: "2026-12-06T01:00:02Z", durationMs: 100, parentEventId: "a1", detailRef: "C:\\Users\\someone\\pi\\s.jsonl#a1" };
    const trace = toRunTrace({
      request: { workflowId: "wf1", workerId: "3f2a91c1-0000-4000-8000-000000000001", requestId: "r1" }, source: "pi-transcript", reason: null,
      usage: { v: 1, complete: true, model: "zai/glm-5.4", thinking: "max", turns: 2, turnsWithoutUsage: 0, inputTokens: 100, outputTokens: 10, cacheReadTokens: 5, cacheWriteTokens: 0, reasoningTokens: 1, totalTokens: 115, cost: { total: 0.02, currency: null, basis: "pi-price-table", fromProvider: false }, contextUsed: 105, contextLimit: 1000000, toolCalls: 1, toolErrors: 0, compactions: 0, startedAt: HEAD_ISO, endedAt: "2026-12-06T01:00:03Z", observedAt: "2026-12-06T01:00:04Z" },
      page: { events: [event,
        { eventId: "k", kind: "compaction", role: null, toolName: null, status: "ok", startAt: "yesterday", endAt: null, durationMs: null, parentEventId: "a1", detailRef: "f#k", tokensBefore: 123456 },
        { eventId: "x", kind: "mystery", status: "ok" }, { kind: "message", status: "ok" }, null, "x",
        { eventId: "m", kind: "model_change", role: null, status: "fine", startAt: null, endAt: null, durationMs: -5, parentEventId: "k", detailRef: "f#m", model: "zai/glm-5.4" }],
        next: "m", truncated: "yes", inFlight: true },
    });
    assert.equal(trace.requestId, "r1");
    assert.equal(trace.workerId, "3f2a91c1-0000-4000-8000-000000000001");
    assert.equal(trace.reason, null);
    assert.equal(trace.page.events.length, 3, "rows without an event id or with a kind outside the list are dropped");
    const [tool, compaction, model] = trace.page.events as [SubagentRunEvent, SubagentRunEvent, SubagentRunEvent];
    assert.deepEqual([tool.kind, tool.role, tool.toolName, tool.status, tool.startAt, tool.durationMs, tool.detailRef], ["tool", "toolResult", "bash", "ok", HEAD_ISO, 100, "s.jsonl#a1"], "a detailRef keeps its file's name, never a directory");
    assert.deepEqual([compaction.kind, compaction.role, compaction.startAt, compaction.endAt, compaction.tokensBefore], ["compaction", null, null, null, 123456]);
    assert.deepEqual([model.kind, model.status, model.durationMs, model.model], ["model_change", "unknown", null, "zai/glm-5.4"]);
    assert.doesNotMatch(JSON.stringify(trace), /Users|home/);
    assert.deepEqual([trace.page.next, trace.page.truncated, trace.page.inFlight], ["m", false, true]);
    const many = toRunTrace({ page: { events: Array.from({ length: 150 }, (_, i) => ({ eventId: `e${i}`, kind: "message", status: "ok" })) } });
    assert.equal(many.page.events.length, 100);
    assert.deepEqual(toRunTrace(null), { requestId: null, workflowId: null, workerId: null, usage: null, page: { events: [], next: null, truncated: false, inFlight: false }, reason: null });
  });

  test("toRunUsage keeps finite non-negative numbers or null, a cost only with a known basis and a total, and flags only when literally true", () => {
    const u = toRunUsage({ v: 1, complete: true, turns: 3, turnsWithoutUsage: 0, totalTokens: 4510, cost: { total: 0.09, basis: "pi-price-table", fromProvider: false }, toolCalls: 2, contextLimit: 1000000 })!;
    assert.deepEqual([u.v, u.complete, u.turns, u.turnsWithoutUsage, u.totalTokens, u.cost, u.contextLimit, u.toolCalls, u.inputTokens, u.model], [1, true, 3, 0, 4510, { total: 0.09, basis: "pi-price-table", fromProvider: false }, 1000000, 2, null, null]);
    assert.deepEqual(toRunUsage({ v: 1, totalTokens: -1, turns: 1.5, cost: { total: 0.5, basis: "vendor", fromProvider: true }, startedAt: "12-06 10:00" }), { v: 1, complete: false, model: null, thinking: null, turns: null, turnsWithoutUsage: null, inputTokens: null, outputTokens: null, cacheReadTokens: null, cacheWriteTokens: null, reasoningTokens: null, totalTokens: null, cost: null, contextUsed: null, contextLimit: null, toolCalls: null, toolErrors: null, compactions: null, startedAt: null, endedAt: null, observedAt: null });
    assert.deepEqual(toRunUsage({ cost: { total: "0.5", basis: "provider" } })!.cost, null);
    assert.deepEqual(toRunUsage({ cost: { total: 0.5, basis: "provider", fromProvider: true } })!.cost, { total: 0.5, basis: "provider", fromProvider: true });
    assert.equal(toRunUsage("junk"), null);
  });

  test("a report carries its usage; the device reads the same trace, usage and report shapes back unchanged", () => {
    const overTheWire = <T>(value: T): unknown => JSON.parse(JSON.stringify(value));
    const usage = { v: 1, complete: true, model: "zai/glm-5.4", turns: 1, turnsWithoutUsage: 0, totalTokens: 5, cost: { total: 0.5, basis: "mixed", fromProvider: false }, toolCalls: 0, startedAt: HEAD_ISO };
    const report = toSubagentReport({ requestId: "r1", result: { status: "reply", reply: "ok" }, usage, proof: { prompt: "secret hash", offset: 12 } });
    assert.deepEqual(report.usage, toRunUsage(usage));
    assert.doesNotMatch(JSON.stringify(report), /secret hash/, "the proof stays in the plugin's report, never in the web's");
    assert.deepEqual(readSubagentReport(overTheWire(report)), report);
    const trace = toRunTrace({ requestId: "r1", usage, page: { events: [{ eventId: "u1", kind: "message", role: "user", status: "ok", startAt: HEAD_ISO, durationMs: 12 }], next: null, truncated: false, inFlight: false }, reason: null });
    assert.deepEqual(readRunTrace(overTheWire(trace)), trace);
    assert.equal(toSubagentReport({}).usage, null);
  });
});

// Adapter gửi dạng đã lọc; thiết bị đọc lại đúng dạng đó. Chạy lại bộ lọc thô ở thiết bị từng làm
// mất pane cha, model và câu trả lời — test này giữ hai nửa khớp nhau.
describe("O7-3: history's handoffs — the edges of a worker, bounded at the boundary", () => {
  const overTheWire = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
  const ISO = "2026-12-06T01:00:01.000Z";
  const edge = (extra: object = {}) => ({ eventId: `dispatched:${ISO}:r1`, workflowId: "wf1", workerId: worker.id, requestId: "r1", fromId: `parent:${worker.parent.terminalId}`, toId: `worker:${worker.id}`, phase: "dispatched", at: ISO, origin: "cli", ...extra });

  test("the phases are the plugin's, in its order — `adopted` right after `dispatched` (A2: a turn typed in the pane)", () => {
    assert.deepEqual([...HANDOFF_PHASES], ["dispatched", "adopted", "replied", "delivery_waiting", "delivery_uncertain", "accepted", "taken_over", "resumed", "closed"]);
  });

  test("an adopted edge — phase `adopted`, origin `pane` — maps whole like a dispatched one; before A4 it fell out of the list", () => {
    const [adopted] = toSubagentHandoffs({ handoffs: [edge({ eventId: `adopted:${ISO}:r1`, phase: "adopted", origin: "pane" })] });
    assert.deepEqual(adopted, { eventId: `adopted:${ISO}:r1`, workflowId: "wf1", workerId: worker.id, requestId: "r1", fromId: "parent:t1", toId: `worker:${worker.id}`, phase: "adopted", at: ISO, origin: "pane",
      waiting: null, outcome: null, note: null, reason: null, forced: false });
    assert.deepEqual(readSubagentHandoffs(overTheWire({ handoffs: [adopted] })), [adopted]);
  });

  test("an edge maps whole — ids, lanes, ISO time or null, origin, and the small codes of its phase — and the device reads the same back", () => {
    const handoffs = toSubagentHandoffs({ events: [{ at: 1, kind: "spawn" }], handoffs: [
      edge(),
      edge({ eventId: `replied:${ISO}:r1`, phase: "replied", at: ISO, origin: "plugin", fromId: `worker:${worker.id}`, toId: `parent:${worker.parent.terminalId}`, outcome: "reply", waiting: null, note: null, reason: null, forced: false }),
      edge({ eventId: `accepted:-:r1`, phase: "accepted", at: null }),
      edge({ eventId: "delivery_waiting:-:r1", phase: "delivery_waiting", at: null, origin: "plugin", waiting: "parent_gone", fromId: `worker:${worker.id}`, toId: `parent:${worker.parent.terminalId}` }),
      edge({ eventId: "resumed:" + ISO + ":-", phase: "resumed", requestId: null, note: "send" }),
      edge({ eventId: "closed:" + ISO + ":-", phase: "closed", requestId: null, origin: "auto", fromId: `worker:${worker.id}`, toId: `parent:${worker.parent.terminalId}`, reason: "pane_gone", forced: true }),
    ] });
    assert.equal(handoffs.length, 6);
    assert.deepEqual(handoffs[0], { eventId: `dispatched:${ISO}:r1`, workflowId: "wf1", workerId: worker.id, requestId: "r1", fromId: "parent:t1", toId: `worker:${worker.id}`, phase: "dispatched", at: ISO, origin: "cli",
      waiting: null, outcome: null, note: null, reason: null, forced: false });
    assert.deepEqual([handoffs[1]!.outcome, handoffs[2]!.at, handoffs[2]!.eventId, handoffs[3]!.waiting, handoffs[4]!.note, handoffs[4]!.requestId, handoffs[5]!.reason, handoffs[5]!.forced, handoffs[5]!.origin],
      ["reply", null, "accepted:-:r1", "parent_gone", "send", null, "pane_gone", true, "auto"]);
    assert.deepEqual(readSubagentHandoffs(overTheWire({ handoffs })), handoffs);
    assert.doesNotMatch(JSON.stringify(handoffs), /wf1.*brief|reply":\s*"\S/, "ids and codes only");
  });

  test("at the boundary: a phase or origin outside the lists drops the edge, a time that is not ISO drops it too (null stays null), strings are cut and cleaned, only the last 200 edges", () => {
    const out = toSubagentHandoffs({ handoffs: [
      edge({ phase: "thinking_change" }),                       // a timeline kind, not a handoff phase
      edge({ origin: "user" }),
      edge({ at: 1_700_000_000 }),                              // epoch ms: the plugin's events, not its handoffs
      edge({ at: "yesterday" }),
      edge({ at: null, fromId: "", toId: "worker:x" }),          // no from lane: not an edge
      edge({ at: undefined, toId: "worker:x", eventId: undefined }), // a missing time is an unknown time; a missing id is the plugin's formula
      edge({ fromId: "parent:" + "t".repeat(500), toId: "worker:x\u0007", outcome: "o".repeat(60), forced: "yes", waiting: "later", eventId: "e".repeat(300) }),
      edge({ phase: "closed", origin: "auto", at: "2026-12-06T01:00:02Z" }),
    ] });
    assert.deepEqual(out.map(e => [e.phase, e.at, e.forced]), [["dispatched", null, false], ["dispatched", ISO, false], ["closed", "2026-12-06T01:00:02Z", false]], "five malformed edges dropped");
    assert.deepEqual([out[1]!.fromId.length, out[1]!.toId, out[1]!.outcome!.length, out[1]!.waiting, out[1]!.eventId.length, out[0]!.eventId], [120, "worker:x", 40, null, 160, "dispatched:-:r1"], "cut at 120/40/160, controls stripped, an unknown waiting is null, the id is rebuilt when missing");
    assert.equal(toSubagentHandoffs({ handoffs: Array.from({ length: 250 }, (_, i) => edge({ eventId: `e${i}`, at: new Date(Date.parse(ISO) + i).toISOString() })) }).length, 200);
    assert.deepEqual([toSubagentHandoffs({ events: [] }), toSubagentHandoffs({ handoffs: "junk" }), toSubagentHandoffs(null)], [[], [], []], "a bundle from before handoffs gives an empty list");
    assert.deepEqual(readSubagentHandoffs({ handoffs: [edge(), null, { phase: "closed" }] }).map(e => e.phase), ["dispatched"]);
  });
});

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

// O9-2 (D11-C1, O9-review-core.md §4): the review index — one row per request the host holds a
// report for, cursor-paged. The params are checked at the server boundary before the plugin is
// touched; the rows are whitelisted like `toSubagent`: no path, no reply, no brief, note cut at 240,
// sha 40 hex or null, decision one of the parent's four.
describe("O9-2: agents.review — the params and the review page shape", () => {
  const HEAD = "595dceb141a038788efa5578fa73f428de97f50c";
  const T0 = 1_764_988_400_000;
  const row = (extra: object = {}) => ({
    requestRef: { workflowId: "wf1", workerId: "3f2a91c1-0000-4000-8000-000000000001", requestId: "3711595e-c865-431a-94aa-e63acde63758" },
    asOf: T0, startedAt: T0 + 1000, endedAt: T0 + 20_000, outcome: "reply", mode: "advisor", role: "advisor",
    delivery: { phase: "accepted", outcome: "reply", acceptedAt: T0 + 30_000 },
    verdict: { decision: "accept", note: "good", at: T0 + 40_000, by: "parent" },
    proof: { status: "verified", headSha: HEAD, headMatch: true, reportHash: `sha256:${"3".repeat(64)}`, exit: 0, source: "run" },
    candidateSha: HEAD, dirtyAtEnd: false, worktreeRef: { branch: "main" }, retired: false, ...extra,
  });

  test("it is a read; cursor and limit are checked, and it takes no worker id", () => {
    assert.ok((TUI_READ_METHODS as readonly string[]).includes("agents.review"));
    assert.equal(classify("tui", "agents.review"), "read");
    assert.deepEqual(parseSubagentCall("agents.review", {}), { method: "agents.review" });
    assert.deepEqual(parseSubagentCall("agents.review", { cursor: "176498801000:3711595e", limit: 20 }), { method: "agents.review", cursor: "176498801000:3711595e", limit: 20 });
    for (const bad of ["", "x", "176498801000", "176498801000:", ":3711595e", "x:3711595e", "x".repeat(81)]) assert.throws(() => parseSubagentCall("agents.review", { cursor: bad }), SubagentParamError, JSON.stringify(bad));
    for (const bad of [0, -1, 201, 2.5, "50", null, true]) assert.throws(() => parseSubagentCall("agents.review", { limit: bad }), SubagentParamError, String(bad));
    assert.deepEqual(parseSubagentCall("agents.review", { id: "3f2a" }), { method: "agents.review" }, "the index is by host: a worker id is not a param of it, and never filters anything");
  });

  test("toReviewPage whitelists the rows: ids, codes, a note cut at 240, a 40-hex sha, one of the four decisions, numbers or null — never a path, reply or brief", () => {
    const page = toReviewPage({
      rows: [row(),
        row({ requestRef: { workflowId: "wf2", workerId: "0f6d3f4e-0000-4000-8000-000000000002", requestId: "4e691948-0000-4000-8000-000000000002" }, startedAt: T0 + 500, endedAt: null, outcome: null, mode: null, role: null,
          delivery: { phase: "pending" }, verdict: null, proof: null, candidateSha: null, dirtyAtEnd: null, worktreeRef: null, retired: true,
          cwd: "/home/someone/repo", brief: "SECRET BRIEF", reply: "SECRET REPLY", retirement: { by: "auto" } })],
      nextCursor: "176498801000:3711595e",
      sourceState: { reports: 246, skipped: 0, live: 1, since: "0.11.0" },
    });
    assert.equal(page.rows.length, 2);
    assert.deepEqual(page.rows[0], row(), "a well-formed row passes through unchanged");
    assert.deepEqual(page.rows[1], {
      requestRef: { workflowId: "wf2", workerId: "0f6d3f4e-0000-4000-8000-000000000002", requestId: "4e691948-0000-4000-8000-000000000002" },
      asOf: T0, startedAt: T0 + 500, endedAt: null, outcome: null, mode: null, role: null,
      delivery: { phase: "pending", outcome: null, acceptedAt: null }, verdict: null, proof: null, candidateSha: null, dirtyAtEnd: null,
      worktreeRef: null, retired: true,
    }, "nothing the report carries beyond the queue's own fields travels");
    assert.equal(page.nextCursor, "176498801000:3711595e");
    assert.deepEqual(page.sourceState, { reports: 246, skipped: 0, live: 1, since: "0.11.0" });
    assert.doesNotMatch(JSON.stringify(page), /SECRET|someone|retirement/);
  });

  test("toReviewPage bounds a hostile page: rows dropped without an id, strings cut, shas and hashes checked, statuses forced to the five, nextCursor only in its own shape, at most 200 rows", () => {
    const long = "x".repeat(600);
    const page = toReviewPage({
      rows: [null, "x", {}, { requestRef: null },
        row({ verdict: { decision: "promote", note: long, at: "soon", by: long }, proof: { status: "mystery", source: "elsewhere", headSha: "abc", headMatch: "yes", reportHash: "not-a-hash", exit: 1.5 }, candidateSha: "zzz", dirtyAtEnd: "no", worktreeRef: { branch: long }, delivery: { phase: long }, role: long, mode: long, outcome: long }),
        row({ asOf: "now", startedAt: "soon", endedAt: "later" })],
      nextCursor: "not a cursor",
      sourceState: { reports: -1, skipped: "2", live: 1.5, since: long },
    });
    assert.equal(page.rows.length, 2, "rows without a requestRef never reach the device");
    const [judged, odd] = page.rows as [ReturnType<typeof Object>, ReturnType<typeof Object>];
    const first = page.rows[0]!;
    assert.equal(first.verdict!.decision, null, "a decision outside the parent's four is null, never invented");
    assert.equal(first.verdict!.note!.length, 240, "the note is cut at 240");
    assert.equal(first.verdict!.at, null);
    assert.equal(first.verdict!.by!.length <= 40, true);
    assert.deepEqual(first.proof, { status: "unbound", source: null, headSha: null, headMatch: null, reportHash: null, exit: null }, "an unknown status reads unbound; sha, hash and exit are checked");
    assert.equal(first.candidateSha, null);
    assert.equal(first.dirtyAtEnd, null);
    assert.equal(first.worktreeRef!.branch!.length, 80);
    assert.equal(first.delivery!.phase!.length, 40);
    assert.equal(first.role!.length, 40);
    assert.equal(first.mode!.length, 40);
    assert.equal(first.outcome!.length, 40);
    const second = page.rows[1]!;
    assert.deepEqual([second.asOf, second.startedAt, second.endedAt], [null, null, null], "times are numbers or null, never strings");
    assert.equal(page.nextCursor, null, "a nextCursor outside the cursor shape is null, not passed through");
    assert.deepEqual(page.sourceState, { reports: 0, skipped: 0, live: 0, since: null }, "counts are whole numbers or 0");
    const many = toReviewPage({ rows: Array.from({ length: 250 }, () => row({})) });
    assert.equal(many.rows.length, 200);
    assert.deepEqual(toReviewPage(null), { rows: [], nextCursor: null, sourceState: { reports: 0, skipped: 0, live: 0, since: null } });
    const flat = toReviewPage({ rows: [row({})] });
    assert.deepEqual(readReviewPage(JSON.parse(JSON.stringify({ rows: [row({})] }))), flat, "the device reads the same page back");
  });
});

// learn-usage 05: `agents.usage` — one read per worker, the reader bounds it at the device (wrong shapes → empty/null).
describe("learn-usage 05: agents.usage — the params and the reader", () => {
  const ISO = "2026-12-06T01:00:01.000Z";
  const usageRow = (extra: object = {}) => ({ requestId: "a1b2c3d4", startedAt: ISO, endedAt: ISO, usage: { v: 1, complete: true, model: "zai/glm-5.4", totalTokens: 270, cost: { total: 0.02, basis: "pi-price-table", fromProvider: false } }, reason: null, ...extra });

  test("it is a read; the id is required", () => {
    assert.ok((TUI_READ_METHODS as readonly string[]).includes("agents.usage"));
    assert.equal(classify("tui", "agents.usage"), "read");
    assert.deepEqual(parseSubagentCall("agents.usage", { id: "3f2a" }), { method: "agents.usage", id: "3f2a" });
    assert.throws(() => parseSubagentCall("agents.usage", {}), SubagentParamError);
    assert.throws(() => parseSubagentCall("agents.usage", { id: "../x" }), SubagentParamError);
  });

  test("toSubagentUsageList whitelists the rows: ids, ISO times or null, usage through toRunUsage, a reason cut at 40, never a path", () => {
    const list = toSubagentUsageList({
      workerId: "3f2a91c1-0000-4000-8000-000000000001",
      requests: [usageRow(),
        usageRow({ requestId: "b2c3d4e5", usage: null, reason: "no_proof", startedAt: "yesterday", endedAt: null, cwd: "/home/someone/repo", reply: "SECRET" }),
        null, "x", { requestId: "" }, { usage: usageRow().usage }],
      sum: { v: 1, complete: false, totalTokens: 270, cost: { total: 0.02, basis: "pi-price-table" } },
      partial: { requests: 1, reason: "no_proof" },
    });
    assert.equal(list.workerId, "3f2a91c1-0000-4000-8000-000000000001");
    assert.equal(list.requests.length, 2, "rows without an id are dropped");
    assert.deepEqual(list.requests[0], { requestId: "a1b2c3d4", startedAt: ISO, endedAt: ISO, usage: toRunUsage(usageRow().usage), reason: null });
    assert.deepEqual(list.requests[1], { requestId: "b2c3d4e5", startedAt: null, endedAt: null, usage: null, reason: "no_proof" });
    assert.doesNotMatch(JSON.stringify(list), /SECRET|someone/, "nothing the report carried beyond the list's own fields travels");
    assert.equal(list.sum!.complete, false);
    assert.equal(list.sum!.totalTokens, 270);
    assert.deepEqual(list.partial, { requests: 1, reason: "no_proof" });
  });

  test("toSubagentUsageList refuses junk: wrong shapes are an empty list and a null sum, and at most 200 rows", () => {
    const empty = { workerId: null, requests: [], sum: null, partial: null };
    for (const junk of [null, undefined, "x", 42, [], {}]) assert.deepEqual(toSubagentUsageList(junk), empty, JSON.stringify(junk));
    assert.deepEqual(toSubagentUsageList({ requests: "junk", sum: "junk", partial: "junk", workerId: 7 }), empty);
    assert.deepEqual(toSubagentUsageList({ requests: [usageRow()], partial: { requests: 0, reason: "x" } }).partial, null, "a zero count is no partial");
    assert.deepEqual(toSubagentUsageList({ requests: [usageRow()], partial: { requests: -1, reason: "x" } }).partial, null);
    assert.deepEqual(toSubagentUsageList({ requests: [usageRow()], partial: { requests: 2.7, reason: "x".repeat(200) } }).partial, { requests: 2, reason: "x".repeat(120) });
    assert.equal(toSubagentUsageList({ requests: Array.from({ length: 250 }, (_, i) => usageRow({ requestId: `r${i}` })) }).requests.length, 200);
    const long = usageRow({ requestId: "r".repeat(200), reason: "s".repeat(100) });
    const cut = toSubagentUsageList({ requests: [long] }).requests[0]!;
    assert.deepEqual([cut.requestId!.length, cut.reason!.length], [64, 40]);
    const flat = toSubagentUsageList({ workerId: "w", requests: [usageRow()], sum: usageRow().usage, partial: null });
    assert.deepEqual(readSubagentUsage(JSON.parse(JSON.stringify(flat))), flat, "the device reads the same list back");
  });
});
