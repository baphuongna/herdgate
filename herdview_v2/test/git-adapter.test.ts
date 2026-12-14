// Đợt 6: adapter git chỉ chạy trong worktree Herdr liệt kê, dựng argv an toàn và trả lỗi có code.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { describe, test } from "node:test";
import { createGit } from "../adapter/git.ts";
import { HerdviewCore } from "../adapter/core.ts";
import type { RunOptions, RunResult, Runner } from "../adapter/git-run.ts";
import { gitArgv, gitEnv, trimIncompleteUtf8 } from "../adapter/git-run.ts";
import { TuiBackend } from "../adapter/tui-backend.ts";
import { AdapterError } from "../adapter/types.ts";
import { gitReadTextBatch, knownGitError } from "../src/lib/client/git.ts";
import { encode, MAX_FRAME_BYTES } from "../src/lib/protocol/envelope.ts";
import { MAX_DIFF_BYTES, type GitDiffRange, type GitTextChunk } from "../src/lib/protocol/git.ts";
import { frame, HV } from "../src/lib/protocol/hv.ts";
import { FAST_PACE, FakeDevice, rpcResultOf, until } from "./helpers.ts";

const MAIN = resolve("/repo/app");
const LINKED = resolve("/repo/app-feat");
const OTHER = resolve("/elsewhere/lib");
const WORKTREES = [
  { path: MAIN, repo_key: "app", is_linked_worktree: false },
  { path: LINKED, repo_key: "app", is_linked_worktree: true },
  { path: OTHER, repo_key: "lib", is_linked_worktree: true },
];

interface Seen { bin: string; args: readonly string[]; options: RunOptions }

/** Runner giả: ghi lại mọi lệnh, trả kết quả theo hàm `reply` (mặc định thành công, rỗng). */
function harness(reply: (seen: Seen) => Partial<RunResult> = () => ({})) {
  const calls: Seen[] = [];
  let lists = 0;
  let clock = 0;
  const run: Runner = async (bin, args, options) => {
    const seen = { bin, args, options };
    calls.push(seen);
    return { stdout: "", stderr: "", code: 0, truncated: false, ...reply(seen) };
  };
  const git = createGit({
    listWorktrees: async () => { lists += 1; return { worktrees: WORKTREES }; },
    run,
    now: () => clock,
  });
  return { git, calls, lists: () => lists, tick: (ms: number) => { clock += ms; } };
}

const rejectsWith = (promise: Promise<unknown>, code: string) =>
  assert.rejects(promise, (error: unknown) => error instanceof AdapterError && error.code === code);
const failedWith = (promise: Promise<unknown>, pattern: RegExp) =>
  assert.rejects(promise, (error: unknown) => error instanceof AdapterError && error.code === "git_failed" && pattern.test(error.message));

describe("authorization", () => {
  test("a path Herdr does not list is refused before git runs", async () => {
    const { git, calls } = harness();
    await rejectsWith(git.call("git.status", { path: resolve("/tmp/evil") }), "git_forbidden");
    assert.equal(calls.length, 0);
  });

  test("bad params become invalid_params, not a git run", async () => {
    const { git, calls } = harness();
    await rejectsWith(git.call("git.checkout", { path: MAIN, branch: "--orphan" }), "invalid_params");
    assert.equal(calls.length, 0);
  });

  test("the worktree list is cached for a few seconds", async () => {
    const { git, lists, tick } = harness();
    await git.call("git.remotes", { path: MAIN });
    await git.call("git.remotes", { path: MAIN });
    assert.equal(lists(), 1);
    tick(5_000);
    await git.call("git.remotes", { path: MAIN });
    assert.equal(lists(), 2);
  });

  test("Herdr without worktree.list means git is unavailable", async () => {
    const git = createGit({ listWorktrees: async () => { throw new AdapterError("unknown_method", "x"); }, run: async () => ({ stdout: "", stderr: "", code: 0, truncated: false }) });
    await rejectsWith(git.call("git.status", { path: MAIN }), "git_unavailable");
  });
});

