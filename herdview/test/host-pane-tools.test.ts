import { test } from "node:test";
import assert from "node:assert/strict";
import { createHostPaneTabs } from "../src/lib/client/host-pane-tabs.ts";
import { openPaneTab, paneTabShown } from "../src/lib/client/pane-tabs.ts";
import { filesMemory } from "../src/components/files/filesMemory.ts";

test("tool tabs isolate identical workspace and pane keys by host", () => {
  const store = createHostPaneTabs();
  store.set("A", openPaneTab(store.get("A"), "w8", "git", "p1", { cwd: "/a", title: "A" }));
  assert.equal(paneTabShown(store.get("B"), "w8", "p1"), null);
  store.set("B", openPaneTab(store.get("B"), "w8", "git", "p1", { cwd: "/b", title: "B" }));
  assert.equal(paneTabShown(store.get("A"), "w8", "p1")?.target.cwd, "/a");
  assert.equal(paneTabShown(store.get("B"), "w8", "p1")?.target.cwd, "/b");
});

test("file drafts and forget are isolated by host and workspace", () => {
  const draft = { expanded: [], folder: "", file: "file", opened: { text: "original", eol: "\n" as const, mtimeMs: 1 }, text: "A" };
  filesMemory.set("A", "w8", "/same", draft);
  filesMemory.set("B", "w8", "/same", { ...draft, text: "original" });
  assert.equal(filesMemory.get("A", "w8", "/same")?.text, "A");
  assert.equal(filesMemory.hasUnsaved("A", "w8"), true);
  assert.equal(filesMemory.hasUnsaved("B", "w8"), false);
  filesMemory.forget("A", "w8");
  assert.equal(filesMemory.hasUnsaved("A", "w8"), false);
  assert.equal(filesMemory.get("A", "w8", "/same"), undefined);
  assert.equal(filesMemory.get("B", "w8", "/same")?.text, "original");
  filesMemory.forget("B", "w8");
});
