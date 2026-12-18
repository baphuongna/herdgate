import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { formatRoute, parseRoute, sameRoute } from "../src/lib/client/route.ts";

describe("hash routes", () => {
  test("parses each top-level view", () => {
    assert.deepEqual(parseRoute("#/w"), { view: "workspaces" });
    assert.deepEqual(parseRoute("#/agents"), { view: "agents" });
    assert.deepEqual(parseRoute("#/machines"), { view: "machines" });
    assert.deepEqual(parseRoute("#/catalog"), { view: "catalog" });
    assert.deepEqual(parseRoute("#/search"), { view: "search" });
    assert.equal(formatRoute({ view: "search" }), "#/search");
    assert.deepEqual(parseRoute("#/insights"), { view: "insights" });
    assert.equal(formatRoute({ view: "insights" }), "#/insights");
  });

  test("a machine id survives encoding both ways", () => {
    const route = { view: "machines" as const, machineId: "gate 01/α" };
    assert.equal(formatRoute(route), "#/machines/gate%2001%2F%CE%B1");
    assert.deepEqual(parseRoute(formatRoute(route)), route);
  });

  test("legacy deep links and junk are not routes", () => {
    for (const hash of ["", "#", "#pane=w1:p2", "#host=0123456789ab&pane=w1%3Ap2", "#settings/terminal", "#/nope", "#/agents/x", "#/machines/a/b", "#/machines/%E0"]) {
      assert.equal(parseRoute(hash), null, hash);
    }
  });

  test("sameRoute compares the machine id only on the machines view", () => {
    assert.equal(sameRoute({ view: "machines", machineId: "a" }, { view: "machines", machineId: "b" }), false);
    assert.equal(sameRoute({ view: "agents" }, { view: "agents" }), true);
    assert.equal(sameRoute(null, { view: "agents" }), false);
    assert.equal(sameRoute(null, null), true);
  });
});
