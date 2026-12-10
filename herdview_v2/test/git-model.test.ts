// Đợt 6: model thuần của màn Git.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  addedLines, ageOf, branchProblem, changeGroups, commitProblem, diffStat, isGitUnavailable, knownGitError, parseChangeId, pickRepo, repoForCwd, repoGroups,
  splitBranches, splitPath, type RepoRef,
} from "../src/lib/client/git.ts";
import { isBranchName, type GitBranch, type GitStatus } from "../src/lib/protocol/git.ts";

const tree = (path: string, repoKey: string, isLinked = false): RepoRef => ({ path, label: path.split("/").at(-1)!, branch: null, repoKey, repoName: repoKey, isLinked });
const branch = (name: string, extra: Partial<GitBranch> = {}): GitBranch =>
  ({ name, remote: null, current: false, upstream: null, ahead: 0, behind: 0, head: "abc", at: 0, subject: "", ...extra });

describe("repos", () => {
  test("worktrees group by repo, main checkout first; a stale pick falls back", () => {
    const trees = [tree("/r/zeta-feat", "zeta", true), tree("/r/alpha", "alpha"), tree("/r/zeta", "zeta")];
    assert.deepEqual(repoGroups(trees).map((g) => [g.repoName, g.trees.map((t) => t.path)]), [["alpha", ["/r/alpha"]], ["zeta", ["/r/zeta", "/r/zeta-feat"]]]);
    assert.equal(pickRepo(trees, "/r/zeta-feat"), "/r/zeta-feat");
    assert.equal(pickRepo(trees, "/gone"), "/r/alpha");
    assert.equal(pickRepo([], "/gone"), null);
  });

  test("a pane's folder maps to the deepest worktree that holds it", () => {
    const trees = [tree("/r/app", "app"), tree("/r/app/.worktrees/feat", "app", true), tree("/r/application", "other")];
    assert.equal(repoForCwd(trees, "/r/app"), "/r/app");
    assert.equal(repoForCwd(trees, "/r/app/src/lib/"), "/r/app");
    assert.equal(repoForCwd(trees, "/r/app/.worktrees/feat/src"), "/r/app/.worktrees/feat");
    // Tiền tố chuỗi không phải là thư mục cha: /r/application không nằm trong /r/app.
    assert.equal(repoForCwd(trees, "/r/application/x"), "/r/application");
    assert.equal(repoForCwd(trees, "/tmp"), null);
    assert.equal(repoForCwd(trees, ""), null);
  });

  test("Windows folders match whatever the slash or drive-letter case", () => {
    const win = String.raw`C:\work\app`;
    const trees = [tree(win, "app")];
    assert.equal(repoForCwd(trees, "c:/work/app/src"), win);
    assert.equal(repoForCwd(trees, win), win);
    assert.equal(repoForCwd(trees, String.raw`C:\work\apple`), null);
  });
});

describe("changes", () => {
  const status: GitStatus = {
    branch: "main", head: null, upstream: null, ahead: 0, behind: 0, merging: true, truncated: false,
    files: [
      { file: "src/a.ts", from: null, staged: "M", unstaged: "M", conflicted: false },
      { file: "new.md", from: null, staged: null, unstaged: "?", conflicted: false },
      { file: "c.ts", from: null, staged: "U", unstaged: "U", conflicted: true },
    ],
  };

  test("conflicts lead, a half-staged file shows on both sides, empty groups vanish", () => {
    assert.deepEqual(changeGroups(status).map((g) => [g.side, g.rows.map((r) => `${r.id}=${r.code}`)]), [
      ["conflict", ["conflict:c.ts=U"]],
      ["staged", ["staged:src/a.ts=M"]],
      ["work", ["work:src/a.ts=M", "work:new.md=?"]],
    ]);
    assert.deepEqual(changeGroups({ ...status, files: [] }), []);
  });

  test("row ids round-trip, even with a colon in the name", () => {
    assert.deepEqual(parseChangeId("work:a:b.ts"), { side: "work", file: "a:b.ts" });
    assert.equal(parseChangeId("repo:x"), null);
    assert.deepEqual(splitPath("src/lib/a.ts"), { name: "a.ts", dir: "src/lib" });
    assert.deepEqual(splitPath("a.ts"), { name: "a.ts", dir: "" });
  });

  test("added lines are marked for the code block, file headers are not", () => {
    assert.deepEqual(addedLines("--- a/x\n+++ b/x\n@@\n-old\n+new\n ctx\n+more\n"), [5, 7]);
  });
});

