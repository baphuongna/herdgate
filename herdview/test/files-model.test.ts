// Đợt 7: tab Files — phần thuần phía thiết bị.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { ancestorsOf, indentUnit, diskText, dirInWorktree, isDirty, joinPath, knownFsError, lineCount, newFileProblem, openedFile, parentOf } from "../src/lib/client/files.ts";
import { matchCount, matchesDeep, shownEntries } from "../src/components/files/tree-model.ts";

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

describe("files head row (10/12/2026 rebuild)", () => {
  // The head row's two controls are local: they reorder and filter what a folder already answered with.
  const entry = (name: string, kind: "dir" | "file" = "file") => ({ name, kind });
  const folder = (name: string) => entry(name, "dir");
  const ready = (entries: ReturnType<typeof entry>[]) => ({ phase: "ready" as const, data: { entries, truncated: false } });

  test("folders stay above files in both directions, each group by name", () => {
    const entries = [folder("zeta"), folder("alpha"), entry("b.ts"), entry("A.ts")];
    assert.deepEqual(shownEntries(entries, "name").map((e) => e.name), ["alpha", "zeta", "A.ts", "b.ts"]);
    assert.deepEqual(shownEntries(entries, "name-desc").map((e) => e.name), ["zeta", "alpha", "b.ts", "A.ts"]);
  });

  test("sorting never mutates the listing the host answered", () => {
    const entries = [folder("zeta"), entry("a.ts")];
    const before = entries.map((e) => e.name);
    shownEntries(entries, "name-desc");
    assert.deepEqual(entries.map((e) => e.name), before);
  });

  test("the filter is a case-insensitive substring over the name, folded at the edges", () => {
    const entries = [entry("Src.ts"), entry("main.TS"), entry("readme.md")];
    assert.deepEqual(entries.filter((e) => matchesDeep(e, "", {}, "ts")).map((e) => e.name), ["Src.ts", "main.TS"]);
    assert.deepEqual(entries.filter((e) => matchesDeep(e, "", {}, "  src ")).map((e) => e.name), ["Src.ts"]);
    assert.equal(entries.filter((e) => matchesDeep(e, "", {}, "")).length, 3, "no filter matches everything");
  });

  test("a folder holding a match stays reachable, and a folder whose loaded children do not is hidden", () => {
    const listings = {
      "": ready([folder("src"), folder("docs")]),
      src: ready([entry("index.ts")]),
      docs: ready([entry("notes.md")]),
    };
    assert.equal(matchesDeep(folder("src"), "", listings, "index"), true, "a match below keeps its folder");
    assert.equal(matchesDeep(folder("docs"), "", listings, "index"), false);
    assert.equal(matchesDeep(folder("docs"), "", listings, "doc"), true, "the folder's own name is a match");
  });

  test("a folder nobody has opened yet stays: the filter cannot rule out a subtree it never read", () => {
    const listings = { "": ready([folder("big")]) };
    assert.equal(matchesDeep(folder("big"), "", listings, "anything"), true);
    assert.equal(matchCount([folder("big"), entry("a.ts")], "", listings, "zzz"), 1);
  });

  test("the head row's count is the folder's entries after the filter", () => {
    const listings = { "": ready([folder("src"), entry("a.ts"), entry("b.md")]) };
    assert.equal(matchCount(listings[""].data.entries, "", listings, ""), 3);
    // "src" is unopened, so it counts: the filter cannot say its contents do not match.
    assert.equal(matchCount(listings[""].data.entries, "", listings, "b"), 2);
  });
});
