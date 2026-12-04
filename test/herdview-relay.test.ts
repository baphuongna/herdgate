// The publisher answers a Herdview page: `hv` frames go to the Herdview adapter (src/host/herdview.ts) through
// plugin/server/herdview-relay.mjs. Measured 04/12 on the real domain before this existed: pairing into the
// laptop's room was approved in 1–2 s, then "The host did not answer with a Herdview adapter hello".
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { WebSocketServer } from "ws";
import { createHerdviewRelay, herdviewModules, isHerdviewFrame, loadHerdviewAdapter, type HerdviewAdapterLike } from "../plugin/server/herdview-relay.mjs";
import { HerdviewAdapter } from "../src/host/herdview.ts";

const indexPath = join(import.meta.dirname, "..", "plugin", "server", "index.mjs");
const self = join(import.meta.dirname, "..", "plugin", "server", "herdview-relay.mjs");
const core = join(import.meta.dirname, "..", "herdview", "adapter", "index.ts");

async function until(what: () => boolean, ms = 4_000): Promise<void> {
  const end = Date.now() + ms;
  while (!what()) {
    if (Date.now() > end) throw new Error("timeout");
    await sleep(20);
  }
}

test("only a Herdview envelope is a Herdview frame: a numeric hv and a named kind", () => {
  assert.equal(isHerdviewFrame({ hv: 1, kind: "hello.ask" }), true);
  assert.equal(isHerdviewFrame({ hv: 1, kind: "rpc", backend: "tui", id: "r1", method: "session.snapshot", params: {} }), true);
  assert.equal(isHerdviewFrame({ op: "ping", n: 3 }), false, "the publisher's own payloads keep their handler");
  assert.equal(isHerdviewFrame({ op: "ssh.open" }), false);
  assert.equal(isHerdviewFrame({ hv: "1", kind: "hello.ask" }), false, "a string is not the protocol version");
  assert.equal(isHerdviewFrame({ hv: 1 }), false);
  assert.equal(isHerdviewFrame(null), false);
  assert.equal(isHerdviewFrame("hello"), false);
});

test("the relay gives the adapter the room's answers: frames go back to the same device with the device's scope", async () => {
  const sent: { device: string; frame: Record<string, unknown> }[] = [];
  const logs: string[] = [];
  const relay = await createHerdviewRelay({
    env: { HERDGATE_HERDVIEW_BACKENDS: "" },
    self,
    send: (device, frame) => void sent.push({ device, frame: frame as Record<string, unknown> }),
    scopeOf: (device) => (device === "act-device" ? "act" : device === "read-device" ? "read" : null),
    devices: () => [],
    log: (line) => void logs.push(line),
    allowAct: true,
    load: async () => ({ HerdviewAdapter, form: "source", core }),
  });
  assert.ok(relay);
  assert.match(logs.join("\n"), /herdview: adapter ready from the source runtime — backends none; no Herdr TUI backend/, "the relay says what it serves, and promises no terminal it has no backend for");
  void relay.onFrame("act-device", { hv: 1, kind: "hello.ask" });
  await until(() => sent.length === 1);
  assert.equal(sent[0].device, "act-device");
  const hello = sent[0].frame;
  assert.equal(hello.kind, "hello");
  assert.equal(hello.scope, "act", "the scope is the room's, not the adapter's default");
  assert.deepEqual(hello.backends, []);
  assert.equal(hello.attachReady, true);
  void relay.onFrame("stranger", { hv: 1, kind: "hello.ask" });
  void relay.onFrame("read-device", { hv: 1, kind: "hello.ask" });
  await until(() => sent.length === 3);
  assert.equal(sent[1].device, "stranger");
  assert.equal(sent[1].frame.scope, "read", "a device the room does not know is answered as read");
  assert.equal(sent[2].frame.scope, "read");
  void relay.onFrame("act-device", { hv: 1, kind: "nonsense" });
  await until(() => sent.length === 4);
  assert.match(String(sent[3].frame.message), /nonsense|unknown|not/i, "what the adapter cannot serve comes back as its error frame, never a throw");
  relay.stop();
});

