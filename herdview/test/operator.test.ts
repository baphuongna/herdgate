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
import { createOperator, METHODS } from "../server/operator.ts";
import { decode, encode } from "../src/lib/protocol/envelope.ts";
import { GIT_READ_METHODS, GIT_WRITE_METHODS } from "../src/lib/protocol/git.ts";
import { HC_READ_METHODS, HC_WRITE_METHODS, TUI_READ_METHODS, TUI_WRITE_METHODS } from "../src/lib/protocol/hv.ts";
import { SUBAGENT_READ_METHODS, SUBAGENT_WRITE_METHODS } from "../src/lib/protocol/subagents.ts";
import { FakeBackend } from "./helpers.ts";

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
  // The shell files the page's <head> names, and a worker the window must not hand out.
  writeFileSync(join(dir, "manifest.webmanifest"), '{"name":"fixture"}');
  writeFileSync(join(dir, "icon-192.png"), "png");
  writeFileSync(join(dir, "sw.js"), "self.addEventListener('fetch', () => {});");
  const operator = createOperator({ core: new HerdviewCore({ backends: [tui] }), dist: dir, origin, password, expiresAt: Date.now() + 60_000 });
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
  assert.match((await http("/assets/index-abcdefgh.js", { cookie })).cache!, /no-store/);
  assert.equal((await http("/herdview/vendor/confluence/catalog.json", { cookie })).status, 404);
  assert.equal((await http("/herdview/health", { cookie })).status, 404);
  // The shell files the page's <head> links to are served (verify-public compares them with the
  // build); a service worker never is — it would keep serving this window after its lease.
  assert.equal((await http("/manifest.webmanifest")).status, 401, "behind the gate like the rest");
  assert.equal((await http("/manifest.webmanifest", { cookie })).status, 200);
  assert.equal((await http("/icon-192.png", { cookie })).status, 200);
  assert.equal((await http("/sw.js", { cookie })).status, 404, "no service worker for a window");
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
  for (const [backend, method] of [["hc", "machine.exec"], ["tui", "layout.apply"]] as const) {
    assert.deepEqual((await rpc(client, method, backend, method)).payload, { hv: 1, kind: "rpc.result", id: method, ok: false, error: { backend, code: "operator_method_denied", message: "This endpoint does not allow this method." } });
  }
  assert.equal(tui.rpcCalls.length, 1);
  // F27: the agent manifests are a read of Herdr's own catalog, so the operator endpoint answers them
  // without a scope of its own; a method it does not name is still refused before the backend.
  assert.deepEqual((await rpc(client, "manifests", "tui", "server.agent_manifests")).payload,
    { hv: 1, kind: "rpc.result", id: "manifests", ok: true, result: null });
  assert.deepEqual({ method: tui.rpcCalls.at(-1)?.method, scope: tui.rpcCalls.at(-1)?.scope }, { method: "server.agent_manifests", scope: "act" });
  assert.deepEqual((await rpc(client, "reload-manifests", "tui", "server.reload_agent_manifests")).payload,
    { hv: 1, kind: "rpc.result", id: "reload-manifests", ok: false, error: { backend: "tui", code: "operator_method_denied", message: "This endpoint does not allow this method." } },
    "the manifest reload is not in the operator's list");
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
  // A name the protocol does not define is still refused before any backend, and machine.exec stays out.
  for (const [backend, method] of [["tui", "worktree.remove"], ["hc", "machine.exec"], ["tui", "layout.apply"]] as const) {
    const before: number = tui.rpcCalls.length;
    assert.deepEqual((await rpc(client, method, backend, method, {})).payload, { hv: 1, kind: "rpc.result", id: method, ok: false, error: { backend, code: "operator_method_denied", message: "This endpoint does not allow this method." } });
    assert.equal(tui.rpcCalls.length, before, `${method} never reached a backend`);
  }
  const closed = once(client, "close");
  assert.equal((await http("/__operator/logout", { origin, cookie }, "")).status, 303);
  assert.equal((await closed)[0], 4003);
  await rejected(ws({ origin, cookie }));
});
// S6c (operator decision 01/12): managing the core's machines — add, dial, rename, forget — is
// allowed on the operator endpoint, and every write still rides the `act` hello after a fresh
// login. The browser asks again before a removal (MachineDialog's second step); `machine.exec`
// (running programs on those machines) stays refused here, as does `terminal.run --on`.
test("the operator endpoint answers machine management but never machine.exec", { timeout: 6000 }, async (t) => {
  const hc = new FakeBackend("hc");
  const tui = new FakeBackend("tui");
  const dir = mkdtempSync(join(tmpdir(), "hv-operator-"));
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "index.html"), "<title>Private fixture</title>");
  writeFileSync(join(dir, "assets/index-abcdefgh.js"), "console.log('fixture');");
  const operator = createOperator({ core: new HerdviewCore({ backends: [hc, tui] }), dist: dir, origin, password, expiresAt: Date.now() + 60_000 });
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
  const client = new WebSocket(`ws://${url}/ws`, { headers: { ...headers, cookie } });
  clients.push(client);
  client.on("error", () => {});
  await once(client, "open");
  const send = async (fields: Record<string, unknown>) => {
    const response = once(client, "message");
    client.send(encode(fields));
    const [data] = await response;
    return decode(String(data))!;
  };
  const rpc = (id: string, method: string, params?: object) => send({ t: "frame", payload: { hv: 1, kind: "rpc", id, backend: "hc", method, params } });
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
  // Running programs on a machine is a different power: it stays refused, before the backend.
  assert.deepEqual((await rpc("exec", "machine.exec", { argv: ["ls"] })).payload,
    { hv: 1, kind: "rpc.result", id: "exec", ok: false, error: { backend: "hc", code: "operator_method_denied", message: "This endpoint does not allow this method." } });
  assert.equal(seen("machine.exec"), undefined);
  assert.deepEqual((await rpc("on", "terminal.run", { line: "ls", on: "vault" })).payload,
    { hv: 1, kind: "rpc.result", id: "on", ok: false, error: { backend: "hc", code: "operator_method_denied", message: "This endpoint does not allow this method." } },
    "a terminal on a machine is still not the endpoint's business");
});

