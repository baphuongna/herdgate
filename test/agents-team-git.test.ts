// herdgate-teams step 2, part (b): git for teams (team-git.mjs; 02 §7) on real temporary repositories —
// the Lead's branches, the Peer hooks bound to one worktree (spike S6, git 2.43), the code merges by
// merge-tree / commit-tree / update-ref <new> <old>, and a test run on a merged tree in a temporary
// worktree with a scrubbed environment.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { destructiveGit } from "../plugin/agents/server/pi-inbox.mjs";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";
import { takeLock } from "../plugin/agents/server/tables.mjs";
import {
  branchesOf, changedFiles, checkoutsOf, cleanTree, codeMerge, commitOf, installLeadHooks, installPeerHooks, isAncestor, prepareTeamRepo, testOnCommit, trialMerge,
} from "../plugin/agents/server/team-git.mjs";

const ID = ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false"];
function g(cwd: string, ...args: string[]) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/.test(k)));
  return spawnSync("git", [...ID, ...args], { cwd, encoding: "utf8", env });
}
function ok(cwd: string, ...args: string[]) {
  const r = g(cwd, ...args);
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
}
function repo(t: TestContext) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "hg-team-git-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const main = join(dir, "main");
  mkdirSync(main);
  ok(main, "init", "-q", "-b", "main");
  writeFileSync(join(main, "README"), "hello\n");
  mkdirSync(join(main, "src"));
  writeFileSync(join(main, "src", "a.txt"), "a\n");
  ok(main, "add", "-A");
  ok(main, "commit", "-qm", "init");
  return { dir, main };
}
function commitFile(cwd: string, path: string, text: string, message = `edit ${path}`) {
  mkdirSync(join(cwd, path, ".."), { recursive: true });
  writeFileSync(join(cwd, path), text);
  ok(cwd, "add", "--", path);
  ok(cwd, "commit", "-qm", message);
  return ok(cwd, "rev-parse", "HEAD");
}
function registry(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "hg-team-git-db-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const store = new Store(databasePath(dir));
  t.after(() => store.close());
  return store.db;
}

test("names: team/<lead>/work, team/<lead>/int and team/<lead>/t/<task>; unsafe names refused", () => {
  const b = branchesOf("auth");
  assert.deepEqual([b.work, b.int, b.task("t-4")], ["team/auth/work", "team/auth/int", "team/auth/t/t-4"]);
  assert.throws(() => branchesOf("Auth/x"), /team name/);
  assert.throws(() => b.task("../x"), /task name/);
});

test("prepareTeamRepo: int from main, checked out nowhere; .herdgate/ in info/exclude; team reflogs kept; idempotent", async t => {
  const { main } = repo(t);
  const first = await prepareTeamRepo(main, "auth");
  assert.ok(first);
  assert.equal(first.intCreated, true);
  assert.equal(await commitOf(main, "refs/heads/team/auth/int"), ok(main, "rev-parse", "main"));
  assert.deepEqual(await checkoutsOf(main, "team/auth/int"), [], "never checked out");
  assert.equal(ok(main, "symbolic-ref", "HEAD"), "refs/heads/main", "the main checkout did not move");
  const exclude = readFileSync(join(main, ".git", "info", "exclude"), "utf8");
  assert.equal(exclude.split("\n").filter(l => l === ".herdgate/").length, 1);
  assert.equal(ok(main, "config", "--get", "gc.refs/heads/team/*.reflogExpire"), "never");
  commitFile(main, "README", "moved\n");
  const again = await prepareTeamRepo(main, "auth");
  assert.equal(again!.intCreated, false, "an existing int is never reset");
  assert.notEqual(await commitOf(main, "refs/heads/team/auth/int"), ok(main, "rev-parse", "main"));
  assert.equal(readFileSync(join(main, ".git", "info", "exclude"), "utf8").split("\n").filter(l => l === ".herdgate/").length, 1);
  mkdirSync(join(main, ".herdgate"));
  writeFileSync(join(main, ".herdgate", "x"), "1");
  assert.equal(await cleanTree(main), true, ".herdgate/ is ignored");
  const outside = realpathSync(mkdtempSync(join(tmpdir(), "hg-nogit-")));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  assert.equal(await prepareTeamRepo(outside, "auth"), null, "no repository: no branches");
});

