// learn-08: the page frame's bands, the one gutter, and the notice's single action.
//
// The frame is a `.tsx` file and this repo has no JSX transform for `node --test` (Node 22 loads `.ts` with type
// stripping, not `.tsx`), and no DOM library in the lockfile — so the test reads the component's source the way
// `kit-lint.test.ts` does, and drives the band rule through the pure function the component renders from
// (`pageFrameBands`). That pair is what makes "no toolbar, no band" a real assertion: the component draws exactly
// the list that function returns, so the list cannot claim a band the component does not draw, or the reverse.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { PAGE_FRAME_BANDS, pageFrameBands } from "../src/components/kit/model.ts";
import { TESTID } from "../scripts/testids.ts";

const read = (rel: string): string => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
const source = read("src/components/kit/PageFrame.tsx");
/** The source with comments removed: a comment may name a class, the code is what renders. */
const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");

/** The component's body split at each band branch, so a band's classes can be read on their own. */
function bandBlocks(): Map<string, string> {
  const out: Map<string, string> = new Map();
  const marks = (["header", "toolbar", "notice"] as const).map((band) => {
    const at = code.indexOf(`if (band === "${band}")`);
    assert.ok(at > 0, `PageFrame.tsx has no branch for the ${band} band`);
    return { band, at };
  });
  marks.forEach((mark, index) => {
    const end = index + 1 < marks.length ? marks[index + 1]!.at : code.lastIndexOf("return (");
    out.set(mark.band, code.slice(mark.at, end));
  });
  // The body is the last branch: what is left once the three named bands have drawn.
  out.set("body", code.slice(code.lastIndexOf("return (")));
  return out;
}

const classNamesIn = (block: string): string[] => [...block.matchAll(/className="([^"]+)"/g)].map((m) => m[1] ?? "");

test("the bands render in order: header, toolbar, notice, body", () => {
  assert.deepEqual([...PAGE_FRAME_BANDS], ["header", "toolbar", "notice", "body"]);
  assert.deepEqual(pageFrameBands({ toolbar: true, notice: true }), ["header", "toolbar", "notice", "body"]);
  // The component walks that list, so the order it draws is the order the function returns.
  assert.match(code, /pageFrameBands\(\{ toolbar: [^}]*notice: [^}]*\}\)/, "the component asks pageFrameBands which bands to draw");
  assert.match(code, /bands\.map\(/, "and draws exactly that list");
  const at = (needle: string): number => code.indexOf(needle);
  assert.ok(at("TESTID.pageFrame.header") < at("TESTID.pageFrame.toolbar"), "header before toolbar");
  assert.ok(at("TESTID.pageFrame.toolbar") < at("TESTID.pageFrame.notice"), "toolbar before notice");
  assert.ok(at("TESTID.pageFrame.notice") < at("overflow-y-auto"), "the body's scroller comes last");
});

test("no toolbar (or no notice) means no band at all, not an empty row", () => {
  assert.deepEqual(pageFrameBands({ toolbar: false, notice: true }), ["header", "notice", "body"]);
  assert.deepEqual(pageFrameBands({ toolbar: true, notice: false }), ["header", "toolbar", "body"]);
  assert.deepEqual(pageFrameBands({ toolbar: false, notice: false }), ["header", "body"]);
  // Each optional band's testid appears once in the file, inside its branch: nothing renders it unconditionally.
  for (const [band, symbol] of [
    ["toolbar", "TESTID.pageFrame.toolbar"],
    ["notice", "TESTID.pageFrame.notice"],
    ["header", "TESTID.pageFrame.header"],
  ] as const) {
    const occurrences = code.split(symbol).length - 1;
    assert.equal(occurrences, 1, `${band}: ${symbol} is written ${occurrences} times`);
    assert.ok(bandBlocks().get(band)!.includes(symbol), `${band}: ${symbol} sits in its own band`);
  }
  // And the registry's values are the three the spec names.
  assert.equal(TESTID.pageFrame.toolbar, "page-frame-toolbar");
  assert.equal(TESTID.pageFrame.notice, "page-frame-notice");
  assert.equal(TESTID.pageFrame.header, "page-frame-header");
});

test("one gutter: --page-gutter is declared on the frame root and is the bands' only horizontal padding", () => {
  // 1.5rem is 24 px and 1rem is 16 px at the root font size; the narrow value is the frame's own max-sm breakpoint.
  assert.ok(code.includes("[--page-gutter:1.5rem]"), "the wide gutter (24 px) is set on the root");
  assert.ok(code.includes("max-sm:[--page-gutter:1rem]"), "the narrow gutter (16 px) is set on the same root");
  const rootLine = classNamesIn(code)[0] ?? "";
  const gutterDeclarations = [...code.matchAll(/--page-gutter:/g)].length;
  assert.equal(gutterDeclarations, 2, `the variable is declared twice (wide, narrow), not ${gutterDeclarations} times`);
  assert.ok(rootLine.includes("--page-gutter:1.5rem") && rootLine.includes("max-sm:[--page-gutter:1rem]"), "both declarations are on the root element");

  const bands = bandBlocks();
  for (const band of ["header", "toolbar", "notice"] as const) {
    const classes = classNamesIn(bands.get(band)!);
    assert.ok(classes.some((list) => list.includes("px-(--page-gutter)")), `${band}: pads with the gutter variable`);
    for (const list of classes) {
      assert.ok(!/\b(?:p|px|py|pt|pb|pl|pr)-[0-9.]+(?![-(])/.test(list), `${band}: a numeric padding utility beside the gutter: ${list}`);
      assert.ok(!/\b(?:w|max-w|min-w)-\[/.test(list), `${band}: a width literal: ${list}`);
    }
  }
  // The scroller carries no padding of its own: the rows inside it pad themselves.
  for (const list of classNamesIn(bands.get("body")!)) {
    assert.ok(!/\b(?:p|px|py|pt|pb|pl|pr)-/.test(list), `the body's scroller is unpadded: ${list}`);
  }
});

test("the notice is one line with one action at most", () => {
  const noticeType = /export interface PageFrameNotice \{[\s\S]*?\n\}/.exec(code)?.[0] ?? "";
  assert.ok(noticeType.length > 0, "PageFrameNotice is declared");
  assert.match(noticeType, /tone: Extract<BadgeTone, "info" \| "success" \| "warning" \| "danger">/, "a notice's tone is one of the base badge's four");
  assert.match(noticeType, /readonly|text: ReactNode/, "the notice carries text");
  assert.match(noticeType, /action\?: \{ label: ReactNode; onClick: \(\) => void \};/, "the action is a single button, not a list");
  assert.doesNotMatch(noticeType, /action[?:].*\[\]/, "no array of actions");
  const noticeBlock = bandBlocks().get("notice")!;
  assert.equal(noticeBlock.split("<Button").length - 1, 1, "the notice draws exactly one Button");
  assert.match(noticeBlock, /<Badge tone=\{notice!\.tone\} dot \/>/, "the tone mark is the base badge");
  assert.match(noticeBlock, /role="status"/, "one line, announced");
  assert.match(noticeBlock, /truncate/, "one line: the text never wraps the band taller");
});
