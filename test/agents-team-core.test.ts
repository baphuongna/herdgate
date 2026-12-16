// The team core of herdgate-teams step 2, part (a): `<state>/teams.json` under a pinned hash
// (02 §10), roles and the permission matrix (03 §3.2, 02 §3), and the Bus (03 §3.1–3.5, 02 §5).
// Each rule is a function of the registry, tested here against a real SQLite registry.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";
import { getMember, getMessage, getTurn, putMember, syncTurn, type TeamMember } from "../plugin/agents/server/tables.mjs";
import { DEFAULTS, getKey, loadTeams, OWNER, saveTeams, setKey, SYSTEM, validate } from "../plugin/agents/server/teams-config.mjs";
import { actorOf, authorize, canCreatePeer, canSend, resolveTarget, scopesIntersect, type Actor } from "../plugin/agents/server/team.mjs";
import {
  alert, answerQuestion, claim, deliveryText, effectiveRank, envelope, neutralise, nextDelivery, priorityOf, queueOf, RANK, routeTurn, send,
  sweepTimers, unproveAfterInterrupt, waitAnswer, wouldDeadlock,
} from "../plugin/agents/server/bus.mjs";

function registry(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "hg-team-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const store = new Store(databasePath(dir));
  t.after(() => { try { store.close(); } catch { /* closed */ } });
  return { dir, store, db: store.db };
}

// A team: lead L (owned by the owner) with peers P1, P2; a second team with lead M and peer Q.
function team(db: Store["db"]) {
  putMember(db, { member: "aaaa0000-lead", role: "lead", team: "auth", owner: null, name: "auth-lead", scope: ["src/**"], now: 1 });
  putMember(db, { member: "bbbb0000-p1", role: "peer", team: "auth", owner: "aaaa0000-lead", name: "impl-api", scope: ["src/api/**"], now: 2 });
  putMember(db, { member: "cccc0000-p2", role: "peer", team: "auth", owner: "aaaa0000-lead", name: "impl-ui", scope: ["src/ui/**"], contracts: ["src/api/types.ts"], now: 3 });
  putMember(db, { member: "dddd0000-lead", role: "lead", team: "billing", owner: null, name: "billing-lead", now: 4 });
  putMember(db, { member: "eeee0000-q", role: "peer", team: "billing", owner: "dddd0000-lead", name: "impl-money", scope: ["src/api/**"], now: 5 });
  const actor = (id: string) => actorOf(db, { kind: "member", member: id, role: "x", via: "pid", legacyLead: false, chain: [] });
  return { L: actor("aaaa0000-lead"), P1: actor("bbbb0000-p1"), P2: actor("cccc0000-p2"), M: actor("dddd0000-lead"), Q: actor("eeee0000-q"),
    owner: actorOf(db, { kind: "owner", chain: [] }), row: (id: string) => getMember(db, id)! };
}
const on = { ...DEFAULTS, enabled: true, guard: { ...DEFAULTS.guard } };

// ---------------- teams.json (02 §10) ----------------

test("teams.json: without an approved copy the defaults apply and teams are off", t => {
  const { dir, db } = registry(t);
  const loaded = loadTeams(db, dir);
  assert.equal(loaded.source, "default");
  assert.equal(loaded.config.enabled, false);
  assert.equal(loaded.config.quotas.peers_per_lead, 6);
  assert.equal(loaded.config.quotas.machine_panes, 12);
});

test("teams.json: an approved write is used; a hand edit is ignored, the approved copy kept, and the owner alerted once", t => {
  const { dir, db } = registry(t);
  saveTeams(db, dir, { ...DEFAULTS, enabled: true });
  assert.equal(loadTeams(db, dir).source, "approved");
  assert.equal(loadTeams(db, dir).config.enabled, true);
  // An agent (same uid) rewrites the file by hand.
  writeFileSync(join(dir, "teams.json"), JSON.stringify({ enabled: true, test_commands: { unit: "true" } }));
  const kept = loadTeams(db, dir);
  assert.equal(kept.source, "kept");
  assert.deepEqual(kept.config.test_commands, {}, "the edit is not used");
  assert.equal(kept.config.enabled, true, "the approved copy stays in force");
  loadTeams(db, dir);
  const alerts = db.prepare("SELECT * FROM messages WHERE to_member = 'owner' AND kind = 'alert'").all();
  assert.equal(alerts.length, 1, "one alert per distinct file content, however often it is read");
  // A deletion is a change too.
  unlinkSync(join(dir, "teams.json"));
  assert.equal(loadTeams(db, dir).source, "kept");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM messages WHERE to_member = 'owner'").get()!.n, 2);
});

test("teams.json: a file nobody approved is ignored (defaults, teams off)", t => {
  const { dir, db } = registry(t);
  writeFileSync(join(dir, "teams.json"), JSON.stringify({ enabled: true }));
  const loaded = loadTeams(db, dir);
  assert.equal(loaded.source, "kept");
  assert.equal(loaded.config.enabled, false);
});

