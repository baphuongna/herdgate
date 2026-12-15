// herdgate-teams step 2, part (a): the team commands (team-cli.mjs) and the controller's team paths —
// a Lead started by the owner, Peers created by a Lead, the Bus delivering at turn boundaries through
// the Pi driver and routing a finished turn by its label, and control on a Peer. Driven in-process
// against an in-memory Herdr (no real pane, no real Pi), with the caller's identity injected as the
// actor that `callerOf` + `actorOf` would produce.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";
import { getMember, getMessage, getTurn, putMember, type Message } from "../plugin/agents/server/tables.mjs";
import { DEFAULTS, loadTeams, OWNER, saveTeams } from "../plugin/agents/server/teams-config.mjs";
import { actorOf, type Actor } from "../plugin/agents/server/team.mjs";
import { teamCommand, teamStart } from "../plugin/agents/server/team-cli.mjs";
import { sessionDir } from "../plugin/agents/server/transcript.mjs";

type Json = Record<string, any>;
const controlModule = "../plugin/agents/server/control.mjs";
const { controller } = await import(controlModule) as unknown as { controller: (herdr: unknown, store: unknown, dirs: unknown, selection: unknown, options?: unknown) => Json };

const AREA = { x: 0, y: 0, width: 118, height: 43 };

/** A Herdr session in memory: the commands the controller uses, with the fixture's semantics. */
function fakeHerdr(cwd: string) {
  const s: Json = {
    workspaces: [{ workspace_id: "w1" }], seq: 1, agents: [],
    panes: [{ pane_id: "w1:p1", terminal_id: "term_owner", workspace_id: "w1", tab_id: "w1:t1", cwd, rect: { ...AREA } }],
  };
  const calls: string[][] = [];
  const fail = (code: string) => Object.assign(new Error(code), { apiCode: code });
  const herdr = {
    key: "fake", s, calls,
    async snapshot() { return structuredClone({ workspaces: s.workspaces, panes: s.panes, agents: s.agents }); },
    async text(args: string[]) { calls.push(args); return ""; },
    async json(args: string[]) {
      calls.push(args);
      const [group, op, target] = args;
      const option = (key: string) => args[args.indexOf(key) + 1];
      if (group === "tab" && op === "create") {
        const id = ++s.seq;
        const ws = option("--workspace");
        const pane = { pane_id: `${ws}:p${id}`, terminal_id: `term_${id}`, workspace_id: ws, tab_id: `${ws}:t${id}`, cwd: option("--cwd"), rect: { ...AREA }, agent_status: "unknown", focused: false };
        s.panes.push(pane);
        return { tab: { workspace_id: ws, tab_id: pane.tab_id }, root_pane: pane };
      }
      if (group === "pane" && op === "layout") {
        const parent = s.panes.find((p: Json) => p.pane_id === option("--pane"));
        if (!parent) throw fail("pane_not_found");
        return { layout: { workspace_id: parent.workspace_id, tab_id: parent.tab_id, zoomed: false, area: { ...AREA }, focused_pane_id: parent.pane_id, panes: s.panes.filter((p: Json) => p.tab_id === parent.tab_id) } };
      }
      if (group === "pane" && op === "split") {
        const id = ++s.seq;
        const parent = s.panes.find((p: Json) => p.pane_id === option("--pane"));
        const rect = { ...parent.rect };
        const axis = option("--direction") === "right" ? "width" : "height";
        const coord = axis === "width" ? "x" : "y";
        const first = Math.round(rect[axis] * Number(option("--ratio") ?? 0.5));
        parent.rect[axis] = first; rect[axis] -= first; rect[coord] += first;
        const pane = { pane_id: `${parent.workspace_id}:p${id}`, terminal_id: `term_${id}`, workspace_id: parent.workspace_id, tab_id: parent.tab_id, cwd: option("--cwd"), rect, agent_status: "unknown" };
        s.panes.push(pane);
        return { pane };
      }
      if (group === "pane" && op === "process-info") {
        const pane = s.panes.find((p: Json) => p.pane_id === option("--pane"));
        if (!pane) throw fail("pane_not_found");
        return { process_info: { pane_id: pane.pane_id, shell_pid: 101, foreground_process_group_id: 101, foreground_processes: [{ pid: 101 }] } };
      }
      if (group === "pane" && op === "rename") return { type: "ok" };
      if (group === "pane" && op === "close") {
        s.panes = s.panes.filter((p: Json) => p.pane_id !== target);
        s.agents = s.agents.filter((a: Json) => a.pane_id !== target);
        return { type: "ok" };
      }
      if (group === "agent" && op === "start") {
        const pane = s.panes.find((p: Json) => p.pane_id === option("--pane"));
        const session = join(option("--session-dir"), `fixture_${option("--session-id")}.jsonl`);
        const agent = { ...pane, name: target, agent: "pi", agent_status: "idle", interactive_ready: true, state_change_seq: 1,
          agent_session: { source: "herdr:pi", agent: "pi", kind: "path", value: session } };
        s.agents.push(agent);
        return { agent };
      }
      if (group === "agent") {
        const agent = s.agents.find((a: Json) => a.name === target);
        if (!agent) throw fail("agent_not_running");
        if (op === "prompt") { agent.agent_status = "working"; agent.state_change_seq++; delete agent.completion_seq; }
        return { agent: structuredClone(agent) };
      }
      throw fail("fixture_unexpected_command");
    },
  };
  return herdr;
}

