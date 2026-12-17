// learn-04 02: the waiting ring's dash array — pure arithmetic, no DOM.
import assert from "node:assert/strict";
import { test } from "node:test";
import { dashArray } from "../src/ui/motion/waiting-ring.ts";

test("dashArray(radius, 8): eight equal dashes and gaps close the circle", () => {
  const radius = 4;
  const parts = dashArray(radius, 8).split(" ").map(Number);
  assert.equal(parts.length, 2, "one dash and one gap repeated by the stroke");
  assert.ok(parts.every((n) => Number.isFinite(n) && n > 0));
  assert.equal(parts[0], parts[1], "dash and gap are equal");
  const circumference = 2 * Math.PI * radius;
  const total = parts[0] * 2 * 8;
  assert.ok(Math.abs(total - circumference) / circumference < 0.01, `8 pairs (${total}) close the circumference (${circumference}) within 1 %`);
});