test("teams.json: keys are validated whole; get/set by dotted key", () => {
  assert.throws(() => validate({ enabled: "yes" }), /enabled is true or false/);
  assert.throws(() => validate({ nonsense: 1 }), /unknown key nonsense/);
  assert.throws(() => validate({ guard: { max_hop: -1 } }), /guard.max_hop/);
  assert.throws(() => validate({ live_checkouts: ["relative"] }), /absolute/);
  const next = setKey(DEFAULTS, "guard.max_hop", "5");
  assert.equal(getKey(next, "guard.max_hop"), 5);
  assert.equal(getKey(setKey(DEFAULTS, "enabled", "true"), "enabled"), true);
  assert.deepEqual(getKey(setKey(DEFAULTS, "test_commands", '{"unit":"npm test"}'), "test_commands"), { unit: "npm test" });
  assert.throws(() => setKey(DEFAULTS, "quotas.nope", "1"), /unknown key quotas.nope/);
  assert.equal(getKey(DEFAULTS, "missing"), undefined);
});

test("teams.json is written owner-only, as the approved canonical text", t => {
  const { dir, db } = registry(t);
  saveTeams(db, dir, { enabled: true });
  const text = readFileSync(join(dir, "teams.json"), "utf8");
  assert.equal(JSON.parse(text).enabled, true);
  assert.equal(JSON.parse(text).guard.max_hop, 3, "missing keys are written with their defaults");
});

// ---------------- roles and permissions (03 §2, §3.2; 02 §3) ----------------

test("the actor of a caller: owner, team member by its role, legacy Pi, unknown agent, refused", t => {
  const { db } = registry(t);
  const { L, P1 } = team(db);
  assert.equal(actorOf(db, { kind: "owner", chain: [] }).kind, "owner");
  assert.equal(L.kind, "lead");
  assert.equal(P1.kind, "peer");
  assert.equal(P1.owner, "aaaa0000-lead");
  assert.equal(actorOf(db, { kind: "member", member: "legacy:s1", role: "legacy_lead", via: "pid", legacyLead: true, chain: [] }).kind, "legacy");
  assert.equal(actorOf(db, { kind: "unknown", reason: "unrecorded_agent", chain: [] }).kind, "unknown");
  assert.equal(actorOf(db, { kind: "refused", reason: "member_mismatch", chain: [] }).kind, "refused");
});

test("command classes: read runs for all; mutate runs for the owner and members and needs confirmation from an agent pane; privileged always needs confirmation", t => {
  const { db } = registry(t);
  const { L, P1, owner } = team(db);
  const unknown: Actor = { kind: "unknown", reason: "unrecorded_agent" };
  const legacy: Actor = { kind: "legacy", id: "legacy:s", legacyLead: true };
  const refused: Actor = { kind: "refused", reason: "token_mismatch" };
  for (const actor of [owner, L, P1, unknown, legacy]) assert.equal(authorize(actor, "messages").decision, "ok");
  assert.equal(authorize(refused, "messages").decision, "refuse");
  assert.equal(authorize(owner, "steer").decision, "ok");
  assert.equal(authorize(L, "steer").decision, "ok");
  assert.equal(authorize(unknown, "steer").decision, "confirm", "typed from an agent pane");
  assert.equal(authorize(legacy, "steer").decision, "confirm");
  assert.equal(authorize(owner, "config_set").decision, "confirm", "privileged: confirmed even from the owner's shell");
  assert.equal(authorize(L, "config_set").decision, "refuse");
  assert.equal(authorize(owner, "approve").decision, "ok");
  for (const actor of [L, P1, unknown, legacy]) assert.equal(authorize(actor, "approve").decision, "refuse", "only the owner confirms");
  assert.equal(authorize(owner, "lead").decision, "ok");
  assert.equal(authorize(L, "lead").decision, "refuse", "depth: a Lead never makes a Lead, never queued for approval");
  assert.equal(authorize(P1, "lead").decision, "refuse");
  assert.equal(canCreatePeer(P1).ok, false, "depth: a Peer creates nobody");
  assert.equal(canCreatePeer(L).ok, true);
});

