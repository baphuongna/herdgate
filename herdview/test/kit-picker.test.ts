// Kit recipe 5 — the Picker (src/components/kit/Picker.tsx): one render case that loads the
// component through Vite's dev transform (the app's aliases, the Free sources) and renders it to
// static markup, so the recipe's contract is checked without a browser: the combobox/listbox
// wiring, the groups, the active option, the fuzzy filtering and the prefix hint's <kbd>.
// The measured layout checks (26/40 rows, focus, Escape) live in test/ui/palette-firefox.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const appRoot = fileURLToPath(new URL("..", import.meta.url));

test("the Picker renders the command-menu contract: combobox, listbox, groups, fuzzy, prefix kbd", async () => {
  const vite = await createServer({
    root: appRoot,
    configFile: false,
    plugins: [react()],
    logLevel: "error",
    server: { middlewareMode: true, hmr: false },
    optimizeDeps: { noDiscovery: true },
    resolve: {
      alias: [
        { find: /^@confluence\//, replacement: `${appRoot}vendor/confluence/code/` },
        { find: /^@\//, replacement: `${appRoot}src/` },
      ],
    },
  });
  try {
    const { Picker } = await vite.ssrLoadModule("/src/components/kit/Picker.tsx");
    const groups = [
      { id: "panes", label: "Panes", items: [
        { id: "w1:p1", label: "pane 1", meta: "sample-app › 1" },
        { id: "w1:p2", label: "pane 2", meta: "sample-app › 1", keywords: "pi w1:p2" },
      ] },
      { id: "views", label: "Views", items: [{ id: "view:agents", label: "Go to Agents" }] },
    ];
    const html = renderToStaticMarkup(createElement(Picker, {
      open: true,
      title: "Command palette",
      ariaLabel: "Command palette",
      groups,
      onSelect: () => {},
      prefix: { ">": "Actions and views", "#": "Panes" },
      query: "p2",
      placeholder: "Search panes and actions",
    }));
    // The dialog names itself; the engine's combobox drives a real listbox.
    assert.match(html, /<dialog[^>]*role="dialog"[^>]*aria-label="Command palette"/);
    assert.match(html, /<input[^>]*role="combobox"[^>]*aria-expanded="true"/);
    const controls = /aria-controls="([^"]+)"/.exec(html)?.[1];
    assert.ok(controls, "the combobox controls its listbox");
    assert.match(html, new RegExp(`<div[^>]*id="${controls}"[^>]*role="listbox"`));
    assert.match(html, /role="group"[^>]*aria-label="Panes"/);
    // Fuzzy: "p2" keeps pane 2 (selected) and drops pane 1; the empty group disappears.
    assert.match(html, /role="option"[^>]*aria-selected="true"/);
    assert.match(html, /aria-activedescendant="[^"]*w1%3Ap2"/);
    assert.match(html, /sample-app › 1 › <\/span>pane 2/);
    assert.doesNotMatch(html, /pane 1</);
    assert.doesNotMatch(html, /aria-label="Views"/);
    // A prefix the caller registered shows its kbd hint; the ranking sees "#" as an empty needle,
    // so every group is still there.
    const prefixed = renderToStaticMarkup(createElement(Picker, {
      open: true, title: "Command palette", groups, onSelect: () => {}, query: "#", placeholder: "x",
      prefix: { ">": "Actions and views", "#": "Panes" },
    }));
    assert.match(prefixed, /<kbd[^>]*class="ui-kbdc[^"]*"[^>]*>#<\/kbd>/);
    assert.match(prefixed, /class="hv-palette-group-label"[^>]*><kbd[^>]*>#<\/kbd> Panes/);
    assert.match(prefixed, /pane 1</);
    assert.match(prefixed, /aria-label="Views"/);
  } finally {
    await vite.close();
  }
});
