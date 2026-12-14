// Đợt 7: tab Files — adapter đọc/ghi file chỉ trong worktree Herdr liệt kê, không thoát ra ngoài.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { createFs } from "../adapter/fs.ts";
import { AdapterError } from "../adapter/types.ts";
import { MAX_FRAME_BYTES } from "../src/lib/protocol/envelope.ts";
import { parseFsCall, readFsBinaryChunk, readFsFile, readFsListing } from "../src/lib/protocol/fs.ts";
import { filesRootForCwd, hexDump, splitTextForWire } from "../src/lib/client/files.ts";
import { listDirectory, readFileBinary, readFileText, writeFileText } from "../src/ui/files/useFiles.ts";
import type { HostSession } from "../src/lib/client/hosts.ts";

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

  test("chunked fs.read and fs.writeChunk round-trip 600 KiB UTF-8 text without exceeding MAX_FRAME_BYTES", async () => {
    // Include multi-byte Vietnamese + emoji + newlines to exercise UTF-8 boundary alignment & JSON escaping.
    const line = "xin chào tiếng Việt 🚀 \"quoted\" \\\\ path\n";
    const big = line.repeat(12_000); // ~550 KiB UTF-8
    const bigPath = join(repo, "big.txt");
    writeFileSync(bigPath, big, "utf8");

    const adapter = fs();
    const calls: string[] = [];
    const fakeSession = {
      rpc: async (_backend: string, method: string, params: Record<string, unknown>) => {
        calls.push(method);
        const reqBytes = Buffer.byteLength(JSON.stringify({ v: 1, t: "rpc", id: 1, backend: "tui", method, params }), "utf8");
        assert.ok(reqBytes < MAX_FRAME_BYTES, `${method} request frame ${reqBytes} >= ${MAX_FRAME_BYTES}`);
        const result = await adapter.call(method, params);
        const resBytes = Buffer.byteLength(JSON.stringify({ v: 1, t: "res", id: 1, ok: true, result }), "utf8");
        assert.ok(resBytes < MAX_FRAME_BYTES, `${method} reply frame ${resBytes} >= ${MAX_FRAME_BYTES}`);
        return result;
      },
    } as unknown as HostSession;

    const loaded = await readFileText(fakeSession, repo, "big.txt");
    assert.equal(loaded.text, big);
    assert.ok(calls.filter((m) => m === "fs.read").length >= 5, `expected chunked reads, got ${calls.length}`);

    const updated = `${big}// tail edit\n`;
    const written = await writeFileText(fakeSession, repo, "big.txt", updated, loaded.mtimeMs, false);
    assert.equal(readFileSync(bigPath, "utf8"), updated);
    assert.ok(written.size > 500_000);
    assert.ok(calls.some((m) => m === "fs.writeChunk"), "large write used fs.writeChunk");
    assert.ok(!calls.includes("fs.write"), "large write never sent oversized fs.write");

    // Stale mtime on chunked write still detects fs_conflict and leaves disk untouched.
    await assert.rejects(
      writeFileText(fakeSession, repo, "big.txt", `${updated}extra`, loaded.mtimeMs - 5_000, false),
      code("fs_conflict"),
    );
    assert.equal(readFileSync(bigPath, "utf8"), updated);
  });

  test("chunked fs.readBinary detects PNG MIME and round-trips 350 KiB binary under MAX_FRAME_BYTES", async () => {
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const payload = Buffer.concat([pngHeader, Buffer.alloc(350_000, 0xab)]);
    writeFileSync(join(repo, "shot.png"), payload);

    const adapter = fs();
    const fakeSession = {
      rpc: async (_backend: string, method: string, params: Record<string, unknown>) => {
        const result = await adapter.call(method, params);
        const resBytes = Buffer.byteLength(JSON.stringify({ v: 1, t: "res", id: 1, ok: true, result }), "utf8");
        assert.ok(resBytes < MAX_FRAME_BYTES, `${method} reply frame ${resBytes} >= ${MAX_FRAME_BYTES}`);
        return result;
      },
    } as unknown as HostSession;

    const bin = await readFileBinary(fakeSession, repo, "shot.png");
    assert.equal(bin.mime, "image/png");
    assert.equal(bin.size, payload.length);
    assert.equal(bin.truncated, false);
    assert.deepEqual(Buffer.from(bin.base64, "base64"), payload);

    const firstChunk = readFsBinaryChunk(await adapter.call("fs.readBinary", { path: repo, file: "shot.png" }));
    assert.equal(firstChunk.offset, 0);
    assert.ok(firstChunk.nextOffset !== null && firstChunk.nextOffset > 0);
  });

  test("fs.list paginates large directories with long filenames so reply frames stay under MAX_FRAME_BYTES", async () => {
    const manyDir = join(repo, "many-long");
    mkdirSync(manyDir, { recursive: true });
    for (let i = 0; i < 1_800; i += 1) {
      writeFileSync(join(manyDir, `file_${String(i).padStart(4, "0")}_${"x".repeat(110)}.txt`), "");
    }
    const adapter = fs();
    let pages = 0;
    const fakeSession = {
      rpc: async (_backend: string, method: string, params: Record<string, unknown>) => {
        pages += 1;
        const result = await adapter.call(method, params);
        const resBytes = Buffer.byteLength(JSON.stringify({ v: 1, t: "res", id: 1, ok: true, result }), "utf8");
        assert.ok(resBytes < MAX_FRAME_BYTES, `fs.list reply frame ${resBytes} >= ${MAX_FRAME_BYTES}`);
        return result;
      },
    } as unknown as HostSession;

    const listing = await listDirectory(fakeSession, repo, "many-long");
    assert.equal(listing.entries.length, 1_800);
    assert.equal(listing.truncated, false);
    assert.ok(pages >= 2, `expected multi-page fs.list, got ${pages}`);
  });

  test("allows browsing non-Git workspace/pane cwd from session.snapshot while keeping symlink & .git fences", async (t) => {
    const plainDir = join(base, "plain-folder");
    mkdirSync(plainDir, { recursive: true });
    writeFileSync(join(plainDir, "notes.md"), "# outside git\n");

    const adapter = createFs({
      listWorktrees: async () => [],
      listSession: async () => ({
        snapshot: {
          workspaces: [{ workspace_id: "w2", cwd: plainDir }],
          panes: [{ pane_id: "w2:p1", cwd: plainDir }],
        },
      }),
    });

    const listing = readFsListing(await adapter.call("fs.list", { path: plainDir }));
    assert.deepEqual(listing.entries, [{ name: "notes.md", kind: "file" }]);
    const file = readFsFile(await adapter.call("fs.read", { path: plainDir, file: "notes.md" }));
    assert.equal(file.text, "# outside git\n");

    // Unlisted sibling directory is still forbidden.
    await assert.rejects(adapter.call("fs.list", { path: base }), code("fs_forbidden"));

    try {
      symlinkSync(outside, join(plainDir, "escape.txt"));
    } catch {
      t.skip("symlinks unavailable");
      return;
    }
    await assert.rejects(adapter.call("fs.read", { path: plainDir, file: "escape.txt" }), code("fs_forbidden"));
  });

  test("client helpers: filesRootForCwd, splitTextForWire, hexDump", () => {
    const repos = [{ path: "/work/alpha", label: "alpha", branch: "main", repoKey: "/work/alpha", repoName: "alpha", isLinked: false }];
    assert.deepEqual(filesRootForCwd(repos, "/work/alpha/src"), { root: "/work/alpha", isRepo: true, initialDir: "src" });
    assert.deepEqual(filesRootForCwd(repos, "/tmp/scratch"), { root: "/tmp/scratch", isRepo: false, initialDir: "" });
    assert.equal(filesRootForCwd(repos, ""), null);

    const emojiText = "😀".repeat(30_000);
    const chunks = splitTextForWire(emojiText, 16_000);
    assert.ok(chunks.length > 1);
    assert.equal(chunks.join(""), emojiText);
    for (const c of chunks) assert.ok(Buffer.byteLength(JSON.stringify(c), "utf8") <= 16_000);

    const dump = hexDump(new Uint8Array([0x48, 0x69, 0x00, 0x21]));
    assert.match(dump, /00000000  48 69 00 21/);
    assert.match(dump, /\|Hi\.!\|/);
  });
});
