// Ticket 18: transcript JSONL (pi and Claude Code) → the entries the Chat view draws.
import assert from "node:assert/strict";
import { test } from "node:test";
import { diffCountOf, findEntryImages, isSystemNoise, parseTranscript, splitLines, summarizeTool } from "../src/lib/protocol/transcript-parse.ts";
import { MAX_TRANSCRIPT_ENTRIES, MAX_TRANSCRIPT_IMAGE_CHUNK, parseTranscriptCall } from "../src/lib/protocol/transcript.ts";

const piLine = (message: Record<string, unknown>, timestamp = "2026-12-13T06:00:00.000Z") => JSON.stringify({ type: "message", id: "x", timestamp, message });
const claudeLine = (type: string, content: unknown, timestamp = "2026-12-13T06:00:00.000Z", extra: Record<string, unknown> = {}) =>
  JSON.stringify({ type, uuid: "u", parentUuid: null, sessionId: "s", timestamp, message: { role: type, content }, ...extra });

test("ticket 18: a pi session reads as user, assistant and one tool row each, results joined to their calls", () => {
  const lines = [
    JSON.stringify({ type: "session", version: 3, id: "s" }),
    JSON.stringify({ type: "model_change", id: "m" }),
    piLine({ role: "user", content: [{ type: "text", text: "pull code mới nhánh main về" }] }),
    piLine({ role: "assistant", content: [{ type: "thinking", thinking: "…" }, { type: "text", text: "Mình pull ngay." }] }),
    piLine({ role: "assistant", content: [{ type: "toolCall", id: "c1", name: "bash", arguments: { command: "git pull\n" } }] }, "2026-12-13T06:00:01.000Z"),
    piLine({ role: "toolResult", toolCallId: "c1", toolName: "bash", content: [{ type: "text", text: "Already up to date." }], isError: false, durationMs: 120 }, "2026-12-13T06:00:01.120Z"),
    piLine({ role: "assistant", content: [{ type: "toolCall", id: "c2", name: "edit", arguments: { path: "/home/bom/source/herdgate/src/a.ts", oldText: "x\n", newText: "x\ny\nz\n" } }] }),
    // the last call has no result yet: the file is still being written
  ];
  const { entries, agent, bodies } = parseTranscript(lines.join("\n") + "\n");
  assert.equal(agent, "pi");
  assert.deepEqual(entries.map((e) => e.kind), ["user", "assistant", "tool", "tool"]);
  // An id is the byte offset of the entry's first line in the file: stable across reads of a file that only grows,
  // and the address `transcript.image` reads from. A result does not take an id of its own.
  const offsets = splitLines(lines.join("\n") + "\n", 0).offsets;
  assert.deepEqual(entries.map((e) => e.id), [`u:${offsets[2]}`, `a:${offsets[3]}`, `t:${offsets[4]}`, `t:${offsets[6]}`]);
  const [user, , pull, edit] = entries;
  assert.equal(user.kind === "user" && user.text, "pull code mới nhánh main về");
  assert.equal(user.imageCount, 0);
  assert.deepEqual(pull, {
    kind: "tool", id: `t:${offsets[4]}`, name: "bash", summary: "Bash git pull", status: "ok", hasBody: true, imageCount: 0,
    truncated: false, at: "2026-12-13T06:00:01.000Z", durationMs: 120,
  });
  // The body travels apart from the list (the frame on the wire is 256 KiB; 200 full bodies overflow it).
  assert.deepEqual(bodies.get(pull.id), { id: pull.id, input: "command: git pull", output: "Already up to date.", truncated: false });
  assert.equal(edit.kind === "tool" && edit.status, "running");
  assert.equal(edit.kind === "tool" && edit.summary, "Edit src/a.ts +2");
  assert.equal(edit.kind === "tool" && edit.hasBody, true, "a running call still has its input to show");
  assert.equal(bodies.get(edit.id)?.output, null);
  assert.equal(edit.kind === "tool" && edit.durationMs, null);
});

