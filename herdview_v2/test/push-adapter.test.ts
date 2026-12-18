/*
 * learn-orca-paseo-3 ticket 02 — the push store on disk (keys once, 0600, one record per endpoint) and the
 * `push.*` adapter: the four RPCs through an injected store and fetch, the words of a bad request, a push
 * service's 410 forgetting the device, and `TuiBackend` answering `push.keys` with no Herdr socket.
 */
import { createECDH } from "node:crypto";
import { TuiBackend } from "../adapter/tui-backend.ts";
import assert from "node:assert/strict";
import { createPush } from "../adapter/push.ts";
import { existsSync, mkdtempSync, readFileSync, statSync } from "node:fs";
import { createPushStore, pushStateDir } from "../adapter/push-store.ts";
import { test } from "node:test";
import { PUSH_METHODS, isPushMethod } from "../src/lib/protocol/push.ts";

const ua = createECDH("prime256v1");
ua.generateKeys();
const KEYS = { p256dh: Buffer.from(ua.getPublicKey(null, "uncompressed")).toString("base64url"), auth: "c".repeat(22) };
const ENDPOINT = "https://push.example/wpush/v1/one";
const PARAMS = { endpoint: ENDPOINT, keys: KEYS, device: "Firefox on bom", lang: "vi" as const, prefs: { waiting: true, finished: false, quiet: false, quietStart: "22:00", quietEnd: "07:00" } };

test("the store keeps the VAPID pair once, under 0600, and one record per endpoint", async () => {
  const dir = mkdtempSync("/tmp/hv-push-store-");
  const store = createPushStore({ dir, now: () => 1_000 });
  const first = await store.keys();
  const again = await store.keys();
  assert.equal(first.publicKey, again.publicKey, "generated once");
  assert.equal(first.publicKey.length, 87);
  assert.equal(statSync(`${dir}/vapid.json`).mode & 0o777, 0o600);
  assert.equal(JSON.parse(readFileSync(`${dir}/vapid.json`, "utf8")).publicKey, first.publicKey);

  const one = await store.subscribe(PARAMS);
  const two = await store.subscribe({ ...PARAMS, device: "Android" });
  assert.notEqual(one.id, two.id);
  assert.equal((await store.list()).length, 1, "the same endpoint replaces the record");
  assert.equal((await store.list())[0]!.device, "Android");
  assert.equal(statSync(`${dir}/subscriptions.json`).mode & 0o777, 0o600);
  await store.mark(two.id, { lastSuccessAt: 2_000 });
  assert.equal((await store.list())[0]!.lastSuccessAt, 2_000);
  assert.equal(await store.unsubscribe(ENDPOINT), true);
  assert.equal(await store.unsubscribe(ENDPOINT), false);
  assert.equal(existsSync(`${dir}/subscriptions.json`), false, "an empty list leaves no file");
});

test("a kept key file that no longer matches its key is replaced, not trusted", async () => {
  const dir = mkdtempSync("/tmp/hv-push-store-");
  const store = createPushStore({ dir });
  const first = await store.keys();
  const text = JSON.parse(readFileSync(`${dir}/vapid.json`, "utf8"));
  const { writeFileSync } = await import("node:fs");
  writeFileSync(`${dir}/vapid.json`, JSON.stringify({ ...text, publicKey: first.publicKey.slice(0, 80) + "AAAAAAA" }));
  const second = await store.keys();
  assert.notEqual(second.publicKey, first.publicKey.slice(0, 80) + "AAAAAAA");
  assert.equal(second.publicKey.length, 87);
});

test("pushStateDir follows the view state rules one sibling deeper", () => {
  const env = (extra: Record<string, string>): NodeJS.ProcessEnv => ({ ...process.env, ...extra });
  assert.equal(pushStateDir(env({ XDG_STATE_HOME: "/x" }), "linux", "/home/u"), "/x/herdgate/push");
  assert.equal(pushStateDir(env({ XDG_STATE_HOME: "", HERDGATE_PUSH_STATE: "" }), "linux", "/home/u"), "/home/u/.local/state/herdgate/push");
  assert.equal(pushStateDir(env({ HERDGATE_PUSH_STATE: "/elsewhere" }), "linux", "/home/u"), "/elsewhere");
});

