// herdgate-teams step 2, parts (b) and (c): charters and briefs (charter.mjs, 03 §4.1–§4.2) and the work of a
// team in git (team-flow.mjs): the task gate run as a system job, the merges into int and main, the
// `--after` order, urgent results escalated, and collection — on real temporary repositories and a
// real registry, with no pane and no agent.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { briefFor, charterText, createCharter, parseCharter, scopeWithin } from "../plugin/agents/server/charter.mjs";
import { drain, runNow } from "../plugin/agents/server/runner.mjs";
import { takeSnapshot } from "../plugin/agents/server/snapshot.mjs";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";
import {
  charterOfTeam, getCharter, getTask, putMember, putMessage, putTask, raiseEvent, recordArtifact, recordDecision, retireMember, setMemberGit,
} from "../plugin/agents/server/tables.mjs";
import { afterMet, escalateUrgent, integrateWork, leadLogPath, mergeMain, mergeTask, releasable, runGate, sweepMainMoves, teamGc, waitingOn, workstreamGate } from "../plugin/agents/server/team-flow.mjs";
import { commitOf, installLeadHooks, prepareTeamRepo } from "../plugin/agents/server/team-git.mjs";
import { DEFAULTS, loadTeams, OWNER, saveTeams } from "../plugin/agents/server/teams-config.mjs";
import { deliveryText as deliveryTextC, nextDelivery as nextDeliveryC, send as sendC } from "../plugin/agents/server/bus.mjs";
import { codeMerge as codeMergeC } from "../plugin/agents/server/team-git.mjs";
import { boardLine, boardOf, boardText, BOARD_VERSION, withGit } from "../plugin/agents/server/team-board.mjs";
import { heldFor, pendingMainOf, reattachLead, sweepMembers, sweepPendingMain } from "../plugin/agents/server/team-watch.mjs";
import { charterOfTeam as charterOfTeamC, getMember as getMemberC, getMessage as getMessageC, leaseEvent, requestApproval, setCharterState, takeLock } from "../plugin/agents/server/tables.mjs";
import { actorOf as actorOfC } from "../plugin/agents/server/team.mjs";

const ID = ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false"];
function ok(cwd: string, ...args: string[]) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/.test(k)));
  const r = spawnSync("git", [...ID, ...args], { cwd, encoding: "utf8", env });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
}
function commitFile(cwd: string, path: string, text: string) {
  mkdirSync(join(cwd, path, ".."), { recursive: true });
  writeFileSync(join(cwd, path), text);
  ok(cwd, "add", "-f", "--", path);
  ok(cwd, "commit", "-qm", `edit ${path}`);
  return ok(cwd, "rev-parse", "HEAD");
}

const CHARTER = (extra = "") => `---
goal: Auth endpoints return the right codes
scope: [src/auth/**, package-lock.json]
shared:
  - package-lock.json
out_of_scope: billing
done_when:
  - src/auth/ok.txt says ok
test: unit
${extra}---
Keep the API stable.
`;

/** A registry with teams on, a repository whose main checkout is on main, a Lead `auth` with its int, and its charter. */
async function world(t: TestContext, { tests = { unit: "test -f README && ! grep -q broken src/auth/*.txt 2>/dev/null; exit $?" } as Record<string, string>, config = {} } = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "hg-team-flow-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const state = join(dir, "state");
  mkdirSync(state);
  const store = new Store(databasePath(state));
  t.after(() => { try { store.close(); } catch { /* closed */ } });
  const db = store.db;
  saveTeams(db, state, { ...DEFAULTS, ...config, enabled: true, test_commands: tests });
  const main = join(dir, "main");
  mkdirSync(main);
  ok(main, "init", "-q", "-b", "main");
  writeFileSync(join(main, "README"), "hello\n");
  mkdirSync(join(main, "src", "auth"), { recursive: true });
  writeFileSync(join(main, "src", "auth", "a.txt"), "a\n");
  ok(main, "add", "-A");
  ok(main, "commit", "-qm", "init");
  const lead = "lead-auth-0000-0000-000000000001";
  putMember(db, { member: lead, role: "lead", team: "auth", owner: null, name: "auth" });
  const prepared = await prepareTeamRepo(main, "auth");
  setMemberGit(db, lead, { repo: prepared!.top, branch: "team/auth/work" });
  const charter = createCharter(db, { team: "auth", text: CHARTER(), config: loadTeams(db, state).config, by: OWNER });
  let n = 0;
  /** A Peer of `auth` on task `task`, its worktree branched from int, its task running. */
  const peer = (task: string, { scope = ["src/auth/**"], contracts = [] as string[], after = [] as string[], state: taskState = "running" } = {}) => {
    const member = `peer-${task}-0000-0000-00000000000${++n}`;
    const branch = `team/auth/t/${task}`;
    putMember(db, { member, role: "peer", team: "auth", owner: lead, name: `p-${task}`, scope, contracts });
    putTask(db, { lead, task, member: taskState === "waiting" ? null : member, state: taskState, scope, contracts, test: "unit", after, branch });
    const path = join(dir, `wt-${task}`);
    if (taskState !== "waiting") {
      ok(main, "worktree", "add", "-q", "-b", branch, path, "team/auth/int");
      setMemberGit(db, member, { repo: main, branch, task });
      recordArtifact(db, { kind: "branch", ref: `${main}#refs/heads/${branch}`, member });
    }
    return { member, branch, path, task };
  };
  /** A settled CANDIDATE turn of `member` with a transcript proof (or as given). */
  const turn = (member: string, { label = "CANDIDATE", state = "settled", proof = { file: "/t", offset: 1 } as unknown } = {}) => {
    const id = `turn-${member}-${++n}`;
    db.prepare(`INSERT INTO turns (id, member, seq, cause, label, state, proof, started_at, ended_at) VALUES (?, ?, ?, 'assign', ?, ?, ?, ?, ?)`)
      .run(id, member, n, label, state, proof ? JSON.stringify(proof) : null, Date.now(), Date.now());
    return id;
  };
  const inbox = (to: string) => db.prepare("SELECT * FROM messages WHERE to_member = ? ORDER BY created_at, rowid").all(to)
    .map((row: any) => ({ kind: row.kind, from: row.from_member, body: String(row.body ?? ""), meta: JSON.parse(row.meta ?? "{}") }));
  return { dir, state, db, store, main, lead, charter, peer, turn, inbox };
}

// ---------------- charters and briefs (03 §4.1–§4.2) ----------------

test("charter: frontmatter lists inline or as - items; missing fields are named; the test is a name in teams.json; .herdgate is never in scope", async t => {
  const w = await world(t);
  const { fields, body } = parseCharter(CHARTER());
  assert.deepEqual(fields.scope, ["src/auth/**", "package-lock.json"]);
  assert.deepEqual(fields.shared, ["package-lock.json"]);
  assert.equal(body, "Keep the API stable.");
  const config = loadTeams(w.db, w.state).config;
  assert.throws(() => createCharter(w.db, { team: "x", text: "---\ngoal: g\nscope: [a/**]\n---\n", config, by: OWNER }), /missing out_of_scope, done_when, test/);
  assert.throws(() => createCharter(w.db, { team: "x", text: CHARTER().replace("test: unit", "test: npm test").replace("src/auth/**", "src/x/**"), config, by: OWNER }), /not a name in teams.json test_commands/);
  assert.throws(() => createCharter(w.db, { team: "x", text: CHARTER().replace("src/auth/**", ".herdgate/**"), config, by: OWNER }), /\.herdgate/);
  assert.throws(() => createCharter(w.db, { team: "x", text: "no frontmatter", config, by: OWNER }), /frontmatter/);
  assert.throws(() => createCharter(w.db, { team: "x", text: CHARTER("color: red\n"), config, by: OWNER }), /unknown field color/);
});

test("charter: a scope overlapping a running charter is refused, shared files aside; the same text again is the same charter", async t => {
  const w = await world(t);
  const config = loadTeams(w.db, w.state).config;
  assert.deepEqual(createCharter(w.db, { team: "auth", text: CHARTER(), config, by: OWNER }), { id: w.charter.id, created: false, charter: w.charter.charter }, "idempotent by hash");
  assert.throws(() => createCharter(w.db, { team: "auth", text: CHARTER("after: [billing]\n"), config, by: OWNER }), /already has charter/);
  assert.throws(() => createCharter(w.db, { team: "billing", text: CHARTER().replace("src/auth/**", "src/**"), config, by: OWNER }), /overlaps the running charter hc-auth/);
  const billing = createCharter(w.db, { team: "billing", text: CHARTER().replace("src/auth/**", "src/billing/**"), config, by: OWNER });
  assert.equal(billing.created, true, "only the shared package-lock.json is common");
  const text = charterText(getCharter(w.db, w.charter.id)!);
  for (const part of ["Goal: Auth endpoints", "src/auth/**", "Shared with other workstreams", "Out of scope", "Done when", "Test: unit", "Keep the API stable."]) assert.ok(text.includes(part), part);
});

