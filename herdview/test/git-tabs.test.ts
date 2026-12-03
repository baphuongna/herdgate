// Đợt 6: tab Git của Workbench — mở từ menu ⋯ của pane, hiện/ẩn theo pane đang chọn.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { NO_GIT_TABS, closeGitTab, gitTabShown, hideGitTab, openGitTab, showGitTab } from "../src/lib/client/git-tabs.ts";

const app = { cwd: "/r/app/src", title: "π - app" };

describe("git tabs", () => {
  test("opening shows Git over the pane that asked, and only there", () => {
    const tabs = openGitTab(NO_GIT_TABS, "w1", "tui:p1", app);
    assert.deepEqual(gitTabShown(tabs, "w1", "tui:p1"), app);
    assert.equal(gitTabShown(tabs, "w1", "tui:p2"), null);
    assert.equal(gitTabShown(tabs, "w2", "tui:p1"), null);
    assert.equal(gitTabShown(tabs, undefined, "tui:p1"), null);
    assert.deepEqual(NO_GIT_TABS, { open: {}, shownFor: {} }, "the empty state is never changed");
  });

  test("a Herdr tab brings the terminal back; the Git tab stays to click again", () => {
    let tabs = openGitTab(NO_GIT_TABS, "w1", "tui:p1", app);
    tabs = hideGitTab(tabs, "w1");
    assert.equal(gitTabShown(tabs, "w1", "tui:p1"), null);
    assert.deepEqual(tabs.open["w1"], app);
    tabs = showGitTab(tabs, "w1", "tui:p3");
    assert.deepEqual(gitTabShown(tabs, "w1", "tui:p3"), app);
  });

  test("closing removes the tab; show/hide/close on a missing tab change nothing", () => {
    const tabs = closeGitTab(openGitTab(NO_GIT_TABS, "w1", "tui:p1", app), "w1");
    assert.deepEqual(tabs, { open: {}, shownFor: {} });
    assert.equal(showGitTab(tabs, "w1", "tui:p1"), tabs);
    assert.equal(hideGitTab(tabs, "w1"), tabs);
    assert.equal(closeGitTab(tabs, "w1"), tabs);
  });

  test("each workspace keeps its own tab", () => {
    let tabs = openGitTab(NO_GIT_TABS, "w1", "tui:p1", app);
    tabs = openGitTab(tabs, "w2", "tui:q1", { cwd: "/r/lib", title: "lib" });
    tabs = closeGitTab(tabs, "w1");
    assert.equal(gitTabShown(tabs, "w1", "tui:p1"), null);
    assert.deepEqual(gitTabShown(tabs, "w2", "tui:q1"), { cwd: "/r/lib", title: "lib" });
  });
});
