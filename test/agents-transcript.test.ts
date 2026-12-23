// The file proof behind every worker result (plugin/agents/server/transcript.mjs), on Pi JSONL v3 fixtures
// only: a turn is read backwards from the proof in chunks, so screenshots between the prompt and the reply
// no longer end the turn as unverified, while the lineage, the prompt match and the torn-write rules hold.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, truncateSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { pathToFileURL } from "node:url";
import { beforePrompt, classifyError, outcome, resetAt, sessionDir, sessionModel, transcriptEvents, type Progress } from "../plugin/agents/server/transcript.mjs";

const PROMPT = "Read only: do not modify files, run commands that mutate state, or delegate to another agent. Answer in this session.\n\nWhat is 2+2?";
const MiB = 1024 * 1024;
const jsonl = (rows: object[]) => rows.map(row => JSON.stringify(row)).join("\n") + "\n";
// A base64 PNG-looking payload of roughly `bytes` characters inside a tool result.
const image = (bytes: number) => "iVBORw0KGgoAAAANSUhEUg" + "A".repeat(bytes);

function session(t: TestContext) {
  const state = mkdtempSync(join(tmpdir(), "hg-agents-proof-"));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  return {
    state,
    /** A fresh saved conversation with its header, and the proof taken before anything was appended. */
    open(prompt = PROMPT) {
      const id = randomUUID();
      const file = join(sessionDir(state, id), `2026-01-01T00-00-00_${id}.jsonl`);
      mkdirSync(sessionDir(state, id), { recursive: true });
      writeFileSync(file, JSON.stringify({ type: "session", version: 3, id }) + "\n");
      const proof = beforePrompt(state, id, prompt);
      assert.ok(proof, "the proof of an empty conversation is captured");
      assert.equal(proof.leaf, null);
      return { id, file, proof };
    },
  };
}

// Entries of one branch, each the child of the one before it.
function chain(rows: object[], firstParent: string | null = null): object[] {
  let parent = firstParent;
  return rows.map(row => { const entry = { ...row, parentId: parent }; parent = (row as { id: string }).id; return entry; });
}
const user = (id: string, text = PROMPT) => ({ type: "message", id, message: { role: "user", content: text } });
const assistant = (id: string, text: string, extra: object[] = [], parentId: string | null = null) => ({ type: "message", id, parentId, message: { role: "assistant", stopReason: "stop", content: [...(text ? [{ type: "text", text }] : []), ...extra] } });
const call = (id: string, callId: string, name = "read") => ({ type: "toolCall", id: callId, name, arguments: { path: "/tmp/shot.png" } });
const toolResult = (id: string, callId: string, parts: object[]) => ({ type: "message", id, message: { role: "toolResult", toolCallId: callId, content: parts, isError: false } });
const imageResult = (id: string, callId: string, bytes: number) => toolResult(id, callId, [{ type: "text", text: "[image]" }, { type: "image", mimeType: "image/png", data: image(bytes) }]);

test("a screenshot between the prompt and the reply is read through, and the proof before a new prompt names an image entry as the leaf", t => {
  const s = session(t);
  const { id, file, proof } = s.open();
  // 3.1 MiB of base64 in one tool result: more than the 2 MiB the proof used to keep in memory.
  const rows = chain([user("u-p"), assistant("a-call", "", [call("c1", "c1")]), imageResult("t-img", "c1", 3_100_000), assistant("a-p", "4")]);
  appendFileSync(file, jsonl(rows));
  assert.deepEqual(outcome(s.state, id, proof), { kind: "reply", text: "4" });
  // The conversation now ends on a multi-MiB entry: the next proof must still find its identity.
  const next = beforePrompt(s.state, id, "next prompt");
  assert.ok(next, "the proof is captured when the last entry is an image");
  assert.equal(next.leaf, "a-p");
  const afterImage = chain([user("u-q", "next prompt"), assistant("a-q", "second")], "a-p");
  appendFileSync(file, jsonl(afterImage));
  assert.deepEqual(outcome(s.state, id, next), { kind: "reply", text: "second" });
  // A prompt sent while an image result is the last entry: the leaf is that entry's id.
  const third = beforePrompt(s.state, id, "third");
  assert.ok(third);
  assert.equal(third.leaf, "a-q", "a proof taken right after an answer names that answer as the leaf");
  appendFileSync(file, jsonl(chain([user("u-r", "third"), assistant("a-call2", "", [call("c2", "c2")]), imageResult("t-img2", "c2", 3_100_000), assistant("a-r", "third answer")], "a-q")));
  assert.deepEqual(outcome(s.state, id, third), { kind: "reply", text: "third answer" });
});

