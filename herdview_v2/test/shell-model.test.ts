// Ticket 11: the shell's pure model: which view a path belongs to, the global keys, the "go" palette group.
import assert from "node:assert/strict";
import { test } from "node:test";
import { shellKeyOf, shellPaletteActions, viewPathOf, VIEW_ITEMS } from "../src/components/shell/shell-model.ts";
import { answerHintKeyOf, compactAge, paneLinesOf, paneStateOf, paneToneOf } from "../src/components/shell/shell-format.ts";

test("/ and /w are one view; a machine detail page belongs to Machines; an unknown path stays itself", () => {
  assert.equal(viewPathOf("/"), "/w");
  assert.equal(viewPathOf("/w"), "/w");
  assert.equal(viewPathOf("/machines/"), "/machines");
  assert.equal(viewPathOf("/machines/abc"), "/machines");
  assert.equal(viewPathOf("/agents"), "/needs-you");
  assert.equal(viewPathOf("/needs-you"), "/needs-you");
  assert.equal(viewPathOf("/insights"), "/activity");
  assert.equal(viewPathOf("/activity"), "/activity");
  assert.equal(viewPathOf("/nope"), "/nope");
});

test("mod+k, mod+b and mod+1..4 are the shell's keys; Shift, Alt and a bare key are not", () => {
  assert.deepEqual(shellKeyOf({ key: "k", ctrlKey: true }), { kind: "palette" });
  assert.deepEqual(shellKeyOf({ key: "K", metaKey: true }), { kind: "palette" });
  assert.deepEqual(shellKeyOf({ key: "b", ctrlKey: true }), { kind: "explorer" });
  assert.deepEqual(shellKeyOf({ key: "3", ctrlKey: true }), { kind: "view", path: "/machines" });
  assert.equal(shellKeyOf({ key: "5", ctrlKey: true }), null);
  assert.equal(shellKeyOf({ key: "k" }), null);
  assert.equal(shellKeyOf({ key: "k", ctrlKey: true, shiftKey: true }), null);
  assert.equal(shellKeyOf({ key: "k", ctrlKey: true, altKey: true }), null);
});

test("the go group has one action per view with unique ids, and running one navigates", () => {
  const went: string[] = [];
  const actions = shellPaletteActions({ go: (path) => went.push(path), toggleExplorer: () => went.push("explorer"), openSettings: () => went.push("settings"), throwTest: () => went.push("throw") });
  const ids = actions.map((action) => action.id);
  assert.equal(new Set(ids).size, ids.length);
  const go = actions.filter((action) => action.group === "go");
  assert.equal(go.length, VIEW_ITEMS.length);
  go[2]!.run();
  actions.find((action) => action.id === "app.explorer")!.run();
  assert.deepEqual(went, ["/machines", "explorer"]);
});

test("sketch A formatting: answerHintKeyOf, compactAge, and paneToneOf", () => {
  assert.equal(answerHintKeyOf("Allow npm test? (y/n)"), "shell.hintYesNo");
  assert.equal(answerHintKeyOf("Do you want to proceed?"), "shell.hintYesNo");
  assert.equal(answerHintKeyOf("Choose a target environment"), "shell.hintChoose");
  assert.equal(answerHintKeyOf("What port should it listen on?"), "shell.hintReply");
  assert.equal(answerHintKeyOf(undefined), "shell.hintReply");

  const now = 1_700_000_000_000;
  assert.equal(compactAge(now - 38_000, now), "38s");
  assert.equal(compactAge(now - 14 * 60_000, now), "14m");
  assert.equal(compactAge(now - 3 * 3600_000, now), "3h");
  assert.equal(compactAge(now - 2 * 86_400_000, now), "2d");
  assert.equal(compactAge(null, now), null);
  assert.equal(compactAge(now + 5_000, now), null);

  assert.equal(paneToneOf("blocked"), "waiting");
  assert.equal(paneToneOf("working"), "running");
  assert.equal(paneToneOf("done"), "done");
  assert.equal(paneToneOf("idle"), "idle");
  assert.equal(paneToneOf(null, true), "waiting");
});

test("ticket 16: a pane's two lines drop what the row already says, and a lone pane takes its space's name", () => {
  // pi titles its terminal "π - <dir>": with the space named after the dir, the program is the better name.
  assert.deepEqual(
    paneLinesOf({ label: "π - herdgate", program: "pi", space: "herdgate", cwd: "/home/bom/source/herdgate", branch: "main", lone: false }),
    { title: "pi", sub: "pi · …/source/herdgate · main", numbered: null },
  );
  // A real title stays; the program moves to the second line.
  assert.deepEqual(
    paneLinesOf({ label: "Kéo code mới nhánh main", program: "claude", space: "herdgate", cwd: "/home/bom/source/herdgate", branch: null, lone: false }),
    { title: "Kéo code mới nhánh main", sub: "claude · …/source/herdgate", numbered: null },
  );
  // A space with one pane named after it is one row, not two.
  assert.deepEqual(paneLinesOf({ label: "my_pi", program: null, space: "my_pi", cwd: "/home/bom/my_pi", branch: null, lone: true }), { title: "my_pi", sub: "…/bom/my_pi", numbered: null });
  // A lone pane with its own title keeps it on the second line.
  assert.deepEqual(
    paneLinesOf({ label: "Fix login", program: "claude", space: "web", cwd: null, branch: null, lone: true }),
    { title: "web", sub: "claude · Fix login", numbered: null },
  );
  assert.deepEqual(paneLinesOf({ label: "bom", program: null, space: "bom", cwd: null, branch: null, lone: true }), { title: "bom", sub: null, numbered: null });
  // "pi" labelled "pi" is not said twice.
  assert.deepEqual(paneLinesOf({ label: "pi", program: "pi", space: "x", cwd: "/a", branch: null, lone: false }), { title: "pi", sub: "pi · /a", numbered: null });
});

test("ticket 16: two shells named after their folder are numbered, not both called by it", () => {
  const shell = (index: number) => paneLinesOf({ label: "herdgate", program: null, space: "herdgate", cwd: "/s/herdgate", branch: "main", lone: false, index });
  assert.deepEqual(shell(1), { title: "herdgate", sub: "/s/herdgate · main", numbered: 1 });
  assert.deepEqual(shell(2).numbered, 2);
  assert.equal(paneLinesOf({ label: "3", program: null, space: "x", cwd: null, branch: null, lone: false, untitled: true, index: 3 }).numbered, 3);
  assert.equal(paneLinesOf({ label: "logs", program: null, space: "x", cwd: "/a/x", branch: null, lone: false, index: 1 }).numbered, null);
});

test("ticket 16: the state word carries the age when the board knows it", () => {
  const now = 1_000_000_000;
  assert.deepEqual(paneStateOf("running", now - 3 * 60_000, now), { key: "shell.state.running", age: "3m" });
  assert.deepEqual(paneStateOf("idle", undefined, now), { key: "shell.state.idle", age: null });
  assert.deepEqual(paneStateOf("waiting", now - 5_000, now), { key: "shell.state.waiting", age: "5s" });
  assert.deepEqual(paneStateOf("done", now - 7_200_000, now), { key: "shell.state.done", age: "2h" });
});
