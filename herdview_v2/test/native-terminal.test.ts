/*
 * What decides whether a Herdr pane is the live native terminal (Herdr's own frames, the PTY size a
 * focus leases) or the polled mirror: the backend advertises `nativeTerminal` only when it holds the
 * Herdr executable *and* Herdr's client socket is live beside the API socket, and the `herdr` child it
 * runs is told the socket the way Herdr on that platform reads it. Found 04/12/2026 on a Windows
 * machine running `herdgate view` 0.16.1: no executable was passed, every pane was a mirror (small
 * type, no resize on focus), and nothing said so. Since 2026-12-20 (observed pane ticket 02) a backend
 * with no runnable Herdr also says why in `status()` (`nativeTerminalOff`), says it once at start, and
 * the executable stays the host's explicit choice: the read-only lookups' variables do not turn it on.
 */

import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { clientSocketPath, herdrSocketPath, socketListed } from "../adapter/discovery.ts";
import { buildCore } from "../adapter/index.ts";
import { TuiBackend } from "../adapter/tui-backend.ts";
import { herdrClientEnv } from "../adapter/tui-terminal.ts";
import type { AttachParams, AttachStream } from "../adapter/types.ts";

const MARKER = "C:\\Users\\someone\\AppData\\Roaming\\herdr\\herdr.sock";
const CLIENT = "C:\\Users\\someone\\AppData\\Roaming\\herdr\\herdr-client.sock";
const PIPE_ROOT = "\\\\.\\pipe\\";
const closed = (server: Server) => new Promise<void>((done) => server.close(() => done()));

test("clientSocketPath: Herdr names `<socket>-client.sock` beside the API socket, with that platform's path rules", () => {
  assert.equal(clientSocketPath(`${PIPE_ROOT}${MARKER}`, "win32"), `${PIPE_ROOT}${CLIENT}`);
  assert.equal(clientSocketPath(MARKER, "win32"), CLIENT);
  assert.equal(clientSocketPath("/run/user/1000/herdr.sock", "linux"), "/run/user/1000/herdr-client.sock");
  assert.equal(clientSocketPath("/tmp/no-extension", "linux"), "/tmp/no-extension-client.sock");
});

test("socketListed: a Unix socket is a file of that kind; a plain file is not a live socket", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hv-native-"));
  const file = join(dir, "herdr-client.sock");
  writeFileSync(file, "<pid>:<nonce>"); // what the marker looks like on Windows
  assert.equal(socketListed(file, { platform: "linux" }), false);
  rmSync(file);
  const live = createServer();
  live.listen(file);
  t.after(async () => { await closed(live); rmSync(dir, { recursive: true, force: true }); });
  assert.equal(socketListed(file, { platform: "linux" }), true);
  assert.equal(socketListed(file, { platform: "darwin" }), true);
  assert.throws(() => socketListed(join(dir, "missing.sock"), { platform: "linux" }));
});

test("socketListed on Windows: the client pipe is found by name, in either form, ignoring case", () => {
  const pipes = () => [CLIENT, "herdr-core-someone-default.sock"];
  const windows = { platform: "win32" as const, pipes };
  assert.equal(socketListed(CLIENT, windows), true, "the marker file's path");
  assert.equal(socketListed(`${PIPE_ROOT}${CLIENT}`, windows), true, "the pipe path discovery answers");
  assert.equal(socketListed(CLIENT.toUpperCase(), windows), true, "pipe names ignore case");
  assert.equal(socketListed(CLIENT.replace("someone", "other"), windows), false);
  assert.equal(socketListed(CLIENT, { platform: "win32", pipes: () => [] }), false);
});

test("herdrSocketPath: the Windows client is told the marker file, never the pipe; elsewhere the socket itself", () => {
  assert.equal(herdrSocketPath(`${PIPE_ROOT}${MARKER}`, "win32"), MARKER);
  assert.equal(herdrSocketPath(MARKER, "win32"), MARKER);
  assert.equal(herdrSocketPath(`${PIPE_ROOT}${MARKER}`, "linux"), `${PIPE_ROOT}${MARKER}`);
  assert.equal(herdrSocketPath("/run/user/1000/herdr.sock", "linux"), "/run/user/1000/herdr.sock");
});