test("a 40 MiB turn with fourteen screenshots is verified inside the time cap, and the scan and time caps refuse instead of guessing", t => {
  const s = session(t);
  const { id, file, proof } = s.open();
  const images = Array.from({ length: 14 }, (_, n) => imageResult(`t-${n}`, `c${n}`, 3_100_000));
  const rows = chain([user("u-p"), ...images.flatMap((_, n) => [assistant(`a-call-${n}`, "", [call(`c${n}`, `c${n}`)]), images[n]]), assistant("a-p", "FINDINGS (answered)\n14 screenshots compared")]);
  appendFileSync(file, jsonl(rows));
  assert.ok(statSync(file).size > 40 * MiB, `fixture is ${statSync(file).size} bytes`);
  const progress: Partial<Progress> = {};
  const started = performance.now();
  const result = outcome(s.state, id, proof, progress);
  const elapsed = performance.now() - started;
  assert.deepEqual(result, { kind: "reply", text: "FINDINGS (answered)\n14 screenshots compared" });
  assert.ok(elapsed < 2_000, `read in ${Math.round(elapsed)} ms`);
  assert.deepEqual(progress, {}, "a verified reply exposes no progress view");
  console.log(`40 MiB turn (14 images, ${Math.round(statSync(file).size / MiB)} MiB): verified in ${Math.round(elapsed)} ms`);
  // The caps are limits of the proof, not of the answer: beyond them the turn is unverified, never a guess.
  assert.deepEqual(outcome(s.state, id, proof, {}, { maxScan: 4 * MiB }), { kind: "unverified_reply", reason: "scan_limit" });
  const racing = outcome(s.state, id, proof, {}, { maxMs: -1 });
  assert.deepEqual(racing, { kind: "unverified_reply", reason: "time_limit", transient: true }, "a slow read is re-read, not finalised");
});

test("a reply longer than the old 2 MiB window is read whole", t => {
  const s = session(t);
  const { id, file, proof } = s.open();
  const text = "x".repeat(2 * MiB + 1);
  appendFileSync(file, jsonl(chain([user("u-p"), assistant("a-p", text)])));
  assert.deepEqual(outcome(s.state, id, proof), { kind: "reply", text });
});

test("the branch rules hold: a fork, a duplicate id, an unknown entry type, an unmatched tool result and a different prompt are refused with a reason", t => {
  const s = session(t);
  const refused = (rows: object[], reason: string, prompt = PROMPT) => {
    const { id, file, proof } = s.open(prompt);
    appendFileSync(file, jsonl(rows));
    assert.deepEqual(outcome(s.state, id, proof), { kind: "unverified_reply", reason });
  };
  // A second branch from the prompt: the reply, then another entry that also claims the prompt as parent.
  refused([...chain([user("u-p"), assistant("a-p", "4")]), assistant("a-fork", "other answer")], "lineage");
  // The same entry id twice on the branch.
  refused(chain([user("u-p"), { ...assistant("a-p", "4"), type: "label", label: "x" }, assistant("a-p", "4")]), "lineage");
  // An entry type this plugin does not know how to place on the branch.
  refused(chain([user("u-p"), { type: "mystery", id: "m1" }, assistant("a-p", "4")]), "entry_type");
  // A tool result that answers no call made on this branch.
  refused(chain([user("u-p"), toolResult("t-orphan", "c-none", [{ type: "text", text: "x" }]), assistant("a-p", "4")]), "tool_result");
  // The user turn on the branch is not the prompt the parent sent.
  refused(chain([user("u-p", "What is 3+3?"), assistant("a-p", "6")]), "prompt");
  // Two user turns: the second one is a new request, not part of this one's answer.
  refused(chain([user("u-p"), assistant("a-p", "4"), user("u-again"), assistant("a-again", "6")]), "prompt");
});