function world(t: TestContext, { enabled = true, config = {} as Json } = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "hg-team-cli-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const state = join(dir, "state");
  mkdirSync(state, { recursive: true });
  mkdirSync(join(dir, "config"));
  const store = new Store(databasePath(state));
  t.after(() => { try { store.close(); } catch { /* closed */ } });
  if (enabled) saveTeams(store.db, state, { ...DEFAULTS, ...config, enabled: true });
  const herdr = fakeHerdr(dir);
  const dirs = { state, config: join(dir, "config") };
  const owner: Actor = { kind: "owner", id: OWNER };
  const ownerControl = controller(herdr, store, dirs, { pane: "w1:p1", workspace: "w1", terminal: "term_owner", tab: "w1:t1" }, { scope: "term_owner" });
  /** The controller as the CLI builds it in `worker`'s own pane. */
  const controlIn = (workerId: string) => {
    const w = store.get(workerId).worker;
    return controller(herdr, store, dirs, { pane: w.paneId, workspace: w.workspaceId, terminal: w.terminalId, tab: w.tabId }, { scope: w.terminalId });
  };
  const run = (actor: Actor, command: string, positionals: string[], options: Json = {}, extra: Json = {}) =>
    teamCommand(command, positionals, options, { db: store.db, state, actor, control: extra.control ?? ownerControl, waitMs: 0, ...extra });
  const actor = (id: string) => actorOf(store.db, { kind: "member", member: id, role: "x", via: "pid", legacyLead: false, chain: [] });
  const prompts = (name: string) => herdr.calls.filter(c => c[0] === "agent" && c[1] === "prompt" && c[2] === name).map(c => c[3]);
  /** The member's Pi answers its latest prompt with `reply`, and Herdr reports it idle. */
  const answer = (workerId: string, reply: string) => {
    const w = store.get(workerId).worker;
    const prompt = prompts(w.name).at(-1)!;
    const file = join(sessionDir(state, w.id), `fixture_${w.id}.jsonl`);
    const rows = existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").map(line => JSON.parse(line)) : [{ type: "session", version: 3, id: w.id }];
    const n = rows.length;
    const leaf = rows.at(-1).id ?? null;
    rows.push({ type: "message", id: `u${n}`, parentId: n > 1 ? leaf : null, message: { role: "user", content: prompt } });
    rows.push({ type: "message", id: `a${n}`, parentId: `u${n}`, message: { role: "assistant", stopReason: "stop", content: [{ type: "text", text: reply }] } });
    writeFileSync(file, rows.map(row => JSON.stringify(row)).join("\n") + "\n");
    const agent = herdr.s.agents.find((a: Json) => a.name === w.name);
    Object.assign(agent, { agent_status: "idle", state_change_seq: agent.state_change_seq + 1, completion_seq: agent.state_change_seq + 1 });
  };
  return { dir, state, store, db: store.db, herdr, dirs, owner, ownerControl, controlIn, run, actor, prompts, answer };
}

/** A Lead `auth` started by the owner, and `count` handoff Peers it started. */
async function team(w: ReturnType<typeof world>, count = 1, options: Json = {}) {
  const lead = await w.run(w.owner, "lead", [], { name: "auth" });
  assert.equal(lead.ok, true, lead.output);
  const leadId = lead.workers[0].id as string;
  const peers: string[] = [];
  for (let i = 0; i < count; i++) {
    const config = loadTeams(w.db, w.state).config;
    const started = await w.controlIn(leadId).start("handoff", `implement part ${i}`, { team: teamStart(w.actor(leadId), config, { scope: options.scope ?? [`src/part${i}/**`] }) });
    assert.equal(started.ok, true, JSON.stringify(started));
    peers.push(started.workers[0].id);
  }
  return { leadId, peers };
}

