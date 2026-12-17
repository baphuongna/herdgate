import assert from "node:assert/strict";
import type { SpawnOptions, spawn } from "node:child_process";
import test from "node:test";
import { herdrChildEnv } from "../plugin/server/common.mjs";
import { openTerminal } from "../plugin/server/mobile-tui-stream.mjs";
import { createSshBridge } from "../plugin/server/ssh.mjs";

const tokens = {
  HERDGATE_ROOM_TOKEN: "test-room-token",
  HERDGATE_ACCOUNT_TOKEN: "test-account-token",
  HERDGATE_BRIDGE_TOKEN: "test-bridge-token",
};

const publisherContext = {
  HERDGATE_PUBLISHER_CHILD: "1",
  HERDR_PLUGIN_STATE_DIR: "/test/publisher-state",
  HERDR_ENV: "1",
  HERDR_PANE_ID: "publisher-pane",
  HERDR_BIN_PATH: "/test/herdr",
  ...tokens,
};

const sessionEnv = {
  HERDR_SOCKET_PATH: "/test/herdr.sock",
  HERDR_SESSION: "inherited-session",
};

test("herdrChildEnv drops publisher variables case-insensitively and keeps the user's environment", () => {
  const userEnv = {
    ...sessionEnv,
    PATH: "/test/bin",
    HOME: "/test/home",
    USERPROFILE: "C:\\Users\\Test",
    APPDATA: "C:\\Users\\Test\\AppData\\Roaming",
    SSH_AUTH_SOCK: "/test/ssh.sock",
    LANG: "C.UTF-8",
    PYTHONPATH: "/test/lib",
    HERDR_ENV_LABEL: "user setting",
  };
  const env = Object.freeze({
    ...userEnv,
    ...publisherContext,
    hErDgAtE_Pi_Worker: "1",
    herdr_plugin_config_dir: "/test/publisher-config",
    HERDR_PLUGIN_ID: "dev.test.publisher",
    herdr_env: "1",
    herdr_pane_id: "publisher-pane",
    herdr_tab_id: "publisher-tab",
    HERDR_WORKSPACE_ID: "publisher-workspace",
    Herdr_Bin_Path: "/test/herdr",
  });
  assert.deepEqual(herdrChildEnv(env), userEnv);
});

test("herdrChildEnv applies extra after filtering and does not invent missing variables", () => {
  const env = Object.freeze({ HERDR_SESSION: "inherited-session", HERDR_ENV: "1" });
  const extra = { HERDR_SESSION: "bridge-session", HERDR_ENV: "explicit" };
  assert.deepEqual(herdrChildEnv(env, extra), extra);
});