test("a torn final append never promotes the complete prefix: the outcome stays open while the progress view names what is saved", t => {
  const s = session(t);
  const { id, file, proof } = s.open();
  const rows = chain([user("u-p"), assistant("a-call", "reading the screen", [call("c1", "c1")]), imageResult("t-img", "c1", 3_100_000)]);
  appendFileSync(file, jsonl(rows));
  const size = statSync(file).size;
  // Pi is still writing the answer: half a line, no newline.
  appendFileSync(file, JSON.stringify(assistant("a-p", "4")).slice(0, 40));
  const progress: Partial<Progress> = {};
  assert.equal(outcome(s.state, id, proof), null, "without a progress view there is nothing to report");
  assert.equal(outcome(s.state, id, proof, progress), null, "the prefix is not an outcome");
  assert.deepEqual(progress, { promptRecorded: true, assistantEntries: 1, toolCalls: 1, toolResults: 1, lastAssistantText: "reading the screen" });
  // The line completes: the same proof now reads the answer.
  truncateSync(file, size);
  appendFileSync(file, jsonl([assistant("a-p", "4", [], "t-img")]));
  assert.deepEqual(outcome(s.state, id, proof), { kind: "reply", text: "4" });
});

test("progress comes from the last assistant text, bounded, and the outcome kinds other than a reply are kept", t => {
  const s = session(t);
  const { id, file, proof } = s.open();
  appendFileSync(file, jsonl(chain([user("u-p"), assistant("a-1", "y".repeat(5_000), [call("c1", "c1")]), imageResult("t-1", "c1", 3_100_000)])));
  const progress: Partial<Progress> = {};
  assert.equal(outcome(s.state, id, proof, progress), null);
  assert.equal(progress.lastAssistantText?.length, 2_000, "the progress text is bounded");
  assert.deepEqual([progress.assistantEntries, progress.toolCalls, progress.toolResults], [1, 1, 1]);
  // stopReason kinds are mapped as before.
  const error = s.open();
  appendFileSync(error.file, jsonl(chain([user("u-p"), { type: "message", id: "a-e", message: { role: "assistant", stopReason: "error", errorMessage: "usage limit reached", content: [] } }])));
  const failed = outcome(s.state, error.id, error.proof);
  assert.equal(failed?.kind, "provider_error");
  assert.doesNotMatch(JSON.stringify(failed), /usage limit reached/, "the provider's words are not forwarded");
});

test("a conversation rewritten under the proof (different inode, or a changed edge) is refused, and no proof means unverified", t => {
  const s = session(t);
  const { id, file, proof } = s.open();
  appendFileSync(file, jsonl(chain([user("u-p"), assistant("a-p", "4")])));
  assert.deepEqual(outcome(s.state, id, { ...proof, edge: "0".repeat(64) }), { kind: "unverified_reply", reason: "edge" });
  assert.deepEqual(outcome(s.state, id, null), { kind: "unverified_reply" });
  assert.deepEqual(outcome(s.state, id, { ...proof, file: "other.jsonl" }), { kind: "unverified_reply", reason: "file" });
});

// ---- provider errors: classed, never quoted ----

test("a provider error is classed by code and phrase, with the reset time when the provider states one; its own words are never the message", () => {
  const at = Date.parse("2026-12-02T08:15:46.000Z");
  const cases: [string, string, string | undefined][] = [
    ["Rate limit reached (429): too many requests, retry later", "rate_limit", undefined],
    ["zai: {\"code\":\"1302\",\"message\":\"rate limit reached, please try later\"}", "rate_limit", undefined],
    ["Your organization has reached its usage limit. Please try again at 2026-12-02 13:20:00.", "usage_limit", "2026-12-02T13:20:00.000Z"],
    ["HTTP 429: usage limit reached for gpt-6.1-terra, resets in 90 minutes", "usage_limit", new Date(at + 90 * 60_000).toISOString()],
    ["zai: {\"code\":\"1308\",\"message\":\"insufficient balance\"}", "billing", undefined],
    ["insufficient_quota: You exceeded your current quota, please check your plan and billing details", "billing", undefined],
    ["401 Incorrect API key provided: sk-live-SHOULD-NOT-LEAK-0123456789", "auth", undefined],
    ["403 model not allowed for this key", "auth", undefined],
    // Seen on a real pane (Claude Code, an organisation's block): unclassified, it read "unknown: provider error".
    ["Your organization has disabled Claude subscription access for Claude Code · Use an Anthropic API key instead, or ask your admin to enable access", "auth", undefined],
    ["Not logged in · Please run /login", "auth", undefined],
    ["context length exceeded: 312000 tokens > 300000", "context_overflow", undefined],
    ["Request too large (image_too_large)", "context_overflow", undefined],
    ["upstream connect error 503", "unknown", undefined],
  ];
  for (const [text, name, resetAt] of cases) {
    const error = classifyError(text, at);
    assert.equal(error.class, name, text);
    assert.equal(error.resetAt, resetAt, `${text} → resetAt`);
    assert.ok(error.message.length <= 200);
    assert.doesNotMatch(error.message, /SHOULD-NOT-LEAK|sk-live|gpt-6\.1|312000|image_too_large/, "the provider's words stay out of the message");
    assert.match(error.message, new RegExp(`^${name}`));
  }
  assert.equal(classifyError("usage limit; try again in 2h30m", at).resetAt, new Date(at + 2.5 * 3_600_000).toISOString());
  assert.equal(classifyError("rate limit", at).message, "rate_limit: rate limited");
  assert.equal(resetAt("see https://example.invalid/reset for details", at), null);
});

