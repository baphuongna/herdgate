import test from "node:test";
import assert from "node:assert/strict";
import { functionsFrom } from "../../../../docs/tests/mod-view.mjs";

function setup() {
  const calls = [];
  const unread = new Set(["a1"]);
  let pinned = { a1: false, a2: false, a3: true };
  const list = [
    { address: "a1", status: "idle", pane: "p1", pinned: false, focused: true },
    { address: "a2", status: "idle", pane: "p2", pinned: false },
    { address: "a3", status: "idle", pane: "p3", pinned: true },
  ];
  const host = {
    agents: () => list.map((a) => ({ ...a, pinned: pinned[a.address] })),
    run: (cmd, args) => calls.push([cmd, args]),
    props: () => ({}),
    openOverlay: (o) => calls.push(["open", o]),
    closeOverlay: () => {},
    theme: () => ({}),
    keys: () => [],
    window: () => null,
    formatShortcut: () => "",
    pinned: undefined,
    marked: (id) => unread.has(id),
    mark: (id) => unread.add(id),
    unmark: (id) => unread.delete(id),
    colorOf: () => null,
    openColorMenu: () => {},
    pins: {
      drawn: (xs) => xs,
      toggle: () => {},
      setPinned: (xs, value) => {
        for (const a of xs) pinned[a.address] = value;
        calls.push(["pin", xs.map((a) => a.address), value]);
      },
    },
  };
  const { rows, openAgentMenu } = functionsFrom(new URL("./agent-menu.js", import.meta.url), host, ["rows", "openAgentMenu"]);
  return { rows, openAgentMenu, calls, unread };
}

const labels = (list) => Array.from(list, (r) => r.label);
const byLabel = (list, prefix) => list.find((r) => (r.label ?? "").startsWith(prefix));

test("a multi-agent menu offers only the actions that apply to the picked agents", () => {
  const { rows, calls, unread } = setup();
  const all = rows("a1", "mark-agents-unread", ["a1", "a2", "a3"]);
  assert.deepEqual(labels(all), [
    "Mark 1 as read",
    "Mark 2 idle as unread",
    "Pin 2",
    "Unpin 1",
    "Close 1 idle agent",
  ]);
  byLabel(all, "Mark 1 as read").act();
  assert.equal(unread.has("a1"), false);
  byLabel(all, "Mark 2 idle").act();
  assert.equal(unread.has("a2"), true);
  assert.equal(unread.has("a3"), true);
  byLabel(all, "Pin 2").act();
  assert.deepEqual(calls.at(-1), ["pin", ["a1", "a2"], true]);
  byLabel(all, "Unpin 1").act();
  assert.deepEqual(calls.at(-1), ["pin", ["a3"], false]);
  // The rows are read when the menu opens: only the idle, unpinned, unread agent was closable then.
  byLabel(all, "Close 1 idle agent").act();
  assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1))), ["pane.close", { pane: "p2" }]);
  assert.equal(byLabel(all, "Close").confirm, true);
  // Single agent still gets its own menu.
  unread.add("a1");
  const single = rows("a1", "mark-agents-unread", null);
  assert.ok(labels(single).includes("Mark as read"));
  assert.ok(labels(single).includes("Mark with a color…"));
});

test("opening the menu with a selection passes it to the popup and sizes for several rows", () => {
  const { openAgentMenu, calls } = setup();
  openAgentMenu("mark-agents-unread", { address: "a1" }, ["a1", "a2"]);
  assert.equal(calls.at(-1)[1].width, 230);
  assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1)[1].props.agentMenu.selection)), ["a1", "a2"]);
  openAgentMenu("mark-agents-unread", { address: "a1" });
  assert.equal(calls.at(-1)[1].props.agentMenu.selection, null);
  assert.equal(calls.at(-1)[1].height, 152);
});
