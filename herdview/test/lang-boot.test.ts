/*
 * O8-3d — the language boot (herdview/lang-boot.ts: a module of its own ahead of the entry, importing nothing of the app) must
 * answer exactly what `requestedLang()` answers, ask for the dictionary chunk only for Vietnamese, survive a chunk that cannot
 * be fetched, and leave index.html and the build hook in the shape the browser needs: two module scripts, boot first, nothing
 * inline, one closing tag of head and body each (Vite injects the entry tags at the first one it finds).
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { getPref, setPref } from "../src/lib/client/prefs.ts";
import { LANG_KEY, loadLang, requestedLang } from "../src/lib/i18n.ts";
import { bootLang } from "../lang-boot.ts";

// Imported above under this process's own navigator (English here) and no storage: the boot asks for nothing at import.
const root = fileURLToPath(new URL("..", import.meta.url));
const BOOT = fileURLToPath(new URL("../lang-boot.ts", import.meta.url));
const BOOT_URL = pathToFileURL(BOOT).href;
const LANG_PREF = "herdview.pref." + LANG_KEY;

/** A localStorage stand-in (prefs.test.ts) whose contents and willingness the test changes as it goes. */
function withStorage(t: TestContext): { map: Map<string, string>; refuse: (yes: boolean) => void } {
  const map = new Map<string, string>();
  let refuses = false;
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const box = {
    get length() { return map.size; },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  } as Storage;
  Object.defineProperty(globalThis, "localStorage", {
    get() {
      if (refuses) throw new DOMException("The operation is insecure.", "SecurityError");
      return box;
    },
    configurable: true,
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });
  return { map, refuse: (yes) => { refuses = yes; } };
}

/** `navigator.language` as another device would report it. */
function withLanguage(t: TestContext): (tag: string | null) => void {
  const previous = Object.getOwnPropertyDescriptor(globalThis.navigator, "language");
  const set = (tag: string | null): void => {
    if (tag === null) Reflect.deleteProperty(globalThis.navigator, "language"); // as without a DOM
    else Object.defineProperty(globalThis.navigator, "language", { value: tag, configurable: true, writable: true });
  };
  t.after(() => set(previous ? String(previous.value) : null));
  if (previous && !previous.configurable) throw new Error("navigator.language cannot be replaced here");
  return set;
}

const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

test("the boot's decision is `requestedLang()`'s decision, for every stored preference × browser tag", (t) => {
  const prefs: [string, string | null][] = [
    ["absent", null], ["system", '"system"'], ["en", '"en"'], ["vi", '"vi"'], ["another string", '"klingon"'],
    ["a number", "42"], ["null", "null"], ["unreadable", "{not json"], ["empty", '""'],
  ];
  const tags: [string, string | null][] = [
    ["vi", "vi"], ["vi-VN", "vi-VN"], ["VI", "VI"], ["vi_VN", "vi_VN"], ["VI-vn", "VI-vn"],
    ["en-US", "en-US"], ["en", "en"], ["fr", "fr"], ["empty", ""], ["absent", null],
  ];
  const storage = withStorage(t);
  const setLanguage = withLanguage(t);
  let cases = 0;
  for (const refuses of [false, true]) {
    storage.refuse(refuses);
    for (const [prefName, raw] of prefs) {
      for (const [tagName, tag] of tags) {
        storage.map.clear();
        if (raw !== null) storage.map.set(LANG_PREF, raw);
        setLanguage(tag);
        assert.equal(bootLang(refuses ? null : raw, tag), requestedLang(), `storage ${refuses ? "refused" : "read"}, pref ${prefName} (${raw}) × tag ${tagName} (${tag})`);
        cases += 1;
      }
    }
  }
  assert.equal(cases, 2 * prefs.length * tags.length);
  assert.equal(getPref<string>(LANG_KEY, "system"), "system", "the stand-in still answers prefs.ts");
});