test("an error outcome carries its class and the model the turn ran on, as Pi recorded them on the assistant row", t => {
  const s = session(t);
  const { id, file, proof } = s.open();
  const failing = { type: "message", id: "a-x", parentId: "u-p", timestamp: "2026-12-02T08:15:46.000Z",
    message: { role: "assistant", stopReason: "error", content: [], provider: "zai", model: "glm-5.4", thinkingLevel: "max", errorMessage: "zai: {\"code\":\"1302\",\"message\":\"rate limit reached\"}" } };
  appendFileSync(file, jsonl(chain([user("u-p"), failing])));
  const result = outcome(s.state, id, proof);
  assert.deepEqual(result, { kind: "provider_error", model: { model: "zai/glm-5.4", thinking: "max" },
    error: { class: "rate_limit", message: "rate_limit (1302): rate limited" } });
  // A reply on the same rows names the model too, so a request's report can say what answered.
  const next = beforePrompt(s.state, id, "again");
  appendFileSync(file, jsonl([{ type: "message", id: "u-q", parentId: "a-x", timestamp: "2026-12-02T08:16:00.000Z", message: { role: "user", content: "again" } },
    { type: "message", id: "a-q", parentId: "u-q", timestamp: "2026-12-02T08:16:05.000Z", message: { role: "assistant", stopReason: "stop", provider: "chiase", model: "deepseek-v4.1-flash", content: [{ type: "text", text: "ok" }] } }]));
  assert.deepEqual(outcome(s.state, id, next), { kind: "reply", text: "ok", model: { model: "chiase/deepseek-v4.1-flash" } });
});

// ---- the model a session runs on now ----

const modelChange = (id: string, parentId: string | null, at: string, provider: string, modelId: string) => ({ type: "model_change", id, parentId, timestamp: at, provider, modelId });
const thinkingChange = (id: string, parentId: string | null, at: string, thinkingLevel: string) => ({ type: "thinking_level_change", id, parentId, timestamp: at, thinkingLevel });
const ran = (id: string, parentId: string | null, at: string, provider: string, model: string, thinkingLevel: string) =>
  ({ type: "message", id, parentId, timestamp: at, message: { role: "assistant", stopReason: "stop", provider, model, thinkingLevel, content: [{ type: "text", text: "done" }] } });

