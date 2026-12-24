import test from "node:test";
import assert from "node:assert/strict";
import { adfToMarkdown, inert, plainOf, wikiToMarkdown } from "./core.js";

const BREAK = "\u200b";
// ADF nodes; a bare string stands for a text node.
const nodes = (content) => content.map((c) => (typeof c === "string" ? { type: "text", text: c } : c));
const doc = (...content) => ({ type: "doc", version: 1, content: nodes(content) });
const text = (s, ...marks) => ({ type: "text", text: s, ...(marks.length ? { marks } : {}) });
const p = (...content) => ({ type: "paragraph", content: nodes(content) });
const h = (level, ...content) => ({ type: "heading", attrs: { level }, content: nodes(content) });
const code = (...lines) => ({ type: "codeBlock", attrs: { language: "js" }, content: [{ type: "text", text: lines.join("\n") }] });

// What a renderer would act on: an image, a link target, a reference, a tag.
const ACTIVE = /!\[|\]\((?!https?:\/\/)|\]:|<[a-zA-Z/!?]/i;
const plain = (s) => s.replace(/\u200b/g, "");

test("inert breaks the spellings a Markdown or HTML reader would act on, and nothing else", () => {
  assert.equal(inert("![x](y)"), `!${BREAK}[x]${BREAK}(y)`);
  assert.equal(inert("<img src=x onerror=alert(1)>"), `<${BREAK}img src=x onerror=alert(1)>`);
  assert.equal(inert("</b> <!-- <!DOCTYPE"), `<${BREAK}/b> <${BREAK}!-- <${BREAK}!DOCTYPE`);
  assert.equal(inert("[ref]: https://x"), `[ref]${BREAK}: https://x`);
  assert.equal(inert("a < b and 3<4 and a <- b"), "a < b and 3<4 and a <- b");
  assert.equal(inert("plain *text* and [x] and (y)"), "plain *text* and [x] and (y)");
  assert.equal(inert(null), "");
  assert.equal(inert(42), "42");
  for (const s of ["![x](y)", "<script>alert(1)</script>", "[a]: b", "![a]: b", "<!-- c -->", "<br/>"]) assert.equal(ACTIVE.test(inert(s)), false, s);
});

test("a Cloud document: headings, marks, and text that keeps to itself", () => {
  const md = adfToMarkdown(doc(
    h(1, text("Title")),
    h(7, text("Deep")), // Jira stops at six
    p(text("Plain "), text("bold", { type: "strong" }), " and ", text("both", { type: "em" }, { type: "strong" }), " and ", text("code", { type: "code" }), " and ", text("gone", { type: "strike" })),
    p(text(" spaced ", { type: "strong" }), "|", text("`ticks`", { type: "code" })),
    p(text("a ", { type: "strong" }), text("b", { type: "strong" })),
    { type: "rule" },
  ));
  assert.equal(md, [
    "# Title", "###### Deep",
    "Plain **bold** and ***both*** and `code` and ~~gone~~",
    " **spaced** |`` `ticks` ``",
    "**a** **b**",
    "---",
  ].join("\n\n"));
});

test("links a document makes are http(s) only; anything else is written out, never linked", () => {
  const md = adfToMarkdown(doc(
    p(text("site", { type: "link", attrs: { href: "https://example.co/a?b=1&c=2" } })),
    p(text("mail", { type: "link", attrs: { href: "mailto:a@b.co" } })),
    p({ type: "inlineCard", attrs: { url: "https://example.co/card" } }),
    p({ type: "inlineCard", attrs: { url: "javascript:alert(1)" } }),
    p(text("with space", { type: "link", attrs: { href: "https://example.co/a b" } })),
    p(text("no [brackets] or ![shot](x)", { type: "link", attrs: { href: "https://example.co/" } })),
    p(text("label", { type: "link", attrs: { href: "" } }), "|", text("x", { type: "link", attrs: { href: "HTTPS://EXAMPLE.CO" } })),
    p(text("jira", { type: "link", attrs: { href: "https://example.co/browse/WEB-12" } }), { type: "text", text: " ", marks: [] }),
  ));
  assert.equal(plain(md), [
    "[site](https://example.co/a?b=1&c=2)",
    "mail (mailto:a@b.co)",
    "[https://example.co/card](https://example.co/card)",
    "javascript:alert(1) (javascript:alert(1))",
    "with space (https://example.co/a b)",
    "[no brackets or !shot(x)](https://example.co/)",
    "label|[x](HTTPS://EXAMPLE.CO)",
    "[jira](https://example.co/browse/WEB-12)",
  ].join("\n\n"));
  for (const line of md.split("\n\n")) assert.equal(ACTIVE.test(line), false, line);
});

