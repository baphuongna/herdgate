import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { herdrIsInside, herdrStatus, isolatedHerdrEnv, stopIsolatedHerdrServer } from "./herdr-isolated.helper.ts";

/** What a pane inside the owner's Herdr inherits — measured 2026-12-20 in the agent's own shell, where
 *  `HERDR_SOCKET_PATH` named the live server a probe then stopped (docs/DEV-LOOP.md, C49). */
const livePane: NodeJS.ProcessEnv = {
  PATH: "/usr/bin:/bin",
  HERDR_ENV: "1",
  HERDR_SOCKET_PATH: "/home/bom/.config/herdr/herdr.sock",
  HERDR_CLIENT_SOCKET_PATH: "/run/user/1000/herdr/cli.sock",
  HERDR_SESSION: "wR",
};
const four = ["HERDR_SOCKET_PATH", "HERDR_CLIENT_SOCKET_PATH", "HERDR_SESSION", "HERDR_ENV"];

test("an isolated Herdr env carries none of the four variables a pane inside Herdr inherits", () => {
  const dir = mkdtempSync(join(tmpdir(), "hg-iso-env-"));
  try {
    const env = isolatedHerdrEnv(dir, { HERDR_BIN_PATH: "/opt/herdr" }, livePane);
    for (const key of four) assert.equal(env[key], undefined, key);
    assert.equal(env.PATH, livePane.PATH);
    assert.equal(env.HERDR_BIN_PATH, "/opt/herdr");
    assert.equal(env.HOME, dir);
    assert.equal(env.XDG_CONFIG_HOME, join(dir, "config"));
    assert.equal(env.XDG_STATE_HOME, join(dir, "state"));
    assert.equal(env.XDG_DATA_HOME, join(dir, "data"));
    assert.equal(env.HERDR_CONFIG_PATH, join(dir, "config", "herdr", "config.toml"));
    // A caller that hands the live variables back in — as `extra`, or as the base — gets them stripped again.
    for (const again of [isolatedHerdrEnv(dir, livePane, { PATH: "/usr/bin" }), isolatedHerdrEnv(dir, {}, livePane)]) {
      for (const key of four) assert.equal(again[key], undefined, key);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("only a socket inside the harness's own directory counts as isolated", () => {
  assert.equal(herdrIsInside("/tmp/hg-iso-1", "/tmp/hg-iso-1/config/herdr/herdr.sock"), true);
  assert.equal(herdrIsInside("/tmp/hg-iso-1/", "/tmp/hg-iso-1/config/herdr/herdr.sock"), true);
  assert.equal(herdrIsInside("/tmp/hg-iso-1", "/home/bom/.config/herdr/herdr.sock"), false);
  assert.equal(herdrIsInside("/tmp/hg-iso-1", "/tmp/hg-iso-10/config/herdr/herdr.sock"), false, "a sibling directory is not inside");
  assert.equal(herdrIsInside("/tmp/hg-iso-1", null), false);
  assert.equal(herdrIsInside("/tmp/hg-iso-1", ""), false);
});

/** A stand-in `herdr`: answers `status server --json` with the socket in `<bin>.socket`, logs every `server stop`. */
function fakeHerdr(dir: string) {
  const bin = join(dir, "herdr");
  const log = `${bin}.log`;
  const answer = `${bin}.socket`;
  writeFileSync(bin, '#!/bin/sh\ncase "$1 $2" in\n  "status server") if [ -f "$0.socket" ]; then printf \'{"running":true,"socket":"%s"}\\n\' "$(cat "$0.socket")"; else printf \'{"running":false}\\n\'; fi ;;\n  "server stop") echo stop >> "$0.log" ;;\nesac\n');
  chmodSync(bin, 0o755);
  return { bin, log, say: (socket: string | null) => (socket ? writeFileSync(answer, socket) : rmSync(answer, { force: true })) };
}

test("the stop is refused while the environment's Herdr is the live one, and runs once it is the harness's own", async () => {
  const dir = mkdtempSync(join(tmpdir(), "hg-iso-stop-"));
  try {
    const fake = fakeHerdr(dir);
    const env = isolatedHerdrEnv(dir, {}, livePane);
    fake.say(livePane.HERDR_SOCKET_PATH as string); // what the status of the live server says
    assert.deepEqual(await herdrStatus(fake.bin, env, dir), { running: true, socket: "/home/bom/.config/herdr/herdr.sock" });
    assert.equal(await stopIsolatedHerdrServer(fake.bin, env, dir), false);
    fake.say(null); // a status that names no socket
    assert.equal(await stopIsolatedHerdrServer(fake.bin, env, dir), false);
    assert.throws(() => readFileSync(fake.log), "nothing ran against it");
    fake.say(join(dir, "config", "herdr", "herdr.sock"));
    assert.equal(await stopIsolatedHerdrServer(fake.bin, env, dir), true);
    assert.equal(readFileSync(fake.log, "utf8"), "stop\n");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a status that cannot be read stops nothing", async () => {
  const dir = mkdtempSync(join(tmpdir(), "hg-iso-none-"));
  try {
    assert.equal(await herdrStatus(join(dir, "no-such-herdr"), isolatedHerdrEnv(dir), dir), null);
    assert.equal(await stopIsolatedHerdrServer(join(dir, "no-such-herdr"), isolatedHerdrEnv(dir), dir), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// Opt-in: TEST_HERDR_BIN=/absolute/path/to/herdr node --test test/herdr-isolated-env.test.ts
// A real Herdr started from an environment that carries the live pane's variables: its server lives in a
// directory of its own, names a socket inside it, and stops through the helper — the live server is never named.
test("real Herdr: the server of an isolated env lives inside its directory, live-pane variables or not", { skip: !process.env.TEST_HERDR_BIN }, async () => {
  const bin = process.env.TEST_HERDR_BIN as string;
  const dir = mkdtempSync(join(tmpdir(), "hg-iso-real-"));
  const env = isolatedHerdrEnv(dir, {}, { ...process.env, ...livePane });
  let server: ReturnType<typeof spawn> | undefined;
  try {
    server = spawn(bin, ["server"], { env, cwd: dir, stdio: "ignore", detached: true });
    let status: Awaited<ReturnType<typeof herdrStatus>> = null;
    for (let i = 0; ; i++) {
      status = await herdrStatus(bin, env, dir);
      if (status?.running) break;
      if (i > 80) throw new Error("the isolated Herdr server did not start");
      await delay(150);
    }
    assert.ok(herdrIsInside(dir, status?.socket ?? null), `the server names ${status?.socket}, outside ${dir}`);
    assert.equal(await stopIsolatedHerdrServer(bin, env, dir), true);
    for (let i = 0; i < 40 && (await herdrStatus(bin, env, dir))?.running; i++) await delay(150);
    assert.notEqual((await herdrStatus(bin, env, dir))?.running, true, "the isolated server stopped");
  } finally {
    if (server && server.pid !== undefined && server.exitCode === null && server.signalCode === null) { try { process.kill(-server.pid, "SIGTERM"); } catch { /* already gone */ } }
    rmSync(dir, { recursive: true, force: true });
  }
});
