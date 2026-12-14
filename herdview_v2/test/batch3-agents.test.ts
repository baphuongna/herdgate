// Ticket 21 (Batch 3): agent control from the web — protocol parsing and whitelist readers for the new RPCs.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseSubagentCall, readSubagentDelegated, readSubagentDone, readSubagentRecall, readSubagentReply, readSubagentResults, readSubagentView,
  toSubagentDelegated, toSubagentDone, toSubagentRecall, toSubagentResults, toSubagentView,
  SubagentParamError, isSubagentMethod,
} from "../src/lib/protocol/subagents.ts";

const refuses = (fn: () => unknown, re: RegExp): void => assert.throws(fn, (error: unknown) => error instanceof SubagentParamError && re.test(error.message));

test("agents.delegate takes a full parent pane, a workflow and a brief; nothing else is trusted", () => {
  const parent = { pane: "w1:p1", workspace: "w1", terminal: "t1", tab: "tab1" };
  const call = parseSubagentCall("agents.delegate", { parent, mode: "committee", text: "Find the root cause", branch: "fix/x", base: "main", setup: "npm ci", space: true, keep: true, model: "openai/gpt-5", thinking: "high" });
  assert.deepEqual(call, { method: "agents.delegate", parent, mode: "committee", text: "Find the root cause", branch: "fix/x", base: "main", setup: "npm ci", space: true, keep: true, model: "openai/gpt-5", thinking: "high" });
  refuses(() => parseSubagentCall("agents.delegate", { mode: "advisor", text: "x" }), /parent\.pane/);
  refuses(() => parseSubagentCall("agents.delegate", { parent: { ...parent, workspace: "" }, mode: "advisor", text: "x" }), /parent\.workspace/);
  refuses(() => parseSubagentCall("agents.delegate", { parent: { ...parent, tab: "a\u0000b" }, mode: "advisor", text: "x" }), /parent\.tab/);
  refuses(() => parseSubagentCall("agents.delegate", { parent, mode: "worker", text: "x" }), /mode must/);
  refuses(() => parseSubagentCall("agents.delegate", { parent, mode: "advisor", text: "  " }), /nonempty/);
  refuses(() => parseSubagentCall("agents.delegate", { parent, mode: "advisor", text: "x", branch: "-bad" }), /branch/);
  refuses(() => parseSubagentCall("agents.delegate", { parent, mode: "advisor", text: "x", base: "main" }), /base needs branch/);
  refuses(() => parseSubagentCall("agents.delegate", { parent, mode: "advisor", text: "x", setup: "npm ci" }), /setup prepares/);
  refuses(() => parseSubagentCall("agents.delegate", { parent, mode: "advisor", text: "x", model: "no-slash" }), /model/);
  refuses(() => parseSubagentCall("agents.delegate", { parent, mode: "advisor", text: "x", thinking: "ultra" }), /thinking/);
});

test("verdict, forget, retire, verify and recall are validated at the server edge", () => {
  assert.deepEqual(parseSubagentCall("agents.verdict", { id: "3f2a91c1", decision: "need evidence", note: "cite the file", requestId: "abcd1234" }),
    { method: "agents.verdict", id: "3f2a91c1", decision: "need evidence", note: "cite the file", requestId: "abcd1234" });
  refuses(() => parseSubagentCall("agents.verdict", { id: "3f2a91c1", decision: "maybe", note: "" }), /decision/);
  refuses(() => parseSubagentCall("agents.verdict", { id: "3f2a91c1", decision: "accept", note: "x\u0000y" }), /note/);
  assert.deepEqual(parseSubagentCall("agents.forget", { id: "3f2a91c1", note: "stale" }), { method: "agents.forget", id: "3f2a91c1", note: "stale", dryRun: false });
  assert.deepEqual(parseSubagentCall("agents.retire", { id: "3f2a91c1" }), { method: "agents.retire", id: "3f2a91c1" });
  assert.deepEqual(parseSubagentCall("agents.verify", { id: "3f2a91c1", command: ["npm", "test", "--", "{out}"] }),
    { method: "agents.verify", id: "3f2a91c1", command: ["npm", "test", "--", "{out}"] });
  refuses(() => parseSubagentCall("agents.verify", { id: "3f2a91c1", attach: "relative/dir" }), /absolute/);
  refuses(() => parseSubagentCall("agents.verify", { id: "3f2a91c1", command: [""] }), /command/);
  assert.deepEqual(parseSubagentCall("agents.recall", { id: "3f2a91c1", mode: "range", from: 3, to: 9 }), { method: "agents.recall", id: "3f2a91c1", mode: "range", from: 3, to: 9 });
  refuses(() => parseSubagentCall("agents.recall", { id: "3f2a91c1", mode: "range", from: 9, to: 3 }), /not be before/);
  refuses(() => parseSubagentCall("agents.recall", { id: "3f2a91c1", mode: "range", from: 3 }), /both from and to/);
  refuses(() => parseSubagentCall("agents.recall", { id: "3f2a91c1", mode: "expand", ids: [1, "2"] }), /ids/);
  refuses(() => parseSubagentCall("agents.recall", { id: "3f2a91c1", mode: "query" }), /query needs text/);
  assert.deepEqual(parseSubagentCall("agents.view", { id: "3f2a91c1", view: "log", n: 20 }), { method: "agents.view", id: "3f2a91c1", view: "log", stat: false, n: 20 });
  refuses(() => parseSubagentCall("agents.view", { id: "3f2a91c1", view: "status" }), /view must/);
  refuses(() => parseSubagentCall("agents.view", { id: "3f2a91c1", view: "diff", base: "--;rm" }), /base must/);
});

