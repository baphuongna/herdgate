/*
 * The colour style (Settings → General): `tavrix` paints the vendor's own neutral tokens — the look
 * the Catalog shows — and `herdview` the warm amber palette the app shipped with. These pin the pref,
 * what lands on <html>, and that both stylesheets give every colour token a value on both themes.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { COLOUR_STYLES, applyChrome, styleOf, type Chrome } from "../src/lib/client/back-layers.ts";

const chrome = (over: Partial<Chrome> = {}): Chrome => ({ theme: "dark", density: "cozy", uiScale: 100, palette: null, style: "tavrix", ...over });

function fakeRoot() {
  const props = new Map<string, string>();
  return {
    dataset: {} as Record<string, string | undefined>,
    style: {
      fontSize: "",
      setProperty: (k: string, v: string) => { props.set(k, v); },
      removeProperty: (k: string) => { props.delete(k); },
      get length() { return props.size; },
      item: (i: number) => [...props.keys()][i] ?? "",
    },
  };
}

describe("colour style pref", () => {
  test("defaults to the vendor's own look, and only accepts the two styles", () => {
    assert.deepEqual([...COLOUR_STYLES], ["tavrix", "herdview"]);
    assert.equal(styleOf(undefined), "tavrix");
    assert.equal(styleOf("neon"), "tavrix");
    assert.equal(styleOf("confluence"), "tavrix", "legacy stored style maps to TavrixUI");
    assert.equal(styleOf("herdview"), "herdview");
  });

  test("applyChrome marks <html> with the chosen style next to the theme", () => {
    const root = fakeRoot();
    applyChrome(chrome({ style: "herdview", theme: "light" }), true, root);
    assert.equal(root.dataset["style"], "herdview");
    assert.equal(root.dataset["theme"], "light");
    applyChrome(chrome(), true, root);
    assert.equal(root.dataset["style"], "tavrix");
  });
});

describe("colour style stylesheets", () => {
  const base = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
  const themes = readFileSync(new URL("../src/styles/themes.css", import.meta.url), "utf8");
  // The colour tokens the app's own CSS reads without a fallback: each must exist in every style × theme.
  const COLOUR_TOKENS = [
    "--aui-page", "--aui-surface", "--aui-subtle", "--aui-border", "--aui-border-strong", "--aui-ink", "--aui-muted",
    "--aui-placeholder", "--aui-primary", "--aui-on-primary", "--aui-focus", "--aui-info", "--aui-success",
    "--aui-warning", "--aui-danger", "--aui-signal-on", "--aui-shadow-card", "--aui-shadow-popover",
  ];
  const block = (css: string, selector: string): string => {
    const at = css.indexOf(`${selector} {`);
    assert.ok(at >= 0, `missing block ${selector}`);
    return css.slice(at, css.indexOf("\n}", at));
  };
  const cases: [string, string][] = [
    ["tavrix dark (:root)", block(base, ":root")],
    ["tavrix light", block(themes, 'html[data-theme="light"]')],
    ["herdview dark", block(themes, 'html[data-style="herdview"]:not([data-theme="light"])')],
    ["herdview light", block(themes, 'html[data-style="herdview"][data-theme="light"]')],
  ];
  for (const [name, css] of cases) {
    test(`${name} defines every colour token`, () => {
      const missing = COLOUR_TOKENS.filter((token) => !new RegExp(`${token}\\s*:`).test(css));
      assert.deepEqual(missing, []);
    });
  }

  test("the tavrix side uses the vendor's neutral ink and blue focus, not the amber accent", () => {
    const dark = block(base, ":root");
    assert.match(dark, /--aui-focus:\s*rgba\(77, 141, 255, 0\.8\)/);
    assert.doesNotMatch(dark, /#f0a830/i);
  });
});
