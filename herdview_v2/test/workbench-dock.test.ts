// Unit tests for the VS Code-style Workbench dock, center File/Diff tabs, multi-file buffer store,
// unified/split diff parser, safe Markdown parser, and CodeMirror language detection.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildSplitRows, parseUnifiedDiff, splitCommitShow } from "../src/lib/client/diff-model.ts";
import { detectEditorLang } from "../src/lib/client/editor-lang.ts";
import { openedFile } from "../src/lib/client/files.ts";
import { parseInline, parseMarkdown } from "../src/lib/client/markdown-model.ts";
import {
  centerTabLabel,
  closeTabInDock,
  createWorkbenchDock,
  diffCommitTabId,
  diffFileTabId,
  dropPathInDock,
  EMPTY_WORKSPACE_DOCK,
  fileTabId,
  isCenterTabId,
  type CenterTab,
  MAX_CENTER_TABS,
  openDiffInDock,
  openFileInDock,
  remapPathInDock,
} from "../src/lib/client/workbench-dock.ts";
import { fileBuffers, filesMemory } from "../src/ui/files/filesMemory.ts";

describe("workbench-dock", () => {
  test("right sidebar toggles cleanly between Agent, Files, and Git", () => {
    const dock = createWorkbenchDock();
    assert.equal(dock.getSnapshot().rightTab, "agent");
    assert.equal(dock.getSnapshot().rightOpen, true);

    dock.toggleRight("files");
    assert.equal(dock.getSnapshot().rightTab, "files");
    assert.equal(dock.getSnapshot().rightOpen, true);

    // Clicking the already-active tab collapses the sidebar.
    dock.toggleRight("files");
    assert.equal(dock.getSnapshot().rightOpen, false);

    // Clicking another tab opens it directly to that tab.
    dock.toggleRight("git");
    assert.equal(dock.getSnapshot().rightTab, "git");
    assert.equal(dock.getSnapshot().rightOpen, true);
  });

  test("center file & diff tabs open, jump to line, close with fallback, and cap at MAX_CENTER_TABS", () => {
    let ws = openFileInDock(EMPTY_WORKSPACE_DOCK, "/r", "src/a.ts");
    assert.equal(ws.tabs.length, 1);
    assert.equal(ws.activeId, fileTabId("/r", "src/a.ts"));
    assert.equal(isCenterTabId(ws.activeId!), true);
    assert.equal(centerTabLabel(ws.tabs[0]!, false), "a.ts");
    assert.equal(centerTabLabel(ws.tabs[0]!, true), "● a.ts");

    // Re-opening with jumpLine bumps jumpSeq without duplicating the tab.
    ws = openFileInDock(ws, "/r", "src/a.ts", { jumpLine: 42 });
    assert.equal(ws.tabs.length, 1);
    assert.equal(ws.tabs[0]!.kind === "file" ? ws.tabs[0]!.jumpLine : 0, 42);
    assert.equal(ws.tabs[0]!.kind === "file" ? ws.tabs[0]!.jumpSeq : 0, 1);

    // learn-orca-paseo-3 ticket 01: a jump may name a column; a later jump without one clears it (the line's start again).
    const jump = (tab: CenterTab | undefined) => (tab?.kind === "file" ? [tab.jumpLine, tab.jumpColumn, tab.jumpSeq] : null);
    ws = openFileInDock(ws, "/r", "src/a.ts", { jumpLine: 42, jumpColumn: 5 });
    assert.deepEqual(jump(ws.tabs[0]), [42, 5, 2]);
    ws = openFileInDock(ws, "/r", "src/a.ts", { jumpLine: 7 });
    assert.deepEqual(jump(ws.tabs[0]), [7, undefined, 3]);

    ws = openDiffInDock(ws, "/r", { kind: "file", file: "src/a.ts", side: "staged" });
    ws = openDiffInDock(ws, "/r", { kind: "commit", hash: "abcdef1234567890", subject: "fix" });
    assert.equal(ws.tabs.length, 3);
    assert.equal(centerTabLabel(ws.tabs[1]!), "Δ a.ts");
    assert.equal(centerTabLabel(ws.tabs[2]!), "Δ abcdef1");

    // Closing the active tab focuses the previous tab; closing all returns activeId to null (terminal).
    ws = closeTabInDock(ws, diffCommitTabId("/r", "abcdef1234567890"));
    assert.equal(ws.activeId, diffFileTabId("/r", "src/a.ts"));
    ws = closeTabInDock(ws, diffFileTabId("/r", "src/a.ts"));
    assert.equal(ws.activeId, fileTabId("/r", "src/a.ts"));
    ws = closeTabInDock(ws, fileTabId("/r", "src/a.ts"));
    assert.equal(ws.activeId, null);

    // Opening more than MAX_CENTER_TABS trims the oldest tabs.
    let many = EMPTY_WORKSPACE_DOCK;
    for (let i = 0; i < MAX_CENTER_TABS + 4; i += 1) {
      many = openFileInDock(many, "/r", `f${i}.ts`);
    }
    assert.equal(many.tabs.length, MAX_CENTER_TABS);
  });

  test("remapPathInDock and dropPathInDock keep file & diff tabs synchronized across rename and delete", () => {
    let ws = openFileInDock(EMPTY_WORKSPACE_DOCK, "/r", "src/old.ts");
    ws = openDiffInDock(ws, "/r", { kind: "file", file: "src/old.ts" });
    ws = remapPathInDock(ws, "/r", "src", "lib");
    assert.equal(ws.tabs[0]!.kind === "file" ? ws.tabs[0]!.file : "", "lib/old.ts");
    assert.equal(ws.tabs[1]!.kind === "diff" && ws.tabs[1]!.target.kind === "file" ? ws.tabs[1]!.target.file : "", "lib/old.ts");
    assert.equal(ws.activeId, diffFileTabId("/r", "lib/old.ts"));

    ws = dropPathInDock(ws, "/r", "lib");
    assert.equal(ws.tabs.length, 0);
    assert.equal(ws.activeId, null);
  });
});