test("the other inline nodes: mentions, emoji, media, status, dates, breaks", () => {
  const ts = Date.parse("2026-12-20T09:30:00.000Z");
  const d = new Date(ts);
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const md = adfToMarkdown(doc(
    p({ type: "mention", attrs: { text: "@ada", id: "5b10a2" } }, " and ", { type: "mention", attrs: { text: "grace" } }, " ", { type: "emoji", attrs: { shortName: ":smile:", text: "🙂" } }, { type: "emoji", attrs: { shortName: ":x:" } }),
    p("first", { type: "hardBreak" }, "second"),
    p({ type: "status", attrs: { text: "In [review]", color: "neutral" } }),
    p("due ", { type: "date", attrs: { timestamp: ts } }, " bad ", { type: "date", attrs: { timestamp: "soon" } }),
    { type: "mediaSingle", content: [{ type: "media", attrs: { id: "1", alt: "Diagram", url: "https://x/d.png" } }] },
    p("see ", { type: "mediaInline", attrs: { id: "2", altText: "clip.mp4" } }, " and ", { type: "mediaInline", attrs: { id: "3" } }),
    p({ type: "unknownNode", attrs: { text: "ignored" } }),
    p({ type: "unknownWrapper", content: [text("falls through")] }),
  ));
  assert.equal(md, [
    "@ada and @grace 🙂:x:",
    "first\nsecond",
    "**[In [review]]**",
    `due ${date} bad `,
    "_Diagram_",
    "see _clip.mp4_ and _attachment_",
    "falls through",
  ].join("\n\n"));
});

test("lists nest and keep their numbering; quotes, panels, expands, tasks and decisions", () => {
  const md = adfToMarkdown(doc(
    { type: "orderedList", content: [
      { type: "listItem", content: [p("one")] },
      { type: "listItem", content: [p("two"), { type: "bulletList", content: [{ type: "listItem", content: [p("a")] }, { type: "listItem", content: [p("b")] }] }] },
      { type: "listItem", content: [p("three")] },
    ] },
    { type: "bulletList", content: [{ type: "listItem", content: [h(3, text("head")), p("body")] }] },
    { type: "blockquote", content: [p("first"), p("second")] },
    { type: "panel", attrs: { panelType: "info" }, content: [p("Watch out")] },
    { type: "panel", attrs: { panelType: "warning", title: "Heads [up]" }, content: [p("Really")] },
    { type: "expand", attrs: { title: "More" }, content: [p("hidden")] },
    { type: "expand", content: [p("untitled")] },
    { type: "taskList", content: [
      { type: "taskItem", attrs: { state: "DONE" }, content: [text("done")] },
      { type: "taskItem", attrs: { state: "TODO" }, content: [text("not")] },
    ] },
    { type: "decisionList", content: [{ type: "decisionItem", content: [p("Go")] }, { type: "decisionItem", content: [p("Stay")] }] },
  ));
  assert.equal(md, [
    "1. one\n2. two\n   - a\n   - b\n3. three",
    "- ### head\n  body",
    "> first\n>\n> second",
    "> **Info**\n>\n> Watch out",
    `> **Heads [up]**\n>\n> Really`,
    "**More**\n\nhidden",
    "untitled",
    "- [x] done\n- [ ] not",
    "Go\n\nStay",
  ].join("\n\n"));
});

