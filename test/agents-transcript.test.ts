// The file proof behind every worker result (plugin/agents/server/transcript.mjs), on Pi JSONL v3 fixtures
// only: a turn is read backwards from the proof in chunks, so screenshots between the prompt and the reply
// no longer end the turn as unverified, while the lineage, the prompt match and the torn-write rules hold.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, statSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { beforePrompt, outcome, sessionDir, type Progress } from "../plugin/agents/server/transcript.mjs";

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
  assert.deepEqual(outcome(s.state, error.id, error.proof), { kind: "provider_error" }, "the provider's words are not forwarded");
});

test("a conversation rewritten under the proof (different inode, or a changed edge) is refused, and no proof means unverified", t => {
  const s = session(t);
  const { id, file, proof } = s.open();
  appendFileSync(file, jsonl(chain([user("u-p"), assistant("a-p", "4")])));
  assert.deepEqual(outcome(s.state, id, { ...proof, edge: "0".repeat(64) }), { kind: "unverified_reply", reason: "edge" });
  assert.deepEqual(outcome(s.state, id, null), { kind: "unverified_reply" });
  assert.deepEqual(outcome(s.state, id, { ...proof, file: "other.jsonl" }), { kind: "unverified_reply", reason: "file" });
});
