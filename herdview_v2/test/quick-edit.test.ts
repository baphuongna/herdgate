import { test } from "node:test";
import assert from "node:assert/strict";
import { QUICK_COMMAND_LIMIT, QUICK_TEXT_LIMIT, parseQuickCommands, upsert } from "../src/lib/protocol/quick-commands.ts";
import { blankQuickDraft, quickDraftProblem, quickDraftToCommand } from "../src/ui/quick/quick-edit.ts";

const row = (overrides: Partial<Parameters<typeof quickDraftToCommand>[0]> = {}) => ({
  id: "quick-1", hostId: "local", label: "tests", kind: "terminal-command" as const, text: "npm test", appendEnter: true, ...overrides,
});

test("a draft with only spaces is blank; so is an empty prompt", () => {
  assert.equal(quickDraftProblem(row({ text: "   \t " }), []), "blank-text");
  assert.equal(quickDraftProblem(row({ text: "", kind: "agent-prompt", agent: "pi" }), []), "blank-text");
});

test("a text over the cap is too long, by one character", () => {
  assert.equal(quickDraftProblem(row({ text: "x".repeat(QUICK_TEXT_LIMIT) }), []), null);
  assert.equal(quickDraftProblem(row({ text: "x".repeat(QUICK_TEXT_LIMIT + 1) }), []), "text-too-long");
});

test("a prompt needs an agent from the list; a shell command needs none", () => {
  assert.equal(quickDraftProblem(row({ kind: "agent-prompt", text: "hi" }), []), "unknown-agent");
  assert.equal(quickDraftProblem(row({ kind: "agent-prompt", text: "hi", agent: "gemini" }), []), "unknown-agent");
  assert.equal(quickDraftProblem(row({ kind: "agent-prompt", text: "hi", agent: "pi" }), []), null);
  assert.equal(quickDraftProblem(row({ kind: "terminal-command", text: "ls", agent: "not-on-the-list" }), []), null);
});

test("a full list refuses a new row and still takes a change to a saved one", () => {
  const full = Array.from({ length: QUICK_COMMAND_LIMIT }, (_, index) => row({ id: `quick-${index + 1}`, text: `echo ${index}` }));
  assert.equal(quickDraftProblem(row({ id: "quick-99" }), full), "list-full");
  assert.equal(quickDraftProblem(row({ id: "quick-3", text: "changed" }), full), null);
  assert.equal(quickDraftProblem(row({ id: "quick-99" }), full.slice(1)), null);
});

test("a shell command keeps its Enter choice and drops any agent", () => {
  assert.deepEqual(quickDraftToCommand(row({ appendEnter: false, agent: "pi" })), row({ appendEnter: false }));
  assert.deepEqual(quickDraftToCommand(row()), row());
});

test("a prompt never sends Enter and keeps its agent", () => {
  assert.deepEqual(quickDraftToCommand(row({ kind: "agent-prompt", agent: "codex", appendEnter: true, text: " review " })), row({ kind: "agent-prompt", agent: "codex", appendEnter: false, text: " review " }));
});

test("the text is saved as typed, spaces and all; end spaces go from the label, which is cut to the cap", () => {
  const saved = quickDraftToCommand(row({ label: `  ${"n".repeat(50)}  `, text: "  npm test \n" }));
  assert.equal(saved.label, "n".repeat(40));
  assert.equal(saved.text, "  npm test \n");
});

test("a saved row reads back whole through the parser and upsert keeps the list valid", () => {
  const draft = row({ kind: "agent-prompt", agent: "pi", text: "summarize" });
  const list = upsert([], quickDraftToCommand(draft));
  assert.deepEqual(parseQuickCommands(JSON.parse(JSON.stringify(list))), list);
});

test("a blank draft starts as a shell command with Enter, on this machine, with a free id", () => {
  assert.deepEqual(blankQuickDraft("local", [row()]), row({ id: "quick-2", label: "", text: "" }));
  assert.equal(quickDraftProblem(blankQuickDraft("local", []), []), "blank-text");
});