// ---------------- config and approvals (02 §10, §3) ----------------

test("with teams off every Bus command refuses and nothing is written; config and approvals still work", async t => {
  const w = world(t, { enabled: false });
  const refused = await w.run(w.owner, "steer", ["lead", "x"]);
  assert.equal(refused.ok, false);
  assert.match(refused.output, /Teams are off/);
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM messages").get()!.n, 0);
  const got = await w.run(w.owner, "config", ["get", "enabled"]);
  assert.equal(got.value, false);
  assert.equal(got.source, "default");
});

test("config set is privileged: an approvals row first, the change only once the owner approves it", async t => {
  const w = world(t, { enabled: false });
  const pending = await w.run(w.owner, "config", ["set", "enabled", "true"]);
  assert.equal(pending.pending, true);
  assert.match(pending.output, /approve [0-9a-f-]{36}/);
  assert.equal(loadTeams(w.db, w.state).config.enabled, false, "nothing changed yet");
  assert.equal((await w.run(w.owner, "approvals", [])).approvals.length, 1);
  const done = await w.run(w.owner, "approve", [pending.approval]);
  assert.equal(done.ok, true, done.output);
  assert.equal(loadTeams(w.db, w.state).config.enabled, true);
  assert.equal(loadTeams(w.db, w.state).source, "approved");
  const row = w.db.prepare("SELECT state, decided_by FROM approvals WHERE id = ?").get(pending.approval) as Json;
  assert.deepEqual({ ...row }, { state: "executed", decided_by: "owner" });
  // An invalid value is refused before any approval is queued.
  await assert.rejects(() => w.run(w.owner, "config", ["set", "guard.max_hop", "-2"]), /guard.max_hop/);
});

test("from an agent pane a command waits for the owner; a member cannot confirm, a rejected one never runs", async t => {
  const w = world(t);
  const unknown: Actor = { kind: "unknown", reason: "unrecorded_agent" };
  const pending = await w.run(unknown, "config", ["set", "guard.max_hop", "5"]);
  assert.equal(pending.pending, true);
  putMember(w.db, { member: "l1", role: "lead", team: "t", name: "t" });
  assert.equal((await w.run(w.actor("l1"), "approve", [pending.approval])).ok, false, "only the owner confirms");
  assert.equal((await w.run(unknown, "approve", [pending.approval])).ok, false);
  assert.equal((await w.run(w.actor("l1"), "config", ["set", "guard.max_hop", "5"])).ok, false, "a member is refused outright");
  const rejected = await w.run(w.owner, "reject", [pending.approval]);
  assert.match(rejected.output, /rejected/);
  assert.equal(loadTeams(w.db, w.state).config.guard.max_hop, 3);
  assert.equal((await w.run(w.owner, "approve", [pending.approval])).ok, false, "a decided approval is not approved again");
});

// ---------------- Leads and Peers (03 §2) ----------------

test("the owner starts a Lead at once: its own pane, a long-lived Pi with write tools, a team row, no prompt without a brief", async t => {
  const w = world(t);
  const started = await w.run(w.owner, "lead", [], { name: "auth" });
  assert.equal(started.ok, true, started.output);
  const lead = w.store.get(started.workers[0].id).worker;
  assert.equal(lead.role, "lead");
  assert.equal(lead.name, "hg-lead-auth");
  assert.equal(lead.keep, true, "never retired automatically");
  assert.notEqual(lead.tabId, "w1:t1");
  const launch = w.herdr.calls.find(c => c[0] === "agent" && c[1] === "start")!;
  assert.ok(!launch.includes("--no-mcp"), "a Lead is not a read-only role");
  assert.deepEqual(w.prompts("hg-lead-auth"), []);
  const member = getMember(w.db, lead.id)!;
  assert.deepEqual({ role: member.role, team: member.team, owner: member.owner }, { role: "lead", team: "auth", owner: null });
  await assert.rejects(() => w.run(w.owner, "lead", [], { name: "auth" }), /already has a live Lead/);
});

