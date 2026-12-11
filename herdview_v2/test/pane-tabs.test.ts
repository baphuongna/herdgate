// Đợt 6–7: tab công cụ của Workbench (Git, Files) — mở từ menu ⋯ của pane, hiện/ẩn theo pane đang chọn.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { NO_PANE_TABS, closePaneTab, hidePaneTab, openPaneTab, openPaneTools, paneTabShown, showPaneTab } from "../src/lib/client/pane-tabs.ts";

const app = { cwd: "/r/app/src", title: "π - app" };

describe("pane tool tabs", () => {
  test("opening shows the tool over the pane that asked, and only there", () => {
    const tabs = openPaneTab(NO_PANE_TABS, "w1", "git", "tui:p1", app);
    assert.deepEqual(paneTabShown(tabs, "w1", "tui:p1"), { tool: "git", target: app });
    assert.equal(paneTabShown(tabs, "w1", "tui:p2"), null);
    assert.equal(paneTabShown(tabs, "w2", "tui:p1"), null);
    assert.equal(paneTabShown(tabs, undefined, "tui:p1"), null);
    assert.deepEqual(NO_PANE_TABS, { open: {}, shownFor: {} }, "the empty state is never changed");
  });

  test("a Herdr tab brings the terminal back; the tool tab stays to click again", () => {
    let tabs = openPaneTab(NO_PANE_TABS, "w1", "git", "tui:p1", app);
    tabs = hidePaneTab(tabs, "w1");
    assert.equal(paneTabShown(tabs, "w1", "tui:p1"), null);
    assert.deepEqual(tabs.open["w1"], { git: app });
    tabs = showPaneTab(tabs, "w1", "git", "tui:p3");
    assert.deepEqual(paneTabShown(tabs, "w1", "tui:p3"), { tool: "git", target: app });
  });

  test("Git and Files live side by side; the strip lists them Git first", () => {
    let tabs = openPaneTab(NO_PANE_TABS, "w1", "files", "tui:p1", app);
    tabs = openPaneTab(tabs, "w1", "git", "tui:p1", app);
    assert.deepEqual(openPaneTools(tabs, "w1").map((entry) => entry.tool), ["git", "files"]);
    tabs = showPaneTab(tabs, "w1", "files", "tui:p1");
    assert.equal(paneTabShown(tabs, "w1", "tui:p1")?.tool, "files");
    tabs = closePaneTab(tabs, "w1", "git");
    assert.equal(paneTabShown(tabs, "w1", "tui:p1")?.tool, "files", "closing a hidden tab keeps the shown one");
    tabs = closePaneTab(tabs, "w1", "files");
    assert.deepEqual(tabs, { open: {}, shownFor: {} });
  });

  test("show/hide/close on a missing tab change nothing", () => {
    const tabs = openPaneTab(NO_PANE_TABS, "w1", "git", "tui:p1", app);
    assert.equal(showPaneTab(tabs, "w1", "files", "tui:p1"), tabs);
    assert.equal(showPaneTab(tabs, "w1", "git", "tui:p1"), tabs, "already shown");
    assert.equal(closePaneTab(tabs, "w2", "git"), tabs);
    assert.equal(hidePaneTab(NO_PANE_TABS, "w1"), NO_PANE_TABS);
  });

  test("each workspace keeps its own tabs", () => {
    let tabs = openPaneTab(NO_PANE_TABS, "w1", "git", "tui:p1", app);
    tabs = openPaneTab(tabs, "w2", "git", "tui:q1", { cwd: "/r/lib", title: "lib" });
    tabs = closePaneTab(tabs, "w1", "git");
    assert.equal(paneTabShown(tabs, "w1", "tui:p1"), null);
    assert.deepEqual(paneTabShown(tabs, "w2", "tui:q1"), { tool: "git", target: { cwd: "/r/lib", title: "lib" } });
  });
});
