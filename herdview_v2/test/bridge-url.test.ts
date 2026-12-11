import assert from "node:assert/strict";
import { test } from "node:test";
import {
  LOCAL_BRIDGE_STORAGE_KEY, bridgeProblem, clearSavedBridgeUrl, readSavedBridgeUrl, saveBridgeUrl,
} from "../src/lib/client/bridge-url.ts";
import { bootLocalUrl } from "../src/lib/client/fleet-boot.ts";
import { IMPORTABLE_KEY, PREFS_EXPORT, parsePrefsImport } from "../src/lib/client/settings-data.ts";

function fakeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, String(value)); },
    removeItem: (key: string) => { map.delete(key); },
    raw: map,
  };
}

test("bridgeProblem accepts ws/wss endpoints and rejects bad URLs, credentials, fragments and Gate endpoints", () => {
  assert.equal(bridgeProblem("ws://127.0.0.1:7474/ws"), null);
  assert.equal(bridgeProblem("wss://bridge.example.test/ws"), null);
  assert.equal(bridgeProblem("http://127.0.0.1:7474/ws"), "bad");
  assert.equal(bridgeProblem("ws://user:pass@127.0.0.1:7474/ws"), "bad");
  assert.equal(bridgeProblem("ws://127.0.0.1:7474/ws#frag"), "bad");
  assert.equal(bridgeProblem("not a url"), "bad");
  assert.equal(bridgeProblem("wss://gate.example.test/v1/device/ws"), "gate");
});

test("saveBridgeUrl persists a validated address across reloads, refuses tokens in query strings, and clears on default", () => {
  const storage = fakeStorage();
  assert.equal(readSavedBridgeUrl(storage), null);

  assert.equal(saveBridgeUrl("ws://127.0.0.1:41234/ws", { defaultTarget: null, storage }), true);
  assert.equal(readSavedBridgeUrl(storage), "ws://127.0.0.1:41234/ws");

  // Query parameters (could carry a token) and invalid URLs are never persisted.
  assert.equal(saveBridgeUrl("ws://127.0.0.1:41234/ws?token=secret", { defaultTarget: null, storage }), false);
  assert.equal(saveBridgeUrl("http://127.0.0.1:41234/ws", { defaultTarget: null, storage }), false);
  assert.equal(saveBridgeUrl("wss://gate.example.test/v1/device/ws", { defaultTarget: null, storage }), false);
  assert.equal(readSavedBridgeUrl(storage), "ws://127.0.0.1:41234/ws", "previous valid value stays intact");

  // On a non-Gateway build, reverting to the page's own default clears the override so origin tracking resumes.
  assert.equal(saveBridgeUrl("ws://127.0.0.1:7474/ws", { defaultTarget: "ws://127.0.0.1:7474/ws", storage }), false);
  assert.equal(readSavedBridgeUrl(storage), null);

  // Tampered storage values are rejected on read.
  storage.setItem(LOCAL_BRIDGE_STORAGE_KEY, "ws://127.0.0.1:7474/ws?token=leaked");
  assert.equal(readSavedBridgeUrl(storage), null);
  storage.setItem(LOCAL_BRIDGE_STORAGE_KEY, "wss://gate.example.test/v1/device/ws");
  assert.equal(readSavedBridgeUrl(storage), null);

  storage.setItem(LOCAL_BRIDGE_STORAGE_KEY, "ws://127.0.0.1:41234/ws");
  clearSavedBridgeUrl(storage);
  assert.equal(readSavedBridgeUrl(storage), null);
});

test("bootLocalUrl stays idle on a fresh Gateway build, restores a saved Local Bridge address, and falls back on server builds", () => {
  assert.equal(bootLocalUrl({ gateway: true, saved: null, fallback: "ws://gateway/ws" }), null);
  assert.equal(bootLocalUrl({ gateway: true, saved: "ws://127.0.0.1:41234/ws", fallback: "ws://gateway/ws" }), "ws://127.0.0.1:41234/ws");
  assert.equal(bootLocalUrl({ gateway: false, saved: null, fallback: "ws://127.0.0.1:7474/ws" }), "ws://127.0.0.1:7474/ws");
  assert.equal(bootLocalUrl({ gateway: false, saved: "ws://127.0.0.1:9999/ws", fallback: "ws://127.0.0.1:7474/ws" }), "ws://127.0.0.1:9999/ws");
});

test("a preferences import can never write the Local Bridge storage key", () => {
  assert.equal(IMPORTABLE_KEY.test(LOCAL_BRIDGE_STORAGE_KEY), false);
  const parsed = parsePrefsImport(JSON.stringify({ format: PREFS_EXPORT, prefs: { [LOCAL_BRIDGE_STORAGE_KEY]: "ws://evil.test/ws" } }));
  assert.equal(parsed.ok, false);
});
