import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { paneLabel, shortPath, untitledNumber } from "../src/lib/client/pane-label.ts";
import type { Terminal, TerminalMeta } from "../src/lib/model.ts";

const term = (over: Partial<Terminal> = {}): Terminal =>
  ({ key: "hc:t1", id: "t1", backend: "hc", label: "t1", ...over }) as Terminal;
const meta = (over: Partial<TerminalMeta> = {}): TerminalMeta => ({ key: "hc:t1", ...over });

describe("shortPath", () => {
  it("keeps the last two segments of a long path", () => {
    assert.equal(shortPath("/home/bom/source/my_pi"), "…/source/my_pi");
  });
  it("leaves a short or home-relative path alone", () => {
    assert.equal(shortPath("~/source"), "~/source");
    assert.equal(shortPath("/tmp"), "/tmp");
  });
  it("handles Windows paths", () => {
    assert.equal(shortPath("E:\\work\\AI\\herdgate"), "…\\AI\\herdgate");
  });
});

describe("paneLabel", () => {
  it("turns a shell prompt title into the folder and its parent", () => {
    const label = paneLabel(term({ label: "bom@bom-Inspiron-7559: ~/source/my_pi" }));
    assert.deepEqual(label, { primary: "my_pi", secondary: "~/source" });
  });

  it("names the home folder by its tilde", () => {
    assert.deepEqual(paneLabel(term({ label: "me@box: ~" })), { primary: "~", secondary: null });
  });

  it("turns an executable path into its program name, with the cwd underneath", () => {
    const label = paneLabel(
      term({ backend: "tui", label: "w1:p1", id: "w1:p1" }),
      meta({ terminalTitle: "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe", foregroundCwd: "E:\\work\\AI\\herdgate" }),
    );
    assert.deepEqual(label, { primary: "powershell", secondary: "…\\AI\\herdgate" });
  });

  it("prefers the agent name over a bare number or shell", () => {
    const label = paneLabel(term({ backend: "tui", label: "w2:p1", id: "w2:p1" }), meta({ tabLabel: "1", agentName: "claude", foregroundCwd: "/srv/app" }));
    assert.deepEqual(label, { primary: "claude", secondary: "/srv/app" });
  });

  it("falls back to the cwd folder when the title is only a number", () => {
    const label = paneLabel(term({ backend: "tui", label: "w2:p1", id: "w2:p1" }), meta({ tabLabel: "1", foregroundCwd: "/home/me/vetc-portal" }));
    assert.deepEqual(label, { primary: "vetc-portal", secondary: "/home/me" });
  });

  it("keeps a real title and an explicit name as they are", () => {
    assert.equal(paneLabel(term({ backend: "tui", label: "x" }), meta({ terminalTitle: "π - herdgate" })).primary, "π - herdgate");
    assert.deepEqual(paneLabel(term(), meta({ name: "hg-advisor", foregroundCwd: "/a/b/c" })), { primary: "hg-advisor", secondary: "…/b/c" });
  });

  it("never returns an empty name", () => {
    assert.equal(paneLabel(term({ label: "   " })).primary, "t1");
  });

  it("marks a pane with nothing to go by as untitled, with its number", () => {
    const bare = paneLabel(term({ backend: "tui", label: "w2:p1", id: "w2:p1" }), meta({ tabLabel: "1" }));
    assert.deepEqual(bare, { primary: "1", secondary: null, untitled: true });
    const leaked = paneLabel(term({ backend: "tui", label: "wG:p3", id: "laptop/wG:p3" }));
    assert.equal(leaked.untitled, true);
    assert.equal(untitledNumber(leaked.primary), 3);
    assert.equal(untitledNumber("shell"), null);
  });
});
