// learn-orca-paseo-3 ticket 01: a file reference in an agent's words (`src/lib/client/file-links.ts`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { splitFileLinks, fileLinkOf } from "../src/lib/client/file-links.ts";

const root = "/home/bom/source/herdgate";
const plain = { rel: "src/x.ts", line: null, column: null, endLine: null, endColumn: null };

test("the forms a writer uses", () => {
  assert.deepEqual(fileLinkOf("src/x.ts", root), plain);
  assert.deepEqual(fileLinkOf("src/x.ts:12", root), { ...plain, line: 12 });
  assert.deepEqual(fileLinkOf("src/x.ts:12:5", root), { ...plain, line: 12, column: 5 });
  assert.deepEqual(fileLinkOf("src/x.ts:12-20", root), { ...plain, line: 12, endLine: 20 });
  assert.deepEqual(fileLinkOf("src/x.ts#L12", root), { ...plain, line: 12 });
  assert.deepEqual(fileLinkOf("src/x.ts#L12-L20", root), { ...plain, line: 12, endLine: 20 });
  assert.deepEqual(fileLinkOf("src/x.ts(12,5-20)", root), { ...plain, line: 12, column: 5, endColumn: 20 });
  assert.deepEqual(fileLinkOf("src/x.ts(12)", root), { ...plain, line: 12 });
  // a line number of 0 or more is never below 1
  assert.equal(fileLinkOf("src/x.ts:0", root)?.line, 1);
});

test("the sentence around a reference is not part of it", () => {
  assert.deepEqual(fileLinkOf("`src/x.ts:12`.", root), { ...plain, line: 12 });
  assert.deepEqual(fileLinkOf("(src/x.ts:12)", root), { ...plain, line: 12 }, "parentheses around a reference are the sentence's");
  assert.deepEqual(fileLinkOf("src/x.ts(12,5)", root), { ...plain, line: 12, column: 5 }, "…unless the form's own");
  assert.deepEqual(fileLinkOf("\"src/x.ts\",", root), plain);
  assert.deepEqual(fileLinkOf("./src/x.ts", root), plain);
  assert.deepEqual(fileLinkOf("/home/bom/source/herdgate/src/x.ts:3", root), { ...plain, line: 3 });
  assert.equal(fileLinkOf("src/X.TS", root)?.rel, "src/X.TS", "the extension check ignores case, the path keeps it");
});

test("text, not a link: outside the root, not a path, a URL, a Windows path, an unknown name", () => {
  for (const token of ["../x.ts", "src/../x.ts", "/etc/passwd", "foo.bar:baz", "C:\\x\\y.ts", "https://x.dev/y.ts", "mailto:a@b.ts", "src/", "src//x.ts", "x y.ts", "notes", "src/.git/config", "src/x.ts/"]) {
    assert.equal(fileLinkOf(token, root), null, token);
  }
  // a known file without an extension is a link; an unknown one is text
  assert.deepEqual(fileLinkOf("Dockerfile", root), { ...plain, rel: "Dockerfile" });
  assert.deepEqual(fileLinkOf("docs/Makefile:4", root), { ...plain, rel: "docs/Makefile", line: 4 });
  assert.equal(fileLinkOf("scripts/build", root), null);
  // a root that ends with a slash resolves the same way
  assert.deepEqual(fileLinkOf("/home/bom/source/herdgate/src/x.ts", "/home/bom/source/herdgate/"), plain);
});

test("a run of text keeps its words and names its links, left to right", () => {
  const parts = splitFileLinks("See src/x.ts:12 and docs/README.md, then ../x.ts (not a link). https://x.dev/a.ts stays.", root);
  assert.deepEqual(
    parts.map((part) => part.kind === "link" ? ["link", part.rel, part.line] : ["text", part.text]),
    [
      ["text", "See "],
      ["link", "src/x.ts", 12],
      ["text", " and "],
      ["link", "docs/README.md", null],
      ["text", ", then ../x.ts (not a link). https://x.dev/a.ts stays."],
    ],
  );
  assert.deepEqual(splitFileLinks("no files here", root), [{ kind: "text", text: "no files here" }]);
  assert.deepEqual(splitFileLinks("src/x.ts", root).map((part) => part.kind), ["link"]);
});
