import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (rel: string): string => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

// --aui-page in the dark (default) block and in the light block of tokens.css.
function pageTokens(): { dark: string; light: string } {
  const css = read("src/app/tokens.css");
  const all = [...css.matchAll(/--aui-page:\s*(#[0-9a-fA-F]{3,8})/g)].map((m) => m[1].toLowerCase());
  assert.ok(all.length >= 2, "tokens.css must define --aui-page for both themes");
  return { dark: all[0], light: all[1] };
}

test("layout theme-color mirrors the --aui-page tokens", () => {
  const { dark, light } = pageTokens();
  const layout = read("src/app/layout.tsx");
  assert.ok(layout.includes(`THEME_COLOR_DARK = "${dark}"`), `dark theme-color must be ${dark}`);
  assert.ok(layout.includes(`THEME_COLOR_LIGHT = "${light}"`), `light theme-color must be ${light}`);
});

test("manifest and offline page use the dark page colour", () => {
  const { dark } = pageTokens();
  assert.ok(read("public/manifest.webmanifest").includes(`"theme_color": "${dark}"`));
  assert.ok(read("public/offline.html").includes(`name="theme-color" content="${dark}"`));
});
