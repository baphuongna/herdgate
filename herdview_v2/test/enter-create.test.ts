import assert from "node:assert/strict";
import { test } from "node:test";
import { shouldEnterCreate } from "../src/lib/client/enter-create.ts";

test("Enter creates only when not composing or already prevented", () => {
  const event = { key: "Enter", defaultPrevented: false, isComposing: false, keyCode: 13 };
  assert.equal(shouldEnterCreate(event), true);
  assert.equal(shouldEnterCreate({ ...event, key: "a" }), false);
  assert.equal(shouldEnterCreate({ ...event, defaultPrevented: true }), false);
  assert.equal(shouldEnterCreate({ ...event, isComposing: true }), false);
  assert.equal(shouldEnterCreate({ ...event, keyCode: 229 }), false);
});
