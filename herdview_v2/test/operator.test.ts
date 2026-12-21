import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import WebSocket from "ws";
import { HerdviewCore } from "../adapter/core.ts";
import { createOperator } from "../server/operator.ts";
import { decode, encode } from "../src/lib/protocol/envelope.ts";
import { GIT_READ_METHODS, GIT_WRITE_METHODS } from "../src/lib/protocol/git.ts";
import { HC_READ_METHODS, HC_WRITE_METHODS, TUI_READ_METHODS, TUI_WRITE_METHODS } from "../src/lib/protocol/hv.ts";
import { SUBAGENT_READ_METHODS, SUBAGENT_WRITE_METHODS } from "../src/lib/protocol/subagents.ts";
import { FakeBackend, stubHandler } from "./helpers.ts";

const origin = "https://operator.example.test";
const password = "fixture-" + "a".repeat(32);
const host = new URL(origin).host;
const forwarded = { host, "cf-visitor": '{"scheme":"https"}', "x-forwarded-proto": "https" };

test("Cloudflare operator grants terminal writes only after a fresh login; logout revokes the socket", { timeout: 6000 }, async (t) => {
  const tui = new FakeBackend("tui");
  const dir = mkdtempSync(join(tmpdir(), "hv-operator-"));
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "index.html"), "<title>Private fixture</title>");
  writeFileSync(join(dir, "assets/index-abcdefgh.js"), "console.log('fixture');");
  // One build and vendor tree, served through the authentication gate without caching.
  writeFileSync(join(dir, "manifest.webmanifest"), '{"name":"fixture"}');
  writeFileSync(join(dir, "icon-192.png"), "png");
  writeFileSync(join(dir, "shell.json"), '{"version":"fixture","assets":["/index.html"]}');
  writeFileSync(join(dir, "sw.js"), "self.addEventListener('fetch', () => {});");
  const vendor = join(dir, "vendor");
  mkdirSync(join(vendor, "tavrix"), { recursive: true });
  writeFileSync(join(vendor, "tavrix/catalog.json"), "[]");
  const operator = createOperator({ core: new HerdviewCore({ backends: [tui] }), handler: stubHandler, origin, password, expiresAt: Date.now() + 60_000 });
  const clients: WebSocket[] = [];
  t.after(() => { for (const ws of clients) ws.terminate(); operator.close(); rmSync(dir, { recursive: true, force: true }); });
  operator.server.listen(0, "127.0.0.1");
  await once(operator.server, "listening");
  const url = `127.0.0.1:${(operator.server.address() as AddressInfo).port}`;
  const http = (path: string, headers: Record<string, string> = {}, body?: string) => new Promise<{ status: number; cookie?: string; location?: string; cache?: string }>((resolve, reject) => {
    const req = request(`http://${url}${path}`, { method: body === undefined ? "GET" : "POST", headers: { ...forwarded, ...headers, ...(body === undefined ? {} : { "content-type": "application/x-www-form-urlencoded" }) } }, (res) => {
      res.resume();
      res.on("end", () => resolve({ status: res.statusCode!, cookie: res.headers["set-cookie"]?.[0], location: res.headers.location, cache: res.headers["cache-control"] }));
    });
    req.on("error", reject);
    req.end(body);
  });
  const ws = (headers: Record<string, string>) => {
    const ws = new WebSocket(`ws://${url}/ws`, { headers: { ...forwarded, ...headers } });
    clients.push(ws);
    ws.on("error", () => {});
    return ws;
  };
  const rejected = async (client: WebSocket) => {
    const [req, res] = await once(client, "unexpected-response");
    res.resume();
    req.destroy();
    assert.equal(res.statusCode, 403);
  };
  const send = async (client: WebSocket, fields: Record<string, unknown>) => {
    const response = once(client, "message");
    client.send(encode(fields));
    const [data] = await response;
    return decode(String(data))!;
  };
  const rpc = (client: WebSocket, id: string, backend: "hc" | "tui", method: string, params?: object) => send(client, { t: "frame", payload: { hv: 1, kind: "rpc", id, backend, method, params } });
  const login = (pw: string, from = origin) => http("/__operator/login", { origin: from }, new URLSearchParams({ password: pw }).toString());
  assert.equal((await http("/", { "x-forwarded-proto": "http" })).location, origin + "/");
  assert.equal((await http("/__operator/login", { origin, "cf-visitor": '{"scheme":"http"}' }, `password=${password}`)).status, 403);
  assert.equal((await http("/assets/index-abcdefgh.js")).status, 401);
  assert.equal((await login(password, "https://unrelated.example")).status, 403);
  assert.equal((await login("old review password")).status, 403);
  assert.equal((await login("x" + password)).status, 403);
  // A copied secret may carry a trailing newline or space; nothing else is forgiven.
  assert.equal((await login(`${password} \n`)).status, 303);
  await rejected(ws({ origin, cookie: "__Host-herdview_review=old" }));
  const auth = await login(password);
  assert.equal(auth.status, 303);
  assert.match(auth.cookie!, /^__Host-herdview_operator=[\w-]+; Path=\/; Max-Age=\d+; Secure; HttpOnly; SameSite=Strict$/);
  const cookie = auth.cookie!.split(";", 1)[0];
  for (const path of ["/index.html", "/assets/index-abcdefgh.js", "/herdview/vendor/tavrix/catalog.json", "/herdview/health", "/manifest.webmanifest", "/icon-192.png", "/shell.json", "/sw.js"]) {
    assert.equal((await http(path)).status, 401, `${path} requires a session`);
    const asset = await http(path, { cookie });
    assert.equal(asset.status, 200, `${path} is served by the shared app after login`);
    assert.match(asset.cache!, /no-store/, `${path} cannot outlive the session in a cache`);
  }
  // A build's content-hashed asset is public code and may outlive the session in a cache.
  assert.equal((await http("/_next/static/chunks/a.js")).status, 401, "a hashed asset still requires a session");
  const hashed = await http("/_next/static/chunks/a.js", { cookie });
  assert.equal(hashed.status, 200, "a hashed asset is served by the shared app after login");
  assert.equal(hashed.cache, "public, max-age=31536000, immutable");
  await rejected(ws({ origin: "https://unrelated.example", cookie }));
  await rejected(ws({ cookie }));
  assert.equal(tui.rpcCalls.length, 0);
  const client = ws({ origin, cookie });
  await once(client, "open");
  assert.equal(client.extensions, "permessage-deflate");
  assert.equal((await send(client, { t: "hello", scope: "read" })).scope, "act");
  const params = { pane_id: "synthetic", text: "fixture", keys: ["Enter"] };
  assert.deepEqual((await rpc(client, "send", "tui", "pane.send_input", params)).payload, { hv: 1, kind: "rpc.result", id: "send", ok: true, result: null });
  assert.deepEqual(tui.rpcCalls, [{ method: "pane.send_input", scope: "act", params }]);
  // The login gate must not change the meaning of a local `act` session.
  const layout = { fixture: "new layout" };
  assert.deepEqual((await rpc(client, "layout", "tui", "layout.apply", layout)).payload,
    { hv: 1, kind: "rpc.result", id: "layout", ok: true, result: null });
  assert.deepEqual(tui.rpcCalls.at(-1), { method: "layout.apply", scope: "act", params: layout });
  // F27: the agent manifests are a read of Herdr's own catalog, so the operator endpoint answers them
  // without a scope of its own; a method it does not name is still refused before the backend.
  assert.deepEqual((await rpc(client, "manifests", "tui", "server.agent_manifests")).payload,
    { hv: 1, kind: "rpc.result", id: "manifests", ok: true, result: null });
  assert.deepEqual({ method: tui.rpcCalls.at(-1)?.method, scope: tui.rpcCalls.at(-1)?.scope }, { method: "server.agent_manifests", scope: "act" });
  assert.deepEqual((await rpc(client, "reload-manifests", "tui", "server.reload_agent_manifests")).payload,
    { hv: 1, kind: "rpc.result", id: "reload-manifests", ok: false, error: { backend: "tui", code: "unknown_method", message: "server.reload_agent_manifests" } },
    "the shared core still rejects undefined methods");
  // Slice S5's layout operations are terminal operations, so the operator endpoint answers them.
  const allowed: ReadonlyArray<readonly [string, Record<string, unknown>]> = [
    ["workspace.rename", { workspace_id: "w", label: "Renamed" }],
    ["tab.move", { tab_id: "t", insert_index: 1 }],
    ["pane.move", { pane_id: "p", destination: { type: "tab", tab_id: "t", split: "right", target_pane_id: "q" } }],
    ["pane.swap", { source_pane_id: "p", target_pane_id: "q" }],
    ["pane.zoom", { pane_id: "p", mode: "on" }],
    ["layout.set_split_ratio", { tab_id: "t", path: [false], ratio: 0.4 }],
  ];
  for (const [method, params2] of allowed) {
    const seen: number = tui.rpcCalls.length;
    assert.deepEqual((await rpc(client, method, "tui", method, params2)).payload, { hv: 1, kind: "rpc.result", id: method, ok: true, result: null }, `${method} is allowed`);
    assert.equal(tui.rpcCalls.length, seen + 1, `${method} reached the backend`);
    assert.equal(tui.rpcCalls[seen]?.method, method);
  }
  // 03/12: the Git tab, the Files tab, the Subagents view and the worktree picker reach the backend
  // through this endpoint — every method of those namespaces, reads and writes alike.
  for (const method of [...SUBAGENT_READ_METHODS, ...SUBAGENT_WRITE_METHODS, ...GIT_READ_METHODS, ...GIT_WRITE_METHODS, "fs.list", "fs.read", "fs.write", "worktree.list", "worktree.create", "worktree.open", "agent.get", "agent.start"] as const) {
    const before: number = tui.rpcCalls.length;
    assert.deepEqual((await rpc(client, method, "tui", method, {})).payload, { hv: 1, kind: "rpc.result", id: method, ok: true, result: null }, `${method} is allowed`);
    assert.equal(tui.rpcCalls.at(-1)?.method, method, `${method} reached the backend`);
    assert.equal(tui.rpcCalls.length, before + 1);
  }
  const before = tui.rpcCalls.length;
  assert.deepEqual((await rpc(client, "no-such-op", "tui", "worktree.remove", {})).payload,
    { hv: 1, kind: "rpc.result", id: "no-such-op", ok: false, error: { backend: "tui", code: "unknown_method", message: "worktree.remove" } });
  assert.equal(tui.rpcCalls.length, before, "an undefined RPC never reached a backend");
  const closed = once(client, "close");
  assert.equal((await http("/__operator/logout", { origin, cookie }, "")).status, 303);
  assert.equal((await closed)[0], 4003);
  await rejected(ws({ origin, cookie }));
});
// The window is an authenticated route to the same act bridge, including the core's machine operations.
test("after login the same machine, terminal and document operations reach the core", { timeout: 6000 }, async (t) => {
  const hc = new FakeBackend("hc");
  const tui = new FakeBackend("tui");
  const dir = mkdtempSync(join(tmpdir(), "hv-operator-"));
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "index.html"), "<title>Private fixture</title>");
  writeFileSync(join(dir, "assets/index-abcdefgh.js"), "console.log('fixture');");
  const operator = createOperator({ core: new HerdviewCore({ backends: [hc, tui] }), handler: stubHandler, origin, password, expiresAt: Date.now() + 60_000 });
  const clients: WebSocket[] = [];
  t.after(() => { for (const ws of clients) ws.terminate(); operator.close(); rmSync(dir, { recursive: true, force: true }); });
  operator.server.listen(0, "127.0.0.1");
  await once(operator.server, "listening");
  const url = `127.0.0.1:${(operator.server.address() as AddressInfo).port}`;
  // The operator only answers its exact origin: the Host header stays the fixture's origin, and
  // the form POST carries that origin too, the way the first operator test drives it.
  const headers = { ...forwarded, origin };
  const http = (path: string, body?: string) => new Promise<{ status: number; cookie?: string }>((resolve, reject) => {
    const req = request(`http://${url}${path}`, { method: body === undefined ? "GET" : "POST", headers: { ...headers, ...(body === undefined ? {} : { "content-type": "application/x-www-form-urlencoded" }) } }, (res) => {
      res.resume();
      res.on("end", () => resolve({ status: res.statusCode!, cookie: res.headers["set-cookie"]?.[0] }));
    });
    req.on("error", reject);
    req.end(body);
  });
  const login = await http("/__operator/login", new URLSearchParams({ password }).toString());
  assert.equal(login.status, 303);
  const cookie = login.cookie!.split(";", 1)[0];
  const connect = async () => {
    const ws = new WebSocket(`ws://${url}/ws`, { headers: { ...headers, cookie } });
    clients.push(ws);
    ws.on("error", () => {});
    await once(ws, "open");
    return ws;
  };
  let client = await connect();
  const send = async (fields: Record<string, unknown>) => {
    const response = once(client, "message");
    client.send(encode(fields));
    const [data] = await response;
    return decode(String(data))!;
  };
  const rpc = (id: string, method: string, params?: object, backend: "hc" | "tui" = "hc") => send({ t: "frame", payload: { hv: 1, kind: "rpc", id, backend, method, params } });
  assert.equal((await send({ t: "hello", scope: "read" })).scope, "act");
  const seen = (method: string) => hc.rpcCalls.find((call) => call.method === method);
  assert.deepEqual(await rpc("add", "machine.add", { target: "can@10.0.0.7:2222", name: "vault" }),
    { v: 1, t: "frame", payload: { hv: 1, kind: "rpc.result", id: "add", ok: true, result: null } }, "machine.add is allowed");
  assert.deepEqual(seen("machine.add"), { method: "machine.add", scope: "act", params: { target: "can@10.0.0.7:2222", name: "vault" } });
  for (const [id, method, params] of [
    ["connect", "machine.connect", { machine: "vault" }],
    ["rename", "machine.rename", { machine: "vault", new_name: "rohan" }],
    ["rm", "machine.rm", { machine: "vault" }],
  ] as const) {
    assert.deepEqual((await rpc(id, method, params)).payload, { hv: 1, kind: "rpc.result", id, ok: true, result: null }, `${method} is allowed`);
    assert.deepEqual({ method: hc.rpcCalls.at(-1)?.method, scope: hc.rpcCalls.at(-1)?.scope, params: hc.rpcCalls.at(-1)?.params }, { method, scope: "act", params });
  }
  for (const [method, params] of [
    ["machine.exec", { argv: ["fixture"] }],
    ["terminal.run", { line: "fixture", on: "vault" }],
    ["doc.get", { name: "fixture-doc" }],
    ["doc.set", { name: "fixture-doc", data: {} }],
  ] as const) {
    assert.deepEqual((await rpc(method, method, params)).payload, { hv: 1, kind: "rpc.result", id: method, ok: true, result: null });
    assert.deepEqual(seen(method), { method, scope: "act", params });
  }
  for (const [backend, names, fake] of [
    ["hc", [...HC_READ_METHODS, ...HC_WRITE_METHODS], hc],
    ["tui", [...TUI_READ_METHODS, ...TUI_WRITE_METHODS], tui],
  ] as const) {
    // Each backend gets a fresh socket budget; don't mistake pacing for a method policy.
    client = await connect();
    assert.equal((await send({ t: "hello" })).scope, "act");
    const start = fake.rpcCalls.length;
    for (const [index, method] of names.entries()) {
      // A socket may burst RATE_BURST (120) frames; past that the bridge drops it as "rate". The tui list alone is
      // over 120 methods, so a fresh socket every 100 keeps the walk under the budget however fast it runs.
      if (index > 0 && index % 100 === 0) {
        client = await connect();
        assert.equal((await send({ t: "hello" })).scope, "act");
      }
      assert.deepEqual((await rpc(method, method, {}, backend)).payload,
        { hv: 1, kind: "rpc.result", id: method, ok: true, result: null }, `${backend}:${method} reaches the shared core`);
    }
    assert.deepEqual(fake.rpcCalls.slice(start).map(({ method, scope }) => [method, scope]), names.map(method => [method, "act"]));
  }
});

