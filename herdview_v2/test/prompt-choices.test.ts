/*
 * Unit tests for `parsePromptChoices` and `resolveAnswerChoices` (`src/lib/client/prompt-choices.ts`).
 * Every agent prompt shape tested here comes directly from fixtures or installed packages in this repo:
 *   - Claude Code: `docs/specs/2026-12-12-herdview-v2-kit-first/sketches/{a,b,p1}.html` & `test/ui/shell-firefox.mjs`
 *   - Pi: `test/ui/agents-harness.mjs` ("Allow npm test? (y/n)") & `@earendil-works/pi-coding-agent`
 *     `ExtensionSelectorComponent` (`→ option` unnumbered selector with ↑↓/enter/esc hint)
 *   - Codex: no codex prompt screen fixture exists in this repository; none is invented here.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePromptChoices, resolveAnswerChoices, stripAnsi } from "../src/lib/client/prompt-choices.ts";
import { DEFAULT_QUICK_REPLIES } from "../src/lib/client/s7-prefs.ts";

test("stripAnsi removes SGR/CSI escape codes while keeping prompt text and newlines", () => {
  const ansi = "\x1b[33mBash command\x1b[0m\r\n  \x1b[36m❯ 1. Yes\x1b[0m\r\n";
  assert.equal(stripAnsi(ansi), "Bash command\r\n  ❯ 1. Yes\r\n");
});

test("Claude Code full permission prompt (sketches/a.html + p1.html) parses 3 numbered choices", () => {
  const screen = [
    "~/source/herdgate ❯ claude",
    "",
    "● Update(herdview_v2/test/ui/s4-agents.mjs)",
    "  ⎿  Updated with 14 additions and 9 removals",
    "",
    "Bash command",
    "  npm test -- --only s4-agents",
    "Do you want to proceed?",
    "❯ 1. Yes",
    "  2. Yes, and don't ask again for npm test",
    "  3. No, and tell Claude what to do differently (esc)",
  ].join("\n");

  const parsed = parsePromptChoices(screen);
  assert.deepEqual(parsed, {
    question: "Do you want to proceed?",
    choices: [
      { key: "1", label: "Yes", selected: true },
      { key: "2", label: "Yes, and don't ask again for npm test", selected: false },
      { key: "3", label: "No, and tell Claude what to do differently (esc)", selected: false },
    ],
  });
});

test("Claude Code ANSI-coloured screen from shell-firefox.mjs parses labels and selection", () => {
  const ansiScreen = [
    "\x1b[2m~/source/herdgate\x1b[0m \x1b[35m❯\x1b[0m claude\r\n",
    "\r\n\x1b[32m●\x1b[0m Bash(npm run typecheck)\r\n",
    "\x1b[2m  ⎿  ✓ 0 errors · 11.2s\x1b[0m\r\n",
    "\r\n\x1b[33mBash command\x1b[0m\r\n",
    "  npm test -- --only s4-agents\r\n",
    "Do you want to proceed?\r\n",
    "  \x1b[36m❯ 1. Yes\x1b[0m\r\n",
    "    2. Yes, and don't ask again\r\n",
    "    3. No\r\n",
  ].join("");

  const resolved = resolveAnswerChoices({
    screenText: ansiScreen,
    statusMsg: "Run npm test -- --only s4-agents? Do you want to proceed?",
    quickReplies: DEFAULT_QUICK_REPLIES,
  });

  assert.equal(resolved.source, "screen");
  assert.equal(resolved.question, "Do you want to proceed?");
  assert.deepEqual(resolved.options, [
    { kind: "number", key: "1", label: "Yes", recommended: true },
    { kind: "number", key: "2", label: "Yes, and don't ask again", recommended: false },
    { kind: "number", key: "3", label: "No", recommended: false },
  ]);
});

test("Claude Code prompt with cursor moved to option 2 and trailing key hint keeps selection on 2", () => {
  const screen = [
    "Bash command  npm test -- --only s4-agents",
    "Do you want to proceed?",
    "  1. Yes",
    "❯ 2. Yes, and don't ask again",
    "  3. No (esc)",
    "Enter to confirm · Esc to cancel",
  ].join("\n");

  const resolved = resolveAnswerChoices({ screenText: screen, quickReplies: DEFAULT_QUICK_REPLIES });
  assert.equal(resolved.source, "screen");
  assert.deepEqual(resolved.options, [
    { kind: "number", key: "1", label: "Yes", recommended: false },
    { kind: "number", key: "2", label: "Yes, and don't ask again", recommended: true },
    { kind: "number", key: "3", label: "No (esc)", recommended: false },
  ]);
});

test("Claude Code wrapped choice labels on narrow phone screens stay intact", () => {
  const screen = [
    "Do you want to proceed?",
    "  ❯ 1. Yes",
    "    2. Yes, and don't ask again",
    "       for npm test",
    "    3. No, and tell Claude what to do",
    "       differently (esc)",
  ].join("\n");

  const parsed = parsePromptChoices(screen);
  assert.deepEqual(parsed?.choices, [
    { key: "1", label: "Yes", selected: true },
    { key: "2", label: "Yes, and don't ask again for npm test", selected: false },
    { key: "3", label: "No, and tell Claude what to do differently (esc)", selected: false },
  ]);
});

test("Pi fixtures without numbered lists return null and keep Quick Replies", () => {
  // From test/ui/agents-harness.mjs (PANES[0]): Pi y/n question without numbered choices
  assert.equal(parsePromptChoices("Allow npm test? (y/n)"), null);

  // From @earendil-works/pi-coding-agent ExtensionSelectorComponent: unnumbered arrow list
  const piSelector = [
    "Choose an option",
    "",
    "→ Continue with existing branch",
    "  Create a new branch",
    "",
    "↑↓ navigate  enter select  esc cancel",
  ].join("\n");
  assert.equal(parsePromptChoices(piSelector), null);

  const fallback = resolveAnswerChoices({
    screenText: piSelector,
    statusMsg: "Allow npm test? (y/n)",
    quickReplies: DEFAULT_QUICK_REPLIES,
  });
  assert.equal(fallback.source, "quick");
  assert.deepEqual(
    fallback.options.map((o) => o.label),
    ["yes", "no", "continue", "stop", "explain"],
  );
  assert.ok(fallback.options.every((o) => o.kind === "quick"));
});

test("numbered choices carried directly in status.msg parse when screenText is absent", () => {
  const statusMsg = "Choose target cluster?\n1. staging\n2. production";
  const resolved = resolveAnswerChoices({
    screenText: null,
    statusMsg,
    quickReplies: DEFAULT_QUICK_REPLIES,
  });
  assert.equal(resolved.source, "screen");
  assert.equal(resolved.question, "Choose target cluster?");
  assert.deepEqual(resolved.options, [
    { kind: "number", key: "1", label: "staging", recommended: true },
    { kind: "number", key: "2", label: "production", recommended: false },
  ]);
});

test("ordinary numbered output and stale scrollback lists are not misparsed as active choices", () => {
  // Plain numbered file list without a cursor or question line
  assert.equal(parsePromptChoices("Changed files:\n1. src/a.ts\n2. src/b.ts"), null);

  // Non-sequential numbering
  assert.equal(parsePromptChoices("Do you want to proceed?\n❯ 1. Yes\n  3. No"), null);

  // Does not start at 1
  assert.equal(parsePromptChoices("Do you want to proceed?\n❯ 2. Yes\n  3. No"), null);

  // Single item
  assert.equal(parsePromptChoices("Do you want to proceed?\n❯ 1. Yes"), null);

  // Stale prompt buried earlier in scrollback above 5+ trailing lines
  const stale = [
    "Do you want to proceed?",
    "❯ 1. Yes",
    "  2. No",
    "Running tests...",
    "Pass 1",
    "Pass 2",
    "Pass 3",
    "All done.",
    "$ ",
  ].join("\n");
  assert.equal(parsePromptChoices(stale), null);

  // Empty / missing input
  assert.equal(parsePromptChoices(null), null);
  assert.equal(parsePromptChoices(""), null);
});
