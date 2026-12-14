// Đợt 6: tham số `git.*` được kiểm ở biên server; output git được phân tích thành bản ghi đã lọc;
// thiết bị đọc lại đúng dạng đó.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { classify, TUI_READ_METHODS, TUI_WRITE_METHODS } from "../src/lib/protocol/hv.ts";
import {
  GIT_REMOTE_METHODS, GitParamError, isBranchName, isGitMethod, isRepoFile, MAX_DIFF_BYTES, MAX_GIT_REPLY_BYTES, MAX_GIT_TOTAL_DIFF_BYTES, parseGitCall, readDiffRange, readGitBranches, readGitCommits, readGitOutcome,
  readGitPullRequests, readGitRemotes, readGitStatus, readGitText, readGitTextChunk, redactCredentials,
} from "../src/lib/protocol/git.ts";
import { gitMessage, parseBranches, parseLog, parsePullRequests, parseRemotes, parseStashes, parseStatus } from "../adapter/git-parse.ts";

const P = "/home/u/app";
const overTheWire = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

describe("method lists", () => {
  test("git reads ride the tui backend at read scope; anything that changes a repo needs act", () => {
    assert.ok((TUI_READ_METHODS as readonly string[]).includes("git.status"));
    assert.ok((TUI_WRITE_METHODS as readonly string[]).includes("git.push"));
    assert.equal(classify("tui", "git.diff"), "read");
    assert.equal(classify("tui", "git.commit"), "write");
    assert.equal(classify("tui", "git.prCreate"), "write");
    assert.equal(isGitMethod("git.rm"), false);
  });

  // O9-1 (O9-review-core.md §2): the base→candidate comparison is a read of one listed worktree, never a remote method.
  test("git.diffRange rides the tui backend at read scope and never talks to a remote", () => {
    assert.ok((TUI_READ_METHODS as readonly string[]).includes("git.diffRange"));
    assert.equal((TUI_WRITE_METHODS as readonly string[]).includes("git.diffRange"), false);
    assert.equal(classify("tui", "git.diffRange"), "read");
    assert.equal(isGitMethod("git.diffRange"), true);
    assert.equal(GIT_REMOTE_METHODS.has("git.diffRange"), false);
  });
});

