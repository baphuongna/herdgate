/*
 * learn-orca-paseo-3 ticket 05 — search across the session files of this machine behind the adapter:
 * the three line shapes the shared parser reads (Pi, Claude Code, Codex), folding (NFKC + lowercase, no
 * diacritic folding), snippet ± 80 keeping the match whole, the 16 MiB cap, the 2 s budget with a slow injected
 * reader, limit and truncated counting, a mapped pane against a closed session, symlinks skipped, `q` too short
 * refused in words, and the protocol door (`toSearchReply` drops what is not a hit, cuts at 200).
 * Fixtures are written to temp roots; the real HOME is never read.
 */
import { after, before, describe, test } from "node:test";
import { once } from "node:events";
import { type AddressInfo } from "node:net";
import { decode as unenvelope, encode as envelope } from "../src/lib/protocol/envelope.ts";
import { createBridge } from "../server/bridge.ts";
import { default as SocketClient } from "ws";
import * as fsSync from "node:fs";
import { tmpdir as tempRoot } from "node:os";
import * as pathLib from "node:path";

const joinPath = pathLib.join;
import assert from "node:assert/strict";
import { createTranscriptSearch, MAX_SEARCH_FILE_BYTES, paneTitlesOf, SEARCH_BUDGET_MS, type FileInfo } from "../adapter/transcript-search.ts";
import { LIMITS } from "../src/lib/protocol/hv.ts";
import { HerdviewCore } from "../adapter/core.ts";
import { HV } from "../src/lib/protocol/hv.ts";
import { FAST_PACE, FakeBackend, FakeDevice, rpcResultOf, stubHandler, until } from "./helpers.ts";
import { AdapterError } from "../adapter/types.ts";
import { parseTranscript } from "../src/lib/protocol/transcript-parse.ts";
import {
  findMatch, fold, MAX_SEARCH_HITS, MAX_SEARCH_REPLY_BYTES, parseSearchCall, SEARCH_METHOD, SEARCH_SNIPPET_MAX,
  snippetAround, snippetOf, toSearchReply, toSearchHit,
} from "../src/lib/protocol/transcript-search.ts";

let base = "";
let piRoot = "";
let claudeRoot = "";
let codexRoot = "";
let piFile = "";
let claudeFile = "";
let codexFile = "";
const MAPPED = "w1:p1";

const piLine = (role: string, text: string, timestamp = "2026-12-16T08:00:00.000Z") => JSON.stringify({ type: "message", id: "m", timestamp, message: { role, content: [{ type: "text", text }] } });
const claudeLine = (type: string, text: string, timestamp = "2026-12-15T08:00:00.000Z") => JSON.stringify({ parentUuid: null, sessionId: "s", type, timestamp, message: { role: type, content: [{ type: "text", text }] } });
const codexLine = (role: "user" | "assistant", text: string, timestamp = "2026-12-14T08:00:00.000Z") =>
  JSON.stringify({
    timestamp, type: "response_item",
    payload: { type: "message", role, content: [{ type: role === "user" ? "input_text" : "output_text", text }] },
  });

function touch(path: string, iso: string): void {
  const when = new Date(iso);
  fsSync.utimesSync(path, when, when);
}

