// `inWorkTree` is the one question the prompt and a refused --worktree ask Git: can it describe this
// directory? The answer is read from Git's exit and nothing else, so it holds for a repository without
// a commit, for a directory outside every repository, and for a machine without Git.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { controller } from "../plugin/agents/server/control.mjs";
import { databasePath, Store } from "../plugin/agents/server/state.mjs";
import { cacheDir, inWorkTree, trimCache } from "../plugin/agents/server/worktree.mjs";

const git = (cwd: string, ...args: string[]) => execFileSync("git", ["-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid", ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

test("inWorkTree is true in a repository with or without a commit, false outside every repository and where Git is not installed", async t => {
  const dir = mkdtempSync(join(tmpdir(), "hg-inworktree-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const missing = join(dir, "outside"), bare = join(dir, "repo");
  assert.equal(await inWorkTree(missing), false, "a directory that does not exist is outside every repository");
  git(dir, "init", "-q", "--initial-branch=main", "--template=", bare);
  assert.equal(await inWorkTree(bare), true, "a repository without a commit is still inside a work tree");
  writeFileSync(join(bare, "README.md"), "tracked");
  git(bare, "add", "README.md");
  git(bare, "commit", "-qm", "base");
  assert.equal(await inWorkTree(bare), true);
  const nested = join(bare, "a", "b");
  mkdirSync(nested, { recursive: true });
  assert.equal(await inWorkTree(nested), true, "a subdirectory of a repository is inside its work tree");
  const path = process.env.PATH;
  process.env.PATH = "";
  t.after(() => { process.env.PATH = path; });
  assert.equal(await inWorkTree(bare), false, "no Git on PATH reads as a directory Git does not describe, never as a throw");
});


test("trimCache keeps the worktree cache under gc.cache_gb by removing the least recently written branch cache; a dry run only reports, and a cap of 0 is off", t => {
  const state = mkdtempSync(join(tmpdir(), "herdgate-trim-"));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  const DAY = 86_400_000;
  const cache = (branch: string, sizes: number[], ageMs: number) => {
    const dir = cacheDir(state, "/repo", branch);
    mkdirSync(dir, { recursive: true });
    sizes.forEach((size, i) => { const file = join(dir, `f${i}`); writeFileSync(file, Buffer.alloc(size)); const at = new Date(Date.now() - ageMs); utimesSync(file, at, at); });
    return dir;
  };
  const stale = cache("team/old", [600, 300], 2 * DAY), middle = cache("team/middle", [400], DAY), fresh = cache("team/fresh", [200], 0);
  const cap = { maxBytes: 1_000 };
  assert.deepEqual(trimCache(state, { ...cap, dryRun: true }).map(i => [i.path, i.action, i.bytes]), [[stale, "would delete", 900]]);
  assert.ok(existsSync(stale), "a dry run removes nothing");
  assert.deepEqual(trimCache(state, cap).map(i => i.path), [stale]);
  assert.equal(existsSync(stale), false);
  assert.ok(existsSync(middle) && existsSync(fresh));
  assert.deepEqual(trimCache(state, cap), [], "under the cap, nothing goes");
  assert.deepEqual(trimCache(state, { maxBytes: 0 }), [], "no cap, nothing goes");
  assert.ok(existsSync(middle) && existsSync(fresh));
});

for (const dirty of [false, true]) test(`overlapping orphan sweeps agree on a ${dirty ? "dirty" : "clean"} Committee checkout`, async t => {
  const state = mkdtempSync(join(tmpdir(), "hg-orphan-"));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  const repo = join(state, "repo"), path = join(state, "review");
  git(state, "init", "-q", "--initial-branch=main", "--template=", repo);
  writeFileSync(join(repo, "README.md"), "tracked");
  git(repo, "add", "README.md");
  git(repo, "commit", "-qm", "base");
  git(repo, "worktree", "add", "-b", "review", path);
  if (dirty) writeFileSync(join(path, "draft"), "unsaved");

  // Independent pane events use separate connections and can each claim a different worker.
  const stores = [new Store(databasePath(state)), new Store(databasePath(state))];
  t.after(() => stores.forEach(store => store.close()));
  const workflowId = randomUUID();
  const workers = ["rca", "critic"].map(role => ({ id: randomUUID(), workflowId, role, mode: "committee", status: "gone",
    createdAt: 1, workspaceId: "review", cwd: path, worktree: { path, branch: "review", repoCwd: repo } }));
  stores[0].add(workers);
  const herdr = { snapshot: async () => ({ panes: [], workspaces: [], agents: [] }) };
  await Promise.all(stores.map(store => controller(herdr as never, store, { state, config: join(state, "config") }, {}).reconcile({ pane_id: "other" })));
  for (const worker of workers) {
    const wt = stores[0].get(worker.id).worker.worktree;
    assert.equal(wt.state, dirty ? "kept" : "removed", wt.reason);
    if (dirty) assert.ok(existsSync(wt.untracked));
  }
  assert.equal(existsSync(join(path, "README.md")), dirty);
  if (dirty) assert.ok(existsSync(join(path, "draft")));
});
