// learn-orca-paseo-3 ticket 01: the chat's prose from the markdown model — the pure parts (`src/lib/client/markdown-model.ts`,
// `src/lib/client/markdown-stabilize.ts`, `src/ui/chat/prose-path.ts`). The drawing is proven by `test/ui/chat-prose-firefox.mjs`.
import { test } from "node:test";
import { stabilize, openFence } from "../src/lib/client/markdown-stabilize.ts";
import assert from "node:assert/strict";
import { prosePath } from "../src/ui/chat/prose-path.ts";
import { parseMarkdown } from "../src/lib/client/markdown-model.ts";

test("the model keeps a paragraph's lines only when the chat asks (the File preview is unchanged)", () => {
  const [joined, kept] = [parseMarkdown("a\nb"), parseMarkdown("a\nb", { keepLines: true })];
  assert.equal("lines" in joined[0]!, false);
  assert.deepEqual((kept[0] as { lines?: string[] }).lines, ["a", "b"]);
  assert.deepEqual(joined[0], { kind: "paragraph", spans: [{ kind: "text", text: "a b" }] });
});

test("every block the chat draws is read: heading, table, quote, fence, list; an unsafe link stays text", () => {
  const blocks = parseMarkdown("## Result\n\n| one | two |\n|-----|-----|\n| 3 | 4 |\n\n> noted\n\n```ts\nlet a = 1\n```\n\n- one\n- two\n\n[x](javascript:alert(1)) [docs](https://example.dev/a)", { keepLines: true });
  assert.deepEqual(blocks.map((b) => b.kind), ["heading", "table", "quote", "code", "list", "paragraph"]);
  assert.deepEqual(blocks[0], { kind: "heading", level: 2, spans: [{ kind: "text", text: "Result" }] });
  assert.equal((blocks[1] as Extract<(typeof blocks)[number], { kind: "table" }>).head.length, 2);
  const table = blocks[1] as Extract<(typeof blocks)[number], { kind: "table" }>;
  assert.equal(table.rows.length, 1);
  const list = blocks[4] as Extract<(typeof blocks)[number], { kind: "list" }>;
  assert.equal(list.items.length, 2);
  const last = blocks.at(-1) as Extract<(typeof blocks)[number], { kind: "paragraph" }>;
  assert.deepEqual(last.spans, [
    { kind: "text", text: "x" },
    { kind: "text", text: " " },
    { kind: "link", text: "docs", href: "https://example.dev/a" },
  ]);
});

test("one paragraph without a blank line keeps today's look; a block of its own goes through the model", () => {
  assert.equal(prosePath("Done. Changed `src/x.ts` and **ran** the tests."), "plain");
  assert.equal(prosePath("- one\n- two"), "plain");
  assert.equal(prosePath("first\nsecond"), "plain", "one paragraph, two lines: today's look");
  assert.equal(prosePath("first\n\nsecond"), "blocks");
  assert.equal(prosePath("## Title\nthen"), "blocks");
  assert.equal(prosePath("```ts\nlet a = 1\n```"), "blocks");
  assert.equal(prosePath("~~~\nx\n~~~"), "blocks");
  assert.equal(prosePath("> quoted"), "blocks");
  assert.equal(prosePath("| left | right |\n|------|-------|"), "blocks");
  assert.equal(prosePath("a | b\n- not a divider"), "plain", "a pipe in a sentence is not a table");
});

test("stabilize closes what the writer left open at the end, and leaves closed text untouched", () => {
  assert.equal(openFence("```ts\nlet a = 1"), "```");
  assert.equal(openFence("~~~\nx\n~~~"), null);
  assert.equal(openFence("````\n```\n````"), null, "a shorter fence does not close a longer one");
  assert.equal(openFence("text\n```\ncode\n```\nafter"), null);
  assert.equal(stabilize("```ts\nlet a = 1"), "```ts\nlet a = 1\n```");
  assert.equal(stabilize("~~~sh\necho\n"), "~~~sh\necho\n~~~");
  assert.equal(stabilize("open `span"), "open `span`");
  assert.equal(stabilize("bold **here"), "bold **here**");
  assert.equal(stabilize("gone **and `both"), "gone **and `both`**");
  assert.equal(stabilize("closed `span` and **bold**\n\nnext paragraph with `x"), "closed `span` and **bold**\n\nnext paragraph with `x`", "only the last paragraph is repaired");
  assert.equal(stabilize("```\nopen fence with ` inside"), "```\nopen fence with ` inside\n```", "inside an open fence nothing inline is closed");
  const closed = "## T\n\n- a\n- b\n\n```\nx\n```\n\ndone `y` and **z**\n";
  assert.equal(stabilize(closed), closed);
  assert.equal(stabilize("trailing spaces **x  "), "trailing spaces **x**  ", "the closer lands after the last character, not after the whitespace");
  assert.equal(stabilize(""), "");
});