function plantPublisherEnv() {
  const planted = { ...publisherContext, ...sessionEnv };
  const previous = Object.keys(planted).map((key) => [key, process.env[key]] as const);
  Object.assign(process.env, planted);
  return () => {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
}

function captureSpawn() {
  type Call = [string, string[], SpawnOptions];
  const calls: Call[] = [];
  const error = new Error("test spawn stub");
  const spawnImpl = (...args: Call) => { calls.push(args); throw error; };
  return { calls, error, spawnImpl: spawnImpl as unknown as typeof spawn };
}

function assertScrubbed(env: NodeJS.ProcessEnv | undefined, session: string) {
  assert.ok(env, "the child must get an explicit environment");
  for (const name of Object.keys(publisherContext)) {
    assert.equal(Object.hasOwn(env, name), false, `${name} must not reach the Herdr child`);
  }
  assert.equal(env.HERDR_SOCKET_PATH, sessionEnv.HERDR_SOCKET_PATH);
  assert.equal(env.HERDR_SESSION, session);
}

const herdrBin = "/opt/herdr/bin/herdr";
const hcBin = "/opt/herdr/bin/hc";
const bridgeSession = "bridge-session";
const bridgeArgs = ["--session", bridgeSession, "remote-client-bridge"];
const bridgeCmd = `printf '\n%s\n' 'herdr-remote-output-ready:1'\nexec ${herdrBin} ${bridgeArgs.join(" ")}`;

for (const { scope, cmd, bin, args, session } of [
  { scope: "act" as const, cmd: bridgeCmd, bin: herdrBin, args: bridgeArgs, session: bridgeSession },
  { scope: "read" as const, cmd: "hc connect", bin: hcBin, args: ["connect"], session: sessionEnv.HERDR_SESSION },
]) {
  test(`SSH bridge scrubs the environment for its ${scope} child (${args.at(-1)})`, () => {
    const restoreEnv = plantPublisherEnv();
    try {
      const { calls, spawnImpl } = captureSpawn();
      const bridge = createSshBridge({
        platform: "linux", session: bridgeSession, scopeOf: () => scope, send: () => {},
        resolveHerdrBin: () => herdrBin, resolve: () => hcBin, spawnImpl,
      });
      bridge.handle("device", { op: "ssh.open", ch: "c", cmd });
      assert.equal(calls.length, 1);
      const [childBin, childArgs, options] = calls[0];
      assert.deepEqual([childBin, childArgs], [bin, args]);
      assertScrubbed(options.env, session);
    } finally {
      restoreEnv();
    }
  });
}

test("SSH bridge keeps publisher context but not tokens for the mobile adapter script", () => {
  const restoreEnv = plantPublisherEnv();
  try {
    const script = "/local/mobile-tui-core.mjs";
    const { calls, spawnImpl } = captureSpawn();
    const bridge = createSshBridge({
      platform: "linux", session: bridgeSession, scopeOf: () => "read", send: () => {},
      tuiOnly: true, mobileTuiAdapter: { device: "phone", script }, spawnImpl,
    });
    bridge.handle("phone", { op: "ssh.open", ch: "c", cmd: "hc connect" });
    assert.equal(calls.length, 1);
    const [bin, args, { env }] = calls[0];
    assert.deepEqual([bin, args], [process.execPath, [script, "connect"]]);
    assert.ok(env);
    assert.equal(env.HERDGATE_PUBLISHER_CHILD, publisherContext.HERDGATE_PUBLISHER_CHILD);
    assert.equal(env.HERDR_BIN_PATH, publisherContext.HERDR_BIN_PATH);
    assert.equal(env.HERDR_SESSION, bridgeSession);
    for (const name of Object.keys(tokens)) assert.equal(Object.hasOwn(env, name), false, name);
  } finally {
    restoreEnv();
  }
});

test("openTerminal scrubs the Herdr terminal controller's environment", async () => {
  const restoreEnv = plantPublisherEnv();
  try {
    const { calls, error, spawnImpl } = captureSpawn();
    await assert.rejects(openTerminal(herdrBin, "w1:p1", 80, 24, spawnImpl), error);
    assert.equal(calls.length, 1);
    const [bin, args, options] = calls[0];
    assert.deepEqual([bin, args], [herdrBin, ["terminal", "session", "control", "w1:p1", "--takeover", "--cols", "80", "--rows", "24"]]);
    assertScrubbed(options.env, sessionEnv.HERDR_SESSION);
  } finally {
    restoreEnv();
  }
});

test("runHerdr hands Herdr the scrubbed environment: a CLI call that starts the server must not seed every pane with the publisher's", { skip: process.platform === "win32" }, async () => {
  const { mkdtempSync, rmSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { runHerdr } = await import("../plugin/server/common.mjs");
  const dir = mkdtempSync(join(tmpdir(), "hg-runherdr-"));
  const bin = join(dir, "herdr");
  writeFileSync(bin, "#!/bin/sh\nenv\n", { mode: 0o700 });
  const saved = { ...process.env };
  try {
    Object.assign(process.env, publisherContext, sessionEnv);
    const { stdout } = await runHerdr(bin, ["api", "snapshot"], { timeout: 5_000 });
    const names = stdout.split("\n").map(line => line.split("=", 1)[0]);
    for (const name of Object.keys(publisherContext)) assert.ok(!names.includes(name), `${name} reaches Herdr`);
    assert.match(stdout, /^HERDR_SOCKET_PATH=\/test\/herdr\.sock$/m, "the session's socket is kept");
    const explicit = await runHerdr(bin, [], { timeout: 5_000, env: { PATH: "/usr/bin:/bin", KEEP_ME: "1" } });
    assert.match(explicit.stdout, /^KEEP_ME=1$/m, "an explicit env is the caller's choice");
  } finally {
    for (const name of Object.keys(process.env)) if (!(name in saved)) delete process.env[name];
    Object.assign(process.env, saved);
    rmSync(dir, { recursive: true, force: true });
  }
});
