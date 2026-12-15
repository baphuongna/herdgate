// learn-08: the right bar's tab counts. Pure: no React, no host — the two numbers a tab can show, and the rule that
// a count of 0 is no badge at all (so the tab never draws a "0").
import assert from "node:assert/strict";
import { test } from "node:test";
import { badgeCount, rightBarCounts } from "../src/ui/rightbar/counts.ts";

test("a count of 0, or nothing to count, is no badge", () => {
  assert.equal(badgeCount(0), undefined);
  assert.equal(badgeCount(null), undefined);
  assert.equal(badgeCount(undefined), undefined);
  assert.equal(badgeCount(Number.NaN), undefined);
  assert.equal(badgeCount(Number.POSITIVE_INFINITY), undefined);
  // A count is a whole number of things: 2.7 files is 2, and a negative never becomes a badge.
  assert.equal(badgeCount(2.7), 2);
  assert.equal(badgeCount(-3), undefined);
  assert.equal(badgeCount(1), 1);
});

test("git changed files and waiting panes land on their own tabs; Files has none", () => {
  assert.deepEqual(rightBarCounts({ gitChanged: 3, waiting: 2 }), { agent: 2, files: undefined, git: 3 });
  assert.deepEqual(rightBarCounts({ gitChanged: 0, waiting: 0 }), { agent: undefined, files: undefined, git: undefined });
  assert.deepEqual(rightBarCounts({ gitChanged: null, waiting: null }), { agent: undefined, files: undefined, git: undefined });
  // One side known and the other not: only the known tab carries a badge.
  assert.deepEqual(rightBarCounts({ gitChanged: 5, waiting: null }), { agent: undefined, files: undefined, git: 5 });
  assert.deepEqual(rightBarCounts({ gitChanged: null, waiting: 1 }), { agent: 1, files: undefined, git: undefined });
  // The three keys are always there, so a component reads counts.git without a guard.
  assert.deepEqual(Object.keys(rightBarCounts({ gitChanged: null, waiting: null })).sort(), ["agent", "files", "git"]);
});

test("the tabs' testids carry data-count: the number, or empty when there is none", () => {
  const counts = rightBarCounts({ gitChanged: 3, waiting: 0 });
  const dataCount = (value: number | undefined): string => (value === undefined ? "" : String(value));
  assert.equal(dataCount(counts.git), "3", "the Git tab says 3");
  assert.equal(dataCount(counts.agent), "", "nothing waits: the Agent tab's data-count is empty, and its badge is absent");
  assert.equal(dataCount(counts.files), "", "Files never has a count");
});
