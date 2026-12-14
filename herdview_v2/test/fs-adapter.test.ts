// Đợt 7: tab Files — adapter đọc/ghi file chỉ trong worktree Herdr liệt kê, không thoát ra ngoài.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { createFs } from "../adapter/fs.ts";
import { AdapterError } from "../adapter/types.ts";
import { parseFsCall, readFsListing } from "../src/lib/protocol/fs.ts";

let base = "";
let repo = "";
let outside = "";

before(() => {
  base = mkdtempSync(join(tmpdir(), "hv-fs-"));
  repo = join(base, "repo");
  outside = join(base, "secret.txt");
  mkdirSync(join(repo, "src"), { recursive: true });
  mkdirSync(join(repo, ".git"));
  writeFileSync(join(repo, ".git", "config"), "[core]\n");
  writeFileSync(join(repo, "src", "a.ts"), "export const a = 1;\r\n");
  writeFileSync(join(repo, "README.md"), "\uFEFF# hi\n");
  writeFileSync(join(repo, "logo.bin"), Buffer.from([1, 0, 2]));
  writeFileSync(outside, "token\n");
});
after(() => rmSync(base, { recursive: true, force: true }));

const fs = () => createFs({ listWorktrees: async () => [{ path: repo }] });
const code = (expected: string) => (error: unknown) => error instanceof AdapterError && error.code === expected;

describe("fs params", () => {
  test("relative paths only, never into .git", () => {
    assert.deepEqual(parseFsCall("fs.list", { path: "/r" }), { method: "fs.list", path: "/r", dir: "" });
    for (const file of ["../x", "/etc/passwd", "C:/x", ".git/config", "src/.GIT/x", "-x"]) {
      assert.throws(() => parseFsCall("fs.read", { path: "/r", file }), /file must/);
    }
    assert.throws(() => parseFsCall("fs.write", { path: "/r", file: "a", text: 1 }), /text must/);
  });

  test("a listing from the wire is read defensively", () => {
    assert.deepEqual(readFsListing({ entries: [{ name: "a", kind: "dir" }, { name: "" }, { name: "b", kind: "?" }], truncated: true }), {
      entries: [{ name: "a", kind: "dir" }, { name: "b", kind: "other" }],
      truncated: true,
    });
  });
});

describe("fs adapter", () => {
  test("lists folders first and hides .git", async () => {
    const listing = (await fs().call("fs.list", { path: repo })) as { entries: { name: string; kind: string }[] };
    assert.deepEqual(listing.entries.map((e) => `${e.kind}:${e.name}`), ["dir:src", "file:logo.bin", "file:README.md"]);
  });

  test("reads text as it is on disk (CRLF and BOM kept), refuses binary", async () => {
    const file = (await fs().call("fs.read", { path: repo, file: "src/a.ts" })) as { text: string; mtimeMs: number };
    assert.equal(file.text, "export const a = 1;\r\n");
    const readme = (await fs().call("fs.read", { path: repo, file: "README.md" })) as { text: string };
    assert.equal(readme.text, "\uFEFF# hi\n");
    await assert.rejects(fs().call("fs.read", { path: repo, file: "logo.bin" }), code("fs_binary"));
    await assert.rejects(fs().call("fs.read", { path: repo, file: "nope.ts" }), code("fs_not_found"));
    await assert.rejects(fs().call("fs.read", { path: repo, file: "src" }), code("fs_not_file"));
  });

  test("refuses a folder Herdr does not list", async () => {
    await assert.rejects(fs().call("fs.list", { path: base }), code("fs_forbidden"));
  });

  test("a symlink out of the worktree is refused", async (t) => {
    try {
      symlinkSync(outside, join(repo, "leak.txt"));
    } catch {
      t.skip("symlinks need extra rights on this machine");
      return;
    }
    await assert.rejects(fs().call("fs.read", { path: repo, file: "leak.txt" }), code("fs_forbidden"));
  });

  test("writes only over the version that was read, unless forced", async () => {
    const file = join(repo, "src", "a.ts");
    const { mtimeMs } = (await fs().call("fs.read", { path: repo, file: "src/a.ts" })) as { mtimeMs: number };
    const saved = (await fs().call("fs.write", { path: repo, file: "src/a.ts", text: "x\n", baseMtimeMs: mtimeMs })) as { mtimeMs: number; size: number };
    assert.equal(readFileSync(file, "utf8"), "x\n");
    assert.equal(saved.size, 2);
    await assert.rejects(fs().call("fs.write", { path: repo, file: "src/a.ts", text: "y\n", baseMtimeMs: mtimeMs - 10_000 }), code("fs_conflict"));
    await fs().call("fs.write", { path: repo, file: "src/a.ts", text: "y\n", baseMtimeMs: 1, force: true });
    assert.equal(readFileSync(file, "utf8"), "y\n");
    assert.equal(statSync(file).size, 2);
  });

  test("creates a new file, but not over an existing one", async () => {
    await fs().call("fs.write", { path: repo, file: "src/new.ts", text: "n\n" });
    assert.equal(readFileSync(join(repo, "src", "new.ts"), "utf8"), "n\n");
    await assert.rejects(fs().call("fs.write", { path: repo, file: "src/new.ts", text: "m\n" }), code("fs_exists"));
    await assert.rejects(fs().call("fs.write", { path: repo, file: "missing/dir.ts", text: "m\n" }), code("fs_not_found"));
  });

  test("mkdir, rename, delete, and search respect worktree and .git boundaries", async () => {
    await fs().call("fs.mkdir", { path: repo, dir: "nested/sub" });
    await assert.rejects(fs().call("fs.mkdir", { path: repo, dir: "nested/sub" }), code("fs_exists"));
    await assert.rejects(fs().call("fs.mkdir", { path: repo, dir: "../escape" }), /dir must/);
    await assert.rejects(fs().call("fs.mkdir", { path: repo, dir: ".git/sub" }), /dir must/);

    await fs().call("fs.write", { path: repo, file: "nested/sub/findme.ts", text: "const uniqueNeedle = 42;\n" });
    const byName = (await fs().call("fs.search", { path: repo, query: "findme", content: false })) as { hits: Array<{ file: string; kind: string }> };
    assert.ok(byName.hits.some((h) => h.file === "nested/sub/findme.ts" && h.kind === "file"));

    const byContent = (await fs().call("fs.search", { path: repo, query: "uniqueneedle", content: true })) as { hits: Array<{ file: string; line?: number; snippet?: string }> };
    assert.equal(byContent.hits.length, 1);
    assert.equal(byContent.hits[0]!.file, "nested/sub/findme.ts");
    assert.equal(byContent.hits[0]!.line, 1);

    await fs().call("fs.rename", { path: repo, from: "nested/sub/findme.ts", to: "nested/sub/renamed.ts" });
    assert.equal(readFileSync(join(repo, "nested/sub/renamed.ts"), "utf8"), "const uniqueNeedle = 42;\n");
    await assert.rejects(fs().call("fs.rename", { path: repo, from: "nested/sub/renamed.ts", to: "README.md" }), code("fs_exists"));

    // Non-empty directory refuses non-recursive delete, succeeds when recursive: true.
    await assert.rejects(fs().call("fs.delete", { path: repo, target: "nested" }), code("fs_not_empty"));
    await fs().call("fs.delete", { path: repo, target: "nested", recursive: true });
    await assert.rejects(fs().call("fs.read", { path: repo, file: "nested/sub/renamed.ts" }), code("fs_not_found"));
  });
});
