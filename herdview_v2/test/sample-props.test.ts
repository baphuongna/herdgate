import assert from "node:assert/strict";
import { test } from "node:test";
import { SAMPLE_PROPS } from "../src/app/base/_ui/sample-props.ts";

// The three items ticket 03 found throwing with no props, each needing exactly one required prop.
const REQUIRED: Record<string, string> = {
  "components/smart-recommendation": "options",
  "components/progress-tracker": "steps",
  "illustrations/team-invite": "avatars",
};

test("every item that throws without props has a sample for its required prop", () => {
  assert.deepEqual(Object.keys(SAMPLE_PROPS).sort(), Object.keys(REQUIRED).sort());
  for (const [key, prop] of Object.entries(REQUIRED)) {
    const value = SAMPLE_PROPS[key]?.[prop];
    assert.ok(Array.isArray(value) && value.length > 0, `${key} needs a non-empty ${prop}`);
  }
});

test("the invite sample has three avatars and every image is a data: URI the CSP allows", () => {
  const avatars = SAMPLE_PROPS["illustrations/team-invite"]?.avatars as { src: string }[];
  assert.equal(avatars.length, 3);
  for (const { src } of avatars) assert.match(src, /^data:image\/svg\+xml,/);
});
