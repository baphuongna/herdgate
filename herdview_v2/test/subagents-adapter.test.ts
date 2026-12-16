// Đợt 5: adapter gọi đúng thao tác của plugin, luôn đóng Store, và lỗi không lộ đường dẫn máy.
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, test } from "node:test";
import { createSubagents, pluginEnv, type PluginModules } from "../adapter/subagents.ts";
import { TuiBackend } from "../adapter/tui-backend.ts";
import { AdapterError } from "../adapter/types.ts";

interface Call { op: string; args: unknown[] }

function fakePlugin(overrides: Partial<{ run: (...args: unknown[]) => Promise<unknown>; paths: () => Promise<{ config: string; state: string }>; report: (...args: unknown[]) => Promise<unknown>; status: () => Promise<unknown>; trace: (...args: unknown[]) => Promise<unknown>; usage: (...args: unknown[]) => Promise<unknown>; reviewIndex: (...args: unknown[]) => Promise<unknown>; history: (...args: unknown[]) => Promise<unknown> }> = {}) {
  const calls: Call[] = [];
  let closed = 0;
  let envSeen: NodeJS.ProcessEnv | null = null;
  const modules: PluginModules = {
    client: (env) => { envSeen = env; return { herdr: true }; },
    paths: overrides.paths ?? (async () => ({ config: "C:\\cfg", state: "C:\\state" })),
    Store: class { close() { closed += 1; } },
    databasePath: (state) => `${state}\\workers.sqlite`,
    controller: () => ({
      ...(overrides.trace ? { trace: async (...args: unknown[]) => overrides.trace!(...args) } : {}),
      ...(overrides.usage ? { usage: async (...args: unknown[]) => overrides.usage!(...args) } : {}),
      ...(overrides.reviewIndex ? { reviewIndex: async (...args: unknown[]) => overrides.reviewIndex!(...args) } : {}),
      status: async () => { calls.push({ op: "status", args: [] }); return overrides.status ? overrides.status() : { online: true, workers: [{ id: "3f2a91c1", role: "advisor", status: "idle", cwd: "C:\\home" }] }; },
      report: async (...args) => { calls.push({ op: "report", args }); return overrides.report ? overrides.report(...args) : { requestId: "r1", result: { status: "ok", reply: "done" } }; },
      history: async (...args) => { calls.push({ op: "history", args }); return overrides.history ? overrides.history(...args) : { events: [{ at: 1, kind: "spawn" }] }; },
      run: async (...args) => {
        calls.push({ op: "run", args });
        if (overrides.run) return overrides.run(...args);
        return args[0] === "read" ? { text: "screen" } : { ok: true, worker: { id: "3f2a91c1", role: "advisor", status: "idle" } };
      },
    }),
  };
  return { modules, calls, closed: () => closed, env: () => envSeen };
}

const make = (plugin: ReturnType<typeof fakePlugin>, socketPath: string | null = "\\\\.\\pipe\\herdr") =>
  createSubagents({ socketPath, env: { HERDR_PLUGIN_ID: "x", HERDR_PLUGIN_STATE_DIR: "C:\\leak", PATH: "p" }, load: async () => plugin.modules });

