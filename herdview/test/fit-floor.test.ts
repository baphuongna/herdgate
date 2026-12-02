import { test } from "node:test";
import { strict as assert } from "node:assert";
import { floorFontSize } from "../src/lib/client/fit-floor.ts";

const grid = { boxW: 380, boxH: 580, cols: 80, rows: 44 };
for (const [focused, base, expected] of [
  [true, 7.7, 11], [false, 7.7, 9], [true, 11, 11], [false, 11, 11],
  [true, 13, 13], [false, 13, 13], [true, 9.5, 11], [false, 9.5, 9.5],
] as const) {
  test(`measured font floor: ${focused ? "focused" : "other"} ${base}`, () => {
    assert.equal(floorFontSize({ ...grid, focused, base }), expected);
  });
}
test("unmeasured grid is unchanged", () => {
  assert.equal(floorFontSize({ ...grid, boxW: 0, focused: true, base: 7 }), 7);
});
