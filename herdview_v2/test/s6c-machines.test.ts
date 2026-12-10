/*
 * S6c unit tests: the pure `machine.*` helpers (params, identity, parsing), the fake hc backend
 * the browser test drives, and the session wrappers (act-scoped writes that end in a refresh).
 * Facts follow hc 0.1.21's schema; nothing here invents a fingerprint, a state word or a field
 * hc does not send.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { FakeHcBackend, fakeHcMachine, hostOf } from "./fixtures/hc-fake.ts";
import {
  addMachineParams, identityFacts, machineParams, machineStateWord, NO_FINGERPRINT_NOTE,
  parseMachine, parseMachineList, renameMachineParams, sameMachine, sinceLine, targetLine,
  type HcMachineView,
} from "../src/lib/client/s6-machines-rpc.ts";
import { Session } from "../src/lib/client/session.ts";
import type { TransportHandlers, TransportStatus } from "../src/lib/client/transport.ts";
import { LIMITS, type DevicePayload, type Hello, type Rpc } from "../src/lib/protocol/hv.ts";

const machineView: HcMachineView = {
  name: "rohan", target: "can@10.0.0.7:2222", id: "core-1", host: "rohan.example", version: "0.1.21",
  state: "connected", session: null, sinceMs: null, temporary: false, via: false, why: null,
  keepsRunningAfterLogout: true, logoutLingerUser: "can",
};

// ---- params: exactly the schema's fields, empty strings left out ----

test("addMachineParams sends only the schema's fields and drops empty ones", () => {
  assert.deepEqual(addMachineParams({ target: "can@10.0.0.7:2222", name: "  ", session: "", via: "", temporary: false }),
    { target: "can@10.0.0.7:2222" }, "a blank name/session/via and a false temporary never travel");
  assert.deepEqual(addMachineParams({ name: "vps", session: "work", target: "vps", temporary: true }),
    { name: "vps", session: "work", target: "vps", temporary: true });
  assert.deepEqual(addMachineParams({ via: "ssh -p 2222 -i key user@ip", name: "wsl" }),
    { via: "ssh -p 2222 -i key user@ip", name: "wsl" });
  assert.deepEqual(addMachineParams(), {});
});

test("connect/rm address by name and rename carries new_name", () => {
  assert.deepEqual(machineParams(" rohan "), { machine: "rohan" });
  assert.deepEqual(renameMachineParams("rohan", "vault"), { machine: "rohan", new_name: "vault" });
});

// ---- parsing: what hc sends is what is drawn; malformed rows are dropped, not repaired ----

test("parseMachine reads a MachineView and a Machine (no state) without inventing fields", () => {
  assert.deepEqual(parseMachine({
    name: "rohan", target: "can@10.0.0.7:2222", id: "core-1", host: "rohan.example", version: "0.1.21",
    state: "connected", session: null, since_ms: null, temporary: false, via: false, why: null,
    keeps_running_after_logout: true, logout_linger_user: "can",
  }), machineView);
  const line = parseMachine({ name: "vps", target: "vps", id: "core-2", host: "vps.example", version: "0.1.21" });
  assert.equal(line?.state, "", "a Machine answer has no state yet: it stays empty, never guessed");
  assert.equal(line?.sinceMs, null);
  assert.equal(line?.temporary, false);
  assert.equal(line?.via, false);
  assert.equal(line?.keepsRunningAfterLogout, null);
});

test("parseMachine drops rows that miss a required field instead of repairing them", () => {
  for (const missing of ["name", "target", "id", "host", "version"] as const) {
    const row: Record<string, unknown> = { name: "x", target: "t", id: "i", host: "h", version: "v", state: "connected" };
    delete row[missing];
    assert.equal(parseMachine(row), null, `${missing} is required`);
  }
  assert.equal(parseMachine({ name: "x", target: "t", id: "i", host: "h", version: "v", state: "" }), null, "an empty state is not a word hc uses");
  assert.equal(parseMachine("machines"), null);
  assert.equal(parseMachine(null), null);
});

test("parseMachineList answers exactly hc's rows and survives a malformed envelope", () => {
  const raw = {
    name: "rohan", target: "can@10.0.0.7:2222", id: "core-1", host: "rohan.example", version: "0.1.21",
    state: "connected", session: null, since_ms: null, temporary: false, via: false, why: null,
    keeps_running_after_logout: true, logout_linger_user: "can",
  };
  assert.deepEqual(parseMachineList({ machines: [raw] }), [machineView]);
  assert.deepEqual(parseMachineList({ machines: [{ name: "half" }, raw, "junk", 7] }), [machineView]);
  assert.deepEqual(parseMachineList({}), []);
  assert.deepEqual(parseMachineList(null), []);
  assert.deepEqual(parseMachineList({ machines: "no" }), []);
});

// ---- identity: only what hc itself reports, with the no-fingerprint note word for word ----

test("identity facts are the host, the hc version and the permanent id — and say so without a fingerprint", () => {
  assert.deepEqual(identityFacts(machineView), ["host rohan.example", "hc version 0.1.21", "id core-1"]);
  assert.match(NO_FINGERPRINT_NOTE, /no fingerprint/);
  assert.match(NO_FINGERPRINT_NOTE, /host and hc version/);
});

test("sameMachine matches by the permanent id and falls back to the name", () => {
  assert.equal(sameMachine(machineView, { ...machineView, name: "renamed" }), true, "a rename does not change the id");
  assert.equal(sameMachine(machineView, { ...machineView, id: "core-9" }), false);
  assert.equal(sameMachine({ id: "", name: "vps" }, { id: "", name: "vps" }), true);
  assert.equal(sameMachine({ id: "", name: "vps" }, { id: "", name: "other" }), false);
});

// ---- presentation words: hc's own states and lines, no synonyms invented ----

test("machineStateWord knows hc's four words and passes anything else through", () => {
  assert.equal(machineStateWord("connected"), "Connected");
  assert.equal(machineStateWord("connecting"), "Connecting");
  assert.equal(machineStateWord("needs_login"), "Needs login");
  assert.equal(machineStateWord("unreachable"), "Unreachable");
  assert.equal(machineStateWord("mystery"), "mystery");
  assert.equal(machineStateWord(""), "");
});

test("sinceLine reports the disconnection time and targetLine the path", () => {
  const now = 1_700_000_000_000;
  assert.equal(sinceLine(null, now), null, "connected: nothing to report");
  assert.equal(sinceLine(now - 30_000, now), "not connected since just now");
  assert.match(sinceLine(now - 90 * 60_000, now) ?? "", /not connected since/);
  assert.match(sinceLine(now - 90 * 60_000, now) ?? "", /90 min/);
  assert.equal(targetLine({ target: "can@10.0.0.7:2222", via: false }), "ssh can@10.0.0.7:2222");
  assert.equal(targetLine({ target: "fly ssh console -a app --pty=false -C", via: true }), "via command: fly ssh console -a app --pty=false -C");
});

// ---- the fake hc the browser test drives ----

test("the fake hc answers machine.* like the schema: names, errors and removals", async () => {
  const hc = new FakeHcBackend();
  hc.seed(fakeHcMachine({ name: "vps", target: "vps.example" }));
  assert.deepEqual(await hc.rpc("machine.list", {}, "act"), { machines: [hc.machines.get("vps")] });
  const listed = await hc.rpc("terminal.list", {}, "act") as { machines: unknown[] };
  assert.equal(listed.machines.length, 1, "terminal.list embeds the fleet, like the real core");
  // Add: the name defaults to the target's host, the answer is a Machine (no state), the fleet grows.
  const added = await hc.rpc("machine.add", { target: "can@10.0.0.7:2222" }, "act") as Record<string, unknown>;
  assert.equal(added["name"], "10.0.0.7");
  assert.equal(added["host"], "10.0.0.7");
  assert.equal("state" in added, false, "machine.add answers a Machine, not a MachineView");
  assert.deepEqual(await hc.rpc("machine.connect", { machine: "10.0.0.7" }, "act"), hc.machines.get("10.0.0.7"));
  await assert.rejects(() => hc.rpc("machine.add", { target: "can@10.0.0.7:2222" }, "act"), /name_taken/);
  await assert.rejects(() => hc.rpc("machine.add", {}, "act"), /invalid_params/);
  await assert.rejects(() => hc.rpc("machine.add", { via: "fly ssh console" }, "act"), /invalid_params/, "a via command needs a name");
  // Rename: only this core's name changes; the id (the identity) stays.
  const renamed = await hc.rpc("machine.rename", { machine: "10.0.0.7", new_name: "vault" }, "act") as Record<string, unknown>;
  assert.equal(renamed["name"], "vault");
  assert.equal(renamed["id"], hc.machines.get("vault")!.id);
  assert.equal(hc.machines.has("10.0.0.7"), false);
  await assert.rejects(() => hc.rpc("machine.rename", { machine: "ghost", new_name: "x" }, "act"), /machine_unknown/);
  await assert.rejects(() => hc.rpc("machine.connect", { machine: "ghost" }, "act"), /machine_unknown/);
  // Remove: asks nothing on the wire, answers what went, leaves the rest.
  assert.deepEqual(await hc.rpc("machine.rm", { machine: "vault" }, "act"), { removed: "vault" });
  assert.deepEqual([...hc.machines.keys()], ["vps"]);
  await assert.rejects(() => hc.rpc("machine.rm", { machine: "vault" }, "act"), /machine_unknown/);
});

test("hostOf names a machine the way hc does: user and port stripped, a via command keeps its word", () => {
  assert.equal(hostOf("can@10.0.0.7:2222"), "10.0.0.7");
  assert.equal(hostOf("vps"), "vps");
  assert.equal(hostOf("fly ssh console -a app", true), "app");
});

// ---- the session wrappers: act-scoped writes that end in a refresh ----

interface TestLink {
  wire: DevicePayload[];
  hello: Hello;
  sendHello(): void;
  setStatus(next: TransportStatus): void;
  rpcs(method?: string): Rpc[];
  opener(url: string, token: string | null, handlers: TransportHandlers): { status: TransportStatus; close(): void; send(payload: DevicePayload): boolean };
}

function link(scope: "read" | "act"): TestLink {
  let handlers!: TransportHandlers;
  let status: TransportStatus = "idle";
  const wire: DevicePayload[] = [];
  const hello: Hello = { hv: 1, kind: "hello", scope, limits: LIMITS, backends: [{ backend: "hc", online: true }, { backend: "tui", online: true }] };
  const reply = (req: Rpc, result: unknown) => handlers.onPayload({ hv: 1, kind: "rpc.result", id: req.id, ok: true, result });
  return {
    wire, hello,
    setStatus: (next) => { status = next; handlers.onStatus(next); },
    sendHello: () => handlers.onHello(hello),
    rpcs: (method) => wire.filter((p): p is Rpc => p.kind === "rpc" && (method === undefined || p.method === method)),
    opener: (_url, _token, incoming) => {
      handlers = incoming;
      handlers.onStatus("connecting");
      return {
        get status() { return status; },
        close() { status = "idle"; },
        send(payload) {
          if (status !== "online") return false;
          wire.push(payload);
          if (payload.kind === "rpc") {
            if (payload.method === "terminal.list") reply(payload, { terminals: [] });
            else if (payload.method === "session.snapshot") reply(payload, { panes: [] });
            else if (payload.method === "machine.list") reply(payload, { machines: [machineView] });
            else if (payload.method === "machine.add") reply(payload, { name: "10.0.0.7", target: "can@10.0.0.7:2222", id: "core-1", host: "10.0.0.7", version: "0.1.21" });
            else if (payload.method === "machine.connect") reply(payload, { ...machineView });
            else if (payload.method === "machine.rename") reply(payload, { ...machineView, name: "vault" });
            else if (payload.method === "machine.rm") reply(payload, { removed: "rohan" });
            else reply(payload, {});
          }
          return true;
        },
      };
    },
  };
}

const settle = (runs = 30) => {
  let done = Promise.resolve();
  for (let i = 0; i < runs; i++) done = done.then(() => new Promise<void>((resolve) => setImmediate(resolve)));
  return done;
};

async function connected(t: TestContext, scope: "read" | "act"): Promise<{ session: Session; wire: TestLink }> {
  const session = new Session();
  const test = link(scope);
  t.after(() => session.disconnect());
  session.connect("ws://bridge.test/ws", null, test.opener);
  test.setStatus("online");
  test.sendHello();
  await settle();
  return { session, wire: test };
}

test("machine writes ride the hc backend as act-scoped rpc and end in a refresh", async (t) => {
  const { session, wire } = await connected(t, "act");
  const before = wire.rpcs("terminal.list").length;
  await session.addMachine({ target: "can@10.0.0.7:2222", name: " ", temporary: true });
  const add = wire.rpcs("machine.add").at(-1)!;
  assert.deepEqual(add.params, { target: "can@10.0.0.7:2222", temporary: true }, "blank fields and false flags never travel");
  assert.equal(wire.rpcs("terminal.list").length > before, true, "the write ends in a refresh of the inventory");
  assert.equal(wire.rpcs("machine.add").length, 1, "a write is never retried");

  await session.connectMachine("rohan");
  assert.deepEqual(wire.rpcs("machine.connect").at(-1)!.params, { machine: "rohan" });

  await session.renameMachine("rohan", "vault");
  assert.deepEqual(wire.rpcs("machine.rename").at(-1)!.params, { machine: "rohan", new_name: "vault" });

  await session.removeMachine("rohan");
  assert.deepEqual(wire.rpcs("machine.rm").at(-1)!.params, { machine: "rohan" });
});

test("on a read connection the wrappers refuse before any machine write is sent", async (t) => {
  const { session, wire } = await connected(t, "read");
  await assert.rejects(() => session.addMachine({ target: "vps" }), /act/);
  await assert.rejects(() => session.connectMachine("vps"), /act/);
  await assert.rejects(() => session.renameMachine("vps", "other"), /act/);
  await assert.rejects(() => session.removeMachine("vps"), /act/);
  const writes = wire.wire.filter((payload) => payload.kind === "rpc" && ["machine.add", "machine.connect", "machine.rename", "machine.rm"].includes((payload as Rpc).method));
  assert.deepEqual(writes, [], "no machine write ever reached the wire");
});
