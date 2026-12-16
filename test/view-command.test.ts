import assert from "node:assert/strict";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, renameSync, writeFileSync } from "node:fs";
import { createServer as httpServer } from "node:http";
import { createServer as socketServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { delimiter, join, win32 } from "node:path";
import { createInterface } from "node:readline";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import WebSocket from "ws";
import { findHerdr } from "../src/host/view.mjs";

const cli = join(import.meta.dirname, "../bin/herdgate.mjs");
const fixture = () => {
  const home = mkdtempSync(join(tmpdir(), "hg-view-"));
  const dist = join(home, "dist");
  mkdirSync(dist);
  for (const file of ["index.html", "manifest.webmanifest", "sw.js", "offline.html", "shell.json"]) {
    writeFileSync(join(dist, file), file === "index.html" ? "herdview fixture" : "{}");
  }
  const opened = join(home, "opened-url");
  // Even a no-open regression must not start the user's browser on this machine.
  writeFileSync(join(home, "xdg-open"), '#!/bin/sh\nprintf "%s\\n" "$1" > "$HG_TEST_OPENED"\n', { mode: 0o700 });
  const env = {
    ...process.env, HERDGATE_URL: undefined, HERDGATE_ROOM_TOKEN: undefined,
    HOME: home, USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home, XDG_RUNTIME_DIR: home, XDG_STATE_HOME: home,
    HC_SOCKET: undefined, HERDR_SOCKET_PATH: undefined, HERDVIEW_HERDR_BIN: undefined, HERDGATE_HERDR_BIN: undefined, HERDR_BIN_PATH: undefined,
    HERDGATE_VIEW_STATE: join(home, "state"), HERDGATE_VIEW_DIST: dist, HERDGATE_HERDVIEW_BACKENDS: "",
    PATH: `${home}${delimiter}${process.env.PATH ?? ""}`, HG_TEST_OPENED: opened,
  };
  const run = (...args: string[]) => spawnSync(process.execPath, [cli, "view", ...args], { env, cwd: home, encoding: "utf8", timeout: 10_000 });
  const start = (...args: string[]) => spawn(process.execPath, [cli, "view", ...args], { env, cwd: home, stdio: ["ignore", "pipe", "pipe"] });
  return { home, dist, env, run, start, opened, close: () => rmSync(home, { recursive: true, force: true }) };
};

test("view serves a web build and the local bridge without cloud or pairing", { timeout: 12_000 }, async () => {
  const f = fixture();
  const child = f.start("--foreground", "--port", "0", "--no-open");
  try {
    const url = await ready(child);
    const shell = await fetch(url, { signal: AbortSignal.timeout(3000) });
    assert.equal(shell.status, 200);
    assert.equal(shell.headers.get("set-cookie"), null);
    assert.equal(await shell.text(), "herdview fixture");
    const health = await fetch(`${url}herdview/health`, { signal: AbortSignal.timeout(3000) });
    assert.deepEqual(await health.json(), { ok: true, backends: [] });
    assert.equal(existsSync(f.opened), false);
  } finally {
    await terminate(child);
    f.close();
  }
});

test("view background outlives the launcher and can be inspected and stopped", { timeout: 18_000 }, async () => {
  const f = fixture();
  try {
    const launched = f.run("--background", "--port", "0", "--no-open");
    assert.equal(launched.status, 0, launched.error?.message ?? launched.stderr);
    const url = launched.stdout.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
    assert.ok(url);
    assert.equal((await fetch(url, { signal: AbortSignal.timeout(3000) })).status, 200);
    const status = f.run("status");
    assert.equal(status.status, 0, status.stderr);
    assert.ok(status.stdout.includes(`${url} (scope act)`));
    assert.ok(f.run("log").stdout.includes(`${url} (scope act)`));
    const duplicate = f.run("--foreground", "--port", "0", "--no-open");
    assert.notEqual(duplicate.status, 0);
    assert.match(duplicate.stderr, /already running|another view/);
    // Management stays usable if an update or uninstall removes the app shell from disk.
    const index = join(f.dist, "index.html");
    rmSync(index);
    try {
      const stopped = f.run("stop");
      assert.equal(stopped.status, 0, stopped.stderr);
    } finally { writeFileSync(index, "herdview fixture"); }
    await assert.rejects(fetch(url, { signal: AbortSignal.timeout(3000) }));
    assert.match(f.run("status").stdout, /stopped/);
    assert.match(f.run("log").stdout, /stopped/);
  } finally {
    f.run("stop");
    f.close();
  }
});

test("view launches the default browser with its own loopback URL", { skip: process.platform !== "linux", timeout: 16_000 }, async () => {
  const f = fixture();
  try {
    const launched = f.run("--background", "--port", "0");
    assert.equal(launched.status, 0, launched.stderr);
    for (let i = 0; !existsSync(f.opened) && i < 100; i++) await delay(20);
    assert.equal(readFileSync(f.opened, "utf8").trim(), launched.stdout.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0]);
  } finally {
    f.run("stop");
    f.close();
  }
});