test("the write set is exactly what the plugin's own parent Pi can do; reads stay readable with `read` scope", () => {
  for (const method of ["agents.delegate", "agents.verdict", "agents.forget", "agents.retire", "agents.verify"]) assert.ok(isSubagentMethod(method), method);
  for (const method of ["agents.results", "agents.reply", "agents.recall", "agents.view"]) assert.ok(isSubagentMethod(method), method);
  assert.equal(isSubagentMethod("agents.restore"), false);
  assert.equal(isSubagentMethod("agents.gc"), false);
});

test("results, reply, recall, view and done records are read back through the whitelist: no host paths travel", () => {
  const results = readSubagentResults({
    online: true, waiting: 1,
    workers: [{ id: "3f2a91c1", role: "rca", status: "idle", reportPath: "/home/u/.local/state/x.json", transcriptPath: "/home/u/secret.jsonl",
      request: { requestId: "abcd1234", phase: "settled", outcome: "reply", result: { reply: "FINDINGS\nok", truncated: false }, progress: { lastAssistantText: "" }, reportPath: "/home/u/x", transcriptPath: "/home/u/y",
        verdict: { decision: "accept", note: "good" }, verification: { status: "verified", source: "run" }, retirement: null, delivery: { phase: "delivered", outcome: "accepted" } } }],
  });
  assert.equal(results.waiting, 1);
  assert.equal(results.answers[0]!.reply, "FINDINGS\nok");
  assert.equal(results.answers[0]!.verdict?.decision, "accept");
  assert.equal(results.answers[0]!.proof?.status, "verified");
  assert.equal(JSON.stringify(results).includes("/home/u"), false);

  const reply = readSubagentReply({ workerId: "3f2a91c1", requestId: "abcd1234", status: "reply", source: "registry", verified: true, reply: "whole", reportPath: "/home/u/r.json" });
  assert.deepEqual(reply, { workerId: "3f2a91c1", requestId: "abcd1234", phase: null, status: "reply", source: "registry", verified: true, reply: "whole", truncated: false, reason: null });

  const recall = readSubagentRecall({ workerId: "3f2a91c1", mode: "touched", entryCount: 12, read: [{ n: 3, path: "src/a.ts", tool: "read" }], modified: [{ n: 7, path: "/home/u/repo/src/b.ts" }], created: [], commits: [{ n: 9, sha: "3f2a91c1ab", subject: "fix: x" }] });
  assert.equal(recall.mode, "touched");
  if (recall.mode === "touched") {
    assert.equal(recall.modified[0]!.path, "src/b.ts");
    assert.equal(recall.commits[0]!.sha, "3f2a91c1ab");
  }

  const view = readSubagentView({ workerId: "3f2a91c1", path: "/home/u/wt", branch: "fix/x", base: "HEAD", text: "diff --git a/x b/x\n" }, "diff");
  assert.equal(view.text, "diff --git a/x b/x\n");
  assert.equal(JSON.stringify(view).includes("/home/u"), false);

  const done = readSubagentDone({ ok: true, changed: true, worker: { id: "3f2a91c1", role: "rca", status: "closed", createdAt: 1, cwd: "/home/u/wt", parent: { paneId: "w1:p1" }, profile: {}, request: null, log: [] }, verification: { status: "failed", source: "run", exit: 1 }, out: "/home/u/out" });
  assert.equal(done.ok, true);
  assert.equal(done.verification?.status, "failed");
  assert.equal(JSON.stringify(done).includes("/home/u"), false);

  const delegated = readSubagentDelegated({ ok: true, workflowId: "wf-1", workers: [{ id: "3f2a91c1", role: "rca", status: "planned", createdAt: 1, cwd: "/home/u/wt", parent: { paneId: "w1:p1" }, profile: {}, request: null, log: [] }] });
  assert.equal(delegated.workers.length, 1);
  assert.equal(JSON.stringify(delegated).includes("/home/u"), false);
});

