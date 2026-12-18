/*
 * learn-orca-paseo-3 ticket 05 (N5) — the search session's law, apart from React and from the RPC: idle until asked;
 * pending until the reply lands and landed once; rows keyed by `file:line`, so the same words asked again add only
 * what is new below the rows already placed, and other words keep a placed row only while it still holds them; a
 * reply to an ask that was replaced changes nothing; a source that fails is one error row. The source is injected
 * (the page hands in the one source there is: this machine's session files).
 */
import { createSearchSession, hitAge, readSearchReply, statusWords, type SearchErrorRow, type SearchRow } from "../src/ui/search/search-session.ts";
import { MAX_SEARCH_HITS, type SearchHit, type SearchReply } from "../src/lib/protocol/transcript-search.ts";
import { translate, type MessageKey } from "../src/lib/i18n.ts";
import { test } from "node:test";
import assert from "node:assert/strict";

const hit = (file: string, line: number, snippet: string): SearchHit =>
  ({ file, agent: "pi", pane: { hostId: "local", paneKey: "tui:w1:p1", title: "deploy" }, line, snippet, at: null, entry: null });
const reply = (hits: readonly SearchHit[], over: Partial<SearchReply> = {}): SearchReply =>
  ({ hits, files: 3, ms: 12, truncated: false, stoppedBy: null, unopened: 0, tooBig: 0, roots: ["/sessions"], ...over });

/** A source whose answers the test holds and releases by hand. */
function heldSource() {
  const calls: { q: string; limit: number; settle: (outcome: SearchReply | Error) => void }[] = [];
  const search = (q: string, limit: number): Promise<SearchReply> =>
    new Promise((resolve, reject) => {
      calls.push({ q, limit, settle: (outcome) => (outcome instanceof Error ? reject(outcome) : resolve(outcome)) });
    });
  return { calls, search };
}
const keys = (rows: readonly SearchRow[]) => rows.map((row) => row.key);

test("a new session is idle: no words, no rows, nothing pending, nothing landed", () => {
  const session = createSearchSession({ search: async () => reply([]) });
  assert.deepEqual(session.snapshot(), { q: "", rows: [], files: 0, ms: 0, truncated: false, stoppedBy: null, limit: MAX_SEARCH_HITS, unopened: 0, tooBig: 0, pending: false, landed: false, errors: [] });
});

test("an ask is pending until its reply lands: no rows and not landed while it waits, then the reply's hits in its order", async () => {
  const source = heldSource();
  const session = createSearchSession({ search: source.search });
  const asking = session.ask("herdgate usage");
  const waiting = session.snapshot();
  assert.deepEqual([waiting.q, waiting.pending, waiting.landed, waiting.rows.length], ["herdgate usage", true, false, 0], "while it waits nothing is landed");
  source.calls[0]!.settle(reply([hit("/a.jsonl", 3, "run herdgate usage"), hit("/b.jsonl", 9, "herdgate usage --json")], { files: 2, ms: 7, unopened: 4, truncated: true }));
  await asking;
  const landed = session.snapshot();
  assert.deepEqual([landed.pending, landed.landed, landed.files, landed.ms, landed.unopened, landed.truncated], [false, true, 2, 7, 4, true], "the reply's counts are the snapshot's");
  assert.deepEqual(landed.rows.map((row) => [row.key, row.hit.file, row.hit.line]), [["/a.jsonl:3", "/a.jsonl", 3], ["/b.jsonl:9", "/b.jsonl", 9]], "a row is keyed by file and line");
});

test("the same words asked again keep every placed row where it was, with its own object, and land only what is new below them", async () => {
  const source = heldSource();
  const session = createSearchSession({ search: source.search });
  const first = session.ask("usage");
  source.calls[0]!.settle(reply([hit("/a.jsonl", 3, "usage one"), hit("/b.jsonl", 9, "usage two")]));
  await first;
  const placed = session.snapshot().rows;
  const again = session.ask("usage");
  const whileAsking = session.snapshot();
  assert.deepEqual([whileAsking.pending, whileAsking.landed, whileAsking.rows.length], [true, true, 2], "once it landed, the list stays up during a second ask of the same words");
  source.calls[1]!.settle(reply([hit("/b.jsonl", 9, "usage two, again"), hit("/c.jsonl", 1, "usage three")]));
  await again;
  const after = session.snapshot();
  assert.deepEqual(keys(after.rows), ["/a.jsonl:3", "/b.jsonl:9", "/c.jsonl:1"], "the new row lands below the placed ones");
  assert.equal(after.rows[1]!.hit, placed[1]!.hit, "a placed row is never replaced");
});