test("a device that asks for Vietnamese — stored or by its browser — makes the boot ask for the dictionary chunk; English never does", async (t) => {
  // Each case imports the boot afresh under its own URL, and the dictionary is redirected to a URL of its own per case: a copy the
  // process loaded for an earlier case cannot satisfy this one silently.
  const asked: string[] = [];
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      const parent = context.parentURL ?? "";
      if (specifier === "./src/lib/i18n.vi.ts" && /[?&]case=([^&]+)/.test(parent)) {
        asked.push(/[?&]case=([^&]+)/.exec(parent)?.[1] ?? parent);
        return { url: `${BOOT_URL}?dictionary-for=${encodeURIComponent(parent)}`, shortCircuit: true };
      }
      return next(specifier, context);
    },
  });
  t.after(() => hooks.deregister());
  const storage = withStorage(t);
  const setLanguage = withLanguage(t);
  const run = async (name: string, tag: string | null, prepare: () => void = () => {}): Promise<void> => {
    storage.refuse(false);
    storage.map.clear();
    prepare();
    setLanguage(tag);
    await import(`${BOOT_URL}?case=${name}`); // the boot runs here: its request is the import's own work, nothing later
    await tick();
  };
  await run("en-tag", "en-US");
  assert.deepEqual(asked, [], "no preference, English browser: nothing to fetch");
  await run("en-wins", "vi-VN", () => storage.map.set(LANG_PREF, JSON.stringify("en")));
  assert.deepEqual(asked, [], "a stored en wins over a Vietnamese browser");
  await run("system-en", "en-GB", () => storage.map.set(LANG_PREF, JSON.stringify("system")));
  assert.deepEqual(asked, []);
  await run("by-tag", "vi-VN");
  assert.deepEqual(asked, ["by-tag"], "no preference, Vietnamese browser: the chunk is asked for");
  // What `setPref` writes is what the boot reads (one prefix, one encoding): the Settings toggle of an earlier visit counts.
  await run("stored-vi", "en-US", () => setPref(LANG_KEY, "vi"));
  assert.equal(storage.map.get(LANG_PREF), JSON.stringify("vi"));
  assert.deepEqual(asked, ["by-tag", "stored-vi"]);
  await run("unreadable", "vi", () => storage.map.set(LANG_PREF, "{not json"));
  assert.deepEqual(asked, ["by-tag", "stored-vi", "unreadable"], "an unreadable preference leaves the tag to decide");
  await run("storage-refused", "vi", () => storage.refuse(true));
  assert.deepEqual(asked, ["by-tag", "stored-vi", "unreadable", "storage-refused"], "a refused storage leaves the tag to decide");
  await run("storage-refused-en", "en-US", () => { storage.map.set(LANG_PREF, JSON.stringify("vi")); storage.refuse(true); });
  assert.equal(asked.length, 4, "storage refused: an unread `vi` counts for nothing, the English tag decides");
});

test("a dictionary chunk that cannot be fetched is swallowed by the boot — nothing thrown, nothing left unhandled, `loadLang`'s own state untouched", async (t) => {
  const unhandled: unknown[] = [];
  const listener = (reason: unknown): void => { unhandled.push(reason); };
  process.on("unhandledRejection", listener);
  t.after(() => { process.off("unhandledRejection", listener); });
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "./src/lib/i18n.vi.ts" && /[?&]case=failing/.test(context.parentURL ?? "")) {
        return { url: `${BOOT_URL}?dictionary-for=failing`, shortCircuit: true };
      }
      return next(specifier, context);
    },
    load(url, context, next) {
      if (url === `${BOOT_URL}?dictionary-for=failing`) return { format: "module", source: 'throw new Error("offline")', shortCircuit: true };
      return next(url, context);
    },
  });
  t.after(() => hooks.deregister());
  withStorage(t);
  withLanguage(t)("vi");
  await import(`${BOOT_URL}?case=failing`); // resolves: the boot neither awaits the chunk nor lets its failure escape
  await tick();
  await tick();
  assert.deepEqual(unhandled, []);
  assert.equal(await loadLang("vi"), true, "the app's own load (src/lib/i18n.ts) is not touched by the boot's failure (a browser page remembers a failed module script — lang-boot.ts; that is not what this process models)");
});

test("the shell precache lists every entry with what it imports statically — the boot and the shared preload helper — and no lazy chunk", async () => {
  const { entryAssets, shellAssets } = await import("../vite.config.ts");
  const bundle = {
    "assets/index-abc123.js": { type: "chunk", isEntry: true, imports: ["assets/preload-helper-xyz789.js"], dynamicImports: ["assets/i18n.vi-def456.js"], viteMetadata: { importedCss: new Set(["assets/index-abc123.css"]) } },
    "assets/lang-boot-abc123.js": { type: "chunk", isEntry: true, imports: ["assets/preload-helper-xyz789.js"], dynamicImports: ["assets/i18n.vi-def456.js"] },
    "assets/preload-helper-xyz789.js": { type: "chunk", isEntry: false, imports: [] },
    "assets/i18n.vi-def456.js": { type: "chunk", isEntry: false, imports: [] },
    "assets/index-abc123.css": { type: "asset" },
  };
  assert.deepEqual(entryAssets(bundle), ["assets/index-abc123.css", "assets/index-abc123.js", "assets/lang-boot-abc123.js", "assets/preload-helper-xyz789.js"]);
  const assets = shellAssets(entryAssets(bundle));
  assert.ok(!assets.some((name) => name.includes("i18n.vi")), "the dictionary is not precached: an English device never downloads it");
  assert.ok(assets.every((name) => name.startsWith("/")) && [...assets].every((name, i, all) => i === 0 || all[i - 1]! <= name), "same-origin paths, sorted");
});

