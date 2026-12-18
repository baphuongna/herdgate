/*
 * learn-orca-paseo-3 ticket 05 — review 1 (the lead): what the first suite let through. Every test here was a
 * living mutant or a measured gap before it was written:
 *   - NFKC one character at a time: a decomposed sequence in the text was never found (measured: 68 lines of
 *     the owner's own sessions carry combining marks), and no test held NFKC at all (a mutant without it lived);
 *   - the cap: the first test's reader threw, so a mutant that opened the big file lived;
 *   - the limit's word: a cut inside the last file said nothing when no file was left unopened;
 *   - the pane map and the titles: two calls to Herdr that no budget bounded (a source that never answers held
 *     the search past 3 s under a 200 ms budget).
 * Fixtures are written to temp roots; the real HOME is never read.
 */
import assert from "node:assert/strict";
import { join } from "node:path";
// fixtures live in temp roots only; the real HOME is never read
import { tmpdir } from "node:os";
import { after, before, test } from "node:test";
import * as fs from "node:fs";
// the adapter under test and the protocol's own matching rules
import { createTranscriptSearch, MAX_SEARCH_FILE_BYTES } from "../adapter/transcript-search.ts";
import { findMatch, MAX_SEARCH_HITS, SEARCH_SNIPPET_MAX, snippetOf, toSearchReply } from "../src/lib/protocol/transcript-search.ts";

let base = "";
before(() => { base = fs.mkdtempSync(join(tmpdir(), "hv-search-review-")); });
after(() => { fs.rmSync(base, { recursive: true, force: true }); });
const STAMP = "2026-12-16T08:00:00.000Z";
/** One Pi-shaped line: the shared parser reads it as one user entry. */
const piLine = (text: string) => JSON.stringify({ message: { role: "user", content: [{ type: "text", text }] }, timestamp: STAMP, type: "message", id: "m" });

test("NFKC is applied across characters: a decomposed text is found by the composed words, and by the same decomposed words", () => {
  assert.notEqual(findMatch("ran cafe\u0301 usage twice", "café usage"), null, "decomposed text, composed words");
  assert.notEqual(findMatch("ran cafe\u0301 usage twice", "cafe\u0301 usage"), null, "decomposed text, decomposed words");
  assert.notEqual(findMatch("ran café usage twice", "cafe\u0301 usage"), null, "composed text, decomposed words");
  assert.deepEqual(findMatch("ran cafe\u0301 usage twice", "café usage"), { at: 4, end: 15 }, "the place is in the written text: the mark is part of the matched letters");
  assert.equal(snippetOf("Cafe\u0301 USAGE twice", "café usage"), "Cafe\u0301 USAGE twice", "the snippet is the written text, its case kept");
  assert.ok(snippetOf("ran cafe\u0301 usage twice", "café usage")?.includes("usage"), "the snippet is cut around the place the words are");
});

test("the offsets are places in the written text, whatever a grapheme folds to", () => {
  assert.deepEqual(findMatch("one two NEEDLE three", "needle"), { at: 8, end: 14 }, "plain text: unit by unit");
  assert.deepEqual(findMatch("ran café usage twice", "usage"), { at: 9, end: 14 }, "past a composed letter");
  assert.deepEqual(findMatch("the ﬁle usage", "ile usage"), { at: 4, end: 13 }, "a match that starts inside a grapheme starts at the grapheme");
  assert.deepEqual(findMatch("usage cafe\u0301 ran", "usage café"), { at: 0, end: 11 }, "and one that ends on a decomposed letter ends after its mark");
  assert.deepEqual(findMatch("ran café usage twice", "sage"), { at: 10, end: 14 }, "past a composed letter, inside a word");
});

test("NFKC folds what one character can become: a ligature and a full-width letter are the plain letters", () => {
  assert.notEqual(findMatch("the ﬁle usage", "file usage"), null, "the ligature ﬁ is fi");
  assert.notEqual(findMatch("ｈerdgate usage", "herdgate usage"), null, "full-width h is h");
  assert.notEqual(findMatch("HERDGATE USAGE", "herdgate"), null, "case is folded");
});

