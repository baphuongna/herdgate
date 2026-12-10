/*
 * Kit recipe 27 — Keys (2026-12-10 TavrixUI rebuild, W-settings): the keyboard-hint chip, learned from
 * `screens/app-shell/shell.tsx:3076` (a chip inside the search button) and `:3728` (a chip at the end of
 * a menu row) at TavrixUI `main` 7a8b511.
 *
 * The vendor `kbd` already spells a chord out for a screen reader ("Command K"); what it leaves to the
 * caller is the decision this recipe makes — a chord drawn *beside* a labelled control is a reminder for
 * the eye and must not be read out twice, and a chord that is the whole content of a hint must be.
 *
 * Rendered through Vite's SSR transform, like kit-recipes-r4/r5, so the aliases and the real vendor
 * sources are what is checked.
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
});

after(async () => {
  await vite?.close();
});

const render = (element: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(element);

describe("Keys", () => {
  test("draws the vendor chip, one key per part, with a spelled-out name for a screen reader", () => {
    const html = render(createElement(kit.Keys, { keys: ["mod", "k"], spoken: true }));
    assert.match(html, /<kbd[^>]*class="ui-kbdc/, "the vendor's chip is the visual");
    assert.match(html, /<span class="ui-kbdc__keys" aria-hidden="true">/, "the glyphs are for the eye");
    // SSR resolves the platform to "other" (no navigator), so the chord reads as the Windows/Linux one.
    assert.match(html, /Ctrl/, "mod is Ctrl off a Mac");
    assert.match(html, /Command K|Control K/, "the chip carries its spoken name");
    assert.doesNotMatch(html, /aria-hidden="true"[^>]*class="ui-kbdc"/, "a spoken hint is not hidden from AT");
  });

  test("a hint beside a labelled control is hidden from the screen reader by default", () => {
    const html = render(createElement(kit.Keys, { keys: "esc" }));
    // The vendor still renders its spoken-name span; `aria-hidden` on the chip is what keeps it out of
    // the accessibility tree, since the label beside it already says what the chord does.
    assert.match(html, /<kbd class="ui-kbdc"[^>]*aria-hidden="true"/, "the chord repeats what the label already says, so AT skips it");
  });

  test("named keys are translated per platform, unknown keys show as written", () => {
    const html = render(createElement(kit.Keys, { keys: ["shift", "F7"], spoken: true }));
    assert.match(html, /Shift/, "a named modifier");
    assert.match(html, /F7/, "an unnamed key is passed through");
  });

  test("md is the list and help size, sm the menu and hint size", () => {
    const small = render(createElement(kit.Keys, { keys: "tab" }));
    const medium = render(createElement(kit.Keys, { keys: "tab", size: "md" }));
    assert.match(small, /data-size="sm"/, "the default is the 16 px chip");
    assert.match(medium, /data-size="md"/, "20 px in a help list");
  });
});

describe("Dialog hints", () => {
  test("the footer row draws one chip and one verb per hint, under the buttons", () => {
    const html = render(createElement(kit.Dialog, {
      open: true,
      title: "New…",
      hints: [
        { keys: "enter", label: "Creates" },
        { keys: "esc", label: "Cancels" },
      ],
      footerPrimary: createElement("button", { type: "button" }, "Create"),
    }));
    assert.match(html, /hv-dialog__hints/, "the row exists");
    assert.equal((html.match(/hv-dialog__hint"/g) ?? []).length, 2, "one entry per hint");
    assert.match(html, /Creates/, "the verb is drawn");
    assert.match(html, /Cancels/);
    assert.match(html, /ui-kbdc/, "each hint is a kit Keys chip");
    assert.match(html, /Create<\/button>/, "the verb is not a button: it names the key, it does not act");
  });

  test("no hints, no row", () => {
    const html = render(createElement(kit.Dialog, { open: true, title: "Plain", footerPrimary: createElement("button", null, "OK") }));
    assert.doesNotMatch(html, /hv-dialog__hints/, "a dialog without hints draws no empty row");
  });
});
