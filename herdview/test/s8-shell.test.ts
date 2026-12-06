/*
 * Slice S8 unit checks: the shell's pure pieces, without a browser. The Firefox check
 * (test/ui/s8-shell-firefox.mjs) covers the rendered side; these pin the rules that must not drift —
 * i18n parity, the deep-link grammar, the palette import schema, the chrome resolving and the
 * history-layer accounting.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  loadLang, messageKeys, resolveLang, translate, type Lang, type MessageKey,
} from "../src/lib/i18n.ts";
// O8-3c: Vietnamese is its own chunk now — bring it in before the tests read it.
await loadLang("vi");
import {
  DENSITIES, THEME_PREFS, densityOf, explorerWidthOf, handlePopState, layerDepth, parseDeepLink, parsePalette, paneLink,
  pushLayer, resetLayers, resolveTheme, settingsLink, themeOf, tokenDeclaration, uiScaleOf, UI_SCALE_MAX, UI_SCALE_MIN,
  SETTINGS_SECTIONS, EXPLORER_DEFAULT, EXPLORER_MIN, EXPLORER_MAX,
} from "../src/lib/client/back-layers.ts";

/* ---------- i18n (I04) ---------- */

test("every key exists in English and Vietnamese, with no empty message", () => {
  const en = messageKeys("en");
  const vi = messageKeys("vi");
  assert.deepEqual(vi, en, "vi must define exactly the English key set");
  assert.ok(en.length > 60, `expected the shell's own key space, got ${en.length}`);
  for (const lang of ["en", "vi"] as const) {
    for (const key of messageKeys(lang)) {
      const text = translate(lang, key);
      assert.equal(typeof text, "string");
      assert.ok(text.trim().length > 0, `${lang}/${key} is empty`);
      assert.notEqual(text, key, `${lang}/${key} fell back to the key itself`);
    }
  }
});

test("no message carries a placeholder one language fills in and the other does not", () => {
  const placeholders = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? "").sort();
  for (const key of messageKeys("en")) {
    assert.deepEqual(placeholders(translate("vi", key)), placeholders(translate("en", key)), `placeholders differ for ${key}`);
  }
});

test("translate fills variables and leaves an unknown placeholder visible", () => {
  assert.equal(translate("en", "settings.noMatch", { q: "zzz" }), "No settings match “zzz”.");
  assert.equal(translate("vi", "settings.noMatch", { q: "zzz" }), "Không mục nào khớp “zzz”.");
  // A variable the message does not use, or a name it does not get, must not throw or vanish the text.
  assert.equal(translate("en", "settings.noMatch"), "No settings match “{q}”.");
  assert.equal(translate("en", "app.name", { unused: 1 }), "Herdview");
  // A key that does not exist at runtime still yields something addressable rather than undefined.
  assert.equal(translate("en", "no.such.key" as MessageKey), "no.such.key");
});

test("a language pref of en/vi wins; otherwise the browser tag decides", () => {
  assert.equal(resolveLang("vi", "en-US"), "vi");
  assert.equal(resolveLang("en", "vi-VN"), "en");
  for (const tag of ["vi", "vi-VN", "vi_vn", "VI"]) assert.equal(resolveLang("system", tag), "vi", tag);
  for (const tag of ["en-GB", "ko-KR", "ja-JP", "zh-CN", undefined, null]) assert.equal(resolveLang(null, tag), "en", String(tag));
  // An unknown stored value is not a language: fall through to the browser.
  assert.equal(resolveLang("klingon", "vi-VN"), "vi");
  // Every shipped language resolves to itself.
  for (const lang of ["en", "vi"] as Lang[]) assert.equal(resolveLang(lang, "en-US"), lang);
});

/* ---------- Deep links (D12) ---------- */

