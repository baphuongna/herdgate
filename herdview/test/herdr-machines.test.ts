/*
 * Máy SSH của Herdr TUI: `server.machines` (protocol/herdr-machines.ts + adapter/herdr-machines.ts).
 *
 * Dữ liệu check: `herdr machine list --json` và `herdr machine status --json` của herdr 0.9.5 (04/12):
 *   list   → [{ id, label, target, session, enabled, selected }]
 *   status → [{ id, label, status: "reachable", error: null }]
 */
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { isHerdrMachinesParams, parseHerdrMachines, readHerdrMachines, HERDR_MACHINE_METHOD } from "../src/lib/protocol/herdr-machines.ts";
import { classify } from "../src/lib/protocol/hv.ts";
import { createHerdrMachines, herdrEnv } from "../adapter/herdr-machines.ts";
import { herdrMachinesCount, herdrMachinesNote, herdrMachinesNotice } from "../src/lib/client/herdr-machines-state.ts";
import { TuiBackend } from "../adapter/tui-backend.ts";

const LIST = [{ id: "328f45bf21ddf9de2be6e4c1f2399618", label: "laptop", target: "herdgate-laptop", session: "default", enabled: true, selected: false }];
const STATUS = [{ id: "328f45bf21ddf9de2be6e4c1f2399618", label: "laptop", status: "reachable", error: null }];

test("server.machines is a read on the tui backend, so a `read` device sees the list", () => {
  assert.equal(classify("tui", HERDR_MACHINE_METHOD), "read");
  assert.equal(classify("hc", HERDR_MACHINE_METHOD), "unknown");
  assert.equal(isHerdrMachinesParams({}), true);
  assert.equal(isHerdrMachinesParams(undefined), true);
  assert.equal(isHerdrMachinesParams({ target: "x" }), false);
});

test("the list is the roster; status only adds reachability for an id it names", () => {
  const rows = parseHerdrMachines(LIST, STATUS);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], {
    id: "328f45bf21ddf9de2be6e4c1f2399618", label: "laptop", target: "herdgate-laptop", session: "default",
    enabled: true, selected: false, status: "reachable", error: null,
  });
});

test("a machine status does not name is `unknown`, never guessed; a missing session is `default`", () => {
  const [only] = parseHerdrMachines([{ id: "a", label: "pc", target: "pc.local", enabled: false }], STATUS);
  assert.equal(only.status, "unknown");
  assert.equal(only.error, null);
  assert.equal(only.session, "default");
  assert.equal(only.enabled, false);
});

test("`error` is Herdr's own word for a check it could not finish (no ssh-agent in a unit) — kept, not blurred into unknown", () => {
  const [row] = parseHerdrMachines(LIST, [{ id: LIST[0].id, status: "error", error: "remote platform detection failed: Connection closed by UNKNOWN port 65535" }]);
  assert.equal(row.status, "error");
  assert.match(row.error!, /Connection closed by UNKNOWN port 65535/);
  // and it survives the trip back from the adapter
  assert.equal(readHerdrMachines({ machines: [row] })[0].status, "error");
});

test("a word Herdr does not use is `unknown`; its error text is kept in Herdr's words", () => {
  const [row] = parseHerdrMachines(LIST, [{ id: LIST[0].id, status: "weird", error: "ssh: connect timed out" }]);
  assert.equal(row.status, "unknown");
  assert.equal(row.error, "ssh: connect timed out");
});

test("rows missing id, label or target are dropped; a non-list answer is an empty roster", () => {
  assert.deepEqual(parseHerdrMachines([{ label: "x" }, { id: "1", label: "y" }, null, "junk"], STATUS), []);
  assert.deepEqual(parseHerdrMachines(null, undefined), []);
  assert.deepEqual(readHerdrMachines({ machines: [] }), []);
  // The bug the first run caught: reading back must not erase reachability.
  assert.equal(readHerdrMachines({ machines: parseHerdrMachines(LIST, STATUS) })[0].status, "reachable");
  assert.deepEqual(readHerdrMachines({ machines: parseHerdrMachines(LIST, STATUS) }), parseHerdrMachines(LIST, STATUS));
});

test("adapter: two fixed read-only argv, both answers merged, and the list survives a failed status", async () => {
  const calls: string[][] = [];
  const run = async (args: readonly string[]) => {
    calls.push([...args]);
    if (args[1] === "list") return JSON.stringify(LIST);
    throw new Error("ssh agent missing");
  };
  const machines = createHerdrMachines({ run, log: () => {} });
  const { machines: rows } = await machines.call();
  assert.deepEqual(calls, [["machine", "list", "--json"], ["machine", "status", "--json"]]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "unknown");
});