describe("parseGitCall", () => {
  test("every call names a worktree path without control characters", () => {
    assert.throws(() => parseGitCall("git.status", {}), GitParamError);
    assert.throws(() => parseGitCall("git.status", { path: "/a\nb" }), GitParamError);
    assert.deepEqual(parseGitCall("git.status", { path: P, extra: 1 }), { method: "git.status", path: P });
  });

  test("files are repo-relative, never flags, magic pathspecs or parent hops", () => {
    for (const bad of ["-rf", ":(top)x", "../etc/passwd", "a/../../b", "/etc/passwd", "C:\\x", "a\0b"]) assert.equal(isRepoFile(bad), false, bad);
    for (const good of ["src/a.ts", "my file.txt", "đặc biệt.md", ".github/x.yml"]) assert.equal(isRepoFile(good), true, good);
    assert.throws(() => parseGitCall("git.stage", { path: P, files: ["--force"] }), GitParamError);
    assert.deepEqual(parseGitCall("git.stage", { path: P, files: "all" }), { method: "git.stage", path: P, files: "all" });
    assert.throws(() => parseGitCall("git.discard", { path: P, files: "all" }), GitParamError, "discard never takes all");
  });

  test("branch names follow git's rules and cannot smuggle options", () => {
    for (const bad of ["-D", "--upload-pack=x", "a..b", "a.lock", "HEAD", "a b", "a//b", "x/", "@{-1}"]) assert.equal(isBranchName(bad), false, bad);
    for (const good of ["main", "feat/x-1", "origin/main", "v1.2"]) assert.equal(isBranchName(good), true, good);
    assert.throws(() => parseGitCall("git.checkout", { path: P, branch: "-f" }), GitParamError);
  });

  test("merge requires two full SHAs and defaults to ff-only", () => {
    const target = "a".repeat(40), source = "b".repeat(40);
    const params = { path: P, branch: "feature", expectedTargetSha: target, expectedSourceSha: source };
    assert.deepEqual(parseGitCall("git.merge", params), { method: "git.merge", ...params, ffOnly: true });
    assert.equal((parseGitCall("git.merge", { ...params, ffOnly: false }) as { ffOnly: boolean }).ffOnly, false);
    for (const key of ["expectedTargetSha", "expectedSourceSha"]) for (const bad of [undefined, "abc", "g".repeat(40)]) {
      assert.throws(() => parseGitCall("git.merge", { ...params, [key]: bad }), GitParamError);
    }
  });

  test("commit needs a message unless it amends; message keeps newlines but drops controls", () => {
    assert.throws(() => parseGitCall("git.commit", { path: P, message: "  " }), GitParamError);
    assert.deepEqual(parseGitCall("git.commit", { path: P, amend: true }), { method: "git.commit", path: P, message: "", amend: true });
    const call = parseGitCall("git.commit", { path: P, message: "fix: x\n\nbody\u0007" }) as { message: string };
    assert.equal(call.message, "fix: x\n\nbody");
  });

  test("log and stash numbers are bounded; show needs a hash; remotes are plain names", () => {
    assert.throws(() => parseGitCall("git.log", { path: P, limit: 5000 }), GitParamError);
    assert.deepEqual(parseGitCall("git.log", { path: P }), { method: "git.log", path: P, limit: 50, skip: 0 });
    assert.throws(() => parseGitCall("git.show", { path: P, commit: "HEAD~1" }), GitParamError);
    assert.throws(() => parseGitCall("git.stashDrop", { path: P, index: -1 }), GitParamError);
    assert.throws(() => parseGitCall("git.push", { path: P, remote: "--mirror" }), GitParamError);
    assert.deepEqual(parseGitCall("git.push", { path: P, remote: "origin", branch: "main", setUpstream: true }),
      { method: "git.push", path: P, remote: "origin", branch: "main", setUpstream: true, forceWithLease: false });
  });

  // O9-1: two commit SHAs (abbreviated or full, lowercase hex) — a branch, a tag, `HEAD~1` or an option is refused at the boundary.
  test("diffRange takes a worktree path and two hex SHAs, nothing else", () => {
    const base = "a".repeat(40), cand = "b".repeat(7);
    assert.deepEqual(parseGitCall("git.diffRange", { path: P, baseSha: base, candidateSha: cand }), { method: "git.diffRange", path: P, baseSha: base, candidateSha: cand });
    for (const key of ["baseSha", "candidateSha"]) for (const bad of [undefined, "", "a", "aaa", "HEAD~1", "main", "v1.0", "--stat", "a b", "g".repeat(40), "A".repeat(40), "a".repeat(65), 42]) {
      assert.throws(() => parseGitCall("git.diffRange", { path: P, baseSha: base, candidateSha: cand, [key]: bad }),
        (error: unknown) => error instanceof GitParamError && error.message === `${key} must be a commit SHA`, `${key}=${String(bad)}`);
    }
    assert.throws(() => parseGitCall("git.diffRange", { baseSha: base, candidateSha: cand }), GitParamError, "a path is required like every other method");
    assert.throws(() => parseGitCall("git.diffRange", { path: "/a\nb", baseSha: base, candidateSha: cand }), GitParamError);
    // Unknown keys are dropped, as everywhere: nothing extra reaches the adapter.
    assert.deepEqual(parseGitCall("git.diffRange", { path: P, baseSha: base, candidateSha: cand, file: "x", stat: true }), { method: "git.diffRange", path: P, baseSha: base, candidateSha: cand });
  });

  test("a PR title is one line; force flags are opt-in by literal true", () => {
    const pr = parseGitCall("git.prCreate", { path: P, title: "Add x\nsecond line", draft: "true" }) as { title: string; draft: boolean };
    assert.equal(pr.title, "Add x");
    assert.equal(pr.draft, false);
    assert.equal((parseGitCall("git.branchDelete", { path: P, name: "x", force: 1 }) as { force: boolean }).force, false);
  });
});

