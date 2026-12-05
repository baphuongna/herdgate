// Đợt 6: adapter git chỉ chạy trong worktree Herdr liệt kê, dựng argv an toàn và trả lỗi có code.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { describe, test } from "node:test";
import { createGit } from "../adapter/git.ts";
import type { RunOptions, RunResult, Runner } from "../adapter/git-run.ts";
import { gitArgv, gitEnv } from "../adapter/git-run.ts";
import { TuiBackend } from "../adapter/tui-backend.ts";
import { AdapterError } from "../adapter/types.ts";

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
});
