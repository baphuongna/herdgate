// herdgate-teams step 2, part (b): charters and briefs (charter.mjs, 03 §4.1–§4.2) and the work of a
// team in git (team-flow.mjs): the task gate run as a system job, the merges into int and main, the
// `--after` order, urgent results escalated, and collection — on real temporary repositories and a
// real registry, with no pane and no agent.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { briefFor, charterText, createCharter, parseCharter, scopeWithin } from "../plugin/agents/server/charter.mjs";
import { drain } from "../plugin/agents/server/runner.mjs";
import { takeSnapshot } from "../plugin/agents/server/snapshot.mjs";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";
import {
  charterOfTeam, getCharter, getTask, putMember, putMessage, putTask, raiseEvent, recordArtifact, recordDecision, retireMember, setMemberGit,
} from "../plugin/agents/server/tables.mjs";
import { afterMet, escalateUrgent, integrateWork, mergeMain, mergeTask, releasable, runGate, teamGc, waitingOn } from "../plugin/agents/server/team-flow.mjs";
import { commitOf, prepareTeamRepo } from "../plugin/agents/server/team-git.mjs";
import { DEFAULTS, loadTeams, OWNER, saveTeams } from "../plugin/agents/server/teams-config.mjs";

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

test("what passed the gate is what merges: a branch that moved since goes back through the gate", async t => {
  const w = await world(t);
  const p = w.peer("t-1");
  const gated = commitFile(p.path, "src/auth/b.txt", "b\n");
  await runGate(w.db, w.state, { lead: w.lead, task: "t-1", turn: w.turn(p.member) });
  commitFile(p.path, "src/auth/later.txt", "unchecked\n");
  const refused = await mergeTask(w.db, { lead: w.lead, task: "t-1", holder: "h" });
  assert.deepEqual([refused.ok, refused.reason], [false, "gate"]);
  assert.match(refused.detail, /moved since it passed the gate/);
  assert.equal(getTask(w.db, w.lead, "t-1")!.state, "running");
  assert.equal(await commitOf(w.main, "refs/heads/team/auth/int"), ok(w.main, "rev-parse", "main"));
  await runGate(w.db, w.state, { lead: w.lead, task: "t-1", turn: w.turn(p.member) });
  assert.equal((await mergeTask(w.db, { lead: w.lead, task: "t-1", holder: "h" })).ok, true);
  assert.notEqual(await commitOf(w.main, "refs/heads/team/auth/int"), gated);
});
