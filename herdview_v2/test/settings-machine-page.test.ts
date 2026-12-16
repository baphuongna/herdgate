/*
 * learn-10: one page per machine, proved without a browser — the link, the fallback, the attempts ring and the mute.
 *
 * The four claims the ticket's first acceptance line names:
 *   - `#settings/machines/<id>` parses the id (and only under the section that lists machines),
 *   - an id no machine carries resolves to the list rather than to an error or an empty page,
 *   - the attempts ring keeps 20, newest first, device-local, and never a path,
 *   - the mute writes `attention.mutedMachines` — the same list the tree's row menu writes (ticket 07),
 *   - and the tree's row menu carries "Machine settings", which lands the page's link (ticket step 1).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { machineSettingsLink, parseDeepLink } from "../src/lib/client/back-layers.ts";
import {
  HOST_ATTEMPTS_MAX, clearAttempts, hostAttemptsKey, parseAttempts, pushAttempt, readAttempts, recordAttempt, safeToken,
  type HostAttempt,
} from "../src/lib/client/host-attempts.ts";
import { MUTED_MACHINES_KEY, createAttention } from "../src/lib/client/attention-store.ts";
import { subscribePrefs } from "../src/lib/client/prefs.ts";
import { machineNodeOf } from "../src/lib/client/machine-page.ts";
import { readFileSync } from "node:fs";
import type { MachineNode } from "../src/lib/client/explorer-model.ts";

/**
 * A fake `localStorage` for the prefs store, which reads `globalThis.localStorage` at call time. Installed through
 * `defineProperty`, as `test/deep-link.test.ts:37` does: under this Node the global is a flag-gated accessor, so a plain
 * assignment is ignored and every pref silently no-ops.
 */
function fakeStorage(): () => void {
  const box = new Map<string, string>();
  const saved = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    writable: true,
    value: {
      get length() { return box.size; },
      clear() { box.clear(); },
      getItem: (key: string) => box.get(key) ?? null,
      key: (index: number) => [...box.keys()][index] ?? null,
      removeItem: (key: string) => { box.delete(key); },
      setItem: (key: string, value: string) => { box.set(key, String(value)); },
    } as Storage,
  });
  return () => {
    if (saved) Object.defineProperty(globalThis, "localStorage", saved);
    else delete (globalThis as { localStorage?: Storage }).localStorage;
  };
}

test("the machine page's link: `#settings/machines/<id>` parses the id, and only under the machines section", () => {
  const link = parseDeepLink("#settings/machines/host%3Aabc");
  assert.deepEqual(link, { kind: "settings", section: "machines", machine: "host:abc" });
  // The page's own writer round-trips through the parser: what the row menu sets is what the layer reads.
  assert.deepEqual(parseDeepLink(machineSettingsLink("fleet:dev-1")), { kind: "settings", section: "machines", machine: "fleet:dev-1" });
  assert.equal(machineSettingsLink("fleet:dev-1"), "#settings/machines/fleet%3Adev-1");
  // Deeper than one machine, or a machine under another section, is not a page.
  assert.equal(parseDeepLink("#settings/machines/a/b"), null);
  assert.equal(parseDeepLink("#settings/terminal/host%3Aabc"), null);
  // The list itself, and an unknown id, still parse: the fallback is the fleet's answer, not the parser's.
  assert.deepEqual(parseDeepLink("#settings/machines"), { kind: "settings", section: "machines" });
  assert.deepEqual(parseDeepLink("#settings/machines/nope"), { kind: "settings", section: "machines", machine: "nope" });
  // learn-09's row link keeps its precedence: a `?setting=` names a row, and the row decides the section.
  assert.deepEqual(parseDeepLink("#settings/machines?setting=terminal.fontSize"), { kind: "settings", section: "terminal", setting: "terminal.fontSize" });
});

test("an id the fleet does not carry is the list, not an error and not an empty page", () => {
  const node = (id: string): MachineNode => ({ id } as MachineNode);
  const nodes = [node("host:abc"), node("fleet:dev-1")];
  assert.equal(machineNodeOf(nodes, "host:abc")?.id, "host:abc");
  assert.equal(machineNodeOf(nodes, "gone:away"), null, "an unknown id draws the list");
  assert.equal(machineNodeOf(nodes, null), null, "no id is the list");
  assert.equal(machineNodeOf([], "host:abc"), null, "a device with no machines still draws the list");
});

test("the attempts ring keeps 20, newest first, under a key of its own machine", () => {
  const restore = fakeStorage();
  try {
    const attempt = (n: number): HostAttempt => ({ at: 1_000 + n, method: "connect", code: "online" });
    for (let n = 0; n < 25; n += 1) recordAttempt("host:abc", attempt(n));
    const ring = readAttempts("host:abc");
    assert.equal(ring.length, HOST_ATTEMPTS_MAX, "the ring is capped at 20");
    assert.deepEqual(ring.map((entry) => entry.at), Array.from({ length: 20 }, (_, i) => 1_000 + 24 - i), "newest first, oldest dropped");
    // Device-local, one key per machine: the two machines never share a ring.
    assert.ok(globalThis.localStorage.getItem(`herdview.pref.${HOST_ATTEMPTS_PREFIX_KEY}`) !== null, "the ring is in the pref store");
    assert.equal(hostAttemptsKey("host:abc"), HOST_ATTEMPTS_PREFIX_KEY);
    recordAttempt("fleet:dev-1", { at: 5_000, method: "snapshot", code: "ready" });
    assert.deepEqual(readAttempts("fleet:dev-1").map((entry) => entry.code), ["ready"]);
    assert.equal(readAttempts("host:abc").length, 20, "the other machine's ring is untouched");
    // Forget one machine's ring, keep the other's.
    clearAttempts("host:abc");
    assert.deepEqual(readAttempts("host:abc"), []);
    assert.equal(readAttempts("fleet:dev-1").length, 1);
  } finally {
    restore();
  }
});