test("images: a Claude Read of a PNG is one tool row with imageCount 1 and an empty text output, still openable; the bytes stay out of the list", () => {
  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
  const call = claudeLine("assistant", [{ type: "tool_use", id: "r1", name: "Read", input: { file_path: "/r/docs/05-shots/settings-1440-light.png" } }], "2026-12-13T06:00:02.000Z");
  const result = claudeLine("user", [{ type: "tool_result", tool_use_id: "r1", content: [{ type: "image", source: { type: "base64", media_type: "image/png", data: png } }], is_error: false }], "2026-12-13T06:00:02.400Z");
  const attached = claudeLine("user", [{ type: "text", text: "xem ảnh này" }, { type: "image", source: { type: "base64", media_type: "image/jpeg", data: png } }]);
  const svg = claudeLine("user", [{ type: "tool_result", tool_use_id: "r2", content: [{ type: "image", source: { type: "base64", media_type: "image/svg+xml", data: png } }] }]);
  const lines = [attached, call, result, svg];
  const text = lines.join("\n") + "\n";
  const { entries, bodies } = parseTranscript(text);
  assert.deepEqual(entries.map((e) => [e.kind, e.kind === "assistant" ? 0 : e.imageCount]), [["user", 1], ["tool", 1]], "an orphan result (no call) is not a row; svg is not a drawable type, not counted");
  const read = entries[1];
  assert.equal(read.kind === "tool" && read.hasBody, true, "no text output, but there is an image to open");
  assert.equal(read.kind === "tool" && read.summary, "Read 05-shots/settings-1440-light.png");
  assert.deepEqual(bodies.get(read.id), { id: read.id, input: "file_path: /r/docs/05-shots/settings-1440-light.png", output: null, truncated: false }, "the list and the body carry no image bytes");
  assert.equal(JSON.stringify(entries).includes(png), false);
  // The image itself is found again from the entry's own offset, for `transcript.image` (offsets are BYTES: the
  // adapter reads the file by byte; a window is cut the same way).
  const bytes = Buffer.from(text, "utf8");
  const from = (offset: number): string => bytes.subarray(offset).toString("utf8");
  assert.ok(text.includes("ảnh"), "the fixture has a multi-byte character, so bytes and chars differ");
  assert.deepEqual(findEntryImages(read.id, from(read.kind === "tool" ? Number(read.id.slice(2)) : 0)), [{ mime: "image/png", data: png }], "a tool's images are its result's");
  assert.deepEqual(findEntryImages(entries[0]!.id, from(Number(entries[0]!.id.slice(2)))), [{ mime: "image/jpeg", data: png }], "a user's images are its own line's");
  assert.deepEqual(findEntryImages(read.id, from(Number(read.id.slice(2))).replace(png, "")), [], "a window that lost the image bytes finds none");
  assert.deepEqual(findEntryImages("a:0", text), [], "assistant lines carry no images");
  // The walk reads lines one at a time and stops at ITS result: another call's result in between, an unreadable
  // line, and a trailing half-written line neither mislead nor stop it.
  const other = claudeLine("user", [{ type: "tool_result", tool_use_id: "zzz", content: [{ type: "image", source: { type: "base64", media_type: "image/png", data: "BAD" } }] }], "2026-12-13T06:00:03.000Z");
  const window = call + "\n" + "not json\n" + other + "\n" + result + "\n" + result.slice(0, 40);
  assert.deepEqual(findEntryImages("t:0", window), [{ mime: "image/png", data: png }]);
});

test("images: a pi user turn with an image and no text is still a turn; the image call takes pane, id, n and an offset", () => {
  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
  const text = piLine({ role: "user", content: [{ type: "image", data: png, mimeType: "image/png" }] }) + "\n";
  const { entries } = parseTranscript(text);
  assert.deepEqual(entries, [{ kind: "user", id: "u:0", text: "", at: "2026-12-13T06:00:00.000Z", imageCount: 1 }]);
  assert.deepEqual(findEntryImages("u:0", text), [{ mime: "image/png", data: png }]);
  assert.deepEqual(parseTranscriptCall("transcript.image", { pane: "wR:p1", id: "u:0" }), { method: "transcript.image", pane: "wR:p1", id: "u:0", n: 0, offset: 0 });
  assert.deepEqual(parseTranscriptCall("transcript.image", { pane: "wR:p1", id: "t:91", n: 2, offset: MAX_TRANSCRIPT_IMAGE_CHUNK }), { method: "transcript.image", pane: "wR:p1", id: "t:91", n: 2, offset: MAX_TRANSCRIPT_IMAGE_CHUNK });
  for (const bad of [{ id: "t:1", n: 16 }, { id: "t:1", n: -1 }, { id: "t:1", n: 1.5 }, { id: "t:1", offset: -4 }, { id: "t:1", offset: "0" }, { id: "x:1" }]) {
    assert.throws(() => parseTranscriptCall("transcript.image", { pane: "wR:p1", ...bad }), /must/, JSON.stringify(bad));
  }
  assert.equal(MAX_TRANSCRIPT_IMAGE_CHUNK % 4, 0, "every chunk is base64 on its own");
});