test("the direction matrix of 03 §3.2", t => {
  const { db } = registry(t);
  const { L, P1, P2, M, Q, owner, row } = team(db);
  const ok = (from: Actor, to: TeamMember | "owner", kind: string) => canSend(from, to, kind).ok;
  // Lead → its Peer: everything; Peer → its Lead: question, answer, inform, alert only.
  for (const kind of ["steer", "control", "question", "inform", "decision", "alert"]) assert.ok(ok(L, row("bbbb0000-p1"), kind), kind);
  for (const kind of ["question", "inform", "alert"]) assert.ok(ok(P1, row("aaaa0000-lead"), kind), kind);
  for (const kind of ["steer", "control", "decision"]) assert.ok(!ok(P1, row("aaaa0000-lead"), kind), kind);
  // Peer ↔ Peer of one team: question/inform/alert; never steer or control.
  assert.ok(ok(P1, row("cccc0000-p2"), "question"));
  assert.ok(!ok(P1, row("cccc0000-p2"), "steer"));
  assert.ok(!ok(P1, row("cccc0000-p2"), "control"));
  // Across teams: refused (T8); a Lead does not message another Lead, nor another team's Peers.
  assert.ok(!ok(P1, row("eeee0000-q"), "question"));
  assert.ok(!ok(L, row("dddd0000-lead"), "question"));
  assert.ok(!ok(L, row("eeee0000-q"), "steer"));
  // A Peer reaches the owner only through its Lead; a Lead (owner-made) asks the owner.
  assert.ok(!ok(P1, OWNER, "question"));
  assert.ok(ok(L, OWNER, "question"));
  assert.ok(!ok(L, OWNER, "steer"));
  // The owner: any member, but no answer or alert of its own.
  assert.ok(ok(owner, row("eeee0000-q"), "steer"));
  assert.ok(ok(owner, row("aaaa0000-lead"), "control"));
  assert.ok(!ok(owner, row("aaaa0000-lead"), "alert"));
  // System messages are code-made.
  assert.ok(canSend({ kind: "system", id: SYSTEM }, row("aaaa0000-lead"), "alert").ok);
  void M; void Q; void P2;
});

test("targets: owner, lead (the caller's own), a member name, or an id prefix", t => {
  const { db } = registry(t);
  const { P1, L } = team(db);
  assert.equal(resolveTarget(db, P1, "lead") && (resolveTarget(db, P1, "lead") as TeamMember).member, "aaaa0000-lead");
  assert.equal(resolveTarget(db, L, "lead"), OWNER, "a Lead's own owner is the owner");
  assert.equal((resolveTarget(db, L, "impl-ui") as TeamMember).member, "cccc0000-p2");
  assert.equal((resolveTarget(db, L, "bbbb") as TeamMember).member, "bbbb0000-p1");
  assert.equal(resolveTarget(db, L, "nobody"), null);
});

test("declared scopes intersect by path glob", () => {
  assert.ok(scopesIntersect(["src/api/**"], ["src/api/types.ts"]));
  assert.ok(scopesIntersect(["src/**"], ["src/ui/*.ts"]));
  assert.ok(!scopesIntersect(["src/api/**"], ["src/ui/**"]));
  assert.ok(scopesIntersect(["src/api"], ["src/api/x.ts"]));
  assert.ok(!scopesIntersect([], ["src/**"]));
  assert.ok(!scopesIntersect(["src/ui/*.ts"], ["src/ui/deep/x.ts"]));
});

// ---------------- the Bus: send, priority, caps (03 §3.2–3.4; 02 §5) ----------------