test("a file over the cap is never asked for: the reader is not called on it, its words are not found, and it is counted as not opened", async () => {
  const root = join(base, "cap");
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(join(root, "small.jsonl"), piLine("herdgate usage small") + "\n");
  fs.writeFileSync(join(root, "big.jsonl"), piLine("herdgate usage big") + "\n");
  const asked: string[] = [];
  const search = createTranscriptSearch({
    roots: () => [root],
    stat: async (path) => ({ mtimeMs: path.endsWith("big.jsonl") ? 2 : 1, size: path.endsWith("big.jsonl") ? MAX_SEARCH_FILE_BYTES + 1 : 10, isFile: true }),
    readFile: async (path) => { asked.push(path); return (await import("node:fs/promises")).readFile(path, "utf8"); },
  });
  const reply = await search.search({ q: "herdgate usage" });
  assert.deepEqual(asked, [join(root, "small.jsonl")], "only the small file was read");
  assert.equal(reply.hits.length, 1, "the words of the big file are not among the hits");
  assert.equal(reply.unopened, 1, "the big file is counted as not opened");
  assert.equal(reply.truncated, true);
});

test("the limit's cut says truncated when it falls inside the last file and no file is left unopened", async () => {
  const root = join(base, "limit");
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(join(root, "one.jsonl"), [1, 2, 3].map(() => piLine("herdgate usage again")).join("\n") + "\n");
  const search = createTranscriptSearch({ roots: () => [root] });
  const reply = await search.search({ q: "herdgate usage", limit: 1 });
  assert.equal(reply.files, 1);
  assert.equal(reply.hits.length, 1);
  assert.equal(reply.unopened, 0, "every file was opened");
  assert.equal(reply.truncated, true, "and still the answer is cut: two lines hold the words and are not shown");
});

test("the pane map and the titles ride inside the budget: sources that never answer do not hold the search", async () => {
  const root = join(base, "sources");
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(join(root, "one.jsonl"), piLine("herdgate usage once") + "\n");
  const search = createTranscriptSearch({
    roots: () => [root],
    files: () => new Promise(() => {}),
    titles: () => new Promise(() => {}),
    budgetMs: 200,
  });
  const reply = await Promise.race([
    search.search({ q: "herdgate usage" }),
    new Promise<string>((resolve) => { setTimeout(() => resolve("still waiting"), 1_500); }),
  ]);
  if (typeof reply === "string") assert.fail(reply);
  assert.equal(reply.hits.length, 1, "the walk ran without a pane map");
  assert.ok(reply.ms < 1_500, `it took ${reply.ms} ms`);
});

/** A root with one line holding the words; the sources answer `after` ms later, naming its file as pane `w1:p4`. */
function sourcedRoot(name: string, after: number) {
  const root = join(base, name);
  const file = join(root, "one.jsonl");
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(file, piLine("herdgate usage once") + "\n");
  const late = <T>(value: T) => () => new Promise<T>((resolve) => { setTimeout(() => resolve(value), after); });
  return {
    root,
    files: late(new Map([["w1:p4", { agent: "pi", file }]])),
    titles: late(new Map([["w1:p4", "Quick run"]])),
  };
}

test("sources that answer inside their share name the pane", async () => {
  const { root, files, titles } = sourcedRoot("sources-in-time", 20);
  const search = createTranscriptSearch({ roots: () => [root], files, titles, budgetMs: 400 });
  const reply = await search.search({ q: "herdgate usage" });
  assert.equal(reply.hits.length, 1);
  assert.deepEqual(reply.hits[0]!.pane, { hostId: "local", paneKey: "w1:p4", title: "Quick run" }, "the pane is named, with its title");
});