describe("parsers", () => {
  test("porcelain v2 status: branch, ahead/behind, staged/unstaged, rename, conflict, untracked", () => {
    const raw = [
      "# branch.oid 3f2a91c1aaaa", "# branch.head main", "# branch.upstream origin/main", "# branch.ab +2 -1",
      "1 M. N... 100644 100644 100644 aaa bbb src/a.ts",
      "1 .M N... 100644 100644 100644 aaa bbb my file.txt",
      "2 R. N... 100644 100644 100644 aaa bbb R100 new.ts", "old.ts",
      "u UU N... 100644 100644 100644 100644 a b c conflict.ts",
      "? notes.md", "",
    ].join("\0");
    const status = parseStatus(raw, true);
    assert.equal(status.branch, "main");
    assert.equal(status.upstream, "origin/main");
    assert.deepEqual([status.ahead, status.behind, status.merging], [2, 1, true]);
    assert.deepEqual(status.files.map((f) => [f.file, f.staged, f.unstaged, f.from, f.conflicted]), [
      ["src/a.ts", "M", null, null, false],
      ["my file.txt", null, "M", null, false],
      ["new.ts", "R", null, "old.ts", false],
      ["conflict.ts", "U", "U", null, true],
      ["notes.md", null, "?", null, false],
    ]);
  });

  test("a detached HEAD in a fresh repo has no branch and no head", () => {
    const status = parseStatus("# branch.oid (initial)\0# branch.head (detached)\0", false);
    assert.equal(status.branch, null);
    assert.equal(status.head, null);
  });

  test("log, branches, stashes, remotes and PRs come out of their machine formats", () => {
    const log = parseLog("aaaa1111\x1fbbbb2222 cccc3333\x1fAn\x1f1700000000\x1fHEAD -> main, tag: v1\x1fMerge x\x1e\n");
    assert.deepEqual(log[0], { hash: "aaaa1111", parents: ["bbbb2222", "cccc3333"], author: "An", at: 1700000000, subject: "Merge x", refs: ["HEAD -> main", "tag: v1"] });
    const branches = parseBranches([
      "refs/heads/main\x1f*\x1forigin/main\x1fahead 1, behind 2\x1fabc\x1f10\x1fs1\x1e",
      "refs/remotes/origin/HEAD\x1f \x1f\x1f\x1fabc\x1f10\x1fs\x1e",
      "refs/remotes/origin/feat\x1f \x1f\x1f\x1fdef\x1f9\x1fs2\x1e",
    ].join("\n"));
    assert.deepEqual(branches.map((b) => [b.name, b.remote, b.current, b.ahead, b.behind]), [["main", null, true, 1, 2], ["origin/feat", "origin", false, 0, 0]]);
    assert.deepEqual(parseStashes("stash@{0}\x1f5\x1fWIP on main\x1e\nstash@{1}\x1f4\x1fx\x1e"), [{ index: 0, at: 5, message: "WIP on main" }, { index: 1, at: 4, message: "x" }]);
    assert.deepEqual(parseRemotes("origin\thttps://user:tok@github.com/a/b.git (fetch)\norigin\thttps://user:tok@github.com/a/b.git (push)\n"),
      [{ name: "origin", url: "https://github.com/a/b.git" }]);
    const prs = parsePullRequests(JSON.stringify([{ number: 7, title: "T", headRefName: "f", baseRefName: "main", state: "OPEN", isDraft: true, author: { login: "me" }, url: "javascript:alert(1)" }]));
    assert.deepEqual(prs[0], { number: 7, title: "T", branch: "f", base: "main", state: "OPEN", draft: true, author: "me", url: "" });
  });

  test("messages keep the meaningful tail, drop hints and never carry a token", () => {
    const message = gitMessage("", "hint: do x\nTo https://bob:ghp_secret@github.com/a/b\n ! [rejected] main -> main (fetch first)\n");
    assert.doesNotMatch(message, /ghp_secret|hint/);
    assert.match(message, /rejected/);
    assert.equal(redactCredentials("ssh://git@host/x and https://a:b@h/y"), "ssh://host/x and https://h/y");
  });
});

