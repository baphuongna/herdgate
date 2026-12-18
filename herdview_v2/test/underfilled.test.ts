import { deepStrictEqual } from "node:assert/strict";
import { it } from "node:test";
import { shouldFill } from "../src/ui/chat/underfilled.ts";

it("fills a short column at most once and leaves later pages to the reader", () => {
  deepStrictEqual([
    shouldFill(300, 800, true, false),
    shouldFill(959, 800, true, false),
    shouldFill(960, 800, true, false),
    shouldFill(1200, 800, true, false),
    shouldFill(1200, 800, false, false),
    shouldFill(300, 800, true, true),
    shouldFill(0, 0, true, false),
  ], [true, true, false, false, false, false, false]);
});