test("sources that answer only after their share are left out, and the walk still answers", async () => {
  const { root, files, titles } = sourcedRoot("sources-late", 80);
  const search = createTranscriptSearch({ roots: () => [root], files, titles, budgetMs: 200 });
  const reply = await search.search({ q: "herdgate usage" });
  assert.equal(reply.hits.length, 1, "the words are found");
  assert.equal(reply.hits[0]!.pane, null, "by a closed-session row: the pane was not known in time");
  assert.ok(reply.ms < 1_500, `it took ${reply.ms} ms`);
});

test("each walk names its stopper: nothing, files (over the cap), the limit, or the budget", async () => {
  const root = join(base, "stoppers");
  fs.mkdirSync(root, { recursive: true });
  const small = join(root, "small.jsonl");
  fs.writeFileSync(small, piLine("herdgate usage quiet") + "\n");
  const read = async (path: string) => (await import("node:fs/promises")).readFile(path, "utf8");
  // nothing stopped: one file, one hit, all opened
  const quiet = await createTranscriptSearch({ roots: () => [root] }).search({ q: "herdgate usage" });
  assert.deepEqual([quiet.truncated, quiet.stoppedBy, quiet.unopened], [false, null, 0], "a complete walk has no stopper");
  // only files skipped: the cap, no time or limit involved
  const bound = join(base, "stoppers-cap");
  fs.mkdirSync(bound, { recursive: true });
  fs.writeFileSync(join(bound, "small.jsonl"), piLine("herdgate usage quiet") + "\n");
  fs.writeFileSync(join(bound, "big.jsonl"), piLine("herdgate usage big") + "\n");
  const capped = await createTranscriptSearch({
    roots: () => [bound],
    stat: async (path) => ({ mtimeMs: path.endsWith("big.jsonl") ? 2 : 1, size: path.endsWith("big.jsonl") ? MAX_SEARCH_FILE_BYTES + 1 : 10, isFile: true }),
    readFile: read,
  }).search({ q: "herdgate usage" });
  assert.deepEqual([capped.truncated, capped.stoppedBy, capped.unopened, capped.hits.length], [true, "files", 1, 1], "over the cap: files, not budget");
  // the limit stopped the walk
  const twoLines = join(base, "stoppers-limit");
  fs.mkdirSync(twoLines, { recursive: true });
  fs.writeFileSync(join(twoLines, "two.jsonl"), [1, 2].map(() => piLine("herdgate usage again")).join("\n") + "\n");
  const limited = await createTranscriptSearch({ roots: () => [twoLines] }).search({ q: "herdgate usage", limit: 1 });
  assert.deepEqual([limited.truncated, limited.stoppedBy, limited.hits.length], [true, "limit", 1], "the limit names itself");
  // the budget timed out on a slow reader
  const slow = await createTranscriptSearch({
    roots: () => [root],
    readFile: async (path) => { await new Promise((done) => setTimeout(done, 80)); return read(path); },
    budgetMs: 10,
  }).search({ q: "herdgate usage" });
  assert.deepEqual([slow.truncated, slow.stoppedBy, slow.hits.length], [true, "budget", 0], "a read past the deadline is the budget's stop");
});

test("the limit's stop is named between two files too, and a listing that ran out of time is the budget's", async () => {
  const root = join(base, "stoppers-more");
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(join(root, "one.jsonl"), piLine("herdgate usage one") + "\n");
  fs.writeFileSync(join(root, "two.jsonl"), piLine("herdgate usage two") + "\n");
  const between = await createTranscriptSearch({ roots: () => [root] }).search({ q: "herdgate usage", limit: 1 });
  assert.deepEqual([between.stoppedBy, between.hits.length, between.unopened], ["limit", 1, 1], "the first file filled the limit: the second was left for the limit's sake");
  let clock = 1_000;
  const cut = await createTranscriptSearch({ roots: () => [root], now: () => (clock += 1_000), budgetMs: 2_000 }).search({ q: "herdgate usage" });
  assert.deepEqual([cut.truncated, cut.stoppedBy, cut.hits.length], [true, "budget", 0], "a walk that ran out of time before a file was listed is the budget's stop");
});