test("brief: the task card (scope, contracts, test, after), the team's decisions, then the Lead's words; a task scope lies inside the Lead's", async t => {
  const w = await world(t);
  recordDecision(w.db, { team: "auth", text: "404 for deleted users", by: w.lead });
  const brief = briefFor(w.db, { team: "auth", task: "t-4", scope: ["src/auth/api/**"], contracts: ["src/auth/types.ts"], test: "unit", after: ["t-3"], text: "Implement DELETE." });
  for (const part of ["Task t-4 (team auth)", "src/auth/api/**", "src/auth/types.ts", "Test: unit", "Started after: t-3", "404 for deleted users", "Implement DELETE."]) assert.ok(brief.includes(part), part);
  assert.ok(brief.indexOf("Implement DELETE.") > brief.indexOf("404 for deleted"));
  assert.equal(scopeWithin(["src/auth/api/**"], ["src/auth/**"]), true);
  assert.equal(scopeWithin(["src/auth/x.ts"], ["src/auth/**"]), true);
  assert.equal(scopeWithin(["src/billing/**"], ["src/auth/**"]), false);
  assert.equal(scopeWithin(["src/**"], ["src/auth/**"]), false);
});

// ---------------- the task gate (03 §4.3) ----------------

test("gate: a CANDIDATE with commits in scope merges cleanly and the test is green on the trial merge — the task passes and the Lead hears it", async t => {
  const w = await world(t);
  const p = w.peer("t-1");
  commitFile(p.path, "src/auth/b.txt", "b\n");
  const turn = w.turn(p.member);
  const result = await runGate(w.db, w.state, { lead: w.lead, task: "t-1", turn });
  assert.equal(result.ok, true, JSON.stringify(result));
  const task = getTask(w.db, w.lead, "t-1")!;
  assert.equal(task.state, "passed");
  assert.equal(task.gate.checks.commits, 1);
  const inform = w.inbox(w.lead).at(-1)!;
  assert.equal(inform.from, "system");
  assert.match(inform.body, /Task t-1 \(p-t-1\) passed the gate/);
  assert.match(inform.body, /verdict p-t-1 accept/);
  assert.equal(await commitOf(w.main, "refs/heads/team/auth/int"), ok(w.main, "rev-parse", "main"), "a gate writes no ref");
});

test("gate: no proof, no commits, out of scope, .herdgate/ and a changed contract are each refused with a reason steered to the Peer", async t => {
  const w = await world(t);
  const p = w.peer("t-1", { contracts: ["src/auth/types.txt"] });
  const none = await runGate(w.db, w.state, { lead: w.lead, task: "t-1", turn: w.turn(p.member, { proof: null }) });
  assert.equal(none.ok, false);
  assert.ok(none.reasons.some((r: string) => /proof: the CANDIDATE turn has no transcript proof/.test(r)));
  assert.ok(none.reasons.some((r: string) => /commits: .* has no commit/.test(r)));
  commitFile(p.path, "src/other/x.txt", "x\n");
  commitFile(p.path, ".herdgate/notes.md", "n\n");
  commitFile(p.path, "src/auth/types.txt", "changed\n");
  const bad = await runGate(w.db, w.state, { lead: w.lead, task: "t-1", turn: w.turn(p.member) });
  assert.equal(bad.ok, false);
  assert.ok(bad.reasons.some((r: string) => /scope: changed outside src\/auth\/\*\*: src\/other\/x.txt/.test(r)), bad.reasons.join("\n"));
  assert.ok(bad.reasons.some((r: string) => /\.herdgate\/\*\* is never yours to change: \.herdgate\/notes.md/.test(r)));
  assert.ok(bad.reasons.some((r: string) => /contracts: changed src\/auth\/types.txt/.test(r)));
  const steers = w.inbox(p.member).filter(m => m.kind === "steer");
  assert.equal(steers.length, 2);
  assert.match(steers[1].body, /The gate refused your CANDIDATE for task t-1 \(2\/3 in a row\)/);
  assert.equal(getTask(w.db, w.lead, "t-1")!.state, "running");
});

test("gate: a conflict with int, or a test red on the trial merge, fails it; three in a row stop the steering and alert the Lead", async t => {
  const w = await world(t);
  const a = w.peer("t-1");
  const b = w.peer("t-2");
  commitFile(a.path, "src/auth/a.txt", "from a\n");
  assert.equal((await runGate(w.db, w.state, { lead: w.lead, task: "t-1", turn: w.turn(a.member) })).ok, true);
  assert.equal((await mergeTask(w.db, { lead: w.lead, task: "t-1", holder: "h" })).ok, true);
  commitFile(b.path, "src/auth/a.txt", "from b\n");
  const conflict = await runGate(w.db, w.state, { lead: w.lead, task: "t-2", turn: w.turn(b.member) });
  assert.match(conflict.reasons[0], /merge: conflicts with team\/auth\/int in src\/auth\/a.txt/);
  ok(b.path, "reset", "-q", "--hard", "HEAD~1");
  commitFile(b.path, "src/auth/c.txt", "broken\n");
  const red = await runGate(w.db, w.state, { lead: w.lead, task: "t-2", turn: w.turn(b.member) });
  assert.match(red.reasons[0], /test: unit exited 1 on the trial merge/);
  const third = await runGate(w.db, w.state, { lead: w.lead, task: "t-2", turn: w.turn(b.member) });
  assert.equal(third.fails, 3);
  const fourth = await runGate(w.db, w.state, { lead: w.lead, task: "t-2", turn: w.turn(b.member) });
  assert.equal(fourth.fails, 4);
  assert.equal(w.inbox(b.member).filter(m => m.kind === "steer").length, 3, "at most 3 steers in a row");
  const alerts = w.inbox(w.lead).filter(m => m.kind === "alert");
  assert.equal(alerts.length, 2, "the Lead hears at the third and after");
  assert.match(alerts[0].body, /failed the gate 3 times in a row; herdgate stopped steering it/);
  // A pass resets the count.
  ok(b.path, "reset", "-q", "--hard", "HEAD~1");
  commitFile(b.path, "src/auth/c.txt", "fine\n");
  assert.equal((await runGate(w.db, w.state, { lead: w.lead, task: "t-2", turn: w.turn(b.member) })).ok, true);
  assert.equal(getTask(w.db, w.lead, "t-2")!.gateFails, 0);
});

test("gate: run by the system runner from a `gate` event", async t => {
  const w = await world(t);
  const p = w.peer("t-1");
  commitFile(p.path, "src/auth/b.txt", "b\n");
  raiseEvent(w.db, { kind: "gate", subject: `${w.lead}:t-1`, epoch: "turn", payload: { lead: w.lead, task: "t-1", turn: w.turn(p.member) } });
  const done = await drain(w.db, { holder: "runner-test", state: w.state });
  assert.deepEqual(done.map(d => [d.kind, d.ok]), [["gate", true]]);
  assert.equal(getTask(w.db, w.lead, "t-1")!.state, "passed");
});

// ---------------- merges into int, and the --after order ----------------

test("accept merges a passed task into int (refused before the gate unless overridden); --after tasks become releasable once merged", async t => {
  const w = await world(t);
  const a = w.peer("t-1");
  w.peer("t-2", { after: ["t-1"], state: "waiting" });
  commitFile(a.path, "src/auth/b.txt", "b\n");
  const early = await mergeTask(w.db, { lead: w.lead, task: "t-1", holder: "h" });
  assert.deepEqual([early.ok, early.reason], [false, "gate"]);
  assert.equal(afterMet(w.db, w.lead, ["t-1"]), false);
  assert.deepEqual(releasable(w.db, w.lead), []);
  await runGate(w.db, w.state, { lead: w.lead, task: "t-1", turn: w.turn(a.member) });
  const merged = await mergeTask(w.db, { lead: w.lead, task: "t-1", holder: "h" });
  assert.equal(merged.ok, true);
  assert.equal(await commitOf(w.main, "refs/heads/team/auth/int"), await commitOf(w.main, `refs/heads/${a.branch}`));
  assert.equal(getTask(w.db, w.lead, "t-1")!.state, "accepted");
  assert.deepEqual(releasable(w.db, w.lead).map(task => task.task), ["t-2"]);
  assert.equal(ok(w.main, "symbolic-ref", "HEAD"), "refs/heads/main", "no checkout moved");
  // Overridden without a gate: the reason goes into the merge commit and the task.
  const c = w.peer("t-3");
  commitFile(c.path, "src/auth/d.txt", "d\n");
  const forced = await mergeTask(w.db, { lead: w.lead, task: "t-3", holder: "h", override: "hotfix, tested by hand" });
  assert.equal(forced.ok, true);
  const logged = w.db.prepare("SELECT payload FROM events WHERE kind = 'override' AND subject = ?").get(`${w.lead}:t-3`) as { payload: string };
  assert.equal(JSON.parse(logged.payload).reason, "hotfix, tested by hand", "an override is logged");
  assert.equal(getTask(w.db, w.lead, "t-3")!.note, "override: hotfix, tested by hand");
});

