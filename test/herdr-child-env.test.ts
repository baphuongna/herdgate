import assert from "node:assert/strict";
import test from "node:test";
import { herdrChildEnv } from "../plugin/server/local.mjs";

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
