// Đợt 7: tab Files — phần thuần phía thiết bị.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { ancestorsOf, indentUnit, diskText, dirInWorktree, isDirty, joinPath, knownFsError, lineCount, newFileProblem, openedFile, parentOf } from "../src/lib/client/files.ts";

describe("files model", () => {
  test("a CRLF file opens as LF and saves back as CRLF", () => {
    const opened = openedFile("a\r\nb\r\n", 5);
    assert.deepEqual(opened, { text: "a\nb\n", eol: "\r\n", mtimeMs: 5 });
    assert.equal(diskText(opened, "a\nc\n"), "a\r\nc\r\n");
    assert.equal(diskText(openedFile("x\n", 1), "x\ny"), "x\ny");
  });

  test("dirty only when the text differs from what was opened or saved", () => {
    const opened = openedFile("a\n", 1);
    assert.equal(isDirty(opened, "a\n"), false);
    assert.equal(isDirty(opened, "a\nb"), true);
    assert.equal(isDirty(null, "anything"), false);
  });

  test("paths inside the tree", () => {
    assert.equal(joinPath("", "a.ts"), "a.ts");
    assert.equal(joinPath("src", "a.ts"), "src/a.ts");
    assert.equal(parentOf("src/a/b.ts"), "src/a");
    assert.equal(parentOf("b.ts"), "");
    assert.deepEqual(ancestorsOf("src/a/b"), ["src", "src/a", "src/a/b"]);
    assert.deepEqual(ancestorsOf(""), []);
    assert.equal(lineCount(""), 1);
    assert.equal(lineCount("a\nb\n"), 3);
  });

  test("the pane's folder relative to its worktree", () => {
    assert.equal(dirInWorktree("/r/app", "/r/app/src/Lib/"), "src/Lib");
    assert.equal(dirInWorktree("/r/app", "/r/app"), "");
    assert.equal(dirInWorktree("/r/app", "/r/application"), null);
    assert.equal(dirInWorktree(String.raw`C:\Work\App`, String.raw`c:\work\app\Src`), "Src");
  });

  test("a new file name is one plain segment that is not taken", () => {
    assert.equal(newFileProblem(" ", []), "empty");
    assert.equal(newFileProblem("a/b.ts", []), "invalid");
    assert.equal(newFileProblem("..", []), "invalid");
    assert.equal(newFileProblem(".git", []), "invalid");
    assert.equal(newFileProblem("A.ts", ["a.ts"]), "exists");
    assert.equal(newFileProblem("b.ts", ["a.ts"]), null);
  });

  test("Tab indents the way the file already does", () => {
    assert.equal(indentUnit("a\n\tb\n"), "\t");
    assert.equal(indentUnit("a\n  b\n"), "  ");
  });

  test("known adapter errors get their own sentence", () => {
    assert.equal(knownFsError("fs_conflict"), "fs_conflict");
    assert.equal(knownFsError("fs_failed"), null);
    assert.equal(knownFsError(undefined), null);
  });
});
