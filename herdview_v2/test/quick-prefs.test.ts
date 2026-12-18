import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { clearPref, getPref } from "../src/lib/client/prefs.ts";
import type { QuickCommand } from "../src/lib/protocol/quick-commands.ts";
import {
  quickCommandsFromRaw,
  quickListPrefKey,
  readQuickCommands,
  writeQuickCommands,
} from "../src/ui/quick/quick-prefs.ts";

function fakeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  } as Storage;
}

function withStorage(t: TestContext): void {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { value: fakeStorage(), configurable: true });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  });
}

const row = (hostId: string, id: string): QuickCommand => ({
  id, label: "Test", kind: "terminal-command", text: "npm test", appendEnter: true, hostId,
});

test("lists are stored per host under s9.quick.<hostId>", (t) => {
  withStorage(t);
  assert.deepEqual(readQuickCommands("local"), []);
  writeQuickCommands("local", [row("local", "quick-1")]);
  writeQuickCommands("cloud:gate:one", [row("cloud:gate:one", "quick-1"), row("cloud:gate:one", "quick-2")]);
  assert.equal(quickListPrefKey("local"), "s9.quick.local");
  assert.deepEqual(readQuickCommands("local").map((c) => c.text), ["npm test"]);
  assert.deepEqual(readQuickCommands("cloud:gate:one").map((c) => c.id), ["quick-1", "quick-2"]);
  assert.deepEqual(readQuickCommands("other"), []);
  clearPref("s9.quick.local");
  assert.deepEqual(readQuickCommands("local"), []);
  assert.equal(readQuickCommands("cloud:gate:one").length, 2);
});

test("a stored list with a foreign host row never surfaces on this host or gets written", (t) => {
  withStorage(t);
  writeQuickCommands("local", [row("local", "quick-1"), row("other", "quick-2")]);
  const stored = getPref<string>("s9.quick.local", "");
  assert.match(stored, /npm test/);
  assert.doesNotMatch(stored, /"other"/);
  const mixed = JSON.stringify([row("other", "quick-9")]);
  assert.deepEqual(quickCommandsFromRaw(mixed, "local"), []);
  assert.equal(quickCommandsFromRaw("{not json", "local").length, 0);
  assert.equal(quickCommandsFromRaw(JSON.stringify({ id: "x" }), "local").length, 0);
});