test("no path survives: a method or code that is not a token is kept as `?`, and the store never holds a slash", () => {
  const restore = fakeStorage();
  try {
    assert.equal(safeToken("/home/bom/.ssh/id_ed25519"), "?");
    assert.equal(safeToken("ws://127.0.0.1:7474/ws"), "?");
    assert.equal(safeToken("E_HOST"), "E_HOST", "a real code is kept as it is");
    recordAttempt("host:abc", { at: 1_000, method: "/home/bom/secret", code: "/etc/passwd" });
    const raw = globalThis.localStorage.getItem(`herdview.pref.${HOST_ATTEMPTS_PREFIX_KEY}`) ?? "";
    assert.ok(!raw.includes("/"), `the stored ring carries no path: ${raw}`);
    assert.deepEqual(readAttempts("host:abc"), [{ at: 1_000, method: "?", code: "?" }]);
    // A hand-written value is validated on read too: a bad `at` drops the entry, a good one keeps its words.
    assert.deepEqual(parseAttempts(JSON.stringify([{ at: 0, method: "connect", code: "online" }])), []);
    assert.deepEqual(parseAttempts("{not json"), []);
    assert.deepEqual(parseAttempts(JSON.stringify([{ at: 9, method: "connect", code: "online" }])), [{ at: 9, method: "connect", code: "online" }]);
    assert.deepEqual(pushAttempt([], { at: 9, method: "connect", code: "offline" }, 1), [{ at: 9, method: "connect", code: "offline" }]);
  } finally {
    restore();
  }
});

test("muting from the machine's page writes the list the tree's row menu writes", () => {
  const restore = fakeStorage();
  try {
    const store = createAttention({
      seen: { load: () => new Map(), save: () => {} },
      timers: { setTimeout: () => 0, clearTimeout: () => {} },
      now: () => 1_000,
    });
    // The wiring the app runs at boot (`attention-store.ts:309`): a pref write re-reads the mute lists.
    const stopPrefs = subscribePrefs(() => store.rereadMutes());
    store.toggleMachine("host:abc", true);
    assert.deepEqual(JSON.parse(globalThis.localStorage.getItem(`herdview.pref.${MUTED_MACHINES_KEY}`) ?? "null"), ["host:abc"]);
    assert.deepEqual(store.getSnapshot().mutedMachines, ["host:abc"], "the snapshot the page draws is the same list");
    store.toggleMachine("host:abc", false);
    assert.deepEqual(JSON.parse(globalThis.localStorage.getItem(`herdview.pref.${MUTED_MACHINES_KEY}`) ?? "null"), []);
    stopPrefs();
    store.stop();
  } finally {
    restore();
  }
});

/** The key this file asserts against, spelled once (`hostAttemptsKey` is the definition under test). */
const HOST_ATTEMPTS_PREFIX_KEY = "host.attempts.host:abc";

/**
 * The row menu cannot be imported here: `explorer-actions.ts` reaches `RowActions.tsx`, and this loader cannot load a
 * component (no `.tsx`). The wiring is therefore read from the two sources, the way `setting-row-hint.test.ts` reads
 * `row-hint.tsx`: the id the menu adds, the testid it carries, and the link it writes.
 */
test("the tree's row menu offers Machine settings, and it writes the page's own link", () => {
  const actions = readFileSync(new URL("../src/components/explorer/explorer-actions.ts", import.meta.url), "utf8");
  const add = /add\("machineSettings", t\("(settings\.machine\.open)"\), \(\) => \{ deps\.close\(\); location\.hash = machineSettingsLink\(machineId\); \}\)/.exec(actions);
  assert.ok(add, "the menu adds machineSettings, closes the dialog, and writes machineSettingsLink(machineId)");
  assert.equal(add[1], "settings.machine.open", "under the translated label");
  assert.match(actions, /if \(target\.machine\) \{\n\s+const machineId = target\.machine\.id;/, "for every machine row, not only a pane or space");
  const rows = readFileSync(new URL("../src/components/explorer/RowActions.tsx", import.meta.url), "utf8");
  assert.match(rows, /"machineSettings"/, "the id is a RowAction");
  assert.match(rows, /machineSettings: TESTID\.explorer\.actionMachineSettings/, "and has a testid of its own");
  const link = parseDeepLink(machineSettingsLink("host:abc"));
  assert.equal(link && "machine" in link ? link.machine : null, "host:abc", "the link it writes lands this page");
});