describe("argv per method", () => {
  test("reads run as reads in the listed folder", async () => {
    const { git, calls } = harness(({ args }) => (args[0] === "status" ? { stdout: "# branch.head main\0" } : { code: 1 }));
    const status = await git.call("git.status", { path: MAIN }) as { branch: string; merging: boolean };
    assert.equal(status.branch, "main");
    assert.equal(status.merging, false);
    assert.ok(calls.every((c) => c.options.read && c.options.cwd === MAIN));
  });

  test("files always come after --", async () => {
    const { git, calls } = harness();
    await git.call("git.stage", { path: MAIN, files: ["a.ts", "b c.ts"] });
    await git.call("git.unstage", { path: MAIN, files: "all" });
    assert.deepEqual(calls.map((c) => c.args), [["add", "--all", "--", "a.ts", "b c.ts"], ["reset", "-q"]]);
    assert.equal(calls[0]!.options.read, false);
  });

  test("an untracked file diffs against /dev/null", async () => {
    const { git, calls } = harness(({ args }) => {
      if (args[0] === "ls-files") return { stdout: "new.md\n" };
      if (args.includes("--no-index")) return { stdout: "+hello\n", code: 1 };
      return {};
    });
    assert.deepEqual(await git.call("git.diff", { path: MAIN, file: "new.md" }), { text: "+hello\n", truncated: false });
    assert.deepEqual(calls.at(-1)!.args.slice(-3), ["--", "/dev/null", "new.md"]);
  });

  test("discard cleans untracked files and restores tracked ones", async () => {
    const { git, calls } = harness(({ args }) => (args[0] === "ls-files" ? { stdout: "new.md\0" } : {}));
    await git.call("git.discard", { path: MAIN, files: ["new.md", "src/a.ts"] });
    assert.deepEqual(calls.slice(1).map((c) => c.args), [["clean", "-f", "-q", "--", "new.md"], ["restore", "--worktree", "--", "src/a.ts"]]);
  });

  test("the commit message goes through stdin, never argv", async () => {
    const { git, calls } = harness(() => ({ stdout: "[main abc] fix: x\n" }));
    const result = await git.call("git.commit", { path: MAIN, message: "fix: x\n\n--author=evil" });
    assert.deepEqual(calls[0]!.args, ["commit", "-F", "-"]);
    assert.equal(calls[0]!.options.input, "fix: x\n\n--author=evil");
    assert.deepEqual(result, { ok: true, message: "[main abc] fix: x" });
  });

  test("push and pull default to origin when a branch is named; remotes get the long timeout", async () => {
    const { git, calls } = harness();
    await git.call("git.push", { path: MAIN, branch: "feat", setUpstream: true });
    await git.call("git.pull", { path: MAIN });
    assert.deepEqual(calls.map((c) => c.args), [["push", "--set-upstream", "origin", "feat"], ["pull", "--ff-only"]]);
    assert.ok(calls.every((c) => c.options.timeoutMs === 120_000));
  });

  test("a PR is created with gh and the body on stdin", async () => {
    const { git, calls } = harness();
    await git.call("git.prCreate", { path: MAIN, title: "Add x", body: "Why", base: "main", draft: true });
    assert.equal(calls[0]!.bin, "gh");
    assert.deepEqual(calls[0]!.args, ["pr", "create", "--title", "Add x", "--body-file", "-", "--base", "main", "--draft"]);
    assert.equal(calls[0]!.options.input, "Why");
  });

  test("stash numbers become stash@{n}", async () => {
    const { git, calls } = harness();
    await git.call("git.stashPop", { path: MAIN, index: 2 });
    assert.deepEqual(calls[0]!.args, ["stash", "pop", "stash@{2}"]);
  });

  test("an empty repo has an empty history, not an error", async () => {
    const { git } = harness(() => ({ code: 128, stderr: "fatal: your current branch 'main' does not have any commits yet" }));
    assert.deepEqual(await git.call("git.log", { path: MAIN }), { commits: [] });
  });
});

describe("worktree removal", () => {
  test("only a linked worktree of the same repo can go, and the list is re-read after", async () => {
    const { git, calls, lists } = harness();
    await rejectsWith(git.call("git.worktreeRemove", { path: LINKED, target: MAIN }), "git_forbidden");
    await rejectsWith(git.call("git.worktreeRemove", { path: MAIN, target: OTHER }), "git_forbidden");
    await rejectsWith(git.call("git.worktreeRemove", { path: LINKED, target: LINKED }), "git_forbidden");
    assert.equal(calls.length, 0);
    await git.call("git.worktreeRemove", { path: MAIN, target: LINKED });
    assert.deepEqual(calls[0]!.args, ["worktree", "remove", LINKED]);
    await git.call("git.remotes", { path: MAIN });
    assert.equal(lists(), 2);
  });
});

describe("failures", () => {
  test("a nonzero exit is git_failed with git's own words, credentials removed", async () => {
    const { git } = harness(() => ({ code: 1, stderr: "To https://u:tok@github.com/a/b\n ! [rejected] main -> main (fetch first)\nhint: pull first\n" }));
    await assert.rejects(git.call("git.push", { path: MAIN }), (error: unknown) =>
      error instanceof AdapterError && error.code === "git_failed" && /rejected/.test(error.message) && !/tok|hint/.test(error.message));
  });
});