test("other words drop a placed row that no longer holds them and keep one that does, in its place", async () => {
  const source = heldSource();
  const session = createSearchSession({ search: source.search });
  const first = session.ask("usage");
  source.calls[0]!.settle(reply([hit("/a.jsonl", 3, "run herdgate usage"), hit("/b.jsonl", 9, "usage two")]));
  await first;
  const next = session.ask("herdgate");
  const whileAsking = session.snapshot();
  assert.deepEqual([whileAsking.q, whileAsking.pending, whileAsking.landed, keys(whileAsking.rows)], ["herdgate", true, false, ["/a.jsonl:3"]], "only the row that still holds the words stays, and it is not landed");
  source.calls[1]!.settle(reply([hit("/a.jsonl", 3, "run herdgate usage"), hit("/c.jsonl", 1, "herdgate config")]));
  await next;
  const after = session.snapshot();
  assert.deepEqual([keys(after.rows), after.landed], [["/a.jsonl:3", "/c.jsonl:1"], true]);
});

test("a reply to an ask that was replaced changes nothing", async () => {
  const source = heldSource();
  const session = createSearchSession({ search: source.search });
  const old = session.ask("one thing");
  const current = session.ask("two things");
  source.calls[1]!.settle(reply([hit("/b.jsonl", 2, "two things")]));
  await current;
  const landed = session.snapshot();
  source.calls[0]!.settle(reply([hit("/a.jsonl", 1, "one thing")]));
  await old;
  const after = session.snapshot();
  assert.deepEqual([after.q, keys(after.rows), after.pending, after.landed], [landed.q, keys(landed.rows), false, true]);
});

test("a source that fails is one error row for that ask: nothing stays pending and the rows placed before stay", async () => {
  const source = heldSource();
  const session = createSearchSession({ search: source.search });
  const first = session.ask("usage");
  source.calls[0]!.settle(reply([hit("/a.jsonl", 3, "usage one")]));
  await first;
  const next = session.ask("usage");
  source.calls[1]!.settle(new Error("not the operator"));
  await next;
  const after = session.snapshot();
  assert.deepEqual([after.pending, after.landed, keys(after.rows), after.errors.length, after.errors[0]!.source], [false, true, ["/a.jsonl:3"], 1, "local"]);
  assert.match(after.errors[0]!.message, /not the operator/);
});

test("the words are trimmed and the hit limit is the protocol's unless one is given", async () => {
  const source = heldSource();
  const session = createSearchSession({ search: source.search });
  const asking = session.ask("  usage  ");
  assert.deepEqual([source.calls[0]!.q, source.calls[0]!.limit], ["usage", MAX_SEARCH_HITS]);
  source.calls[0]!.settle(reply([]));
  await asking;
  assert.equal(session.snapshot().q, "usage");
  const limited = heldSource();
  const other = createSearchSession({ search: limited.search, limit: 50 });
  const last = other.ask("usage");
  assert.equal(limited.calls[0]!.limit, 50);
  limited.calls[0]!.settle(reply([]));
  await last;
});

test("words of only spaces are not asked: the source is not called and the snapshot does not move", async () => {
  const source = heldSource();
  const session = createSearchSession({ search: source.search });
  await session.ask("   ");
  assert.deepEqual([source.calls.length, session.snapshot().pending, session.snapshot().q], [0, false, ""]);
});

test("an error row is a plain object with the source and the message, never the error itself", async () => {
  const source = heldSource();
  const session = createSearchSession({ search: source.search });
  const asking = session.ask("usage");
  source.calls[0]!.settle(new Error("scope"));
  await asking;
  const row: SearchErrorRow = session.snapshot().errors[0]!;
  assert.deepEqual(Object.keys(row).sort(), ["message", "source"]);
  assert.equal(row instanceof Error, false);
});