test("depth is always refused: a Lead never makes a Lead, a Peer makes nobody; an agent pane's lead waits for the owner", async t => {
  const w = world(t);
  const { leadId, peers } = await team(w);
  const byLead = await w.run(w.actor(leadId), "lead", [], { name: "sub" });
  assert.equal(byLead.ok, false);
  assert.match(byLead.output, /depth/);
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM approvals").get()!.n, 0, "never queued for approval");
  assert.throws(() => teamStart(w.actor(peers[0]), loadTeams(w.db, w.state).config), /depth/);
  const fromPane = await w.run({ kind: "legacy", id: "legacy:s", legacyLead: true }, "lead", [], { name: "x" });
  assert.equal(fromPane.pending, true);
});

test("a Lead's start makes Peers of its team: their row, scope, no parent-conversation route, the team note in the prompt", async t => {
  const w = world(t);
  const { leadId, peers } = await team(w, 1, { scope: ["src/api/**"] });
  const peer = w.store.get(peers[0]).worker;
  const member = getMember(w.db, peers[0])!;
  assert.deepEqual({ role: member.role, team: member.team, owner: member.owner, scope: member.scope }, { role: "peer", team: "auth", owner: leadId, scope: ["src/api/**"] });
  assert.equal(peer.parent.terminalId, w.store.get(leadId).worker.terminalId, "the Lead's own pane is the parent");
  assert.equal(peer.request.delivery, undefined, "results go over the Bus, never to a conversation");
  assert.match(w.prompts(peer.name)[0], /Team routing: your reply is routed by its first-line label/);
});

test("the per-Lead Peer cap and the machine cap come from teams.json", async t => {
  const w = world(t, { config: { quotas: { peers_per_lead: 1, machine_panes: 12 } } });
  const { leadId } = await team(w, 1);
  const config = loadTeams(w.db, w.state).config;
  await assert.rejects(() => w.controlIn(leadId).start("advisor", "more", { team: teamStart(w.actor(leadId), config) }), /Worker pane limit: 1\/1/);
  const tight = world(t, { config: { quotas: { peers_per_lead: 6, machine_panes: 1 } } });
  const lead = await tight.run(tight.owner, "lead", [], { name: "a" });
  assert.equal(lead.ok, true);
  await assert.rejects(() => tight.controlIn(lead.workers[0].id).start("advisor", "x", { team: teamStart(tight.actor(lead.workers[0].id), loadTeams(tight.db, tight.state).config) }), /for this Herdr: 1\/1/);
});

// ---------------- the Bus through the driver (03 §3) ----------------

test("a steer waits for the turn boundary, goes as a Pi prompt with its envelope (a leading / neutralised), and the reply routes to the Lead by its label", async t => {
  const w = world(t);
  const { leadId, peers } = await team(w);
  const peerName = w.store.get(peers[0]).worker.name;
  const leadName = w.store.get(leadId).worker.name;
  const steer = await w.run(w.actor(leadId), "steer", [peers[0].slice(0, 8), "/compact now; then use 410"]);
  assert.equal(steer.ok, true, steer.output);
  const msgId = steer.message.msgId;
  // The Peer is still working on its brief: nothing is delivered.
  await w.ownerControl.reconcile();
  assert.equal(w.prompts(peerName).length, 1);
  assert.equal(getMessage(w.db, msgId)!.state, "queued");
  // Its turn ends (FINDINGS): that result is routed to the Lead; the steer goes at this boundary.
  w.answer(peers[0], "FINDINGS: part 0 read");
  await w.ownerControl.reconcile();
  const prompt = w.prompts(peerName).at(-1)!;
  assert.match(prompt, new RegExp(`^\\[herdgate msg ${msgId} · from auth \\(lead, team auth\\)`));
  assert.ok(!/^\s*\//m.test(prompt), "no line of the prompt starts with a slash");
  assert.equal(getMessage(w.db, msgId)!.state, "sent");
  const firstResult = w.db.prepare("SELECT msg_id FROM messages WHERE kind = 'result' AND from_member = ?").all(peers[0]) as Json[];
  assert.equal(firstResult.length, 1);
  // The steer's turn: proven by its transcript, its CANDIDATE routed to the Lead with the steer as cause.
  w.answer(peers[0], "CANDIDATE: commit abc123");
  await w.ownerControl.reconcile();
  assert.equal(getMessage(w.db, msgId)!.state, "proven");
  const turn = getTurn(w.db, w.store.get(peers[0]).worker.request.id)!;
  assert.equal(turn.cause, "steer");
  assert.deepEqual(turn.causeMsgs, [msgId]);
  const results = (w.db.prepare("SELECT msg_id FROM messages WHERE kind = 'result' AND from_member = ? ORDER BY created_at").all(peers[0]) as Json[]).map(r => getMessage(w.db, r.msg_id)!);
  assert.equal(results.length, 2);
  const candidate = results.find((m: Message) => m.meta.label === "CANDIDATE")!;
  assert.equal(candidate.to, leadId);
  assert.equal(candidate.hop, 1, "caused by the hop-0 steer");
  // The first result reached the idle Lead at once; the CANDIDATE waits for the Lead's own boundary.
  assert.match(w.prompts(leadName)[0], /label FINDINGS[^\n]*\]\n[^\n]*\nFINDINGS: part 0 read/);
  assert.equal(w.prompts(leadName).length, 1);
  w.answer(leadId, "FINDINGS: noted");
  await w.ownerControl.reconcile();
  assert.match(w.prompts(leadName).at(-1)!, new RegExp(`^\\[herdgate msg ${candidate.msgId} .* label CANDIDATE`));
  assert.ok(!w.prompts(leadName).at(-1)!.startsWith("You are"), "the role instructions only on the first turn");
});

