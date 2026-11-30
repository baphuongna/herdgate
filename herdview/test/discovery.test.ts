/* Discovery tests use file markers only: the resolver checks existence, not socket type. */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { test, type TestContext } from "node:test";
import { hcSocketPath, tuiSocketPath, type DiscoverOptions } from "../adapter/discovery.ts";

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
  return { root, options: { home, env, runtimeRoot }, home, env, runtimeRoot, touch };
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