test("a refusal's code rides the error row so the page can say it in its own words; an error without one keeps the bare row", async () => {
  const source = heldSource();
  const session = createSearchSession({ search: source.search });
  const asking = session.ask("usage");
  const refused = Object.assign(new Error("Search runs here, not through the gate."), { code: "search_local_only" });
  source.calls[0]!.settle(refused);
  await asking;
  const row = session.snapshot().errors[0]!;
  assert.deepEqual([row.source, row.code, row.message], ["local", "search_local_only", "Search runs here, not through the gate."]);
});

test("a raw answer is read through the protocol's door: an unknown shape is a shape, and a bad row drops only itself", () => {
  assert.deepEqual(readSearchReply(null), { ok: false, reason: "shape" });
  assert.deepEqual(readSearchReply({}), { ok: false, reason: "shape" });
  assert.deepEqual(readSearchReply({ hits: [], files: "three", ms: 1, truncated: false, unopened: 0, roots: [] }), { ok: false, reason: "shape" });
  assert.deepEqual(readSearchReply({ hits: "none", files: 0, ms: 0, truncated: false, unopened: 0, roots: [] }), { ok: false, reason: "shape" });
  const good = { file: "/a.jsonl", agent: "pi", pane: null, line: 4, snippet: "herdgate usage", at: null, entry: "a:10" };
  const bad = { file: "/b.jsonl", line: 0, snippet: "line zero is not a line" };
  const read = readSearchReply({ hits: [bad, good], files: 1, ms: 5, truncated: false, stoppedBy: null, unopened: 0, roots: ["/sessions"] });
  assert.equal(read.ok, true);
  if (!read.ok) return;
  assert.deepEqual(read.reply.hits.map((h) => [h.file, h.line]), [["/a.jsonl", 4]], "the bad row is dropped, the good one kept");
  assert.equal(read.reply.files, 1);
});

test("the status line says what stopped the walk: the budget's words, the limit's count, or only the files not opened", async () => {
  const t = (key: string, vars?: Record<string, string | number>) => [key, vars ?? null].map((x) => (typeof x === "object" && x !== null ? JSON.stringify(x) : String(x))).join("|");
  const source = heldSource();
  const session = createSearchSession({ search: source.search, limit: 5 });
  assert.equal(session.snapshot().limit, 5, "the snapshot carries the ask's limit");
  const first = session.ask("usage");
  const five = [1, 2, 3, 4, 5].map((line) => hit("/a.jsonl", line, "usage one"));
  source.calls[0]!.settle(reply(five, { truncated: true, stoppedBy: "limit", unopened: 2 }));
  await first;
  assert.equal(statusWords(session.snapshot(), t), 'search.limit|{"limit":5,"n":2}', "a limit stop names the limit and the files not opened");
  const second = session.ask("usage");
  source.calls[1]!.settle(reply([hit("/a.jsonl", 3, "usage one")], { truncated: true, stoppedBy: "files", unopened: 4 }));
  await second;
  assert.equal(statusWords(session.snapshot(), t), 'search.unopened|{"n":4}', "skipped files alone: no stopped-at");
  const third = session.ask("usage");
  source.calls[2]!.settle(reply([hit("/a.jsonl", 3, "usage one")], { truncated: true, stoppedBy: "budget", unopened: 9 }));
  await third;
  assert.equal(statusWords(session.snapshot(), t), 'search.truncated|{"n":9}', "the budget's words are what they were");
  const fourth = session.ask("usage");
  source.calls[3]!.settle(reply([hit("/a.jsonl", 3, "usage one")], { stoppedBy: null, truncated: false }));
  await fourth;
  assert.equal(statusWords(session.snapshot(), t), 'search.count|{"n":5,"files":3}', "nothing stopped: the count of the rows placed");
});

test("an entry whose timestamp is not a date has no age; a real one is a span since it", () => {
  assert.equal(hitAge(null, 1_000), "", "no date carried");
  assert.equal(hitAge("not-a-date", 1_000), "", "an unparseable date gives no age, never NaN");
  assert.equal(hitAge("2026-12-16T08:00:00.000Z", Date.parse("2026-12-16T08:00:30.000Z")), "30s", "a real date reads as the age");
});