test("the four RPCs answer through the injected store and fetch, with the words of each refusal", async () => {
  const dir = mkdtempSync("/tmp/hv-push-adapter-");
  const store = createPushStore({ dir, now: () => 5_000 });
  const posted: string[] = [];
  const fetch = (async (request: Request | URL) => {
    const endpoint = typeof request === "string" ? request : request instanceof URL ? request.href : request.url;
    posted.push(endpoint);
    return new Response(null, { status: endpoint.endsWith("/gone") ? 410 : 201 });
  }) as typeof globalThis.fetch;
  const push = createPush({ store, fetch, now: () => 5_000, subject: "mailto:herdview@test" });
  assert.deepEqual(Object.keys((await push.call("push.keys", {})) as object).sort(), ["publicKey"]);
  const subOne = (await push.call("push.subscribe", PARAMS)) as { ok: true; id: string };
  const subGone = (await push.call("push.subscribe", { ...PARAMS, endpoint: "https://push.example/wpush/v1/gone" })) as { ok: true; id: string };
  assert.equal(subOne.ok, true);

  const test = (await push.call("push.test", {})) as { ok: true; sent: number; failed: { id: string; status: string }[] };
  assert.equal(test.sent, 1);
  assert.deepEqual(test.failed, [{ id: subGone.id, status: "gone (410)" }]);
  assert.deepEqual(posted.sort(), ["https://push.example/wpush/v1/gone", ENDPOINT].sort());
  assert.deepEqual((await store.list()).map((item) => item.id), [subOne.id], "the push service's 410 forgot that device");
  assert.equal((await store.list())[0]!.lastSuccessAt, 5_000);

  await assert.rejects(push.call("push.test", { id: "nope-nope" }), (error: Error & { code?: string }) => error.code === "push_not_subscribed" && /No device/.test(error.message));
  await assert.rejects(push.call("push.subscribe", { endpoint: "http://insecure.example/x", keys: KEYS }), (error: Error & { code?: string }) => error.code === "push_bad_endpoint" && /https URL/.test(error.message));
  await assert.rejects(push.call("push.subscribe", { endpoint: ENDPOINT, keys: { p256dh: "short", auth: "x" } }), (error: Error & { code?: string }) => error.code === "push_bad_keys");
  await assert.rejects(push.call("push.subscribe", { endpoint: ENDPOINT, keys: { p256dh: "B".repeat(87), auth: "c".repeat(22) } }), (error: Error & { code?: string }) => error.code === "push_bad_keys" && /P-256/.test(error.message));
  const anyCall = push.call as unknown as (method: string, params?: unknown) => Promise<unknown>;
  await assert.rejects(anyCall("push.nope", {}), (error: Error & { code?: string }) => error.code === "push_unknown");

  assert.deepEqual(await push.call("push.unsubscribe", { endpoint: ENDPOINT }), { ok: true, removed: true });
  assert.deepEqual(await push.call("push.unsubscribe", { endpoint: ENDPOINT }), { ok: true, removed: false });
});

test("the method list is the four names, and TuiBackend answers `push.keys` without a Herdr socket", async () => {
  assert.deepEqual([...PUSH_METHODS], ["push.keys", "push.subscribe", "push.unsubscribe", "push.test"]);
  assert.equal(isPushMethod("push.keys"), true);
  assert.equal(isPushMethod("usage.quota"), false);
  const dir = mkdtempSync("/tmp/hv-push-tui-");
  const tui = new TuiBackend({ socketPath: null, push: createPush({ store: createPushStore({ dir }), subject: "mailto:herdview@test" }) });
  const raw = (await tui.rpc("push.keys", {})) as { publicKey: string };
  assert.equal(raw.publicKey.length, 87);
});