test("the five composer RPCs and remote file targets reach herdr-core, not the TUI backend", { timeout: 6000 }, async (t) => {
  const hc = new FakeBackend("hc");
  const tui = new FakeBackend("tui");
  hc.rpcResult = { path: "/tmp/hv-attachment/photo.png", bytes: 3 };
  const dir = mkdtempSync(join(tmpdir(), "hv-operator-s7b-"));
  writeFileSync(join(dir, "index.html"), "<title>Private fixture</title>");
  const operator = createOperator({ core: new HerdviewCore({ backends: [hc, tui] }), handler: stubHandler, origin, password, expiresAt: Date.now() + 60_000 });
  const clients: WebSocket[] = [];
  t.after(() => { for (const ws of clients) ws.terminate(); operator.close(); rmSync(dir, { recursive: true, force: true }); });
  operator.server.listen(0, "127.0.0.1");
  await once(operator.server, "listening");
  const url = `127.0.0.1:${(operator.server.address() as AddressInfo).port}`;
  const login = await new Promise<{ status: number; cookie?: string }>((resolve, reject) => {
    const req = request(`http://${url}/__operator/login`, {
      method: "POST",
      headers: { ...forwarded, origin, "content-type": "application/x-www-form-urlencoded" },
    }, (res) => {
      res.resume();
      res.on("end", () => resolve({ status: res.statusCode!, cookie: res.headers["set-cookie"]?.[0] }));
    });
    req.on("error", reject);
    req.end(new URLSearchParams({ password }).toString());
  });
  assert.equal(login.status, 303);
  const cookie = login.cookie!.split(";", 1)[0];
  const client = new WebSocket(`ws://${url}/ws`, { headers: { ...forwarded, origin, cookie } });
  clients.push(client);
  client.on("error", () => {});
  await once(client, "open");
  const send = async (fields: Record<string, unknown>) => {
    const response = once(client, "message");
    client.send(encode(fields));
    const [data] = await response;
    return decode(String(data))!;
  };
  const rpc = (id: string, backend: "hc" | "tui", method: string, params?: object) => send({ t: "frame", payload: { hv: 1, kind: "rpc", id, backend, method, params } });
  await send({ t: "hello", scope: "read" });
  const allowed: ReadonlyArray<readonly [string, Record<string, unknown> | undefined]> = [
    ["templates.list", undefined],
    ["file.read", { path: "src/App.tsx", limit: 1 }],
    ["terminal.put", { terminal: "t7", name: "photo.png", data: "AAAA" }],
    ["file.write", { path: "notes.txt", data: "aGkK" }],
    ["file.edit", { path: "notes.txt", edits: [{ old: "hi", new: "hey" }] }],
  ];
  for (const [method, params] of allowed) {
    const before = hc.rpcCalls.length;
    assert.deepEqual((await rpc(method, "hc", method, params)).payload,
      { hv: 1, kind: "rpc.result", id: method, ok: true, result: hc.rpcResult }, `${method} is allowed`);
    assert.deepEqual({ method: hc.rpcCalls[before]?.method, params: hc.rpcCalls[before]?.params, scope: hc.rpcCalls[before]?.scope },
      { method, params, scope: "act" }, `${method} reached herdr-core with its params unchanged`);
  }
  for (const [method, params] of [
    ["file.read", { path: "x", on: "fixture-machine" }],
    ["file.write", { path: "x", data: "", on: "fixture-machine" }],
    ["file.edit", { path: "x", edits: [], on: "fixture-machine" }],
  ] as const) {
    assert.deepEqual((await rpc(method, "hc", method, params)).payload,
      { hv: 1, kind: "rpc.result", id: method, ok: true, result: hc.rpcResult });
    assert.deepEqual(hc.rpcCalls.at(-1), { method, scope: "act", params });
  }
  // These are herdr-core methods. The shared protocol still rejects them on a Herdr TUI pane.
  for (const method of ["templates.list", "file.read", "terminal.put", "file.write", "file.edit"]) {
    const denied = (await rpc(method, "tui", method)).payload as { ok: boolean; error?: { code?: string } };
    assert.equal(denied.ok, false, `${method} is not a tui method here`);
    assert.equal(denied.error?.code, "unknown_method");
  }
  assert.equal(tui.rpcCalls.length, 0);
  client.terminate();
});