test("view refuses conflicting flags, a missing web build and an occupied port", { timeout: 14_000 }, async () => {
  const f = fixture();
  const other = httpServer((_req, res) => res.end("another server"));
  try {
    other.listen(0, "127.0.0.1");
    await once(other, "listening");
    const { port } = other.address() as AddressInfo;
    for (const [pattern, args] of [
      [/conflicting/, ["--foreground", "--background"]], [/integer/, ["--port", "65536"]], [/full access/, ["--scope", "read"]],
      [/in use/, ["--port", String(port)]],
    ] as const) {
      const result = f.run("--no-open", ...args);
      assert.equal(result.status, 1, result.stderr);
      assert.match(result.stderr, pattern);
    }
    rmSync(join(f.dist, "shell.json"));
    const missing = f.run("--no-open");
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /missing Herdview web build.*shell\.json.*npm --prefix herdview run build/);
    assert.match(f.run("status").stdout, /stopped/);
    const stillUp = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(3000) });
    assert.equal(await stillUp.text(), "another server");
  } finally { other.close(); f.close(); }
});

// Dropped: the `read` half of this case (it asked for `act_required` on a write). The owner decided on 2026-12-04
// that the local view is not restricted, so `--scope` no longer exists; the bridge's `read` scope itself is still
// covered by herdview/test/core.test.ts and cloud-gateway.test.ts.
test("view gives full access to the same-origin WebSocket and nothing to other origins", { skip: process.platform === "win32", timeout: 15_000 }, async () => {
  const f = fixture();
  // The real TUI backend talks to this disposable NDJSON socket, never a user session.
  const calls: string[] = [];
  const socket = join(f.home, "fake.sock");
  const fake = socketServer((conn) => {
    const lines = createInterface({ input: conn });
    lines.once("line", (line) => {
      const { id, method } = JSON.parse(line);
      calls.push(method);
      conn.end(JSON.stringify({ id, result: { accepted: true } }) + "\n");
    });
  });
  Object.assign(f.env, { HERDR_SOCKET_PATH: socket, HERDGATE_HERDVIEW_BACKENDS: "tui", HERDVIEW_DEV_ORIGIN: "https://foreign.invalid" });
  try {
    fake.listen(socket);
    await once(fake, "listening");
    {
      const scope = "act";
      const child = f.start("--foreground", "--port", "0", "--no-open");
      try {
        const url = new URL(await ready(child));
        const endpoint = `ws://${url.host}/ws`;
        for (const origin of ["https://foreign.invalid", "null"]) {
          const rejected = new WebSocket(endpoint, { origin, handshakeTimeout: 2000 });
          await assert.rejects(once(rejected, "open"), /403/);
        }
        const ws = new WebSocket(endpoint, { origin: url.origin, handshakeTimeout: 2000 });
        try {
          await once(ws, "open", { signal: AbortSignal.timeout(3000) });
          const hello = await reply(ws, { v: 1, t: "hello" });
          assert.equal(hello.scope, scope);
          assert.deepEqual(hello.backends, [{ backend: "tui", online: true }]);
          assert.ok(calls.includes("ping"), "the socket is the temporary fixture");
          const outcome = await reply(ws, { v: 1, t: "frame", payload: { hv: 1, kind: "rpc", backend: "tui", id: "write", method: "pane.rename", params: { pane_id: "p1", label: "fixture" } } });
          assert.equal(outcome.payload.ok, true, JSON.stringify({ outcome, calls }));
          assert.equal(calls.filter((m) => m === "pane.rename").length, 1);
        } finally { ws.terminate(); }
      } finally { await terminate(child); }
    }
  } finally { fake.close(); f.close(); }
});