test("the session's model is read backwards: launch, a change made by the parent's CLI, one made in the pane, or taken from the last assistant row", t => {
  const s = session(t);
  const { id, file } = s.open();
  writeFileSync(file, jsonl([
    { type: "session", version: 3, id, timestamp: "2026-12-02T08:15:00.000Z" },
    modelChange("m1", null, "2026-12-02T08:15:00.900Z", "openai-codex", "gpt-6.1-terra"),
    thinkingChange("t1", "m1", "2026-12-02T08:15:01.000Z", "high"),
  ]));
  assert.deepEqual(sessionModel(s.state, id), { model: "openai-codex/gpt-6.1-terra", thinking: "high", modelChangedAt: "2026-12-02T08:15:00.900Z",
    thinkingChangedAt: "2026-12-02T08:15:01.000Z", source: "launch" });
  // A change in the pane the plugin did not make: a person typed /model. The
  // last assistant row before it is 3 MiB of screenshot further up the file.
  appendFileSync(file, jsonl([
    { type: "message", id: "u", parentId: "t1", timestamp: "2026-12-02T08:15:02.000Z", message: { role: "user", content: PROMPT } },
    ran("a1", "u", "2026-12-02T08:15:04.000Z", "openai-codex", "gpt-6.1-terra", "high"),
    { type: "message", id: "t-big", parentId: "a1", timestamp: "2026-12-02T08:15:05.000Z", message: { role: "toolResult", toolCallId: "c1", content: [{ type: "image", mimeType: "image/png", data: image(3_100_000) }] } },
    modelChange("m2", "t-big", "2026-12-02T08:15:46.000Z", "zai", "glm-5.3-flash"),
    thinkingChange("t2", "m2", "2026-12-02T08:15:50.000Z", "max"),
  ]));
  assert.deepEqual(sessionModel(s.state, id), { model: "zai/glm-5.3-flash", thinking: "max", modelChangedAt: "2026-12-02T08:15:46.000Z",
    thinkingChangedAt: "2026-12-02T08:15:50.000Z", source: "pane" });
  // The same change, made by the parent through `model`/`resume --model` a few seconds before Pi wrote it.
  assert.equal(sessionModel(s.state, id, { log: [{ at: Date.parse("2026-12-02T08:15:44.000Z"), kind: "model", model: "zai/glm-5.3-flash" }] })?.source, "cli");
  assert.equal(sessionModel(s.state, id, { log: [{ at: Date.parse("2026-12-02T08:15:44.000Z"), kind: "model", model: "chiase/deepseek-v4.1-flash" }] })?.source, "pane", "a log entry for another model does not vouch for this change");
  // A turn answered after the change carries the model on its row; an assistant row alone also counts.
  appendFileSync(file, jsonl([ran("a2", "t2", "2026-12-02T08:16:04.000Z", "zai", "glm-5.3-flash", "max")]));
  assert.equal(sessionModel(s.state, id)?.model, "zai/glm-5.3-flash");
  assert.equal(sessionModel(s.state, id)?.modelChangedAt, "2026-12-02T08:15:46.000Z", "an assistant row does not move the change time");
  // A torn last line is not read as a change.
  appendFileSync(file, JSON.stringify(modelChange("m3", "a2", "2026-12-02T08:17:00.000Z", "x", "y")).slice(0, 40));
  assert.equal(sessionModel(s.state, id)?.model, "zai/glm-5.3-flash");
  assert.equal(sessionModel(s.state, randomUUID()), null, "no saved conversation, no model");
});

test("the whole conversation's model and thinking changes are listed oldest first with who made them and the compactions so far", t => {
  const s = session(t);
  const { id, file } = s.open();
  writeFileSync(file, jsonl([
    { type: "session", version: 3, id, timestamp: "2026-12-02T08:15:00.000Z" },
    modelChange("m1", null, "2026-12-02T08:15:00.900Z", "openai-codex", "gpt-6.1-terra"),
    thinkingChange("t1", "m1", "2026-12-02T08:15:01.000Z", "high"),
    { type: "compaction", id: "c1", parentId: "t1", timestamp: "2026-12-02T08:30:00.000Z", firstKeptEntryId: "t1", summary: "NOT THE ANSWER" },
    { type: "message", id: "u", parentId: "c1", timestamp: "2026-12-02T08:31:00.000Z", message: { role: "user", content: "a user row quoting \"model_change\" and \"compaction\" in its text" } },
    modelChange("m2", "u", "2026-12-02T08:40:00.000Z", "zai", "glm-5.4"),
    thinkingChange("t2", "m2", "2026-12-02T08:40:01.000Z", "max"),
    { type: "compaction", id: "c2", parentId: "t2", timestamp: "2026-12-02T09:00:00.000Z", firstKeptEntryId: "t2", summary: "NOT THE ANSWER" },
    modelChange("m3", "c2", "2026-12-02T09:05:00.000Z", "chiase", "deepseek-v4.1-flash"),
  ]));
  assert.deepEqual(transcriptEvents(s.state, id, { log: [{ at: Date.parse("2026-12-02T09:04:58.000Z"), kind: "resume", model: "chiase/deepseek-v4.1-flash" }] }), { events: [
    { kind: "model", at: "2026-12-02T08:15:00.900Z", model: "openai-codex/gpt-6.1-terra", thinking: null, source: "launch", compactions: 0 },
    { kind: "thinking", at: "2026-12-02T08:15:01.000Z", model: "openai-codex/gpt-6.1-terra", thinking: "high", source: "launch", compactions: 0 },
    { kind: "model", at: "2026-12-02T08:40:00.000Z", model: "zai/glm-5.4", thinking: "high", source: "pane", compactions: 1 },
    { kind: "thinking", at: "2026-12-02T08:40:01.000Z", model: "zai/glm-5.4", thinking: "max", source: "pane", compactions: 1 },
    { kind: "model", at: "2026-12-02T09:05:00.000Z", model: "chiase/deepseek-v4.1-flash", thinking: "max", source: "cli", compactions: 2 },
  ] });
});

