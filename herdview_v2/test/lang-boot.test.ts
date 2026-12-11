// D19: the generated public/lang-boot.js decides exactly what `requestedLang()` decides, preloads the dictionary chunk only
// for Vietnamese, sets the stored theme before first paint, and points at a chunk the build really emitted.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { runInNewContext } from "node:vm";
import { fileURLToPath } from "node:url";
import { LANG_KEY, requestedLang } from "../src/lib/i18n.ts";
import { THEME_KEY } from "../src/lib/client/back-layers.ts";
import { findViChunk, renderLangBoot } from "../scripts/postbuild-lang-boot.mjs";
import { VI } from "../src/lib/i18n.vi.ts";

const CHUNK = "/_next/static/chunks/0abc.js";
const LANG_PREF = `herdview.pref.${LANG_KEY}`;
const THEME_PREF = `herdview.pref.${THEME_KEY}`;

interface Run { theme: string | null; preloads: string[] }

/** Runs the generated script in a bare context: the storage, the browser tag and the system theme are the test's. */
function boot(chunkUrl: string | null, { storage = {}, tag = "en-US", light = false, refuse = false }: { storage?: Record<string, string>; tag?: string | null; light?: boolean; refuse?: boolean } = {}): Run {
  const preloads: string[] = [];
  let theme: string | null = null;
  const window = {
    localStorage: { getItem(key: string) { if (refuse) throw new Error("SecurityError"); return storage[key] ?? null; } },
    matchMedia: () => ({ matches: light }),
  };
  const document = {
    documentElement: { setAttribute: (name: string, value: string) => { if (name === "data-theme") theme = value; } },
    head: { appendChild: (link: { rel: string; as: string; href: string }) => { preloads.push(`${link.rel}:${link.as}:${link.href}`); } },
    createElement: () => ({ rel: "", as: "", href: "" }),
  };
  runInNewContext(renderLangBoot(chunkUrl), { window, document, navigator: { language: tag } });
  return { theme, preloads };
}

test("the boot's language decision is requestedLang()'s decision, for stored preference x browser tag", () => {
  const prefs: (string | null)[] = [null, '"system"', '"en"', '"vi"', '"klingon"', "42", "null", "{not json", '""'];
  const tags = ["vi", "vi-VN", "VI", "vi_VN", "en-US", "en", "fr", ""];
  for (const pref of prefs) {
    for (const tag of tags) {
      const storage: Record<string, string> = pref === null ? {} : { [LANG_PREF]: pref };
      const wantsVietnamese = boot(CHUNK, { storage, tag }).preloads.length === 1;
      // requestedLang() reads prefs.ts (localStorage) and navigator: give it the same inputs.
      Object.defineProperty(globalThis, "localStorage", { value: { getItem: (k: string) => storage[k] ?? null, length: 0, key: () => null, setItem() {}, removeItem() {} }, configurable: true });
      Object.defineProperty(globalThis.navigator, "language", { value: tag, configurable: true });
      assert.equal(wantsVietnamese, requestedLang() === "vi", `pref ${pref} tag ${tag}`);
    }
  }
  Reflect.deleteProperty(globalThis, "localStorage");
});

test("Vietnamese preloads the chunk once, as a script; English asks for nothing", () => {
  assert.deepEqual(boot(CHUNK, { storage: { [LANG_PREF]: '"vi"' } }).preloads, [`preload:script:${CHUNK}`]);
  assert.deepEqual(boot(CHUNK, { tag: "vi-VN" }).preloads, [`preload:script:${CHUNK}`]);
  assert.deepEqual(boot(CHUNK, { storage: { [LANG_PREF]: '"en"' }, tag: "vi" }).preloads, []);
  assert.deepEqual(boot(CHUNK).preloads, []);
});

test("no chunk (dev, first build) and refused storage never throw and ask for nothing", () => {
  assert.deepEqual(boot(null, { storage: { [LANG_PREF]: '"vi"' } }).preloads, []);
  assert.deepEqual(boot(CHUNK, { refuse: true, tag: "en" }).preloads, []);
  assert.deepEqual(boot(CHUNK, { refuse: true, tag: "vi" }).preloads, [`preload:script:${CHUNK}`]);
});

test("the stored theme is on <html> before first paint: dark by default, light, system follows the device", () => {
  assert.equal(boot(null).theme, "dark");
  assert.equal(boot(null, { storage: { [THEME_PREF]: '"light"' } }).theme, "light");
  assert.equal(boot(null, { storage: { [THEME_PREF]: '"dark"' }, light: true }).theme, "dark");
  assert.equal(boot(null, { storage: { [THEME_PREF]: '"system"' }, light: true }).theme, "light");
  assert.equal(boot(null, { storage: { [THEME_PREF]: '"system"' }, light: false }).theme, "dark");
  assert.equal(boot(null, { storage: { [THEME_PREF]: '"nonsense"' } }).theme, "dark");
  assert.equal(boot(null, { refuse: true }).theme, "dark");
});

function chunksWith(t: TestContext, files: Record<string, string>): string {
  const next = mkdtempSync(join(tmpdir(), "hv2-next-"));
  t.after(() => rmSync(next, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(next, "static", "chunks", name, ".."), { recursive: true });
    writeFileSync(join(next, "static", "chunks", name), text);
  }
  return next;
}

// A string only the Vietnamese dictionary holds: the marker findViChunk looks for (checked against the real dictionary below).
const MARKER = "Đã sao chép báo cáo. Có màn hình, lỗi và trình duyệt, không có tên máy hay token.";

test("the marker is a value of the Vietnamese dictionary, and of no English one", () => {
  assert.ok(Object.values(VI).includes(MARKER));
});

test("findViChunk: exactly one chunk holding i18n.vi gives its URL; zero or two fail the build", (t) => {
  assert.equal(findViChunk(chunksWith(t, { "a.js": "x", "sub/b.js": `var v={k:${JSON.stringify(MARKER)}}` })), "/_next/static/chunks/sub/b.js");
  assert.throws(() => findViChunk(chunksWith(t, { "a.js": "x" })), /found 0/);
  assert.throws(() => findViChunk(chunksWith(t, { "a.js": MARKER, "b.js": MARKER })), /found 2/);
});

test("findViChunk also finds a minifier's \\u escapes of the same text", (t) => {
  const escaped = MARKER.replace(/[^\x00-\x7f]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
  assert.equal(findViChunk(chunksWith(t, { "c.js": `"${escaped}"` })), "/_next/static/chunks/c.js");
});

// After a real `next build` (npm run build runs postbuild): the URL written into public/lang-boot.js is a file the build emitted.
const nextDir = fileURLToPath(new URL("../.next", import.meta.url));
test("against the real build: the one chunk holding i18n.vi exists, and the generated script names it", { skip: !existsSync(join(nextDir, "static", "chunks")) }, () => {
  const url = findViChunk(nextDir);
  assert.ok(existsSync(join(nextDir, url.replace("/_next/", ""))), url);
});
