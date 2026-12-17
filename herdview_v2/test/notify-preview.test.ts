// learn-orca-paseo-3 ticket 03: what a notification says of the agent's words (`src/lib/client/notify-preview.ts`).
import { test } from "node:test";
import { notifyBody, notifyTitleLine, previewOf, stripMarkdown, PREVIEW_MAX } from "../src/lib/client/notify-preview.ts";
import assert from "node:assert/strict";

test("markdown is stripped: fences, headings, lists, quotes, bold, links, code; whitespace is folded", () => {
  const text = [
    "## Done",
    "",
    "> quoted words",
    "",
    "- **first** point",
    "- second `code` point",
    "",
    "```ts",
    "const hidden = true;",
    "```",
    "",
    "see [the docs](https://example.dev) and *italic*.",
    "| a | b |",
    "|---|---|",
    "| 1 | 2 |",
  ].join("\n");
  assert.equal(stripMarkdown(text), ["Done", "", "quoted words", "", "first point", "second code point", "", "", "", "see the docs and italic.", "a · b", "", "1 · 2"].join("\n"));
  assert.equal(previewOf(text), "Done quoted words first point second code point see the docs and italic. a · b 1 · 2");
  assert.equal(previewOf("line one\nline   two\t\tthree"), "line one line two three");
});

test("cut at 220 with an ellipsis, at a word when there is one near the end; short text untouched", () => {
  const long = Array.from({ length: 60 }, (_, i) => `word${i}`).join(" ");
  const cut = previewOf(long);
  assert.ok(cut.length <= PREVIEW_MAX && cut.length >= PREVIEW_MAX * 0.6, `cut near ${PREVIEW_MAX}, got ${cut.length}`);
  assert.ok(cut.endsWith("…"));
  assert.ok(previewOf("x".repeat(300)).length === PREVIEW_MAX, "no word to cut at: exactly the limit");
  assert.ok(long.startsWith(cut.slice(0, -1)), "the cut text is the start of the original");
  assert.equal(previewOf("short"), "short");
  assert.equal(previewOf(""), "");
});

test("the body falls back to words when nothing is left, and the title line names the machine only when there is one", () => {
  assert.equal(notifyBody("```\ncode only\n```", "Finished working."), "Finished working.");
  assert.equal(notifyBody(null, "Open the pane to answer."), "Open the pane to answer.");
  assert.equal(notifyBody("All **done**.", "fallback"), "All done.");
  assert.equal(notifyTitleLine("pi · sync", null), "pi · sync");
  assert.equal(notifyTitleLine("pi · sync", "laptop"), "pi · sync · laptop");
});