describe("diff range (O9-1 DiffProof)", () => {
  const BASE = "a".repeat(40), CAND = "b".repeat(40);
  const both = (stdout: string) => harness(({ args }) => (args[0] === "rev-parse" ? { stdout } : { stdout: "diff --git a/x b/x\n+added\n" }));

  test("resolves both SHAs in ONE rev-parse, then ONE diff between the full SHAs, capped like git.show", async () => {
    const { git, calls } = both(`${BASE}\n${CAND}\n`);
    const result = await git.call("git.diffRange", { path: MAIN, baseSha: "aaaaaaa", candidateSha: "bbbbbbb" }) as GitDiffRange;
    assert.deepEqual(result, { baseSha: BASE, candidateSha: CAND, text: "diff --git a/x b/x\n+added\n", truncated: false }, "the answer echoes the RESOLVED SHAs");
    assert.deepEqual(calls.map((c) => c.args), [
      ["rev-parse", "aaaaaaa^{commit}", "bbbbbbb^{commit}"],
      ["diff", "--no-ext-diff", "--no-textconv", "--no-color", "--find-renames", BASE, CAND, "--"],
    ]);
    assert.ok(calls.every((c) => c.options.read && c.options.cwd === MAIN && c.bin === "git"), "two reads, in the listed worktree, with the read config");
    assert.ok(calls[0]!.options.maxBytes <= 4096, "the SHA list has a small cap");
    assert.equal(calls[1]!.options.maxBytes, MAX_DIFF_BYTES);
    assert.ok(calls.every((c) => c.options.timeoutMs === 15_000), "not a remote method: the read timeout");
  });

  test("SHA-256 repositories: 64 hex on both sides", async () => {
    const long = (ch: string) => ch.repeat(64);
    const { git, calls } = both(`${long("c")}\n${long("d")}\n`);
    const result = await git.call("git.diffRange", { path: MAIN, baseSha: long("c"), candidateSha: long("d") }) as GitDiffRange;
    assert.deepEqual([result.baseSha, result.candidateSha, calls[1]!.args.slice(5, 7)], [long("c"), long("d"), [long("c"), long("d")]]);
  });

  test("the same commit twice: no second command, an empty patch that is NOT called truncated", async () => {
    const { git, calls } = both(`${BASE}\n${BASE}\n`);
    assert.deepEqual(await git.call("git.diffRange", { path: MAIN, baseSha: BASE, candidateSha: "a".repeat(7) }), { baseSha: BASE, candidateSha: BASE, text: "", truncated: false });
    assert.deepEqual(calls.map((c) => c.args[0]), ["rev-parse"], "no diff is run for an empty range");
  });

  test("a rev-parse that answers anything but two full same-size SHAs is git_failed, and diff never runs", async () => {
    for (const stdout of [`${BASE}\n${"c".repeat(64)}\n`, `${BASE.slice(0, 12)}\n${CAND}\n`, `${BASE}\n`, `${BASE}\n${CAND}\n${"d".repeat(40)}\n`, `${BASE} ${CAND}\n`, "HEAD\n", "", `${BASE}\n${CAND.toUpperCase()}\n`, ` ${BASE}\n${CAND} \n`, `warn: ${BASE}\n${CAND}\n`]) {
      const { git, calls } = both(stdout);
      await failedWith(git.call("git.diffRange", { path: MAIN, baseSha: BASE, candidateSha: CAND }), /commit SHA|SHA/i);
      assert.deepEqual(calls.map((c) => c.args[0]), ["rev-parse"], `diff never runs after ${JSON.stringify(stdout)}`);
    }
  });

  test("a rev-parse output cut by the small cap is git_failed too", async () => {
    const { git, calls } = harness(({ args }) => (args[0] === "rev-parse" ? { stdout: `${BASE}\n${CAND}\n`, truncated: true } : {}));
    await failedWith(git.call("git.diffRange", { path: MAIN, baseSha: BASE, candidateSha: CAND }), /SHA/);
    assert.deepEqual(calls.map((c) => c.args[0]), ["rev-parse"]);
  });

  test("git's own refusal (unknown or ambiguous SHA) is git_failed with git's words, before any diff", async () => {
    const { git, calls } = harness(({ args }) => (args[0] === "rev-parse" ? { code: 128, stderr: "fatal: ambiguous argument 'deadbee^{commit}': unknown revision or path not in the working tree.\n" } : {}));
    await failedWith(git.call("git.diffRange", { path: MAIN, baseSha: BASE, candidateSha: "deadbee" }), /unknown revision/);
    assert.deepEqual(calls.map((c) => c.args[0]), ["rev-parse"]);
  });

  test("the diff's failure and its cap both come through: git_failed, or truncated — never a clean claim", async () => {
    const failing = harness(({ args }) => (args[0] === "rev-parse" ? { stdout: `${BASE}\n${CAND}\n` } : { code: 129, stderr: "fatal: bad revision '\n'" }));
    await failedWith(failing.git.call("git.diffRange", { path: MAIN, baseSha: BASE, candidateSha: CAND }), /bad revision/);
    const capped = harness(({ args }) => (args[0] === "rev-parse" ? { stdout: `${BASE}\n${CAND}\n` } : { stdout: "+x".repeat(100), truncated: true }));
    assert.deepEqual(await capped.git.call("git.diffRange", { path: MAIN, baseSha: BASE, candidateSha: CAND }), { baseSha: BASE, candidateSha: CAND, text: "+x".repeat(100), truncated: true });
  });

  test("an unlisted folder and bad params are refused before git runs", async () => {
    const { git, calls } = harness();
    await rejectsWith(git.call("git.diffRange", { path: resolve("/tmp/evil"), baseSha: BASE, candidateSha: CAND }), "git_forbidden");
    for (const bad of ["main", "HEAD~1", "--stat", "A".repeat(40), "a".repeat(65), ""]) {
      await rejectsWith(git.call("git.diffRange", { path: MAIN, baseSha: bad, candidateSha: CAND }), "invalid_params");
      await rejectsWith(git.call("git.diffRange", { path: MAIN, baseSha: BASE, candidateSha: bad }), "invalid_params");
    }
    await rejectsWith(git.call("git.diffRange", { path: MAIN, baseSha: BASE }), "invalid_params");
    assert.equal(calls.length, 0);
  });
});

