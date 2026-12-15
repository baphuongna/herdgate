// Snapshots of a member's checkout (plugin/agents/server/snapshot.mjs; herdgate-teams 02 §7.2, T15):
// the working tree as a commit under refs/herdgate/snap/<member>/<seq>, built in a temporary index
// copied from the real one. Taking one never changes HEAD, the index, a branch or a file.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, existsSync, ftruncateSync, mkdirSync, mkdtempSync, openSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { listSnapshots, MAX_SNAP_FILE_BYTES, restoreSnapshot, takeSnapshot } from "../plugin/agents/server/snapshot.mjs";

const MEMBER = "0f6d3f4e-6b1e-4a7e-9d5e-2f1f6f8e9a1b";

function repo(t: TestContext) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "hg-snap-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_"))), GIT_CONFIG_GLOBAL: join(dir, "no-config"), GIT_CONFIG_NOSYSTEM: "1" };
  const git = (...args: string[]) => {
    const r = spawnSync("git", ["-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid", ...args], { cwd: dir, env, encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  git("init", "-q", "--initial-branch=main", "--template=");
  writeFileSync(join(dir, "README.md"), "tracked\n");
  writeFileSync(join(dir, "staged.txt"), "one\n");
  git("add", ".");
  git("commit", "-qm", "base");
  return { dir, git };
}

/** Everything a snapshot must leave alone: HEAD, the index (its bytes), every branch, the status. */
function untouched(r: ReturnType<typeof repo>) {
  return { head: r.git("rev-parse", "HEAD"), branches: r.git("for-each-ref", "refs/heads", "refs/tags"),
    index: createHash("sha256").update(readFileSync(join(r.dir, ".git", "index"))).digest("hex"), status: r.git("status", "--porcelain", "--untracked-files=all") };
}

test("a snapshot holds tracked edits, staged edits and new files; it leaves out large untracked files and secrets, and changes nothing", async t => {
  const r = repo(t);
  writeFileSync(join(r.dir, "README.md"), "tracked\nedited, not staged\n");
  writeFileSync(join(r.dir, "staged.txt"), "two\n");
  r.git("add", "staged.txt");
  mkdirSync(join(r.dir, "notes"));
  writeFileSync(join(r.dir, "notes", "new.md"), "untracked note\n");
  writeFileSync(join(r.dir, ".env.local"), "TOKEN=fixture\n");
  writeFileSync(join(r.dir, "deploy.pem"), "-----BEGIN-----\n");
  const big = openSync(join(r.dir, "big.bin"), "w");
  ftruncateSync(big, MAX_SNAP_FILE_BYTES + 1);
  closeSync(big);
  const before = untouched(r);

  const snap = await takeSnapshot(r.dir, MEMBER, { reason: "turn end" });
  assert.deepEqual(untouched(r), before, "HEAD, index, branches and status are as they were");
  assert.equal(snap.ref, `refs/herdgate/snap/${MEMBER}/1`);
  assert.equal(snap.reused, false);
  assert.equal(r.git("rev-parse", snap.ref).trim(), snap.commit);
  assert.equal(r.git("rev-parse", `${snap.commit}^`).trim(), before.head.trim(), "the snapshot hangs off HEAD");
  assert.equal(r.git("show", `${snap.commit}:README.md`), "tracked\nedited, not staged\n");
  assert.equal(r.git("show", `${snap.commit}:staged.txt`), "two\n");
  assert.equal(r.git("show", `${snap.commit}:notes/new.md`), "untracked note\n");
  const files = r.git("ls-tree", "-r", "--name-only", snap.commit).trim().split("\n").sort();
  assert.deepEqual(files, ["README.md", "notes/new.md", "staged.txt"], "no secret, no file over 50 MB");
  assert.deepEqual(snap.skipped.map(s => [s.path, s.why]).sort(), [[".env.local", "secret"], ["big.bin", "large"], ["deploy.pem", "secret"]]);
  const [listed] = await listSnapshots(r.dir, MEMBER);
  assert.deepEqual([listed!.seq, listed!.commit, listed!.reason], [1, snap.commit, "turn end"]);
  assert.deepEqual(listed!.skipped.map(s => s.path).sort(), [".env.local", "big.bin", "deploy.pem"], "the snapshot itself names what it left out");
  assert.ok(Math.abs(listed!.at - Date.now()) < 60_000);
});

test("the same state again reuses the latest snapshot; a change makes the next one; refs outlive the checkout's files", async t => {
  const r = repo(t);
  writeFileSync(join(r.dir, "README.md"), "first edit\n");
  const one = await takeSnapshot(r.dir, MEMBER);
  const again = await takeSnapshot(r.dir, MEMBER);
  assert.equal(again.reused, true);
  assert.equal(again.commit, one.commit);
  writeFileSync(join(r.dir, "README.md"), "second edit\n");
  const two = await takeSnapshot(r.dir, MEMBER);
  assert.deepEqual([two.seq, two.reused], [2, false]);
  assert.deepEqual((await listSnapshots(r.dir, MEMBER)).map(s => s.seq), [1, 2]);
  assert.deepEqual(await listSnapshots(r.dir, "another-member"), [], "snapshots are per member");
  // A destructive git command loses nothing the snapshot holds.
  r.git("reset", "-q", "--hard");
  assert.equal(r.git("show", `${two.ref}:README.md`), "second edit\n");
});

test("restore puts a snapshot's files back as uncommitted changes, after snapshotting what it replaces", async t => {
  const r = repo(t);
  writeFileSync(join(r.dir, "README.md"), "the work\n");
  writeFileSync(join(r.dir, "added.txt"), "a new file\n");
  const snap = await takeSnapshot(r.dir, MEMBER);
  r.git("reset", "-q", "--hard");
  rmSync(join(r.dir, "added.txt"));
  writeFileSync(join(r.dir, "staged.txt"), "changed after\n");
  const head = r.git("rev-parse", "HEAD");
  const restored = await restoreSnapshot(r.dir, MEMBER, snap.seq);
  assert.equal(readFileSync(join(r.dir, "README.md"), "utf8"), "the work\n");
  assert.equal(readFileSync(join(r.dir, "added.txt"), "utf8"), "a new file\n", "a file the index never had comes back too");
  assert.equal(readFileSync(join(r.dir, "staged.txt"), "utf8"), "one\n");
  assert.equal(r.git("rev-parse", "HEAD"), head, "HEAD did not move");
  assert.equal(r.git("diff", "--cached", "--name-only"), "", "nothing is staged");
  assert.equal(restored.saved.seq, 2, "the state it replaced was snapshotted first");
  assert.equal(r.git("show", `${restored.saved.ref}:staged.txt`), "changed after\n");
  await assert.rejects(restoreSnapshot(r.dir, MEMBER, 9), /No snapshot #9/);
});

test("a directory outside any repository has no snapshot, and says so", async t => {
  const dir = mkdtempSync(join(tmpdir(), "hg-snap-plain-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  await assert.rejects(takeSnapshot(dir, MEMBER), /not a Git checkout/);
  assert.ok(!existsSync(join(dir, ".git")));
});
