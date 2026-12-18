import { deepStrictEqual } from "node:assert/strict";
import { it } from "node:test";
import { readFailed, readStarted } from "../src/lib/client/transcript-read-phase.ts";

it("marks only a user retry as retrying, and reports its failure", () => {
  deepStrictEqual([
    readStarted("idle", false),
    readStarted("failed", false),
    readStarted("unavailable", true),
    readFailed(true, "transcript_unavailable"),
    readFailed(false, "transcript_unavailable"),
    readFailed(false, "other"),
  ], ["loading", "failed", "retrying", "failed", "unavailable", "failed"]);
});