describe("runner hardening", () => {
  test("the child env drops GIT_* and never prompts; reads skip hooks and fsmonitor", () => {
    const env = gitEnv({ PATH: "/bin", GIT_DIR: "/x", git_work_tree: "/y" }, true);
    assert.equal(env["GIT_DIR"], undefined);
    assert.equal(env["git_work_tree"], undefined);
    assert.equal(env["GIT_TERMINAL_PROMPT"], "0");
    assert.equal(env["GIT_OPTIONAL_LOCKS"], "0");
    assert.equal(gitEnv({}, false)["GIT_OPTIONAL_LOCKS"], undefined);
    assert.ok(gitArgv(["status"], true).includes("core.hooksPath="));
    assert.ok(!gitArgv(["commit"], false).includes("core.hooksPath="), "writes keep the repo's hooks");
  });
});

describe("TuiBackend", () => {
  test("routes git.* to the git adapter instead of Herdr", async () => {
    const seen: string[] = [];
    const backend = new TuiBackend({ socketPath: null, git: { call: async (method) => { seen.push(method); return { ok: true }; } } });
    assert.deepEqual(await backend.rpc("git.status", { path: MAIN }), { ok: true });
    assert.deepEqual(seen, ["git.status"]);
  });
});

describe("merge SHA guard", () => {
  test("checks both refs, merges the pinned SHA, and honors ff-only", async (t) => {
    const { spawnSync } = await import("node:child_process");
    const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const dir = mkdtempSync(resolve(tmpdir(), "hv-merge-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const sh = (...args: string[]) => {
      const result = spawnSync("git", ["-C", dir, ...args], { encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
      return result.stdout.trim();
    };
    sh("init", "-q", "-b", "main"); sh("config", "user.name", "Test"); sh("config", "user.email", "test@example.invalid");
    writeFileSync(resolve(dir, "base"), "base"); sh("add", "."); sh("commit", "-qm", "base");
    const base = sh("rev-parse", "HEAD"); sh("switch", "-qc", "feature");
    writeFileSync(resolve(dir, "feature"), "x"); sh("add", "."); sh("commit", "-qm", "feature");
    const source = sh("rev-parse", "HEAD"); sh("switch", "-q", "main");
    const git = createGit({ listWorktrees: async () => [{ path: dir }] });
    const params = { path: dir, branch: "feature", expectedTargetSha: base, expectedSourceSha: source };
    await rejectsWith(git.call("git.merge", { ...params, expectedTargetSha: "a".repeat(40) }), "targetMoved");
    assert.equal(sh("rev-parse", "HEAD"), base);
    await rejectsWith(git.call("git.merge", { ...params, expectedSourceSha: "b".repeat(40) }), "sourceMoved");
    await rejectsWith(git.call("git.merge", { path: dir, branch: "feature" }), "invalid_params");
    await git.call("git.merge", params);
    assert.equal(sh("rev-parse", "HEAD"), source);
    sh("reset", "--hard", base);
    writeFileSync(resolve(dir, "target"), "y"); sh("add", "."); sh("commit", "-qm", "target");
    const moved = sh("rev-parse", "HEAD");
    await rejectsWith(git.call("git.merge", params), "targetMoved");
    assert.equal(sh("rev-parse", "HEAD"), moved);
    await assert.rejects(git.call("git.merge", { ...params, expectedTargetSha: moved }), (e: unknown) => e instanceof AdapterError && e.code === "git_failed" && /fast-forward/i.test(e.message));
    await git.call("git.merge", { ...params, expectedTargetSha: moved, ffOnly: false });
    assert.equal(sh("rev-parse", "HEAD^"), moved);
  });
});

describe("real git (integration)", () => {
  test("status, stage, commit, log, branches and diff on a throwaway repo", async (t) => {
    const { spawnSync } = await import("node:child_process");
    if (spawnSync("git", ["--version"]).status !== 0) { t.skip("git is not installed"); return; }
    const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const dir = mkdtempSync(resolve(tmpdir(), "hv-git-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const sh = (...args: string[]) => spawnSync("git", ["-C", dir, ...args], { encoding: "utf8" });
    sh("init", "-q", "-b", "main");
    sh("config", "user.name", "Test");
    sh("config", "user.email", "test@example.invalid");
    sh("config", "commit.gpgsign", "false");
    const git = createGit({ listWorktrees: async () => [{ path: dir, repo_key: "t", is_linked_worktree: false }] });

    assert.deepEqual(await git.call("git.log", { path: dir }), { commits: [] });
    writeFileSync(resolve(dir, "a file.txt"), "one\n");
    const before = await git.call("git.status", { path: dir }) as { branch: string; files: { file: string; unstaged: string }[] };
    assert.equal(before.branch, "main");
    assert.deepEqual(before.files.map((f) => [f.file, f.unstaged]), [["a file.txt", "?"]]);
    const fresh = await git.call("git.diff", { path: dir, file: "a file.txt" }) as { text: string };
    assert.match(fresh.text, /\+one/);

    await git.call("git.stage", { path: dir, files: ["a file.txt"] });
    await git.call("git.commit", { path: dir, message: "first: add a file\n\nbody" });
    writeFileSync(resolve(dir, "a file.txt"), "two\n");
    const diff = await git.call("git.diff", { path: dir, file: "a file.txt" }) as { text: string };
    assert.match(diff.text, /-one\n\+two/);

    const log = await git.call("git.log", { path: dir }) as { commits: { subject: string; author: string }[] };
    assert.deepEqual(log.commits.map((c) => [c.subject, c.author]), [["first: add a file", "Test"]]);
    await git.call("git.branchCreate", { path: dir, name: "feat/x", checkout: false });
    const branches = await git.call("git.branches", { path: dir }) as { branches: { name: string; current: boolean }[] };
    assert.deepEqual(branches.branches.map((b) => b.name).sort(), ["feat/x", "main"]);
    await git.call("git.discard", { path: dir, files: ["a file.txt"] });
    const after = await git.call("git.status", { path: dir }) as { files: unknown[] };
    assert.deepEqual(after.files, []);
  });

  // O9-1: the whole change between the request's base commit and its verified candidate — not one commit's patch (git.show).
  test("diff range on a throwaway repo: every commit of the range, renames followed, the working tree left out, capped at 256 KiB", async (t) => {
    const { spawnSync } = await import("node:child_process");
    if (spawnSync("git", ["--version"]).status !== 0) { t.skip("git is not installed"); return; }
    const { mkdtempSync, writeFileSync, renameSync, rmSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const dir = mkdtempSync(resolve(tmpdir(), "hv-diff-range-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const sh = (...args: string[]) => {
      const result = spawnSync("git", ["-C", dir, ...args], { encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
      return result.stdout.trim();
    };
    sh("init", "-q", "-b", "main"); sh("config", "user.name", "Test"); sh("config", "user.email", "test@example.invalid"); sh("config", "commit.gpgsign", "false");
    writeFileSync(resolve(dir, "keep.txt"), "keep\n"); sh("add", "."); sh("commit", "-qm", "root");
    // base là commit ĐÃ có old.txt: phép rename old→new nằm trong phạm vi base..tip.
    writeFileSync(resolve(dir, "old.txt"), Array.from({ length: 20 }, (_, i) => `line ${i}`).join("\n") + "\n"); sh("add", "."); sh("commit", "-qm", "add old");
    const base = sh("rev-parse", "HEAD");
    renameSync(resolve(dir, "old.txt"), resolve(dir, "new.txt"));
    writeFileSync(resolve(dir, "new.txt"), `${Array.from({ length: 20 }, (_, i) => `line ${i}`).join("\n")}\nsecond\n`); sh("add", "."); sh("commit", "-qm", "rename and extend");
    const tip = sh("rev-parse", "HEAD");
    const git = createGit({ listWorktrees: async () => [{ path: dir, repo_key: "t", is_linked_worktree: false }] });
    const range = await git.call("git.diffRange", { path: dir, baseSha: base.slice(0, 8), candidateSha: tip }) as GitDiffRange;
    assert.deepEqual([range.baseSha, range.candidateSha, range.truncated], [base, tip, false], "abbreviated in, full out");
    assert.match(range.text, /^diff --git a\/old\.txt b\/new\.txt$/m); assert.match(range.text, /^rename from old\.txt$/m); assert.match(range.text, /^rename to new\.txt$/m);
    assert.match(range.text, /^\+second$/m); assert.doesNotMatch(range.text, /keep\.txt/, "an untouched file is not in the range");
    const shown = await git.call("git.show", { path: dir, commit: tip }) as { text: string };
    assert.match(shown.text, /rename to new\.txt/);
    // The same two commits asked the other way round: the patch is the reverse, the SHAs are echoed as asked.
    const back = await git.call("git.diffRange", { path: dir, baseSha: tip, candidateSha: base }) as GitDiffRange;
    assert.match(back.text, /^-second$/m); assert.match(back.text, /^rename from new\.txt$/m);
    // An uncommitted edit in the working tree is NOT part of a comparison between two commits.
    writeFileSync(resolve(dir, "new.txt"), "UNCOMMITTED\n");
    writeFileSync(resolve(dir, "untracked.txt"), "x\n");
    const still = await git.call("git.diffRange", { path: dir, baseSha: base, candidateSha: tip }) as GitDiffRange;
    assert.equal(still.text, range.text); assert.doesNotMatch(still.text, /UNCOMMITTED|untracked/);
    sh("reset", "-q", "--hard", tip); sh("clean", "-fdq");
    // The same commit (one side abbreviated): empty, not truncated.
    assert.deepEqual(await git.call("git.diffRange", { path: dir, baseSha: base, candidateSha: base.slice(0, 7) }), { baseSha: base, candidateSha: base, text: "", truncated: false });
    // Over the cap: said to be cut.
    writeFileSync(resolve(dir, "big.txt"), Array.from({ length: 12_000 }, (_, i) => `line ${i} ${"x".repeat(40)}`).join("\n") + "\n");
    sh("add", "."); sh("commit", "-qm", "big");
    const big = sh("rev-parse", "HEAD");
    const cut = await git.call("git.diffRange", { path: dir, baseSha: tip, candidateSha: big }) as GitDiffRange;
    assert.deepEqual([cut.baseSha, cut.candidateSha, cut.truncated], [tip, big, true]); assert.ok(cut.text.length <= MAX_DIFF_BYTES); assert.match(cut.text, /^diff --git a\/big\.txt b\/big\.txt$/m);
    // A diff that fits says it is whole.
    assert.equal((await git.call("git.diffRange", { path: dir, baseSha: base, candidateSha: tip }) as GitDiffRange).truncated, false);
    // Unknown and ambiguous: git's own refusal.
    await failedWith(git.call("git.diffRange", { path: dir, baseSha: "0".repeat(40), candidateSha: tip }), /unknown revision|ambiguous/);
    await failedWith(git.call("git.diffRange", { path: dir, baseSha: tip, candidateSha: "f".repeat(40) }), /unknown revision|ambiguous/);
  });

  test("worktreeRemove honors Herdr 0.9.5 source.repo_key when rows omit repo_key", async () => {
    const seen: string[][] = [];
    const git = createGit({
      listWorktrees: async () => ({
        type: "worktree_list",
        source: { repo_key: "/repo/.git", repo_name: "repo", repo_root: "/repo" },
        worktrees: [
          { path: "/repo", branch: "main", is_linked_worktree: false },
          { path: "/wt/probe", branch: "wt/probe", is_linked_worktree: true },
        ],
      }),
      run: async (_bin, args) => { seen.push([...args]); return { code: 0, stdout: "", stderr: "", truncated: false }; },
    });
    await git.call("git.worktreeRemove", { path: "/repo", target: "/wt/probe", force: false });
    assert.deepEqual(seen, [["worktree", "remove", "/wt/probe"]]);
  });
});

describe("frame budget and chunked git.show / git.diff through HerdviewCore", () => {
  function worstLegBytes(payload: unknown): number {
    const ok = payload as Parameters<typeof frame>[0];
    return Math.max(
      Buffer.byteLength(frame(ok)),
      Buffer.byteLength(encode({ t: "frame", device: "device-0123456789abcdef0123456789", payload: ok })),
      Buffer.byteLength(encode({ t: "frame", payload: ok, seq: Number.MAX_SAFE_INTEGER })),
    );
  }

  async function coreRpc(core: HerdviewCore, device: FakeDevice, id: string, method: string, params: Record<string, unknown>) {
    const before = device.sent.length;
    core.handle(device.channel, { hv: HV, kind: "rpc", backend: "tui", id, method, params });
    await until(() => device.sent.length > before);
    const reply = rpcResultOf(device.sent, id);
    assert.ok(worstLegBytes(reply) <= MAX_FRAME_BYTES, `${method} frame ${worstLegBytes(reply)} > ${MAX_FRAME_BYTES}`);
    return reply;
  }

  test("trimIncompleteUtf8 removes partial multi-byte UTF-8 tails without corrupting complete text", () => {
    const buf = Buffer.from("Xin chào ệ 🚀", "utf8");
    assert.equal(trimIncompleteUtf8(buf).toString("utf8"), "Xin chào ệ 🚀");
    // Cut inside 3-byte 'ệ' and 4-byte '🚀'
    const cutRocket = trimIncompleteUtf8(buf.subarray(0, buf.length - 1));
    assert.equal(cutRocket.toString("utf8"), "Xin chào ệ ");
    assert.ok(!cutRocket.toString("utf8").includes("\uFFFD"));
    const cutE = trimIncompleteUtf8(Buffer.from("aệ", "utf8").subarray(0, 3));
    assert.equal(cutE.toString("utf8"), "a");
  });

  test("350+ KiB commit with quotes, backslashes, and Vietnamese UTF-8 streams cleanly through HerdviewCore in chunks <= MAX_FRAME_BYTES", async (t) => {
    const { spawnSync } = await import("node:child_process");
    if (spawnSync("git", ["--version"]).status !== 0) { t.skip("git is not installed"); return; }
    const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const dir = mkdtempSync(resolve(tmpdir(), "hv-git-chunk-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const sh = (...args: string[]) => {
      const result = spawnSync("git", ["-C", dir, ...args], { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
      assert.equal(result.status, 0, result.stderr);
      return result.stdout;
    };
    sh("init", "-q", "-b", "main");
    sh("config", "user.name", "Test");
    sh("config", "user.email", "test@example.invalid");
    sh("config", "commit.gpgsign", "false");
    writeFileSync(resolve(dir, "base.txt"), "init\n");
    sh("add", ".");
    sh("commit", "-qm", "base");
    const baseSha = sh("rev-parse", "HEAD").trim();

    // ~390 KiB file full of JSON-escaped characters (" \ \t) and multi-byte Vietnamese UTF-8.
    const bigBody = Array.from(
      { length: 5_500 },
      (_, i) => `const row_${i} = "Xin chào Việt Nam \\"dòng ${i}\\"\\t\\\\path";`,
    ).join("\n") + "\n";
    writeFileSync(resolve(dir, "big.ts"), bigBody);
    sh("add", ".");
    sh("commit", "-qm", "feat: huge commit over 256 KiB");
    const bigSha = sh("rev-parse", "HEAD").trim();
    const expectedShow = sh("show", "--no-ext-diff", "--no-textconv", "--stat", "--patch", "--format=fuller", bigSha, "--");
    assert.ok(Buffer.byteLength(expectedShow, "utf8") > 320 * 1024, "fixture must exceed 256 KiB frame limit");

    let gitSpawns = 0;
    const realRunner = (await import("../adapter/git-run.ts")).createRunner();
    const git = createGit({
      listWorktrees: async () => [{ path: dir, repo_key: "chunk", is_linked_worktree: false }],
      run: (bin, args, opts) => { gitSpawns += 1; return realRunner(bin, args, opts); },
    });
    const tui = new TuiBackend({ socketPath: null, git });
    const core = new HerdviewCore({ backends: [tui], ...FAST_PACE });
    const device = new FakeDevice("device-chunk-test", "read");

    // 1. Stream full git.show through HerdviewCore (Rule 8 active) and reassemble byte-for-byte.
    let offset: number | undefined = undefined;
    const chunks: string[] = [];
    let finalTruncated = true;
    let id = 0;
    while (true) {
      const params: Record<string, unknown> = offset === undefined ? { path: dir, commit: bigSha } : { path: dir, commit: bigSha, offset };
      const reply = await coreRpc(core, device, `show-${++id}`, "git.show", params);
      assert.equal(reply.ok, true, `chunk ${id} must never fail with frame_too_large`);
      const res = reply.result as GitTextChunk;
      chunks.push(res.text);
      if (res.nextOffset === null || res.nextOffset === undefined) {
        finalTruncated = res.truncated;
        break;
      }
      offset = res.nextOffset;
    }
    assert.ok(chunks.length >= 2, `expected multi-chunk transfer, got ${chunks.length}`);
    assert.equal(finalTruncated, false, "entire 360 KiB commit transferred without truncation");
    assert.equal(chunks.join(""), expectedShow, "reassembled git.show matches raw git show byte-for-byte");
    assert.equal(gitSpawns, 1, "subsequent chunks served from short diff cache without re-spawning git");

    // 2. git.diffRange on the same 360 KiB commit succeeds through HerdviewCore with truncated: true (never frame_too_large).
    const rangeReply = await coreRpc(core, device, "range-1", "git.diffRange", { path: dir, baseSha, candidateSha: bigSha });
    assert.equal(rangeReply.ok, true, "git.diffRange must never trip frame_too_large");
    const range = rangeReply.result as GitDiffRange;
    assert.equal(range.baseSha, baseSha);
    assert.equal(range.candidateSha, bigSha);
    assert.equal(range.truncated, true);
    assert.match(range.text, /^diff --git a\/big\.ts b\/big\.ts$/m);

    // 3. Large untracked file (>300 KiB) streams cleanly via git.diff through HerdviewCore.
    writeFileSync(resolve(dir, "fresh.ts"), bigBody);
    let diffOffset: number | undefined = undefined;
    const diffParts: string[] = [];
    let diffId = 0;
    while (true) {
      const params: Record<string, unknown> = diffOffset === undefined
        ? { path: dir, file: "fresh.ts", staged: false }
        : { path: dir, file: "fresh.ts", staged: false, offset: diffOffset };
      const reply = await coreRpc(core, device, `diff-${++diffId}`, "git.diff", params);
      assert.equal(reply.ok, true);
      const res = reply.result as GitTextChunk;
      diffParts.push(res.text);
      if (res.nextOffset === null || res.nextOffset === undefined) {
        assert.equal(res.truncated, false);
        break;
      }
      diffOffset = res.nextOffset;
    }
    assert.ok(diffParts.length >= 2);
    assert.ok(diffParts.join("").includes("const row_5499 ="), "full untracked file diff reassembled");
  });

  test("pathological escape-heavy diff, huge git.status, and huge git.branches stay <= MAX_FRAME_BYTES in HerdviewCore", async () => {
    const nastyDiff = '"\x01\\\n\t'.repeat(50_000); // 250 KB raw → >600 KB JSON escaped!
    const manyStatus = "# branch.head main\0" + Array.from({ length: 2_000 }, (_, i) => `? very/long/nested/directory/path/number_${i}/component_${i}.tsx`).join("\0") + "\0";
    const manyBranches = Array.from(
      { length: 1_500 },
      (_, i) => `refs/heads/feat/branch-${i}\x1f${i === 1_400 ? "*" : " "}\x1f\x1f\x1f${"a".repeat(40)}\x1f1700000000\x1f${"s".repeat(160)}\x1e`,
    ).join("\n");

    const git = createGit({
      listWorktrees: async () => WORKTREES,
      run: async (_bin, args) => {
        if (args[0] === "show") return { code: 0, stdout: nastyDiff, stderr: "", truncated: false };
        if (args[0] === "rev-parse" && args.includes("MERGE_HEAD")) return { code: 1, stdout: "", stderr: "", truncated: false };
        if (args[0] === "rev-parse") return { code: 0, stdout: `${"a".repeat(40)}\n${"b".repeat(40)}\n`, stderr: "", truncated: false };
        if (args[0] === "diff") return { code: 0, stdout: nastyDiff, stderr: "", truncated: true };
        if (args[0] === "status") return { code: 0, stdout: manyStatus, stderr: "", truncated: false };
        if (args[0] === "for-each-ref") return { code: 0, stdout: manyBranches, stderr: "", truncated: false };
        return { code: 0, stdout: "", stderr: "", truncated: false };
      },
    });
    const tui = new TuiBackend({ socketPath: null, git });
    const core = new HerdviewCore({ backends: [tui], ...FAST_PACE });
    const device = new FakeDevice("device-nasty", "read");

    const showReply = await coreRpc(core, device, "n1", "git.show", { path: MAIN, commit: "deadbeef" });
    assert.equal(showReply.ok, true);
    assert.equal(typeof (showReply.result as GitTextChunk).nextOffset, "number");

    const rangeReply = await coreRpc(core, device, "n2", "git.diffRange", { path: MAIN, baseSha: "a".repeat(40), candidateSha: "b".repeat(40) });
    assert.equal(rangeReply.ok, true);
    assert.equal((rangeReply.result as GitDiffRange).truncated, true);

    const statusReply = await coreRpc(core, device, "n3", "git.status", { path: MAIN });
    assert.equal(statusReply.ok, true);
    const status = statusReply.result as { files: unknown[]; truncated: boolean };
    assert.equal(status.truncated, true);
    assert.ok(status.files.length > 0 && status.files.length < 2_000);

    const branchReply = await coreRpc(core, device, "n4", "git.branches", { path: MAIN });
    assert.equal(branchReply.ok, true);
    const branches = (branchReply.result as { branches: { name: string; current: boolean }[] }).branches;
    assert.ok(branches.length > 0 && branches.length < 1_500);
    assert.ok(branches.some((b) => b.current && b.name === "feat/branch-1400"), "current branch is kept even when branch list is trimmed");

    assert.equal(knownGitError("frame_too_large"), "frame_too_large");
  });

  test("gitReadTextBatch auto-loads up to batchBytes, pauses with nextOffset for Load more, and stays compatible with old adapters", async () => {
    // 700 KiB payload across chunks (~160 KiB each): first batch (512 KiB) pauses cleanly, second batch finishes it.
    const full = Array.from({ length: 10_000 }, (_, i) => `+line ${i} ${"x".repeat(55)}`).join("\n") + "\n";
    const fullBytes = Buffer.byteLength(full, "utf8");
    assert.ok(fullBytes > 650 * 1024);

    const git = createGit({
      listWorktrees: async () => WORKTREES,
      run: async () => ({ code: 0, stdout: full, stderr: "", truncated: false }),
    });
    const sentParams: Record<string, unknown>[] = [];
    const caller = {
      rpc: async (_backend: "tui", method: string, params: Record<string, unknown> = {}) => {
        sentParams.push(params);
        return git.call(method, params);
      },
    };

    const b1 = await gitReadTextBatch(caller, "git.show", MAIN, { commit: "deadbeef" });
    assert.equal("offset" in sentParams[0]!, false, "first request omits offset for old-adapter compatibility");
    assert.equal(b1.truncated, false, "more chunks exist, not truncated");
    assert.equal(typeof b1.nextOffset, "number", "pauses at batch limit with nextOffset");
    assert.equal(b1.totalBytes, fullBytes);
    assert.ok(b1.loadedBytes >= 512 * 1024 && b1.loadedBytes < fullBytes);

    const b2 = await gitReadTextBatch(caller, "git.show", MAIN, { commit: "deadbeef" }, b1.nextOffset!);
    assert.equal(b2.nextOffset, null, "second batch reaches the end");
    assert.equal(b2.truncated, false);
    assert.equal(b1.text + b2.text, full, "progressive batches concatenate cleanly to full diff");

    // Old adapter returning { text, truncated: false } with no nextOffset completes in 1 call.
    const oldCalls: Record<string, unknown>[] = [];
    const oldCaller = {
      rpc: async (_b: "tui", _m: string, params: Record<string, unknown> = {}) => {
        oldCalls.push(params);
        return { text: "+legacy\n", truncated: true };
      },
    };
    const oldRes = await gitReadTextBatch(oldCaller, "git.show", MAIN, { commit: "deadbeef" });
    assert.equal(oldCalls.length, 1);
    assert.equal("offset" in oldCalls[0]!, false);
    assert.deepEqual(oldRes, { text: "+legacy\n", truncated: true, nextOffset: null, loadedBytes: 8, totalBytes: null });
  });
});