test("the Lead's own results go to the owner, who reads them with messages (that read is their proof)", async t => {
  const w = world(t);
  const { leadId } = await team(w, 0);
  const asked = await w.run(w.owner, "steer", [leadId.slice(0, 8), "summarise the plan"]);
  assert.equal(asked.ok, true, asked.output);
  await w.ownerControl.reconcile();
  assert.match(w.prompts("hg-lead-auth")[0], /You are a herdgate team Lead/, "the first turn carries the Lead's instructions");
  w.answer(leadId, "FINDINGS: plan is X");
  await w.ownerControl.reconcile();
  const inbox = await w.run(w.owner, "messages", []);
  assert.equal(inbox.messages.length, 1);
  assert.equal(inbox.messages[0].meta.label, "FINDINGS");
  assert.equal(getMessage(w.db, inbox.messages[0].msgId)!.state, "proven");
});

test("Peer→owner is refused, cross-team is refused, a Peer cannot steer its Lead", async t => {
  const w = world(t);
  const { leadId, peers } = await team(w, 1);
  assert.match((await w.run(w.actor(peers[0]), "ask", ["owner", "may I?"])).output, /Refused/);
  assert.match((await w.run(w.actor(peers[0]), "steer", ["lead", "do X"])).output, /Refused/);
  putMember(w.db, { member: "99990000-other", role: "peer", team: "billing", owner: "88880000-lead", name: "money" });
  assert.match((await w.run(w.actor(peers[0]), "inform", ["money", "fyi"])).output, /Refused/);
  assert.equal((await w.run(w.actor(peers[0]), "inform", ["lead", "fyi"])).ok, true);
  void leadId;
});

test("ask: the question is delivered to the idle Lead while the asker waits; the Lead's answer turn returns as the answer, never as a routed result", async t => {
  const w = world(t);
  const { leadId, peers } = await team(w, 1);
  const peer = w.actor(peers[0]);
  let clock = 0;
  let answered = false;
  const result = await w.run(peer, "ask", ["lead", "404 or 410?"], {}, {
    waitMs: 10_000, pollMs: 1_000, clock: () => clock,
    sleep: async (ms: number) => {
      clock += ms;
      // The Lead's Pi has the question by now; it replies, and the next event settles that turn.
      if (!answered && w.prompts("hg-lead-auth").length) { answered = true; w.answer(leadId, "FINDINGS: 410"); await w.ownerControl.reconcile(); }
    },
  });
  assert.equal(result.answered, true, result.output);
  assert.match(result.output, /FINDINGS: 410/);
  assert.equal(getMessage(w.db, result.question)!.state, "answered");
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM messages WHERE kind = 'result' AND from_member = ?").get(leadId)!.n, 0, "the owner is not woken");
});

test("ask with nobody answering returns pending, and a later answer arrives as the asker's own turn", async t => {
  const w = world(t);
  const { leadId, peers } = await team(w, 1);
  const pending = await w.run(w.actor(peers[0]), "ask", ["lead", "which port?"], { "no-wait": true });
  assert.match(pending.output, /^pending [0-9a-f]{12}/);
  const qid = pending.pending as string;
  const late = await w.run(w.actor(leadId), "answer", [qid, "8080"]);
  assert.equal(late.ok, true, late.output);
  assert.equal(late.answer.to, peers[0]);
  // A stranger cannot answer it; the owner could.
  putMember(w.db, { member: "77770000-x", role: "peer", team: "auth", owner: leadId, name: "x" });
  assert.equal((await w.run(w.actor("77770000-x"), "answer", [qid, "9090"])).ok, false);
});

