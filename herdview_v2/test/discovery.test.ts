/* Discovery tests use file markers only: the resolver checks existence, not socket type. */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { test, type TestContext } from "node:test";
import { hcSocketPath, herdrCliPath, tuiSocketPath, type DiscoverOptions } from "../adapter/discovery.ts";

function world(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "hv-disc-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, "home");
  const runtimeRoot = join(root, "runtime");
  const env: NonNullable<DiscoverOptions["env"]> = {};
  const touch = (file: string, value = ""): string => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, value);
    return file;
  };
  // No live pipe leaks in: the host running the tests may have a real hc listening.
  return { root, options: { home, env, runtimeRoot, pipes: () => [] as string[] }, home, env, runtimeRoot, touch };
}

test("hc: explicit path, runtime, state, then config; missing candidates are skipped", (t) => {
  const { root, options, home, env, runtimeRoot, touch } = world(t);
  const given = touch(join(root, "given.sock"));
  const runtime = touch(join(runtimeRoot, "herdr-core", "default.sock"));
  const state = touch(join(home, ".local", "state", "herdr-core", "default", "default.sock"));
  const configured = touch(join(root, "configured.sock")).split(sep).join("/");
  touch(join(home, ".config", "herdr-core", "config.toml"), `other = "x"\nsocket = ${JSON.stringify(configured)}\n`);
  env.HC_SOCKET = given;
  for (const expected of [given, runtime, state, configured]) {
    assert.equal(hcSocketPath(options), expected);
    rmSync(expected);
  }
  assert.equal(hcSocketPath(options), null);
});

test("hc: a named session with XDG runtime and state overrides", (t) => {
  const { root, options, env, runtimeRoot, touch } = world(t);
  env.HC_SESSION = "work";
  env.XDG_RUNTIME_DIR = join(root, "xdg-runtime");
  env.XDG_STATE_HOME = join(root, "xdg-state");
  const runtime = touch(join(env.XDG_RUNTIME_DIR, "herdr-core", "work.sock"));
  touch(join(runtimeRoot, "herdr-core", "work.sock"));
  const state = touch(join(env.XDG_STATE_HOME, "herdr-core", "work", "work.sock"));
  assert.equal(hcSocketPath(options), runtime);
  rmSync(runtime);
  assert.equal(hcSocketPath(options), state);
  rmSync(state);
  assert.equal(hcSocketPath(options), null);
});

test("hc: a missing home and explicitly disabled runtime return null", (t) => {
  const { options } = world(t);
  assert.equal(hcSocketPath({ ...options, runtimeRoot: null }), null);
});

test("tui: explicit path, named session, then default; missing candidates are skipped", (t) => {
  const { root, options, home, env, touch } = world(t);
  const given = touch(join(root, "herdr.sock"));
  const session = touch(join(home, ".config", "herdr", "sessions", "work", "herdr.sock"));
  const fallback = touch(join(home, ".config", "herdr", "herdr.sock"));
  assert.equal(tuiSocketPath(options), fallback);
  env.HERDR_SOCKET_PATH = given;
  env.HERDR_SESSION = "work";
  for (const expected of [given, session, fallback]) {
    assert.equal(tuiSocketPath(options), expected);
    rmSync(expected);
  }
  assert.equal(tuiSocketPath(options), null);
});

test("hc on Windows: the per-user named pipe, found by listing the pipe namespace", (t) => {
  const { options, env } = world(t);
  const win = { ...options, platform: "win32" as const, user: "bom" };
  const pipeRoot = String.raw`\\.\pipe\ `.trim();
  assert.equal(hcSocketPath({ ...win, pipes: () => ["herdr-core-bom-default.sock", "other"] }), `${pipeRoot}herdr-core-bom-default.sock`);
  assert.equal(hcSocketPath({ ...win, pipes: () => ["herdr-core-someone-default.sock"] }), null, "another account's pipe is not ours");
  env.HC_SESSION = "work";
  assert.equal(hcSocketPath({ ...win, pipes: () => ["herdr-core-bom-work.sock"] }), `${pipeRoot}herdr-core-bom-work.sock`);
  env.HC_SOCKET = `${pipeRoot}custom.sock`;
  assert.equal(hcSocketPath({ ...win, pipes: () => ["custom.sock", "herdr-core-bom-work.sock"] }), `${pipeRoot}custom.sock`);
});

test("hc off Windows never looks for a pipe", (t) => {
  const { options } = world(t);
  assert.equal(hcSocketPath({ ...options, platform: "linux", user: "bom", pipes: () => ["herdr-core-bom-default.sock"] }), null);
});

test("tui on Windows: %APPDATA%\herdr before the Unix layout", (t) => {
  const { root, options, env, touch } = world(t);
  env.APPDATA = join(root, "AppData", "Roaming");
  const win = { ...options, platform: "win32" as const };
  const fallback = touch(join(env.APPDATA, "herdr", "herdr.sock"));
  assert.equal(tuiSocketPath(win), fallback);
  env.HERDR_SESSION = "work";
  const session = touch(join(env.APPDATA, "herdr", "sessions", "work", "herdr.sock"));
  assert.equal(tuiSocketPath(win), session);
  assert.equal(tuiSocketPath({ ...options, platform: "linux" }), null, "APPDATA means nothing off Windows");
});

test("tui on Windows: the pipe named after the socket path wins over the marker file", (t) => {
  const { root, options, env, touch } = world(t);
  env.APPDATA = join(root, "AppData", "Roaming");
  const marker = touch(join(env.APPDATA, "herdr", "herdr.sock"), "7632:1795531950217107500");
  const pipeRoot = String.raw`\\.\pipe\ `.trim();
  const win = { ...options, platform: "win32" as const };
  assert.equal(tuiSocketPath({ ...win, pipes: () => [marker] }), `${pipeRoot}${marker}`);
  assert.equal(tuiSocketPath({ ...win, pipes: () => [] }), marker, "no live pipe: the file as before");
});

test("herdrCliPath: an explicit variable, else PATH, else Herdr's install location — which systemd's PATH leaves out", () => {
  const home = "/home/u";
  const local = "/home/u/.local/bin/herdr";
  const only = (...files: string[]) => (file: string) => files.includes(file);
  assert.equal(herdrCliPath({ env: { PATH: "/usr/bin:/bin" }, home, platform: "linux", runnable: only(local) }), local, "the systemd case");
  assert.equal(herdrCliPath({ env: { PATH: "/opt/h:/usr/bin" }, home, platform: "linux", runnable: only("/opt/h/herdr", local) }), "/opt/h/herdr", "PATH first");
  assert.equal(herdrCliPath({ env: { HERDR_BIN_PATH: "/x/herdr", PATH: "/opt/h" }, home, platform: "linux", runnable: only("/x/herdr", "/opt/h/herdr") }), "/x/herdr");
  assert.equal(herdrCliPath({ env: { HERDVIEW_HERDR_BIN: "/gone", PATH: "/opt/h" }, home, platform: "linux", runnable: only("/opt/h/herdr") }), null, "an explicit path is never second-guessed");
  assert.equal(herdrCliPath({ env: { PATH: "" }, home, platform: "linux", runnable: only() }), null);
  assert.equal(herdrCliPath({ env: { PATH: "C:\\h" }, home, platform: "win32", runnable: only(local, "C:\\h\\herdr.exe") }), "C:\\h\\herdr.exe");
});