/*
 * 01/12 operator decision: the five methods the composer needs are in the endpoint's hc list, and
 * `machine.exec` is still not. The hc fake answers as herdr-core does (`PutResult`, `FileReadResult`,
 * `TemplatesResult`), so the assertions are about the allow-list, not about a shape.
 */
test("the operator answers the five new herdr-core methods and still refuses machine.exec", { timeout: 6000 }, async (t) => {
  const hc = new FakeBackend("hc");
  const tui = new FakeBackend("tui");
  hc.rpcResult = { path: "/tmp/hv-attachment/photo.png", bytes: 3 };
  const dir = mkdtempSync(join(tmpdir(), "hv-operator-s7b-"));
  writeFileSync(join(dir, "index.html"), "<title>Private fixture</title>");
  const operator = createOperator({ core: new HerdviewCore({ backends: [hc, tui] }), dist: dir, origin, password, expiresAt: Date.now() + 60_000 });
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
  // The one method the decision keeps out, and machine management through the file methods' `on`.
  for (const [method, params] of [
    ["machine.exec", { line: "true" }],
    ["file.read", { path: "x", on: "vps" }],
    ["file.write", { path: "x", data: "", on: "vps" }],
    ["file.edit", { path: "x", edits: [], on: "vps" }],
    ["terminal.run", { line: "true", on: "vps" }],
  ] as const) {
    const before = hc.rpcCalls.length;
    assert.deepEqual((await rpc(method, "hc", method, params)).payload,
      { hv: 1, kind: "rpc.result", id: method, ok: false, error: { backend: "hc", code: "operator_method_denied", message: "This endpoint does not allow this method." } }, `${method} refused`);
    assert.equal(hc.rpcCalls.length, before, `${method} never reached herdr-core`);
  }
  // The five are herdr-core's; a Herdr TUI pane has none of them, so the tui list does not name them.
  for (const method of ["templates.list", "file.read", "terminal.put", "file.write", "file.edit"]) {
    const denied = (await rpc(method, "tui", method)).payload as { ok: boolean; error?: { code?: string } };
    assert.equal(denied.ok, false, `${method} is not a tui method here`);
    assert.equal(denied.error?.code, "operator_method_denied");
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
  const operator = createOperator({ core: new HerdviewCore({ backends: [tui] }), dist: dir, origin, password, expiresAt: endsAt });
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
  const operator = createOperator({ core: new HerdviewCore({ backends: [tui] }), dist: dir, origin, password, expiresAt: Date.now() + 60_000 });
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
  const operator = createOperator({ core: new HerdviewCore({ backends: [new FakeBackend("tui")] }), dist: dir, origin, password, expiresAt: Date.now() + 60_000 });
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

// The operator's list is a decision per method. This keeps it exact: a method the protocol defines
// is either allowed or named here as refused, so a new method fails this test until it is decided.
test("every method the protocol defines is either allowed by the operator or named as refused", () => {
  const REFUSED_TUI = new Set([
    "ping",
    "workspace.list", "workspace.get", "tab.list", "tab.get", "pane.list", "pane.current", "pane.get", "pane.process_info", "pane.wait_for_output",
    "agent.list", "agent.read", "agent.explain", "workspace.focus", "tab.focus", "pane.focus_direction", "pane.clear_agent_authority", "pane.release_agent",
    "layout.apply", "agent.send_keys", "agent.rename", "agent.focus",
  ]);
  const REFUSED_HC = new Set(["hello", "server.status", "doc.set", "terminal.rm", "machine.exec"]);
  const defined = (names: readonly string[]) => new Set<string>(names);
  const tui = defined([...TUI_READ_METHODS, ...TUI_WRITE_METHODS]);
  const hc = defined([...HC_READ_METHODS, ...HC_WRITE_METHODS]);
  for (const m of [...SUBAGENT_READ_METHODS, ...SUBAGENT_WRITE_METHODS, ...GIT_READ_METHODS, ...GIT_WRITE_METHODS]) assert.ok(tui.has(m), `${m} is a tui method`);
  assert.deepEqual([...tui].filter(m => !METHODS.tui.has(m)).sort(), [...REFUSED_TUI].sort(), "tui: allowed ∪ refused = defined");
  assert.deepEqual([...hc].filter(m => !METHODS.hc.has(m)).sort(), [...REFUSED_HC].sort(), "hc: allowed ∪ refused = defined");
  for (const m of METHODS.tui) assert.ok(tui.has(m), `${m} is allowed but not defined by the protocol`);
  for (const m of METHODS.hc) assert.ok(hc.has(m), `${m} is allowed but not defined by the protocol`);
  assert.equal([...METHODS.tui].filter(m => REFUSED_TUI.has(m)).length, 0);
  assert.equal([...METHODS.hc].filter(m => REFUSED_HC.has(m)).length, 0);
});