test("tables get a header row and a rule; code blocks a fence longer than any backtick run inside", () => {
  const md = adfToMarkdown(doc(
    { type: "table", content: [
      { type: "tableRow", content: [{ type: "tableHeader", content: [p("A|B")] }, { type: "tableHeader", content: [p("C")] }] },
      { type: "tableRow", content: [{ type: "tableCell", content: [p("1"), p("2")] }, { type: "tableCell", content: [] }] },
    ] },
    code("a `b` c", "```, then", "x"),
    { type: "codeBlock", attrs: { language: "c++" }, content: [{ type: "text", text: "int x;" }] },
    { type: "codeBlock", attrs: { language: "js onload=1" }, content: [{ type: "text", text: "y" }] },
    { type: "codeBlock", content: [{ type: "text", text: "<script>not converted</script>" }] },
    { type: "table", content: [] },
  ));
  assert.equal(md, [
    "| A\\|B | C |\n| --- | --- |\n| 1 2 |   |",
    "````js\na `b` c\n```, then\nx\n````",
    "```c++\nint x;\n```",
    "```\ny\n```",
    "```\n<script>not converted</script>\n```",
  ].join("\n\n"));
});

test("a document's text carries no image, link or tag of its own into the panel", () => {
  const hostile = '<img src=x onerror="alert(1)"> ![x](javascript:alert(1)) [x](y) [x]: y <a href="javascript:1">go</a> <script>s</script>';
  const md = adfToMarkdown(doc(p(hostile), h(2, text(hostile)), { type: "panel", content: [p(hostile)] },
    { type: "table", content: [{ type: "tableRow", content: [{ type: "tableHeader", content: [p(hostile)] }] }] },
    { type: "taskList", content: [{ type: "taskItem", content: [text(hostile)] }] },
    p(text("label", { type: "link", attrs: { href: "https://example.co/" } })),
    p(text(hostile, { type: "link", attrs: { href: "https://example.co/" } })),
    p({ type: "mention", attrs: { text: hostile } }), p({ type: "status", attrs: { text: hostile } }),
  ));
  assert.equal(ACTIVE.test(md), false, md);
  assert.ok(md.includes(`<${BREAK}img src=x onerror="alert(1)">`));
  assert.ok(md.includes(`[label](https://example.co/)`));
  assert.ok(md.includes(`!${BREAK}[x]${BREAK}(javascript:alert(1))`));
});

test("what is not a document is nothing; what is too long is cut; control characters go", () => {
  assert.equal(adfToMarkdown(null), "");
  assert.equal(adfToMarkdown("text"), "");
  assert.equal(adfToMarkdown([]), "");
  assert.equal(adfToMarkdown({ type: "doc" }), "");
  assert.equal(adfToMarkdown(doc(p(""))), "");
  assert.equal(adfToMarkdown(doc(p("\u0001\u0007bell\u007f"))), "bell");
  const long = adfToMarkdown(doc(p("x".repeat(45000))));
  assert.equal(long.length, 40000 + 3);
  assert.ok(long.endsWith("\n\n…"));
  // Nesting too deep to walk ends, not loops.
  let deep = p("bottom");
  for (let i = 0; i < 60; i++) deep = { type: "wrapper", content: [deep] };
  assert.equal(adfToMarkdown(doc(deep)), "");
  assert.equal(adfToMarkdown(doc({ type: "wrapper", content: [doc(p("ok"))] })), "ok");
});

test("wiki markup: headings, emphasis, lists, quotes and rules", () => {
  const md = wikiToMarkdown([
    "h1. Big", "h6. Small", "h7. Not a heading", "h2.no space",
    "*bold* _italic_ -strike- +inserted+ ^up^ ~down~ and snake_case_name stays, so does a * b * c and 2*3*4",
    "a*b* not emphatic, (*emphatic* in brackets) and *emphatic*.",
    "* one", "** nested", "* two", "# first", "## nested", "# second", "plain * text", "h3. after list",
    "bq. a quote", "bq.not a quote", "----", "--", "-----  ",
    "{panel:title=Note}in a panel{panel}", "{color:red}red{color}", "a<br>b<br/>c<p>d</p>e<div>f</div>",
    "x&nbsp;y&amp;z&lt;w&gt;",
  ].join("\n"));
  assert.equal(plain(md), [
    "# Big", "###### Small", "h7. Not a heading", "h2.no space",
    "**bold** *italic* ~~strike~~ inserted ^up^ ~down~ and snake_case_name stays, so does a * b * c and 2*3*4",
    "a*b* not emphatic, (**emphatic** in brackets) and **emphatic**.",
    "- one\n  - nested\n- two\n1. first\n   1. nested\n1. second\nplain * text\n### after list",
    "> a quote", "bq.not a quote", "---", "--", "---",
    "in a panel", "red", "a\nb\nc\nd\ne\nf\n",
    "x y&z<w>",
  ].join("\n"));
});