test("S6: a team branch's reflog survives a repository-wide expiry (common-config gc pattern); a per-worktree setting does not", async t => {
  const { dir, main } = repo(t);
  await prepareTeamRepo(main, "auth");
  ok(main, "worktree", "add", "-q", "-b", "team/auth/work", join(dir, "lead"), "main");
  ok(main, "worktree", "add", "-q", "-b", "other", join(dir, "other"), "main");
  for (const wt of ["lead", "other"]) { commitFile(join(dir, wt), "x", "1"); commitFile(join(dir, wt), "x", "2"); }
  // Expire everything that is not protected, from the main checkout, as a gc would.
  ok(main, "-c", "gc.reflogExpire=now", "-c", "gc.reflogExpireUnreachable=now", "reflog", "expire", "--all");
  assert.ok(ok(main, "reflog", "show", "team/auth/work").split("\n").filter(Boolean).length >= 2, "team/* kept");
  assert.equal(ok(main, "reflog", "show", "other"), "", "an ordinary branch's reflog expired");
  // A per-worktree gc.reflogExpire binds only a run inside that worktree (why the pattern lives in the common config).
  ok(main, "config", "extensions.worktreeConfig", "true");
  ok(join(dir, "other"), "config", "--worktree", "gc.reflogExpire", "never");
  commitFile(join(dir, "other"), "x", "3");
  ok(main, "-c", "gc.reflogExpire=now", "-c", "gc.reflogExpireUnreachable=now", "reflog", "expire", "--all");
  assert.equal(ok(main, "reflog", "show", "other"), "");
});

/** A Lead's int, and a Peer worktree on team/auth/t/t-1 with the herdgate hooks installed. */
async function peerSetup(t: TestContext, { husky = false } = {}) {
  const r = repo(t);
  const hooksDir = join(r.dir, "state", "git-hooks", "peer");
  const marker = join(r.dir, "orig-hooks.log");
  // The repository's own hooks, which must still run (chained): in .git/hooks, or husky-style core.hooksPath.
  const origDir = husky ? join(r.main, ".husky") : join(r.main, ".git", "hooks");
  mkdirSync(origDir, { recursive: true });
  writeFileSync(join(origDir, "pre-commit"), `#!/bin/sh\necho "pre-commit $(basename "$PWD")" >> ${marker}\n`);
  writeFileSync(join(origDir, "reference-transaction"), `#!/bin/sh\nwhile read -r o n r; do echo "rt $1 $r" >> ${marker}; done\n`);
  chmodSync(join(origDir, "pre-commit"), 0o755);
  chmodSync(join(origDir, "reference-transaction"), 0o755);
  if (husky) ok(r.main, "config", "core.hooksPath", origDir);
  await prepareTeamRepo(r.main, "auth");
  const peer = join(r.dir, "peer");
  ok(r.main, "worktree", "add", "-q", "-b", "team/auth/t/t-1", peer, "team/auth/int");
  rmSync(marker, { force: true });
  const installed = await installPeerHooks(peer, { branch: "team/auth/t/t-1", hooksDir });
  const log = () => existsSync(marker) ? readFileSync(marker, "utf8") : "";
  return { ...r, peer, hooksDir, installed, log, marker, origDir };
}

test("S6: Peer hooks bind one worktree only: its own branch commits; other branches, tags, deleting or renaming its branch and push are refused", async t => {
  const s = await peerSetup(t);
  assert.equal(s.installed.orig, join(s.main, ".git", "hooks"));
  assert.ok(readdirSync(s.hooksDir).includes("reference-transaction"));
  // Its own branch.
  commitFile(s.peer, "src/a.txt", "peer\n");
  assert.match(s.log(), /pre-commit peer/, "the repository's own pre-commit still runs (chained)");
  assert.match(s.log(), /rt prepared refs\/heads\/team\/auth\/t\/t-1/, "the original reference-transaction gets the same stdin");
  // Everything else under refs/heads and refs/tags.
  for (const args of [["branch", "other"], ["tag", "v1"], ["update-ref", "refs/heads/main", "HEAD"], ["checkout", "-q", "-b", "sneaky"],
    ["branch", "-m", "team/auth/t/t-1", "renamed"], ["update-ref", "-d", "refs/heads/team/auth/t/t-1"], ["branch", "-f", "team/auth/int", "HEAD"]]) {
    const r = g(s.peer, ...args);
    assert.notEqual(r.status, 0, `refused: git ${args.join(" ")}`);
    assert.match(r.stderr, /herdgate: refused/);
  }
  assert.equal(ok(s.peer, "symbolic-ref", "HEAD"), "refs/heads/team/auth/t/t-1");
  assert.equal(g(s.main, "rev-parse", "-q", "--verify", "refs/heads/renamed").status, 1, "the rename did not happen");
  // Git's own refs still work: stash, ORIG_HEAD (reset), remotes, herdgate's snapshots.
  writeFileSync(join(s.peer, "src", "a.txt"), "dirty\n");
  ok(s.peer, "stash", "-q");
  ok(s.peer, "stash", "pop", "-q");
  ok(s.peer, "checkout", "-q", "--", ".");
  commitFile(s.peer, "src/b.txt", "b\n");
  ok(s.peer, "reset", "-q", "--hard", "HEAD~1");
  ok(s.peer, "update-ref", "refs/remotes/origin/x", "HEAD");
  ok(s.peer, "update-ref", "refs/herdgate/snap/m/1", "HEAD");
  // Push: refused before anything is sent.
  const bare = join(s.dir, "remote.git");
  ok(s.dir, "init", "-q", "--bare", bare);
  const push = g(s.peer, "push", bare, "team/auth/t/t-1");
  assert.notEqual(push.status, 0);
  assert.match(push.stderr, /a Peer does not push/);
  assert.equal(g(bare, "rev-parse", "-q", "--verify", "refs/heads/team/auth/t/t-1").status, 1);
  // The main checkout and the Lead are untouched: no hooksPath of ours, branches and tags as usual.
  assert.equal(g(s.main, "config", "--get", "core.hooksPath").status, 1);
  ok(s.main, "branch", "owner-branch");
  ok(s.main, "tag", "owner-tag");
  ok(s.main, "worktree", "add", "-q", "-b", "team/auth/work", join(s.dir, "lead"), "main");
  ok(join(s.dir, "lead"), "branch", "lead-branch");
});