test("deep links parse panes and settings sections, and reject everything else", () => {
  assert.deepEqual(parseDeepLink("#pane=hc%3Aabc"), { kind: "pane", target: "hc:abc" });
  assert.deepEqual(parseDeepLink("#pane=tui:p1"), { kind: "pane", target: "tui:p1" });
  assert.deepEqual(parseDeepLink("pane=plain"), { kind: "pane", target: "plain" });
  assert.deepEqual(parseDeepLink("#settings"), { kind: "settings", section: null });
  assert.deepEqual(parseDeepLink("#settings/terminal"), { kind: "settings", section: "terminal" });
  // An unknown section falls back to the index instead of rendering nothing.
  assert.deepEqual(parseDeepLink("#settings/nope"), { kind: "settings", section: null });
  // Not deep links: no hash, an empty pane, another fragment, junk, extra path segments.
  for (const hash of ["", "#", "#pane=", "#workbench", "#PANE=x", "#panes=1"]) {
    assert.equal(parseDeepLink(hash), null, hash);
  }
  // An unknown *section* keeps a valid page link (the index), but an extra segment is not a page.
  assert.deepEqual(parseDeepLink("#settings/nope"), { kind: "settings", section: null });
  assert.equal(parseDeepLink("#settings/terminal/extra"), null);
  // A malformed escape is kept literally rather than throwing (it simply matches no pane).
  assert.deepEqual(parseDeepLink("#pane=%E0%A4%A"), { kind: "pane", target: "%E0%A4%A" });
  // The target is bounded so a long URL cannot become a lookup key or a DOM attribute.
  const long = parseDeepLink(`#pane=${"x".repeat(400)}`);
  assert.equal(long?.kind === "pane" ? long.target.length : 0, 256);
});

