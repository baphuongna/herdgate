import test from "node:test";
import assert from "node:assert/strict";
import { functionsFrom } from "../../../../docs/tests/mod-view.mjs";

const { KEY, CHIPS, statusOf, counts, filter } = functionsFrom(new URL("./status-filter.js", import.meta.url), {}, ["KEY", "CHIPS", "statusOf", "counts", "filter"]);

test("status chips count every section before filtering and filter by the chosen one", () => {
  const list = [
    { address: "a", status: "blocked" }, { address: "b", status: "done" }, { address: "c", status: "working" },
    { address: "d", status: "working" }, { address: "e", status: "idle" },
  ];
  assert.equal(KEY, "agents.filter.status");
  assert.deepEqual(Array.from(CHIPS, (c) => c.id), ["", "blocked", "done", "working", "idle"]);
  assert.deepEqual({ ...counts(list) }, { blocked: 1, done: 1, working: 2, idle: 1 });
  assert.equal(statusOf("working"), "working");
  assert.equal(statusOf("bogus"), "");
  assert.equal(statusOf(null), "");
  assert.equal(filter(list, "working").length, 2);
  assert.equal(filter(list, "").length, 5);
  assert.equal(filter(list, "bogus").length, 5);
  // A status the list never reports is ignored by counts and filter.
  assert.deepEqual({ ...counts([{ status: "unseen" }]) }, { blocked: 0, done: 0, working: 0, idle: 0 });
});