// S3c: the page cannot read its HttpOnly cookie, so the endpoint answers the one number the
// session banner needs: when this session ends. It is the same lease as the socket — no cookie,
// no answer — it is never cached, and logout ends it.
test("the operator session endpoint tells a signed-in page when its lease ends", { timeout: 6000 }, async (t) => {
  const tui = new FakeBackend("tui");
  const dir = mkdtempSync(join(tmpdir(), "hv-operator-"));
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "index.html"), "<title>Private fixture</title>");
  const lifetime = 60 * 60_000;
  const endsAt = Date.now() + lifetime;
  const operator = createOperator({ core: new HerdviewCore({ backends: [tui] }), handler: stubHandler, origin, password, expiresAt: endsAt });
  t.after(() => { operator.close(); rmSync(dir, { recursive: true, force: true }); });
  operator.server.listen(0, "127.0.0.1");
  await once(operator.server, "listening");
  const url = `127.0.0.1:${(operator.server.address() as AddressInfo).port}`;
  const http = (path: string, headers: Record<string, string> = {}) => new Promise<{ status: number; body: string; type?: string; cache?: string }>((resolve, reject) => {
    const req = request(`http://${url}${path}`, { method: "GET", headers: { ...forwarded, ...headers } }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { body += chunk; });
      res.on("end", () => resolve({ status: res.statusCode!, body, type: res.headers["content-type"], cache: res.headers["cache-control"] }));
    });
    req.on("error", reject);
    req.end();
  });
  assert.equal((await http("/__operator/session")).status, 401, "no cookie, no session");
  assert.equal((await http("/__operator/session", { cookie: "__Host-herdview_operator=forged-forged-forged-forged-forged-forged" })).status, 401, "a value that is not a session");
  const login = await new Promise<{ status: number; cookie?: string }>((resolve, reject) => {
    const req = request(`http://${url}/__operator/login`, { method: "POST", headers: { ...forwarded, origin, "content-type": "application/x-www-form-urlencoded" } }, (res) => {
      res.resume();
      res.on("end", () => resolve({ status: res.statusCode!, cookie: res.headers["set-cookie"]?.[0] }));
    });
    req.on("error", reject);
    req.end(new URLSearchParams({ password }).toString());
  });
  assert.equal(login.status, 303);
  const cookie = login.cookie!.split(";", 1)[0];
  const session = await http("/__operator/session", { cookie });
  assert.equal(session.status, 200);
  assert.equal(session.type, "application/json; charset=utf-8");
  assert.match(session.cache!, /no-store/);
  const parsed = JSON.parse(session.body) as { expiresAt: string };
  assert.equal(typeof parsed.expiresAt, "string");
  assert.ok(Math.abs(Date.parse(parsed.expiresAt) - endsAt) < 1_000, `the answer is this server's own end (${parsed.expiresAt})`);
  const gone = await new Promise<{ status: number }>((resolve, reject) => {
    const req = request(`http://${url}/__operator/logout`, { method: "POST", headers: { ...forwarded, origin, cookie, "content-type": "application/x-www-form-urlencoded" } }, (res) => {
      res.resume();
      res.on("end", () => resolve({ status: res.statusCode! }));
    });
    req.on("error", reject);
    req.end("");
  });
  assert.equal(gone.status, 303);
  assert.equal((await http("/__operator/session", { cookie })).status, 401, "logout ends the lease the endpoint reports");
});

