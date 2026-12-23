import test from "node:test";
import assert from "node:assert/strict";
import { functionsFrom } from "../../../../docs/tests/mod-view.mjs";

const { isCodex, codexTitle, sentenceCase, tidy } = functionsFrom(new URL("./agent-name.js", import.meta.url), {}, ["isCodex", "codexTitle", "sentenceCase", "tidy"]);

test("Codex titles carry the task, model, effort and context percentage", () => {
  assert.equal(isCodex({ app: "codex" }), true);
  assert.equal(isCodex({ program: { key: "codex" } }), true);
  assert.equal(isCodex({ app: "claude-code", program: { key: "claude" } }), false);
  assert.equal(isCodex(null), false);
  assert.deepEqual({ ...codexTitle("Fix login | gpt-5.4 high | Context 12% used") }, {
    model: "gpt-5.4", effort: "high", context: 12, task: "Fix login",
  });
  assert.deepEqual({ ...codexTitle("Refactor API | o3 max | Context 0% used") }, {
    model: "o3", effort: "max", context: 0, task: "Refactor API",
  });
  // A new thread's title is its UUID until its first answer: no task to show.
  assert.deepEqual({ ...codexTitle("123e4567-e89b-12d3-a456-426614174000 | gpt-5.4 low | Context 5% used") }, {
    model: "gpt-5.4", effort: "low", context: 5, task: "",
  });
  // A thread title that is still only its UUID, with no details yet, has no task either.
  assert.deepEqual({ ...codexTitle("123e4567-e89b-12d3-a456-426614174000") }, { task: "" });
  // Context alone names no model/effort but still gives a task.
  assert.deepEqual({ ...codexTitle("Only task | Context 42% used") }, { context: 42, task: "Only task" });
  // A title with no details is not parsed as a Codex info title.
  assert.deepEqual({ ...codexTitle("Just a plain title") }, {});
  assert.equal(tidy("✦  Fix login"), "Fix login");
  assert.equal(tidy("[web] login"), "[web] login");
});

test("Antigravity Title Case titles read in sentence case, proper spellings stay", () => {
  assert.equal(sentenceCase("Fix Login Screen"), "Fix login screen");
  assert.equal(sentenceCase("Open README In TASK.md"), "Open README in TASK.md");
  assert.equal(sentenceCase("Fix Objective-C Now"), "Fix Objective-C now");
  assert.equal(sentenceCase("Fix login Screen"), "Fix login Screen");
  assert.equal(sentenceCase("Fix"), "Fix");
  assert.equal(sentenceCase(""), "");
  assert.equal(sentenceCase("The Login Of The App"), "The login of the app");
});
