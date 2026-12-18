// learn-orca-paseo-3 ticket 05: the path a hit's shown snippet names, read by the chat prose's own rule.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileNamedBy } from "../src/ui/search/open-file.ts";

const ROOT = "/work/app";

test("a mention wholly inside the snippet is a link, resolved against the pane's root", () => {
  assert.deepEqual(fileNamedBy("see docs/x.md for the table", ROOT), { rel: "docs/x.md", line: null, column: null, endLine: null, endColumn: null });
  assert.deepEqual(fileNamedBy("notes at docs/x.md:12:5 and more", ROOT), { rel: "docs/x.md", line: 12, column: 5, endLine: null, endColumn: null });
  assert.deepEqual(fileNamedBy("`src/a.ts:7` was touched", ROOT), { rel: "src/a.ts", line: 7, column: null, endLine: null, endColumn: null });
});

test("a mention that touches a cut end is not a path: its name or line may be truncated", () => {
  assert.equal(fileNamedBy("\u2026docs/x.md:12 came from the cut", ROOT), null, "leading cut before the path");
  assert.equal(fileNamedBy("and the file was docs/x.md:12\u2026", ROOT), null, "trailing cut after the line");
  assert.equal(fileNamedBy("(\u2026src/a.ts) in the cut", ROOT), null, "leading cut inside quotes");
  assert.equal(fileNamedBy("\u2026docs/x.md:12 then docs/y.md:3 is whole", ROOT)?.rel, "docs/y.md", "a later whole mention still counts");
});

test("words with no path, or a path outside the root, give nothing", () => {
  assert.equal(fileNamedBy("herdgate usage looks fine", ROOT), null);
  assert.equal(fileNamedBy("see ../other/x.md and /etc/passwd.md", ROOT), null, "outside the root is plain text");
  assert.equal(fileNamedBy("", ROOT), null);
});