test("real plugin shapes survive the two-step adapter -> wire -> device roundtrip", () => {
  const wire = <T>(v: T): unknown => JSON.parse(JSON.stringify(v));

  // Real `control.results()` returns `{ workers: [...] }` with object `retirement` and `progress`;
  // adapter sends `{ answers: [...] }`; device reads `answers` back intact.
  const pluginResults = {
    online: true, waiting: 1,
    workers: [{
      id: "3f2a91c1", role: "handoff", status: "idle",
      request: {
        requestId: "req-1", phase: "settled",
        result: { status: "reply", reply: "REAL_REPLY", truncated: false, replyPath: "/tmp/secret" },
        progress: { lastAssistantText: "partial" },
        retirement: { phase: "closed", by: "parent", reason: "forgotten" },
        delivery: { phase: "accepted" },
      },
    }],
  };
  const onWireResults = toSubagentResults(pluginResults);
  const onDeviceResults = readSubagentResults(wire(onWireResults));
  assert.deepEqual(onDeviceResults, onWireResults);
  assert.equal(onDeviceResults.answers.length, 1);
  assert.equal(onDeviceResults.answers[0]!.reply, "REAL_REPLY");
  assert.equal(onDeviceResults.answers[0]!.outcome, "reply");
  assert.equal(onDeviceResults.answers[0]!.retired, true);
  assert.equal(onDeviceResults.answers[0]!.progress, "partial");
  assert.equal(JSON.stringify(onDeviceResults).includes("/tmp/secret"), false);

  // Real `recall.mjs` wraps file lists in `{ files: [...] }`, names commit hashes `hash`, and puts worker in `worker.id`.
  const pluginRecall = {
    worker: { id: "3f2a91c1", role: "handoff" },
    mode: "touched", entryCount: 4,
    read: { files: [{ n: 2, path: "/home/u/wt/src/a.ts" }] },
    modified: { files: [{ n: 3, path: "/home/u/wt/src/b.ts" }] },
    created: { files: [{ n: 4, path: "/home/u/wt/src/c.ts" }] },
    commits: [{ n: 4, hash: "101a719", subject: "fix: wire" }],
  };
  const onWireRecall = toSubagentRecall(pluginRecall);
  const onDeviceRecall = readSubagentRecall(wire(onWireRecall));
  assert.deepEqual(onDeviceRecall, onWireRecall);
  assert.equal(onDeviceRecall.workerId, "3f2a91c1");
  if (onDeviceRecall.mode === "touched") {
    assert.equal(onDeviceRecall.read[0]!.path, "src/a.ts");
    assert.equal(onDeviceRecall.modified[0]!.path, "src/b.ts");
    assert.equal(onDeviceRecall.created[0]!.path, "src/c.ts");
    assert.equal(onDeviceRecall.commits[0]!.sha, "101a719");
  }

  // Real `control.view` puts `worker.id` (not `workerId`).
  const onWireView = toSubagentView({ worker: { id: "3f2a91c1" }, path: "/home/u/wt", branch: "main", base: "HEAD", text: "+ok\n" }, "diff");
  assert.deepEqual(readSubagentView(wire(onWireView), "diff"), onWireView);
  assert.equal(onWireView.workerId, "3f2a91c1");

  // Flattened `worker` in done / delegated keeps `parentPaneId` and `model` across the second read.
  const pluginWorker = { id: "3f2a91c1", role: "handoff", status: "idle", parent: { paneId: "w1:p1", tabId: "t1" }, sessionModel: { model: "zai/glm-5.4" }, request: null };
  const onWireDone = toSubagentDone({ ok: true, changed: true, worker: pluginWorker });
  const onDeviceDone = readSubagentDone(wire(onWireDone));
  assert.equal(onDeviceDone.worker?.parentPaneId, "w1:p1");
  assert.equal(onDeviceDone.worker?.model, "zai/glm-5.4");
  const onWireDelegated = toSubagentDelegated({ ok: true, workflowId: "wf-1", workers: [pluginWorker] });
  const onDeviceDelegated = readSubagentDelegated(wire(onWireDelegated));
  assert.equal(onDeviceDelegated.workers[0]?.parentPaneId, "w1:p1");
  assert.equal(onDeviceDelegated.workers[0]?.model, "zai/glm-5.4");
});