describe("forms", () => {
  test("a commit needs words unless it amends", () => {
    assert.equal(commitProblem("  ", false), "empty");
    assert.equal(commitProblem("", true), null);
    assert.equal(commitProblem("x".repeat(20_000), false), "tooLong");
    assert.equal(commitProblem("fix: x", false), null);
  });

  test("a new branch name is checked like the adapter does, and must be new", () => {
    const list = [branch("main"), branch("origin/feat", { remote: "origin" })];
    assert.equal(branchProblem(" ", list, isBranchName), "empty");
    assert.equal(branchProblem("-x", list, isBranchName), "invalid");
    assert.equal(branchProblem("main", list, isBranchName), "exists");
    assert.equal(branchProblem("origin/feat", list, isBranchName), null, "a remote branch of the same name is fine");
  });
});

describe("branches and errors", () => {
  test("local first with the current branch on top, then remotes, newest first", () => {
    const { local, remote } = splitBranches([branch("old", { at: 1 }), branch("main", { current: true, at: 0 }), branch("new", { at: 9 }), branch("origin/x", { remote: "origin" })]);
    assert.deepEqual(local.map((b) => b.name), ["main", "new", "old"]);
    assert.deepEqual(remote.map((b) => b.name), ["origin/x"]);
  });

  test("unavailable vs known vs raw errors", () => {
    assert.equal(isGitUnavailable("no_socket"), true);
    assert.equal(isGitUnavailable("git_failed"), false);
    assert.equal(knownGitError("git_timeout"), "git_timeout");
    assert.equal(knownGitError("git_failed"), null);
  });

  test("ages pick the largest fitting unit", () => {
    const now = 1_000_000 * 1000;
    assert.deepEqual(ageOf(1_000_000 - 30, now), { unit: "now", n: 0 });
    assert.deepEqual(ageOf(1_000_000 - 7200, now), { unit: "h", n: 2 });
    assert.deepEqual(ageOf(1_000_000 - 3 * 86_400, now), { unit: "d", n: 3 });
    assert.deepEqual(ageOf(0, now), { unit: "now", n: 0 });
  });
});

describe("diff stat (10/12/2026 rebuild: Git › Changes head line)", () => {
  const patch = (lines: string[]) => lines.join("\n");

  test("counts body lines only: file headers, hunk headers and the no-newline note are not lines", () => {
    const diff = patch([
      "diff --git a/x.ts b/x.ts", "index 111..222 100644", "--- a/x.ts", "+++ b/x.ts", "@@ -1,4 +1,6 @@",
      " context", "+added one", "+added two", "-removed one", "+added three", "\\ No newline at end of file", " context two",
    ]);
    assert.deepEqual(diffStat(diff), { added: 3, removed: 1 });
  });

  test("a deleted file's own header is not a removal", () => {
    const diff = patch(["diff --git a/gone b/gone", "deleted file mode 100644", "--- a/gone", "+++ /dev/null", "@@ -1,2 +0,0 @@", "-a", "-b"]);
    assert.deepEqual(diffStat(diff), { added: 0, removed: 2 });
  });

  test("empty, CRLF and trailing newline all read the same", () => {
    assert.deepEqual(diffStat(""), { added: 0, removed: 0 });
    assert.deepEqual(diffStat(patch(["+++ b/x", "+a", "-b", ""])), { added: 1, removed: 1 });
    assert.deepEqual(diffStat(["+++ b/x", "+a", "-b"].join("\r\n")), { added: 1, removed: 1 });
  });

  test("the counted lines agree with the lines CodeBlock is told to highlight", () => {
    const diff = patch(["diff --git a/x b/x", "--- a/x", "+++ b/x", "@@ -1,2 +1,2 @@", " keep", "+new", "-old"]);
    assert.equal(addedLines(diff).length, diffStat(diff).added);
  });
});
