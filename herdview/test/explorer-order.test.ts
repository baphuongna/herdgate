/*
 * O10-1: ten Spaces per machine, the rest behind one button. `limitSpaces` is the pure window; the
 * button is rendered through Vite's SSR so its accessible contract (role, aria-expanded, name) is
 * checked without a browser — the frame itself is proved in test/ui/explorer-activity-firefox.mjs.
 */

import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer, type ViteDevServer } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { limitSpaces } from "../src/lib/client/explorer-model.ts";
import { loadLang, messageKeys, translate } from "../src/lib/i18n.ts";

// O8-3c: Vietnamese is its own chunk; the parity check below reads it, so bring it in first.
await loadLang("vi");

const appRoot = fileURLToPath(new URL("..", import.meta.url));
let vite: ViteDevServer;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- modules loaded through Vite SSR are untyped here
let more: Record<string, any>;

before(async () => {
  vite = await createServer({
    root: appRoot,
    configFile: false,
    plugins: [react()],
    logLevel: "error",
    server: { middlewareMode: true, hmr: false },
    optimizeDeps: { noDiscovery: true },
    resolve: {
      alias: [
        { find: /^@tavrix\//, replacement: `${appRoot}vendor/tavrix/code/` },
        { find: /^@\//, replacement: `${appRoot}src/` },
      ],
    },
  });
  more = await vite.ssrLoadModule("/src/components/explorer/MoreSpaces.tsx");
});

after(async () => {
  await vite?.close();
});

const spaces = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `ws:w${i + 1}`, label: `Space ${i + 1}` }));

test("O10 window: nine or ten Spaces are drawn whole, with no button", () => {
  for (const n of [0, 1, 9, 10]) {
    const window = limitSpaces(spaces(n), false);
    assert.equal(window.rows.length, n, `${n} Spaces`);
    assert.equal(window.more, 0, `${n} Spaces hide nothing`);
  }
});

test("O10 window: eleven Spaces draw ten and hide one; the hidden row has no DOM to be found in", () => {
  const window = limitSpaces(spaces(11), false);
  assert.deepEqual(window.rows.map((node) => node.id), spaces(10).map((node) => node.id));
  assert.equal(window.more, 1);
  const twelve = limitSpaces(spaces(12), false);
  assert.equal(twelve.rows.length, 10);
  assert.equal(twelve.more, 2);
});

test("O10 window: opening it draws every row, and the count it would hide stays the same", () => {
  const open = limitSpaces(spaces(12), true);
  assert.equal(open.rows.length, 12);
  assert.equal(open.more, 2, "the button still knows how many it shows");
  assert.equal(limitSpaces(spaces(10), true).more, 0, "ten Spaces never grow a button");
});

test("O10 window: rows that are not Spaces do not take a slot and are never cut", () => {
  const nodes = [{ id: "hc", label: "herdr-core" }, ...spaces(12), { id: "s5:background", label: "Background" }];
  const window = limitSpaces(nodes, false);
  assert.deepEqual(window.rows.map((node) => node.id), ["hc", ...spaces(10).map((node) => node.id), "s5:background"]);
  assert.equal(window.more, 2);
});

test("O10 window: a filter that leaves fewer rows than the limit grows no button", () => {
  // The window is applied to the rows the tree actually has, so a search narrows it with the list.
  assert.equal(limitSpaces(spaces(3), false).more, 0);
});

const render = (props: { count: number; expanded: boolean }) =>
  renderToStaticMarkup(createElement(more.MoreSpaces, { ...props, onToggle: () => {} }));

test("O10 button: it is a real button with role=button, an expanded state and a name", () => {
  const closed = render({ count: 2, expanded: false });
  assert.match(closed, /<button[^>]*type="button"/, "a native button, so Enter and Space work without a key handler");
  assert.match(closed, /role="button"/);
  assert.match(closed, /aria-expanded="false"/);
  assert.match(closed, /data-testid="x4-more-spaces"/);
  assert.match(closed, /aria-description="Show 2 more spaces"/, "the description explains the visible name");
  const open = render({ count: 2, expanded: true });
  assert.match(open, /aria-expanded="true"/);
});

test("O10 button: the face reads the count when closed and a plain close word when open", () => {
  const nodes = spaces(11);
  for (const expanded of [false, true, false]) {
    const { rows, more } = limitSpaces(nodes, expanded);
    assert.equal(rows.length, expanded ? 11 : 10);
    assert.match(render({ count: more, expanded }), expanded ? />Less</ : />More 1</);
  }
});

test("O10 i18n: More/Less exist in both languages with the same placeholders", () => {
  const keys = messageKeys("en");
  for (const key of ["explorer.moreSpaces", "explorer.fewerSpaces", "explorer.moreSpacesAria"] as const) {
    assert.ok(keys.includes(key), `${key} is in the key space`);
    assert.ok(messageKeys("vi").includes(key), `${key} is in the Vietnamese table too`);
    assert.notEqual(translate("vi", key, { n: 2 }), translate("en", key, { n: 2 }), `${key} is translated`);
  }
  assert.equal(translate("en", "explorer.moreSpaces", { n: 3 }), "More 3");
  assert.equal(translate("vi", "explorer.moreSpaces", { n: 3 }), "Thêm 3");
  assert.equal(translate("vi", "explorer.fewerSpaces"), "Thu gọn");
});