before(() => {
  base = fsSync.mkdtempSync(joinPath(tempRoot(), "hv-search-"));
  piRoot = joinPath(base, "pi");
  claudeRoot = joinPath(base, "claude");
  codexRoot = joinPath(base, "codex");
  fsSync.mkdirSync(piRoot, { recursive: true });
  fsSync.mkdirSync(claudeRoot, { recursive: true });
  fsSync.mkdirSync(joinPath(codexRoot, "2026", "12"), { recursive: true });
  piFile = joinPath(piRoot, "newest.jsonl");
  claudeFile = joinPath(claudeRoot, "mid.jsonl");
  codexFile = joinPath(codexRoot, "2026", "12", "older.jsonl");
  fsSync.writeFileSync(piFile, [
    JSON.stringify({ type: "session", id: "s1" }),
    piLine("user", "please measure herdgate usage now"),
    piLine("assistant", "I measured `herdgate usage` and the quota came back."),
    piLine("assistant", "Cà phê sáng nay ngon lắm"),
    JSON.stringify({ type: "message", timestamp: "2026-12-16T08:00:07.000Z", message: { content: [{ name: "shell", arguments: { cmd: "grep herdgate usage" }, id: "call-77", type: "toolCall" }], role: "assistant" } }),
    JSON.stringify({ type: "message", timestamp: "2026-12-16T08:00:03.000Z", message: { role: "toolResult", toolCallId: "call-77", content: [{ type: "text", text: "herdgate usage in a tool result is not searched" }] } }),
  ].join("\n") + "\n");
  fsSync.writeFileSync(claudeFile, [
    JSON.stringify({ sessionId: "c", type: "summary", summary: "not a message" }),
    claudeLine("user", "Claude asks about ca phe and Cà phê"),
    claudeLine("assistant", "Claude looked at herdgate usage too"),
  ].join("\n") + "\n");
  fsSync.writeFileSync(codexFile, [
    JSON.stringify({ timestamp: "2026-12-14T07:59:59.000Z", type: "session_meta", payload: { id: "x", cwd: "/tmp" } }),
    codexLine("user", "<environment_context>herdgate usage lives in the environment context</environment_context>"),
    codexLine("user", "codex wants the herdgate usage numbers"),
    JSON.stringify({ timestamp: "2026-12-14T08:00:01.000Z", type: "event_msg", payload: { type: "user_message", message: "herdgate usage mirror should not count" } }),
    JSON.stringify({ timestamp: "2026-12-14T08:00:02.000Z", type: "response_item", payload: { role: "developer", content: [{ type: "input_text", text: "herdgate usage developer instruction" }], type: "message" } }),
    JSON.stringify({ timestamp: "2026-12-14T08:00:03.000Z", type: "response_item", payload: { type: "reasoning", summary: [{ type: "summary_text", text: "herdgate usage reasoning" }] } }),
    JSON.stringify({ timestamp: "2026-12-14T08:00:04.000Z", type: "response_item", payload: { type: "function_call", name: "shell", arguments: "{\"cmd\":\"herdgate usage\"}" } }),
    codexLine("assistant", "Codex answered about herdgate usage"),
  ].join("\n") + "\n");
  touch(piFile, "2026-12-16T09:00:00Z");
  touch(claudeFile, "2026-12-15T09:00:00Z");
  touch(codexFile, "2026-12-14T09:00:00Z");
});
after(() => fsSync.rmSync(base, { recursive: true, force: true }));

const roots = (): string[] => [piRoot, claudeRoot, codexRoot];
const files = (map: Record<string, string> = { [MAPPED]: piFile }) => async () => {
  const out = new Map<string, { agent: string | null; file: string }>();
  for (const [pane, file] of Object.entries(map)) out.set(pane, { agent: pane === MAPPED ? "pi" : "claude", file });
  return out;
};
const code = (expected: string) => (error: unknown) => error instanceof AdapterError && error.code === expected;

describe("transcript-parse: the Codex shape joins Pi and Claude without moving their ids", () => {
  test("Codex response_item messages become entries at their own offsets; mirrors and injected context are left out", () => {
    const text = [
      JSON.stringify({ timestamp: "2026-12-14T07:59:59.000Z", type: "session_meta", payload: { id: "x" } }),
      codexLine("user", "<environment_context>cwd</environment_context>"),
      codexLine("user", "first codex question"),
      JSON.stringify({ timestamp: "2026-12-14T08:00:01.000Z", type: "event_msg", payload: { type: "user_message", message: "mirror" } }),
      codexLine("assistant", "first codex answer"),
    ].join("\n") + "\n";
    const parsed = parseTranscript(text);
    assert.equal(parsed.agent, "codex");
    assert.deepEqual(parsed.entries.map((e) => (e.kind === "tool" ? "tool" : e.text)), ["first codex question", "first codex answer"]);
    // ids are byte offsets of each message's own line: the session_meta and the dropped lines still take space
    const lines = text.split("\n");
    const offsetOf = (index: number) => Buffer.byteLength(lines.slice(0, index).join("\n") + (index > 0 ? "\n" : ""));
    assert.equal(parsed.entries[0]!.id, `u:${offsetOf(2)}`);
    assert.equal(parsed.entries[1]!.id, `a:${offsetOf(4)}`);
    assert.equal(parsed.entries[0]!.at, "2026-12-14T08:00:00.000Z");
  });

  test("Pi and Claude files keep the same agent and entry ids as before the Codex branch", () => {
    const piText = [JSON.stringify({ type: "session", id: "s" }), piLine("user", "hi"), piLine("assistant", "there")].join("\n") + "\n";
    const piParsed = parseTranscript(piText);
    assert.equal(piParsed.agent, "pi");
    assert.deepEqual(piParsed.entries.map((e) => e.id), [`u:${piText.indexOf('{"type":"message"')}`, `a:${piText.indexOf('{"type":"message"', piText.indexOf('{"type":"message"') + 1)}`]);
    const claudeParsed = parseTranscript(claudeLine("user", "hello") + "\n");
    assert.equal(claudeParsed.agent, "claude");
    assert.equal(claudeParsed.entries[0]!.id, "u:0");
  });
});

