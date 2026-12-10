// Kit recipe 25 (2026-12-10 TavrixUI rebuild, the Catalog's Docs pane): the pure helpers, and one static render of
// ItemDocs through Vite's SSR transform (the app's aliases, the vendored sources), so the recipe's contract — the
// sections and their order, what is not drawn, the words, the roles — is checked without a browser. Same harness as
// kit-recipes-r4/r5.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, describe, test } from "node:test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer, type ViteDevServer } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const appRoot = fileURLToPath(new URL("..", import.meta.url));
let vite: ViteDevServer;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- modules loaded through Vite SSR are untyped here
let kit: Record<string, any>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- modules loaded through Vite SSR are untyped here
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
  i18n = await vite.ssrLoadModule("/src/lib/i18n.ts");
  await i18n.setLang("vi");
});

after(async () => {
  await vite?.close();
});

const render = (element: ReactElement) => renderToStaticMarkup(element);
const count = (html: string, pattern: RegExp) => (html.match(pattern) ?? []).length;
const docs = JSON.parse(readFileSync(new URL("../vendor/tavrix/docs.json", import.meta.url), "utf8")) as Record<string, Record<string, unknown>>;

const full = {
  whenToUse: ["Any action a user triggers"],
  whenNotToUse: [{ text: "Navigation to another page", link: { key: "components/breadcrumb", label: "Breadcrumb" } }, { text: "Switching between views" }],
  usage: 'import { Button } from "@/components/ui/button";',
  props: [{ name: "variant", type: '"primary" | "ghost"', default: '"primary"', description: "Primary or ghost" }, { name: "asChild", type: null, default: null, description: "" }],
  accessibility: ["The label is read"],
  keyboard: ["Enter / Space: Activate the button", "Esc: Close the menu"],
  responsive: ["Dark mode built in"],
  motion: ["Pressing scales to 97%"],
  requirements: ["React 19"],
  notesForAi: ["Prefer the kit recipe"],
  related: [{ key: "components/chat-composer", label: "Chat Composer" }],
};
const bare = {
  whenToUse: [], whenNotToUse: [], usage: "", props: [], accessibility: [], keyboard: [], responsive: [], motion: [],
  requirements: [], notesForAi: [], related: [],
};
const element = (doc: typeof full, extra: Record<string, unknown> = {}) =>
  createElement(kit.ItemDocs, { doc, importPath: "@tavrix/components/button", onOpen: () => {}, testId: "docs", ...extra });

