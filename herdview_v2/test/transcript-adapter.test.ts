// Ticket 18: the adapter reads the session file of the one pane asked for, and nothing else.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { createTranscript, fitReply, sessionFilesOf } from "../adapter/transcript.ts";
import { MAX_TRANSCRIPT_REPLY_BYTES, parseTranscriptCall, type TranscriptEntry, type TranscriptResult } from "../src/lib/protocol/transcript.ts";
import { encode, MAX_FRAME_BYTES } from "../src/lib/protocol/envelope.ts";
import { AdapterError } from "../adapter/types.ts";

let base = "";
let sessions = "";
let projects = "";
let outside = "";

before(() => {
  base = mkdtempSync(join(tmpdir(), "hv-transcript-"));
  sessions = join(base, ".pi", "agent", "sessions", "--home-bom-source--");
  projects = join(base, ".claude", "projects", "-home-bom-source-herdgate");
  mkdirSync(sessions, { recursive: true });
  mkdirSync(projects, { recursive: true });
  outside = join(base, "secret.jsonl");
  writeFileSync(outside, JSON.stringify({ type: "message", message: { role: "user", content: [{ type: "text", text: "TOKEN" }] } }) + "\n");
  writeFileSync(join(sessions, "a.jsonl"), [
    JSON.stringify({ type: "session", id: "a" }),
    JSON.stringify({ type: "message", timestamp: "2026-12-13T06:00:00Z", message: { role: "user", content: [{ type: "text", text: "hello" }] } }),
    JSON.stringify({ type: "message", timestamp: "2026-12-13T06:00:01Z", message: { role: "assistant", content: [{ type: "text", text: "hi there" }] } }),
  ].join("\n") + "\n");
  writeFileSync(join(projects, "b.jsonl"), JSON.stringify({ parentUuid: null, type: "user", message: { role: "user", content: "claude says" } }) + "\n");
});
after(() => rmSync(base, { recursive: true, force: true }));

const roots = () => [join(base, ".pi/agent/sessions"), join(base, ".claude/projects")];
const agents = (rows: unknown[]) => async () => ({ agents: rows });
const row = (pane: string, file: string, agent = "pi") => ({ pane_id: pane, agent, agent_session: { source: `herdr:${agent}`, agent, kind: "path", value: file } });
const code = (expected: string) => (error: unknown) => error instanceof AdapterError && error.code === expected;

describe("transcript: agent.list → session files", () => {
  test("rows with a path session, keyed by pane; a row without one, or a command session, is skipped", () => {
    const files = sessionFilesOf({ agents: [
      row("w1:p1", "/x/a.jsonl"),
      { pane_id: "w1:p2", agent: "sh" },
      { pane_id: "w1:p3", agent: "pi", agent_session: { kind: "command", value: "pi --resume" } },
      { pane_id: "w1:p4", agent: "claude", agent_session: { kind: "path", value: "/x/b.jsonl" } },
    ] });
    assert.deepEqual([...files], [["w1:p1", { agent: "pi", file: "/x/a.jsonl" }], ["w1:p4", { agent: "claude", file: "/x/b.jsonl" }]]);
    // the CLI shape (`{ result: { agents } }`) reads the same
    assert.equal(sessionFilesOf({ result: { agents: [row("w1:p1", "/x/a.jsonl")] } }).size, 1);
  });
});