describe("transcript.search: protocol door", () => {
  test("folding is NFKC + lowercase only; 'Cà phê' finds 'cà phê' and never 'ca phe'", () => {
    assert.equal(fold("Cà Phê"), "cà phê");
    assert.equal(snippetOf("Cà phê sáng nay", "cà phê"), "Cà phê sáng nay");
    assert.equal(snippetOf("Cà phê sáng nay", "CA PHE"), null, "diacritics are not folded away");
    assert.equal(snippetOf("ca phe sáng nay", "cà phê"), null);
    assert.equal(findMatch("Cà phê", "cà phê")?.at, 0);
  });

  test("snippet is ± 80 characters around the match, the match kept whole, one line", () => {
    const text = `${"a".repeat(100)}NEEDLE${"b".repeat(100)}`;
    const snippet = snippetAround(text, 100, 6);
    assert.equal(snippet, `…${"a".repeat(80)}NEEDLE${"b".repeat(80)}…`);
    assert.ok(snippet.includes("NEEDLE"));
    const long = `${"x".repeat(10)}${"M".repeat(90)}${"y".repeat(10)}`;
    assert.equal(snippetAround(long, 10, 90), long, "a match longer than the radius stays whole");
    const short = "hi NEEDLE there";
    assert.equal(snippetAround(short, 3, 6), short);
    assert.equal(snippetOf("one\ntwo NEEDLE three", "needle"), "one\ntwo NEEDLE three");
  });

  test("q is at least 2 characters after NFKC+trim, limit at most 200, a remote host refused in words", () => {
    assert.deepEqual(parseSearchCall({ q: "ok" }), { ok: true, value: { q: "ok", limit: MAX_SEARCH_HITS } });
    assert.deepEqual(parseSearchCall({ q: "  a  " }).ok, false);
    assert.deepEqual(parseSearchCall({ q: "a" }), { ok: false, code: "search_query_short", error: "Type at least 2 characters to search" });
    assert.deepEqual(parseSearchCall(undefined), { ok: false, code: "search_query_short", error: "Type at least 2 characters to search" });
    assert.deepEqual(parseSearchCall({ q: "ok", limit: 500 }), { ok: true, value: { q: "ok", limit: 200 } });
    assert.equal(parseSearchCall({ q: "ok", limit: 0 }).ok, false);
    assert.deepEqual(parseSearchCall({ q: "ok", host: "other-machine" }), { ok: false, code: "search_remote", error: "Search runs on the machine — through its own herdgate" });
    assert.equal(parseSearchCall({ q: "ok", host: "local" }).ok, true);
  });

  test("toSearchReply: unknown top level is null, a wrong row is dropped alone, more than 200 rows is cut and says truncated", () => {
    assert.equal(toSearchReply({}), null);
    assert.equal(toSearchReply(null), null);
    assert.equal(toSearchReply({ hits: [], files: 0, ms: 1, truncated: false, stoppedBy: null, unopened: 0, roots: [1] }), null);
    const rawHit = { file: "/x.jsonl", agent: "pi", pane: null, line: 2, snippet: "needle", at: null, entry: "u:10" };
    assert.deepEqual(toSearchHit(rawHit), rawHit);
    assert.equal(toSearchHit({ ...rawHit, line: 0 }), null);
    assert.equal(toSearchHit({ ...rawHit, pane: { hostId: "local" } }), null);
    assert.equal(toSearchHit({ ...rawHit, entry: "not-an-id" }), null);
    const reply = toSearchReply({ hits: [rawHit, { bad: true }, { ...rawHit, line: 9 }], files: 1, ms: 4, truncated: false, stoppedBy: null, unopened: 0, roots: ["/r"] });
    assert.equal(reply?.hits.length, 2);
    assert.equal(reply?.truncated, false);
    const many = Array.from({ length: MAX_SEARCH_HITS + 5 }, (_, i) => ({ ...rawHit, line: i + 1 }));
    const cut = toSearchReply({ hits: many, files: 1, ms: 4, truncated: false, stoppedBy: null, unopened: 0, roots: ["/r"] });
    assert.equal(cut?.hits.length, MAX_SEARCH_HITS);
    assert.equal(cut?.truncated, true);
  });

  test("toSearchReply: stoppedBy is one of budget, limit, files or null, and agrees with truncated", () => {
    const base = { hits: [], files: 0, ms: 1, unopened: 0, roots: ["/r"] };
    assert.equal(toSearchReply(base), null, "no truncated, no stoppedBy: not a reply");
    assert.equal(toSearchReply({ ...base, truncated: false }), null, "an untruncated reply still carries its cause, as null: a missing field is refused");
    assert.equal(toSearchReply({ ...base, truncated: false, stoppedBy: "budget" }), null, "a cause with truncated false is refused");
    assert.equal(toSearchReply({ ...base, truncated: true, stoppedBy: null }), null, "truncated true needs a cause");
    assert.equal(toSearchReply({ ...base, truncated: true }), null, "truncated true with no field is refused");
    assert.equal(toSearchReply({ ...base, truncated: true, stoppedBy: "other" }), null, "a cause outside the three is refused");
    assert.equal(toSearchReply({ ...base, truncated: true, stoppedBy: 1 }), null, "a cause that is not a string is refused");
    const quiet = toSearchReply({ ...base, truncated: false, stoppedBy: null });
    assert.deepEqual([quiet?.truncated, quiet?.stoppedBy], [false, null], "the untruncated reply carries null");
    for (const cause of ["budget", "limit", "files"] as const) {
      const cut = toSearchReply({ ...base, truncated: true, stoppedBy: cause });
      assert.deepEqual([cut?.truncated, cut?.stoppedBy], [true, cause], `the ${cause} cause rides through`);
    }
  });

  test("Law 8: 200 hits with a 1,000-character snippet each and the longest strings still fit 200 KiB — the rest is cut", () => {
    const longFile = "/" + "a".repeat(4_095);
    const longName = "n".repeat(200);
    const worst = (snippet: string) => ({
      file: longFile, agent: longName, pane: { hostId: longName, paneKey: longName, title: longName },
      line: 1, snippet, at: "a".repeat(64), entry: "u:123456",
    });
    const rows = Array.from({ length: MAX_SEARCH_HITS }, (_, i) => ({ ...worst("x".repeat(SEARCH_SNIPPET_MAX)), line: i + 1 }));
    const reply = toSearchReply({ hits: rows, files: 999, ms: 1_999, truncated: false, stoppedBy: null, unopened: 999, roots: [longFile] });
    assert.ok(reply !== null);
    const frame = JSON.stringify({ hv: 1, kind: "rpc.result", id: "r", ok: true, result: reply });
    const bytes = Buffer.byteLength(frame);
    assert.ok(bytes <= MAX_SEARCH_REPLY_BYTES, `the reply is ${bytes} bytes, over ${MAX_SEARCH_REPLY_BYTES}`);
    assert.ok(reply.hits.length > 0 && reply.hits.length < MAX_SEARCH_HITS, `kept ${reply.hits.length} of ${MAX_SEARCH_HITS}`);
    assert.equal(reply.truncated, true, "the cut says truncated");
    assert.ok(bytes <= LIMITS.frameBytes, "and under the frame limit");
    // A multi-byte snippet is measured in bytes, not characters: fewer rows fit, still under the cut.
    const wide = Array.from({ length: MAX_SEARCH_HITS }, (_, i) => ({ ...worst("ж".repeat(SEARCH_SNIPPET_MAX)), line: i + 1 }));
    const wideReply = toSearchReply({ hits: wide, files: 1, ms: 1, truncated: false, stoppedBy: null, unopened: 0, roots: [longFile] });
    assert.ok(wideReply !== null && wideReply.truncated);
    assert.ok(Buffer.byteLength(JSON.stringify(wideReply)) < MAX_SEARCH_REPLY_BYTES);
    assert.ok(wideReply.hits.length < reply.hits.length, "wide characters cost more bytes per row");
  });
});