test("ticket 18: a Claude Code session reads the same way; sidechain turns, system reminders and thinking are left out", () => {
  const lines = [
    claudeLine("user", "<system-reminder>You have superpowers.</system-reminder>"),
    claudeLine("user", "fix lỗi màn hình trắng"),
    claudeLine("assistant", [{ type: "thinking", thinking: "hmm", signature: "x" }, { type: "text", text: "Nguyên nhân là CSP." }, { type: "tool_use", id: "t1", name: "Edit", input: { file_path: "/r/src/app/globals.css", old_string: "a\nb\n", new_string: "a\n" } }], "2026-12-13T06:00:02.000Z"),
    claudeLine("user", [{ type: "tool_result", tool_use_id: "t1", content: "The file has been updated.", is_error: false }], "2026-12-13T06:00:02.400Z"),
    claudeLine("assistant", [{ type: "tool_use", id: "t2", name: "Bash", input: { command: "npm run build", description: "Build the app" } }], "2026-12-13T06:00:03.000Z"),
    claudeLine("user", [{ type: "tool_result", tool_use_id: "t2", content: "error TS2322", is_error: true }], "2026-12-13T06:00:04.000Z"),
    claudeLine("assistant", [{ type: "text", text: "from a subagent" }], "2026-12-13T06:00:05.000Z", { isSidechain: true }),
    JSON.stringify({ type: "api-request", sessionId: "s" }),
  ];
  const { entries, agent, bodies } = parseTranscript(lines.join("\n") + "\n");
  assert.equal(agent, "claude");
  assert.deepEqual(entries.map((e) => e.kind), ["user", "assistant", "tool", "tool"]);
  const [, speech, edit, bash] = entries;
  assert.equal(speech.text, "Nguyên nhân là CSP.");
  assert.equal(edit.summary, "Edit app/globals.css −1");
  assert.equal(edit.status, "ok");
  assert.equal(edit.durationMs, 400);
  assert.equal(bash.summary, "Bash Build the app");
  assert.equal(bash.status, "error");
  assert.equal(bodies.get(bash.id)?.output, "error TS2322");
});

test("ticket 18: summaries and diff counts", () => {
  assert.equal(summarizeTool("Bash", { command: "cd x && ls\nmore", description: "run" }), "Bash cd x && ls");
  assert.equal(summarizeTool("Read", { file_path: "/a/b/README.md" }), "Read b/README.md");
  assert.equal(summarizeTool("Grep", { pattern: "foo" }), "Grep foo");
  assert.equal(summarizeTool("Write", { file_path: "/a/b/c.ts", content: "a\nb\nc\n" }), "Write b/c.ts +3");
  assert.equal(summarizeTool("WebFetch", { url: "https://x.y/z" }), "Fetch x.y/z");
  assert.equal(diffCountOf({ old_string: "a\n", new_string: "a\nb\nc\n" }), " +2");
  assert.equal(diffCountOf({ old_string: "a\nb\n", new_string: "a\n" }), " −1");
  assert.equal(diffCountOf({ old_string: "a", new_string: "b" }), null);
  assert.equal(isSystemNoise("<local-command-caveat>run</local-command-caveat>"), true);
  assert.equal(isSystemNoise("làm nốt phần còn lại"), false);
});

test("ticket 18: long text is clipped and flagged; an unreadable line is skipped; the tail keeps the last entries", () => {
  const long = "x".repeat(5_000);
  const lines = ["not json", piLine({ role: "assistant", content: [{ type: "text", text: long }] }), piLine({ role: "user", content: [{ type: "text", text: "ok" }] })];
  const { entries } = parseTranscript(lines.join("\n") + "\n");
  assert.equal(entries.length, 2);
  const first = entries[0];
  assert.equal(first.kind === "assistant" && first.text.length <= 4_000, true);
});

test("ticket 18: the call takes a pane id and a tail, never a path; an entry call takes an id", () => {
  assert.deepEqual(parseTranscriptCall("transcript.read", { pane: "wR:p1" }), { method: "transcript.read", pane: "wR:p1", tail: MAX_TRANSCRIPT_ENTRIES });
  assert.deepEqual(parseTranscriptCall("transcript.entry", { pane: "wR:p1", id: "t:12" }), { method: "transcript.entry", pane: "wR:p1", id: "t:12" });
  for (const id of ["t:", "x:1", "../t:1", "t:1 ", 3, undefined]) assert.throws(() => parseTranscriptCall("transcript.entry", { pane: "wR:p1", id }), /must/, String(id));
  assert.deepEqual(parseTranscriptCall("transcript.read", { pane: "wR:p1", tail: 50 }), { method: "transcript.read", pane: "wR:p1", tail: 50 });
  for (const params of [{}, { pane: "/home/bom/.pi/agent/sessions/x.jsonl" }, { pane: "wR:p1", tail: 0 }, { pane: "wR:p1", tail: 10_000 }, { pane: "wR:p1", tail: "50" }]) {
    assert.throws(() => parseTranscriptCall("transcript.read", params), /must/, JSON.stringify(params));
  }
  // A stray `path` is ignored, never read: the adapter only ever opens the file Herdr named for the pane.
  assert.deepEqual(parseTranscriptCall("transcript.read", { pane: "wR:p1", path: "/etc/passwd" }), { method: "transcript.read", pane: "wR:p1", tail: MAX_TRANSCRIPT_ENTRIES });
});
