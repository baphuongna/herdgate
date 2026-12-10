// §14.O.3 — through the operator window the remembered pairings sit behind the same login as the
// terminal: whoever signs in reads and changes the machine's memory, from that origin only.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { HerdviewCore } from "../adapter/core.ts";
import { CREDENTIALS_PATH } from "../server/bridge.ts";
import { deviceStoreFile, fileDeviceStore } from "../server/device-store.ts";
import { createOperator } from "../server/operator.ts";
import { stubHandler } from "./helpers.ts";

const origin = "https://operator.example.test";
const password = "fixture-" + "b".repeat(32);
const host = new URL(origin).host;
const forwarded = { host, "cf-visitor": '{"scheme":"https"}', "x-forwarded-proto": "https" };
const GATE = "wss://gate.example.test/v1/device/ws";
const KEY = `herdview.cloud.device.v1:${encodeURIComponent(GATE)}:d_opera01`;
const VALUE = JSON.stringify({ gate: GATE, id: "d_opera01", roomId: "r_room0001", name: "Herdview browser", roomName: "Laptop", scope: "act", secret: "s3cret-op" });

test("the memory is the operator's: 401 before the login, readable and changeable after it, from the operator origin only", { timeout: 6000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hv-operator-"));
  const store = fileDeviceStore(deviceStoreFile(join(dir, "state")));
  assert.equal(store.put(KEY, VALUE), "stored", "a pairing the machine remembered earlier");
  writeFileSync(join(dir, "index.html"), "<title>Private fixture</title>");
  const operator = createOperator({ core: new HerdviewCore({ backends: [] }), handler: stubHandler, origin, password, expiresAt: Date.now() + 60_000, credentials: store });
  t.after(() => { operator.close(); rmSync(dir, { recursive: true, force: true }); });
  operator.server.listen(0, "127.0.0.1");
  await once(operator.server, "listening");
  const url = `127.0.0.1:${(operator.server.address() as AddressInfo).port}`;
  const call = (method: string, path: string, headers: Record<string, string> = {}, body?: string) => new Promise<{ status: number; cookie?: string; headers: IncomingHttpHeaders; text: string }>((resolve, reject) => {
    const form = method === "POST" && body !== undefined;
    const req = request(`http://${url}${path}`, { method, headers: { ...forwarded, ...headers, ...(form ? { "content-type": "application/x-www-form-urlencoded", "content-length": Buffer.byteLength(body) } : body === undefined ? {} : { "content-length": Buffer.byteLength(body) }) } }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => { text += chunk; });
      res.on("end", () => resolve({ status: res.statusCode!, cookie: res.headers["set-cookie"]?.[0], headers: res.headers, text }));
    });
    req.on("error", reject);
    req.end(body);
  });
  const cookie = (value?: string): Record<string, string> => (value ? { cookie: value.split(";")[0]! } : {});
  const put = (headers: Record<string, string>, body = JSON.stringify({ key: KEY, value: VALUE })) => call("PUT", CREDENTIALS_PATH, { "content-type": "application/json", ...headers }, body);

  // Before the login: the lease, not the method, answers.
  assert.equal((await call("GET", CREDENTIALS_PATH)).status, 401);
  assert.equal((await put({ origin })).status, 401, "a PUT is a known method here; it is the missing login that refuses it");
  assert.equal((await put({})).status, 403, "and before that, a PUT without this origin is not this page's, signed in or not");
  assert.equal((await call("DELETE", `${CREDENTIALS_PATH}?key=${encodeURIComponent(KEY)}`, { origin })).status, 401);
  assert.equal(store.entries().length, 1, "untouched");

  const login = await call("POST", "/__operator/login", { origin }, new URLSearchParams({ password }).toString());
  assert.equal(login.status, 303);
  const signedIn = cookie(login.cookie);
  const read = await call("GET", CREDENTIALS_PATH, signedIn);
  assert.equal(read.status, 200);
  assert.equal(read.headers["cache-control"], "no-store");
  assert.deepEqual(JSON.parse(read.text), { entries: [[KEY, VALUE]] }, "the pairing the machine remembers, whole");
  assert.equal((await call("GET", CREDENTIALS_PATH, { ...signedIn, host: `other.example:${(operator.server.address() as AddressInfo).port}` })).status, 421, "the Host is checked first, as everywhere here");

  // The change: this origin only.
  assert.equal((await put({ ...signedIn })).status, 403, "a browser sends Origin with PUT; something that does not is not this page");
  assert.equal((await put({ ...signedIn, origin: "https://evil.example" })).status, 403);
  assert.equal((await put({ ...signedIn, origin })).status, 204);
  assert.equal((await put({ ...signedIn, origin }, JSON.stringify({ key: "herdview.prefs.v1:lang", value: "vi" }))).status, 400, "the bridge still checks the entry");
  assert.equal((await call("DELETE", `${CREDENTIALS_PATH}?key=${encodeURIComponent(KEY)}`, { ...signedIn, origin })).status, 204);
  assert.deepEqual(store.entries(), [], "forgotten on the machine, for every browser");
  assert.equal((await call("POST", CREDENTIALS_PATH, { ...signedIn, origin }, "")).status, 405, "no other method is new");

  // The lease ends with the session, as the terminal's does.
  assert.equal((await call("POST", "/__operator/logout", { ...signedIn, origin }, "")).status, 303);
  assert.equal((await call("GET", CREDENTIALS_PATH, signedIn)).status, 401);
});