test("S6: a husky-style core.hooksPath is chained from the Peer's worktree too", async t => {
  const s = await peerSetup(t, { husky: true });
  assert.equal(s.installed.orig, s.origDir);
  commitFile(s.peer, "src/a.txt", "x\n");
  assert.match(s.log(), /pre-commit peer/);
  assert.match(s.log(), /rt committed refs\/heads\/team\/auth\/t\/t-1/);
  assert.equal(ok(s.main, "config", "--get", "core.hooksPath"), s.origDir, "the owner's own setting is unchanged");
  // Installing twice keeps the original, not our own directory.
  const again = await installPeerHooks(s.peer, { branch: "team/auth/t/t-1", hooksDir: s.hooksDir });
  assert.equal(again.orig, s.origDir);
});

test("trial merge: clean (a tree, nothing checked out) or conflicts named; changed files since the merge base", async t => {
  const { dir, main } = repo(t);
  await prepareTeamRepo(main, "auth");
  ok(main, "worktree", "add", "-q", "-b", "team/auth/t/a", join(dir, "a"), "team/auth/int");
  ok(main, "worktree", "add", "-q", "-b", "team/auth/t/b", join(dir, "b"), "team/auth/int");
  commitFile(join(dir, "a"), "src/a.txt", "from a\n");
  commitFile(join(dir, "b"), "src/a.txt", "from b\n");
  commitFile(join(dir, "b"), "src/new.txt", "new\n");
  assert.deepEqual((await changedFiles(main, "team/auth/int", "team/auth/t/b")).sort(), ["src/a.txt", "src/new.txt"]);
  const clean = await trialMerge(main, "team/auth/int", "team/auth/t/a");
  assert.equal(clean.clean, true);
  assert.match(clean.tree, /^[0-9a-f]{40}$/);
  const conflict = await trialMerge(main, "team/auth/t/a", "team/auth/t/b");
  assert.equal(conflict.clean, false);
  assert.deepEqual(conflict.conflicts, ["src/a.txt"]);
  assert.equal(await cleanTree(join(dir, "a")), true, "no working tree was touched");
});

