import assert from "node:assert/strict";
import { test } from "node:test";
import { creationTargets } from "../src/components/workbench/availability.ts";

const host = (hc: boolean, tui: boolean, status = "online") => ({
  status,
  hello: { backends: [{ backend: "hc" as const, online: hc }, { backend: "tui" as const, online: tui }] },
});

test("New Terminal defaults to a valid form with only one backend", () => {
  assert.deepEqual(creationTargets(host(true, false), 0), ["hc"]);
  assert.deepEqual(creationTargets(host(false, true), 0), ["tui-ws"]);
  assert.deepEqual(creationTargets(host(false, true), 1), ["tui-tab", "tui-ws"]);
});

test("New Terminal offers no backend before connect or on reconnect", () => {
  assert.deepEqual(creationTargets(host(true, true, "reconnecting"), 2), []);
  assert.deepEqual(creationTargets(host(false, false), 0), []);
  assert.deepEqual(creationTargets({ status: "online", hello: null }, 0), []);
});