test("a worker without a saved conversation has no model changes: the same shape as an empty list, never a bare array", t => {
  const s = session(t);
  assert.deepEqual(transcriptEvents(s.state, randomUUID()), { events: [] });
});

// ---- spec 2026-12-19-herdview-v2-performance 03: a conversation's model is read once per change of its file ----

test("a conversation's model is read from its file once per change: an unchanged file is answered from memory, a changed one is read again", t => {
  const s = session(t);
  const { id, file } = s.open();
  writeFileSync(file, jsonl([{ type: "session", version: 3, id }, modelChange("m1", null, "2026-12-02T08:15:00.900Z", "openai-codex", "gpt-6.1-terra")]));
  // Read syscalls so far, from the counter the kernel keeps for this process (`resourceUsage().syscr` is undefined on
  // Node 22). Reading the counter is itself two reads (the file, then its end), which the next call sees: each earlier
  // call's two are taken out here, so a difference between two calls is exactly what happened in between.
  let measured = 0;
  const reads = () => { measured++; return Number(/^syscr: (\d+)$/m.exec(readFileSync("/proc/self/io", "utf8"))![1]) - 2 * (measured - 1); };
  const first = sessionModel(s.state, id);
  assert.equal(first?.model, "openai-codex/gpt-6.1-terra");
  const before = reads();
  for (let at = 0; at < 50; at++) {
    const again = sessionModel(s.state, id);
    assert.deepEqual(again, first);
    assert.notEqual(again, first, "every caller still gets its own object");
  }
  assert.equal(reads() - before, 0, "an unchanged conversation is not read again");
  // The same size and another model, rewritten in place: the stamp moved, so it is read again.
  writeFileSync(file, jsonl([{ type: "session", version: 3, id }, modelChange("m1", null, "2026-12-02T08:15:00.900Z", "openai-codex", "gpt-5.1-terra")]));
  assert.equal(sessionModel(s.state, id)?.model, "openai-codex/gpt-5.1-terra");
  // Appended to: read again, and the answer carries the new row.
  appendFileSync(file, jsonl([modelChange("m2", "m1", "2026-12-02T08:16:00.000Z", "zai", "glm-5.3-flash")]));
  assert.deepEqual([sessionModel(s.state, id)?.model, sessionModel(s.state, id)?.modelChangedAt], ["zai/glm-5.3-flash", "2026-12-02T08:16:00.000Z"]);
  // A conversation whose file is gone answers null, not the remembered answer.
  rmSync(file);
  assert.equal(sessionModel(s.state, id), null);
  // Another conversation is another entry.
  const other = s.open();
  writeFileSync(other.file, jsonl([{ type: "session", version: 3, id: other.id }, modelChange("m1", null, "2026-12-02T08:15:00.900Z", "anthropic", "claude-sonnet-5")]));
  assert.equal(sessionModel(s.state, other.id)?.model, "anthropic/claude-sonnet-5");
});

