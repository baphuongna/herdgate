import { test } from "node:test";
import assert from "node:assert/strict";
import { newId, parseQuickCommands, quickCommandName, quickRowNames, remove, reorder, upsert } from "../src/lib/protocol/quick-commands.ts";
import type { QuickCommand } from "../src/lib/protocol/quick-commands.ts";

const command = (id: string): QuickCommand => ({ id, hostId: "host", label: "Test", kind: "terminal-command", text: "npm test", appendEnter: true });

test("stored lists round trip and default Enter", () => {
  const list = [command("a"), { ...command("b"), kind: "agent-prompt" as const, agent: "pi", appendEnter: false }];
  assert.deepEqual(parseQuickCommands(JSON.parse(JSON.stringify(list))), list);
  const { appendEnter: _, ...old } = list[0]!;
  assert.equal(parseQuickCommands([old])?.[0]?.appendEnter, true);
});

test("a prompt is read without Enter, whoever stored it with one; a shell command keeps what it says", () => {
  // a row saved by an older version: a prompt that says Enter
  const prompt = { ...command("c"), kind: "agent-prompt" as const, agent: "pi", appendEnter: true };
  assert.equal(parseQuickCommands([prompt])?.[0]?.appendEnter, false);
  assert.equal(parseQuickCommands([command("a")])?.[0]?.appendEnter, true);
  assert.equal(parseQuickCommands([{ ...command("d"), appendEnter: false }])?.[0]?.appendEnter, false);
});

test("line ends stored another way (CRLF, a lone CR) are read as LF", () => {
  const [row] = parseQuickCommands([{ ...command("e"), text: "echo a\r\nb\rc\n" }])!;
  assert.equal(row.text, "echo a\nb\nc\n");
});

test("unknown or oversized lists are rejected, not erased", () => {
  assert.equal(parseQuickCommands({}), null);
  assert.equal(parseQuickCommands([{}]), null);
  assert.equal(parseQuickCommands([command("a"), command("a")]), null);
  assert.equal(parseQuickCommands(Array.from({ length: 25 }, (_, i) => command(String(i)))), null);
  assert.equal(parseQuickCommands([{ ...command("a"), text: "x".repeat(2001) }]), null);
  assert.equal(parseQuickCommands([{ ...command("a"), label: "x".repeat(41) }]), null);
  assert.notEqual(parseQuickCommands([{ ...command("a"), text: "x".repeat(2000), label: "x".repeat(40) }]), null);
});

test("a row goes by its label, else by the start of its text, else by \"...\": one rule for the chip and the sheet", () => {
  assert.equal(quickCommandName(command("a")), "Test", "the label is the name");
  assert.equal(quickCommandName({ ...command("a"), label: "   " }), "npm test", "a label of spaces is no label");
  assert.equal(quickCommandName({ ...command("a"), label: "", text: "abcdefghijklmnopqrstuvwxyz" }), "abcdefghijklmnopqrstuvwx", "the text stands in for 24 characters");
  assert.equal(quickCommandName({ ...command("a"), label: " ", text: " \n\t" }), "…", "a row from elsewhere, with neither, still has a name");
  // the cut falls on a space: the name does not end with it ("Move <name> up" would carry it into the sentence)
  assert.equal(quickCommandName({ ...command("a"), label: "", text: "abcdefghijklmnopqrstuvw xyz" }), "abcdefghijklmnopqrstuvw", "a space at the cut is not part of the name");
});

test("a name two rows share takes each row's position in the list; a name one row has is left alone", () => {
  const row = (id: string, label: string, text: string): QuickCommand => ({ ...command(id), label, text });
  // two rows the sheet saved alike: the labels are the same, the rows are not
  assert.deepEqual(quickRowNames([row("a", "tests", "npm test"), row("b", "tests", "npm run build")]), ["tests (1)", "tests (2)"]);
  // two rows from elsewhere with a label of spaces: the text stands in, and it is the same text
  assert.deepEqual(quickRowNames([row("a", "  ", "git status"), row("b", "", "git status")]), ["git status (1)", "git status (2)"]);
  // two rows with neither: still two names
  assert.deepEqual(quickRowNames([row("a", "  ", " "), row("b", "", "\t")]), ["… (1)", "… (2)"]);
  // the position is the row's in the whole list, not its count among the rows of that name
  assert.deepEqual(quickRowNames([row("a", "x", "1"), row("b", "tests", "2"), row("c", "x", "3")]), ["x (1)", "tests", "x (3)"]);
  // a name borne by one row is the row's own, wherever the row sits
  assert.deepEqual(quickRowNames([row("a", "tests", "npm test"), row("b", "status", "git status"), row("c", "   ", "  ")]), ["tests", "status", "…"]);
  assert.deepEqual(quickRowNames([]), []);
});

test("edits preserve bounds and order without mutating input", () => {
  const list = [command("a"), command("b"), command("c")];
  assert.deepEqual(reorder(list, 0, 2).map((x) => x.id), ["b", "c", "a"]);
  for (const [from, to] of [[-1, 0], [0, 3], [0.5, 1]]) assert.equal(reorder(list, from!, to!), list);
  assert.deepEqual(list.map((x) => x.id), ["a", "b", "c"]);
  assert.equal(upsert(list, { ...list[0]!, label: "Other" })[0]?.label, "Other");
  assert.deepEqual(remove(list, "b").map((x) => x.id), ["a", "c"]);
  const full = Array.from({ length: 24 }, (_, i) => command(String(i)));
  assert.equal(upsert(full, command("extra")), full);
  assert.equal(list.some((x) => x.id === newId(list)), false);
  assert.equal(newId([command("quick-1")]), "quick-2");
});
