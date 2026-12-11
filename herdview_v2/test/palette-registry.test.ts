// Ticket 11: the command palette's registry. Tickets 08 and 09 hand over arrays; the shell lists what is registered.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clearPaletteSources,
  filterPaletteActions,
  listPaletteActions,
  registerPaletteActions,
  subscribePalette,
  type PaletteAction,
} from "../src/lib/client/palette-registry.ts";

const act = (id: string, over: Partial<PaletteAction> = {}): PaletteAction => ({ id, group: "go", labelKey: "nav.settings", run: () => {}, ...over });
const say = (key: string): string => key;

test("registered actions are listed, grouped order first, then registration order", () => {
  clearPaletteSources();
  registerPaletteActions("a", [act("a.one", { group: "settings" }), act("a.two", { group: "agents" })]);
  registerPaletteActions("b", [act("b.one", { group: "go" })]);
  assert.deepEqual(listPaletteActions().map((item) => item.id), ["b.one", "a.two", "a.one"]);
});

test("the returned function removes that source and only that source", () => {
  clearPaletteSources();
  const off = registerPaletteActions("a", [act("a.one")]);
  registerPaletteActions("b", [act("b.one")]);
  off();
  assert.deepEqual(listPaletteActions().map((item) => item.id), ["b.one"]);
  off(); // a second call is harmless
  assert.equal(listPaletteActions().length, 1);
});

test("registering a source again replaces it (a hot reload or a remount never doubles an entry)", () => {
  clearPaletteSources();
  registerPaletteActions("a", [act("a.one")]);
  registerPaletteActions("a", [act("a.two")]);
  assert.deepEqual(listPaletteActions().map((item) => item.id), ["a.two"]);
});

test("a duplicate id across sources keeps the first and is reported, never thrown", () => {
  clearPaletteSources();
  const seen: string[] = [];
  registerPaletteActions("a", [act("x")]);
  registerPaletteActions("b", [act("x")], { onDuplicate: (id) => seen.push(id) });
  assert.equal(listPaletteActions().length, 1);
  assert.deepEqual(seen, ["x"]);
});

test("a lazy source is read at list time, so an action can follow state", () => {
  clearPaletteSources();
  let open = false;
  registerPaletteActions("lazy", () => (open ? [act("later")] : []));
  assert.equal(listPaletteActions().length, 0);
  open = true;
  assert.deepEqual(listPaletteActions().map((item) => item.id), ["later"]);
});

test("`when` hides an action that does not apply now", () => {
  clearPaletteSources();
  registerPaletteActions("a", [act("yes", { when: () => true }), act("no", { when: () => false })]);
  assert.deepEqual(listPaletteActions().map((item) => item.id), ["yes"]);
});

test("a source that throws while listing is skipped; the rest still list", () => {
  clearPaletteSources();
  registerPaletteActions("bad", () => { throw new Error("boom"); });
  registerPaletteActions("ok", [act("ok.one")]);
  assert.deepEqual(listPaletteActions().map((item) => item.id), ["ok.one"]);
});

test("subscribers hear register and unregister", () => {
  clearPaletteSources();
  let calls = 0;
  const stop = subscribePalette(() => { calls += 1; });
  const off = registerPaletteActions("a", [act("a.one")]);
  off();
  stop();
  registerPaletteActions("b", [act("b.one")]);
  assert.equal(calls, 2);
});

test("filter matches label words and keywords, case-insensitively; empty query returns everything", () => {
  const items = [act("one", { labelKey: "nav.settings", keywords: ["preferences"] }), act("two", { labelKey: "app.name" })];
  const t = (key: string): string => (key === "nav.settings" ? "Settings" : "Herdview");
  assert.equal(filterPaletteActions(items, "", t).length, 2);
  assert.deepEqual(filterPaletteActions(items, "SETT", t).map((item) => item.id), ["one"]);
  assert.deepEqual(filterPaletteActions(items, "prefer", t).map((item) => item.id), ["one"]);
  assert.deepEqual(filterPaletteActions(items, "zzz", t), []);
  assert.deepEqual(filterPaletteActions(items, "  herd ", say).map((item) => item.id), []);
});
