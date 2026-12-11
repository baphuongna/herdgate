import { test } from "node:test";
import assert from "node:assert/strict";
import { createTargetAllowed } from "../src/lib/client/create-target.ts";

test("New destination must still be the opened host, online and act", () => {
  assert.equal(createTargetAllowed("A", "A", "online", true), true);
  assert.equal(createTargetAllowed("A", "B", "online", true), false);
  assert.equal(createTargetAllowed("A", "A", "reconnecting", true), false);
  assert.equal(createTargetAllowed("A", "A", "online", false), false);
});