test("wiki markup: links, pictures, mentions, tables and code", () => {
  const md = wikiToMarkdown([
    "See [WEB-12|https://example.co/browse/WEB-12] and [alias|https://example.co/x|title=here] and [bare|mailto:a@b.co].",
    "[https://example.co/bare] and [~ada] and [not a link] and [WEB-12]",
    "!shot.png! and !shot.png|width=300,alt=The shot! and !https://x/y.png|alt=\"Quoted\"!",
    "||Head one||Head two||", "|a|b|", "|c|",
    "{code:js}var x = '*not bold* [not a link]';{code}", "{noformat}{{raw}}{noformat}", "{{mono *text*}}",
    "{quote}line one\nline two{quote}",
  ].join("\n"));
  assert.equal(plain(md), [
    "See [WEB-12](https://example.co/browse/WEB-12) and [alias](https://example.co/x) and bare (mailto:a@b.co).",
    "[https://example.co/bare](https://example.co/bare) and @ada and [not a link] and [WEB-12]",
    "_shot.png_ and _The shot_ and _Quoted_",
    "| Head one | Head two |\n| --- | --- |\n| a | b |\n| c |",
    "```js\nvar x = '*not bold* [not a link]';\n```", "```\n{{raw}}\n```", "`mono *text*`",
    "> line one\n> line two",
  ].join("\n"));
  for (const line of md.split("\n")) assert.equal(ACTIVE.test(line.replace(/``[\s\S]*$/, "")), false, line);
});

test("wiki markup that would draw something of its own draws nothing", () => {
  const hostile = '<img src=x onerror="alert(1)"> ![x](javascript:alert(1)) [x](y) [x]: y [zap|javascript:alert(1)] !https://evil/x.png! <script>s</script> ![a]';
  const md = wikiToMarkdown([hostile, "bq. " + hostile, "* " + hostile, "||" + hostile + "||", "{panel}" + hostile + "{panel}"].join("\n"));
  assert.equal(ACTIVE.test(md), false, md);
  assert.ok(md.includes(`<${BREAK}img src=x onerror="alert(1)">`));
  assert.ok(md.includes(`zap (javascript:alert(1))`));
  assert.ok(md.includes(`!${BREAK}[a]`));
  // Windows line endings, and nothing that is not a string.
  assert.equal(wikiToMarkdown("a\r\nb\rc\nd"), "a\nb\nc\nd");
  assert.equal(wikiToMarkdown(null), "");
  assert.equal(wikiToMarkdown({ text: "x" }), "");
  assert.equal(wikiToMarkdown(""), "");
  assert.equal(wikiToMarkdown("\u0001\u0007bell\u007f"), "bell");
  assert.equal(wikiToMarkdown("x".repeat(45000)).length, 40000 + 3);
  // A text that already holds the markers code is kept under does not free it.
  assert.equal(wikiToMarkdown("\ue000\ue001{code}*x*{code}"), "```\n*x*\n```");
});

test("Markdown becomes the plain text an agent reads: links keep their address, marks go, code stays fenced", () => {
  assert.equal(plainOf("## Cause\n\nThe **token** *expires*. See [WEB-12](https://x/browse/WEB-12) or <https://x>.\n\n> Quoted\n\n- a\n- b\n\n```js\nlet x = '*raw*';\n```"),
    "Cause\n\nThe token expires. See WEB-12 (https://x/browse/WEB-12) or <https://x>.\n\nQuoted\n\n- a\n- b\n\n```js\nlet x = '*raw*';\n```");
  assert.equal(plainOf("[https://x](https://x)"), "https://x");
  assert.equal(plainOf("`code` and ``a ` b`` and ~~gone~~"), "code and a ` b and gone");
  assert.equal(plainOf("a * b * c and *em* and **b**"), "a * b * c and em and b");
  assert.equal(plainOf("a\n\n\n\nb"), "a\n\nb");
  assert.equal(plainOf(null), "");
  assert.equal(plainOf("  x  "), "x");
  assert.equal(plainOf("#Not a heading\n# Yes"), "#Not a heading\nYes");
});