// S3c follow-up: the banner's "Extend" opens `/__operator/login`; GET serves the same password
// page the root serves a signed-out visitor (there is no renewal API to answer instead).
test("GET /__operator/login is the sign-in page, not a dead end", { timeout: 6000 }, async (t) => {
  const tui = new FakeBackend("tui");
  const dir = mkdtempSync(join(tmpdir(), "hv-operator-"));
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "index.html"), "<title>Private fixture</title>");
  const operator = createOperator({ core: new HerdviewCore({ backends: [tui] }), handler: stubHandler, origin, password, expiresAt: Date.now() + 60_000 });
  t.after(() => { operator.close(); rmSync(dir, { recursive: true, force: true }); });
  operator.server.listen(0, "127.0.0.1");
  await once(operator.server, "listening");
  const url = `127.0.0.1:${(operator.server.address() as AddressInfo).port}`;
  const http = (path: string, headers: Record<string, string> = {}) => new Promise<{ status: number; body: string; type?: string }>((resolve, reject) => {
    const req = request(`http://${url}${path}`, { method: "GET", headers: { ...forwarded, ...headers } }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { body += chunk; });
      res.on("end", () => resolve({ status: res.statusCode!, body, type: res.headers["content-type"] }));
    });
    req.on("error", reject);
    req.end();
  });
  const page = await http("/__operator/login");
  assert.equal(page.status, 200);
  assert.equal(page.type, "text/html; charset=utf-8");
  assert.match(page.body, /action=\"\/__operator\/login\"/, "the page posts where it lives");
  assert.match(page.body, /name=\"password\"/, "it asks for the operator password");
  // The sign-in page needs no lease: the banner's button must work while it still can.
  assert.equal((await http("/__operator/login", { cookie: "__Host-herdview_operator=not-a-session" })).status, 200);
});

