// node --test packages/go-to/mods/go-to/fieldkeys.test.mjs
// watch() runs on every draw of the mod: it reads the keymap at most every WATCH_EVERY, and still
// installs the mod's keys again after keys.json changed. The same file is in four other mods.
import test from "node:test";
import assert from "node:assert/strict";
import { functionsFrom } from "../../../../docs/tests/mod-view.mjs";

const load = () => {
  let now = 1_000_000, map = [{ section: "mod:go-to > Input", keys: "down", action: "go-to.next" }];
  const installed = [];
  const Date2 = class extends Date { static now() { return now; } };
  const cx = { bind_keys: (list) => { installed.push(list); return list.length; }, sleep: async () => {} };
  const f = functionsFrom(new URL("./fieldkeys.js", import.meta.url), {
    Date: Date2, console,
    keys: () => map,
  }, ["bind", "watch"]);
  return { f, cx, installed, set now(v) { now = v; }, set map(v) { map = v; }, get now() { return now; } };
};

test("the keys are installed once, and a draw reads the keymap again only after WATCH_EVERY", async () => {
  const h = load();
  h.f.bind("go-to", h.cx);
  assert.deepEqual(JSON.parse(JSON.stringify(h.installed[0])), [{ keystroke: "down", action: "go-to.next", context: "mod == go-to > Input" }]);
  h.cx.spawn = () => assert.fail("nothing to install again");
  h.f.watch("go-to", h.cx);
  // keys.json changes, and the person draws the mod before the pause is over: seen after it.
  h.map = [{ section: "mod:go-to > Input", keys: "ctrl-n", action: "go-to.next" }];
  h.now += 1000;
  h.f.watch("go-to", h.cx);
  let ran = null;
  h.cx.spawn = (fn) => { ran = fn; };
  h.now += 501;
  h.f.watch("go-to", h.cx);
  assert.ok(ran, "installed again, a step later");
  await ran(h.cx);
  assert.equal(h.installed.length, 2);
  assert.equal(h.installed[1][0].keystroke, "ctrl-n");
});
