import test from "node:test";
import assert from "node:assert/strict";
import { functionsFrom } from "../../../../docs/tests/mod-view.mjs";

function load(live = ["t1", "vps/t2"]) {
  const store = {};
  const host = {
    shared: (k) => store[k],
    setShared: (k, v) => { store[k] = v; },
    terminals: () => live.map((address) => ({ address })),
  };
  const colors = functionsFrom(new URL("./agent-colors.js", import.meta.url), host,
    ["KEY", "PALETTE", "colors", "colorOf", "setColor", "tint"]);
  return { colors, store };
}

test("a color mark is kept per agent, cleared with null and pruned of dead addresses", () => {
  const { colors, store } = load();
  assert.equal(colors.colorOf("t1"), null);
  colors.setColor("t1", "#3B82F6");
  assert.equal(colors.colorOf("t1"), "#3B82F6");
  colors.setColor("vps/t2", "#22C55E");
  assert.deepEqual({ ...store[colors.KEY] }, { t1: "#3B82F6", "vps/t2": "#22C55E" });
  colors.setColor("t1", null);
  assert.equal(colors.colorOf("t1"), null);
  assert.equal(colors.colorOf("vps/t2"), "#22C55E");
  // A terminal that ended leaves the next write; a malformed color is refused.
  store[colors.KEY].gone = "#EF4444";
  store[colors.KEY]["vps/t2"] = "not-a-color";
  colors.setColor("t1", "#bad");
  assert.deepEqual({ ...store[colors.KEY] }, {});
  colors.setColor("t1", "#EF4444");
  assert.deepEqual({ ...store[colors.KEY] }, { t1: "#EF4444" });
});

test("a mark washes the row softly, stronger when focused", () => {
  const { colors } = load();
  assert.equal(colors.tint(null), null);
  assert.equal(colors.tint("#3B82F6"), "#3B82F626");
  assert.equal(colors.tint("#3B82F6", true), "#3B82F647");
});
