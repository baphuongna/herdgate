import test from "node:test";
import assert from "node:assert/strict";
import { functionsFrom } from "../../../../docs/tests/mod-view.mjs";

const source = new URL("./agent-row.js", import.meta.url);
const name = functionsFrom(new URL("./agent-name.js", import.meta.url), {}, ["tidy", "isCodex", "codexTitle", "sentenceCase"]);

test("labels name a tab someone named, and tell apart rows of one space that would read the same", () => {
  let nameBy = "tab";
  const host = { ...name, shared: (k) => (k === "agents.name_by" ? nameBy : null) };
  const { labelsOf, nameUnder } = functionsFrom(source, host, ["labelsOf", "nameUnder", "title", "clean", "leadPanes"]);
  const sp = [{ id: "s", tabs: [{ id: "x", name: "fix login", named: true }, { id: "y", name: "2", named: false }, { id: "z", name: "3", named: false }] }];
  const list = [
    { address: "t1", tab: "x", space_name: "api", program: { name: "Claude" } },
    { address: "t2", tab: "y", space_name: "api", program: { name: "Codex" } },
    { address: "t3", tab: "z", space_name: "api", program: { name: "OMP" } },
  ];
  const labelOf = labelsOf(list, [], sp);
  assert.deepEqual({ ...labelOf(list[0]) }, { label: "fix login", more: "fix login" });
  // Two automatic numbers in one space: each keeps its own, and under its space reads as its program.
  assert.deepEqual({ ...labelOf(list[1]) }, { label: "2", more: "2" });
  assert.equal(nameUnder({ label: "2", more: null }, list[1]), "Codex");
  assert.equal(nameUnder(labelOf(list[0]), list[0]), "fix login");
  // "title": the live title wins over the named tab, and a title that says nothing useful falls back.
  nameBy = "title";
  const ps = [{ tab: "x", terminal: "t1", address: "t1", focused: true, title: "Fix the login redirect", program: { name: "Claude" } }];
  assert.equal(labelsOf([list[0]], ps, sp)(list[0]).label, "Fix the login redirect");
  const blank = [{ tab: "x", terminal: "t1", address: "t1", focused: true, title: "/work/api", program: { name: "Claude" } }, list[0]];
  assert.equal(labelsOf(blank, ps, sp)(blank[1]).label, "fix login");
});

test("helper folds: the person's choice, else the layout's Helpers option, and a blocked helper always shows", () => {
  let option = "show";
  const { helpersOf } = functionsFrom(source, { layoutOptions: () => ({ helpers: option }) }, ["helpersOf", "kidStatus"]);
  const a = { address: "t1" };
  const subs = [{ t: { address: "t2", status: "working" } }];
  const listed = new Map();
  assert.deepEqual({ ...helpersOf(a, subs, listed, {}) }, { forced: false, folded: false });
  option = "folded";
  assert.deepEqual({ ...helpersOf(a, subs, listed, {}) }, { forced: false, folded: true });
  assert.deepEqual({ ...helpersOf(a, subs, listed, { t1: false }) }, { forced: false, folded: false });
  assert.deepEqual({ ...helpersOf(a, [], listed, { t1: true }) }, { forced: false, folded: false });
  const blocked = [{ t: { address: "t2", status: "error" } }];
  assert.deepEqual({ ...helpersOf(a, blocked, listed, { t1: true }) }, { forced: true, folded: false });
});

test("Codex titles show the task alone and Antigravity titles read in sentence case", () => {
  const { labelsOf } = functionsFrom(source, { ...name, shared: () => null }, ["labelsOf", "nameUnder", "title", "clean", "leadPanes"]);
  const sp = [{ id: "s", tabs: [{ id: "x", name: "1", named: false }, { id: "y", name: "Custom", named: true }, { id: "z", name: "1", named: false }] }];
  const list = [
    { address: "t1", tab: "x", space_name: "api", app: "codex", program: { name: "Codex", key: "codex" }, title: "✳ Fix login | gpt-5.4 high | Context 12% used" },
    { address: "t2", tab: "y", space_name: "api", app: "codex", program: { name: "Codex", key: "codex" }, title: "Other | gpt-5.4 high | Context 1% used" },
    { address: "t3", tab: "z", space_name: "api", app: "antigravity", program: { name: "Antigravity", key: "antigravity" }, title: "Fix Login Screen" },
  ];
  const ps = [
    { tab: "x", terminal: "t1", address: "t1", focused: true, app: "codex", program: { name: "Codex", key: "codex" }, title: list[0].title },
    { tab: "y", terminal: "t2", address: "t2", focused: true, app: "codex", program: { name: "Codex", key: "codex" }, title: list[1].title },
    { tab: "z", terminal: "t3", address: "t3", focused: true, app: "antigravity", program: { name: "Antigravity", key: "antigravity" }, title: list[2].title },
  ];
  const labelOf = labelsOf(list, ps, sp);
  assert.equal(labelOf(list[0]).label, "Fix login");
  assert.equal(labelOf(list[1]).label, "Custom");
  assert.equal(labelOf(list[2]).label, "Fix login screen");
  // Without a tab row (the label fallback) the same parsing applies; a new Codex thread's UUID
  // title leaves the program name rather than the UUID.
  const alone = [
    { address: "t4", space_name: "api", app: "codex", program: { name: "Codex", key: "codex" }, title: "123e4567-e89b-12d3-a456-426614174000 | gpt-5.4 high | Context 5% used" },
    { address: "t5", space_name: "api", app: "codex", program: { name: "Codex", key: "codex" }, title: "123e4567-e89b-12d3-a456-426614174000" },
  ];
  assert.equal(labelsOf(alone, [], [])(alone[0]).label, "Codex");
  assert.equal(labelsOf(alone, [], [])(alone[1]).label, "Codex");
});

test("glint paces names by a stable seed and draws a clipped moving highlight", () => {
  const { paceOf, glint } = functionsFrom(new URL("./glint.js", import.meta.url), {
    div: () => node, h_flex: () => node,
  }, ["paceOf", "glint"]);
  const node = {
    absolute: () => node, top_0: () => node, bottom_0: () => node, w: () => node, overflow_hidden: () => node,
    opacity: () => node, loop: (prop, p) => { loops.push([prop, p]); return node; }, child: () => node,
    whitespace_nowrap: () => node, text_color: () => node, relative: () => node, min_w: () => node,
    flex_shrink_1: () => node, truncate: () => node, children: () => node, items_center: () => node,
  };
  const loops = [];
  assert.equal(paceOf("t1"), paceOf("t1"));
  assert.ok(paceOf("t1") >= 2200 && paceOf("t1") < 2200 + 7 * 160);
  assert.ok(new Set(["a", "b", "c", "d", "e", "f", "g", "h"].map(paceOf)).size > 1);
  glint("Fix login", { text: "#fff", muted: "#888" }, "t1");
  assert.equal(loops.length, 6); // three windows, each two counter-sliding layers
  assert.ok(loops.every(([prop, p]) => prop === "left" && p.easing === "linear" && p.period === paceOf("t1")));
});