describe("transcript.read", () => {
  test("reads the file Herdr named for that pane: pi and Claude Code both come out as entries", async () => {
    const t = createTranscript({ listAgents: agents([row("wR:p1", join(sessions, "a.jsonl")), row("wR:p2", join(projects, "b.jsonl"), "claude")]), roots });
    const pi = await t.call("transcript.read", { pane: "wR:p1" }) as { agent: string; entries: unknown[]; totalLines: number; truncated: boolean };
    assert.equal(pi.agent, "pi");
    assert.deepEqual(pi.entries.map((e) => (e as { text: string }).text), ["hello", "hi there"]);
    assert.equal(pi.totalLines, 3);
    assert.equal(pi.truncated, false);
    const cl = await t.call("transcript.read", { pane: "wR:p2" }) as { agent: string; entries: { text: string }[] };
    assert.equal(cl.agent, "claude");
    assert.deepEqual(cl.entries.map((e) => e.text), ["claude says"]);
  });

  test("a pane Herdr has no session for is unavailable, never a guess; bad params are invalid; a stray file param is ignored", async () => {
    const t = createTranscript({ listAgents: agents([row("wR:p1", join(sessions, "a.jsonl"))]), roots });
    await assert.rejects(t.call("transcript.read", { pane: "wR:p9" }), code("transcript_unavailable"));
    await assert.rejects(t.call("transcript.read", { pane: "../x" }), code("invalid_params"));
    await assert.rejects(t.call("transcript.read", { pane: "wR:p1", tail: -1 }), code("invalid_params"));
    // The device cannot name a file: `file` is not a param the call knows, so the pane's own file is read.
    const r = await t.call("transcript.read", { pane: "wR:p1", file: outside }) as { entries: { text: string }[] };
    assert.deepEqual(r.entries.map((e) => e.text), ["hello", "hi there"]);
  });

  test("a session file outside the session folders is forbidden, through a symlink too; Herdr down is unavailable", async () => {
    const link = join(sessions, "link.jsonl");
    symlinkSync(outside, link);
    const t = createTranscript({ listAgents: agents([row("wR:p1", outside), row("wR:p2", link)]), roots });
    await assert.rejects(t.call("transcript.read", { pane: "wR:p1" }), code("transcript_forbidden"));
    await assert.rejects(t.call("transcript.read", { pane: "wR:p2" }), code("transcript_forbidden"), "realpath of the link leaves the folder");
    const down = createTranscript({ listAgents: async () => { throw new Error("socket down"); }, roots });
    await assert.rejects(down.call("transcript.read", { pane: "wR:p1" }), code("transcript_unavailable"));
    const gone = createTranscript({ listAgents: agents([row("wR:p1", join(sessions, "nope.jsonl"))]), roots });
    await assert.rejects(gone.call("transcript.read", { pane: "wR:p1" }), code("transcript_not_found"));
  });

  test("only the tail is read: a long session returns the last entries and says so", async () => {
    const long = join(sessions, "long.jsonl");
    const lines: string[] = [JSON.stringify({ type: "session" })];
    for (let i = 0; i < 600; i++) lines.push(JSON.stringify({ type: "message", timestamp: "2026-12-13T06:00:00Z", message: { role: "assistant", content: [{ type: "text", text: `line ${i}` }] } }));
    writeFileSync(long, lines.join("\n") + "\n");
    const t = createTranscript({ listAgents: agents([row("wR:p1", long)]), roots });
    const r = await t.call("transcript.read", { pane: "wR:p1", tail: 50 }) as { entries: { text: string }[]; truncated: boolean; totalLines: number };
    assert.equal(r.entries.length, 50);
    assert.equal(r.entries[0].text, "line 550");
    assert.equal(r.entries.at(-1)!.text, "line 599");
    assert.equal(r.truncated, true);
    assert.equal(r.totalLines, 601);
  });

  test("a tool's body is fetched apart by id: from the last read's cache, else from the entry's own offset; a bad id is not found", async () => {
    const file = join(sessions, "body.jsonl");
    writeFileSync(file, [
      JSON.stringify({ type: "message", timestamp: "2026-12-13T06:00:00Z", message: { role: "assistant", content: [{ type: "toolCall", id: "c1", name: "bash", arguments: { command: "npm test" } }] } }),
      JSON.stringify({ type: "message", timestamp: "2026-12-13T06:00:02Z", message: { role: "toolResult", toolCallId: "c1", content: [{ type: "text", text: "1429 tests" }], isError: false, durationMs: 2000 } }),
    ].join("\n") + "\n");
    let clock = 1_000_000;
    const logs: string[] = [];
    const t = createTranscript({ listAgents: agents([row("wR:p1", file)]), roots, now: () => clock, log: (line) => logs.push(line) });
    const r = await t.call("transcript.read", { pane: "wR:p1" }) as { entries: TranscriptEntry[] };
    const tool = r.entries[0];
    assert.equal(tool.kind, "tool");
    assert.equal(tool.kind === "tool" && tool.hasBody, true);
    assert.equal("input" in tool, false, "the list carries no body: the frame on the wire is 256 KiB");
    const body = await t.call("transcript.entry", { pane: "wR:p1", id: tool.id }) as { input: string; output: string };
    assert.deepEqual(body, { id: tool.id, input: "command: npm test", output: "1429 tests", truncated: false });
    await assert.rejects(t.call("transcript.entry", { pane: "wR:p1", id: "t:999999" }), code("entry_not_found"), "past the end of the file");
    await assert.rejects(t.call("transcript.entry", { pane: "wR:p1", id: "t:1" }), code("entry_not_found"), "not the start of an entry");
    await assert.rejects(t.call("transcript.entry", { pane: "wR:p9", id: tool.id }), code("transcript_unavailable"), "a pane Herdr has no session for is never guessed, cache or not");
    await assert.rejects(t.call("transcript.entry", { pane: "wR:p1", id: "/etc/passwd" }), code("invalid_params"));
    // learn-06: once the cache is stale (60 s), the body is read again from the entry's own offset.
    clock += 61_000;
    const again = await t.call("transcript.entry", { pane: "wR:p1", id: tool.id }) as { input: string; output: string };
    assert.deepEqual(again, body);
    assert.equal(logs.filter((line) => line.includes("read from the file")).length, 1, "the fallback is visible in the log");
  });

  test("ids stay byte offsets after the tail cut and the file cut: a multi-byte line before, more lines than the tail", async () => {
    // Ảnh (3 bytes a char) in the first line, 3000 filler lines, then a tool call: the tail cut (tail*3 lines) and the
    // 4 MiB cut must both move `base` by BYTES, or the id points into the middle of a line and `transcript.image` finds nothing.
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
    const file = join(projects, "tail.jsonl");
    const filler = (i: number) => JSON.stringify({ type: "user", parentUuid: null, sessionId: "s", timestamp: "2026-12-13T06:00:00Z", message: { role: "user", content: `ảnh ${i}` } });
    const call = JSON.stringify({ type: "assistant", parentUuid: null, sessionId: "s", timestamp: "2026-12-13T06:00:00Z", message: { role: "assistant", content: [{ type: "tool_use", id: "r9", name: "Read", input: { file_path: "/r/a.png" } }] } });
    const result = JSON.stringify({ type: "user", parentUuid: null, sessionId: "s", timestamp: "2026-12-13T06:00:01Z", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "r9", content: [{ type: "image", source: { type: "base64", media_type: "image/png", data: png } }], is_error: false }] } });
    const body = [filler(0), ...Array.from({ length: 3000 }, (_, i) => filler(i + 1)), call, result].join("\n") + "\n";
    writeFileSync(file, body);
    const t = createTranscript({ listAgents: agents([row("wC:p2", file, "claude")]), roots });
    const r = await t.call("transcript.read", { pane: "wC:p2", tail: 5 }) as { entries: TranscriptEntry[] };
    const tool = r.entries.find((e) => e.kind === "tool")!;
    assert.equal(tool.kind === "tool" && tool.imageCount, 1);
    const at = Number(tool.id.slice(2));
    assert.equal(readFileSync(file).subarray(at, at + 1).toString(), "{", `id ${tool.id} is the first byte of the call line`);
    assert.equal(readFileSync(file).subarray(at - 1, at).toString(), "\n");
    const c = await t.call("transcript.image", { pane: "wC:p2", id: tool.id, n: 0 }) as { data: string };
    assert.equal(c.data, png, "the image is found from the id");
  });

  test("an image is served in base64 chunks from the entry's own offset, through the same fence; nothing is kept in RAM", async () => {
    // A 1×1 PNG is 92 chars of base64; three of them in one Claude result line, one image in a user line.
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
    const file = join(projects, "shots.jsonl");
    const call = JSON.stringify({ type: "assistant", parentUuid: null, sessionId: "s", timestamp: "2026-12-13T06:00:00Z", message: { role: "assistant", content: [{ type: "tool_use", id: "r1", name: "Read", input: { file_path: "/r/a.png" } }] } });
    const result = JSON.stringify({ type: "user", parentUuid: null, sessionId: "s", timestamp: "2026-12-13T06:00:01Z", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "r1", content: [{ type: "image", source: { type: "base64", media_type: "image/png", data: png } }, { type: "image", source: { type: "base64", media_type: "image/png", data: png } }], is_error: false }] } });
    const user = JSON.stringify({ type: "user", parentUuid: null, sessionId: "s", timestamp: "2026-12-13T06:00:02Z", message: { role: "user", content: [{ type: "text", text: "ảnh đây" }, { type: "image", source: { type: "base64", media_type: "image/png", data: png } }] } });
    writeFileSync(file, call + "\n" + result + "\n" + user + "\n");
    const t = createTranscript({ listAgents: agents([row("wC:p1", file, "claude")]), roots });
    const r = await t.call("transcript.read", { pane: "wC:p1" }) as { entries: TranscriptEntry[] };
    const [read, attached] = r.entries;
    assert.equal(read!.kind, "tool");
    assert.equal(read!.kind === "tool" && read!.imageCount, 2);
    assert.equal(attached!.kind, "user");
    assert.equal(attached!.kind === "user" && attached!.imageCount, 1);
    assert.equal(read!.id, "t:0", "the first line of the file is at offset 0");
    assert.ok(attached!.id.startsWith("u:") && Number(attached!.id.slice(2)) > Buffer.byteLength(call) + Buffer.byteLength(result), "ids are byte offsets in the file");
    // The whole list carried no image bytes.
    assert.equal(JSON.stringify(r).includes(png), false);
    // Chunks: 20 chars at a time, then the rest; `next` walks, the last one says null.
    const c1 = await t.call("transcript.image", { pane: "wC:p1", id: read!.id, n: 1, offset: 0 }) as { data: string; next: number | null; size: number; mime: string };
    assert.deepEqual([c1.mime, c1.size, c1.next], ["image/png", png.length, 128 * 1024 < png.length ? 128 * 1024 : null]);
    assert.equal(c1.data, png, "a small image fits one chunk");
    const half = await t.call("transcript.image", { pane: "wC:p1", id: read!.id, n: 0, offset: 40 }) as { data: string; next: number | null; offset: number };
    assert.deepEqual([half.offset, half.data, half.next], [40, png.slice(40), null], "an offset in the middle gives the rest");
    const u = await t.call("transcript.image", { pane: "wC:p1", id: attached!.id, n: 0, offset: 0 }) as { data: string };
    assert.equal(u.data, png, "a user's image is read from the user line");
    // Not found / invalid: past the image, past the count, an unknown pane, an id past the file, a non-number.
    await assert.rejects(t.call("transcript.image", { pane: "wC:p1", id: read!.id, n: 2 }), code("image_not_found"));
    await assert.rejects(t.call("transcript.image", { pane: "wC:p9", id: read!.id, n: 0 }), code("transcript_unavailable"));
    await assert.rejects(t.call("transcript.image", { pane: "wC:p1", id: "t:99999999", n: 0 }), code("image_not_found"));
    await assert.rejects(t.call("transcript.image", { pane: "wC:p1", id: read!.id, n: 0, offset: "0" }), code("invalid_params"));
    await assert.rejects(t.call("transcript.image", { pane: "wC:p1", id: read!.id, n: 99 }), code("invalid_params"));
    // The fence holds for images too: a forged session outside the roots is refused before any byte is read.
    const evil = createTranscript({ listAgents: agents([row("wX:p1", outside)]), roots });
    await assert.rejects(evil.call("transcript.image", { pane: "wX:p1", id: "u:0", n: 0 }), code("transcript_forbidden"));
    // An offset at the very end is an empty last chunk (the client stops on `next: null`), never a crash.
    const past = await t.call("transcript.image", { pane: "wC:p1", id: read!.id, n: 0, offset: png.length }) as { data: string; next: null };
    assert.deepEqual([past.data, past.next], ["", null]);
  });

  test("a reply over the frame budget drops its OLDEST entries until it fits, and says so", () => {
    const big = (i: number): TranscriptEntry => ({ kind: "assistant", id: `a:${i}`, text: "x".repeat(10_000), at: null });
    const entries = Array.from({ length: 40 }, (_, i) => big(i)); // 400 KB
    const fit = fitReply(entries, 200 * 1024);
    assert.equal(fit.truncated, true);
    assert.ok(Buffer.byteLength(JSON.stringify(fit.entries)) <= 200 * 1024, "fits the budget");
    assert.equal(fit.entries.at(-1)!.id, "a:39", "the newest stay");
    assert.ok(fit.entries.length >= 20 && fit.entries.length < 40, `kept ${fit.entries.length}`);
    assert.deepEqual(fitReply(entries.slice(0, 3), 200 * 1024), { entries: entries.slice(0, 3), truncated: false }, "a small list is left whole");
    // One entry alone over the budget is still returned (it is clipped at the parser, never dropped).
    assert.deepEqual(fitReply([big(0)], 100), { entries: [big(0)], truncated: false });
  });

  test("a half-written last line is dropped, not drawn as garbage", async () => {
    const partial = join(sessions, "partial.jsonl");
    writeFileSync(partial, [
      JSON.stringify({ type: "message", message: { role: "user", content: [{ type: "text", text: "done" }] } }),
      '{"type":"message","message":{"role":"assistant","content":[{"type":"te',
    ].join("\n"));
    const t = createTranscript({ listAgents: agents([row("wR:p1", partial)]), roots });
    const r = await t.call("transcript.read", { pane: "wR:p1" }) as { entries: { text: string }[] };
    assert.deepEqual(r.entries.map((e) => e.text), ["done"]);
  });
});