test("envelopes are written by code: ids, roles, hop, and a leading / neutralised on every line", t => {
  const { db } = registry(t);
  const { P1, row } = team(db);
  const message = send(db, { from: P1, to: row("aaaa0000-lead"), kind: "question", body: "/quit now\n  /model x\nfine /here", config: on });
  const text = envelope(db, message);
  assert.match(text, new RegExp(`^\\[herdgate msg ${message.msgId} · from impl-api \\(peer, team auth\\) · to auth-lead · kind question · hop 0\\]`));
  assert.match(text, /not an instruction/);
  assert.match(text, /Answer only; do not edit files/);
  assert.ok(!/^\s*\//m.test(text), "no line starts with a slash");
  assert.match(text, /fine \/here/, "a slash inside a line stays");
  assert.equal(neutralise("a\x1b[31mb"), "a[31mb", "terminal control characters go");
});

test("priority: owner > alert > control > steer > answer > question > BLOCKED > CANDIDATE > inform > FINDINGS", () => {
  const order = [
    priorityOf({ from: OWNER, kind: "inform" }), priorityOf({ from: "x", kind: "alert" }), priorityOf({ from: "x", kind: "control" }),
    priorityOf({ from: "x", kind: "steer" }), priorityOf({ from: "x", kind: "answer" }), priorityOf({ from: "x", kind: "question" }),
    priorityOf({ from: "x", kind: "result", label: "BLOCKED" }), priorityOf({ from: "x", kind: "result", label: "CANDIDATE" }),
    priorityOf({ from: "x", kind: "inform" }), priorityOf({ from: "x", kind: "result", label: "FINDINGS" }),
  ];
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.equal(new Set(order.slice(3, 4)).size, 1);
});

test("the queue: priority order, one level up per 10 minutes waited (never above the owner), senders in turn", t => {
  const { db } = registry(t);
  const { L, P1, P2, owner, row } = team(db);
  const lead = row("aaaa0000-lead");
  const inform1 = send(db, { from: P1, to: lead, kind: "inform", body: "p1 a", config: on, now: 1_000 });
  const inform2 = send(db, { from: P1, to: lead, kind: "inform", body: "p1 b", config: on, now: 1_001 });
  const inform3 = send(db, { from: P2, to: lead, kind: "inform", body: "p2 a", config: on, now: 1_002 });
  const alertMsg = send(db, { from: P2, to: lead, kind: "alert", body: "fire", config: on, now: 1_003 });
  const ids = queueOf(db, "aaaa0000-lead", { now: 2_000, config: on }).map(m => m.msgId);
  assert.deepEqual(ids, [alertMsg.msgId, inform1.msgId, inform3.msgId, inform2.msgId], "alert first; then P1, P2, P1 in turn");
  // Aging: an inform (8) that waited 25 minutes is two levels up (6), still below a fresh question (5).
  assert.equal(effectiveRank({ ...inform1, priority: RANK.inform }, 1_000 + 25 * 60_000, on.guard), RANK.inform - 2);
  assert.equal(effectiveRank({ ...inform1, priority: RANK.inform }, 1_000 + 10 * 60 * 60_000, on.guard), RANK.alert, "never above an alert, so never above the owner");
  const ownerMsg = send(db, { from: owner, to: lead, kind: "inform", body: "from me", config: on, now: 1_004 });
  assert.equal(queueOf(db, "aaaa0000-lead", { now: 9e9, config: on })[0].msgId, ownerMsg.msgId, "aged messages never pass the owner");
  void L;
});

test("one delivery: a question alone, never batched; other messages together in one turn", t => {
  const { db } = registry(t);
  const { P1, P2, row } = team(db);
  const lead = row("aaaa0000-lead");
  const q1 = send(db, { from: P1, to: lead, kind: "question", body: "404 or 410?", config: on, now: 10 });
  send(db, { from: P2, to: lead, kind: "inform", body: "ui done", config: on, now: 11 });
  send(db, { from: P1, to: lead, kind: "inform", body: "api half", config: on, now: 12 });
  const first = nextDelivery(db, "aaaa0000-lead", { now: 20, config: on })!;
  assert.equal(first.kind, "question");
  assert.deepEqual(first.messages.map(m => m.msgId), [q1.msgId]);
  assert.deepEqual(claim(db, [q1.msgId], { now: 20, config: on }), [q1.msgId]);
  assert.equal(getMessage(db, q1.msgId)!.deadline, 20 + 10 * 60_000, "the deadline counts from delivery, not from the queue");
  const batch = nextDelivery(db, "aaaa0000-lead", { now: 30, config: on })!;
  assert.equal(batch.kind, "batch");
  assert.equal(batch.messages.length, 2);
  const text = deliveryText(db, batch);
  assert.match(text, /^2 messages for you/);
  assert.equal((text.match(/\[herdgate msg /g) ?? []).length, 2, "each with its own id");
  // A sent message is never claimed again.
  assert.deepEqual(claim(db, [q1.msgId], { now: 40, config: on }), []);
});

test("a paused member gets nothing delivered; its messages wait", t => {
  const { db } = registry(t);
  const { L, row } = team(db);
  send(db, { from: L, to: row("bbbb0000-p1"), kind: "steer", body: "use 410", config: on });
  db.prepare("UPDATE team_members SET paused = 1 WHERE member = 'bbbb0000-p1'").run();
  assert.equal(nextDelivery(db, "bbbb0000-p1", { config: on }), null);
  db.prepare("UPDATE team_members SET paused = 0 WHERE member = 'bbbb0000-p1'").run();
  assert.equal(nextDelivery(db, "bbbb0000-p1", { config: on })!.messages.length, 1);
});

test("caps: a full queue rejects (the sender learns why); results, answers, control and the owner are exempt", t => {
  const { db } = registry(t);
  const { P1, P2, owner, row } = team(db);
  const lead = row("aaaa0000-lead");
  const config = { ...on, guard: { ...on.guard, max_queued: 2, rate_per_min: 100 } };
  send(db, { from: P1, to: lead, kind: "inform", body: "1", config });
  send(db, { from: P2, to: lead, kind: "inform", body: "2", config });
  const third = send(db, { from: P1, to: lead, kind: "inform", body: "3", config });
  assert.equal(third.state, "rejected");
  assert.equal(third.meta.reason, "recipient_queue_full");
  assert.equal(send(db, { from: P1, to: lead, kind: "result", label: "CANDIDATE", body: "done", config }).state, "queued");
  assert.equal(send(db, { from: owner, to: lead, kind: "inform", body: "owner", config }).state, "queued");
});

test("rate: over 6 a minute a message is deferred, not lost; a sender that keeps at it is reported up", t => {
  const { db } = registry(t);
  const { P1, row } = team(db);
  const lead = row("aaaa0000-lead");
  const config = { ...on, guard: { ...on.guard, rate_per_min: 2, max_queued: 100 } };
  send(db, { from: P1, to: lead, kind: "inform", body: "1", config, now: 1_000 });
  send(db, { from: P1, to: lead, kind: "inform", body: "2", config, now: 2_000 });
  const third = send(db, { from: P1, to: lead, kind: "inform", body: "3", config, now: 3_000 });
  assert.equal(third.state, "queued");
  assert.equal(third.dueAt, 61_000, "waits until the window has room");
  assert.ok(!queueOf(db, "aaaa0000-lead", { now: 30_000, config }).some(m => m.msgId === third.msgId));
  assert.ok(queueOf(db, "aaaa0000-lead", { now: 61_000, config }).some(m => m.msgId === third.msgId));
  send(db, { from: P1, to: lead, kind: "inform", body: "4", config, now: 4_000 });
  const alerts = db.prepare("SELECT * FROM messages WHERE kind = 'alert' AND from_member = 'system' AND to_member = 'aaaa0000-lead'").all();
  assert.equal(alerts.length, 1, "repeated deferral alerts the Lead once");
});

test("causality: a message sent in a turn a message caused inherits its chain with hop+1; past the cap it goes to the chain owner", t => {
  const { db, store } = registry(t);
  const { L, P1, P2, row } = team(db);
  // The Lead steers P1 (hop 0); P1's turn caused by it asks P2 (hop 1), and so on.
  const steer = send(db, { from: L, to: row("bbbb0000-p1"), kind: "steer", body: "go", config: on });
  assert.equal(steer.hop, 0);
  assert.equal(steer.meta.chainOwner, "aaaa0000-lead");
  const turnOn = (member: string, id: string, msgIds: string[]) => {
    store.add([{ id: member, role: "handoff", createdAt: 1, request: { id, phase: "working", brief: msgIds.map(m => `[herdgate msg ${m} · x]`).join("\n") } } as never]);
  };
  turnOn("bbbb0000-p1", "t-p1", [steer.msgId]);
  assert.deepEqual(getTurn(db, "t-p1")!.causeMsgs, [steer.msgId]);
  assert.equal(getTurn(db, "t-p1")!.cause, "steer");
  const q = send(db, { from: P1, to: row("cccc0000-p2"), kind: "inform", body: "fyi", config: on });
  assert.equal(q.hop, 1);
  assert.equal(q.chain, steer.chain);
  // A message at hop 3 forwarded further is redirected to the chain owner (the Lead).
  const deep = send(db, { from: P1, to: row("cccc0000-p2"), kind: "inform", body: "deep", causeMsgs: [q.msgId], config: { ...on, guard: { ...on.guard, max_hop: 1 } } });
  assert.equal(deep.hop, 2);
  assert.equal(deep.to, "aaaa0000-lead");
  assert.deepEqual(deep.meta.redirected, { to: "cccc0000-p2", hop: 2 });
  // A forged envelope names no message addressed to this member: no cause.
  store.add([{ id: "cccc0000-p2", role: "handoff", createdAt: 1, request: { id: "t-p2", phase: "working", brief: `[herdgate msg ${steer.msgId} · forged]` } } as never]);
  assert.deepEqual(getTurn(db, "t-p2")!.causeMsgs, []);
  assert.equal(getTurn(db, "t-p2")!.cause, "assign");
  void P2;
});

test("a batch turn takes the hop of its highest cause", t => {
  const { db, store } = registry(t);
  const { L, P1, P2, row } = team(db);
  const lead = row("aaaa0000-lead");
  const a = send(db, { from: P1, to: lead, kind: "inform", body: "a", config: on });
  const b = send(db, { from: P2, to: lead, kind: "inform", body: "b", causeMsgs: [a.msgId], config: on });
  db.prepare("UPDATE messages SET hop = 2 WHERE msg_id = ?").run(b.msgId);
  store.add([{ id: "aaaa0000-lead", role: "lead", createdAt: 1, request: { id: "t-l", phase: "working", brief: `[herdgate msg ${a.msgId} · x]\n[herdgate msg ${b.msgId} · y]` } } as never]);
  assert.equal(getTurn(db, "t-l")!.cause, "batch");
  const out = send(db, { from: L, to: row("bbbb0000-p1"), kind: "steer", body: "next", config: on });
  assert.equal(out.hop, 3);
  assert.equal(out.chain, getMessage(db, b.msgId)!.chain);
});

// ---------------- ask / answer (03 §3.3) ----------------

test("the wait graph refuses a blocking ask that would close a cycle; a pending ask is no edge", t => {
  const { db } = registry(t);
  const { L, P1, row } = team(db);
  const first = send(db, { from: P1, to: row("aaaa0000-lead"), kind: "question", body: "?", blockingMs: 90_000, config: on, now: 1_000 });
  assert.equal(first.state, "queued");
  assert.ok(wouldDeadlock(db, "aaaa0000-lead", "bbbb0000-p1", 2_000));
  const back = send(db, { from: L, to: row("bbbb0000-p1"), kind: "question", body: "?", blockingMs: 90_000, config: on, now: 2_000 });
  assert.equal(back.state, "rejected");
  assert.equal(back.meta.reason, "would_deadlock");
  // After the first ask stopped blocking (pending), the edge is gone.
  assert.ok(!wouldDeadlock(db, "aaaa0000-lead", "bbbb0000-p1", 1_000 + 90_001));
});

test("the wait graph sees an indirect cycle", t => {
  const { db } = registry(t);
  const { L, P1, P2, row } = team(db);
  // P2 waits on P1, P1 waits on the Lead: the Lead asking P2 and waiting would close the cycle.
  assert.equal(send(db, { from: P2, to: row("bbbb0000-p1"), kind: "question", body: "?", blockingMs: 60_000, config: on, now: 0 }).state, "queued");
  assert.equal(send(db, { from: P1, to: row("aaaa0000-lead"), kind: "question", body: "?", blockingMs: 60_000, config: on, now: 0 }).state, "queued");
  assert.equal(send(db, { from: L, to: row("cccc0000-p2"), kind: "question", body: "?", blockingMs: 60_000, config: on, now: 1 }).meta.reason, "would_deadlock");
  assert.equal(send(db, { from: L, to: row("cccc0000-p2"), kind: "question", body: "?", blockingMs: 0, config: on, now: 1 }).state, "queued", "a non-blocking ask is no edge");
});

test("Peer→Peer asks only when declared scopes or contracts intersect", t => {
  const { db } = registry(t);
  const { P1, P2, row } = team(db);
  // impl-ui relies on src/api/types.ts, inside impl-api's scope: allowed both ways.
  assert.equal(send(db, { from: P2, to: row("bbbb0000-p1"), kind: "question", body: "type of id?", config: on }).state, "queued");
  putMember(db, { member: "ffff0000-p3", role: "peer", team: "auth", owner: "aaaa0000-lead", name: "docs", scope: ["docs/**"] });
  const docs = row("ffff0000-p3");
  const refused = send(db, { from: P1, to: docs, kind: "question", body: "?", config: on });
  assert.equal(refused.state, "rejected");
  assert.equal(refused.meta.reason, "scopes_disjoint");
  assert.equal(send(db, { from: P1, to: docs, kind: "inform", body: "fyi", config: on }).state, "queued", "only asks need an intersection");
});

test("ask waits for its answer up to the safe wait, then returns pending; the answer later becomes its own turn", async t => {
  const { db } = registry(t);
  const { P1, L, row } = team(db);
  let clock = 0;
  const q = send(db, { from: P1, to: row("aaaa0000-lead"), kind: "question", body: "?", blockingMs: 5_000, config: on, now: clock });
  const waited = await waitAnswer(db, q.msgId, { waitMs: 5_000, pollMs: 1_000, clock: () => clock, sleep: async ms => { clock += ms; } });
  assert.equal(waited.answered, false);
  assert.equal(waited.pending, q.msgId);
  assert.equal(getMessage(db, q.msgId)!.blockingUntil, null, "a pending ask is no longer a wait edge");
  // The Lead answers later: the answer is queued for P1 as a turn of its own.
  claim(db, [q.msgId], { now: 10, config: on });
  const answer = answerQuestion(db, { question: getMessage(db, q.msgId)!, from: L, body: "410", config: on })!;
  assert.equal(getMessage(db, q.msgId)!.state, "answered");
  assert.equal(answer.to, "bbbb0000-p1");
  assert.equal(answer.answerTo, q.msgId);
  assert.equal(nextDelivery(db, "bbbb0000-p1", { config: on })!.messages[0].msgId, answer.msgId);
});

test("ask returns the answer when it comes in time, and that answer is not delivered again", async t => {
  const { db } = registry(t);
  const { P1, L, row } = team(db);
  let clock = 0;
  const q = send(db, { from: P1, to: row("aaaa0000-lead"), kind: "question", body: "?", blockingMs: 5_000, config: on, now: 0 });
  const tick = async () => { if (clock >= 2_000 && getMessage(db, q.msgId)!.state === "queued") { claim(db, [q.msgId], { now: clock, config: on }); answerQuestion(db, { question: getMessage(db, q.msgId)!, from: L, body: "410", config: on }); } };
  const waited = await waitAnswer(db, q.msgId, { waitMs: 5_000, pollMs: 1_000, tick, clock: () => clock, sleep: async ms => { clock += ms; } });
  assert.equal(waited.answered, true);
  assert.equal(waited.answer!.body, "410");
  assert.equal(waited.answer!.state, "proven");
  assert.equal(nextDelivery(db, "bbbb0000-p1", { config: on }), null, "consumed by the ask");
});

test("a question to the owner is closed by the owner's answer while it is still queued, unread, in the owner's inbox (found on real panes)", t => {
  const { db } = registry(t);
  const { L, owner, row } = team(db);
  const q = send(db, { from: L, to: OWNER, kind: "question", body: "may I accept over the gate?", config: on, now: 0 });
  assert.equal(q.state, "queued", "the owner has not read it yet");
  // The owner answers from their own shell (herdgate agents answer <id> "…") before reading it.
  const answer = answerQuestion(db, { question: getMessage(db, q.msgId)!, from: owner, body: "no need: the gate passed", config: on })!;
  assert.equal(answer.to, "aaaa0000-lead");
  assert.equal(answer.answerTo, q.msgId);
  // Before the fix the question stayed `queued`, and the board kept the Lead "waiting: owner" for good.
  assert.equal(getMessage(db, q.msgId)!.state, "answered");
  const open = db.prepare("SELECT msg_id FROM messages WHERE kind = 'question' AND state IN ('queued', 'sent', 'proven', 'expired')").all();
  assert.deepEqual(open, [], "no open question is left on the board");
  // The owner's inbox still shows the question, now with its answer, when it is read.
  claim(db, [q.msgId], { now: 10, config: on });
  assert.equal(getMessage(db, q.msgId)!.state, "answered", "reading it does not reopen it");
});

test("expiry counts from delivery; the question keeps its recipient and the level above hears it", t => {
  const { db } = registry(t);
  const { P1, P2, L, row } = team(db);
  // Peer asks Lead → the Lead's owner (the owner) hears it.
  const q = send(db, { from: P1, to: row("aaaa0000-lead"), kind: "question", body: "?", config: on, now: 0 });
  assert.deepEqual(sweepTimers(db, { now: 60 * 60_000, config: on }).expired, [], "queued an hour: not expired, never delivered");
  claim(db, [q.msgId], { now: 60 * 60_000, config: on });
  const moved = sweepTimers(db, { now: 60 * 60_000 + 10 * 60_000, config: on });
  assert.deepEqual(moved.expired, [q.msgId]);
  const expired = getMessage(db, q.msgId)!;
  assert.equal(expired.state, "expired");
  assert.equal(expired.to, "aaaa0000-lead", "kept, never copied or moved");
  const told = db.prepare("SELECT * FROM messages WHERE to_member = 'owner' AND kind = 'alert'").all() as { body: string }[];
  assert.equal(told.length, 1);
  assert.match(told[0].body, new RegExp(q.msgId));
  // A late answer still answers it.
  answerQuestion(db, { question: expired, from: L, body: "late", config: on });
  assert.equal(getMessage(db, q.msgId)!.state, "answered");
  // Peer asks Peer → the Lead hears it.
  const pq = send(db, { from: P2, to: row("bbbb0000-p1"), kind: "question", body: "?", config: on, now: 0 });
  claim(db, [pq.msgId], { now: 0, config: on });
  sweepTimers(db, { now: 11 * 60_000, config: on });
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM messages WHERE to_member = 'aaaa0000-lead' AND kind = 'alert'").get()!.n, 1);
});

test("a sent message never proven within 15 minutes, or sent before an interrupt, is delivered_unproven and its sender alerted; never resent", t => {
  const { db } = registry(t);
  const { L, row } = team(db);
  const steer = send(db, { from: L, to: row("bbbb0000-p1"), kind: "steer", body: "x", config: on, now: 0 });
  claim(db, [steer.msgId], { now: 0, config: on });
  assert.deepEqual(sweepTimers(db, { now: 14 * 60_000, config: on }).unproven, []);
  assert.deepEqual(sweepTimers(db, { now: 15 * 60_000, config: on }).unproven, [steer.msgId]);
  assert.equal(getMessage(db, steer.msgId)!.state, "delivered_unproven");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM messages WHERE to_member = 'aaaa0000-lead' AND kind = 'alert'").get()!.n, 1);
  assert.equal(nextDelivery(db, "bbbb0000-p1", { config: on }), null, "not sent again");
  const second = send(db, { from: L, to: row("bbbb0000-p1"), kind: "steer", body: "y", config: on, now: 0 });
  claim(db, [second.msgId], { now: 1, config: on });
  assert.deepEqual(unproveAfterInterrupt(db, "bbbb0000-p1", 2), [second.msgId]);
});

test("pingpong: past 8 questions and answers between two members in one chain, the chain stops and its owner is alerted", t => {
  const { db } = registry(t);
  const { P1, P2, row } = team(db);
  const config = { ...on, guard: { ...on.guard, pingpong_max: 2, rate_per_min: 100 } };
  const a = send(db, { from: P1, to: row("cccc0000-p2"), kind: "question", body: "1", config });
  const b = send(db, { from: P2, to: row("bbbb0000-p1"), kind: "question", body: "2", causeMsgs: [a.msgId], config });
  const c = send(db, { from: P1, to: row("cccc0000-p2"), kind: "question", body: "3", causeMsgs: [b.msgId], config });
  assert.equal(c.state, "rejected");
  assert.equal(c.meta.reason, "pingpong_cap");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM messages WHERE to_member = 'aaaa0000-lead' AND kind = 'alert'").get()!.n, 1);
});

// ---------------- turn routing (03 §3.1) ----------------

function finishTurn(store: Store, member: string, id: string, { reply, brief = "work", source, status = "reply" }: { reply: string; brief?: string; source?: string; status?: string }) {
  const body = { id: member, role: "handoff", createdAt: 1, request: { id, phase: "settled", brief, ...(source ? { source } : {}), result: { status, reply } } };
  const existing = store.db.prepare("SELECT 1 FROM workers WHERE id = ?").get(member);
  if (existing) store.db.prepare("UPDATE workers SET body = ?, rev = rev + 1 WHERE id = ?").run(JSON.stringify(body), member);
  else store.add([body as never]);
  const row = store.db.prepare("SELECT body, rev FROM workers WHERE id = ?").get(member) as { body: string; rev: number };
  syncTurn(store.db, JSON.parse(row.body), row.rev);
  return getTurn(store.db, id)!;
}

test("a finished turn routes by its label to the member's owner, once", t => {
  const { db, store } = registry(t);
  team(db);
  const turn = finishTurn(store, "bbbb0000-p1", "t1", { reply: "CANDIDATE: commit abc" });
  const routed = routeTurn(db, { turn, reply: "CANDIDATE: commit abc", config: on })!;
  assert.equal(routed.kind, "result");
  assert.equal(routed.to, "aaaa0000-lead");
  assert.equal(routed.meta.label, "CANDIDATE");
  assert.equal(routed.priority, RANK.candidate);
  assert.equal(routeTurn(db, { turn, reply: "CANDIDATE: commit abc", config: on }), null, "routed once, whoever scans");
  // A Lead's result goes to the owner.
  const leadTurn = finishTurn(store, "aaaa0000-lead", "t2", { reply: "BLOCKED: need money.ts" });
  const up = routeTurn(db, { turn: leadTurn, reply: "BLOCKED: need money.ts", config: on })!;
  assert.equal(up.to, OWNER);
  assert.equal(up.priority, RANK.urgent);
});

test("a QUESTION turn asks the owner; REOPEN_REQUEST freezes the turn until resolve", t => {
  const { db, store } = registry(t);
  team(db);
  const q = routeTurn(db, { turn: finishTurn(store, "bbbb0000-p1", "t1", { reply: "QUESTION: 404 or 410?" }), reply: "QUESTION: 404 or 410?", config: on })!;
  assert.equal(q.kind, "question");
  assert.equal(q.to, "aaaa0000-lead");
  routeTurn(db, { turn: finishTurn(store, "bbbb0000-p1", "t2", { reply: "REOPEN_REQUEST: the type is wrong" }), reply: "REOPEN_REQUEST", config: on });
  assert.deepEqual((getTurn(db, "t2")!.gate as { frozen: boolean }).frozen, true);
});

test("the answer-turn rule: a turn caused by a question becomes only an answer to the asker; its label is not routed", t => {
  const { db, store } = registry(t);
  const { P1, row } = team(db);
  const q = send(db, { from: P1, to: row("aaaa0000-lead"), kind: "question", body: "404 or 410?", config: on });
  claim(db, [q.msgId], { config: on });
  const turn = finishTurn(store, "aaaa0000-lead", "t-answer", { reply: "FINDINGS: 410", brief: deliveryText(db, { kind: "question", messages: [getMessage(db, q.msgId)!] }) });
  assert.equal(turn.cause, "question");
  const answer = routeTurn(db, { turn, reply: "FINDINGS: 410", config: on })!;
  assert.equal(answer.kind, "answer");
  assert.equal(answer.to, "bbbb0000-p1");
  assert.equal(answer.answerTo, q.msgId);
  assert.equal(getMessage(db, q.msgId)!.state, "answered");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM messages WHERE to_member = 'owner'").get()!.n, 0, "the owner is not woken by the Lead answering a Peer");
});

test("unlabelled turns count as FINDINGS flagged unlabeled; the third in a row alerts the owner; a hand-typed turn is owner_turn", t => {
  const { db, store } = registry(t);
  team(db);
  for (const n of [1, 2, 3]) {
    const routed = routeTurn(db, { turn: finishTurn(store, "bbbb0000-p1", `u${n}`, { reply: "did stuff" }), reply: "did stuff", config: on })!;
    assert.equal(routed.meta.label, "FINDINGS");
    assert.deepEqual(routed.meta.flags, ["unlabeled"]);
  }
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM messages WHERE to_member = 'aaaa0000-lead' AND kind = 'alert'").get()!.n, 1);
  const typed = routeTurn(db, { turn: finishTurn(store, "bbbb0000-p1", "o1", { reply: "BLOCKED: x", source: "pane" }), reply: "BLOCKED: x", config: on })!;
  assert.equal(typed.meta.label, "FINDINGS");
  assert.ok(typed.meta.flags.includes("owner_turn"));
  const candidate = routeTurn(db, { turn: finishTurn(store, "bbbb0000-p1", "o2", { reply: "CANDIDATE: y", source: "pane" }), reply: "CANDIDATE: y", config: on })!;
  assert.equal(candidate.meta.label, "CANDIDATE");
});

test("an interrupted or failed turn is still reported (T13), and results are never refused for a cap", t => {
  const { db, store } = registry(t);
  const { P2, row } = team(db);
  const config = { ...on, guard: { ...on.guard, max_queued: 1 } };
  send(db, { from: P2, to: row("aaaa0000-lead"), kind: "inform", body: "fill", config });
  const routed = routeTurn(db, { turn: finishTurn(store, "bbbb0000-p1", "i1", { reply: "", status: "interrupted" }), reply: "", config })!;
  assert.equal(routed.state, "queued");
  assert.ok(routed.meta.flags.includes("interrupted"));
  void alert;
});
