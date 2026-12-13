// Ticket 18: the adapter reads the session file of the one pane asked for, and nothing else.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { createTranscript, fitReply, sessionFilesOf } from "../adapter/transcript.ts";
import type { TranscriptEntry } from "../src/lib/protocol/transcript.ts";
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

  test("a tool's body is fetched apart by id, only for a pane just read; an unknown id is not found", async () => {
    const file = join(sessions, "body.jsonl");
    writeFileSync(file, [
      JSON.stringify({ type: "message", timestamp: "2026-12-13T06:00:00Z", message: { role: "assistant", content: [{ type: "toolCall", id: "c1", name: "bash", arguments: { command: "npm test" } }] } }),
      JSON.stringify({ type: "message", timestamp: "2026-12-13T06:00:02Z", message: { role: "toolResult", toolCallId: "c1", content: [{ type: "text", text: "1429 tests" }], isError: false, durationMs: 2000 } }),
    ].join("\n") + "\n");
    const t = createTranscript({ listAgents: agents([row("wR:p1", file)]), roots });
    const r = await t.call("transcript.read", { pane: "wR:p1" }) as { entries: TranscriptEntry[] };
    const tool = r.entries[0];
    assert.equal(tool.kind, "tool");
    assert.equal(tool.kind === "tool" && tool.hasBody, true);
    assert.equal("input" in tool, false, "the list carries no body: the frame on the wire is 256 KiB");
    const body = await t.call("transcript.entry", { pane: "wR:p1", id: tool.id }) as { input: string; output: string };
    assert.deepEqual(body, { id: tool.id, input: "command: npm test", output: "1429 tests", truncated: false });
    await assert.rejects(t.call("transcript.entry", { pane: "wR:p1", id: "t:999999" }), code("entry_not_found"));
    await assert.rejects(t.call("transcript.entry", { pane: "wR:p9", id: tool.id }), code("entry_not_found"), "another pane was never read");
    await assert.rejects(t.call("transcript.entry", { pane: "wR:p1", id: "/etc/passwd" }), code("invalid_params"));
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