test("the door's own cuts name themselves: bytes are the budget's, a list past 200 rows is the limit's; a reply carries its cause or nothing", () => {
  const row = (n: number) => ({ file: `/sessions/${n}.jsonl`, agent: "pi", pane: null, line: 1, snippet: "x".repeat(SEARCH_SNIPPET_MAX), at: null, entry: "u:0" });
  const quiet = { hits: [], files: 1, ms: 1, truncated: false, stoppedBy: null, unopened: 0, roots: ["/sessions"] };
  const wide = toSearchReply({ ...quiet, hits: Array.from({ length: 400 }, (_, n) => row(n)) });
  assert.deepEqual([wide?.truncated, wide?.stoppedBy], [true, "budget"], "cut by bytes: the budget");
  const many = toSearchReply({ ...quiet, hits: Array.from({ length: 250 }, (_, n) => ({ ...row(n), snippet: "herdgate usage" })) });
  assert.deepEqual([many?.hits.length, many?.truncated, many?.stoppedBy], [MAX_SEARCH_HITS, true, "limit"], "cut at 200 rows: the limit");
  const { stoppedBy: dropped, ...withoutCause } = quiet;
  assert.equal(toSearchReply(withoutCause), null, "a reply carries its cause, null or not: a missing field is not a reply");
});

test("a file is read and checked for the words before it is parsed: three files, one holds the words, parse runs once", async () => {
  const root = join(base, "preparse");
  const { mkdirSync, writeFileSync } = fs;
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, "a.jsonl"), piLine("nothing about the words here") + "\n");
  writeFileSync(join(root, "b.jsonl"), piLine("another quiet file") + "\n");
  writeFileSync(join(root, "c.jsonl"), piLine("the herdgate usage line") + "\n");
  const plain = await createTranscriptSearch({ roots: () => [root] }).search({ q: "herdgate usage" });
  let calls = 0;
  const realParse = (await import("../src/lib/protocol/transcript-parse.ts")).parseTranscript;
  const counted = await createTranscriptSearch({ roots: () => [root], parse: (text) => { calls += 1; return realParse(text); } }).search({ q: "herdgate usage" });
  assert.equal(calls, 1, "parse ran only on the one file holding the folded words");
  assert.equal(counted.files, 3, "all three files were opened and counted");
  assert.deepEqual(counted.hits.map((h) => [h.file, h.line, h.snippet, h.entry]), plain.hits.map((h) => [h.file, h.line, h.snippet, h.entry]), "the hits are the same as without the seam");
  assert.deepEqual([counted.truncated, counted.stoppedBy, counted.unopened], [plain.truncated, plain.stoppedBy, plain.unopened]);
});

test("a non-ASCII file is still checked with fold: a decomposed letter in the text is found through the pre-check", async () => {
  const root = join(base, "preparse-unicode");
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(join(root, "u.jsonl"), piLine("ran cafe\u0301 usage twice") + "\n");
  // An ASCII query over a non-ASCII text goes through fold too: a fullwidth letter is the words once folded, and
  // toLowerCase() alone would not see it.
  fs.writeFileSync(join(root, "f.jsonl"), piLine("ran \uFF48erdgate usage twice") + "\n");
  let calls = 0;
  const realParse = (await import("../src/lib/protocol/transcript-parse.ts")).parseTranscript;
  const search = createTranscriptSearch({ roots: () => [root], parse: (text) => { calls += 1; return realParse(text); } });
  const reply = await search.search({ q: "café usage" });
  assert.equal(calls, 1, "the file holds the words after NFKC, so it was parsed");
  assert.equal(reply.hits.length, 1, "and the hit is found");
  calls = 0;
  const wideReply = await search.search({ q: "herdgate usage" });
  assert.equal(calls, 1, "the fullwidth file holds the words once folded: toLowerCase() alone would have skipped it");
  assert.equal(wideReply.hits.length, 1, "and the hit is found");
});

