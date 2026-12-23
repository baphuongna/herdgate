import test from "node:test";
import assert from "node:assert/strict";
import { view } from "../../../../docs/tests/mod-view.mjs";

function setup() {
  const data = {}, calls = [], notes = [];
  const storage = {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
  let hcImpl = async () => ({ code: 0, stdout: "{}", stderr: "" });
  const host = {
    localStorage: storage,
    hc: (args) => { calls.push(["hc", ...args]); return hcImpl(args); },
    run: (cmd, args) => calls.push(["run", cmd, args]),
    notify: (n) => notes.push(n),
    shared: () => null,
    setShared: () => {},
    spaces: () => [],
    machines: () => [],
    model: { machineOf: () => null },
    names: { machine: (m) => m ?? "This computer" },
  };
  const panel = view(new URL("./main.js", import.meta.url), host);
  const jobs = [];
  const cx = { notify() {}, spawn(fn) { jobs.push(fn(cx)); }, sleep: async () => {} };
  let refreshed = 0;
  panel.attach = (fields = {}) => {
    panel.disconnected = {}; panel.machineBusy = {}; panel.machines = []; panel.reconnecting = {};
    panel.folded = new Set(); panel.refreshMachines = () => { refreshed++; };
    Object.assign(panel, fields);
  };
  return {
    panel, cx, calls, notes, data,
    setHc(fn) { hcImpl = fn; },
    async settle() { while (jobs.length) await Promise.all(jobs.splice(0)); },
    refreshed: () => refreshed,
  };
}

const okHc = async (args) => {
  if (args[0] === "run") return { code: 0, stdout: JSON.stringify({ address: "t9" }), stderr: "" };
  if (args[0] === "wait") return { code: 0, stdout: "", stderr: "" };
  if (args[0] === "get") return { code: 0, stdout: JSON.stringify({ state: "done", exit_code: 0 }), stderr: "" };
  if (args[0] === "read") return { code: 0, stdout: "ok\n", stderr: "" };
  return { code: 0, stdout: "{}", stderr: "" };
};

test("Connect runs hc machine add in a hidden terminal, remembers busy and clears the disconnected record", async () => {
  const s = setup();
  s.setHc(okHc);
  s.panel.attach({ disconnected: { box: { target: "u@box", session: "s1", via: null } } });
  s.panel.machineAction({ name: "box", action: "connect", info: {} }, s.cx);
  assert.equal(s.panel.machineBusy.box, "Connecting…");
  await s.settle();
  assert.deepEqual(JSON.parse(JSON.stringify(s.calls[0])),
    ["hc", "run", "--json", "--bg", "--", "hc", "machine", "add", "u@box", "--name", "box", "--session", "s1"]);
  assert.equal(s.calls[1][0], "hc");
  assert.equal(s.calls[1][1], "wait");
  assert.equal(s.calls[2][1], "get");
  assert.equal(s.calls[3][1], "read");
  assert.equal(s.panel.disconnected.box, undefined);
  assert.equal(JSON.stringify(s.panel.disconnected), "{}");
  assert.equal(s.panel.machineBusy.box, undefined);
  assert.equal(s.notes.at(-1).title, "box connected");
  assert.equal(s.refreshed(), 1);
});

test("an hc command still asking after its timeout opens its hidden terminal for the person", async () => {
  const s = setup();
  s.setHc(async (args) => {
    if (args[0] === "run") return { code: 0, stdout: JSON.stringify({ address: "t9" }), stderr: "" };
    if (args[0] === "wait") return { code: 0, stdout: "", stderr: "" };
    if (args[0] === "get") return { code: 0, stdout: JSON.stringify({ state: "live" }), stderr: "" };
    return { code: 0, stdout: "", stderr: "" };
  });
  s.panel.attach({ machines: [{ name: "box", state: "needs_login" }] });
  s.panel.machineAction({ name: "box", action: "reconnect", info: {} }, s.cx);
  await s.settle();
  assert.deepEqual(JSON.parse(JSON.stringify(s.calls.find((c) => c[0] === "run"))),
    ["run", "terminal.peek", { terminal: "t9" }]);
  assert.equal(s.notes.at(-1).level, "warning");
  assert.equal(s.panel.machineBusy.box, undefined);
});

test("Disconnect remembers the target first and restores it when hc machine rm fails; Forget clears records", async () => {
  const s = setup();
  s.setHc(async (args) => {
    if (args[0] === "machine" && args[1] === "rm") return { code: 1, stderr: "boom\n" };
    return { code: 0, stdout: "{}", stderr: "" };
  });
  const box = { name: "box", state: "connected", target: "u@box", session: "s1", via: null };
  s.panel.attach({ machines: [box] });
  s.panel.machineAction({ name: "box", action: "disconnect", info: { target: "u@box", session: "s1" } }, s.cx);
  await s.settle();
  assert.equal(s.panel.disconnected.box, undefined); // restored after failure
  assert.equal(s.notes.at(-1).title, "Disconnect failed");
  assert.equal(s.notes.at(-1).body, "boom");

  // Success stores the target in localStorage and leaves it disconnected.
  s.setHc(async (args) => (args[0] === "machine" && args[1] === "rm"
    ? { code: 0, stdout: "{}", stderr: "" } : okHc(args)));
  s.panel.attach({ machines: [box] });
  s.panel.machineAction({ name: "box", action: "disconnect", info: { target: "u@box", session: "s1" } }, s.cx);
  await s.settle();
  assert.deepEqual(JSON.parse(JSON.stringify(s.panel.disconnected.box)), { target: "u@box", session: "s1", via: null });
  assert.equal(JSON.parse(s.data["machines.disconnected"]).box.target, "u@box");

  // Forget removes the disconnected memory as well as the machine.
  s.panel.machineBusy = {};
  s.panel.machineAction({ name: "box", action: "forget", info: { target: "u@box" } }, s.cx);
  await s.settle();
  assert.equal(s.panel.disconnected.box, undefined);
  assert.equal(s.notes.at(-1).title, "Forgot box");

  // Drop only forgets the sidebar's memory, with no hc call.
  const before = s.calls.length;
  s.panel.disconnected = { box: { target: "u@box" } };
  s.panel.machineAction({ name: "box", action: "drop" }, s.cx);
  assert.equal(s.panel.disconnected.box, undefined);
  assert.equal(s.calls.length, before);
});

test("Update hc runs in a hidden terminal and reports success", async () => {
  const s = setup();
  s.setHc(async (args) => {
    if (args[0] === "run") return { code: 0, stdout: JSON.stringify({ address: "t9" }), stderr: "" };
    if (args[0] === "wait") return { code: 0, stdout: "", stderr: "" };
    if (args[0] === "get") return { code: 0, stdout: JSON.stringify({ state: "done", exit_code: 0 }), stderr: "" };
    if (args[0] === "read") return { code: 0, stdout: "updated\n", stderr: "" };
    return { code: 0, stdout: "{}", stderr: "" };
  });
  s.panel.attach({ machines: [{ name: "box", state: "connected", target: "u@box" }] });
  s.panel.machineAction({ name: "box", action: "update", info: {} }, s.cx);
  await s.settle();
  const run = s.calls.find((c) => c[0] === "hc" && c[1] === "run");
  assert.deepEqual(JSON.parse(JSON.stringify(run)).slice(5), ["hc", "machine", "update", "box"]);
  assert.equal(s.notes.at(-1).title, "hc updated on box");
  assert.equal(s.notes.at(-1).level, "success");
  assert.equal(s.refreshed(), 1);
});

test("a machine action already running ignores another click", async () => {
  const s = setup();
  s.panel.attach({ machineBusy: { box: "Connecting…" } });
  s.panel.machineAction({ name: "box", action: "connect", info: { target: "u@box" } }, s.cx);
  await s.settle();
  assert.equal(s.calls.length, 0);
  assert.equal(s.refreshed(), 0);
});