describe("transcript.read { before } (learn-06): earlier pages, nextBefore, the file fallback for entry", () => {
  const line = (role: "user" | "assistant", text: string, t = "2026-12-13T06:00:00Z") =>
    JSON.stringify({ type: "message", timestamp: t, message: { role, content: [{ type: "text", text }] } });
  const textOf = (entry: TranscriptEntry): string => ("text" in entry ? entry.text : "");
  const offset = (entry: TranscriptEntry): number => Number(entry.id.slice(2));
  const frameLegs = (result: unknown): number => Math.max(
    Buffer.byteLength(encode({ t: "frame", device: "device-0123456789abcdef0123456789", payload: { ok: true, result } })),
    Buffer.byteLength(encode({ t: "frame", payload: { ok: true, result }, seq: Number.MAX_SAFE_INTEGER })),
  );

  test("the call: `before` is optional and must be an entry id; tail and before go together", () => {
    assert.deepEqual(parseTranscriptCall("transcript.read", { pane: "w1:p1" }), { method: "transcript.read", pane: "w1:p1", tail: 400 });
    assert.deepEqual(parseTranscriptCall("transcript.read", { pane: "w1:p1", tail: 50, before: "u:120" }), { method: "transcript.read", pane: "w1:p1", tail: 50, before: "u:120" });
    for (const bad of ["", "x:1", "t:", "120", 120, null, "../t:1"]) {
      assert.throws(() => parseTranscriptCall("transcript.read", { pane: "w1:p1", before: bad }), /before must be an entry id/, String(bad));
    }
  });

  test("a 600-entry session: the tail says where to ask, each earlier page sits strictly above the id asked, the walk ends at null with every entry seen once", async () => {
    const file = join(sessions, "long.jsonl");
    const lines: string[] = [];
    for (let i = 0; i < 300; i++) {
      lines.push(line("user", `câu hỏi ${i}`));
      lines.push(line("assistant", `trả lời ${i} nhiều chữ UTF-8: đoạn văn có dấu tiếng Việt`));
    }
    writeFileSync(file, lines.join("\n") + "\n");
    const t = createTranscript({ listAgents: agents([row("w1:p9", file)]), roots });
    const read = (params: Record<string, unknown>) => t.call("transcript.read", { pane: "w1:p9", ...params }) as Promise<TranscriptResult>;

    const tail = await read({ tail: 50 });
    assert.equal(tail.entries.length, 50);
    assert.equal(textOf(tail.entries.at(-1)!), "trả lời 299 nhiều chữ UTF-8: đoạn văn có dấu tiếng Việt");
    assert.equal(tail.truncated, true);
    assert.equal(tail.nextBefore, tail.entries[0].id, "nextBefore is the first kept entry's id");

    const seen = new Set(tail.entries.map((entry) => entry.id));
    // The walk as a list of cursors: each page's `nextBefore` is the next ask; `null` ends it.
    const cursors: (string | null)[] = [tail.nextBefore ?? null];
    let pages = 1;
    while (cursors.at(-1) !== null) {
      const cursor = cursors.at(-1)!;
      const page = await read({ tail: 50, before: cursor });
      pages += 1;
      assert.ok(page.entries.length > 0 && page.entries.length <= 50, `page ${pages}: ${page.entries.length} entries`);
      assert.ok(offset(page.entries.at(-1)!) < Number(cursor.slice(2)), "the page ends strictly above the id asked");
      for (let i = 1; i < page.entries.length; i++) assert.ok(offset(page.entries[i]) > offset(page.entries[i - 1]), "oldest first");
      if (page.nextBefore !== null) assert.equal(page.nextBefore, page.entries[0].id, "nextBefore walks down one page at a time");
      for (const entry of page.entries) {
        assert.equal(seen.has(entry.id), false, `entry ${entry.id} returned twice`);
        seen.add(entry.id);
      }
      cursors.push(page.nextBefore ?? null);
      assert.ok(pages < 20, "the walk terminates");
    }
    assert.equal(pages, 12, "600 entries, 50 a page");
    assert.equal(seen.size, 600, "every entry once");
    const first = await read({ tail: 50, before: tail.nextBefore! });
    assert.equal(first.truncated, true, "more lies above the first earlier page");
  });

  test("a page over the byte budget is cut at an entry boundary, fits the frame on every leg, and its nextBefore returns the dropped entries with no gap", async () => {
    const file = join(sessions, "wide.jsonl");
    const lines: string[] = [];
    for (let i = 0; i < 60; i++) lines.push(line("assistant", `mục ${i} ` + "x".repeat(9_000) + ' " \\ \n'));
    writeFileSync(file, lines.join("\n") + "\n");
    const t = createTranscript({ listAgents: agents([row("w1:p8", file)]), roots });
    const read = (params: Record<string, unknown>) => t.call("transcript.read", { pane: "w1:p8", ...params }) as Promise<TranscriptResult>;
    const page = await read({ tail: 60, before: "a:" + Buffer.byteLength(lines.slice(0, 60).join("\n") + "\n") });
    assert.equal(page.truncated, true);
    assert.ok(page.entries.length < 60, `cut: kept ${page.entries.length}`);
    assert.ok(Buffer.byteLength(JSON.stringify(page)) <= MAX_TRANSCRIPT_REPLY_BYTES, "the reply fits the JSON budget");
    assert.ok(frameLegs(page) <= MAX_FRAME_BYTES, `frame ${frameLegs(page)} ≤ ${MAX_FRAME_BYTES}`);
    assert.equal(page.nextBefore, page.entries[0].id);
    const dropped = await read({ tail: 60, before: page.nextBefore! });
    assert.ok(dropped.entries.length >= 1, "the entries the budget dropped come back");
    const ids = new Set([...dropped.entries, ...page.entries].map((entry) => entry.id));
    assert.equal(ids.size, dropped.entries.length + page.entries.length, "no overlap, no gap");
  });

  test("a `before` past the end answers an empty page with null; the id is never a path", async () => {
    const file = join(sessions, "long.jsonl");
    const t = createTranscript({ listAgents: agents([row("w1:p7", file)]), roots });
    const late = await t.call("transcript.read", { pane: "w1:p7", tail: 50, before: "u:999999999" }) as TranscriptResult;
    assert.deepEqual(late.entries, []);
    assert.equal(late.nextBefore, null);
    assert.equal(late.truncated, false, "nothing is above an id past the end: no second ask");
    await assert.rejects(t.call("transcript.read", { pane: "w1:p7", before: "/etc/passwd" }), code("invalid_params"));
  });

  test("the body of a tool call from an earlier page still opens after the tail was read again (the file fallback), with ids that are byte offsets", async () => {
    const file = join(sessions, "tools.jsonl");
    const viet = "dòng có dấu tiếng Việt trước cửa sổ — kích thước byte khác số ký tự";
    writeFileSync(file, [
      JSON.stringify({ type: "message", timestamp: "2026-12-13T06:00:00Z", message: { role: "assistant", content: [{ type: "toolCall", id: "c1", name: "bash", arguments: { command: "npm test" } }] } }),
      JSON.stringify({ type: "message", timestamp: "2026-12-13T06:00:02Z", message: { role: "toolResult", toolCallId: "c1", content: [{ type: "text", text: viet }], isError: false, durationMs: 2000 } }),
      ...Array.from({ length: 60 }, (_, i) => line(i % 2 ? "assistant" : "user", `filler ${i} ${viet}`)),
    ].join("\n") + "\n");
    let clock = 1_000_000;
    const t = createTranscript({ listAgents: agents([row("w1:p6", file)]), roots, now: () => clock });
    const first = await t.call("transcript.read", { pane: "w1:p6", tail: 400 }) as TranscriptResult;
    const tool = first.entries[0];
    assert.equal(tool.kind, "tool");
    assert.equal(tool.id, "t:0", "the first entry starts at byte 0");
    // Another page is read for the same pane: the cache now holds that page, not the one with the tool.
    const tail = await t.call("transcript.read", { pane: "w1:p6", tail: 5 }) as TranscriptResult;
    assert.ok(tail.entries.length > 0);
    const body = await t.call("transcript.entry", { pane: "w1:p6", id: tool.id }) as { id: string; output: string };
    assert.equal(body.id, "t:0");
    assert.equal(body.output, viet);
    clock += 61_000;
    const stale = await t.call("transcript.entry", { pane: "w1:p6", id: tool.id }) as { output: string };
    assert.equal(stale.output, viet, "and after the cache expired");
  });
});
