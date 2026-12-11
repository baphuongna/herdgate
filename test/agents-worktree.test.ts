// `inWorkTree` is the one question the prompt and a refused --worktree ask Git: can it describe this
// directory? The answer is read from Git's exit and nothing else, so it holds for a repository without
// a commit, for a directory outside every repository, and for a machine without Git.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { inWorkTree } from "../plugin/agents/server/worktree.mjs";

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