describe("transcript.search: the walk", () => {
  test("the three shapes are searched newest-mtime first; a tool call/result and Codex mirrors are not matched", async () => {
    const search = createTranscriptSearch({ roots, files: files(), titles: async () => new Map([[MAPPED, "api"]]) });
    const reply = await search.search({ q: "herdgate usage" });
    assert.deepEqual(reply.roots, [piRoot, claudeRoot, codexRoot].sort((a, b) => (reply.roots.indexOf(a) - reply.roots.indexOf(b))));
    assert.deepEqual(reply.hits.map((h) => [h.file, h.agent, h.line]), [
      [piFile, "pi", 2],
      [piFile, "pi", 3],
      [claudeFile, "claude", 3],
      [codexFile, "codex", 3],
      [codexFile, "codex", 8],
    ]);
    assert.equal(reply.files, 3);
    assert.equal(reply.truncated, false);
    assert.equal(reply.unopened, 0);
    assert.equal(reply.hits.some((h) => h.snippet.includes("tool result")), false);
    assert.equal(reply.hits.some((h) => h.snippet.includes("environment context")), false);
    assert.equal(reply.hits.some((h) => h.snippet.includes("mirror")), false);
    assert.equal(reply.hits.some((h) => h.snippet.includes("developer")), false);
    assert.equal(reply.hits.some((h) => h.snippet.includes("reasoning")), false);
    assert.equal(reply.hits.some((h) => h.snippet.includes("function_call") || h.snippet.includes("shell")), false);
    // the mapped pane carries its title; the closed session has none
    assert.deepEqual(reply.hits[0]!.pane, { hostId: "local", paneKey: MAPPED, title: "api" });
    assert.equal(reply.hits[2]!.pane, null, "a closed session has no pane");
    assert.equal(reply.hits[3]!.pane, null);
    // entry ids come from the parser: the line's byte offset with the role prefix
    const piText = (await import("node:fs/promises")).readFile(piFile, "utf8");
    const piLines = (await piText).split("\n");
    const offsetOf = (n: number) => Buffer.byteLength(piLines.slice(0, n).join("\n") + "\n");
    assert.equal(reply.hits[0]!.entry, `u:${offsetOf(1)}`);
    assert.equal(reply.hits[1]!.entry, `a:${offsetOf(2)}`);
    assert.equal(reply.hits[0]!.at, "2026-12-16T08:00:00.000Z");
    assert.equal(reply.hits[2]!.at, "2026-12-15T08:00:00.000Z");
    assert.equal(reply.hits[3]!.at, "2026-12-14T08:00:00.000Z");
  });

  test("Cà phê finds the accented text and ca phe does not", async () => {
    const search = createTranscriptSearch({ roots: () => [piRoot, claudeRoot], files: files() });
    const accented = await search.search({ q: "Cà phê" });
    assert.deepEqual(accented.hits.map((h) => [h.file, h.line]), [[piFile, 4], [claudeFile, 2]]);
    const plain = await search.search({ q: "ca phe" });
    assert.deepEqual(plain.hits.map((h) => [h.file, h.line]), [[claudeFile, 2]]);
    assert.equal(plain.hits[0]!.snippet.includes("ca phe"), true);
  });

  test("q too short is refused in words; a remote host is refused in words; the pane map is not needed for search", async () => {
    const search = createTranscriptSearch({ roots, files: files() });
    await assert.rejects(search.search({ q: "a" }), code("search_query_short"));
    await assert.rejects(search.search({ q: "ok", host: "remote" }), code("search_remote"));
    await assert.rejects(search.call("other.method", {}), code("unknown_method"));
    const noMap = createTranscriptSearch({ roots, files: async () => { throw new Error("herdr away"); } });
    const reply = await noMap.search({ q: "herdgate usage" });
    assert.equal(reply.hits.length, 5);
    assert.ok(reply.hits.every((h) => h.pane === null), "Herdr being away leaves panes empty, never a guess");
  });

  test("limit cuts the hits and counts the rest honestly; the hits keep file order", async () => {
    const search = createTranscriptSearch({ roots, files: files() });
    const reply = await search.search({ q: "herdgate usage", limit: 2 });
    assert.equal(reply.hits.length, 2);
    assert.deepEqual(reply.hits.map((h) => h.line), [2, 3]);
    assert.equal(reply.truncated, true);
    assert.ok(reply.unopened > 0, "files not opened after the limit are counted");
    assert.equal(reply.files, 1);
  });

  test("the 2 s budget stops the walk: a slow injected reader runs the clock past it and the reply says truncated with the count", async () => {
    let clock = 0;
    const slow = createTranscriptSearch({
      roots,
      files: files(),
      now: () => clock,
      budgetMs: SEARCH_BUDGET_MS,
      readFile: async (path) => {
        clock += 1_100;
        return (await import("node:fs/promises")).readFile(path, "utf8");
      },
    });
    const reply = await slow.search({ q: "herdgate usage" });
    assert.equal(reply.truncated, true);
    assert.equal(reply.files, 2, "two files opened before the clock passed 2 s");
    assert.equal(reply.unopened, 1, "the file after them was not opened");
    assert.equal(reply.hits.length, 2, "hits come from the one file read inside the budget");
    assert.ok(reply.ms >= SEARCH_BUDGET_MS);
    // the timeout path: a reader that never answers ends the walk at the budget
    let tick = 0;
    const hanging = createTranscriptSearch({
      roots, files: files(), now: () => tick, budgetMs: 40,
      readFile: () => new Promise<string>(() => {}),
    });
    const timer = setInterval(() => { tick += 10; }, 5);
    try {
      const stalled = await hanging.search({ q: "herdgate usage" });
      assert.equal(stalled.truncated, true);
      assert.equal(stalled.files, 0);
      assert.equal(stalled.unopened, 3);
      assert.equal(stalled.hits.length, 0);
    } finally {
      clearInterval(timer);
    }
  });

  test("a file bigger than the cap is not opened and is counted in unopened", async () => {
    const bigRoot = joinPath(base, "big");
    fsSync.mkdirSync(bigRoot, { recursive: true });
    const big = joinPath(bigRoot, "big.jsonl");
    fsSync.writeFileSync(big, piLine("user", "herdgate usage big") + "\n");
    const info: FileInfo = { mtimeMs: 1, size: MAX_SEARCH_FILE_BYTES + 1, isFile: true };
    const search = createTranscriptSearch({
      roots: () => [bigRoot], files: files(),
      stat: async (path) => (path.endsWith("big.jsonl") ? info : { mtimeMs: 1, size: 10, isFile: true }),
      readFile: async () => { throw new Error("must not be read"); },
    });
    const reply = await search.search({ q: "herdgate usage" });
    assert.equal(reply.files, 0);
    assert.equal(reply.hits.length, 0);
    assert.equal(reply.unopened, 1);
    assert.equal(reply.truncated, true);
  });

  test("only regular .jsonl files under the roots are opened: symlinks to outside, non-jsonl files and big trees skipped", async () => {
    const outsideDir = joinPath(base, "outside");
    fsSync.mkdirSync(outsideDir, { recursive: true });
    const secret = joinPath(outsideDir, "secret.jsonl");
    fsSync.writeFileSync(secret, piLine("user", "herdgate usage secret outside") + "\n");
    const root = joinPath(base, "linked");
    fsSync.mkdirSync(joinPath(root, "sub"), { recursive: true });
    fsSync.writeFileSync(joinPath(root, "notes.txt"), "herdgate usage in a txt file\n");
    fsSync.symlinkSync(secret, joinPath(root, "link.jsonl"));
    fsSync.symlinkSync(outsideDir, joinPath(root, "linkdir"));
    fsSync.writeFileSync(joinPath(root, "sub", "real.jsonl"), piLine("user", "herdgate usage inside") + "\n");
    const search = createTranscriptSearch({ roots: () => [root], files: files() });
    const reply = await search.search({ q: "herdgate usage" });
    assert.deepEqual(reply.hits.map((h) => h.file), [joinPath(root, "sub", "real.jsonl")]);
    assert.equal(reply.files, 1);
    assert.equal(reply.unopened, 0);
  });

  test("paneTitlesOf reads session.snapshot labels; a missing title falls back to the pane key", async () => {
    assert.deepEqual([...paneTitlesOf({ snapshot: { panes: [{ pane_id: "w1:p1", label: "api" }, { pane_id: "w1:p2" }] } })], [["w1:p1", "api"]]);
    const search = createTranscriptSearch({ roots: () => [piRoot], files: files(), titles: async () => new Map() });
    const reply = await search.search({ q: "herdgate usage" });
    assert.deepEqual(reply.hits[0]!.pane, { hostId: "local", paneKey: MAPPED, title: MAPPED });
  });

  test("the mtime order is newest first regardless of root order", async () => {
    const search = createTranscriptSearch({ roots: () => [codexRoot, claudeRoot, piRoot], files: files() });
    const reply = await search.search({ q: "herdgate usage" });
    const mtimes = reply.hits.map((h) => fsSync.statSync(h.file).mtimeMs);
    assert.deepEqual([...mtimes].sort((a, b) => b - a), mtimes);
  });
});