test("links and sections round-trip", () => {
  // D01: the link the app writes names the host by its fingerprint; the key is URL-encoded on the way out.
  const roundTrip = parseDeepLink(paneLink({ host: "local", key: "hc:a b" }));
  assert.equal(roundTrip?.kind === "host-pane" ? roundTrip.target : null, "hc:a b", "the key is URL-encoded on the way out");
  assert.match(paneLink({ host: "local", key: "hc:abc" }), /^#host=[0-9a-f]{12}&pane=hc%3Aabc$/);
  assert.equal(settingsLink(), "#settings");
  assert.equal(settingsLink("devices"), "#settings/devices");
  for (const section of SETTINGS_SECTIONS) {
    assert.deepEqual(parseDeepLink(settingsLink(section)), { kind: "settings", section });
  }
  assert.equal(new Set(SETTINGS_SECTIONS).size, SETTINGS_SECTIONS.length, "no duplicate section id");
});

/* ---------- Palette import schema (I05) ---------- */

test("a palette document is accepted only when every token is a --aui-*/--hv-* colour", () => {
  const good = parsePalette(JSON.stringify({ name: "Solar", tokens: { "--aui-primary": "#f0a830", "--hv-page": "rgb(10 10 10)" } }));
  assert.equal(good.ok, true);
  if (good.ok) {
    assert.equal(good.palette.name, "Solar");
    assert.deepEqual(good.palette.tokens, { "--aui-primary": "#f0a830", "--hv-page": "rgb(10 10 10)" });
  }
  // A bare token map works too, and gets a default name.
  const bare = parsePalette(JSON.stringify({ "--aui-ink": "#fff" }));
  assert.equal(bare.ok, true);
  if (bare.ok) assert.equal(bare.palette.name, "Imported palette");

  const rejected: Array<[string, string]> = [
    ["not json", "{"],
    ["array", "[]"],
    ["null", "null"],
    ["no tokens", JSON.stringify({ name: "x" })],
    ["css injection in a value", JSON.stringify({ "--aui-primary": "#fff; } html { display: none" })],
    ["url() value", JSON.stringify({ "--aui-primary": "url(javascript:alert(1))" })],
    ["expression", JSON.stringify({ "--aui-primary": "expression(alert(1))" })],
    ["non-string value", JSON.stringify({ "--aui-primary": 12 })],
    ["unknown family", JSON.stringify({ "--other-primary": "#fff" })],
    ["bad name", JSON.stringify({ "--aui-PRIMARY": "#fff" })],
    ["backslash escape", JSON.stringify({ "--aui-ink": "\\74 est" })],
    ["newline in value", JSON.stringify({ "--aui-ink": "#fff\n--aui-page: #000" })],
  ];
  for (const [label, text] of rejected) {
    assert.equal(parsePalette(text).ok, false, label);
  }
  // Too large: refused before parsing, so a big file cannot stall the page.
  assert.equal(parsePalette("x".repeat(9000)).ok, false);
  // Colors we do accept, including a var() reference used by a light/dark pair.
  for (const value of ["hsl(20 30% 40%)", "oklch(0.7 0.1 60)", "color-mix(in srgb, #fff 10%, transparent)", "var(--aui-warning)", "#abc", "#aabbccdd"]) {
    assert.equal(tokenDeclaration("--aui-primary", value) !== null, true, value);
  }
  // 97 tokens is over the cap.
  const many = Object.fromEntries(Array.from({ length: 97 }, (_, i) => [`--aui-t${i}`, "#fff"]));
  assert.equal(parsePalette(JSON.stringify(many)).ok, false);
});

/* ---------- Chrome prefs (I05, I06, D04) ---------- */

test("theme, density, scale and explorer width clamp to their documented ranges", () => {
  assert.equal(themeOf("light"), "light");
  assert.equal(themeOf("dark"), "dark");
  assert.equal(themeOf("system"), "system", "system is an explicit choice");
  // An unset or hand-edited pref keeps the dark palette the app already shipped.
  for (const other of ["", null, 1, undefined, "cozy"]) assert.equal(themeOf(other), "dark");
  assert.deepEqual([...THEME_PREFS], ["system", "light", "dark"]);

  assert.equal(densityOf("compact"), "compact");
  for (const other of ["cozy", "", null, 0]) assert.equal(densityOf(other), "cozy");
  assert.deepEqual([...DENSITIES], ["compact", "cozy"]);

  assert.equal(uiScaleOf(100), 100);
  assert.equal(uiScaleOf(10), UI_SCALE_MIN);
  assert.equal(uiScaleOf(1000), UI_SCALE_MAX);
  assert.equal(uiScaleOf(Number.NaN), 100);
  assert.equal(uiScaleOf("120"), 100, "a string is not a scale");

  assert.equal(explorerWidthOf(EXPLORER_DEFAULT), EXPLORER_DEFAULT);
  assert.equal(explorerWidthOf(1), EXPLORER_MIN);
  assert.equal(explorerWidthOf(99), EXPLORER_MAX);
  assert.equal(explorerWidthOf(undefined), EXPLORER_DEFAULT);

  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
  assert.equal(resolveTheme("light", true), "light", "an explicit choice beats the OS");
  assert.equal(resolveTheme("dark", false), "dark");
});

/* ---------- History layers (D08) ---------- */

test("each open layer pushes one entry and Back closes exactly one layer", () => {
  resetLayers();
  const closed: string[] = [];
  const first = pushLayer(() => closed.push("first"));
  const second = pushLayer(() => closed.push("second"));
  assert.equal(layerDepth(), 2);
  // The browser's Back closes the top layer only; a nested sheet must not close its parent.
  handlePopState();
  assert.deepEqual(closed, ["second"]);
  assert.equal(layerDepth(), 1);
  // Closing the top layer ourselves pops its entry (history.back), whose popstate is swallowed.
  second.release();
  assert.deepEqual(closed, ["second"], "releasing an already-closed layer is a no-op");
  first.release();
  assert.equal(layerDepth(), 0);
  resetLayers();
});

test("a popstate that skipped an entry closes every layer it passed, never a layer twice", () => {
  resetLayers();
  const closed: string[] = [];
  pushLayer(() => closed.push("first"));
  pushLayer(() => closed.push("second"));
  pushLayer(() => closed.push("third"));
  // Two entries consumed at once (a fast Back): the state after the jump says depth 1.
  handlePopState({ hvLayer: 1 });
  assert.deepEqual(closed, ["third", "second"], "both layers the browser walked past close");
  assert.equal(layerDepth(), 1);
  // The popstate caused by closing a layer ourselves carries the depth it left behind: no-op.
  handlePopState({ hvLayer: 1 });
  assert.deepEqual(closed, ["third", "second"], "our own history.back() closes nothing");
  // An entry with no (or a non-numeric) marker is one from before any layer was opened — the app's
  // own root entry — so every remaining layer closes with it. A deeper-than-stack value is clamped.
  handlePopState({ hvLayer: 99 });
  assert.deepEqual(closed, ["third", "second"], "a depth deeper than the stack closes nothing");
  handlePopState(undefined);
  assert.deepEqual(closed, ["third", "second", "first"], "Back past the last layer closes the rest");
  assert.equal(layerDepth(), 0);
  resetLayers();
  pushLayer(() => closed.push("only"));
  handlePopState({});
  assert.deepEqual(closed, ["third", "second", "first", "only"], "an unmarked entry is depth 0");
  resetLayers();
});

test("closing a layer out of order drops it without disturbing the layers above", () => {
  resetLayers();
  const closed: string[] = [];
  const first = pushLayer(() => closed.push("first"));
  pushLayer(() => closed.push("second"));
  first.release();
  assert.equal(layerDepth(), 1);
  handlePopState();
  assert.deepEqual(closed, ["second"]);
  resetLayers();
  assert.equal(layerDepth(), 0);
});

/* ---------- Service-worker manifest (I01, I02) ---------- */

test("the shell manifest names only same-origin paths and a version", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { shellAssets } = await import("../vite.config.ts");
  const here = fileURLToPath(new URL("../", import.meta.url));
  // The static shell files the worker precaches must exist in public/.
  for (const url of ["/manifest.webmanifest", "/offline.html", "/icon-192.png", "/icon-512.png", "/icon-maskable-512.png", "/apple-touch-icon.png"]) {
    const path = `${here}public${url}`;
    assert.ok(readFileSync(path).byteLength > 0, `${url} exists and is not empty`);
  }
  const manifest = JSON.parse(readFileSync(`${here}public/manifest.webmanifest`, "utf8")) as Record<string, unknown>;
  assert.equal(manifest["display"], "standalone");
  assert.equal(manifest["start_url"], "/");
  const icons = manifest["icons"] as Array<Record<string, string>>;
  assert.deepEqual(icons.map((icon) => icon["sizes"]).sort(), ["192x192", "512x512", "512x512"]);
  assert.ok(icons.some((icon) => icon["purpose"] === "maskable"));
  for (const icon of icons) assert.match(icon["src"] ?? "", /^\/icon-[\w-]+\.png$/);

  // The precache list: the static shell plus the entry chunk, sorted, all same-origin.
  // `shellAssets` receives what the plugin extracted from the entry chunk only, so a lazy view's
  // chunk is never in the list; assert the shape it produces.
  const assets = shellAssets(["assets/index-abc123.js", "assets/index-abc123.css"]);
  assert.deepEqual(assets, [...assets].sort());
  assert.ok(assets.includes("/assets/index-abc123.js"));
  assert.ok(assets.includes("/assets/index-abc123.css"));
  assert.ok(assets.includes("/index.html"));
  for (const url of assets) assert.match(url, /^\/[\w./-]+$/);

  // The worker itself must not cache the live protocol or the operator endpoints.
  const sw = readFileSync(`${here}public/sw.js`, "utf8");
  for (const path of ['"/ws"', '"/v1/"', '"/__operator"']) assert.ok(sw.includes(path), `sw.js guards ${path}`);
});
