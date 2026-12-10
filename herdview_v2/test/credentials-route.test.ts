// §14.O.3 — `/herdview/credentials`: the pairings a machine remembers, as the page reads and changes them.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { request, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { HerdviewCore } from "../adapter/core.ts";
import { CREDENTIALS_PATH, createBridge } from "../server/bridge.ts";
import { stubHandler } from "./helpers.ts";
import { deviceStoreFile, fileDeviceStore } from "../server/device-store.ts";

const GATE = "wss://gate.example.test/v1/device/ws";
const KEY_A = `herdview.cloud.device.v1:${encodeURIComponent(GATE)}:d_aaaaaaaa`;
const VALUE_A = JSON.stringify({ gate: GATE, id: "d_aaaaaaaa", roomId: "r_room0001", name: "Herdview browser", roomName: "Laptop", scope: "act", secret: "s3cret-a" });
const KEY_B = `herdview.cloud.device.v1:${encodeURIComponent(GATE)}:d_bbbbbbbb`;
const VALUE_B = JSON.stringify({ gate: GATE, id: "d_bbbbbbbb", roomId: "r_room0002", name: "Phone", scope: "read", secret: "s3cret-b" });

async function fixture(t: TestContext, withStore: boolean) {
  const root = mkdtempSync(join(tmpdir(), "hv-credentials-"));
  const store = withStore ? fileDeviceStore(deviceStoreFile(join(root, "state"))) : undefined;
  const bridge = createBridge({ core: new HerdviewCore({ backends: [] }), handler: stubHandler, scope: "act", token: null, loopback: true, credentials: store });
  t.after(async () => {
    const closed = once(bridge.server, "close");
    bridge.close();
    await closed;
    rmSync(root, { recursive: true, force: true });
  });
  bridge.server.listen(0, "127.0.0.1");
  await once(bridge.server, "listening");
  const port = (bridge.server.address() as AddressInfo).port;
  const origin = `http://127.0.0.1:${port}`;
  const call = (method: string, path = CREDENTIALS_PATH, headers: Record<string, string> = {}, body?: string) => new Promise<{ status: number; headers: IncomingHttpHeaders; text: string }>((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, method, path, headers: { host: `127.0.0.1:${port}`, ...headers, ...(body === undefined ? {} : { "content-length": Buffer.byteLength(body) }) } }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => { text += chunk; });
      res.on("end", () => resolve({ status: res.statusCode!, headers: res.headers, text }));
    });
    req.on("error", reject);
    req.end(body);
  });
  return { origin, port, call, store: store! };
}

const json = (key: string, value: string) => JSON.stringify({ key, value });

test("without a store the path is nobody's: the page keeps its pairings in the browser, as before", async (t) => {
  const { origin, call } = await fixture(t, false);
  assert.equal((await call("GET")).status, 404);
  assert.equal((await call("PUT", CREDENTIALS_PATH, { origin, "content-type": "application/json" }, json(KEY_A, VALUE_A))).status, 405, "PUT is not a method this server takes");
  assert.equal((await call("POST", "/anything", { origin })).status, 405);
});

test("a page of this origin reads the memory and changes it; anything else is refused before the store is touched", async (t) => {
  const { origin, port, call, store } = await fixture(t, true);
  let read = await call("GET");
  assert.equal(read.status, 200);
  assert.equal(read.headers["cache-control"], "no-store", "never cached: it differs per machine and moment");
  assert.match(String(read.headers["content-type"]), /^application\/json/);
  assert.deepEqual(JSON.parse(read.text), { entries: [] });

  // The same checks as the socket's: a loopback server answers only a loopback Host …
  assert.equal((await call("GET", CREDENTIALS_PATH, { host: `rebound.example:${port}` })).status, 403, "a name rebound to this port cannot read the memory");
  assert.equal((await call("GET", CREDENTIALS_PATH, { host: `localhost:${port}` })).status, 200, "localhost is a loopback name");
  // … and a browser's cross-origin GET is refused too, though it could not read the answer anyway.
  assert.equal((await call("GET", CREDENTIALS_PATH, { origin: "https://evil.example" })).status, 403);

  // A change needs an Origin the upgrade path would accept: absent (not a browser, or hidden) or foreign → 403.
  assert.equal((await call("PUT", CREDENTIALS_PATH, { "content-type": "application/json" }, json(KEY_A, VALUE_A))).status, 403);
  assert.equal((await call("PUT", CREDENTIALS_PATH, { origin: "https://evil.example", "content-type": "application/json" }, json(KEY_A, VALUE_A))).status, 403);
  assert.equal((await call("PUT", CREDENTIALS_PATH, { origin: "null", "content-type": "application/json" }, json(KEY_A, VALUE_A))).status, 403, "an opaque origin is not this origin");
  assert.equal((await call("DELETE", `${CREDENTIALS_PATH}?key=${encodeURIComponent(KEY_A)}`)).status, 403);
  assert.deepEqual(store.entries(), [], "nothing reached the file");

  // This page's own writes.
  const put = (key: string, value: string, headers: Record<string, string> = {}) => call("PUT", CREDENTIALS_PATH, { origin, "content-type": "application/json", ...headers }, json(key, value));
  assert.equal((await put(KEY_A, VALUE_A)).status, 204);
  assert.equal((await put(KEY_B, VALUE_B)).status, 204);
  assert.equal((await put(KEY_B, VALUE_B.replace("Phone", "Tablet"))).status, 204, "a change replaces the entry");
  read = await call("GET");
  assert.deepEqual(JSON.parse(read.text), { entries: [[KEY_A, VALUE_A], [KEY_B, VALUE_B.replace("Phone", "Tablet")]] }, "stored in first-remembered order");
  assert.equal((await call("HEAD")).status, 200);
  assert.equal((await call("DELETE", `${CREDENTIALS_PATH}?key=${encodeURIComponent(KEY_A)}`, { origin })).status, 204);
  assert.equal((await call("DELETE", `${CREDENTIALS_PATH}?key=${encodeURIComponent(KEY_A)}`, { origin })).status, 204, "deleting what is gone is done");
  assert.deepEqual(store.entries().map(([key]) => key), [KEY_B]);

  // What the store refuses is the page's error, named by status.
  assert.equal((await put("herdview.prefs.v1:lang", "en")).status, 400, "not a device entry");
  assert.equal((await put(KEY_B, VALUE_A)).status, 400, "an entry under another device's key");
  assert.equal((await put(KEY_B, "x".repeat(4097))).status, 400, "too long for an entry");
  assert.equal((await put(KEY_B, "{not json")).status, 400);
  assert.equal((await call("PUT", CREDENTIALS_PATH, { origin, "content-type": "text/plain" }, json(KEY_B, VALUE_B))).status, 415, "JSON only");
  assert.equal((await call("PUT", CREDENTIALS_PATH, { origin, "content-type": "application/json" }, "x".repeat(8193))).status, 413, "bounded like the login body");
  assert.equal((await call("DELETE", CREDENTIALS_PATH, { origin })).status, 400, "a removal names its key");
  assert.equal((await call("POST", CREDENTIALS_PATH, { origin }, "")).status, 405);
  assert.equal((await call("POST", CREDENTIALS_PATH, { origin }, "")).headers.allow, "GET, HEAD, PUT, DELETE");
  // A server without the endpoint (an older build behind the same origin) is not an error to cache.
  assert.equal((await call("GET", "/herdview/health")).status, 200, "the probe beside it is untouched");
});