test("integrate: the Lead's work branch into int by the same path", async t => {
  const w = await world(t);
  const lead = join(w.dir, "lead");
  ok(w.main, "worktree", "add", "-q", "-b", "team/auth/work", lead, "main");
  commitFile(lead, "src/auth/lead.txt", "lead\n");
  const merged = await integrateWork(w.db, { lead: w.lead, holder: "h" });
  assert.deepEqual([merged.ok, merged.kind], [true, "ff"]);
  assert.equal(await commitOf(w.main, "refs/heads/team/auth/int"), await commitOf(w.main, "refs/heads/team/auth/work"));
});

// ---------------- merge-main (02 §7.4–§7.5) and the workstream gate (03 §4.4) ----------------

async function readyToMerge(w: Awaited<ReturnType<typeof world>>) {
  const p = w.peer("t-1");
  commitFile(p.path, "src/auth/ok.txt", "ok\n");
  await runGate(w.db, w.state, { lead: w.lead, task: "t-1", turn: w.turn(p.member) });
  assert.equal((await mergeTask(w.db, { lead: w.lead, task: "t-1", holder: "h" })).ok, true);
  return p;
}

test("merge-main: refused until the charter's after workstreams are in main; the workstream gate names what is missing", async t => {
  const w = await world(t);
  const config = loadTeams(w.db, w.state).config;
  // A second workstream ordered after billing.
  const billingLead = "lead-billing-000-0000-000000000009";
  putMember(w.db, { member: billingLead, role: "lead", team: "billing", owner: null, name: "billing" });
  createCharter(w.db, { team: "billing", text: CHARTER().replace("src/auth/**", "src/billing/**"), config, by: OWNER });
  const orderedAuth = "lead-pay-0000-0000-0000-00000000010";
  putMember(w.db, { member: orderedAuth, role: "lead", team: "pay", owner: null, name: "pay" });
  setMemberGit(w.db, orderedAuth, { repo: w.main });
  await prepareTeamRepo(w.main, "pay");
  createCharter(w.db, { team: "pay", text: CHARTER("after: [billing]\n").replace("src/auth/**", "src/pay/**"), config, by: OWNER });
  assert.deepEqual(waitingOn(w.db, "pay"), ["billing"]);
  const refused = await mergeMain(w.db, w.state, { lead: orderedAuth, evidence: ["README"], holder: "h" });
  assert.deepEqual([refused.ok, refused.reason], [false, "after"]);
  assert.match(refused.detail, /orders billing into main first/);
  // The workstream gate: an open task and missing / wrong evidence.
  w.peer("t-9");
  const gate = await mergeMain(w.db, w.state, { lead: w.lead, evidence: ["no/such/file", "deadbeefdeadbeef"], holder: "h" });
  assert.equal(gate.reason, "gate");
  assert.ok(gate.reasons.some((r: string) => /peers: t-9 \(running\)/.test(r)));
  assert.ok(gate.reasons.some((r: string) => /no\/such\/file is neither a commit/.test(r)));
  assert.ok(gate.reasons.some((r: string) => /deadbeefdeadbeef is neither a commit/.test(r)));
  const noEvidence = await mergeMain(w.db, w.state, { lead: w.lead, holder: "h" });
  assert.ok(noEvidence.reasons.some((r: string) => /done_when: name the evidence/.test(r)));
});

test("merge-main with main checked out (policy notify, the default): main and its tree stay; the merge waits for the owner, who is told the command", async t => {
  const w = await world(t);
  await readyToMerge(w);
  const before = ok(w.main, "rev-parse", "main");
  const result = await mergeMain(w.db, w.state, { lead: w.lead, evidence: ["src/auth/ok.txt"], holder: "h" });
  assert.equal(result.ok, true);
  assert.equal(result.merged, false);
  assert.equal(ok(w.main, "rev-parse", "main"), before, "main did not move under a checked-out tree");
  assert.equal(ok(w.main, "status", "--porcelain"), "", "the production tree is untouched");
  assert.equal(await commitOf(w.main, `refs/herdgate/pending-main/auth`), result.commit);
  const told = w.inbox(OWNER).at(-1)!;
  assert.match(told.body, new RegExp(`git -C ${w.main} merge --ff-only ${result.commit}`));
  assert.equal(charterOfTeam(w.db, "auth")!.state, "active");
  // The owner takes it in place; merge-main again records it.
  ok(w.main, "merge", "-q", "--ff-only", result.commit);
  const again = await mergeMain(w.db, w.state, { lead: w.lead, evidence: ["src/auth/ok.txt"], holder: "h" });
  assert.deepEqual([again.ok, again.merged, again.kind], [true, true, "noop"]);
  assert.equal(charterOfTeam(w.db, "auth")!.state, "merged");
});

test("the workstream gate runs the tests once per merged tree and command: merge-main right after an accepted verdict does not run them again", async t => {
  // Found on real panes (2026-12-16): verdict accept ran the full suite (15 min), then the Lead's merge-main ran
  // the very same suite on the very same merge again.
  const logs = realpathSync(mkdtempSync(join(tmpdir(), "hg-gate-runs-")));
  t.after(() => rmSync(logs, { recursive: true, force: true }));
  const runs = join(logs, "runs");
  const w = await world(t, { tests: { unit: `echo run >> ${runs}; test -f README` } });
  await readyToMerge(w);
  const count = () => (existsSync(runs) ? readFileSync(runs, "utf8").trim().split("\n").length : 0);
  const before = count();
  assert.equal((await workstreamGate(w.db, w.state, { lead: w.lead, evidence: ["src/auth/ok.txt"] })).ok, true);
  assert.equal(count(), before + 1);
  assert.equal((await workstreamGate(w.db, w.state, { lead: w.lead, evidence: ["src/auth/ok.txt"] })).ok, true);
  assert.equal(count(), before + 1, "the same tree and command passed already");
  // main moved: a different merged tree, tested again.
  commitFile(w.main, "docs/other.txt", "x\n");
  assert.equal((await workstreamGate(w.db, w.state, { lead: w.lead, evidence: ["src/auth/ok.txt"] })).ok, true);
  assert.equal(count(), before + 2);
  // int taken into main by the owner: merge-main only records it, with no test run.
  const held = await mergeMain(w.db, w.state, { lead: w.lead, evidence: ["src/auth/ok.txt"], holder: "h" });
  assert.equal(count(), before + 2, "the merge into main was gated already");
  ok(w.main, "merge", "-q", "--ff-only", held.commit);
  commitFile(w.main, "docs/later.txt", "later\n"); // main moves on after (as it did on real panes)
  const recorded = await mergeMain(w.db, w.state, { lead: w.lead, evidence: ["src/auth/ok.txt"], holder: "h" });
  assert.deepEqual([recorded.ok, recorded.kind], [true, "noop"]);
  assert.equal(count(), before + 2, "nothing to test when int is in main already");
});

test("merge-main with policy ff-if-clean: a clean production tree is fast-forwarded in place; a dirty one is not", async t => {
  const dirty = await world(t);
  saveTeams(dirty.db, dirty.state, { ...loadTeams(dirty.db, dirty.state).config, live_checkouts: { [dirty.main]: { policy: "ff-if-clean" } } });
  await readyToMerge(dirty);
  writeFileSync(join(dirty.main, "README"), "local edit\n");
  const held = await mergeMain(dirty.db, dirty.state, { lead: dirty.lead, evidence: ["src/auth/ok.txt"], holder: "h" });
  assert.equal(held.merged, false);
  assert.match(held.production.why, /not clean/);
  assert.equal(readFileSync(join(dirty.main, "README"), "utf8"), "local edit\n");

  const w = await world(t);
  saveTeams(w.db, w.state, { ...loadTeams(w.db, w.state).config, live_checkouts: { [w.main]: { policy: "ff-if-clean" } } });
  await readyToMerge(w);
  const old = ok(w.main, "rev-parse", "main");
  const result = await mergeMain(w.db, w.state, { lead: w.lead, evidence: ["src/auth/ok.txt"], holder: "h" });
  assert.equal(result.merged, true, JSON.stringify(result));
  assert.equal(ok(w.main, "rev-parse", "main"), result.commit);
  assert.equal(readFileSync(join(w.main, "src", "auth", "ok.txt"), "utf8"), "ok\n", "the files moved with the ref");
  assert.equal(ok(w.main, "status", "--porcelain"), "");
  assert.equal(await commitOf(w.main, result.kept), old, "the old main is kept under refs/herdgate/premerge");
  assert.match(w.inbox(OWNER).at(-1)!.body, /fast-forwarded .* build or reload it/);
});