describe("recipe 25 — ItemDocs helpers", () => {
  test("splitKeys reads the vendor's key lines — keys, a colon, what they do — and leaves prose alone", () => {
    assert.deepEqual(kit.splitKeys("Enter / Space: Activate the button"), { combos: ["Enter", "Space"], text: "Activate the button" });
    assert.deepEqual(kit.splitKeys("Home / End: Jump to the first or last entry"), { combos: ["Home", "End"], text: "Jump to the first or last entry" });
    assert.deepEqual(kit.splitKeys("Shift + Enter: Starts a new line"), { combos: ["Shift + Enter"], text: "Starts a new line" });
    // Ranges and key words are key-like enough to become chips; the text after the colon stays whole.
    assert.deepEqual(kit.splitKeys("A–Z: Jump to the next item that starts with what you type"), { combos: ["A–Z"], text: "Jump to the next item that starts with what you type" });
    assert.deepEqual(kit.splitKeys("Shift F10 / Context menu key: The context menu"), { combos: ["Shift F10", "Context menu key"], text: "The context menu" });
    assert.equal(kit.splitKeys("Press Enter to submit"), null, "no colon");
    assert.equal(kit.splitKeys("The caret moves to the field and the placeholder disappears: Enter opens it"), null, "a colon too far in");
    assert.equal(kit.splitKeys("Use the arrow keys: …"), null, "words before the colon");
    assert.equal(kit.splitKeys("Enter: "), null, "nothing after the colon");
  });

  test("keyCombos names the keys the vendor's kbd draws — glued glyphs, spellings, two words for one key — and refuses what is not a key", () => {
    assert.deepEqual(kit.keyCombos("Enter"), [["enter"]]);
    assert.deepEqual(kit.keyCombos("Shift + Enter"), [["shift", "enter"]]);
    assert.deepEqual(kit.keyCombos("Shift Enter"), [["shift", "enter"]]);
    assert.deepEqual(kit.keyCombos("⌘K"), [["cmd", "k"]]);
    assert.deepEqual(kit.keyCombos("⇧⌘Z"), [["shift", "cmd", "z"]]);
    assert.deepEqual(kit.keyCombos("⌘["), [["cmd", "["]]);
    assert.deepEqual(kit.keyCombos("⌘Enter"), [["cmd", "enter"]]);
    assert.deepEqual(kit.keyCombos("Escape"), [["esc"]]);
    assert.deepEqual(kit.keyCombos("ArrowLeft"), [["left"]]);
    assert.deepEqual(kit.keyCombos("Page Up"), [["pageup"]]);
    assert.deepEqual(kit.keyCombos("F2"), [["F2"]], "a function key keeps its capital");
    assert.deepEqual(kit.keyCombos("/"), [["/"]], "a punctuation key on its own");
    assert.deepEqual(kit.keyCombos("+"), [["+"]], "the plus key is not a separator");
    // Alternatives written in one run: each key with the shared modifiers.
    assert.deepEqual(kit.keyCombos("← →"), [["left"], ["right"]]);
    assert.deepEqual(kit.keyCombos("Alt ←"), [["alt", "left"]]);
    assert.deepEqual(kit.keyCombos("Shift ↑ ↓"), [["shift", "up"], ["shift", "down"]]);
    assert.equal(kit.keyCombos("Shift + arrows"), null, "a word is not a key");
    assert.equal(kit.keyCombos("A–Z"), null, "a range stays as written");
    assert.equal(kit.keyCombos("Context menu key"), null);
    assert.equal(kit.keyCombos("Any character"), null);
  });

  test("every keyboard line in the image splits, and every run either becomes chips or is shown as written", () => {
    let lines = 0, chips = 0, verbatim = 0;
    for (const doc of Object.values(docs)) {
      for (const line of (doc.keyboard as string[] | undefined) ?? []) {
        const split = kit.splitKeys(line);
        assert.ok(split, `splits: ${line}`);
        assert.ok(split.text.length > 0, line);
        for (const combo of split.combos) {
          const keys = kit.keyCombos(combo);
          if (keys) { chips++; assert.ok(keys.every((comboKeys: string[]) => comboKeys.length >= 1), combo); } else verbatim++;
        }
        lines++;
      }
    }
    assert.ok(lines > 800, `the image's keyboard lines were read (${lines})`);
    assert.ok(chips > 1300 && verbatim >= 28, `${chips} runs become chips, ${verbatim} stay as written`);
  });
});

