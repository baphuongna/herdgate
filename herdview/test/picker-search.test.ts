// Kit recipe 5's ranking (src/lib/client/picker-search.ts): the fuzzy word matching the palette
// and the pickers share. "p2" must find "pane 2", "sap" must float the sample-app rows, a prefix
// must only be stripped — the pure module decides nothing about which groups are shown.
import assert from "node:assert/strict";
import { test } from "node:test";
import { applyPrefix, rank, type SearchEntry } from "../src/lib/client/picker-search.ts";

const entry = (id: string, label: string, extra: Partial<SearchEntry> = {}): SearchEntry => ({ id, label, ...extra });
const panes = [
  entry("w1:p1", "pane 1", { meta: "sample-app › 1", keywords: "pi w1:p1" }),
  entry("w1:p2", "pane 2", { meta: "sample-app › 1", keywords: "pi w1:p2" }),
  entry("w2:p5", "pane 5", { meta: "source › 1", keywords: "pi w2:p5" }),
  entry("w2:p11", "Zulu", { meta: "sandbox › 2", keywords: "pi w2:p11" }),
];

test("an empty query keeps every item in its group order", () => {
  assert.deepEqual(rank(panes, "").map((item) => item.id), ["w1:p1", "w1:p2", "w2:p5", "w2:p11"]);
  assert.deepEqual(rank(panes, "   ").map((item) => item.id), ["w1:p1", "w1:p2", "w2:p5", "w2:p11"]);
});

test("applyPrefix splits the mode char off, any spacing", () => {
  assert.deepEqual(applyPrefix("#pane"), { prefix: "#", text: "pane" });
  assert.deepEqual(applyPrefix("> side"), { prefix: ">", text: "side" });
  assert.deepEqual(applyPrefix("plain words"), { prefix: "", text: "plain words" });
  assert.deepEqual(applyPrefix("#"), { prefix: "#", text: "" });
});

test("a prefix is stripped before matching, so rank itself never drops '#' or '>' items", () => {
  assert.deepEqual(rank(panes, "#z").map((item) => item.id), ["w2:p11"]);
  assert.deepEqual(rank(panes, ">zulu").map((item) => item.id), ["w2:p11"]);
});

test("fuzzy runs: 'p2' finds 'pane 2' and nothing else", () => {
  assert.deepEqual(rank(panes, "p2").map((item) => item.id), ["w1:p2"]);
});

test("fuzzy runs: 'sap' floats the sample-app rows and drops the rest", () => {
  assert.deepEqual(rank(panes, "sap").map((item) => item.id), ["w1:p1", "w1:p2"]);
});

test("a label word-start outranks a meta run, and equals keep their order", () => {
  const items = [
    entry("a", "Refresh", { meta: "sample-app" }),
    entry("b", "pane 1", { meta: "sample-app › 1" }),
    entry("c", "sample report", {}),
  ];
  assert.deepEqual(rank(items, "sam").map((item) => item.id), ["c", "a", "b"]);
  assert.deepEqual(rank(items, "ref").map((item) => item.id), ["a"]);
});

test("keywords and meta are searched without ever being shown", () => {
  assert.deepEqual(rank([entry("h", "Backup", { keywords: "ws://127.0.0.1:1/v1 read" })], "127").map((item) => item.id), ["h"]);
  assert.deepEqual(rank(panes, "sandbox").map((item) => item.id), ["w2:p11"]);
  assert.deepEqual(rank(panes, "zulu").map((item) => item.id), ["w2:p11"]);
});

test("every word must match; one missing word drops the item", () => {
  assert.deepEqual(rank(panes, "sample 1").map((item) => item.id), ["w1:p1", "w1:p2"]);
  assert.deepEqual(rank(panes, "sample 5").map((item) => item.id), []);
  assert.deepEqual(rank(panes, "zulu sandbox 2").map((item) => item.id), ["w2:p11"]);
});

test("matching is accent- and case-insensitive", () => {
  assert.deepEqual(rank([entry("v", "Tới Workbench")], "toi").map((item) => item.id), ["v"]);
  assert.deepEqual(rank([entry("v", "Tới Workbench")], "TỚI").map((item) => item.id), ["v"]);
  assert.deepEqual(rank(panes, "ZULU").map((item) => item.id), ["w2:p11"]);
});