describe("createSubagents", () => {
  test("list maps to status() and whitelists the workers", async () => {
    const plugin = fakePlugin();
    const out = await make(plugin).call("agents.list", {}) as { online: boolean; workers: { id: string }[] };
    assert.equal(out.online, true);
    assert.equal(out.workers[0]!.id, "3f2a91c1");
    assert.doesNotMatch(JSON.stringify(out), /home/);
    assert.equal(plugin.closed(), 1);
  });

  test("the plugin sees this session's socket and never the plugin-run markers", async () => {
    const plugin = fakePlugin();
    await make(plugin).call("agents.list", {});
    const env = plugin.env()!;
    assert.equal(env["HERDR_SOCKET_PATH"], "\\\\.\\pipe\\herdr");
    assert.equal(env["HERDR_PLUGIN_ID"], undefined);
    assert.equal(env["HERDR_PLUGIN_STATE_DIR"], undefined);
  });

  test("each write maps to the matching plugin command", async () => {
    const plugin = fakePlugin();
    const api = make(plugin);
    await api.call("agents.send", { id: "3f2a", text: "go on", replace: true });
    await api.call("agents.interrupt", { id: "3f2a" });
    await api.call("agents.close", { id: "3f2a", yes: true });
    await api.call("agents.hold", { id: "3f2a", mode: "until", until: "13:30" });
    await api.call("agents.hold", { id: "3f2a", mode: "next-result" });
    await api.call("agents.unhold", { id: "3f2a" });
    assert.deepEqual(plugin.calls.map((call) => call.args), [
      ["send", "3f2a", "go on", { replace: true }],
      ["interrupt", "3f2a"],
      ["close", "3f2a", undefined, { yes: true }],
      ["hold", "3f2a", undefined, { args: ["until", "13:30"] }],
      ["hold", "3f2a", undefined, { args: ["next-result"] }],
      ["unhold", "3f2a"],
    ]);
    assert.equal(plugin.closed(), 6);
  });

  test("reads return report, history and screen", async () => {
    const api = make(fakePlugin());
    assert.equal((await api.call("agents.report", { id: "3f2a" }) as { reply: string }).reply, "done");
    assert.equal((await api.call("agents.history", { id: "3f2a" }) as { events: unknown[] }).events.length, 1);
    assert.deepEqual(await api.call("agents.read", { id: "3f2a" }), { text: "screen" });
  });

  test("O7-3: a history's handoff edges reach the device mapped beside its events; a plugin from before them gives an empty list", async () => {
    const ISO = "2026-12-06T01:00:01.000Z";
    const handoffs = [{ eventId: `dispatched:${ISO}:r1`, workflowId: "wf1", workerId: "3f2a91c1", requestId: "r1", fromId: "parent:t1", toId: "worker:3f2a91c1", phase: "dispatched", at: ISO, origin: "cli" },
      { eventId: "closed:" + ISO + ":-", phase: "closed", requestId: null, fromId: "worker:3f2a91c1", toId: "parent:t1", at: ISO, origin: "auto", reason: "pane_gone", brief: "NEVER" }, { phase: "handed_over", at: ISO, fromId: "a", toId: "b", origin: "cli" }];
    const out = await make(fakePlugin({ history: async () => ({ events: [{ at: 1, kind: "spawn" }], handoffs }) })).call("agents.history", { id: "3f2a" }) as { events: unknown[]; handoffs: { phase: string; reason: string | null }[] };
    assert.equal(out.events.length, 1);
    assert.deepEqual(out.handoffs.map(e => [e.phase, e.reason]), [["dispatched", null], ["closed", "pane_gone"]]);
    const before = await make(fakePlugin()).call("agents.history", { id: "3f2a" }) as { handoffs: unknown[] };
    assert.deepEqual(before.handoffs, []);
  });

  test("O7-1: a report's whole verification and the request's tree reach the device mapped; a list carries the compact form; never a local path", async () => {
    const HEAD = "595dceb141a038788efa5578fa73f428de97f50c";
    const proof = { v: 1, request: { workflowId: "wf1", workerId: "3f2a91c1", requestId: "r1" }, source: "attach", reportHash: `sha256:${"a".repeat(64)}`, headSha: HEAD, dirty: false,
      at: null, worktree: "C:\\home\\someone\\repo", exit: 0, dryRun: false, ranAt: "2026-12-06T03:12:00.000Z", finishedAt: null, runner: null,
      summary: { pass: 1, fail: 0, timeout: 0, refused: 0, skipped: 0, total: 1 },
      suites: [{ name: "roster", build: "web", status: "pass", exit: 0, durationMs: 1, skipKind: null, reason: null }], findings: [], status: "verified", headMatch: true, boundAt: "2026-12-06T03:21:00.000Z" };
    const plugin = fakePlugin({ report: async () => ({ requestId: "r1", phase: "settled", verification: proof, tree: { cwd: "C:\\home\\someone\\repo", branch: "main", headAtStart: HEAD, headAtEnd: HEAD, dirtyAtEnd: false } }) });
    const out = await make(plugin).call("agents.report", { id: "3f2a" }) as { verification: { status: string; suites: unknown[]; worktree?: unknown }; tree: unknown };
    assert.deepEqual([out.verification.status, out.verification.suites.length], ["verified", 1]);
    assert.ok(!("worktree" in out.verification), "the run's worktree path stays on the machine");
    assert.deepEqual(out.tree, { branch: "main", headAtStart: HEAD, headAtEnd: HEAD, dirtyAtEnd: false });
    assert.doesNotMatch(JSON.stringify(out), /someone|Users/);
    assert.equal(plugin.closed(), 1);
    const compact = { status: "partial", source: "run", headSha: HEAD, headMatch: false, reportHash: `sha256:${"b".repeat(64)}`, exit: 0, summary: { pass: 1, fail: 0, timeout: 0, refused: 0, skipped: 1, total: 2 }, findings: [] };
    const listed = fakePlugin({ status: async () => ({ online: true, workers: [{ id: "3f2a91c1", role: "advisor", status: "idle", cwd: "C:\\home", request: { id: "r1", phase: "settled", verification: compact } }] }) });
    const list = await make(listed).call("agents.list", {}) as { workers: { request: { verification: { status: string; findings: unknown[] } | null; tree: unknown } | null }[] };
    assert.deepEqual(list.workers[0]!.request!.verification, compact);
    assert.equal(list.workers[0]!.request!.tree, null);
    assert.doesNotMatch(JSON.stringify(list), /someone|Users/);
    assert.equal(listed.closed(), 1);
  });

  test("O7-2: agents.timeline maps to control.trace (the plugin's name) with only the options given, and the result is bounded; a bundle without the trace is a missing feature, not a crash", async () => {
    const seen: unknown[][] = [];
    const withTimeline = fakePlugin({ trace: async (...args) => { seen.push(args); return { request: { workflowId: "wf", workerId: "3f2a91c1", requestId: "r1" }, usage: { v: 1, turns: 2, totalTokens: 5 }, page: { events: [{ eventId: "a1", kind: "message", role: "assistant", status: "ok", startAt: "2026-12-06T01:00:00.000Z", detailRef: "C:\\home\\s.jsonl#a1" }], next: "a1", truncated: false, inFlight: false }, reason: null }; } });
    const out = await make(withTimeline).call("agents.timeline", { id: "3f2a", cursor: "u1", limit: 10 }) as { requestId: string; usage: { turns: number } | null; page: { events: { detailRef: string }[]; next: string | null } };
    assert.deepEqual(seen, [["3f2a", { cursor: "u1", limit: 10 }]]);
    assert.deepEqual([out.requestId, out.usage?.turns, out.page.events.length, out.page.next], ["r1", 2, 1, "a1"]);
    assert.doesNotMatch(JSON.stringify(out), /home/);
    await make(withTimeline).call("agents.timeline", { id: "3f2a", requestId: "a1b2c3" });
    assert.deepEqual(seen[1], ["3f2a", { requestId: "a1b2c3" }]);
    assert.equal(out.page.events[0]!.detailRef, "s.jsonl#a1", "the file's name only");
    assert.equal(withTimeline.closed(), 2);
    // An installed bundle from before traces: the control object has no `trace`.
    const old = fakePlugin();
    await assert.rejects(make(old).call("agents.timeline", { id: "3f2a" }), (error: unknown) => error instanceof AdapterError && error.code === "subagents_unavailable" && /no trace yet: install the new bundle/.test(error.message));
    assert.equal(old.closed(), 1, "the store still closes");
    await assert.rejects(make(old).call("agents.timeline", { id: "3f2a", cursor: "bad id" }), (error: unknown) => error instanceof AdapterError && error.code === "invalid_params");
  });

  test("contract: every method the adapter probes by name is on the real plugin's controller (plugin/agents/server/control.mjs of this repo)", async () => {
    // The fake above answers whatever name it is given; only the real module can say which names exist. From O7-2 to
    // A4 the adapter called `control.timeline`, a name the plugin never had (it is `trace`), so `agents.timeline`
    // failed on a real host with "install the new bundle" while every test with the fake passed.
    const dir = await mkdtemp(join(tmpdir(), "hv-contract-"));
    const plugin = await import(pathToFileURL(join(fileURLToPath(new URL("../..", import.meta.url)), "plugin", "agents", "server", "control.mjs")).href) as {
      controller: (herdr: unknown, store: unknown, dirs: { config: string; state: string }, selection: Record<string, unknown>) => Record<string, unknown>;
    };
    const control = plugin.controller({ snapshot: async () => ({ workspaces: [], panes: [], agents: [] }) }, {}, { config: dir, state: dir }, {});
    // The names come from the adapter's own source, so a rename on either side fails here rather than on a real host.
    const source = (await readFile(fileURLToPath(new URL("../adapter/subagents.ts", import.meta.url)), "utf8")).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    const probed = [...new Set([...source.matchAll(/\bcontrol\.([A-Za-z]+)\b/g)].map((m) => m[1]!))].filter((name) => !["controller", "mjs"].includes(name)).sort();
    assert.deepEqual(probed, ["forget", "history", "milestoneIndex", "recall", "reply", "report", "results", "reviewIndex", "run", "start", "status", "trace", "usage", "verdict", "verify", "view"], "the names the adapter probes");
    for (const name of probed) assert.equal(typeof control[name], "function", `the plugin controller must expose ${name}`);
  });

  test("learn-usage 05: agents.usage maps to control.usage with the worker id; the list is whitelisted and bounded; a bundle without the list is a missing feature", async () => {
    const seen: unknown[][] = [];
    const withUsage = fakePlugin({ usage: async (...args) => {
      seen.push(args);
      return { worker: { id: "3f2a91c1", secret: "PRIVATE" }, workerId: "3f2a91c1", sum: { v: 1, turns: 4, totalTokens: 5900, cost: { total: 0.12, currency: null, basis: "pi-price-table", fromProvider: false }, contextUsed: 1500, contextLimit: 200000, complete: true, homePath: "C:\\home\\someone" },
        requests: [{ requestId: "r1", startedAt: "2026-12-06T03:00:00.000Z", endedAt: "2026-12-06T03:01:00.000Z", usage: { v: 1, turns: 2, totalTokens: 2950, complete: true }, reason: null },
          { requestId: "r2", startedAt: "2026-12-06T03:02:00.000Z", endedAt: null, usage: null, reason: "no_proof", extra: "dropped" }], partial: { requests: 1, reason: "no_proof" } };
    } });
    const out = await make(withUsage).call("agents.usage", { id: "3f2a91c1" }) as { workerId: string; requests: { requestId: string; usage: { turns: number } | null; reason: string | null; extra?: string }[]; sum: { turns: number; homePath?: string }; partial: { requests: number; reason: string } | null; worker?: unknown };
    assert.deepEqual(seen, [["3f2a91c1"]], "the controller sees the worker id alone");
    assert.deepEqual([out.workerId, out.requests.length, out.requests[0]!.usage!.turns, out.requests[1]!.usage, out.requests[1]!.reason, out.sum.turns, out.partial], ["3f2a91c1", 2, 2, null, "no_proof", 4, { requests: 1, reason: "no_proof" }]);
    assert.equal(out.requests[1]!.extra, undefined, "a row keeps only its fields");
    assert.equal(out.sum.homePath, undefined, "the sum keeps only its fields");
    assert.equal(out.worker, undefined, "the worker that rides along for the CLI is not forwarded");
    assert.doesNotMatch(JSON.stringify(out), /PRIVATE|someone/, "nothing of the machine leaves");
    assert.equal(withUsage.closed(), 1);
    const old = fakePlugin();
    await assert.rejects(make(old).call("agents.usage", { id: "3f2a91c1" }), (error: unknown) => error instanceof AdapterError && error.code === "subagents_unavailable" && /usage list/.test(error.message));
    await assert.rejects(make(old).call("agents.usage", { id: "bad" }), (error: unknown) => error instanceof AdapterError && error.code === "invalid_params");
  });

  test("O9-2: agents.review maps to control.reviewIndex with only the options given; the page is whitelisted and bounded; a bundle without the index is a missing feature, not a crash", async () => {
    const seen: unknown[][] = [];
    const HEAD = "595dceb141a038788efa5578fa73f428de97f50c";
    const withReview = fakePlugin({ reviewIndex: async (...args) => {
      seen.push(args);
      return { rows: [{ requestRef: { workflowId: "wf1", workerId: "3f2a91c1-0000-4000-8000-000000000001", requestId: "r1" }, asOf: 5, startedAt: 4, endedAt: null, outcome: "reply", mode: "advisor", role: "advisor",
        delivery: { phase: "accepted", outcome: "reply", acceptedAt: 6 }, verdict: { decision: "accept", note: "a note " + "x".repeat(400), at: 7, by: "parent" },
        proof: { status: "verified", headSha: HEAD, headMatch: true, reportHash: `sha256:${"a".repeat(64)}`, exit: 0, source: "run" }, candidateSha: HEAD, dirtyAtEnd: false, worktreeRef: { branch: "main" }, retired: false,
        cwd: "C:\\home\\someone\\repo", reply: "SECRET REPLY" },
        { requestRef: { requestId: null }, junk: true }],
        nextCursor: "4:a1b2c3", sourceState: { reports: 1, skipped: 0, live: 0, since: "0.11.0" } };
    } });
    const out = await make(withReview).call("agents.review", { cursor: "4:a1b2c3", limit: 20 }) as { rows: { requestRef: { requestId: string | null }; verdict: { note: string | null } | null; retired: boolean }[]; nextCursor: string | null };
    assert.deepEqual(seen, [[{ cursor: "4:a1b2c3", limit: 20 }]], "the controller sees only the options the device gave");
    assert.deepEqual([out.rows.length, out.rows[0]!.requestRef.requestId, out.rows[0]!.verdict!.note!.length, out.rows[0]!.retired], [1, "r1", 240, false], "the row without a request id is dropped; the note is cut; nothing of the reply or a path travels");
    assert.doesNotMatch(JSON.stringify(out), /SECRET|someone/);
    assert.equal(out.nextCursor, "4:a1b2c3");
    await make(withReview).call("agents.review", {});
    assert.deepEqual(seen[1], [{}], "no cursor and no limit: the controller chooses its own defaults");
    assert.equal(withReview.closed(), 2);
    // An installed bundle from before the review index: the control object has no `reviewIndex`.
    const old = fakePlugin();
    await assert.rejects(make(old).call("agents.review", {}), (error: unknown) => error instanceof AdapterError && error.code === "subagents_unavailable" && /no review index yet: install the new bundle/.test(error.message));
    assert.equal(old.closed(), 1, "the store still closes");
  });

  test("bad params never reach the plugin", async () => {
    const plugin = fakePlugin();
    await assert.rejects(make(plugin).call("agents.close", { id: "../x" }), (error: unknown) => error instanceof AdapterError && error.code === "invalid_params");
    assert.equal(plugin.calls.length, 0);
  });

  test("a plugin refusal becomes subagents_refused, stripped and short; the store still closes", async () => {
    const plugin = fakePlugin({ run: async () => { throw new Error(`worker is busy\u001b[0m ${"x".repeat(500)}`); } });
    await assert.rejects(make(plugin).call("agents.interrupt", { id: "3f2a" }), (error: unknown) =>
      error instanceof AdapterError && error.code === "subagents_refused" && error.message.startsWith("worker is busy[0m") && error.message.length <= 300);
    assert.equal(plugin.closed(), 1);
  });

  test("missing state or socket is subagents_unavailable without paths", async () => {
    const noState = fakePlugin({ paths: async () => { throw new Error("ENOENT C:\\Users\\someone\\session.json"); } });
    await assert.rejects(make(noState).call("agents.list", {}), (error: unknown) =>
      error instanceof AdapterError && error.code === "subagents_unavailable" && !error.message.includes("Users"));
    await assert.rejects(make(fakePlugin(), null).call("agents.list", {}), (error: unknown) => error instanceof AdapterError && error.code === "subagents_unavailable");
  });

  test("one failure does not block the next call", async () => {
    let fail = true;
    const plugin = fakePlugin({ run: async () => { if (fail) { fail = false; throw new Error("nope"); } return { ok: true }; } });
    const api = make(plugin);
    await assert.rejects(api.call("agents.interrupt", { id: "3f2a" }));
    assert.deepEqual(await api.call("agents.interrupt", { id: "3f2a" }), { ok: true, worker: null });
  });
});

describe("pluginEnv", () => {
  test("sets the herdr binary only when given", () => {
    assert.equal(pluginEnv({}, "s")["HERDR_BIN_PATH"], undefined);
    assert.equal(pluginEnv({}, "s", "C:\\herdr.exe")["HERDR_BIN_PATH"], "C:\\herdr.exe");
  });
});

describe("TuiBackend", () => {
  test("agents.* is answered by the subagents handler, not the Herdr socket", async () => {
    const seen: string[] = [];
    const backend = new TuiBackend({ socketPath: null, subagents: { call: async (method) => { seen.push(method); return { ok: true }; } } });
    assert.deepEqual(await backend.rpc("agents.list", undefined), { ok: true });
    assert.deepEqual(seen, ["agents.list"]);
    await assert.rejects(backend.rpc("pane.list", {}), (error: unknown) => error instanceof AdapterError && error.code === "socket");
  });
});
