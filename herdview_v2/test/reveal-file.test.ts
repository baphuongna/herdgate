// learn-orca-paseo-3 ticket 05: the reveal-file request store (`ui/files/reveal-file.ts`) — the part that is not the hook.
import { test } from "node:test";
import assert from "node:assert/strict";
import { clearRevealFile, pendingRevealFile, requestRevealFile } from "../src/ui/files/reveal-file.ts";

const link = (rel: string, line: number | null = null) => ({ rel, line, column: null, endLine: null, endColumn: null });

test("a request is pending until served; a later request replaces the earlier one with a new sequence", () => {
  assert.equal(pendingRevealFile(), null);
  requestRevealFile(link("docs/x.md", 12));
  assert.deepEqual(pendingRevealFile(), { file: link("docs/x.md", 12), pane: null, seq: 1 }, "no pane named: any workbench may serve it");
  clearRevealFile(0);
  assert.deepEqual(pendingRevealFile()?.seq, 1, "clearing another sequence leaves it");
  requestRevealFile(link("src/a.ts"), "tui:w1:p1");
  assert.deepEqual(pendingRevealFile(), { file: link("src/a.ts"), pane: "tui:w1:p1", seq: 2 }, "the pane travels with the file");
  clearRevealFile(2);
  assert.equal(pendingRevealFile(), null);
  requestRevealFile(link(""));
  assert.equal(pendingRevealFile(), null, "an empty rel is not a request");
});