describe("recipe 25 — ItemDocs render", () => {
  test("the sections keep one order, each under the kit heading, and an empty one is not drawn", async () => {
    await i18n.setLang("en");
    const html = render(element(full));
    const order = [...html.matchAll(/<h3 class="hv-sechead__label"><span class="hv-sechead__text">([^<]*)<\/span>/g)].map((match) => match[1]!);
    assert.deepEqual(order, ["When to use", "When not to use", "Usage", "Props", "Accessibility", "Keyboard", "Responsive", "Motion", "Requirements", "Notes for agents", "Related"]);
    assert.equal(count(html, /<section class="hv-docs__section"/g), 11, "one region per section");
    assert.equal(count(html, /class="ui-sepc hv-sechead__rule"/g), 11, "the kit heading above every section");
    const bareHtml = render(element(bare));
    assert.equal(bareHtml, '<div class="hv-docs" data-testid="docs"></div>', "nothing to say: nothing drawn, no empty headings");
  });

  test("usage: the snippet in one focusable block, a Copy button, and the note that names this app's import path", async () => {
    await i18n.setLang("en");
    const html = render(element(full));
    const block = /<pre[^>]*aria-label="Usage"[^>]*><code>([\s\S]*?)<\/code><\/pre>/.exec(html);
    assert.ok(block, "the snippet is a pre with code");
    assert.equal(block[1], full.usage.replaceAll('"', "&quot;"), "the snippet is escaped and shown whole");
    assert.match(html, /<pre[^>]*tabindex="0"[^>]*dir="ltr"/);
    assert.equal(count(html, /<button type="button" class="hv-docs__copy"[^>]*><span role="status">Copy<\/span><\/button>/g), 1);
    assert.match(html, /<p class="hv-docs__note">The paths in this snippet are TavrixUI&#x27;s own\. In Herdview a kit recipe imports <code>@tavrix\/components\/button<\/code> and a screen takes the recipe\.<\/p>/);
    const withoutUsage = render(element({ ...full, usage: "" }));
    assert.doesNotMatch(withoutUsage, /hv-docs__copy|hv-docs__code|hv-docs__note/, "no snippet: no copy button, no note");
  });

  test("props: a text table with named columns, the count in the heading, a missing type or default said in words", async () => {
    await i18n.setLang("en");
    const html = render(element(full));
    assert.match(html, /<h3 class="hv-sechead__label"><span class="hv-sechead__text">Props<\/span><span class="hv-sechead__count"> 2<\/span><\/h3>/);
    assert.deepEqual([...html.matchAll(/<th scope="col">([^<]*)<\/th>/g)].map((match) => match[1]), ["Name", "Type", "Default", "Description"]);
    assert.match(html, /<table class="hv-docs__props"><caption class="ui-kbdc__sr">Props<\/caption>/);
    assert.equal(count(html, /<tr>/g), 3, "the head and two props");
    assert.match(html, /<td data-label="Type"><code>&quot;primary&quot; \| &quot;ghost&quot;<\/code><\/td>/);
    assert.match(html, /<td data-label="Default"><code>&quot;primary&quot;<\/code><\/td>/);
    assert.match(html, /<td data-label="Type"><\/td>/, "no type: an empty cell, in a column that names itself when stacked");
    assert.match(html, /<td data-label="Default"><span class="hv-docs__none" aria-label="No default">—<\/span><\/td>/);
    // Every cell carries its column's name, for the stacked layout.
    assert.equal(count(html, /<td data-label="/g), 8);
  });

  test("keyboard: alternatives as key chips with a spoken «or» between them, the line's text after", async () => {
    await i18n.setLang("en");
    const html = render(element(full));
    assert.match(html, /<ul class="hv-docs__list hv-docs__list--keys"><li><span class="hv-docs__keys"><span class="hv-docs__combo"><kbd[^>]*data-size="md"[^>]*><span class="ui-kbdc__keys" aria-hidden="true"><span class="ui-kbdc__key">Enter<\/span><\/span><span class="ui-kbdc__sr">Enter<\/span><\/kbd><\/span><span class="hv-docs__combo"><span class="hv-docs__slash" aria-hidden="true">\/<\/span><span class="ui-kbdc__sr">or<\/span><kbd/);
    assert.equal(count(html, /<kbd /g), 3, "Enter, Space, Esc");
    assert.equal(count(html, /<span class="ui-kbdc__sr">or<\/span>/g), 1);
    assert.match(html, /<span class="hv-docs__linetext">Activate the button<\/span>/);
    assert.match(html, /<span class="hv-docs__linetext">Close the menu<\/span>/);
  });

  test("links to other items are buttons — under when not to use, and under related", async () => {
    await i18n.setLang("en");
    const html = render(element(full));
    assert.equal(count(html, /<button type="button" class="hv-docs__ref"[^>]*>/g), 2);
    assert.match(html, /<li>Navigation to another page<button type="button" class="hv-docs__ref"><svg[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/svg>Breadcrumb<\/button><\/li>/);
    assert.match(html, /<li>Switching between views<\/li>/, "a line without a link has no button");
    assert.match(html, /<ul class="hv-docs__refs"><li><button type="button" class="hv-docs__ref"><svg[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/svg>Chat Composer<\/button><\/li><\/ul>/);
  });

  test("every label goes through t(): the recipe draws no word of its own, and each key has an English and a Vietnamese one", async () => {
    const source = readFileSync(new URL("../src/components/kit/ItemDocs.tsx", import.meta.url), "utf8");
    // Comments gone, a run of letters between a `>` and a `<` is JSX text (arrows and generics carry `=` or `(`, which text here never does).
    assert.doesNotMatch(source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, ""), /(?<!=)>[^<>{}()"';=]*[A-Za-z][^<>{}()"';=]*</, "no literal text between two tags: every word comes from t() or from the data");
    const keys = [...new Set([...source.matchAll(/"(kit\.docs\.[A-Za-z]+)"/g)].map((match) => match[1]!))].sort();
    // "Props" is the word Vietnamese UI writing uses too.
    const SAME_IN_BOTH = new Set(["kit.docs.props"]);
    assert.equal(keys.length, 22, `the keys the recipe names (${keys.join(", ")})`);
    for (const key of keys) {
      const en = i18n.translate("en", key, {});
      const vi = i18n.translate("vi", key, {});
      assert.notEqual(en, key, `${key} has an English word`);
      assert.notEqual(vi, key, `${key} has a Vietnamese word`);
      if (!SAME_IN_BOTH.has(key)) assert.notEqual(en, vi, `${key} differs between the two languages`);
    }
    assert.equal(i18n.translate("vi", "kit.docs.whenToUse", {}), "Khi nào dùng");
    assert.equal(i18n.translate("vi", "kit.docs.keyboard", {}), "Bàn phím");
    assert.equal(i18n.translate("vi", "kit.docs.propDefault", {}), "Mặc định");
    assert.equal(i18n.translate("vi", "kit.docs.readAgain", {}), "Đọc lại");
    assert.equal(i18n.translate("en", "kit.docs.pathNoteLead", {}), "The paths in this snippet are TavrixUI's own. In Herdview a kit recipe imports");
    assert.equal(i18n.translate("vi", "kit.docs.pathNoteLead", {}), "Đường dẫn trong đoạn mã là của TavrixUI. Trong Herdview, recipe trong kit import");
  });

  test("the recipe's visually hidden text has a containing block of its own, and the inspector's scroll area keeps its gutter", () => {
    // The recipe reuses the vendor's `.ui-kbdc__sr` outside a `.ui-kbdc` (which is `position: relative` through `:has()`): absolutely
    // positioned with nothing positioned above it, its containing block was the page, and deep in a long document it made the page
    // scroll past the shell (measured 11/12/2026: scrollHeight 900 → 1 989 at 1440×900).
    const html = render(element(full));
    assert.match(html, /^<div class="hv-docs" data-testid="docs">/);
    assert.match(html, /<span class="ui-kbdc__sr">[^<]*<\/span>/, "the spoken word between two key chips");
    assert.match(html, /<caption class="ui-kbdc__sr">Props<\/caption>/, "the table's caption");
    const css = readFileSync(new URL("../src/styles/kit.css", import.meta.url), "utf8");
    assert.match(css, /\n\.hv-docs \{\n  position: relative;\n\}/, "a positioned root: the hidden text is contained, and clipped by the inspector's scroll area");
    // …which reserves its scrollbar's gutter, so nothing narrows when the documentation lands and the column starts to scroll.
    const view = readFileSync(new URL("../src/components/catalog/CatalogView.tsx", import.meta.url), "utf8");
    assert.match(view, /ref=\{inspector\} className="[^"]*\[scrollbar-gutter:stable\]/);
  });
});