test("no relay is a logged null, never a stopped publisher: off, a bad backend list, an install without the adapter", async () => {
  const quiet = { send: () => {}, scopeOf: () => null, devices: () => [] };
  const off: string[] = [];
  assert.equal(await createHerdviewRelay({ ...quiet, env: { HERDGATE_HERDVIEW: "0" }, log: (line) => void off.push(line) }), null);
  assert.deepEqual(off, ["herdview: off (HERDGATE_HERDVIEW=0)"]);
  const bad: string[] = [];
  assert.equal(await createHerdviewRelay({ ...quiet, env: { HERDGATE_HERDVIEW_BACKENDS: "tui,ftp" }, log: (line) => void bad.push(line), load: async () => ({ HerdviewAdapter, form: "source", core }) }), null);
  assert.match(bad.join("\n"), /HERDGATE_HERDVIEW_BACKENDS must be a comma list of hc,tui/);
  const bare = mkdtempSync(join(tmpdir(), "herdgate-no-runtime-"));
  const missing: string[] = [];
  try {
    // A plugin installed without the package around it: no compiled runtime, no source.
    assert.equal(await createHerdviewRelay({ ...quiet, self: join(bare, "plugin", "server", "index.mjs"), log: (line) => void missing.push(line) }), null);
  } finally {
    rmSync(bare, { force: true, recursive: true });
  }
  assert.match(missing.join("\n"), /no Herdview adapter in this install.*update herdgate/);
});

test("this install has the adapter: the compiled runtime when it was built, else the TS source", async () => {
  const forms = herdviewModules(self).map((candidate) => candidate.form);
  assert.deepEqual(forms, ["compiled", "source"], "compiled first — it is what the npm package ships");
  assert.ok(herdviewModules(self).every((candidate) => candidate.adapter.endsWith(/compiled/.test(candidate.form) ? "herdview.js" : "herdview.ts")));
  const loaded = await loadHerdviewAdapter({ self });
  assert.ok(loaded, "a checkout or an npm install always has one of the two");
  assert.equal(typeof loaded.HerdviewAdapter, "function");
  assert.ok(["compiled", "source"].includes(loaded.form));
  assert.equal(new loaded.HerdviewAdapter({ backends: [] }).info().name, "herdview");
});

test("the publisher answers a Herdview page through the room: hello.ask comes back as the adapter hello, the old payloads still work", { timeout: 30_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "herdgate-herdview-"));
  const http = createServer();
  const wss = new WebSocketServer({ server: http });
  http.listen(0, "127.0.0.1");
  await once(http, "listening");
  const addr = http.address();
  assert.ok(addr && typeof addr !== "string");
  writeFileSync(join(dir, "herdgate.env"), `HERDGATE_URL=http://127.0.0.1:${addr.port}\nHERDGATE_ROOM_TOKEN=test-token\n`);
  writeFileSync(join(dir, "settings.json"), JSON.stringify({ allowAct: true }));
  const env = {
    ...process.env,
    HERDR_PLUGIN_CONFIG_DIR: dir,
    HERDR_PLUGIN_STATE_DIR: dir,
    HERDGATE_SETTINGS: join(dir, "settings.json"),
    HERDGATE_PUBLISHER_CHILD: "1",
    HERDGATE_TUI_ONLY: "1",
    HERDGATE_HERDVIEW_BACKENDS: "",
    ...(process.env.HERDGATE_HERDVIEW === "0" ? { HERDGATE_HERDVIEW: "1" } : {}),
  };
  const stderr: string[] = [];
  const child = spawn(process.execPath, [indexPath, "serve"], { env, stdio: ["ignore", "ignore", "pipe"] });
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk: string) => void stderr.push(...chunk.split("\n").filter(Boolean)));
  const exited = once(child, "exit");
  try {
    const [ws, first] = await once(wss, "connection", { signal: AbortSignal.timeout(10_000) }).then(async ([socket]) => {
      const [raw] = await once(socket, "message", { signal: AbortSignal.timeout(5_000) });
      return [socket, JSON.parse(String(raw))] as const;
    });
    assert.equal(first.t, "hello");
    assert.equal(first.roomToken, "test-token");
    assert.ok(first.info.capabilities.includes("herdview"), `the host says it answers Herdview: ${JSON.stringify(first.info.capabilities)}`);
    assert.ok(first.info.capabilities.includes("act"), "and that act devices are allowed (the panel's switch)");
    // What the page's transport sends right after the Gate admitted it (herdview/src/lib/client/cloudTransport.ts).
    const answers: { device: string; payload: Record<string, unknown> }[] = [];
    ws.on("message", (raw: unknown) => {
      const m = JSON.parse(String(raw));
      if (m.t === "frame") answers.push({ device: m.device, payload: m.payload });
    });
    ws.send(JSON.stringify({ v: 1, t: "hello", roomId: "fixture", devices: [{ id: "d1", name: "page", scope: "act" }] }));
    ws.send(JSON.stringify({ v: 1, t: "frame", device: "d1", payload: { hv: 1, kind: "hello.ask" } }));
    // The publisher's own payloads keep their answers beside the new ones.
    ws.send(JSON.stringify({ v: 1, t: "frame", device: "d1", payload: { op: "ping", n: 7 } }));
    await until(() => answers.some((a) => a.payload.kind === "hello") && answers.some((a) => a.payload.op === "pong"), 12_000);
    const hello = answers.find((a) => a.payload.kind === "hello");
    assert.equal(hello?.device, "d1");
    assert.equal(hello?.payload.scope, "act", "the device's room scope reaches the page");
    assert.deepEqual(hello?.payload.backends, [], "no backend was asked for in this run");
    assert.equal(answers.find((a) => a.payload.op === "pong")?.payload.n, 7);
    await until(() => stderr.some((line) => /herdview: adapter ready/.test(line)), 5_000);
    assert.match(stderr.filter((line) => /herdview:/.test(line)).join("\n"), /adapter ready from the (compiled|source) runtime — backends none/, stderr.join("\n"));
    for (const client of wss.clients) client.terminate();
  } finally {
    child.kill("SIGTERM");
    await Promise.race([exited, sleep(3_000)]);
    if (child.exitCode === null) child.kill("SIGKILL");
    for (const client of wss.clients) client.terminate();
    wss.close();
    await new Promise<void>((resolve) => http.close(() => resolve()));
    rmSync(dir, { force: true, recursive: true });
  }
});