test("herdrClientEnv: elsewhere only what finds the session, plugin variables stripped; on Windows the profile folders and the marker path", () => {
  const base = {
    HOME: "/home/someone", PATH: "/usr/bin", XDG_CONFIG_HOME: "/home/someone/.config", XDG_STATE_HOME: "/home/someone/.local/state",
    HERDR_PLUGIN_ID: "dev.herdgate.host", HERDR_PLUGIN_STATE_DIR: "/injected", HERDR_SESSION: "other", LANG: "vi_VN.UTF-8",
  };
  assert.deepEqual(herdrClientEnv("/run/herdr.sock", base, "linux"), {
    HOME: "/home/someone", PATH: "/usr/bin", XDG_CONFIG_HOME: "/home/someone/.config", XDG_STATE_HOME: "/home/someone/.local/state", HERDR_SOCKET_PATH: "/run/herdr.sock",
  });
  const pc = {
    PATH: "C:\\Windows\\system32", PATHEXT: ".COM;.EXE", SystemRoot: "C:\\Windows", APPDATA: "C:\\Users\\someone\\AppData\\Roaming",
    LOCALAPPDATA: "C:\\Users\\someone\\AppData\\Local", USERPROFILE: "C:\\Users\\someone", TEMP: "C:\\Users\\someone\\AppData\\Local\\Temp",
    HERDR_PLUGIN_ID: "dev.herdgate.host", HERDGATE_HERDR_BIN: "C:\\elsewhere\\herdr.exe", LANG: "vi-VN",
  };
  assert.deepEqual(herdrClientEnv(`${PIPE_ROOT}${MARKER}`, pc, "win32"), {
    PATH: "C:\\Windows\\system32", PATHEXT: ".COM;.EXE", SystemRoot: "C:\\Windows", APPDATA: "C:\\Users\\someone\\AppData\\Roaming",
    LOCALAPPDATA: "C:\\Users\\someone\\AppData\\Local", USERPROFILE: "C:\\Users\\someone", TEMP: "C:\\Users\\someone\\AppData\\Local\\Temp",
    HERDR_SOCKET_PATH: MARKER,
  });
  // Absent variables stay absent (no `KEY=undefined` in a child's environment).
  assert.deepEqual(herdrClientEnv(MARKER, {}, "win32"), { HERDR_SOCKET_PATH: MARKER });
  assert.deepEqual(herdrClientEnv("/x.sock", {}, "linux"), { HERDR_SOCKET_PATH: "/x.sock" });
});

/** A Herdr API socket that answers every request, a `herdr` executable, and what the native check looks for beside the socket. */
function herdr(t: TestContext, { mode = 0o644, client = true }: { mode?: number; client?: boolean } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "hv-native-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const socketPath = join(dir, "herdr.sock");
  const server: Server = createServer((conn) => {
    let buffer = "";
    conn.setEncoding("utf8");
    conn.on("data", (chunk: string) => {
      buffer += chunk;
      for (let nl = buffer.indexOf("\n"); nl >= 0; nl = buffer.indexOf("\n")) {
        const { id } = JSON.parse(buffer.slice(0, nl));
        buffer = buffer.slice(nl + 1);
        conn.end(`${JSON.stringify({ id, result: { accepted: true } })}\n`);
      }
    });
  });
  server.listen(socketPath);
  t.after(() => closed(server));
  const terminalBin = join(dir, "herdr");
  writeFileSync(terminalBin, "#!/bin/sh\nexit 0\n");
  chmodSync(terminalBin, mode);
  if (client) {
    const live = createServer();
    live.listen(join(dir, "herdr-client.sock"));
    t.after(() => closed(live));
  }
  return { dir, socketPath, terminalBin };
}

const pane = { terminal: "tui:wW1:pP1", cols: 80, rows: 24, observe: true } satisfies AttachParams;
const sink = (): AttachStream & { calls: string[] } => {
  const calls: string[] = [];
  return { calls, push: () => calls.push("push"), acknowledge: () => calls.push("ack"), end: (reason) => calls.push(`end ${reason}`) };
};

