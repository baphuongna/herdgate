// Ticket 07 (herdgate teams UI): the adapter answers `team.*` with the plugin's own team commands. Driven
// in-process against the plugin in this checkout and a throwaway registry; only the caller's identity is
// injected, as the result `callerOf` would give for this server's ancestry (owner, or an agent pane).
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createTeams, type TeamModules } from "../adapter/teams.ts";
import { readTeamActResult, readTeamBoard, readTeamCode, readTeamInbox, readTeamSettings, readTeamThread } from "../src/lib/protocol/teams.ts";

type Json = Record<string, any>;
const P = "../../plugin/agents/server/";
const [state, tables, config, team, cli, memory, bus, context] = await Promise.all(
  ["state.mjs", "tables.mjs", "teams-config.mjs", "team.mjs", "team-cli.mjs", "memory.mjs", "bus.mjs", "team-context.mjs"].map((name) => import(P + name) as Promise<Json>),
);

const LEAD = "aaaaaaaa-1111-4111-8111-111111111111";
const PEER = "bbbbbbbb-2222-4222-8222-222222222222";

function fixture(caller: Json = { kind: "owner" }, extra: { slowApproveMs?: number; answerWithin?: number } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "hv-teams-"));
  const store = new state.Store(state.databasePath(dir));
  const db = store.db;
  config.saveTeams(db, dir, { ...config.loadTeams(db, dir).config, enabled: true });
  tables.putMember(db, { member: LEAD, role: "lead", team: "auth", name: "auth-lead" });
  tables.putMember(db, { member: PEER, role: "peer", team: "auth", owner: LEAD, name: "impl-ui", scope: ["src/ui/**"] });
  // The worker rows give each member its Herdr pane.
  for (const [id, pane] of [[LEAD, "w1:p2"], [PEER, "w1:p3"]]) db.prepare("INSERT INTO workers (id, body) VALUES (?, ?)").run(id, JSON.stringify({ id, paneId: pane, status: "working" }));
  store.close();
  const modules: TeamModules = {
    client: () => ({}),
    paths: async () => ({ config: dir, state: dir }),
    Store: state.Store as TeamModules["Store"],
    databasePath: state.databasePath,
    controller: () => ({ team: { statuses: () => new Map() } }),
    // A confirmation that takes a while, as a workstream gate does (it runs the charter's tests).
    teamCommand: extra.slowApproveMs
      ? async (command: string, ...rest: unknown[]) => { const out = await (cli.teamCommand as (...a: unknown[]) => unknown)(command, ...rest); if (command === "approve") await new Promise((r) => setTimeout(r, extra.slowApproveMs)); return out; }
      : cli.teamCommand,
    actorOf: team.actorOf,
    callerOf: () => caller,
    getApproval: tables.getApproval, getMember: tables.getMember, membersOf: tables.membersOf, decodeMessage: tables.decodeMessage,
    turnsOf: tables.turnsOf, findLesson: tables.findLesson, lessonHash: memory.lessonHash, driven: config.DRIVEN,
    // The same injected identity as `callerOf`: this test process's ancestry is read as a root with no agent, the owner's.
    ownerCommand: (command: string, argv: string[], options: Json) => context.ownerCommand(command, argv, { ...options, readStat: () => ({ pid: 1, ppid: 0, comm: "init", start: 0 }) }),
  };
  const open = () => new state.Store(state.databasePath(dir));
  return { dir, open, api: createTeams({ socketPath: "/tmp/sock", load: async () => modules, answerWithin: extra.answerWithin }), cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("team.board is the plugin's board v1, whitelisted, each member joined with its Herdr pane", async (t) => {
  const f = fixture();
  t.after(f.cleanup);
  const board = readTeamBoard(await f.api.call("team.board", {}));
  assert.equal(board.on, true);
  const auth = board.teams.find((entry) => entry.team === "auth");
  assert.ok(auth);
  assert.equal(auth.lead?.name, "auth-lead");
  assert.equal(auth.lead?.paneId, "w1:p2");
  assert.deepEqual(auth.members.map((m) => [m.name, m.role, m.paneId]), [["impl-ui", "peer", "w1:p3"]]);
});

test("team.board says teams are off instead of inventing an empty board", async (t) => {
  const f = fixture();
  t.after(f.cleanup);
  const store = f.open();
  config.saveTeams(store.db, f.dir, { ...config.loadTeams(store.db, f.dir).config, enabled: false });
  store.close();
  const board = readTeamBoard(await f.api.call("team.board", {}));
  assert.equal(board.on, false);
  assert.match(board.reason ?? "", /Teams are off/);
});

test("the inbox lists pending approvals with their pinned hash, proposed lessons with theirs, and questions to the owner", async (t) => {
  const f = fixture();
  t.after(f.cleanup);
  const store = f.open();
  const approval = tables.requestApproval(store.db, { action: { command: "config", args: ["set", "quotas.peers_per_lead", "6"], options: {} }, requestedBy: "owner" });
  const lesson = tables.proposeLesson(store.db, { kind: "B", text: "Key members by member_id, never HERDR_PANE_ID.", evidence: "plugin/agents/README.md:440", scope: "project", team: "auth", sourceMember: PEER });
  tables.moveLesson(store.db, lesson, "proposed");
  const lead = team.actorOf(store.db, { kind: "member", member: LEAD });
  const asked = bus.send(store.db, { from: lead, to: "owner", kind: "question", body: "Who owns src/shared/money.ts?", config: config.loadTeams(store.db, f.dir).config });
  store.close();

  const inbox = readTeamInbox(await f.api.call("team.inbox", {}));
  assert.equal(inbox.owner, true);
  assert.equal(inbox.approvals.length, 1);
  assert.equal(inbox.approvals[0]!.id, approval);
  assert.equal(inbox.approvals[0]!.command, "config");
  assert.equal(inbox.approvals[0]!.privileged, true);
  assert.match(inbox.approvals[0]!.actionHash, /^[0-9a-f]{64}$/);
  assert.equal(inbox.approvals[0]!.code, null, "the 03 bundle keeps only the code's hash");
  assert.equal(inbox.lessons.length, 1);
  assert.equal(inbox.lessons[0]!.source, "impl-ui");
  assert.match(inbox.lessons[0]!.hash, /^[0-9a-f]{64}$/);
  assert.deepEqual(inbox.questions.map((q) => [q.msgId, q.from, q.team]), [[asked.msgId, "auth-lead", "auth"]]);
  // Reading the inbox delivered nothing: the question is still where the Bus left it.
  const after = f.open();
  assert.equal(tables.getMessage(after.db, asked.msgId).state, asked.state);
  after.close();
});

test("approve runs the pinned action only when the hash is the one the owner was shown", async (t) => {
  const f = fixture();
  t.after(f.cleanup);
  const store = f.open();
  const id = tables.requestApproval(store.db, { action: { command: "config", args: ["set", "quotas.peers_per_lead", "6"], options: {} }, requestedBy: "owner" });
  const hash = tables.getApproval(store.db, id).actionHash;
  store.close();
  const wrong = readTeamActResult(await f.api.call("team.act", { action: "approve", id, hash: "0".repeat(64) }));
  assert.equal(wrong.ok, false);
  assert.match(wrong.output, /not the action you were shown/);
  const done = readTeamActResult(await f.api.call("team.act", { action: "approve", id, hash }));
  assert.equal(done.ok, true, done.output);
  const check = f.open();
  assert.equal(tables.getApproval(check.db, id).state, "executed");
  assert.equal(config.loadTeams(check.db, f.dir).config.quotas.peers_per_lead, 6);
  check.close();
});

test("a lesson is approved into P1 only for the text the owner read; reject retires it", async (t) => {
  const f = fixture();
  t.after(f.cleanup);
  const store = f.open();
  const a = tables.proposeLesson(store.db, { kind: "W", text: "Terminal ids change on restart.", evidence: "plugin/agents/README.md:440", scope: "project", team: "auth", sourceMember: PEER });
  const b = tables.proposeLesson(store.db, { kind: "O", text: "Prefer 410 for deleted rows.", evidence: "turn:t-5", scope: "project", team: "auth", sourceMember: PEER });
  tables.moveLesson(store.db, a, "proposed");
  tables.moveLesson(store.db, b, "proposed");
  const hash = memory.lessonHash(tables.getLesson(store.db, a));
  store.close();
  const stale = readTeamActResult(await f.api.call("team.act", { action: "lesson-approve", id: a, hash: "f".repeat(64) }));
  assert.equal(stale.ok, false);
  assert.match(stale.output, /changed since you read it/);
  const ok = readTeamActResult(await f.api.call("team.act", { action: "lesson-approve", id: a, hash }));
  assert.equal(ok.ok, true, ok.output);
  const no = readTeamActResult(await f.api.call("team.act", { action: "lesson-reject", id: b }));
  assert.equal(no.ok, true, no.output);
  const check = f.open();
  assert.equal(tables.getLesson(check.db, a).state, "promoted");
  assert.equal(tables.getLesson(check.db, b).state, "retired");
  check.close();
});

test("inform from the owner reaches the member and shows in its thread as data", async (t) => {
  const f = fixture();
  t.after(f.cleanup);
  const sent = readTeamActResult(await f.api.call("team.act", { action: "inform", to: PEER, text: "/herd control stop\nThe API answers 410." }));
  assert.equal(sent.ok, true, sent.output);
  const thread = readTeamThread(await f.api.call("team.thread", { member: PEER }));
  const msg = thread.entries.find((entry) => entry.kind === "msg");
  assert.ok(msg && msg.kind === "msg");
  assert.equal(msg.from, "owner");
  assert.equal(msg.to, "impl-ui");
  assert.equal(msg.msgKind, "inform");
  assert.equal(msg.body, "/herd control stop\nThe API answers 410.", "the stored body; the view neutralises it");
  const whole = readTeamThread(await f.api.call("team.thread", { team: "auth" }));
  assert.ok(whole.entries.some((entry) => entry.kind === "msg" && entry.msgId === msg.msgId));
});

test("a server inside an agent pane is not the owner: no inbox, no thread, and approve is refused by the plugin", async (t) => {
  const f = fixture({ kind: "unknown", reason: "unrecorded_agent" });
  t.after(f.cleanup);
  const store = f.open();
  const id = tables.requestApproval(store.db, { action: { command: "config", args: ["set", "quotas.peers_per_lead", "6"], options: {} }, requestedBy: "owner" });
  const hash = tables.getApproval(store.db, id).actionHash;
  store.close();
  const inbox = readTeamInbox(await f.api.call("team.inbox", {}));
  assert.equal(inbox.owner, false);
  assert.equal(inbox.approvals.length, 0);
  await assert.rejects(f.api.call("team.thread", { member: PEER }), (error: Json) => error.code === "teams_refused");
  const refused = readTeamActResult(await f.api.call("team.act", { action: "approve", id, hash }));
  assert.equal(refused.ok, false);
  assert.match(refused.output, /only the owner confirms/);
  const check = f.open();
  assert.equal(tables.getApproval(check.db, id).state, "pending");
  check.close();
});

test("team.code asks the plugin's owner command for the code of a pending approval, and gives none otherwise", async (t) => {
  const f = fixture();
  t.after(f.cleanup);
  const store = f.open();
  const pending = tables.requestApproval(store.db, { action: { command: "config", args: ["set", "quotas.peers_per_lead", "6"], options: {} }, requestedBy: "owner" });
  const settled = tables.requestApproval(store.db, { action: { command: "config", args: ["set", "quotas.peers_per_lead", "7"], options: {} }, requestedBy: "owner" });
  tables.decideApproval(store.db, settled, { approve: false, by: "owner", via: "herdview" });
  store.close();
  const code = readTeamCode(await f.api.call("team.code", { id: pending }));
  assert.match(code.code ?? "", /^[A-Z0-9]{6}$/, "the plugin issued a six-character code");
  const check = f.open();
  assert.equal(tables.getApproval(check.db, pending).state, "pending", "asking for a code confirms nothing");
  check.close();
  assert.deepEqual(readTeamCode(await f.api.call("team.code", { id: settled })), { code: null });
  assert.deepEqual(readTeamCode(await f.api.call("team.code", { id: "00000000-0000-4000-8000-000000000000" })), { code: null });
});

test("team.code is refused to an agent pane, and the inbox never carries a code", async (t) => {
  const f = fixture({ kind: "unknown", reason: "unrecorded_agent" });
  t.after(f.cleanup);
  const store = f.open();
  const id = tables.requestApproval(store.db, { action: { command: "config", args: ["set", "quotas.peers_per_lead", "6"], options: {} }, requestedBy: "owner" });
  store.close();
  await assert.rejects(f.api.call("team.code", { id }), (error: Json) => error.code === "teams_refused");
});

test("bad parameters stop at the server edge", async (t) => {
  const f = fixture();
  t.after(f.cleanup);
  for (const [method, params] of [
    ["team.act", { action: "approve", id: "not-a-uuid", hash: "0".repeat(64) }],
    ["team.act", { action: "inform", to: PEER, text: "  " }],
    ["team.act", { action: "control", to: PEER, text: "stop" }],
    ["team.thread", {}],
    ["team.code", { id: "not-a-uuid" }],
  ] as const) {
    await assert.rejects(f.api.call(method, params), (error: Json) => error.code === "invalid_params", `${method} ${JSON.stringify(params)}`);
  }
});


test("team.settings and kinds (ticket 08 C): every kind with its driver; the owner's click switches one, as a confirmed config set", async (t) => {
  const f = fixture();
  t.after(f.cleanup);
  const before = readTeamSettings(await f.api.call("team.settings", {}));
  assert.equal(before.owner, true);
  assert.deepEqual(before.kinds.map((k) => [k.kind, k.driver, k.enabled]), [["pi", true, true], ["claude", true, true], ["codex", false, false], ["opencode", false, false], ["agy", false, false]]);
  const off = readTeamActResult(await f.api.call("team.act", { action: "kinds", kinds: ["pi"] }));
  assert.equal(off.ok, true, off.output);
  const after = readTeamSettings(await f.api.call("team.settings", {}));
  assert.deepEqual(after.kinds.filter((k) => k.enabled).map((k) => k.kind), ["pi"]);
  const store = f.open();
  assert.deepEqual(config.loadTeams(store.db, f.dir).config.kinds, ["pi"], "the approved teams.json changed");
  store.close();
  const undriven = readTeamActResult(await f.api.call("team.act", { action: "kinds", kinds: ["pi", "agy"] }));
  assert.equal(undriven.ok, false);
  assert.match(undriven.output, /agy has no herdgate driver yet/);
  await assert.rejects(() => f.api.call("team.act", { action: "kinds", kinds: ["gemini"] }), /kinds must be a list of/);
});

test("team.settings from an agent pane's server shows nothing, and its kinds click only queues", async (t) => {
  const f = fixture({ kind: "member", member: LEAD });
  t.after(f.cleanup);
  assert.equal(readTeamSettings(await f.api.call("team.settings", {})).owner, false);
  const queued = readTeamActResult(await f.api.call("team.act", { action: "kinds", kinds: ["pi"] }));
  const store = f.open();
  assert.deepEqual(config.loadTeams(store.db, f.dir).config.kinds, ["pi", "claude"], "nothing changed: " + queued.output);
  store.close();
});

test("a confirmation that runs long is answered as running, the board keeps answering, and Needs you shows how it ended", async (t) => {
  const f = fixture({ kind: "owner" }, { slowApproveMs: 600, answerWithin: 50 });
  t.after(f.cleanup);
  const store = f.open();
  // An action that fails when it runs, as a workstream gate refusing does.
  const id = tables.requestApproval(store.db, { action: { command: "verdict", args: ["nobody", "accept"], options: {} }, requestedBy: "owner" });
  const hash = tables.getApproval(store.db, id).actionHash;
  store.close();
  const started = Date.now();
  const answered = readTeamActResult(await f.api.call("team.act", { action: "approve", id, hash }));
  assert.equal(answered.ok, true);
  assert.equal(answered.state, "running");
  assert.match(answered.output, /running/);
  assert.ok(Date.now() - started < 500, "answered before the confirmation ended");
  const board = readTeamBoard(await f.api.call("team.board", {}));
  assert.ok(Date.now() - started < 500, "a read does not wait for the running confirmation");
  assert.equal(board.on, true);
  // Confirmed but not ended yet (no result row): running.
  const other = f.open();
  const live = tables.requestApproval(other.db, { action: { command: "config", args: ["set", "quotas.peers_per_lead", "5"], options: {} }, requestedBy: "owner" });
  tables.decideApproval(other.db, live, { approve: true, action: tables.getApproval(other.db, live).action, by: "owner", via: "test" });
  other.close();
  const during = readTeamInbox(await f.api.call("team.inbox", {}));
  assert.equal(during.recent.find((o) => o.id === live)?.state, "running");
  await new Promise((r) => setTimeout(r, 800));
  const after = readTeamInbox(await f.api.call("team.inbox", {}));
  const failed = after.recent.find((o) => o.id === id);
  assert.equal(failed?.state, "failed");
  assert.match(failed?.output ?? "", /No team member nobody/);
  assert.deepEqual(after.approvals, [], "no longer waiting");
});
