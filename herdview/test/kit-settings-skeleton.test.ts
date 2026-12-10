/*
 * Kit recipe 26 — SettingsSkeleton (2026-12-10 TavrixUI rebuild, W-settings): the Settings page's shape
 * while its own chunk is on the wire, learned from `screens/settings-general/settings-layout.tsx` at
 * TavrixUI `main` 7a8b511 — the labels stay (:108, *"labels don't load, so they stay"*) and the control
 * is a ghost of its real size (:198).
 *
 * Herdview's labels and bodies ship in one chunk, so what can stay is what the entry already holds:
 * the section list (SECTION_META) and the open section's title and note. Rendered through Vite's SSR
 * transform, like kit-recipes-r4/r5, so the aliases and the real i18n are what is checked.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer, type ViteDevServer } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const appRoot = fileURLToPath(new URL("..", import.meta.url));
let vite: ViteDevServer;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- modules loaded through Vite SSR are untyped here
let kit: Record<string, any>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as above
let backLayers: Record<string, any>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as above
let i18n: Record<string, any>;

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
  kit = await vite.ssrLoadModule("/src/components/kit/index.ts");
  backLayers = await vite.ssrLoadModule("/src/lib/client/back-layers.ts");
  i18n = await vite.ssrLoadModule("/src/lib/i18n.ts");
});

after(async () => {
  await vite?.close();
});

const count = (html: string, pattern: RegExp) => (html.match(pattern) ?? []).length;
const render = (props: Record<string, unknown>) => renderToStaticMarkup(createElement(kit.SettingsSkeleton, props));

describe("recipe 26 — SettingsSkeleton", () => {
  const meta = () => backLayers.SECTION_META as { id: string; label: string; desc: string }[];
  const skeleton = () => render({ sections: meta(), title: "set4.section.general", description: "set4.section.general.desc", label: "Settings" });

  test("one status region, busy, named; the page it is not yet", () => {
    const html = skeleton();
    const root = /<div[^>]*>/.exec(html)![0];
    assert.match(root, /class="hv-set4 hv-setsk"/, "the page's own grid class, so the layout rules apply");
    assert.match(root, /role="status"/);
    assert.match(root, /aria-busy="true"/);
    assert.match(root, /aria-label="Settings"/);
    assert.match(root, /data-testid="s8-settings-skeleton"/);
  });

  test("every section label is the real word from SECTION_META, and nothing in the pending page can be tabbed into", () => {
    const html = skeleton();
    const labels = [...html.matchAll(/<span class="hv-set4-nav__text"><span>([^<]*)</g)].map((m) => m[1]!.replace(/&amp;/g, "&").replace(/&#x27;/g, "'"));
    // The skeleton translates each SECTION_META label key, so the words are the dictionary's, not the key names.
    const expected = meta().map((item) => i18n.translate("en", item.label));
    assert.deepEqual(labels, expected, "the eight labels, in order, straight from the entry chunk");
    assert.deepEqual(labels, ["General", "Terminal", "Notifications", "Machines & connection", "Keyboard", "Quick replies", "Data", "About"]);
    assert.equal(count(html, /<button|<input|<select|<option|<a /g), 0, "no control at all: the pending page is not a form");
    assert.equal(count(html, /role="(?!status)[a-z]+"/g), 0, "the region's own role is the only one");
    // The first section is the one the page opens on, so it is the current row and no row is a button.
    assert.equal(count(html, /aria-current="page"/g), 1);
    assert.match(html, /data-section="appearance"[^>]*aria-current="page"/);
  });

  test("the open section's title and note are the caller's, in the page's own heading slots", () => {
    const html = render({ sections: meta(), title: "set4.section.keyboard", description: "set4.section.keyboard.desc", label: "Cài đặt" });
    assert.match(html, /<h2 class="hv-set4-main__title">Keyboard<\/h2>/);
    assert.match(html, /<p class="hv-set4-hint">Touch key row and every shortcut<\/p>/);
    assert.match(html, /aria-label="Cài đặt"/);
    assert.doesNotMatch(html, /undefined|NaN/);
  });

  test("the ghosts are seven aria-hidden rows, one per shape, each in a real row's control slot", () => {
    const html = skeleton();
    assert.equal(count(html, /<div class="hv-setting-row" data-skel="" aria-hidden="true">/g), 7, "seven rows");
    assert.equal(count(html, /class="hv-setsk__line" data-width="/g), 7, "one label bar each");
    assert.equal(count(html, /class="hv-setsk__ghost" data-shape="/g), 7, "one ghost control each");
    const shapes = [...html.matchAll(/data-shape="(\w+)"/g)].map((m) => m[1]);
    assert.deepEqual(shapes, ["segmented", "actions", "number", "segmented", "number", "switch", "actions"], "the shapes the real sections use");
    assert.equal(count(html, /hv-settings-section__rows/g), 1, "the rows keep the one card the page draws");
    // The last thing in the region is a ghost, never a word a screen reader would read twice.
    assert.match(html.trimEnd(), /<\/div><\/section><\/div><\/div><\/div>$/);
  });

  test("a section with no note draws no empty line", () => {
    const html = render({ sections: meta(), title: "set4.section.data", label: "Settings" });
    assert.equal(count(html, /hv-set4-hint/g), 0);
  });
});