test("adapter: a `status` that exits non-zero but printed Herdr's answer keeps it — `error` in Herdr's words; nothing printed stays `unknown`", async () => {
  // The real runner with a stub herdr. Measured 04/12: `machine status --json` prints its answer, then exits
  // non-zero for a machine it could not check — the answer must not be thrown away with the exit code.
  const dir = mkdtempSync(join(tmpdir(), "hv-herdr-"));
  let n = 0;
  const stub = (statusOut: string) => {
    const file = join(dir, `herdr-${++n}.sh`);
    writeFileSync(file, `#!/bin/sh\nif [ "$1 $2" = "machine status" ]; then printf '%s' '${statusOut}'; exit 1; fi\nprintf '%s' '${JSON.stringify(LIST)}'\n`);
    chmodSync(file, 0o755);
    return file;
  };
  const reason = "remote platform detection failed: Connection closed by UNKNOWN port 65535";
  const errored = createHerdrMachines({ herdrBin: stub(JSON.stringify([{ id: LIST[0].id, label: "laptop", status: "error", error: reason }])), log: () => {} });
  const { machines: rows } = await errored.call();
  assert.equal(rows[0].status, "error", "Herdr's word for a check it could not finish");
  assert.equal(rows[0].error, reason, "and Herdr's reason, not a guess");
  const silent = createHerdrMachines({ herdrBin: stub(""), log: () => {} });
  assert.equal((await silent.call()).machines[0].status, "unknown", "nothing printed: unknown, never guessed");
});

test("adapter: a status the injected runner failed carries its printed answer on the error (`stdout`)", async () => {
  const run = async (args: readonly string[]) => {
    if (args[1] === "list") return JSON.stringify(LIST);
    throw Object.assign(new Error("exited 1"), { stdout: JSON.stringify([{ id: LIST[0].id, status: "unreachable", error: "ssh: connect to host x port 22: No route to host" }]) });
  };
  const { machines: rows } = await createHerdrMachines({ run, log: () => {} }).call();
  assert.equal(rows[0].status, "unreachable");
  assert.equal(rows[0].error, "ssh: connect to host x port 22: No route to host");
});

test("the section is never simply absent: it waits while the session connects, says so when the Herdr TUI backend is offline, and hides only after an empty answer", () => {
  const online = (backends: { backend: string; online: boolean }[]) => ({ status: "online", hello: { backends } });
  const tuiUp = online([{ backend: "hc", online: true }, { backend: "tui", online: true }]);
  const tuiDown = online([{ backend: "hc", online: true }, { backend: "tui", online: false }]);
  const empty = { machines: 0, error: false, loading: false };
  // Measured 04/12 on the public site (390 px): "Connecting…" for 5 s with no section, then "Reading…", then the row.
  assert.equal(herdrMachinesNote({ status: "connecting", hello: null }, empty), "waiting");
  assert.equal(herdrMachinesNote({ status: "reconnecting", hello: tuiUp.hello }, { machines: 1, error: false, loading: false }), "waiting", "a hello from before a reconnect says nothing about now");
  assert.equal(herdrMachinesNote(tuiDown, empty), "offline");
  assert.equal(herdrMachinesNote(online([{ backend: "hc", online: true }]), empty), "offline", "a bridge without a Herdr TUI connection cannot list Herdr's machines");
  assert.equal(herdrMachinesNote(tuiUp, empty), "hidden", "the bridge answered and Herdr has no machine: nothing to show");
  assert.equal(herdrMachinesNote(tuiUp, { machines: 0, error: false, loading: true }), "ready");
  assert.equal(herdrMachinesNote(tuiUp, { machines: 1, error: false, loading: false }), "ready");
  assert.equal(herdrMachinesNote(tuiUp, { machines: 0, error: true, loading: false }), "ready");
  assert.deepEqual(herdrMachinesNotice("waiting", empty), { key: "herdr.notice.waiting" });
  assert.deepEqual(herdrMachinesNotice("offline", empty), { key: "herdr.notice.offline" });
  assert.deepEqual(herdrMachinesNotice("ready", { machines: 0, error: false, loading: true }), { key: "herdr.notice.reading" });
  assert.deepEqual(herdrMachinesNotice("ready", { machines: 1, error: false, loading: false }), { key: "herdr.notice.count", n: 1 });
  assert.deepEqual(herdrMachinesNotice("hidden", empty), { key: "herdr.notice.count", n: 0 }, "an answered empty list is a measured zero");
});

