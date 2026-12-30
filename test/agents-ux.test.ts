import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";

// Exercise public dispatch with no inherited session, no real Herdr binary and a disposable HOME.
function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "agents-ux-"));
  const bin = join(dir, "herdr");
  const calls = join(dir, "called");
  writeFileSync(bin, '#!/bin/sh\necho "$@" >> "$HOME/called"\nexit 1\n', { mode: 0o700 });
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const run = (args: string[], extra: NodeJS.ProcessEnv = {}, status = 0) => {
    const child = spawnSync(process.execPath, [join(import.meta.dirname, "../bin/herdgate.mjs"), "agents", ...args], {
      cwd: dir, encoding: "utf8", timeout: 10000,
      env: { HOME: dir, USERPROFILE: dir, HERDR_BIN_PATH: bin, SystemRoot: process.env.SystemRoot, ...extra },
    });
    assert.ifError(child.error);
    assert.equal(child.status, status, child.stderr);
    assert.equal(existsSync(calls), false, "offline commands must not contact Herdr");
    return status ? child.stderr : child.stdout;
  };
  return run;
}

test("Agents starts with a short chooser, retaining full and team-only references offline", t => {
  const run = fixture(t);
  const help = run([]);
  assert.equal(help, run(["--help"]));
  assert.ok(help.split("\n").length <= 20);
  assert.match(help, /Basic.*advisor.*committee.*handoff/);
  assert.match(help, /Advanced.*worktree/);
  assert.match(help, /Expert.*Teams.*off by default/);
  assert.match(help, /help .*all/);
  assert.match(run(["help", "basic"]), /advisor .*\n.*committee .*\n.*handoff @brief.md/);
  assert.match(run(["help", "advanced"]), /results --verify.*not project tests/);
  assert.match(run(["help", "expert"]), /config get enabled[\s\S]*approvals[\s\S]*can merge/);
  const teams = run(["team", "--help"]);
  assert.equal(teams, run(["help", "teams"]));
  assert.match(teams, /charter --name/);
  assert.doesNotMatch(teams, /snap restore/);
  assert.match(run(["help", "all"]), /snap restore[\s\S]*charter --name/);
  assert.match(run(["help", "typo"], {}, 1), /Use herdgate agents help/);
});

test("App shell or partial pane: point to the TUI and distinguish owner reads without leaking values", t => {
  const run = fixture(t);
  const app = { HC_TERMINAL_ID: "private-terminal", HERDR_APP_HOME: "private", HERDR_SOCKET_PATH: join(tmpdir(), "private.sock") };
  const result = JSON.parse(run(["context", "--json"], app));
  assert.equal(result.environment, "core-terminal");
  assert.equal(JSON.parse(run(["context", "--json"])).environment, "shell");
  assert.doesNotMatch(JSON.stringify(result), /private/);
  assert.equal(result.paneEnvironment, false);
  assert.deepEqual(result.missing, ["HERDR_ENV=1", "HERDR_PANE_ID", "HERDR_WORKSPACE_ID"]);
  for (const args of [["advisor", "private brief"], ["config", "get", "enabled"], ["ls"]]) {
    const error = run(args, app, 1);
    assert.match(error, /inside.*Herdr TUI pane.*App terminal/);
    assert.match(error, /ls --owner .*machine-wide read/);
    assert.doesNotMatch(error, /private|keybinding/);
  }
});

test("pane metadata is not a live check; invalid socket cannot pass as a TUI environment", t => {
  const run = fixture(t);
  const pane = { HC_TERMINAL_ID: "private", HERDR_ENV: "1", HERDR_PANE_ID: "private-pane", HERDR_WORKSPACE_ID: "private-workspace", HERDR_SOCKET_PATH: "relative" };
  assert.match(run(["ls"], pane, 1), /absolute HERDR_SOCKET_PATH/);
  pane.HERDR_SOCKET_PATH = join(tmpdir(), "private.sock");
  const text = run(["context"], pane);
  assert.match(text, /live session and plugin not checked.*herdgate agents ls/);
  assert.doesNotMatch(text, /private/);
  const result = JSON.parse(run(["context", "--json"], pane));
  assert.equal(result.environment, "tui-pane");
  assert.equal(result.paneEnvironment, true);
  assert.deepEqual(result.missing, []);
  assert.match(run(["context", "--bad"], pane, 1), /Use herdgate agents context/);
});