test("codeMerge: fast-forward, merge commit, nothing to do, conflict refused; under the merge lock; a moved ref is never overwritten", async t => {
  const { dir, main } = repo(t);
  const db = registry(t);
  await prepareTeamRepo(main, "auth");
  ok(main, "worktree", "add", "-q", "-b", "team/auth/t/a", join(dir, "a"), "team/auth/int");
  ok(main, "worktree", "add", "-q", "-b", "team/auth/t/b", join(dir, "b"), "team/auth/int");
  const a = commitFile(join(dir, "a"), "src/a.txt", "from a\n");
  const merge = (source: string, extra = {}) => codeMerge(db, main, { target: "refs/heads/team/auth/int", source: `refs/heads/${source}`, message: `merge ${source}`, holder: "h", ...extra });
  const ff = await merge("team/auth/t/a");
  assert.deepEqual([ff.ok, ff.kind, ff.commit], [true, "ff", a]);
  const b = commitFile(join(dir, "b"), "src/b.txt", "b\n");
  const m = await merge("team/auth/t/b");
  assert.equal(m.kind, "merge");
  const parents = ok(main, "rev-list", "--parents", "-n", "1", m.commit).split(" ").slice(1);
  assert.deepEqual(parents, [a, b]);
  assert.equal(ok(main, "log", "-1", "--format=%an", m.commit), "herdgate");
  assert.equal((await merge("team/auth/t/b")).kind, "noop");
  commitFile(join(dir, "b"), "src/a.txt", "from b\n");
  const refused = await merge("team/auth/t/b");
  assert.deepEqual([refused.ok, refused.reason, refused.conflicts], [false, "conflict", ["src/a.txt"]]);
  assert.equal(await commitOf(main, "refs/heads/team/auth/int"), m.commit, "a conflict writes nothing");
  // Another merge holds the repository's lock: refused, nothing written.
  const repoCommon = join(main, ".git");
  assert.equal(takeLock(db, `merge:${repoCommon}`, "someone-else"), true);
  ok(join(dir, "a"), "merge", "-q", "--no-edit", "team/auth/int");
  commitFile(join(dir, "a"), "src/c.txt", "c\n");
  assert.equal((await merge("team/auth/t/a")).reason, "busy");
  db.prepare("DELETE FROM locks").run();
  // The ref moved between the merge commit and its write: compare-and-set refuses it.
  const moved = await merge("team/auth/t/a", { write: async () => { ok(main, "update-ref", "refs/heads/team/auth/int", b); return (await import("../plugin/agents/server/team-git.mjs")).casRef(main, "refs/heads/team/auth/int", "0".repeat(40), m.commit); } });
  assert.equal(moved.reason, "moved");
  assert.equal(await commitOf(main, "refs/heads/team/auth/int"), b, "the newer value stands");
  assert.equal(await isAncestor(main, a, "refs/heads/team/auth/int"), false);
});

test("testOnCommit: the command runs on that commit in a temporary worktree, scrubbed of member, Herdr and GIT_ variables, then the worktree goes", async t => {
  const { main } = repo(t);
  const commit = ok(main, "rev-parse", "HEAD");
  const saved = { ...process.env };
  t.after(() => { for (const key of ["HERDGATE_TOKEN", "HERDR_SOCKET_PATH", "PI_SESSION_FILE"]) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; } });
  Object.assign(process.env, { HERDGATE_TOKEN: "secret", HERDR_SOCKET_PATH: "/s", PI_SESSION_FILE: "/f" });
  const run = await testOnCommit(main, commit, 'test -f README && cat src/a.txt && env | grep -E "^(HERDGATE|HERDR|PI_SESSION|GIT_)" ; pwd');
  assert.equal(run.exitCode, 0);
  assert.match(run.tail, /^a$/m);
  assert.doesNotMatch(run.tail, /HERDGATE_TOKEN|HERDR_SOCKET|PI_SESSION/);
  const where = run.tail.trim().split("\n").at(-1)!;
  assert.ok(!existsSync(where), "the temporary worktree is gone");
  assert.equal(ok(main, "worktree", "list").split("\n").length, 1);
  const red = await testOnCommit(main, commit, "exit 3");
  assert.equal(red.exitCode, 3);
});

test("testOnCommit: `node` in the test command is the node herdgate runs on, whatever PATH the confirming process had (a systemd service's has no nvm)", async t => {
  const { main } = repo(t);
  const commit = ok(main, "rev-parse", "HEAD");
  const saved = process.env.PATH;
  t.after(() => { process.env.PATH = saved; });
  // A PATH like a user service's: the system directories only, where an older node may sit.
  process.env.PATH = "/usr/bin:/bin";
  const run = await testOnCommit(main, commit, 'node -p process.execPath');
  assert.equal(run.exitCode, 0, run.tail);
  assert.equal(run.tail.trim(), process.execPath);
});

test("testOnCommit names the failing tests however long the output after them is (a gate said only its last lines)", async t => {
  const { main } = repo(t);
  const commit = ok(main, "rev-parse", "HEAD");
  const run = await testOnCommit(main, commit, 'echo "ok 1 - fine"; echo "not ok 2 - the flaky one"; echo "    not ok 1 - a subtest"; i=0; while [ $i -lt 400 ]; do echo "ok $i - later output that pushes the failure out of the tail"; i=$((i+1)); done; exit 1');
  assert.equal(run.exitCode, 1);
  assert.doesNotMatch(run.tail.slice(-1200), /flaky/, "the tail alone has lost it");
  assert.deepEqual(run.failing, ["not ok 2 - the flaky one", "not ok 1 - a subtest"]);
});

