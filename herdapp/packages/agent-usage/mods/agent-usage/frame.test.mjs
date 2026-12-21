// node --test packages/agent-usage/mods/agent-usage/frame.test.mjs
// A dashboard draw reads the preferences once (quotaPrefs() is eight shared() reads and a sort, and
// the rulers, the charts' columns and the verdicts ask some thirty times per draw).
import test from "node:test";
import assert from "node:assert/strict";
import { functionsFrom } from "../../../../docs/tests/mod-view.mjs";

const load = () => {
  let reads = 0, stringify = 0;
  const prefs = () => ({ codexSources: [{ id: "a" }], hidden: {} });
  const JSON2 = { ...JSON, stringify: (v) => { stringify++; return JSON.stringify(v); } };
  const f = functionsFrom(new URL("./main.js", import.meta.url), {
    JSON: JSON2, HOUR_MS: 3_600_000, View: class {}, AGENT_LIST: [], shared, quotaPrefs: () => { reads++; return prefs(); },
  }, ["prefsNow", "prefsJson", "withinFrame"]);
  return { f, get reads() { return reads; }, get stringify() { return stringify; } };
};
const shared = () => undefined;

test("inside a draw the preferences and their JSON are the draw's; outside, every ask reads", () => {
  const h = load(), { f } = h;
  const own = { codexSources: [] };
  const back = f.withinFrame(own, () => {
    assert.equal(f.prefsNow(), own);
    assert.equal(f.prefsNow(), own);
    const a = f.prefsJson(own), b = f.prefsJson(own);
    assert.equal(a, b);
    assert.equal(h.stringify, 1, "made once for the draw");
    return "drawn";
  });
  assert.equal(back, "drawn");
  assert.equal(h.reads, 0, "the draw read the host for nothing: the preferences came in");
  assert.notEqual(f.prefsNow(), own);
  assert.notEqual(f.prefsNow(), f.prefsNow());
  assert.equal(h.reads, 3, "each ask outside a draw reads");
});

test("a draw that throws leaves no frame behind", () => {
  const { f } = load();
  assert.throws(() => f.withinFrame({}, () => { throw new Error("boom"); }));
  assert.equal(typeof f.prefsNow(), "object");
});
