// Ticket 12, memo item 4 (brand): the operator login page uses TavrixUI's own `--aui-*` token values, not v1's amber.
// The page is an inline string in server/operator.ts and cannot read src/app/tokens.css, so it carries a copy of the
// tokens it uses. This test holds each copy to tokens.css (dark `:root`, light under `prefers-color-scheme: light`).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (rel: string): string => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
const norm = (value: string): string => value.trim().toLowerCase().replace(/\s+/g, "");

function declarations(block: string): Map<string, string> {
  return new Map([...block.matchAll(/(--aui-[a-z-]+)\s*:\s*([^;}]+)/g)].map((m) => [m[1]!, norm(m[2]!)]));
}

function tokenBlocks(): { dark: Map<string, string>; light: Map<string, string> } {
  const css = read("src/app/tokens.css");
  const lightAt = css.indexOf('[data-theme="light"] {');
  assert.ok(lightAt > 0, "tokens.css has a light block");
  return { dark: declarations(css.slice(0, lightAt)), light: declarations(css.slice(lightAt)) };
}

function loginStyle(): { dark: Map<string, string>; light: Map<string, string>; css: string } {
  const source = read("server/operator.ts");
  const css = /const HTML = `[^`]*<style>([^<]*)<\/style>/.exec(source)?.[1];
  assert.ok(css, "server/operator.ts has the login page's inline <style>");
  const media = /@media \(prefers-color-scheme:\s*light\)\s*\{(.*?\})\s*\}/.exec(css);
  assert.ok(media, "the login page has a light block under prefers-color-scheme");
  return { dark: declarations(css.slice(0, media.index)), light: declarations(media[1]!), css };
}

test("operator login: every --aui-* value it carries equals tokens.css, in both themes", () => {
  const tokens = tokenBlocks();
  const login = loginStyle();
  assert.ok(login.dark.size >= 8, "the dark block defines the tokens the page reads");
  assert.deepEqual([...login.light.keys()].sort(), [...login.dark.keys()].sort(), "light redefines every token dark defines");
  for (const theme of ["dark", "light"] as const) {
    for (const [name, value] of login[theme]) assert.equal(value, tokens[theme].get(name), `${theme} ${name}`);
  }
});

test("operator login: the rules read only --aui-* tokens (no colour literal), and no v1 amber is left", () => {
  const { css } = loginStyle();
  const rules = css.replace(/--aui-[a-z-]+\s*:[^;}]+[;]?/g, "");
  assert.doesNotMatch(rules, /#[0-9a-f]{3,8}\b|rgba?\(|oklch\(/i, "colours come through var(--aui-*) only");
  for (const v1 of ["#12100e", "#f2ebdf", "#211e1a", "#3e3830", "#c1b6a6", "#6b6258", "#f0a830", "#1b1407"]) {
    assert.ok(!css.toLowerCase().includes(v1), `v1 amber colour ${v1} is gone`);
  }
  const used = new Set([...rules.matchAll(/var\((--aui-[a-z-]+)\)/g)].map((m) => m[1]));
  const defined = new Set(loginStyle().dark.keys());
  assert.deepEqual([...used].filter((name) => !defined.has(name)), [], "every token the rules read is defined on the page");
});