test("status advertises the native terminal only with a runnable Herdr and a live client socket, and says when the Herdr is missing", async (t) => {
  const good = herdr(t, { mode: 0o755 });
  const a = new TuiBackend({ socketPath: good.socketPath, terminalBin: good.terminalBin });
  t.after(() => a.close());
  assert.deepEqual(await a.status(), { online: true, nativeTerminal: true });

  const noClient = herdr(t, { mode: 0o755, client: false });
  const b = new TuiBackend({ socketPath: noClient.socketPath, terminalBin: noClient.terminalBin });
  t.after(() => b.close());
  assert.deepEqual(await b.status(), { online: true }, "no client socket: the pane stays a mirror, and the words stay general (Herdr's server is down)");

  const notRunnable = herdr(t);
  const c = new TuiBackend({ socketPath: notRunnable.socketPath, terminalBin: notRunnable.terminalBin });
  t.after(() => c.close());
  assert.deepEqual(await c.status(), { online: true, nativeTerminalOff: "no_herdr_bin" }, "a Herdr this user may not run is no Herdr, and the page is told");

  const none = herdr(t, { mode: 0o755 });
  const d = new TuiBackend({ socketPath: none.socketPath });
  t.after(() => d.close());
  assert.deepEqual(await d.status(), { online: true, nativeTerminalOff: "no_herdr_bin" }, "no executable given at all (what `herdgate view` 0.16.1 did, and 7475 until 2026-12-20)");
});

test("a backend given no Herdr terminal binary says so once at start and in the refusal", async (t) => {
  const lines: string[] = [];
  const h = herdr(t, { mode: 0o755 });
  const backend = new TuiBackend({ socketPath: h.socketPath, log: (line) => lines.push(line) });
  t.after(() => backend.close());
  assert.deepEqual(lines, ["tui: native terminals are off — this bridge was given no Herdr terminal binary (HERDVIEW_HERDR_BIN); every Herdr pane will say so"]);
  const stream = sink();
  await assert.rejects(backend.openAttach("device", pane, stream), (error: unknown) => {
    const { code, message } = error as { code?: string; message?: string };
    return code === "native_pane_unavailable" && /HERDVIEW_HERDR_BIN/.test(message ?? "");
  });
  assert.deepEqual(stream.calls, []);
});

test("the native terminal stays the host's explicit choice: the lookups' variables and ~/.local/bin do not turn it on", async (t) => {
  const h = herdr(t, { mode: 0o755 });
  const names = ["HERDVIEW_HERDR_BIN", "HERDGATE_HERDR_BIN", "HERDR_BIN_PATH"] as const;
  const saved = { ...process.env };
  t.after(() => { for (const name of names) { if (saved[name] === undefined) delete process.env[name]; else process.env[name] = saved[name]; } });
  delete process.env.HERDVIEW_HERDR_BIN;
  // What a bridge started from an agent's shell inherits (the plugin's environment).
  process.env.HERDGATE_HERDR_BIN = h.terminalBin;
  process.env.HERDR_BIN_PATH = h.terminalBin;
  const build = () => { const core = buildCore({ backends: ["tui"], hcSocketPath: null, tuiSocketPath: h.socketPath, attention: false }); t.after(() => core.close()); return core; };
  assert.deepEqual((await build().hello("act")).backends, [{ backend: "tui", online: true, nativeTerminalOff: "no_herdr_bin" }], "the lookups find Herdr; the pane still waits for the host's word");
  process.env.HERDVIEW_HERDR_BIN = h.terminalBin;
  assert.deepEqual((await build().hello("act")).backends, [{ backend: "tui", online: true, nativeTerminal: true }], "said, it is on");
});

test("without the native terminal a pane cannot be attached: the device is told, nothing is pushed", async (t) => {
  const h = herdr(t, { mode: 0o755, client: false });
  const backend = new TuiBackend({ socketPath: h.socketPath, terminalBin: h.terminalBin });
  t.after(() => backend.close());
  const stream = sink();
  await assert.rejects(backend.openAttach("device", pane, stream), (error: unknown) => (error as { code?: string }).code === "native_pane_unavailable");
  assert.deepEqual(stream.calls, []);
});

test("on Windows the same check reads the client pipe by name (the branch, run on any host)", async (t) => {
  const h = herdr(t, { mode: 0o755, client: true });
  const client = clientSocketPath(h.socketPath, "win32");
  const windows = { platform: "win32" as const, pipes: () => [client.toUpperCase()] };
  const live = new TuiBackend({ socketPath: h.socketPath, terminalBin: h.terminalBin, ...windows });
  t.after(() => live.close());
  assert.deepEqual(await live.status(), { online: true, nativeTerminal: true });

  const gone = new TuiBackend({ socketPath: h.socketPath, terminalBin: h.terminalBin, platform: "win32", pipes: () => [] });
  t.after(() => gone.close());
  assert.deepEqual(await gone.status(), { online: true }, "Herdr not listening on its client pipe: a mirror, nothing is spawned");
  const stream = sink();
  await assert.rejects(gone.openAttach("device", pane, stream), (error: unknown) => (error as { code?: string }).code === "native_pane_unavailable");
  assert.deepEqual(stream.calls, []);
});