test("D05: a failed read is an unconfirmed count — never 'None saved.', a 0 nobody measured", () => {
  const online = { status: "online", hello: { backends: [{ backend: "tui", online: true }] } };
  const failed = { machines: 0, error: true, loading: false };
  assert.equal(herdrMachinesNote(online, failed), "ready");
  assert.equal(herdrMachinesCount("ready", failed), null);
  assert.deepEqual(herdrMachinesNotice("ready", failed), { key: "herdr.notice.unconfirmed" });
  // A list that was read, then a refresh that failed: the old rows may stay on screen, but the count is not claimed.
  assert.equal(herdrMachinesCount("ready", { machines: 2, error: true, loading: false }), null);
  assert.equal(herdrMachinesCount("ready", { machines: 2, error: false, loading: true }), null, "still loading: nothing confirmed yet");
  assert.equal(herdrMachinesCount("ready", { machines: 2, error: false, loading: false }), 2);
  assert.equal(herdrMachinesCount("waiting", { machines: 0, error: false, loading: false }), null);
  assert.equal(herdrMachinesCount("offline", { machines: 0, error: false, loading: false }), null);
});

test("adapter: a non-JSON answer is herdr_machines_unavailable and never reaches a device raw", async () => {
  const machines = createHerdrMachines({ run: async () => "herdr: error: not a Herdr session", log: () => {} });
  await assert.rejects(machines.call(), (error: unknown) => (error as { code: string }).code === "herdr_machines_unavailable");
});

test("adapter: the roster is remembered for the ttl and re-read after it", async () => {
  let now = 1_000;
  let n = 0;
  const machines = createHerdrMachines({ run: async (args) => { n++; return args[1] === "list" ? JSON.stringify(LIST) : JSON.stringify(STATUS); }, now: () => now, ttlMs: 1_000, log: () => {} });
  await machines.call(); await machines.call();
  assert.equal(n, 2, "two commands once");
  now += 1_001;
  await machines.call();
  assert.equal(n, 4, "re-read after the ttl");
});

test("adapter: concurrent callers share one read", async () => {
  let n = 0;
  const machines = createHerdrMachines({ run: async (args) => { n++; await new Promise(r => setTimeout(r, 5)); return args[1] === "list" ? JSON.stringify(LIST) : JSON.stringify(STATUS); }, log: () => {} });
  const [a, b] = await Promise.all([machines.call(), machines.call()]);
  assert.equal(n, 2);
  assert.deepEqual(a, b);
});

test("the child env drops HERDR_SESSION and forces no colour, so the answer is Herdr's default session", () => {
  const env = herdrEnv({ PATH: "/bin", HOME: "/h", SSH_AUTH_SOCK: "/s", HERDR_SESSION: "other", LC_ALL: "vi_VN" });
  assert.equal(env["HERDR_SESSION"], undefined);
  assert.equal(env["LC_ALL"], "C");
  assert.equal(env["HERDR_NO_COLOR"], "1");
  assert.equal(env["SSH_AUTH_SOCK"], "/s");
});

test("TuiBackend answers server.machines from the injected reader, never the Herdr socket", async () => {
  let asked = 0;
  const backend = new TuiBackend({
    socketPath: null,
    herdrMachines: { call: async () => { asked++; return { machines: parseHerdrMachines(LIST, STATUS) }; } },
  });
  const answer = await backend.rpc(HERDR_MACHINE_METHOD, {});
  assert.equal(asked, 1);
  assert.deepEqual(readHerdrMachines(answer), parseHerdrMachines(LIST, STATUS));
});

test("against the live Herdr: the same machines `herdr machine list` shows, with Herdr's own reachability", { skip: !process.env.HV_LIVE_HERDR }, async () => {
  // Herdr keeps its saved machines under the owner's XDG state dir (~/.local/state/herdr/client),
  // so the read must run with that HOME: the sandbox has an empty one.
  const machines = createHerdrMachines({ herdrBin: process.env.HV_HERDR_BIN, env: { ...process.env, HOME: process.env.HV_LIVE_HERDR_HOME }, log: (line) => console.error(line) });
  const { machines: rows } = await machines.call();
  assert.ok(rows.length >= 1, "the owner's Herdr has a saved machine");
  assert.ok(rows.some(r => r.label === "laptop"), "laptop is listed");
  assert.ok(rows.every(r => ["reachable", "unreachable", "unknown"].includes(r.status!)));
  console.log(JSON.stringify(rows));
});
