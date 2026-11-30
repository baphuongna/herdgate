import assert from "node:assert/strict";
import { test } from "node:test";
import { RECEIPT_FRESH_MS, receiptFresh } from "../src/lib/client/seen.ts";

test("a receipt is reused only while the row's reported state is the same and the read is recent", () => {
  const now = 1_000_000;
  assert.equal(receiptFresh(undefined, "idle", now), false, "no receipt yet");
  const receipt = { at: now - 5_000, rowState: "idle" };
  assert.equal(receiptFresh(receipt, "idle", now), true);
  assert.equal(receiptFresh(receipt, "idle", now + RECEIPT_FRESH_MS), false, "too old: read again");
  assert.equal(receiptFresh(receipt, "done", now), false, "the row changed state: read again even if the receipt is fresh");
  assert.equal(receiptFresh({ at: Number.NaN, rowState: "idle" }, "idle", now), false, "an unreadable age is no receipt");
});