test("control: pause holds delivery, interrupt sends the driver's key and leaves sent messages unproven, stop closes the pane but keeps the checkout; a Peer cannot control", async t => {
  const w = world(t);
  const { leadId, peers } = await team(w, 1);
  const lead = w.actor(leadId);
  const ref = peers[0].slice(0, 8);
  assert.equal((await w.run(w.actor(peers[0]), "control", ["lead", "pause"])).ok, false);
  assert.equal((await w.run(lead, "control", [ref, "pause"])).ok, true);
  assert.equal(getMember(w.db, peers[0])!.paused, true);
  await w.run(lead, "inform", [ref, "context"]);
  w.answer(peers[0], "FINDINGS: done");
  await w.ownerControl.reconcile();
  assert.equal(w.prompts(w.store.get(peers[0]).worker.name).length, 1, "paused: nothing delivered");
  await w.run(lead, "control", [ref, "resume"]);
  await w.ownerControl.reconcile();
  const name = w.store.get(peers[0]).worker.name;
  assert.equal(w.prompts(name).length, 2);
  const sentId = (w.db.prepare("SELECT msg_id FROM messages WHERE to_member = ? AND kind = 'inform'").get(peers[0]) as Json).msg_id;
  const interrupted = await w.run(lead, "control", [ref, "interrupt", "stop and use 410"]);
  assert.equal(interrupted.ok, true, interrupted.output);
  assert.ok(w.herdr.calls.some(c => c[0] === "agent" && c[1] === "send-keys" && c[2] === name && c[3] === "esc"));
  assert.equal(getMessage(w.db, sentId)!.state, "delivered_unproven");
  assert.equal(interrupted.steer.kind, "steer");
  const stopped = await w.run(lead, "control", [ref, "stop"]);
  assert.equal(stopped.ok, true, stopped.output);
  assert.equal(w.store.get(peers[0]).worker.status, "closed");
  const controls = w.db.prepare("SELECT state FROM messages WHERE kind = 'control'").all() as Json[];
  assert.ok(controls.every(row => row.state === "proven"), "control is executed at once and recorded");
});

test("decision records a team decision; resolve unfreezes a REOPEN_REQUEST turn of one's own Peer only", async t => {
  const w = world(t);
  const { leadId, peers } = await team(w, 1);
  const lead = w.actor(leadId);
  const decided = await w.run(lead, "decision", [peers[0].slice(0, 8), "use 410 everywhere"]);
  assert.equal(decided.ok, true, decided.output);
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM team_decisions WHERE team = 'auth'").get()!.n, 1);
  w.answer(peers[0], "REOPEN_REQUEST: the contract is wrong");
  await w.ownerControl.reconcile();
  const reopen = (w.db.prepare("SELECT msg_id FROM messages WHERE kind = 'result' AND from_member = ?").all(peers[0]) as Json[]).map(r => getMessage(w.db, r.msg_id)!)
    .find((m: Message) => m.meta.label === "REOPEN_REQUEST")!;
  const turnId = reopen.meta.turn as string;
  assert.equal((getTurn(w.db, turnId)!.gate as Json).frozen, true);
  putMember(w.db, { member: "66660000-o", role: "lead", team: "other", name: "other" });
  assert.equal((await w.run(w.actor("66660000-o"), "resolve", [turnId])).ok, false);
  const resolved = await w.run(lead, "resolve", [turnId, "keep the contract; adapt"]);
  assert.equal(resolved.ok, true, resolved.output);
  assert.equal((getTurn(w.db, turnId)!.gate as Json).frozen, false);
});

test("teams off: a start from any caller is the legacy start, unchanged", async t => {
  const w = world(t, { enabled: false });
  putMember(w.db, { member: "l1", role: "lead", team: "t", name: "t" });
  assert.equal(teamStart(w.actor("l1"), loadTeams(w.db, w.state).config), null);
  const started = await w.ownerControl.start("advisor", "look");
  assert.equal(started.ok, true, JSON.stringify(started.workers));
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM team_members").get()!.n, 1);
  assert.equal(w.store.get(started.workers[0].id).worker.keep, undefined);
});