test("one client's failed logins do not lock the operator out: the budget is per client", { timeout: 6000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hv-operator-pace-"));
  writeFileSync(join(dir, "index.html"), "<title>Private fixture</title>");
  const operator = createOperator({ core: new HerdviewCore({ backends: [new FakeBackend("tui")] }), handler: stubHandler, origin, password, expiresAt: Date.now() + 60_000 });
  t.after(() => { operator.close(); rmSync(dir, { recursive: true, force: true }); });
  operator.server.listen(0, "127.0.0.1");
  await once(operator.server, "listening");
  const url = `127.0.0.1:${(operator.server.address() as AddressInfo).port}`;
  const login = (client: string, submitted: string) => new Promise<number>((resolve, reject) => {
    const req = request(`http://${url}/__operator/login`, {
      method: "POST",
      headers: { ...forwarded, origin, "content-type": "application/x-www-form-urlencoded", "cf-connecting-ip": client },
    }, (res) => {
      res.resume();
      res.on("end", () => resolve(res.statusCode!));
    });
    req.on("error", reject);
    req.end(new URLSearchParams({ password: submitted }).toString());
  });
  // The attacker spends its own burst (12) and is then paced; the operator, from another address, is not.
  for (let i = 0; i < 12; i += 1) assert.equal(await login("198.51.100.9", "wrong-password"), 403);
  assert.equal(await login("198.51.100.9", "wrong-password"), 429);
  assert.equal(await login("203.0.113.7", password), 303);
});