test("a query with a character JSON escapes is parsed without trusting the raw text: a backslash is not a pre-check miss", async () => {
  const root = join(base, "preparse-escape");
  fs.mkdirSync(root, { recursive: true });
  const text = JSON.stringify({ message: { role: "user", content: [{ type: "text", text: "a \\usage path" }] }, timestamp: STAMP, type: "message", id: "m" });
  fs.writeFileSync(join(root, "e.jsonl"), text + "\n");
  let calls = 0;
  const realParse = (await import("../src/lib/protocol/transcript-parse.ts")).parseTranscript;
  fs.writeFileSync(join(root, "q.jsonl"), piLine('say "usage" now') + "\n");
  const search = createTranscriptSearch({ roots: () => [root], parse: (t) => { calls += 1; return realParse(t); } });
  const reply = await search.search({ q: "\\usage" });
  assert.equal(calls, 2, "the raw text cannot be trusted for an escaped query: no file is pre-checked, both are parsed");
  assert.equal(reply.hits.length, 1, "and the words are found");
  calls = 0;
  const quoted = await search.search({ q: 'say "usage"' });
  assert.equal(calls, 2, "a quote travels escaped in the raw text: no file is pre-checked, both are parsed");
  assert.equal(quoted.hits.length, 1, "and the words are found");
});

test("a file whose raw text hides letters or slashes behind escapes is parsed, not decided by its raw text", async () => {
  const realParse = (await import("../src/lib/protocol/transcript-parse.ts")).parseTranscript;
  const root = join(base, "preparse-escape-ascii");
  fs.mkdirSync(root, { recursive: true });
  const WIDE = String.fromCharCode(0xff48);
  const wide = piLine(`${WIDE}erdgate usage wide`).replace(WIDE, String.raw`\uff48`);
  const slashed = piLine("the path src/a.ts usage").replace("src/a.ts", String.raw`src\/a.ts`);
  assert.ok(!/[^\x00-\x7F]/.test(wide) && wide.includes(String.raw`\u`), "the first line is ASCII-only: its letter travels as a backslash-u escape");
  assert.ok(slashed.includes(String.raw`\/`), "the second line writes its slash as an escaped slash");
  fs.writeFileSync(join(root, "w.jsonl"), wide + "\n");
  fs.writeFileSync(join(root, "s.jsonl"), slashed + "\n");
  let parsed = 0;
  const search = createTranscriptSearch({ roots: () => [root], parse: (text) => { parsed += 1; return realParse(text); } });
  const first = await search.search({ q: "herdgate usage wide" });
  const second = await search.search({ q: "src/a.ts usage" });
  assert.equal(first.hits.length, 1, "the escaped-letter file holds the words once read: it was parsed and the hit is there");
  assert.equal(second.hits.length, 1, "the escaped-slash file too");
  assert.ok(parsed >= 2, `both files were parsed (${parsed})`);
});

test("an escape that writes a control character hides no letter: a file of colour codes is still pre-checked, not parsed", async () => {
  const root = join(base, "preparse-control-escape");
  fs.mkdirSync(root, { recursive: true });
  const ESC = String.fromCharCode(0x1b);
  const coloured = piLine(`ran ${ESC}[0m herdgate usage ${ESC}[1;32mtwice in src/x.md`).replace("src/x.md", String.raw`src\/x.md`);
  assert.ok(coloured.includes(String.raw`\u001b`) && !coloured.includes(ESC), "the colour codes travel as control escapes in the raw text");
  assert.ok(coloured.includes(String.raw`\/`), "and it writes a slash escaped, under a query with none");
  fs.writeFileSync(join(root, "c.jsonl"), coloured + "\n");
  let parsed = 0;
  const realParse = (await import("../src/lib/protocol/transcript-parse.ts")).parseTranscript;
  const search = createTranscriptSearch({ roots: () => [root], parse: (text) => { parsed += 1; return realParse(text); } });
  const miss = await search.search({ q: "other usage" });
  assert.equal(parsed, 0, "the words are not there and no escape could stand for one of their letters: the file is not parsed");
  assert.equal(miss.hits.length, 0, "and nothing is found");
  const hit = await search.search({ q: "herdgate usage" });
  assert.equal(parsed, 1, "a file holding the words is parsed once the raw check sees them");
  assert.equal(hit.hits.length, 1, "and the hit is found");
});