test("findHerdr: an explicit path decides, then the Windows pilot install (newest first), then PATH", (t) => {
  const home = mkdtempSync(join(tmpdir(), "hg-view-bin-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const sep = process.platform === "win32" ? "\\" : "/";
  const at = (...parts: string[]) => parts.join(sep);
  const exe = (rel: string, mode = 0o755) => { const file = at(home, rel); mkdirSync(join(file, ".."), { recursive: true }); writeFileSync(file, "#!/bin/sh\n"); chmodSync(file, mode); return file; };
  const asked = (answer: (file: string) => boolean) => { const seen: string[] = []; const runnable = (file: string) => { seen.push(file); return answer(file); }; return { seen, runnable }; };

  // On this host the real check runs: a non-executable file is skipped, a runnable one is found.
  const a = exe("a/herdr"), b = exe("b/herdr", 0o644), c = exe("c/herdr");
  assert.equal(findHerdr({ PATH: [at(home, "x"), join(home, "b"), join(home, "c")].join(delimiter) }), c);
  assert.equal(findHerdr({ PATH: [at(home, "a"), at(home, "b"), at(home, "c")].join(delimiter) }), a);
  assert.equal(findHerdr({ PATH: at(home, "b") }), null, "present but not runnable is not found");
  assert.equal(findHerdr({ PATH: "" }), null);
  assert.equal(findHerdr({ HERDVIEW_HERDR_BIN: c, HERDGATE_HERDR_BIN: a, PATH: at(home, "a") }), c, "Herdview's own variable first");
  assert.equal(findHerdr({ HERDGATE_HERDR_BIN: a, PATH: at(home, "c") }), a);
  assert.equal(findHerdr({ HERDVIEW_HERDR_BIN: join(home, "missing"), PATH: at(home, "a") }), null, "an explicit path is never second-guessed");

  // Windows: the order only (the check is injected, the host may not be Windows; the pilot folder is read
  // with this host's rules, which on Windows are the same).
  const local = join(home, "Local");
  for (const v of ["v0.9.5", "v0.9.10", "v0.9.9", "notes"]) mkdirSync(join(local, "HerdrPilot", v), { recursive: true });
  const pilot = (v: string) => join(local, "HerdrPilot", v, "herdr.exe");
  const order = asked(() => false);
  assert.equal(findHerdr({ LOCALAPPDATA: local, PATH: "D:\\tools;D:\\bin" }, "win32", order.runnable), null);
  assert.deepEqual(order.seen, [pilot("v0.9.10"), pilot("v0.9.9"), pilot("v0.9.5"), "D:\\tools\\herdr.exe", "D:\\bin\\herdr.exe"]);
  assert.equal(findHerdr({ LOCALAPPDATA: local, PATH: "D:\\bin" }, "win32", (file) => file === pilot("v0.9.5")), pilot("v0.9.5"));
  assert.equal(findHerdr({ PATH: "D:\\bin" }, "win32", (file) => file === "D:\\bin\\herdr.exe"), "D:\\bin\\herdr.exe", "no LOCALAPPDATA: PATH");
  assert.equal(findHerdr({ LOCALAPPDATA: join(home, "no-pilot"), PATH: "" }, "win32", () => true), null, "a missing pilot folder is not an error");
});

test("view offers the live native terminal when Herdr's executable is found, and says which it is", { skip: process.platform === "win32", timeout: 20_000 }, async () => {
  const f = fixture();
  const socket = join(f.home, "fake.sock");
  const fake = socketServer((conn) => {
    const lines = createInterface({ input: conn });
    lines.once("line", (line) => {
      const { id } = JSON.parse(line);
      conn.end(JSON.stringify({ id, result: { accepted: true } }) + "\n");
    });
  });
  const client = socketServer((conn) => conn.end()); // what the native check looks for beside the API socket
  const bin = join(f.home, "herdr"); // the fixture home is the whole PATH: nothing real can be found
  writeFileSync(bin, "#!/bin/sh\nexit 1\n", { mode: 0o700 });
  Object.assign(f.env, { HERDR_SOCKET_PATH: socket, HERDGATE_HERDVIEW_BACKENDS: "tui", PATH: f.home });
  const backendsOf = async (child: ChildProcess) => {
    const url = new URL(await ready(child));
    const ws = new WebSocket(`ws://${url.host}/ws`, { origin: url.origin, handshakeTimeout: 2000 });
    try {
      await once(ws, "open", { signal: AbortSignal.timeout(3000) });
      return (await reply(ws, { v: 1, t: "hello" })).backends as Array<{ backend: string; nativeTerminal?: true }>;
    } finally { ws.terminate(); }
  };
  try {
    fake.listen(socket);
    client.listen(join(f.home, "fake-client.sock"));
    await Promise.all([once(fake, "listening"), once(client, "listening")]);
    {
      const child = f.start("--foreground", "--port", "0", "--no-open");
      try {
        assert.deepEqual((await backendsOf(child)).map((b) => b.backend === "tui" ? { ...b } : b), [{ backend: "tui", online: true, nativeTerminal: true }]);
      } finally { await terminate(child); }
      assert.ok(readFileSync(join(f.home, "state", "view.log"), "utf8").includes(`Herdr: ${bin} (live terminals)`));
    }
    // The executable alone is not enough: Herdr's client socket must be listening beside the session's.
    await new Promise<void>((done) => client.close(() => done())); // Node unlinks the socket file with it
    assert.equal(existsSync(join(f.home, "fake-client.sock")), false);
    {
      const child = f.start("--foreground", "--port", "0", "--no-open");
      try {
        assert.deepEqual(await backendsOf(child), [{ backend: "tui", online: true }]);
      } finally { await terminate(child); }
      assert.ok(f.run("log").stdout.includes(`Herdr: ${bin}, but nothing answers on ${join(f.home, "fake-client.sock")} (Herdr's client socket) — panes are mirrors (no live stream, no resize on focus) until it does`));
    }
    rmSync(bin);
    {
      const child = f.start("--foreground", "--port", "0", "--no-open");
      try {
        assert.deepEqual(await backendsOf(child), [{ backend: "tui", online: true }], "no executable anywhere: the mirror, as before");
      } finally { await terminate(child); }
      const log = f.run("log").stdout;
      assert.match(log, /Herdr: not found — panes are mirrors \(no live stream, no resize on focus\); set HERDVIEW_HERDR_BIN to the Herdr TUI executable/);
    }
    writeFileSync(bin, "#!/bin/sh\nexit 1\n", { mode: 0o700 });
    Object.assign(f.env, { HERDVIEW_HERDR_BIN: join(f.home, "nowhere") });
    {
      const launched = f.run("--background", "--port", "0", "--no-open");
      assert.equal(launched.status, 0, launched.stderr);
      assert.match(launched.stdout, /Herdr: not found .* HERDVIEW_HERDR_BIN names no executable/);
      assert.match(f.run("status").stdout, /Herdr: not found .* HERDVIEW_HERDR_BIN names no executable/, "status repeats what the panes are");
      assert.equal(f.run("stop").status, 0);
    }
  } finally { fake.close(); client.close(); f.close(); }
});

test("herdgate --version prints the version of the herdgate that answered", () => {
  const version = JSON.parse(readFileSync(join(import.meta.dirname, "../package.json"), "utf8")).version as string;
  for (const flag of ["--version", "-v", "version"]) {
    const result = spawnSync(process.execPath, [cli, flag], { encoding: "utf8", timeout: 10_000 });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), version);
  }
  const extra = spawnSync(process.execPath, [cli, "--version", "now"], { encoding: "utf8", timeout: 10_000 });
  assert.equal(extra.status, 1);
  assert.match(extra.stderr, /usage: herdgate --version/);
});