describe("fileBuffers multi-tab persistence", () => {
  test("preserves unsaved edits across rename and reports workspace dirty state", () => {
    const opened = openedFile("const x = 1;\n", 100);
    fileBuffers.set("h1", "w1", "/r", "src/a.ts", { opened, text: "const x = 2;\n", size: 13, loading: false, error: null });
    assert.equal(fileBuffers.isDirty("h1", "w1", "/r", "src/a.ts"), true);
    assert.equal(filesMemory.hasUnsaved("h1", "w1"), true);

    fileBuffers.remap("h1", "w1", "/r", "src/a.ts", "src/b.ts");
    assert.equal(fileBuffers.get("h1", "w1", "/r", "src/a.ts"), undefined);
    assert.equal(fileBuffers.get("h1", "w1", "/r", "src/b.ts")?.text, "const x = 2;\n");
    assert.equal(fileBuffers.isDirty("h1", "w1", "/r", "src/b.ts"), true);

    fileBuffers.dropPrefix("h1", "w1", "/r", "src");
    assert.equal(filesMemory.hasUnsaved("h1", "w1"), false);
  });
});

describe("diff-model", () => {
  test("parses unified hunks with old/new line numbers and pairs split rows", () => {
    const raw = [
      "diff --git a/a.ts b/a.ts",
      "--- a/a.ts",
      "+++ b/a.ts",
      "@@ -10,3 +10,4 @@ export function f() {",
      " keep",
      "-old line",
      "+new line 1",
      "+new line 2",
      " tail",
      "",
    ].join("\n");
    const lines = parseUnifiedDiff(raw);
    const body = lines.filter((l) => l.kind === "ctx" || l.kind === "add" || l.kind === "del");
    assert.deepEqual(
      body.map((l) => [l.kind, l.oldLine, l.newLine, l.text]),
      [
        ["ctx", 10, 10, "keep"],
        ["del", 11, null, "old line"],
        ["add", null, 11, "new line 1"],
        ["add", null, 12, "new line 2"],
        ["ctx", 12, 13, "tail"],
      ],
    );

    const split = buildSplitRows(lines).filter((r) => r.kind === "pair");
    assert.equal(split.length, 4);
    assert.equal(split[1]!.left?.kind, "del");
    assert.equal(split[1]!.right?.kind, "add");
    assert.equal(split[2]!.left?.kind, "empty");
    assert.equal(split[2]!.right?.text, "new line 2");
  });

  test("splits git.show header from patch body", () => {
    const raw = "commit 1234\nAuthor: Me\n\n    subject\n\n a.ts | 2 +-\ndiff --git a/a.ts b/a.ts\n@@ -1 +1 @@\n-a\n+b\n";
    const { header, patch } = splitCommitShow(raw);
    assert.match(header, /Author: Me/);
    assert.match(patch, /^diff --git a\/a\.ts/);
  });
});

describe("markdown-model & editor-lang", () => {
  test("parses headings, code fences, lists, tables, and strips unsafe link schemes", () => {
    const md = [
      "# Title",
      "",
      "Check [ok](https://example.com) and [xss](javascript:alert(1)) with `code`.",
      "",
      "| A | B |",
      "|---|---|",
      "| 1 | 2 |",
      "",
      "```ts",
      "const x = 1;",
      "```",
    ].join("\n");
    const blocks = parseMarkdown(md);
    assert.equal(blocks[0]!.kind, "heading");
    assert.equal(blocks[2]!.kind, "table");
    assert.equal(blocks[3]!.kind, "code");

    const spans = parseInline("Go [safe](https://en.wikipedia.org/wiki/Rust_(lang)) and [bad](javascript:void(0))");
    assert.ok(spans.some((s) => s.kind === "link" && s.href === "https://en.wikipedia.org/wiki/Rust_(lang)"));
    assert.ok(!spans.some((s) => s.kind === "link" && s.href.startsWith("javascript:")));
    assert.equal(spans.map((s) => s.text).join(""), "Go safe and bad");
  });

  test("detectEditorLang resolves common extensions and filenames", () => {
    assert.equal(detectEditorLang("src/app.tsx").id, "tsx");
    assert.equal(detectEditorLang("Cargo.toml").id, "toml");
    assert.equal(detectEditorLang("Dockerfile").id, "dockerfile");
    assert.equal(detectEditorLang("src/main.rs").id, "rust");
    assert.equal(detectEditorLang("README.md").id, "markdown");
    assert.equal(detectEditorLang("notes.unknown").id, "plain");
  });
});