test("only the file over the cap is both tooBig and unopened", async () => {
  const root = join(base, "toobig");
  fs.mkdirSync(root, { recursive: true });
  const small = join(root, "small.jsonl");
  const big = join(root, "big.jsonl");
  fs.writeFileSync(small, piLine("herdgate usage small") + "\n");
  fs.writeFileSync(big, piLine("herdgate usage big") + "\n" + piLine("padding".repeat(60)) + "\n");
  const cap = fs.statSync(small).size;
  assert.ok(fs.statSync(big).size > cap, "the big fixture really is over the injected cap");
  const asked: string[] = [];
  const search = createTranscriptSearch({
    roots: () => [root],
    maxFileBytes: cap,
    readFile: async (path) => { asked.push(path); return (await import("node:fs/promises")).readFile(path, "utf8"); },
  });
  const reply = await search.search({ q: "herdgate usage" });
  assert.deepEqual(asked, [small], "only the file under the injected cap was opened");
  assert.equal(reply.tooBig, 1, "one file over the cap was counted tooBig");
  assert.equal(reply.unopened, 1, "and it is counted as not opened too");
  assert.equal(reply.hits.length, 1, "the small file's line is the hit");
  assert.equal(reply.files, 1, "one file read");
});

test("the listing counts oversized files even after the last file the reader reaches", async () => {
  const root = join(base, "cap-before-stop");
  fs.mkdirSync(root);
  for (const name of ["new", "old"]) fs.writeFileSync(join(root, `${name}.jsonl`), "");
  for (const reason of ["limit", "budget"]) {
    let clock = 0;
    const search = createTranscriptSearch({
      roots: () => [root], now: () => clock, budgetMs: 100,
      stat: async (path) => path.endsWith("old.jsonl")
        ? { mtimeMs: 1, size: MAX_SEARCH_FILE_BYTES + 1, isFile: true }
        : { mtimeMs: 2, size: 200, isFile: true },
      readFile: async () => {
        if (reason === "budget") clock = 101;
        return piLine("herdgate usage") + "\n";
      },
    });
    const reply = await search.search({ q: "herdgate usage", limit: 1 });
    assert.equal(reply.stoppedBy, reason);
    assert.equal(reply.unopened, 1);
    assert.equal(reply.tooBig, 1, `the listed file beyond the ${reason} still counts`);
  }
});

test("the door reads tooBig: a reply from before the field lands with 0, a negative or fractional count is refused", () => {
  const base = { hits: [], files: 1, ms: 4, truncated: false, stoppedBy: null, unopened: 2, roots: ["/r"] };
  const old = toSearchReply(base);
  assert.notEqual(old, null, "a reply without tooBig is still a reply");
  assert.equal(old?.tooBig, 0, "the missing field is read as none over the cap");
  const honest = toSearchReply({ ...base, tooBig: 2 });
  assert.equal(honest?.tooBig, 2, "a count in the field rides through");
  assert.equal(toSearchReply({ ...base, tooBig: 0 })?.tooBig, 0, "zero is read as zero");
  assert.equal(toSearchReply({ ...base, tooBig: 3 }), null, "more too-large files than unopened files is impossible");
  assert.equal(toSearchReply({ ...base, tooBig: -1 }), null, "a negative count is refused");
  assert.equal(toSearchReply({ ...base, tooBig: 1.5 }), null, "a fractional count is refused");
  assert.equal(toSearchReply({ ...base, tooBig: "1" }), null, "a count that is not a number is refused");
});