test("asked again over an empty list the status says nothing has matched yet; over a row that holds the words it still reads", async () => {
  const t = (key: string) => key;
  const source = heldSource();
  const session = createSearchSession({ search: source.search });
  const first = session.ask("usage");
  assert.equal(statusWords(session.snapshot(), t), "search.searching", "the first ask has landed nothing");
  source.calls[0]!.settle(reply([]));
  await first;
  assert.equal(statusWords(session.snapshot(), t), "search.noMatches", "landed, and empty");
  const again = session.ask("usage");
  assert.equal(statusWords(session.snapshot(), t), "search.noMatchesYet", "the same words over an empty list: nothing has matched YET");
  source.calls[1]!.settle(reply([hit("/a.jsonl", 3, "usage one")]));
  await again;
  const third = session.ask("usage");
  assert.equal(statusWords(session.snapshot(), t), "search.stillSearching", "over a row that holds the words: still reading");
  source.calls[2]!.settle(reply([hit("/a.jsonl", 3, "usage one")]));
  await third;
});

test("the too-big sentence follows the status in every landed state and never in a pending one", async () => {
  const t = (key: MessageKey, vars?: Record<string, string | number>) => translate("en", key, vars);
  const source = heldSource();
  const session = createSearchSession({ search: source.search, limit: 5 });
  const first = session.ask("usage");
  assert.equal(statusWords(session.snapshot(), t), "Searching…", "pending: the sentence is not spoken yet");
  source.calls[0]!.settle(reply([hit("/a.jsonl", 3, "usage one")], { tooBig: 2, unopened: 2, truncated: true, stoppedBy: "files" }));
  await first;
  assert.equal(session.snapshot().tooBig, 2, "the reply's tooBig is the snapshot's");
  assert.equal(statusWords(session.snapshot(), t), "2 files not opened. 2 files are too large to open.", "landed with matches: the files words, then the too-big sentence (the adapter's only shape with over-cap files)");
  const again = session.ask("usage");
  assert.equal(statusWords(session.snapshot(), t), "Still searching 2 files", "pending over placed rows: no too-big sentence while waiting");
  source.calls[1]!.settle(reply([hit("/a.jsonl", 3, "usage one")], { tooBig: 2, unopened: 2, truncated: true, stoppedBy: "files" }));
  await again;
  assert.equal(statusWords(session.snapshot(), t), "2 files not opened. 2 files are too large to open.", "landed again: files words and sentence");
  const second = session.ask("quiet");
  source.calls[2]!.settle(reply([], { tooBig: 2, unopened: 2, truncated: true, stoppedBy: "files" }));
  await second;
  assert.equal(statusWords(session.snapshot(), t), "2 files not opened. 2 files are too large to open.", "landed with none: the files words, then the too-big sentence");
  const third = session.ask("usage");
  source.calls[3]!.settle(reply([hit("/a.jsonl", 3, "usage one")], { truncated: true, stoppedBy: "budget", unopened: 9, tooBig: 3 }));
  await third;
  assert.equal(statusWords(session.snapshot(), t), "Stopped at 2 s — 9 files not opened. Narrow the words. 3 files are too large to open.", "the budget's words, then the too-big sentence");
  const fourth = session.ask("usage");
  source.calls[4]!.settle(reply([hit("/a.jsonl", 3, "usage one")], { truncated: true, stoppedBy: "limit", unopened: 4, tooBig: 1 }));
  await fourth;
  assert.equal(statusWords(session.snapshot(), t), "Stopped at 1 hits — 4 files not opened. Narrow the words. 1 files are too large to open.", "the limit's words (the reply's own hit count), then the too-big sentence");
  const fifth = session.ask("usage");
  source.calls[5]!.settle(reply([hit("/a.jsonl", 3, "usage one")], { truncated: true, stoppedBy: "files", unopened: 4, tooBig: 4 }));
  await fifth;
  assert.equal(statusWords(session.snapshot(), t), "4 files not opened. 4 files are too large to open.", "skipped files alone, then the too-big sentence");
  const sixth = session.ask("usage");
  source.calls[6]!.settle(reply([hit("/a.jsonl", 3, "usage one")], { tooBig: 0 }));
  await sixth;
  assert.equal(statusWords(session.snapshot(), t), "1 matches in 3 files", "tooBig 0: no sentence at all, and the words are unchanged");
});
