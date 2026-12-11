import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { agentEntryOf, agentProgramOf, agentTitle } from "../src/lib/client/agent-roster.ts";
import type { Terminal, TerminalMeta } from "../src/lib/model.ts";

const hc = (over: Partial<Terminal> = {}): Terminal =>
  ({ key: "hc:t1", id: "t1", backend: "hc", label: "t1", ...over }) as Terminal;
const tui = (over: Partial<Terminal> = {}): Terminal =>
  ({ key: "tui:w1:p1", id: "w1:p1", backend: "tui", label: "w1:p1", ...over }) as Terminal;
const meta = (over: Partial<TerminalMeta> = {}): TerminalMeta => ({ key: "k", ...over });

describe("agentProgramOf", () => {
  it("trusts the agent a backend reports", () => {
    assert.equal(agentProgramOf(tui(), meta({ agentName: "Claude" })), "claude");
    assert.equal(agentProgramOf(hc(), meta({ agentName: "codex" })), "codex");
  });

  it("finds a known agent program in an herdr-core terminal's argv", () => {
    assert.equal(agentProgramOf(hc(), meta({ argv: ["pi"] })), "pi");
    assert.equal(agentProgramOf(hc(), meta({ argv: ["C:\\tools\\codex.exe", "--yolo"] })), "codex");
    assert.equal(agentProgramOf(hc(), meta({ argv: ["node", "/usr/lib/node_modules/claude/cli.js"] })), "claude");
  });

  it("is null for a shell, an unknown program, or a Herdr pane with no agent entry", () => {
    assert.equal(agentProgramOf(hc(), meta({ argv: ["powershell.exe", "-NoExit"] })), null);
    assert.equal(agentProgramOf(hc(), meta({ argv: [] })), null);
    assert.equal(agentProgramOf(hc(), undefined), null);
    assert.equal(agentProgramOf(tui({ label: "pi" }), meta({ terminalTitle: "π - source" })), null);
  });
});

describe("agentEntryOf", () => {
  it("says what runs where: program, project folder, path and current work", () => {
    const entry = agentEntryOf(hc({ cwd: "D:\\Ecom", label: "pi" }), meta({ argv: ["pi"], name: "pi", terminalTitle: "npm config get cache" }));
    assert.deepEqual(entry, { program: "pi", project: "Ecom", path: "D:\\Ecom", activity: "npm config get cache" });
    assert.equal(agentTitle(entry!), "pi · Ecom");
  });

  it("drops a title that only repeats the agent and its project", () => {
    const entry = agentEntryOf(tui(), meta({ agentName: "pi", terminalTitle: "π - my_pi", foregroundCwd: "/home/bom/source/my_pi" }));
    assert.equal(entry?.project, "my_pi");
    assert.equal(entry?.path, "…/source/my_pi");
    assert.equal(entry?.activity, null);
  });

  it("names the place by a user's name, then the folder, then a real tab, then the space", () => {
    assert.equal(agentEntryOf(tui(), meta({ agentName: "pi", name: "reviewer", foregroundCwd: "/a/b" }))?.project, "reviewer");
    assert.equal(agentEntryOf(tui(), meta({ agentName: "pi", tabLabel: "1", workspaceLabel: "herdgate" }))?.project, "herdgate");
    assert.equal(agentEntryOf(tui(), meta({ agentName: "pi", tabLabel: "review", workspaceLabel: "herdgate" }))?.project, "review");
  });

  it("is only the program when nothing names the place", () => {
    const entry = agentEntryOf(hc({ label: "3" }), meta({ argv: ["claude"] }));
    assert.deepEqual(entry, { program: "claude", project: null, path: null, activity: null });
    assert.equal(agentTitle(entry!), "claude");
  });

  it("is null for a plain shell", () => {
    assert.equal(agentEntryOf(hc({ cwd: "E:\\work" }), meta({ argv: ["powershell.exe"] })), null);
  });
});
