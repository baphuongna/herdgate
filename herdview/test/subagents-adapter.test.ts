// Đợt 5: adapter gọi đúng thao tác của plugin, luôn đóng Store, và lỗi không lộ đường dẫn máy.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createSubagents, pluginEnv, type PluginModules } from "../adapter/subagents.ts";
import { TuiBackend } from "../adapter/tui-backend.ts";
import { AdapterError } from "../adapter/types.ts";

interface Call { op: string; args: unknown[] }

function fakePlugin(overrides: Partial<{ run: (...args: unknown[]) => Promise<unknown>; paths: () => Promise<{ config: string; state: string }> }> = {}) {
  const calls: Call[] = [];
  let closed = 0;
  let envSeen: NodeJS.ProcessEnv | null = null;
  const modules: PluginModules = {
    client: (env) => { envSeen = env; return { herdr: true }; },
    paths: overrides.paths ?? (async () => ({ config: "C:\\cfg", state: "C:\\state" })),
    Store: class { close() { closed += 1; } },
    databasePath: (state) => `${state}\\workers.sqlite`,
    controller: () => ({
      status: async () => { calls.push({ op: "status", args: [] }); return { online: true, workers: [{ id: "3f2a91c1", role: "advisor", status: "idle", cwd: "C:\\home" }] }; },
      report: async (...args) => { calls.push({ op: "report", args }); return { requestId: "r1", result: { status: "ok", reply: "done" } }; },
      history: async (...args) => { calls.push({ op: "history", args }); return { events: [{ at: 1, kind: "spawn" }] }; },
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