function listenLoopback(server: { listen(port: number, host: string, onDone: () => void): unknown }): Promise<void> {
  return new Promise((settled) => { server.listen(0, "::ffff:127.0.0.1", settled); });
}

describe("transcript.search: no snippet leaves the machine through the Gate", () => {
  const setup = () => {
    const tui = new FakeBackend("tui");
    tui.rpcHandler = (method) => (method === SEARCH_METHOD ? { hits: [], files: 1, ms: 1, truncated: false, stoppedBy: null, unopened: 0, roots: [] } : null);
    const core = new HerdviewCore({ backends: [tui], ...FAST_PACE, tickMs: 1, statusMs: 50 });
    return { tui, core };
  };
  let nextId = 0;
  const ask = async (core: HerdviewCore, device: FakeDevice) => {
    const id = `r${++nextId}`;
    core.handle(device.channel, { hv: HV, kind: "rpc", id, backend: "tui", method: SEARCH_METHOD, params: { q: "herdgate usage" } });
    await until(() => device.sent.some((p) => p.kind === "rpc.result" && p.id === id));
    const result = rpcResultOf(device.sent, id);
    device.sent.length = 0;
    return result;
  };

  test("Gate act and read are refused without touching the backend; local act and the operator's lease are allowed; local read is refused", async () => {
    const { tui, core } = setup();
    const gateAct = new FakeDevice("gate-act", "act");
    const gateRead = new FakeDevice("gate-read", "read");
    const first = await ask(core, gateAct);
    assert.equal(first.ok, false);
    assert.deepEqual(first.ok === false ? first.error : null, { code: "search_local_only", message: "Search runs here, not through the gate.", backend: "tui" });
    assert.equal(tui.rpcCalls.length, 0, "the Gate never reaches the search backend");
    const legacyRead = await ask(core, gateRead);
    assert.equal(legacyRead.ok, false);
    assert.equal(tui.rpcCalls.length, 0);

    const localAct = new FakeDevice("local-act", "act");
    localAct.channel.localSearch = true;
    const ok = await ask(core, localAct);
    assert.equal(ok.ok, true);
    assert.equal(tui.rpcCalls.length, 1);
    assert.equal(tui.rpcCalls[0]!.method, SEARCH_METHOD);

    const operator = new FakeDevice("operator", "act");
    operator.channel.localSearch = true;
    assert.equal((await ask(core, operator)).ok, true);
    assert.equal(tui.rpcCalls.length, 2);

    const localRead = new FakeDevice("local-read", "read");
    localRead.channel.localSearch = true;
    const refused = await ask(core, localRead);
    assert.equal(refused.ok, false);
    assert.equal(refused.ok === false && refused.error.code, "act_required");
    assert.equal(tui.rpcCalls.length, 2, "read scope never reaches the backend either");
  });

  test("through the real bridge, a socket that is not loopback and has no operator lease is refused before the backend", async (t) => {
    const tui = new FakeBackend("tui");
    tui.rpcHandler = (method) => (method === SEARCH_METHOD ? { hits: [{ file: "/s.jsonl", agent: "pi", pane: null, line: 1, snippet: "herdgate usage in a session", at: null, entry: null }], files: 1, ms: 1, truncated: false, stoppedBy: null, unopened: 0, roots: ["/sessions"] } : null);
    const core = new HerdviewCore({ backends: [tui] });
    // A bridge bound outside loopback (server/main.ts `loopback: false`), no operator access layer: a Gate host's shape.
    const bridge = createBridge({ core, handler: stubHandler, scope: "act", token: null, loopback: false });
    const sockets: InstanceType<typeof SocketClient>[] = [];
    t.after(async () => { for (const ws of sockets) ws.terminate(); bridge.close(); });
    await listenLoopback(bridge.server);
    const gatePort = (bridge.server.address() as AddressInfo).port;
    const gateWs = new SocketClient(`ws://127.0.0.1:${gatePort}/ws`, { headers: { host: `127.0.0.1:${gatePort}`, origin: `http://127.0.0.1:${gatePort}` } });
    sockets.push(gateWs);
    gateWs.on("error", () => {});
    await once(gateWs, "open");
    const reply = once(gateWs, "message");
    gateWs.send(envelope({ t: "hello" }));
    const hello = unenvelope(String((await reply)[0]));
    assert.equal(hello?.t, "hello");
    const got = once(gateWs, "message");
    gateWs.send(envelope({ t: "frame", payload: { hv: 1, kind: "rpc", backend: "tui", id: "g1", method: SEARCH_METHOD, params: { q: "herdgate usage" } } }));
    const frame = unenvelope(String((await got)[0]));
    const payload = (frame as { payload?: { ok?: boolean; error?: { code?: string } } }).payload;
    assert.equal(payload?.ok, false);
    assert.equal(payload?.error?.code, "search_local_only");
    assert.equal(tui.rpcCalls.length, 0, "a Gate-shaped socket never reaches the search backend");

    // The operator's schema: an access layer that grants a lease → the same RPC is allowed (the operator window).
    const leased = createBridge({ core, handler: stubHandler, scope: "act", token: null, loopback: true, access: {
      http: (_req, res, serve) => serve("/"),
      upgrade: () => ({ valid: () => true }),
    } });
    t.after(async () => { leased.close(); });
    await listenLoopback(leased.server);
    const lport = (leased.server.address() as AddressInfo).port;
    const lws = new SocketClient(`ws://127.0.0.1:${lport}/ws`, { headers: { host: `127.0.0.1:${lport}`, origin: `http://127.0.0.1:${lport}` } });
    sockets.push(lws);
    lws.on("error", () => {});
    await once(lws, "open");
    lws.send(envelope({ t: "hello" }));
    await once(lws, "message");
    const okReply = once(lws, "message");
    lws.send(envelope({ t: "frame", payload: { hv: 1, kind: "rpc", backend: "tui", id: "o1", method: SEARCH_METHOD, params: { q: "herdgate usage" } } }));
    const okFrame = unenvelope(String((await okReply)[0])) as { payload?: { ok?: boolean; result?: { hits?: unknown[] } } };
    assert.equal(okFrame?.payload?.ok, true);
    assert.equal(okFrame?.payload?.result?.hits?.length, 1);
    assert.equal(tui.rpcCalls.length, 1);

    // The host adapter's own channel (test/fixtures/host-adapter.ts, once src/host/herdview.ts) passes no flag: refused by the core.
    const hostCore = new HerdviewCore({ backends: [tui] });
    const hostDevice = new FakeDevice("gate-host", "act");
    hostCore.handle(hostDevice.channel, { hv: HV, kind: "rpc", id: "h1", backend: "tui", method: SEARCH_METHOD, params: { q: "herdgate usage" } });
    await until(() => hostDevice.sent.some((p) => p.kind === "rpc.result" && p.id === "h1"));
    assert.equal(rpcResultOf(hostDevice.sent, "h1").ok, false);
    assert.equal(tui.rpcCalls.length, 1, "the Gate host never reaches the search backend either");
  });

  test("a channel reused without the flag loses the right: the flag is refreshed on every handle, never sticky", async () => {
    const { tui, core } = setup();
    const device = new FakeDevice("reused", "act");
    device.channel.localSearch = true;
    assert.equal((await ask(core, device)).ok, true);
    device.channel.localSearch = false;
    const refused = await ask(core, device);
    assert.equal(refused.ok === false && refused.error.code, "search_local_only", "the flag is not sticky");
    assert.equal(tui.rpcCalls.length, 1);
  });
});