test("merge-main with main checked out nowhere: CAS update of main; Leads ordered after this workstream are told", async t => {
  const w = await world(t);
  ok(w.main, "checkout", "-q", "--detach");
  await readyToMerge(w);
  const config = loadTeams(w.db, w.state).config;
  const next = "lead-next-0000-0000-0000-00000000011";
  putMember(w.db, { member: next, role: "lead", team: "next", owner: null, name: "next" });
  createCharter(w.db, { team: "next", text: CHARTER("after: [auth]\n").replace("src/auth/**", "src/next/**"), config, by: OWNER });
  const result = await mergeMain(w.db, w.state, { lead: w.lead, evidence: ["src/auth/ok.txt", ok(w.main, "rev-parse", "team/auth/int")], holder: "h" });
  assert.equal(result.merged, true, JSON.stringify(result));
  assert.equal(ok(w.main, "rev-parse", "main"), ok(w.main, "rev-parse", "team/auth/int"));
  assert.equal(charterOfTeam(w.db, "auth")!.state, "merged");
  assert.match(w.inbox(next).at(-1)!.body, /auth is in main: your charter's order allows merge-main now/);
  assert.deepEqual(waitingOn(w.db, "next"), []);
});

// ---------------- escalation (02 §5) ----------------

test("a Peer's BLOCKED its Lead leaves unanswered past blocked_minutes is escalated to the Lead's owner, once; a Lead's steer stops it", async t => {
  const w = await world(t);
  const a = w.peer("t-1");
  const b = w.peer("t-2");
  const config = loadTeams(w.db, w.state).config;
  const t0 = Date.now() - 11 * 60_000;
  for (const [p, label] of [[a, "BLOCKED"], [b, "DEPENDENCY_REQUEST"]] as const) {
    putMessage(w.db, { from: p.member, to: w.lead, kind: "result", body: `${label}: need src/shared/money.ts`, meta: { label, turn: "x" }, now: t0 });
  }
  putMessage(w.db, { from: w.lead, to: b.member, kind: "steer", body: "use the adapter", now: t0 + 60_000 });
  const raised = escalateUrgent(w.db, { config });
  assert.equal(raised.length, 1);
  const alert = w.inbox(OWNER).filter(m => m.kind === "alert").at(-1)!;
  assert.match(alert.body, /p-t-1 \(team auth\) reported BLOCKED 11 min ago and its Lead auth has not acted on it/);
  assert.deepEqual(escalateUrgent(w.db, { config }), [], "once per result");
  putMessage(w.db, { from: a.member, to: w.lead, kind: "result", body: "BLOCKED: fresh", meta: { label: "BLOCKED" } });
  assert.deepEqual(escalateUrgent(w.db, { config }), [], "not before blocked_minutes");
});

// ---------------- gc (02 §8) ----------------

test("gc: a retired Peer's branch goes once contained in int or a live snapshot, only if recorded as herdgate's; snapshots pruned by age, a live member keeps its newest", async t => {
  const w = await world(t, { config: { gc: { ...DEFAULTS.gc, snapshot_days: 14, snapshot_min: 2 } } });
  const accepted = w.peer("t-1");
  commitFile(accepted.path, "src/auth/b.txt", "b\n");
  await runGate(w.db, w.state, { lead: w.lead, task: "t-1", turn: w.turn(accepted.member) });
  await mergeTask(w.db, { lead: w.lead, task: "t-1", holder: "h" });
  const rejected = w.peer("t-2");
  commitFile(rejected.path, "src/auth/r.txt", "r\n");
  await takeSnapshot(rejected.path, rejected.member, { reason: "retire" });
  const unrecorded = w.peer("t-3");
  commitFile(unrecorded.path, "src/auth/u.txt", "u\n");
  w.db.prepare("DELETE FROM artifacts WHERE member = ?").run(unrecorded.member);
  for (const p of [accepted, rejected, unrecorded]) { ok(w.main, "worktree", "remove", "--force", p.path); retireMember(w.db, p.member); }
  const preview = await teamGc(w.db, w.state, { dryRun: true });
  const byBranch = (items: any[], branch: string) => items.find(i => i.branch === branch);
  assert.match(byBranch(preview.items, accepted.branch).why, /contained in refs\/heads\/team\/auth\/int/);
  assert.equal(byBranch(preview.items, accepted.branch).action, "would delete");
  assert.match(byBranch(preview.items, rejected.branch).why, /contained in snapshot/);
  assert.equal(byBranch(preview.items, unrecorded.branch).action, "keep");
  assert.ok(await commitOf(w.main, `refs/heads/${accepted.branch}`), "a dry run deletes nothing");
  const done = await teamGc(w.db, w.state, { dryRun: false });
  assert.equal(byBranch(done.items, accepted.branch).action, "deleted");
  assert.equal(await commitOf(w.main, `refs/heads/${accepted.branch}`), null);
  assert.equal(await commitOf(w.main, `refs/heads/${rejected.branch}`), null);
  assert.ok(await commitOf(w.main, `refs/heads/${unrecorded.branch}`));
  assert.ok(await commitOf(w.main, `refs/herdgate/snap/${rejected.member}/1`), "the snapshot stays within its retention");
  // 15 days after retirement, its snapshots go too.
  const later = Date.now() + 15 * 86_400_000;
  const aged = await teamGc(w.db, w.state, { dryRun: false, now: later });
  assert.ok(aged.items.some(i => i.ref === `refs/herdgate/snap/${rejected.member}/1` && i.action === "deleted"));
  // A live member keeps its newest snapshot_min, the older ones past retention go.
  const lead = join(w.dir, "lead");
  ok(w.main, "worktree", "add", "-q", "-b", "team/auth/work", lead, "main");
  for (let i = 0; i < 4; i++) { writeFileSync(join(lead, "f"), String(i)); await takeSnapshot(lead, w.lead, { reason: `turn ${i}` }); }
  const live = await teamGc(w.db, w.state, { dryRun: false, now: later });
  const leadSnaps = live.items.filter(i => i.member === w.lead && i.ref);
  assert.deepEqual(leadSnaps.map(i => i.ref), [`refs/herdgate/snap/${w.lead}/1`, `refs/herdgate/snap/${w.lead}/2`]);
  assert.ok(await commitOf(w.main, `refs/herdgate/snap/${w.lead}/4`));
});

test("gc: files of the gone go after gc.files_days — a retired member by its retired_at, a closed worker by its last write — while what is live, recent or on no record stays; a closed workstream's branches go once wholly in main, else the commits they still hold are named", async t => {
  const w = await world(t);
  const DAY = 86_400_000, old = Date.now() - 40 * DAY, recent = Date.now() - 10 * DAY;
  const stale = w.peer("t-1"), fresh = w.peer("t-2");
  for (const p of [stale, fresh]) ok(w.main, "worktree", "remove", "--force", p.path);
  retireMember(w.db, stale.member, old); retireMember(w.db, fresh.member, recent);
  w.db.prepare("INSERT INTO workers (id, body) VALUES (?, ?), (?, ?)").run("worker-old", JSON.stringify({ id: "worker-old", status: "closed" }), "worker-live", JSON.stringify({ id: "worker-live", status: "idle" }));
  for (const part of ["reports", "packs", "pi"]) for (const id of [stale.member, fresh.member, "worker-old", "worker-live", "no-record"]) {
    mkdirSync(join(w.state, part, id), { recursive: true }); writeFileSync(join(w.state, part, id, "f"), "x");
  }
  for (const part of ["reports", "packs", "pi"]) utimesSync(join(w.state, part, "worker-old"), old / 1000, old / 1000);
  // A closed workstream: its work branch holds a commit main lacks; its int is wholly in main.
  ok(w.main, "worktree", "add", "-q", "-b", "team/auth/work", join(w.dir, "w"), "team/auth/int");
  writeFileSync(join(w.dir, "w", "src", "auth", "w.txt"), "w\n"); ok(join(w.dir, "w"), "add", "-A"); ok(join(w.dir, "w"), "commit", "-qm", "w");
  ok(w.main, "worktree", "remove", "--force", join(w.dir, "w"));
  setCharterState(w.db, charterOfTeamC(w.db, "auth")!.id, "closed");
  const preview = await teamGc(w.db, w.state, { dryRun: true });
  const file = (items: any[], part: string, id: string) => items.find(i => i.path === join(w.state, part, id));
  const byBranch = (items: any[], branch: string) => items.find(i => i.branch === branch);
  for (const part of ["reports", "packs", "pi"]) {
    assert.deepEqual([file(preview.items, part, stale.member)?.action, file(preview.items, part, "worker-old")?.action, file(preview.items, part, stale.member)?.why],
      ["would delete", "would delete", "gone over 30 days ago"]);
    for (const id of [fresh.member, "worker-live", "no-record"]) assert.equal(file(preview.items, part, id), undefined, `${part}/${id} stays`);
    assert.ok(existsSync(join(w.state, part, stale.member)), "a dry run deletes nothing");
  }
  assert.equal(byBranch(preview.items, "team/auth/work").action, "keep");
  assert.match(byBranch(preview.items, "team/auth/work").why, /^closed workstream, 1 commit\(s\) not in main — merge them, or delete team\/auth\/work by hand$/);
  assert.equal(byBranch(preview.items, "team/auth/int").action, "would delete");
  assert.ok(await commitOf(w.main, "refs/heads/team/auth/int"));
  const done = await teamGc(w.db, w.state, { dryRun: false });
  for (const part of ["reports", "packs", "pi"]) {
    for (const id of [stale.member, "worker-old"]) { assert.equal(existsSync(join(w.state, part, id)), false, `${part}/${id} goes`); assert.equal(file(done.items, part, id)?.action, "deleted"); }
    for (const id of [fresh.member, "worker-live", "no-record"]) assert.ok(existsSync(join(w.state, part, id)), `${part}/${id} stays`);
  }
  assert.equal(byBranch(done.items, "team/auth/int").action, "deleted");
  assert.equal(await commitOf(w.main, "refs/heads/team/auth/int"), null);
  assert.ok(await commitOf(w.main, "refs/heads/team/auth/work"), "work with commits main lacks stays");
});

test("a workstream's charter closes once its Lead was closed by the owner with no Peer and no open task left, and the same charter reopens; a crash, an auto-retire, an orphaned Peer or a waiting task keeps it", async t => {
  const w = await world(t);
  const worker = (id: string, status: string, extra = {}) => w.db.prepare("INSERT OR REPLACE INTO workers (id, body) VALUES (?, ?)").run(id, JSON.stringify({ id, status, log: status === "closed" ? [{ at: Date.now(), kind: "close" }] : [], ...extra }));
  const state = () => w.db.prepare("SELECT state FROM charters WHERE team = 'auth' ORDER BY rowid DESC LIMIT 1").get()!.state;
  const sweep = (live: string[] = []) => sweepMembers(w.db, { live: id => live.includes(id) });
  // A crash (no close) or an auto-retire is no verdict: the Lead may be relaunched with its charter.
  worker(w.lead, "gone"); assert.deepEqual(sweep().charters, []); assert.equal(state(), "active");
  w.db.prepare("UPDATE team_members SET state = 'active' WHERE member = ?").run(w.lead);
  worker(w.lead, "closed", { request: { retirement: { phase: "closed", by: "auto", reason: "retired", at: 1 } } }); sweep(); assert.equal(state(), "active");
  // Closed by the owner, with a live Peer: the Peer is orphaned first, and while it is, the charter stays.
  w.db.prepare("UPDATE team_members SET state = 'active' WHERE member = ?").run(w.lead);
  worker(w.lead, "closed");
  const p = w.peer("t-1");
  assert.deepEqual(sweep([p.member]).charters, []); assert.equal(getMemberC(w.db, p.member)?.state, "orphaned"); assert.equal(state(), "active");
  // A task held for the Lead keeps it too; nothing left closes it, once.
  retireMember(w.db, p.member);
  putTask(w.db, { lead: w.lead, task: "t-9", member: null, state: "waiting", scope: ["src/auth/**"], contracts: [], test: "unit", after: [], branch: "team/auth/t/t-9" });
  assert.deepEqual(sweep().charters, []); assert.equal(state(), "active");
  assert.deepEqual(sweep().charters, []); assert.equal(state(), "active", "the Peer's own task is still open");
  w.db.prepare("UPDATE team_tasks SET state = 'accepted'").run();
  assert.deepEqual(sweep().charters, ["auth"]); assert.equal(state(), "closed");
  assert.equal(charterOfTeamC(w.db, "auth"), undefined, "no running charter for the team any more");
  assert.deepEqual(sweep().charters, [], "once");
  // The same charter again is reopened, not duplicated, and refuses nothing of its own scope.
  const again = createCharter(w.db, { team: "auth", text: CHARTER(), config: loadTeams(w.db, w.state).config, by: OWNER });
  assert.equal(again.created, true); assert.equal(again.reopened, true); assert.equal(state(), "active");
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM charters WHERE team = 'auth'").get()!.n, 1);
  // The old Lead's remains do not close the new run, by sweep or by gc.
  assert.deepEqual(sweep().charters, []);
  assert.equal((await teamGc(w.db, w.state, { dryRun: false })).items.find(i => i.team === "auth" && i.charter), undefined);
  assert.equal(state(), "active");
});

test("gc closes the charter of a workstream its Lead was closed out of — on its own, with no traffic — and names it first in a dry run", async t => {
  const w = await world(t);
  w.db.prepare("INSERT INTO workers (id, body) VALUES (?, ?)").run(w.lead, JSON.stringify({ id: w.lead, status: "closed", log: [{ at: Date.now(), kind: "close" }] }));
  w.db.prepare("UPDATE team_members SET state = 'gone', state_at = ? WHERE member = ?").run(Date.now(), w.lead);
  const state = () => w.db.prepare("SELECT state FROM charters WHERE team = 'auth'").get()!.state;
  const charters = (items: any[]) => items.filter(i => i.charter).map(i => [i.team, i.charter, i.action]);
  assert.deepEqual(charters((await teamGc(w.db, w.state, { dryRun: true })).items).map(i => [i[0], i[2]]), [["auth", "would close"]]);
  assert.equal(state(), "active", "a dry run closes nothing");
  const done = await teamGc(w.db, w.state, { dryRun: false });
  assert.deepEqual(charters(done.items).map(i => i[2]), ["closed"]); assert.equal(state(), "closed");
  assert.deepEqual(charters((await teamGc(w.db, w.state, { dryRun: false })).items), [], "once");
});

test("what passed the gate is what merges: a branch that moved since goes back through the gate, and the Peer is told to deliver again", async t => {
  const w = await world(t);
  const p = w.peer("t-1");
  const gated = commitFile(p.path, "src/auth/b.txt", "b\n");
  await runGate(w.db, w.state, { lead: w.lead, task: "t-1", turn: w.turn(p.member) });
  const moved = commitFile(p.path, "src/auth/later.txt", "unchecked\n");
  const refused = await mergeTask(w.db, { lead: w.lead, task: "t-1", holder: "h" }, { state: w.state });
  // Not "gate": the gate was passed. The branch moved under the verdict, and that is the reason.
  assert.deepEqual([refused.ok, refused.reason], [false, "moved"]);
  assert.match(refused.detail, /moved since it passed the gate \([0-9a-f]{12} → [0-9a-f]{12}\)/);
  assert.equal(getTask(w.db, w.lead, "t-1")!.state, "running");
  assert.equal(await commitOf(w.main, "refs/heads/team/auth/int"), ok(w.main, "rev-parse", "main"), "nothing merged");
  // The Peer ended its turn with CANDIDATE and waits: code tells it to deliver again, not the Lead's memory.
  const steer = w.inbox(p.member).filter(m => m.kind === "steer").at(-1)!;
  assert.equal(steer.from, "system");
  assert.match(steer.body, new RegExp(`branch team/auth/t/t-1 moved after your CANDIDATE for task t-1 passed the gate \\(${gated.slice(0, 12)} → ${moved.slice(0, 12)}\\)`));
  assert.match(steer.body, /Nothing was merged/);
  assert.match(steer.body, /CANDIDATE again/);
  assert.deepEqual(steer.meta.gate, { task: "t-1", moved: true, from: gated, to: moved });
  await runGate(w.db, w.state, { lead: w.lead, task: "t-1", turn: w.turn(p.member) });
  assert.equal((await mergeTask(w.db, { lead: w.lead, task: "t-1", holder: "h" }, { state: w.state })).ok, true);
  assert.notEqual(await commitOf(w.main, "refs/heads/team/auth/int"), gated);
});

test("a verdict's accept is a job under (head, int): one refused by the gate is not its outcome, so asking again runs it — found on real panes", async t => {
  const w = await world(t);
  const int = await commitOf(w.main, "refs/heads/team/auth/int");
  // What `verdict accept` raises: the merge of a task, keyed by its branch's head and int at that moment.
  const accept = (p: { task: string }, head: string) => runNow(w.db, { kind: "merge", subject: `${w.lead}:${p.task}`, epoch: `${head}:${int}`, payload: { op: "task", lead: w.lead, task: p.task, override: null } }, { state: w.state });
  // The Lead accepts while the gate still runs on the branch.
  const p = w.peer("t-1");
  const head = commitFile(p.path, "src/auth/b.txt", "b\n");
  assert.deepEqual([await accept(p, head)].map(r => [r.ok, r.reason]), [[false, "gate"]]);
  assert.equal(getTask(w.db, w.lead, "t-1")!.state, "running", "nothing merged");
  await runGate(w.db, w.state, { lead: w.lead, task: "t-1", turn: w.turn(p.member) });
  assert.equal(getTask(w.db, w.lead, "t-1")!.state, "passed");
  // Same head, same int: before the fix every accept was answered with the recorded refusal.
  const accepted = await accept(p, head);
  assert.equal(accepted.ok, true, JSON.stringify(accepted));
  assert.equal(await commitOf(w.main, "refs/heads/team/auth/int"), head);
  assert.equal(getTask(w.db, w.lead, "t-1")!.state, "accepted");
  // A branch that moved since it passed is refused under its new head, and merges after it passes there.
  const q = w.peer("t-2");
  const passed = commitFile(q.path, "src/auth/c.txt", "c\n");
  await runGate(w.db, w.state, { lead: w.lead, task: "t-2", turn: w.turn(q.member) });
  const moved = commitFile(q.path, "src/auth/d.txt", "d\n");
  // Refused for the move, and — like a gate refusal — not recorded as the outcome under that head.
  assert.equal((await accept(q, moved)).reason, "moved");
  assert.equal(getTask(w.db, w.lead, "t-2")!.state, "running");
  await runGate(w.db, w.state, { lead: w.lead, task: "t-2", turn: w.turn(q.member) });
  assert.equal(getTask(w.db, w.lead, "t-2")!.state, "passed");
  const again = await accept(q, moved);
  assert.equal(again.ok, true, JSON.stringify(again));
  assert.equal(await commitOf(w.main, "refs/heads/team/auth/int"), moved);
  assert.notEqual(passed, moved);
  // Asking a third time is the recorded outcome, not a third merge.
  assert.equal((await accept(q, moved)).commit, again.commit);
});

// ---------------- part (c): orphans and crashes (02 §6), the board (03 §5) ----------------


const actorC = (db: any, member: string) => actorOfC(db, { kind: "member", member } as any);
const ownerInbox = (w: any) => w.inbox(OWNER).map((m: any) => m.body).join("\n---\n");

test("a dead Peer pane: the Peer is gone, its queued and open messages are cancelled (asker told), its Lead hears it; its task waits for a verdict", async t => {
  const w = await world(t);
  const p = w.peer("t-1");
  const config = loadTeams(w.db, w.state).config;
  const q = sendC(w.db, { from: actorC(w.db, w.lead), to: getMemberC(w.db, p.member) as any, kind: "question", body: "status?", config });
  const done = sweepMembers(w.db, { live: id => id !== p.member });
  assert.deepEqual(done.gone, [p.member]);
  assert.equal(getMemberC(w.db, p.member)!.state, "gone");
  assert.equal(getMessageC(w.db, q.msgId)!.state, "cancelled");
  assert.match(w.inbox(w.lead).map(m => m.body).join("\n"), /p-t-1 \(team auth\) is gone[\s\S]*Task t-1 stays running/);
  assert.match(w.inbox(w.lead).map(m => m.body).join("\n"), /question .* is cancelled/);
  assert.deepEqual(sweepMembers(w.db, { live: () => false }).gone, [w.lead], "once: the Peer is not gone twice");
});

test("a gone Lead: its Peers are orphaned (finish the turn, then no delivery and no question), messages to it are held, the owner is told once with the relaunch command", async t => {
  const w = await world(t);
  const p = w.peer("t-1");
  w.peer("t-2", { state: "waiting" });
  const config = loadTeams(w.db, w.state).config;
  const toLead = sendC(w.db, { from: actorC(w.db, p.member), to: getMemberC(w.db, w.lead) as any, kind: "result", body: "partial", config });
  const toPeer = sendC(w.db, { from: actorC(w.db, w.lead), to: getMemberC(w.db, p.member) as any, kind: "steer", body: "go on", config });
  const done = sweepMembers(w.db, { live: id => id !== w.lead });
  assert.deepEqual([done.gone, done.orphaned.sort()], [[w.lead], [p.member, "peer-t-2-0000-0000-000000000002"]]);
  assert.equal(getMemberC(w.db, p.member)!.state, "orphaned");
  assert.equal(getMessageC(w.db, toLead.msgId)!.state, "queued", "held, never cancelled");
  assert.equal(heldFor(w.db, w.lead), 1);
  assert.equal(nextDeliveryC(w.db, p.member, { config }), null, "an orphan takes no new work");
  assert.equal(getMessageC(w.db, toPeer.msgId)!.state, "queued");
  const ask = sendC(w.db, { from: actorC(w.db, p.member), to: OWNER as any, kind: "question", body: "may I?", config });
  assert.equal(ask.state, "rejected", "an orphan asks nothing");
  assert.equal(releasable(w.db, w.lead).length, 0, "waiting tasks of a gone Lead are held");
  const told = ownerInbox(w);
  assert.match(told, /Lead auth \(team auth\) is gone/);
  assert.match(told, /Orphaned Peers[^.]*p-t-1/);
  assert.match(told, /1 message\(s\) to the Lead are held/);
  assert.match(told, /Waiting tasks held: t-2/);
  assert.match(told, /herdgate agents lead --name auth/);
  sweepMembers(w.db, { live: id => id !== w.lead });
  assert.equal(w.inbox(OWNER).filter(m => m.body.includes("is gone")).length, 1, "told once");
  // A retired Lead does the same.
  const w2 = await world(t);
  const p2 = w2.peer("t-1");
  retireMember(w2.db, w2.lead);
  assert.deepEqual(sweepMembers(w2.db, { live: () => true }).orphaned, [p2.member]);
});

test("relaunch: the new Lead takes its predecessor's Peers (active again), tasks, held messages and open questions; nothing already sent is resent", async t => {
  const w = await world(t);
  const p = w.peer("t-1");
  const config = loadTeams(w.db, w.state).config;
  const held = sendC(w.db, { from: actorC(w.db, p.member), to: getMemberC(w.db, w.lead) as any, kind: "result", body: "partial", config });
  const sent = sendC(w.db, { from: actorC(w.db, p.member), to: getMemberC(w.db, w.lead) as any, kind: "result", body: "earlier", config });
  w.db.prepare("UPDATE messages SET state = 'proven' WHERE msg_id = ?").run(sent.msgId);
  sweepMembers(w.db, { live: id => id !== w.lead });
  const next = "lead-auth-0000-0000-00000000000b";
  putMember(w.db, { member: next, role: "lead", team: "auth", owner: null, name: "auth" });
  const moved = reattachLead(w.db, { from: w.lead, to: next });
  assert.deepEqual([moved.peers, moved.held, moved.tasks], [[p.member], 1, 1]);
  assert.equal(getMemberC(w.db, p.member)!.state, "active");
  assert.equal(getMemberC(w.db, p.member)!.owner, next);
  assert.equal(getMemberC(w.db, w.lead)!.state, "retired");
  assert.equal(getMemberC(w.db, w.lead)!.successor, next);
  assert.equal(getMemberC(w.db, next)!.repo, w.main, "the repository goes with it");
  assert.equal(getMessageC(w.db, held.msgId)!.to, next);
  assert.equal(getMessageC(w.db, sent.msgId)!.to, w.lead, "a proven message stays where it went");
  assert.equal(getTask(w.db, next, "t-1")!.member, p.member);
  assert.equal(nextDeliveryC(w.db, next, { config })!.messages[0].msgId, held.msgId, "held messages go to the new Lead");
  assert.deepEqual(sweepMembers(w.db, { live: () => true }).orphaned, [], "a retired Lead with a successor makes no orphans");
});

test("pending-main: an untaken merge is on the board and reported to the owner once after guard.pending_main_minutes; one taken but unrecorded is reported too", async t => {
  const w = await world(t);
  await readyToMerge(w);
  const made = await mergeMain(w.db, w.state, { lead: w.lead, evidence: ["src/auth/ok.txt"], holder: "h" });
  const config = loadTeams(w.db, w.state).config;
  const pending = (await pendingMainOf(w.main, "auth"))!;
  assert.deepEqual([pending.commit, pending.taken], [made.commit, false]);
  assert.deepEqual(await sweepPendingMain(w.db, { config }), [], "not yet");
  const later = Date.now() + 61 * 60_000;
  assert.deepEqual(await sweepPendingMain(w.db, { config, now: later }), ["auth"]);
  assert.deepEqual(await sweepPendingMain(w.db, { config, now: later + 60_000 }), [], "once per commit");
  assert.match(ownerInbox(w), new RegExp(`has waited \\d+ min[\\s\\S]*merge --ff-only ${made.commit}`));
  const board = await withGit(w.db, boardOf(w.db, { actor: { kind: "owner" } as any, team: "auth" }));
  assert.equal(board.teams[0].pendingMain!.commit, made.commit);
  assert.match(boardLine(board.teams[0]), /pending-main [0-9a-f]{12}/);
  ok(w.main, "merge", "-q", "--ff-only", made.commit);
  assert.deepEqual(await sweepPendingMain(w.db, { config }), ["auth"]);
  assert.match(ownerInbox(w), /Record it with: herdgate agents merge-main auth/);
  // Once merge-main records the taken merge, the pending-main ref is removed and the board no longer asks to record it.
  const recorded = await mergeMain(w.db, w.state, { lead: w.lead, evidence: ["src/auth/ok.txt"], holder: "h" });
  assert.equal(recorded.ok, true);
  assert.equal(await pendingMainOf(w.main, "auth"), null, "recording removes refs/herdgate/pending-main/auth");
  const afterBoard = await withGit(w.db, boardOf(w.db, { actor: { kind: "owner" } as any, team: "auth" }));
  assert.equal(afterBoard.teams[0].pendingMain, null);
  assert.doesNotMatch(boardText(afterBoard), /pending-main:/);
});

test("board: a member's kind comes from its worker record when no live worker holds it — a closed Claude Lead is not drawn as a Pi", async t => {
  const w = await world(t);
  // The Lead's worker record, closed; the controller passes no live worker for it, as for a Lead that is gone.
  w.db.prepare("INSERT INTO workers (id, rev, body) VALUES (?, 0, ?)").run(w.lead, JSON.stringify({ id: w.lead, kind: "claude", status: "closed" }));
  const board = await withGit(w.db, boardOf(w.db, { actor: { kind: "owner" } as any, team: "auth" }));
  assert.deepEqual([board.teams[0].lead!.kind, board.teams[0].lead!.status], ["claude", null], "the kind is read, the status is not faked");
  assert.match(boardText(board), /lead auth \(claude\) \?/);
});

test("pending-main: when main moves past an untaken pending merge, it is marked stale and asks to re-run merge-main instead of merge --ff-only", async t => {
  const w = await world(t);
  await readyToMerge(w);
  const made = await mergeMain(w.db, w.state, { lead: w.lead, evidence: ["src/auth/ok.txt"], holder: "h" });
  const config = loadTeams(w.db, w.state).config;
  commitFile(w.main, "docs/moved-on.txt", "ahead\n");
  const pending = (await pendingMainOf(w.main, "auth"))!;
  assert.deepEqual([pending.commit, pending.taken, pending.stale], [made.commit, false, true]);
  const board = await withGit(w.db, boardOf(w.db, { actor: { kind: "owner" } as any, team: "auth" }));
  assert.match(boardText(board), /pending-main: [0-9a-f]{12} stale \(main moved on\); re-run merge-main/);
  assert.match(boardLine(board.teams[0]), /pending-main [0-9a-f]{12} stale/);
  assert.deepEqual(await sweepPendingMain(w.db, { config }), ["auth"]);
  assert.deepEqual(await sweepPendingMain(w.db, { config }), [], "once per stale commit");
  assert.match(ownerInbox(w), /main moved past the pending merge of auth[\s\S]*herdgate agents merge-main auth/);
});

test("crash mid-merge: a write that dies leaves the target untouched and the lock free; a lock left by a dead process lapses; a job's lapsed lease is taken again", async t => {
  const w = await world(t);
  const p = w.peer("t-1");
  commitFile(p.path, "src/auth/ok.txt", "ok\n");
  const int = ok(w.main, "rev-parse", "team/auth/int");
  await assert.rejects(codeMergeC(w.db, w.main, { target: "refs/heads/team/auth/int", source: p.branch, message: "m", holder: "h1",
    write: async () => { throw new Error("killed"); } }), /killed/);
  assert.equal(ok(w.main, "rev-parse", "team/auth/int"), int, "int never moved");
  const merged = await codeMergeC(w.db, w.main, { target: "refs/heads/team/auth/int", source: p.branch, message: "m", holder: "h2" });
  assert.equal(merged.ok, true, "the lock was released");
  // The same merge again after its ref was written (a crash after update-ref): a no-op, never a second commit.
  const again = await codeMergeC(w.db, w.main, { target: "refs/heads/team/auth/int", source: p.branch, message: "m", holder: "h3" });
  assert.deepEqual([again.ok, again.kind, again.commit], [true, "noop", merged.commit]);
  // A process that died holding the merge lock: busy until its ttl lapses, then free.
  const common = realpathSync(join(w.main, ".git"));
  const now = Date.now();
  assert.equal(takeLock(w.db, `merge:${common}`, "dead", { ttlMs: 10 * 60_000, now }), true);
  assert.equal((await codeMergeC(w.db, w.main, { target: "refs/heads/team/auth/int", source: p.branch, message: "m", holder: "h4" })).reason, "busy");
  assert.equal(takeLock(w.db, `merge:${common}`, "h5", { now: now + 11 * 60_000 }), true, "lapsed");
  // A runner that died holding a job's lease: the job is taken again once the lease lapses.
  raiseEvent(w.db, { kind: "gate", subject: "x", epoch: "1" });
  assert.ok(leaseEvent(w.db, { holder: "dead-runner", kinds: ["gate"], leaseMs: 1_000, now }));
  assert.equal(leaseEvent(w.db, { holder: "next", kinds: ["gate"], now: now + 500 }), null);
  assert.ok(leaseEvent(w.db, { holder: "next", kinds: ["gate"], now: now + 2_000 }), "retaken");
});

test("board: members by role with state and last report, tasks and gate, open questions both ways, locks, approvals, budget; --json shape; a member sees its own team only", async t => {
  const w = await world(t);
  const p = w.peer("t-1");
  w.peer("t-2", { state: "waiting", after: ["t-1"] });
  const config = loadTeams(w.db, w.state).config;
  w.turn(p.member, { label: "CANDIDATE" });
  const q = sendC(w.db, { from: actorC(w.db, p.member), to: getMemberC(w.db, w.lead) as any, kind: "question", body: "which code?", config });
  const billing = "lead-billing-000-0000-000000000009";
  putMember(w.db, { member: billing, role: "lead", team: "billing", owner: null, name: "billing" });
  takeLock(w.db, `handoff:${p.member}`, w.lead, { ttlMs: 60_000 });
  requestApproval(w.db, { action: { command: "config", args: ["set", "quotas.peers_per_lead", "5"] }, requestedBy: w.lead });
  const workers = new Map([[w.lead, { status: "working", kind: "pi" }], [p.member, { status: "idle", kind: "pi" }]]);
  const board = await withGit(w.db, boardOf(w.db, { actor: { kind: "owner" } as any, workers, config }));
  assert.equal(board.version, BOARD_VERSION);
  assert.deepEqual(board.teams.map(e => e.team).sort(), ["auth", "billing"]);
  const auth = board.teams.find(e => e.team === "auth")!;
  assert.deepEqual(Object.keys(auth).sort(), ["approvals", "branches", "budget", "charter", "gate", "held", "lead", "locks", "members", "pendingMain", "questions", "supervisor", "team"]);
  assert.deepEqual(Object.keys(auth.members[0]).sort(), ["kind", "lastTurn", "member", "name", "paused", "role", "scope", "since", "state", "status", "task", "waiting"]);
  assert.deepEqual([auth.lead!.name, auth.lead!.status, auth.members[0].name, auth.members[0].status], ["auth", "working", "p-t-1", "idle"]);
  assert.equal(auth.members[0].lastTurn!.label, "CANDIDATE");
  assert.equal(auth.members[0].task!.task, "t-1");
  assert.deepEqual(auth.questions.map(x => x.msgId), [q.msgId]);
  assert.deepEqual(auth.members[0].waiting.map(x => x.msgId), [q.msgId]);
  assert.deepEqual(auth.gate.tasks.map(x => [x.task, x.state, x.held]), [["t-1", "running", false], ["t-2", "waiting", false]]);
  assert.ok(auth.locks.some(l => l.name === `handoff:${p.member}`));
  assert.deepEqual(auth.approvals.map(a => a.requestedBy), ["auth"]);
  assert.equal(auth.branches!.work, "team/auth/work");
  assert.equal(typeof auth.budget.turns, "number");
  assert.ok(JSON.parse(JSON.stringify(board)), "plain JSON");
  const text = boardText(board);
  assert.match(text, /team auth · lead auth \(pi\) working/);
  assert.match(text, /p-t-1 +peer +pi +idle/);
  const line = boardLine(auth);
  assert.match(line, /^team auth · lead auth working · peers 2 \(1 idle, 1 \?\) · q 1 open · gate t-1 running, t-2 waiting · approvals 1$/);
  // A Peer sees its own team only.
  const mine = boardOf(w.db, { actor: actorC(w.db, p.member) });
  assert.deepEqual(mine.teams.map(e => e.team), ["auth"]);
  // A batch opens with that line; a single message does not.
  const two = [sendC(w.db, { from: OWNER as any, to: getMemberC(w.db, p.member) as any, kind: "steer", body: "a", config }),
    sendC(w.db, { from: actorC(w.db, w.lead), to: getMemberC(w.db, p.member) as any, kind: "steer", body: "b", config })];
  const batch = deliveryTextC(w.db, { member: p.member, messages: two.map(m => getMessageC(w.db, m.msgId)) } as any, { header: line });
  assert.match(batch, /^2 messages for you \(herdgate Bus\), each with its own id:\n\[board · team auth · lead auth working/);
  const single = deliveryTextC(w.db, { member: p.member, messages: [getMessageC(w.db, two[0].msgId)] } as any, { header: line });
  assert.ok(!single.includes("[board"));
});

test("P0: a merge into main that changes the project's conventions (AGENTS.md, CLAUDE.md, GLOSSARY.md, docs/adr/**) is reported to the owner with the files", async t => {
  const w = await world(t);
  await readyToMerge(w);
  // The Lead's integrated work touches docs/adr (a decision record) on int.
  const tree = join(w.dir, "int-tree");
  ok(w.main, "worktree", "add", "-q", tree, "team/auth/int");
  commitFile(tree, "docs/adr/0001-codes.md", "# 404 for deleted users\n");
  ok(w.main, "worktree", "remove", "--force", tree);
  const made = await mergeMain(w.db, w.state, { lead: w.lead, evidence: ["src/auth/ok.txt"], holder: "h" });
  assert.equal(made.ok, true);
  assert.match(ownerInbox(w), /changes the project's conventions \(P0\): docs\/adr\/0001-codes\.md/);
  assert.ok(!ownerInbox(w).includes("P0): src/"), "only P0 files are named");
  const { isP0 } = await import("../plugin/agents/server/team-flow.mjs");
  assert.deepEqual(["AGENTS.md", "CLAUDE.md", "GLOSSARY.md", "docs/adr/x.md", "src/AGENTS.md", "README.md", "docs/x.md"].map(isP0), [true, true, true, true, true, false, false]);
});

// ---------------- the Lead hook: a Lead that moves main by itself (02 §7.4) ----------------

/** The Lead's own worktree on team/auth/work, its log-only hook installed as the controller installs it. */
async function leadWorktree(w: Awaited<ReturnType<typeof world>>) {
  const path = join(w.dir, "lead");
  ok(w.main, "worktree", "add", "-q", "-b", "team/auth/work", path, "main");
  await installLeadHooks(path, { hooksDir: join(w.state, "git-hooks", "lead"), log: leadLogPath(w.state, w.lead) });
  return path;
}
const logLines = (w: Awaited<ReturnType<typeof world>>) => { try { return readFileSync(leadLogPath(w.state, w.lead), "utf8").trim().split("\n").filter(Boolean).map(l => JSON.parse(l)); } catch { return []; } };

test("Lead hook: a change of main from the Lead's worktree is logged, every other ref is not; it never refuses; the repository's own hook still runs; the main checkout has no hook", async t => {
  const w = await world(t);
  // The repository's own reference-transaction hook, which must keep running.
  const common = ok(w.main, "rev-parse", "--path-format=absolute", "--git-common-dir");
  const marker = join(w.dir, "orig-ran");
  writeFileSync(join(common, "hooks", "reference-transaction"), `#!/bin/sh\ncat >/dev/null\necho "$1" >> ${marker}\n`, { mode: 0o755 });
  const lead = await leadWorktree(w);
  const old = ok(w.main, "rev-parse", "main");
  const next = commitFile(lead, "src/auth/lead.txt", "lead\n");
  assert.deepEqual(logLines(w), [], "a commit on the Lead's own branch is not main");
  ok(lead, "update-ref", "refs/heads/main", next, old);
  const lines = logLines(w);
  assert.equal(lines.length, 1);
  assert.deepEqual([lines[0].old, lines[0].new, lines[0].ref], [old, next, "refs/heads/main"]);
  assert.ok(Number.isInteger(lines[0].at));
  assert.match(readFileSync(marker, "utf8"), /prepared\ncommitted/, "chained: the original hook saw both phases");
  // Deleting a branch, tagging: allowed (log-only), nothing logged.
  ok(lead, "tag", "v1");
  ok(lead, "branch", "scratch");
  ok(lead, "branch", "-D", "scratch");
  assert.equal(logLines(w).length, 1);
  // A change of main made in the main checkout itself is not the Lead's.
  ok(w.main, "reset", "-q", "--hard", old);
  assert.equal(logLines(w).length, 1);
  assert.equal(spawnSync("git", ["config", "--get", "core.hooksPath"], { cwd: w.main, encoding: "utf8" }).stdout.trim(), "", "the main checkout's hooks are untouched");
});

test("main moved by the Lead, policy notify (default): the old main kept, the production tree untouched and the owner told the exact command; once per move", async t => {
  const w = await world(t);
  const lead = await leadWorktree(w);
  const old = ok(w.main, "rev-parse", "main");
  const next = commitFile(lead, "src/auth/lead.txt", "lead\n");
  ok(lead, "update-ref", "refs/heads/main", next, old);
  const moves = await sweepMainMoves(w.db, w.state);
  assert.equal(moves.length, 1);
  const [move] = moves;
  assert.deepEqual([move.old, move.new, move.production!.policy, move.production!.updated], [old, next, "notify", false]);
  assert.equal(await commitOf(w.main, move.kept!), old, "the old main is kept under refs/herdgate/premerge");
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM artifacts WHERE kind = 'snap_ref' AND ref LIKE ?").get(`%${move.kept}`)!.n, 1, "and collected by gc like any snapshot ref");
  assert.ok(!readFileSync(join(w.main, "README"), "utf8").includes("lead"));
  assert.equal(spawnSync("git", ["ls-files", "src/auth/lead.txt"], { cwd: w.main, encoding: "utf8" }).stdout.trim(), "", "the production index is the old one");
  const told = w.inbox(OWNER).at(-1)!;
  const command = `git -C ${w.main} read-tree -m -u ${old} ${next}`;
  assert.ok(told.body.includes(command), told.body);
  // The command the owner is given does what it says.
  ok(w.main, "read-tree", "-m", "-u", old, next);
  assert.equal(readFileSync(join(w.main, "src", "auth", "lead.txt"), "utf8"), "lead\n");
  assert.equal(ok(w.main, "status", "--porcelain"), "");
  // The log was taken: a second pass sees nothing; the same move logged again is not handled twice.
  assert.deepEqual(await sweepMainMoves(w.db, w.state), []);
  writeFileSync(leadLogPath(w.state, w.lead), `${JSON.stringify({ old, new: next, ref: "refs/heads/main", at: 1 })}\n`);
  assert.deepEqual(await sweepMainMoves(w.db, w.state), []);
  assert.equal(w.inbox(OWNER).length, 1);
});

test("main moved by the Lead, policy ff-if-clean: a tree clean against the old main gets the new files at once; a dirty one is left and the owner told why", async t => {
  const w = await world(t);
  saveTeams(w.db, w.state, { ...loadTeams(w.db, w.state).config, live_checkouts: { [w.main]: { policy: "ff-if-clean" } } });
  const lead = await leadWorktree(w);
  const old = ok(w.main, "rev-parse", "main");
  const next = commitFile(lead, "src/auth/lead.txt", "lead\n");
  ok(lead, "update-ref", "refs/heads/main", next, old);
  const [move] = await sweepMainMoves(w.db, w.state);
  assert.equal(move.production!.updated, true, JSON.stringify(move));
  assert.equal(readFileSync(join(w.main, "src", "auth", "lead.txt"), "utf8"), "lead\n");
  assert.equal(ok(w.main, "status", "--porcelain"), "", "ref, index and files agree again");
  assert.equal(ok(w.main, "symbolic-ref", "HEAD"), "refs/heads/main", "never a branch switch");
  assert.match(w.inbox(OWNER).at(-1)!.body, /brought along .* build or reload it/);
  // Dirty: a local edit in production.
  writeFileSync(join(w.main, "README"), "local edit\n");
  const again = commitFile(lead, "src/auth/lead2.txt", "two\n");
  ok(lead, "update-ref", "refs/heads/main", again, next);
  const [dirty] = await sweepMainMoves(w.db, w.state);
  assert.equal(dirty.production!.updated, false);
  assert.match(dirty.production!.why!, /not clean/);
  assert.equal(readFileSync(join(w.main, "README"), "utf8"), "local edit\n");
  assert.ok(!existsSync(join(w.main, "src", "auth", "lead2.txt")));
  assert.match(w.inbox(OWNER).at(-1)!.body, /not clean[\s\S]*read-tree -m -u/);
});

test("main moved by the Lead out of the charter's order: the owner is alerted with the undo; with main checked out nowhere the Lead's owner is told", async t => {
  const w = await world(t);
  const config = loadTeams(w.db, w.state).config;
  putMember(w.db, { member: "lead-billing-000-0000-000000000009", role: "lead", team: "billing", owner: null, name: "billing" });
  createCharter(w.db, { team: "billing", text: CHARTER().replace("src/auth/**", "src/billing/**"), config, by: OWNER });
  w.db.prepare("UPDATE charters SET body = json_set(body, '$.after', json('[\"billing\"]')) WHERE team = 'auth'").run();
  assert.deepEqual(waitingOn(w.db, "auth"), ["billing"]);
  const lead = await leadWorktree(w);
  ok(w.main, "checkout", "-q", "--detach");
  const old = ok(w.main, "rev-parse", "main");
  const next = commitFile(lead, "src/auth/lead.txt", "lead\n");
  ok(lead, "update-ref", "refs/heads/main", next, old);
  const [move] = await sweepMainMoves(w.db, w.state);
  assert.deepEqual(move.outOfOrder, ["billing"]);
  assert.equal(move.production, undefined);
  const inbox = w.inbox(OWNER);
  assert.ok(inbox.some(m => m.kind === "inform" && /moved main with git itself, not merge-main/.test(m.body)), "the Lead's owner (here the owner) is told");
  const alert = inbox.find(m => m.kind === "alert")!;
  assert.match(alert.body, /merged into main out of order[\s\S]*billing into main first[\s\S]*git update-ref refs\/heads\/main/);
  assert.equal(ok(w.main, "rev-parse", "main"), next, "log-only: nothing was undone by code");
});