test("index.html, the boot module and the build hook keep the shape the browser needs", async () => {
  const html = readFileSync(join(root, "index.html"), "utf8");
  const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map((match) => match[0]);
  assert.equal(scripts.length, 2, "two script tags, no more");
  assert.ok(scripts.every((tag) => /^<script type="module" src="[^"]+"( vite-ignore)?>$/.test(tag)), `module scripts with a src, nothing inline: ${scripts.join(" ")}`);
  assert.ok(scripts[0]?.includes('src="/lang-boot.ts" vite-ignore'), "the boot is listed first, kept out of the entry by `vite-ignore`");
  assert.ok(scripts[1]?.includes('src="/src/main.tsx"'), "the entry second");
  assert.ok(html.replace(/<script\b[^>]*><\/script>/g, "").indexOf("<script") === -1, "no inline script: the Gateway's CSP (`script-src 'self'`) would refuse it");
  assert.ok(!/modulepreload/.test(html), "no unconditional preload of the Vietnamese chunk: English would pay for it");
  assert.equal(html.match(/<\/head>/g)?.length, 1, "one closing head tag (Vite injects the entry at the first one, comment or not)");
  assert.equal(html.match(/<\/body>/g)?.length, 1, "one closing body tag");
  assert.ok(html.indexOf('src="/lang-boot.ts"') < html.indexOf("</head>"), "the boot sits in the head, ahead of the entry");

  const boot = readFileSync(BOOT, "utf8");
  assert.ok(!/^\s*import\s/m.test(boot), "no static import: nothing of the app may be dragged into the boot chunk");
  assert.equal(boot.match(/import\(/g)?.length, 1, "one dynamic import: the dictionary");
  assert.ok(boot.includes('import("./src/lib/i18n.vi.ts")'), "…the specifier `loadLang` uses in src/lib/i18n.ts, so both get one chunk");

  const { pointLangBootAtChunk, default: config } = await import("../vite.config.ts");
  assert.equal(pointLangBootAtChunk('<head><script type="module" src="/lang-boot.ts"></script></head>', "assets/lang-boot-abc.js"),
    '<head><script type="module" crossorigin src="/assets/lang-boot-abc.js"></script></head>');
  assert.equal(pointLangBootAtChunk('<head><script type="module" src="/lang-boot.ts" ></script></head>', "assets/lang-boot-abc.js"),
    '<head><script type="module" crossorigin src="/assets/lang-boot-abc.js"></script></head>', "the tag Vite leaves behind may keep a trailing space");
  assert.equal(pointLangBootAtChunk('<head><script type="module" src="/lang-boot-1.ts"></script></head>', "x.js"), null, "another script is not the boot");
  const inputs = (config as { build: { rolldownOptions: { input: Record<string, string> } } }).build.rolldownOptions.input;
  assert.deepEqual(Object.keys(inputs).sort(), ["index", "lang-boot"], "the boot is a named input beside the page, so it is a chunk of its own");
  assert.ok(inputs["lang-boot"]?.endsWith("/lang-boot.ts") && inputs.index?.endsWith("/index.html"));
  const plugin = (config as { plugins: Array<{ name?: string; apply?: string }> }).plugins.find((item) => item.name === "herdview-lang-boot");
  assert.equal(plugin?.apply, "build", "the dev server serves the source path as written");
});

test("the boot module typechecks under the project's own compiler options (tsconfig.json does not list the file)", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "lang-boot-tsconfig-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({
    extends: join(root, "tsconfig.json"), compilerOptions: { noEmit: true, types: [], typeRoots: [] }, include: [BOOT], // the DOM lib is what the browser gives it
  }));
  const run = spawnSync(join(root, "node_modules/.bin/tsc"), ["-p", dir], { encoding: "utf8", timeout: 120_000 });
  assert.equal(run.status, 0, run.stdout + run.stderr);
});