test("with HERDGATE_HERDVIEW=0 the publisher carries no Herdview capability and an hv frame gets no hello", { timeout: 30_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "herdgate-herdview-off-"));
  const http = createServer();
  const wss = new WebSocketServer({ server: http });
  http.listen(0, "127.0.0.1");
  await once(http, "listening");
  const addr = http.address();
  assert.ok(addr && typeof addr !== "string");
  writeFileSync(join(dir, "herdgate.env"), `HERDGATE_URL=http://127.0.0.1:${addr.port}\nHERDGATE_ROOM_TOKEN=test-token\n`);
  const env = { ...process.env, HERDR_PLUGIN_CONFIG_DIR: dir, HERDR_PLUGIN_STATE_DIR: dir, HERDGATE_SETTINGS: join(dir, "settings.json"), HERDGATE_PUBLISHER_CHILD: "1", HERDGATE_TUI_ONLY: "1", HERDGATE_HERDVIEW: "0" };
  const stderr: string[] = [];
  const child = spawn(process.execPath, [indexPath, "serve"], { env, stdio: ["ignore", "ignore", "pipe"] });
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk: string) => void stderr.push(...chunk.split("\n").filter(Boolean)));
  const exited = once(child, "exit");
  try {
    const [ws, first] = await once(wss, "connection", { signal: AbortSignal.timeout(10_000) }).then(async ([socket]) => {
      const [raw] = await once(socket, "message", { signal: AbortSignal.timeout(5_000) });
      return [socket, JSON.parse(String(raw))] as const;
    });
    assert.equal(first.t, "hello");
    assert.ok(!first.info.capabilities.includes("herdview"));
    const seen: string[] = [];
    ws.on("message", (raw: unknown) => {
      const m = JSON.parse(String(raw));
      seen.push(m.payload?.kind ?? m.payload?.op ?? m.t);
    });
    ws.send(JSON.stringify({ v: 1, t: "hello", roomId: "fixture", devices: [{ id: "d1", name: "page", scope: "act" }] }));
    ws.send(JSON.stringify({ v: 1, t: "frame", device: "d1", payload: { hv: 1, kind: "hello.ask" } }));
    await sleep(1_500);
    assert.ok(!seen.includes("hello"), `no adapter hello when off: ${JSON.stringify(seen)}`);
    await until(() => stderr.some((line) => /herdview: off/.test(line)), 3_000);
  } finally {
    child.kill("SIGTERM");
    await Promise.race([exited, sleep(3_000)]);
    if (child.exitCode === null) child.kill("SIGKILL");
    for (const client of wss.clients) client.terminate();
    wss.close();
    await new Promise<void>((resolve) => http.close(() => resolve()));
    rmSync(dir, { force: true, recursive: true });
  }
});