test("a team member's destructive git is snapshotted first (pi-inbox tool_call): which commands count", () => {
  for (const command of ["git reset --hard HEAD~1", "git checkout -- .", "git checkout .", "git restore src/a.ts", "git clean -fdx", "git rebase -i main",
    "git stash drop", "git stash pop", "git branch -D old", "git push --force-with-lease", "git push -f origin x", "git commit --amend --no-edit",
    "git switch --discard-changes main", "npm test && git reset --hard", "git -C /x reset --hard"]) assert.equal(destructiveGit(command), true, command);
  for (const command of ["git status", "git log --oneline", "git checkout -b new", "git checkout main", "git switch main", "git push origin x",
    "git stash", "git branch -d merged", "git commit -m 'reset --hard later'".replace("git commit", "echo"), "ls -la", "", null]) assert.equal(destructiveGit(command), false, String(command));
});

// ---- regression: a hook chain that reached itself (git worktree add copies config.worktree) ----

/** `git <args>` that must finish within 10 s: a hook that chains to itself would spin forever. */
function quick(cwd: string, ...args: string[]) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/.test(k)));
  const r = spawnSync("git", [...ID, ...args], { cwd, encoding: "utf8", env, timeout: 10_000 });
  assert.equal(r.error, undefined, `git ${args.join(" ")} did not finish: ${r.error}`);
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
}

test("hooks installed twice, and a Peer worktree made from the Lead's (which copies the Lead's config.worktree): never chained to a herdgate hook directory; git add and commit finish", async t => {
  const { dir, main } = repo(t);
  const state = join(dir, "state");
  const leadHooks = join(state, "git-hooks", "lead"), peerHooks = join(state, "git-hooks", "peer");
  const common = join(main, ".git");
  const marker = join(dir, "orig-ran");
  writeFileSync(join(common, "hooks", "pre-commit"), `#!/bin/sh\necho ran >> ${marker}\n`, { mode: 0o755 });
  const lead = join(dir, "lead");
  ok(main, "worktree", "add", "-q", "-b", "team/auth/work", lead, "main");
  const log = join(state, "team-hooks", "lead", "L.jsonl");
  await installLeadHooks(lead, { hooksDir: leadHooks, log });
  await installLeadHooks(lead, { hooksDir: leadHooks, log }); // a relaunch on the same worktree
  assert.equal(ok(lead, "config", "--worktree", "--get", "herdgate.origHooks"), join(common, "hooks"));
  writeFileSync(join(lead, "l.txt"), "l\n");
  quick(lead, "add", "l.txt");
  quick(lead, "commit", "-qm", "lead");
  assert.equal(readFileSync(marker, "utf8"), "ran\n", "the repository's own pre-commit ran once");
  // A Peer's worktree made from inside the Lead's: git copies the Lead's config.worktree into it.
  const peer = join(dir, "peer");
  ok(lead, "worktree", "add", "-q", "-b", "team/auth/t/t-1", peer, "team/auth/work");
  assert.equal(ok(peer, "config", "--worktree", "--get", "core.hooksPath"), leadHooks, "git 2.43 copies config.worktree (the cause)");
  await installPeerHooks(peer, { branch: "team/auth/t/t-1", hooksDir: peerHooks });
  await installPeerHooks(peer, { branch: "team/auth/t/t-1", hooksDir: peerHooks });
  assert.equal(ok(peer, "config", "--worktree", "--get", "herdgate.origHooks"), join(common, "hooks"), "not the Lead's hook directory");
  assert.equal(g(peer, "config", "--worktree", "--get", "herdgate.leadLog").stdout.trim(), "", "the Lead's keys are dropped");
  writeFileSync(join(peer, "p.txt"), "p\n");
  quick(peer, "add", "p.txt");
  quick(peer, "commit", "-qm", "peer");
  assert.equal(readFileSync(marker, "utf8"), "ran\nran\n");
  assert.ok(!existsSync(log), "a Peer's commit is not the Lead's main move");
  // Even a config pointing a hook directory at itself (written by hand) ends at once.
  ok(peer, "config", "--worktree", "herdgate.origHooks", peerHooks);
  writeFileSync(join(peer, "q.txt"), "q\n");
  quick(peer, "add", "q.txt");
  quick(peer, "commit", "-qm", "peer 2");
  ok(peer, "config", "--worktree", "herdgate.origHooks", leadHooks);
  writeFileSync(join(peer, "r.txt"), "r\n");
  quick(peer, "add", "r.txt");
  quick(peer, "commit", "-qm", "peer 3");
  assert.notEqual(g(peer, "branch", "other").status, 0, "the Peer's own guard still refuses");
});