describe("device readers round-trip what the adapter sends", () => {
  test("status, commits, branches, remotes, PRs and text survive the wire", () => {
    const status = parseStatus("# branch.head main\x001 .M N... 1 1 1 a b x.ts\x00? y.md\x00", false);
    assert.deepEqual(readGitStatus(overTheWire(status)), status);
    const commits = parseLog("aaaa1111\x1f\x1fA\x1f1\x1f\x1fs\x1e");
    assert.deepEqual(readGitCommits(overTheWire({ commits })), commits);
    const branches = parseBranches("refs/heads/main\x1f*\x1f\x1f\x1fabc\x1f1\x1fs\x1e");
    assert.deepEqual(readGitBranches(overTheWire({ branches })), branches);
    assert.deepEqual(readGitRemotes({ remotes: [{ name: "o", url: "https://x:y@h/r" }] }), [{ name: "o", url: "https://h/r" }]);
    assert.equal(readGitPullRequests({ prs: [{ number: 1, url: "http://insecure" }] })[0]!.url, "");
    assert.deepEqual(readGitText({ text: "+\ta\u0007" }), { text: "+\ta", truncated: false });
    assert.equal(readGitOutcome({ message: "ok" }).message, "ok");
  });

  test("junk is dropped, not trusted", () => {
    assert.deepEqual(readGitStatus({ files: [null, { file: 3 }, { file: "a", staged: "Z" }] }).files, [{ file: "a", from: null, staged: null, unstaged: null, conflicted: false }]);
    assert.deepEqual(readGitCommits({ commits: [{ hash: "not-a-hash" }] }), []);
  });

  // O9-1: the device reader of `git.diffRange` — the two SHAs are the RESOLVED ones the UI compares with its pinned pair.
  test("readDiffRange keeps two full same-size SHAs, filters the patch like a diff and caps it", () => {
    const base = "a".repeat(40), cand = "b".repeat(40);
    const wire = overTheWire({ baseSha: base, candidateSha: cand, text: "diff --git a/x b/x\n+++\u0007 b/x\n+\tadded\r\n", truncated: false });
    // Tab stays (it is the patch's own spacing); BEL and CR go, as in every diff.
    assert.deepEqual(readDiffRange(wire), { baseSha: base, candidateSha: cand, text: "diff --git a/x b/x\n+++ b/x\n+\tadded\n", truncated: false });
    // SHA-256 repositories answer 64 hex; both sides must be the same size.
    assert.deepEqual(readDiffRange({ baseSha: "c".repeat(64), candidateSha: "d".repeat(64), text: "", truncated: true }), { baseSha: "c".repeat(64), candidateSha: "d".repeat(64), text: "", truncated: true });
    assert.deepEqual(readDiffRange(overTheWire({ baseSha: base, candidateSha: base, text: "", truncated: false })), { baseSha: base, candidateSha: base, text: "", truncated: false }, "the same commit twice is an empty patch, not a truncated one");
  });

  test("readDiffRange refuses anything but two full same-size SHAs: no abbreviated, mixed, uppercase or junk answer is drawn", () => {
    const base = "a".repeat(40), cand = "b".repeat(40);
    for (const bad of [
      {}, null, "text", [],
      { baseSha: base, candidateSha: cand },
      { text: "+x", truncated: false },
      { baseSha: "aaaaaaa", candidateSha: cand, text: "+x", truncated: false },
      { baseSha: "aaaaaaa", candidateSha: "bbbbbbb", text: "+x", truncated: false },
      { baseSha: base, candidateSha: cand.slice(0, 39), text: "+x", truncated: false },
      { baseSha: base, candidateSha: "b".repeat(64), text: "+x", truncated: false },
      { baseSha: base.toUpperCase(), candidateSha: cand, text: "+x", truncated: false },
      { baseSha: `${base}\n`, candidateSha: cand, text: "+x", truncated: false },
      { baseSha: 42, candidateSha: cand, text: "+x", truncated: false },
    ]) assert.equal(readDiffRange(bad), null, JSON.stringify(bad));
  });

  test("readDiffRange drops control characters (tabs stay) and never hands the UI more than MAX_DIFF_BYTES", () => {
    const base = "a".repeat(40), cand = "b".repeat(40);
    const clean = readDiffRange({ baseSha: base, candidateSha: cand, text: "+\ta\u0007\u001b[31m", truncated: false });
    assert.deepEqual(clean, { baseSha: base, candidateSha: cand, text: "+\ta[31m", truncated: false });
    const huge = readDiffRange({ baseSha: base, candidateSha: cand, text: "x".repeat(MAX_DIFF_BYTES + 500), truncated: false });
    assert.equal(huge?.text.length, MAX_DIFF_BYTES);
    assert.equal(huge?.truncated, true, "a patch the reader had to cut is said to be cut");
    assert.equal(readDiffRange({ baseSha: base, candidateSha: cand, text: 7, truncated: "yes" }), null, "text must be a string");
  });

  test("chunked git.show / git.diff params and readGitTextChunk reader", () => {
    assert.deepEqual(parseGitCall("git.show", { path: P, commit: "deadbeef" }), { method: "git.show", path: P, commit: "deadbeef" });
    assert.deepEqual(parseGitCall("git.show", { path: P, commit: "deadbeef", offset: 163840, maxBytes: 100_000 }), { method: "git.show", path: P, commit: "deadbeef", offset: 163840, maxBytes: 100_000 });
    assert.deepEqual(parseGitCall("git.diff", { path: P, file: "a.ts", staged: true, offset: 4096 }), { method: "git.diff", path: P, file: "a.ts", staged: true, offset: 4096 });
    for (const bad of [-1, 1.5, MAX_GIT_TOTAL_DIFF_BYTES + 1, "0"]) {
      assert.throws(() => parseGitCall("git.show", { path: P, commit: "deadbeef", offset: bad }), GitParamError);
    }
    for (const bad of [0, -5, MAX_GIT_REPLY_BYTES + 1, "100"]) {
      assert.throws(() => parseGitCall("git.diff", { path: P, maxBytes: bad }), GitParamError);
    }
    assert.deepEqual(readGitTextChunk({ text: "+hi\n", truncated: true, nextOffset: 1000, totalBytes: 3000 }), {
      text: "+hi\n", truncated: true, nextOffset: 1000, totalBytes: 3000,
    });
    // Old adapters omit nextOffset/totalBytes; invalid values are dropped.
    assert.deepEqual(readGitTextChunk({ text: "+hi\n", truncated: false }), {
      text: "+hi\n", truncated: false, nextOffset: null, totalBytes: null,
    });
    assert.deepEqual(readGitTextChunk({ text: "+hi\n", truncated: false, nextOffset: 0, totalBytes: -1 }), {
      text: "+hi\n", truncated: false, nextOffset: null, totalBytes: null,
    });
  });
});
