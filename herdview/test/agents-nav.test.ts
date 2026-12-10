/*
 * Thanh điều hướng con của Agents — phần thuần: ba mục, thứ tự, và một luật số duy nhất "chưa biết thì
 * không có số". Không DOM, không RPC.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { NAV_VIEWS, navCount, workerCount } from "../src/lib/client/agents-nav.ts";

test("the sub-nav draws the board's three ways to read it, in that order", () => {
  assert.deepEqual([...NAV_VIEWS], ["board", "list", "subagents"]);
});

test("only the destination that nothing else counts carries a number", () => {
  // The board counts itself (lane filter, "n/M" while filtering): a badge there would count one thing twice.
  assert.equal(navCount("board", 12), null);
  assert.equal(navCount("list", 12), null);
  assert.equal(navCount("subagents", 12), 12);
  // Unknown is not zero.
  assert.equal(navCount("subagents", null), null);
});

test("a list that has not answered is unknown; an empty one that HAS answered is 0", () => {
  assert.equal(workerCount(false, 7), null, "the tree is closed: this screen keeps no stale number");
  assert.equal(workerCount(true, null), null, "still reading, failed, or no plugin on the host");
  assert.equal(workerCount(true, 0), 0, "an empty list that was read is a real 0");
  assert.equal(workerCount(true, 3), 3);
});
