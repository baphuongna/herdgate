/*
 * learn-orca-paseo-3 ticket 05 — search across the session files of this machine behind the adapter:
 * the three line shapes the shared parser reads (Pi, Claude Code, Codex), folding (NFKC + lowercase, no
 * diacritic folding), snippet ± 80 keeping the match whole, the 16 MiB cap, the 2 s budget with a slow injected
 * reader, limit and truncated counting, a mapped pane against a closed session, symlinks skipped, `q` too short
 * refused in words, and the protocol door (`toSearchReply` drops what is not a hit, cuts at 200).
 * Fixtures are written to temp roots; the real HOME is never read.
 */
import { after, before, describe, test } from "node:test";
import * as fsSync from "node:fs";
import { tmpdir as tempRoot } from "node:os";
import * as pathLib from "node:path";

const joinPath = pathLib.join;
import assert from "node:assert/strict";
import { createTranscriptSearch, MAX_SEARCH_FILE_BYTES, paneTitlesOf, SEARCH_BUDGET_MS, type FileInfo } from "../adapter/transcript-search.ts";
import { HerdviewCore } from "../adapter/core.ts";
import { HV } from "../src/lib/protocol/hv.ts";
import { FAST_PACE, FakeBackend, FakeDevice, rpcResultOf, until } from "./helpers.ts";
import { AdapterError } from "../adapter/types.ts";
import { parseTranscript } from "../src/lib/protocol/transcript-parse.ts";
import {
  findMatch, fold, MAX_SEARCH_HITS, parseSearchCall, SEARCH_METHOD, snippetAround, snippetOf, toSearchReply, toSearchHit,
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
    assert.equal(toSearchReply({ hits: [], files: 0, ms: 1, truncated: false, unopened: 0, roots: [1] }), null);
    const rawHit = { file: "/x.jsonl", agent: "pi", pane: null, line: 2, snippet: "needle", at: null, entry: "u:10" };
    assert.deepEqual(toSearchHit(rawHit), rawHit);
    assert.equal(toSearchHit({ ...rawHit, line: 0 }), null);
    assert.equal(toSearchHit({ ...rawHit, pane: { hostId: "local" } }), null);
    assert.equal(toSearchHit({ ...rawHit, entry: "not-an-id" }), null);
    const reply = toSearchReply({ hits: [rawHit, { bad: true }, { ...rawHit, line: 9 }], files: 1, ms: 4, truncated: false, unopened: 0, roots: ["/r"] });
    assert.equal(reply?.hits.length, 2);
    assert.equal(reply?.truncated, false);
    const many = Array.from({ length: MAX_SEARCH_HITS + 5 }, (_, i) => ({ ...rawHit, line: i + 1 }));
    const cut = toSearchReply({ hits: many, files: 1, ms: 4, truncated: false, unopened: 0, roots: ["/r"] });
    assert.equal(cut?.hits.length, MAX_SEARCH_HITS);
    assert.equal(cut?.truncated, true);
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

describe("transcript.search: no snippet leaves the machine through the Gate", () => {
  const setup = () => {
    const tui = new FakeBackend("tui");
    tui.rpcHandler = (method) => (method === SEARCH_METHOD ? { hits: [], files: 1, ms: 1, truncated: false, unopened: 0, roots: [] } : null);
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

  test("a channel reused without the flag loses the right: the flag is refreshed on every handle, never sticky", async () => {
    const { tui, core } = setup();
    const device = new FakeDevice("reused", "act");
    device.channel.localSearch = true;
    assert.equal((await ask(core, device)).ok, true);
    device.channel.localSearch = false;
    const refused = await ask(core, device);
    assert.equal(refused.ok === false && refused.error.code, "search_local_only", true);
    assert.equal(tui.rpcCalls.length, 1);
  });
});
