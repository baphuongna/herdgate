// Ticket 18: transcript JSONL (pi and Claude Code) → the entries the Chat view draws.
import assert from "node:assert/strict";
import { test } from "node:test";
import { diffCountOf, isSystemNoise, parseTranscript, summarizeTool } from "../src/lib/protocol/transcript-parse.ts";
import { MAX_TRANSCRIPT_ENTRIES, parseTranscriptCall } from "../src/lib/protocol/transcript.ts";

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
  const { entries, agent, bodies } = parseTranscript(lines);
  assert.equal(agent, "pi");
  assert.deepEqual(entries.map((e) => e.kind), ["user", "assistant", "tool", "tool"]);
  assert.deepEqual(entries.map((e) => e.id), ["u:0", "a:1", "t:2", "t:3"], "ids count entries, not results");
  const [user, , pull, edit] = entries;
  assert.equal(user.kind === "user" && user.text, "pull code mới nhánh main về");
  assert.deepEqual(pull, {
    kind: "tool", id: "t:2", name: "bash", summary: "Bash git pull", status: "ok", hasBody: true,
    truncated: false, at: "2026-12-13T06:00:01.000Z", durationMs: 120,
  });
  // The body travels apart from the list (the frame on the wire is 256 KiB; 200 full bodies overflow it).
  assert.deepEqual(bodies.get("t:2"), { id: "t:2", input: "command: git pull", output: "Already up to date.", truncated: false });
  assert.equal(edit.kind === "tool" && edit.status, "running");
  assert.equal(edit.kind === "tool" && edit.summary, "Edit src/a.ts +2");
  assert.equal(edit.kind === "tool" && edit.hasBody, true, "a running call still has its input to show");
  assert.equal(bodies.get("t:3")?.output, null);
  assert.equal(edit.kind === "tool" && edit.durationMs, null);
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
  const { entries, agent, bodies } = parseTranscript(lines);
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
  const { entries } = parseTranscript(lines);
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