test("the model scan looks for a row's tokens in its first bytes, not through a multi-MiB payload, and still finds an assistant row in one", t => {
  const s = session(t);
  const { id, file } = s.open();
  writeFileSync(file, jsonl([
    { type: "session", version: 3, id },
    modelChange("m1", null, "2026-12-02T08:15:00.900Z", "openai-codex", "gpt-6.1-terra"),
    thinkingChange("t1", "m1", "2026-12-02T08:15:01.000Z", "high"),
    // A multi-MiB user row quoting all three tokens far inside its text is not a change or an answer.
    { type: "message", id: "u-big", parentId: "t1", message: { role: "user", content: "x".repeat(3_000_000) + ' "model_change" "thinking_level_change" "role":"assistant"' } },
  ]));
  assert.deepEqual([sessionModel(s.state, id)?.model, sessionModel(s.state, id)?.thinking], ["openai-codex/gpt-6.1-terra", "high"]);
  // With no change row at all, a multi-MiB assistant row still gives its model and thinking: the role
  // is in the first hundred bytes, before the content.
  const other = s.open();
  const row = ran("a-big", null, "2026-12-02T08:15:04.000Z", "zai", "glm-5.3-flash", "max");
  writeFileSync(other.file, jsonl([{ type: "session", version: 3, id: other.id },
    { ...row, message: { ...row.message, content: [{ type: "text", text: "x".repeat(3_000_000) }] } }]));
  assert.deepEqual([sessionModel(s.state, other.id)?.model, sessionModel(s.state, other.id)?.thinking], ["zai/glm-5.3-flash", "max"]);
});

test("a conversation's model is carried across CLI calls in a cache file in the state directory, and a corrupt file is ignored", async t => {
  const s = session(t);
  const { id, file } = s.open();
  writeFileSync(file, jsonl([{ type: "session", version: 3, id }, modelChange("m1", null, "2026-12-02T08:15:00.900Z", "openai-codex", "gpt-6.1-terra")]));
  const first = sessionModel(s.state, id);
  assert.equal(first?.source, "launch");
  // The batch is written on the next turn of the event loop, as a CLI call leaves it before exiting.
  await new Promise(resolve => setTimeout(resolve, 20));
  const cacheFile = join(s.state, "model-cache.json");
  const cached = JSON.parse(readFileSync(cacheFile, "utf8"));
  assert.deepEqual(Object.keys(cached), ["v", "entries"]);
  // Another process — every `herdgate agents ls` is one — answers from the cache without opening the
  // conversation. The entry's model is changed in the file, keeping its stamp: the answer proves the
  // cache answered, and the `source` is still said per caller over the cached change.
  const [[path, entry]] = Object.entries(cached.entries) as [[string, { stamp: string; value: { model: string } }]];
  assert.ok(path.endsWith(id + ".jsonl"));
  entry.value.model = "cached/model";
  writeFileSync(cacheFile, JSON.stringify(cached));
  const module = pathToFileURL(join(import.meta.dirname, "..", "plugin", "agents", "server", "transcript.mjs")).href;
  const inChild = () => {
    const child = spawnSync(process.execPath, ["--input-type=module", "-e", `
      const { sessionModel } = await import(process.env.HG_MODULE);
      const plain = sessionModel(process.env.HG_STATE, process.env.HG_ID);
      const cli = sessionModel(process.env.HG_STATE, process.env.HG_ID, { log: [{ at: Date.parse("2026-12-02T08:14:50.000Z"), kind: "model", model: "openai-codex/gpt-6.1-terra" }] });
      process.stdout.write(JSON.stringify({ plain, cli }));
    `], { encoding: "utf8", env: { ...process.env, HG_MODULE: module, HG_STATE: s.state, HG_ID: id } });
    assert.equal(child.status, 0, child.stderr);
    return JSON.parse(child.stdout) as { plain: typeof first; cli: typeof first };
  };
  const got = inChild();
  assert.equal(got.plain?.model, "cached/model", "a new process answered from the cache file without reading the conversation");
  assert.equal(got.cli?.source, "cli", "the source is still said per caller on a cached answer");
  // The conversation rewritten in place (same size, another model): its stamp moved, so the next
  // process reads it again instead of trusting the entry.
  writeFileSync(file, jsonl([{ type: "session", version: 3, id }, modelChange("m1", null, "2026-12-02T08:15:00.900Z", "openai-codex", "gpt-5.1-terra")]));
  assert.equal(inChild().plain?.model, "openai-codex/gpt-5.1-terra");
  // A cache file a crash left unreadable is ignored, and the conversation is read again.
  const bad = session(t);
  const opened = bad.open();
  writeFileSync(opened.file, jsonl([{ type: "session", version: 3, id: opened.id }, modelChange("m1", null, "2026-12-02T08:15:00.900Z", "zai", "glm-5.3-flash")]));
  writeFileSync(join(bad.state, "model-cache.json"), "not json");
  assert.equal(sessionModel(bad.state, opened.id)?.model, "zai/glm-5.3-flash");
});