// npm-pack-boot supplies the actual extracted package so the suite only builds one tarball.
const packedPackage = process.env.HG_TEST_PACKED_VIEW;
if (packedPackage) {
  test("packed view inputs contain only the required runtime, web assets and ws files", async () => {
    const installer = "../windows/install-cli.mjs";
    const { inputs }: { inputs(root: string): Promise<[string, string][]> } = await import(installer);
    const entries = new Map(await inputs(packedPackage));
    for (const name of ["src/host/view.mjs", "herdview/dist/index.html", "dist/view-runtime/herdview/server/bridge.js",
      "node_modules/ws/index.js", "node_modules/ws/wrapper.mjs", "node_modules/ws/package.json", "node_modules/ws/LICENSE", "node_modules/ws/lib/websocket-server.js"]) {
      assert.ok(entries.has(name), name);
    }
    for (const name of entries.keys()) {
      if (name.startsWith("node_modules/")) assert.match(name, /^node_modules\/ws\/(index\.js|wrapper\.mjs|package\.json|LICENSE|lib\/.+\.js)$/);
      if (name.startsWith("src/")) assert.equal(name, "src/host/view.mjs");
      if (name.startsWith("herdview/")) assert.ok(name.startsWith("herdview/dist/"));
    }
    assert.equal(JSON.parse(readFileSync(entries.get("node_modules/ws/package.json")!, "utf8")).license, "MIT");
    assert.match(readFileSync(entries.get("node_modules/ws/LICENSE")!, "utf8"), /Permission is hereby granted/);
  });

  test("packed view boots in npm and isolated per-user layouts", { timeout: 30_000 }, async () => {
    const f = fixture();
    try {
      const installRoot = join(f.home, "per user release");
      const staged = spawnSync(process.execPath, [join(packedPackage, "windows/install-cli.mjs"), "--root", installRoot, "--stage"], { encoding: "utf8", timeout: 10_000 });
      assert.equal(staged.status, 0, staged.stderr);
      const id = staged.stdout.match(/tui-[a-f0-9]{16}/)?.[0];
      assert.ok(id, staged.stdout);
      const stagedRelease = join(installRoot, "releases", id);
      // Prove that staging has severed its dependency on the npm install.
      const parked = `${packedPackage}.parked`;
      for (const root of [packedPackage, stagedRelease]) {
        const isolated = root === stagedRelease;
        if (isolated) renameSync(packedPackage, parked);
        const env = { ...f.env, HERDGATE_VIEW_DIST: undefined, NODE_PATH: undefined };
        const entry = join(root, "bin/herdgate.mjs");
        const run = (...args: string[]) => spawnSync(process.execPath, [entry, "view", ...args], { cwd: f.home, env, encoding: "utf8", timeout: 8000 });
        const child = spawn(process.execPath, [entry, "view", "--no-open", "--port", "0"], { cwd: f.home, env, stdio: ["ignore", "pipe", "pipe"] });
        try {
          const url = await ready(child);
          const shell = await fetch(url, { signal: AbortSignal.timeout(3000) });
          assert.equal(shell.status, 200);
          assert.equal(await shell.text(), readFileSync(join(root, "herdview/dist/index.html"), "utf8"));
          const health = await fetch(`${url}herdview/health`, { signal: AbortSignal.timeout(3000) });
          assert.deepEqual(await health.json(), { ok: true, backends: [] });
          const source = await fetch(`${url}herdview/vendor/tavrix/catalog.json`, { signal: AbortSignal.timeout(3000) });
          assert.equal(source.status, 410);
          assert.equal(source.headers.get("x-herdview-source"), "not-packaged");
          const ws = new WebSocket(`${url.replace("http:", "ws:")}ws`, { origin: new URL(url).origin });
          try {
            await once(ws, "open", { signal: AbortSignal.timeout(3000) });
            assert.equal((await reply(ws, { v: 1, t: "hello" })).scope, "act");
          } finally { ws.close(); }
          const status = run("status");
          assert.equal(status.status, 0, status.stderr);
          assert.ok(status.stdout.includes(url), status.stdout);
          const stop = run("stop");
          assert.equal(stop.status, 0, stop.stderr);
          if (child.exitCode === null) await once(child, "exit", { signal: AbortSignal.timeout(3000) });
        } finally {
          await terminate(child);
          if (isolated) renameSync(parked, packedPackage);
        }
      }
    } finally { f.close(); }
  });
}

async function reply(ws: WebSocket, data: object) {
  const received = once(ws, "message", { signal: AbortSignal.timeout(3000) });
  ws.send(JSON.stringify(data));
  const [frame] = await received;
  return JSON.parse(String(frame));
}

async function ready(child: ChildProcess): Promise<string> {
  let out = "", err = "";
  child.stdout?.on("data", (data) => { out += data; });
  child.stderr?.on("data", (data) => { err += data; });
  for (let i = 0; i < 100 && child.exitCode === null; i++) {
    const url = out.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
    if (url) return url;
    await delay(40);
  }
  assert.fail(`view never announced a loopback URL: ${out}${err}`);
}

async function terminate(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, "exit");
  child.kill("SIGTERM");
  const timer = setTimeout(() => child.kill("SIGKILL"), 1500).unref();
  try { await exited; } finally { clearTimeout(timer); }
}