test("ticket 14: without a session a page load goes to the sign-in page; anything else is a typed 401, never a bare one", { timeout: 6000 }, async (t) => {
  const operator = createOperator({ core: new HerdviewCore({ backends: [new FakeBackend("tui")] }), handler: stubHandler, origin, password, expiresAt: null });
  t.after(() => operator.close());
  operator.server.listen(0, "127.0.0.1");
  await once(operator.server, "listening");
  const url = `127.0.0.1:${(operator.server.address() as AddressInfo).port}`;
  const http = (path: string, headers: Record<string, string> = {}) => new Promise<{ status: number; body: string; type?: string; location?: string }>((resolve, reject) => {
    const req = request(`http://${url}${path}`, { method: "GET", headers: { ...forwarded, ...headers } }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { body += chunk; });
      res.on("end", () => resolve({ status: res.statusCode!, body, type: res.headers["content-type"], location: res.headers.location }));
    });
    req.on("error", reject);
    req.end();
  });
  for (const path of ["/needs-you", "/w?pane=x", "/machines/abc", "/settings"]) {
    const nav = await http(path, { "sec-fetch-mode": "navigate", accept: "text/html" });
    assert.deepEqual([nav.status, nav.location], [303, "/"], `${path}: a page load goes to sign-in`);
    const old = await http(path, { accept: "text/html,application/xhtml+xml" });
    assert.deepEqual([old.status, old.location], [303, "/"], `${path}: a browser without Sec-Fetch headers too`);
  }
  for (const [path, headers] of [
    ["/needs-you", { "sec-fetch-mode": "cors", rsc: "1", accept: "*/*" }],
    ["/needs-you?_rsc=abc", { accept: "text/html" }],
    ["/_next/static/chunks/x.js", { "sec-fetch-mode": "no-cors" }],
    ["/sw.js", {}],
  ] as const) {
    const res = await http(path, headers);
    assert.equal(res.status, 401, `${path}: not a page load, still 401`);
    assert.match(res.type ?? "", /^text\/plain/, `${path}: the 401 says what it is`);
    assert.ok(res.body.length > 0, `${path}: the 401 has a body`);
  }
  const root = await http("/", { "sec-fetch-mode": "navigate", accept: "text/html" });
  assert.equal(root.status, 200, "the sign-in page itself");
  assert.match(root.type ?? "", /^text\/html/);
});
