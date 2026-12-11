/*
 * O8-3c — the shell's dictionary in two chunks: English in the entry, Vietnamese fetched by `loadLang`. Pins what the first
 * screen relies on: English needs no load; a Vietnamese not loaded yet reads English, never a key; once loaded, Vietnamese
 * answers with exactly the English key space; a missing Vietnamese key is a `tsc` error, not a runtime fallback; `setLang`
 * switches the preference only after the strings are in; a chunk that cannot be fetched leaves everything as it was — and the
 * Settings toggle says so.
 *
 * The first test must run before any load in this process: node:test runs a file's tests in order.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { getPref, setPref } from "../src/lib/client/prefs.ts";
import { switchLang } from "../src/ui/settings/lang-switch.ts";
import { LANG_KEY, currentLang, loadLang, messageKeys, requestedLang, translate, type MessageKey } from "../src/lib/i18n.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const VI_FILE = join(root, "src/lib/i18n.vi.ts");

/** A localStorage stand-in (prefs.test.ts): the language preference has to persist for `setLang` to be observed. */
function withStorage(t: TestContext, initial: Record<string, string> = {}): void {
  const map = new Map<string, string>(Object.entries(initial));
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    value: {
      get length() { return map.size; },
      key: (i: number) => [...map.keys()][i] ?? null,
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => { map.set(k, v); },
      removeItem: (k: string) => { map.delete(k); },
    } as Storage,
    configurable: true,
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  });
}

/** The same module, fresh: its own "Vietnamese loaded?" state. `?…` makes Node evaluate it again; prefs.ts stays shared. */
const fresh = (tag: string) => import(`../src/lib/i18n.ts?${tag}`) as Promise<typeof import("../src/lib/i18n.ts")>;

const placeholders = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? "").sort();

test("English needs no load; a Vietnamese not loaded yet reads English, never a key, and defines no keys", async (t) => {
  withStorage(t, { ["herdview.pref." + LANG_KEY]: JSON.stringify("en") });
  assert.equal(requestedLang(), "en");
  assert.equal(currentLang(), "en");
  assert.equal(translate("en", "settings.title"), "Settings");
  assert.equal(translate("vi", "settings.title"), "Settings", "before the chunk: the English text, not the key");
  assert.equal(translate("vi", "settings.noMatch", { q: "zzz" }), "No settings match “zzz”.");
  assert.equal(translate("vi", "no.such.key" as MessageKey), "no.such.key", "an unknown key is still addressable");
  assert.deepEqual(messageKeys("vi"), [], "nothing pretends to be a Vietnamese dictionary yet");
  assert.deepEqual(messageKeys("en"), messageKeys());
  assert.equal(await loadLang("en"), true, "English is in the entry");
  assert.deepEqual(messageKeys("vi"), [], "asking for English fetches nothing");
});

test("after `loadLang(\"vi\")` Vietnamese answers, with exactly the English key space and the same placeholders", async () => {
  assert.equal(await loadLang("vi"), true);
  assert.equal(translate("vi", "settings.title"), "Cài đặt");
  assert.equal(translate("vi", "settings.noMatch", { q: "zzz" }), "Không mục nào khớp “zzz”.");
  const en = messageKeys("en");
  const vi = messageKeys("vi");
  assert.ok(en.length > 1000, `the shell's own key space, got ${en.length}`);
  assert.deepEqual(vi, en, "vi defines exactly the English key set");
  for (const key of en) {
    const text = translate("vi", key);
    assert.ok(text.trim().length > 0, `vi/${key} is empty`);
    assert.notEqual(text, key, `vi/${key} fell back to the key itself`);
    assert.deepEqual(placeholders(text), placeholders(translate("en", key)), `placeholders differ for ${key}`);
  }
  assert.equal(await loadLang("vi"), true, "a second call is answered from memory");
});

/** `tsc` on a generated dictionary: exit code and the first diagnostic line. */
function typecheck(name: string, body: string): { status: number | null; first: string } {
  const dir = mkdtempSync(join(tmpdir(), "i18n-type-"));
  try {
    writeFileSync(join(dir, name), `import type { MessageKey } from ${JSON.stringify(join(root, "src/lib/i18n.ts"))};\n${body}\n`);
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({
      extends: join(root, "tsconfig.json"), compilerOptions: { noEmit: true, types: [], typeRoots: [] }, include: [join(dir, name)],
    }));
    const run = spawnSync(process.execPath, [join(root, "node_modules/typescript/bin/tsc"), "-p", dir], { encoding: "utf8", timeout: 120_000 });
    return { status: run.status, first: (run.stdout + run.stderr).split("\n").find((line) => /error TS\d+/.test(line)) ?? "" };
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
}

test("a Vietnamese key English does not have — missing or extra — is a `tsc` error, and the shipped file asks for that check", { timeout: 180_000 }, () => {
  const keys = messageKeys();
  const dictionary = (entries: string[]) => `const dictionary = {\n${entries.map((key) => `  ${JSON.stringify(key)}: "",`).join("\n")}\n} satisfies Record<MessageKey, string>;\n`;
  const complete = typecheck("complete.ts", dictionary(keys));
  assert.equal(complete.status, 0, complete.first);

  const missingKey = keys[Math.floor(keys.length / 2)]!;
  const missing = typecheck("missing.ts", dictionary(keys.filter((key) => key !== missingKey)));
  assert.notEqual(missing.status, 0, "a dictionary without one English key must not type-check");
  assert.match(missing.first, new RegExp(`Property '"${missingKey.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"' is missing`), missing.first);

  const extra = typecheck("extra.ts", dictionary([...keys, "no.such.key"]));
  assert.notEqual(extra.status, 0, "a key English does not have must not type-check");
  assert.match(extra.first, /error TS2353: Object literal may only specify known properties, and '"no\.such\.key"' does not exist in type 'Record</, extra.first);

  // The shipped dictionary goes through that check: `satisfies`, not a cast (`as Messages` would let a missing key through).
  const source = readFileSync(VI_FILE, "utf8");
  assert.match(source, /\}\s*satisfies\s+Record<MessageKey,\s*string>\s*;/, "i18n.vi.ts ends with `satisfies Record<MessageKey, string>`");
  assert.doesNotMatch(source, /\bas\s+(unknown\s+as\s+)?Messages\b/, "i18n.vi.ts must not cast the dictionary to Messages");
  assert.match(source, /import type \{ MessageKey \} from "\.\/i18n\.ts";/, "the type comes from i18n.ts, not a copy of the key list");
});

test("`setLang` loads the strings first and switches after: the old language shows meanwhile, English still switches at once", async (t) => {
  withStorage(t, { ["herdview.pref." + LANG_KEY]: JSON.stringify("en") });
  const i18n = await fresh("setlang=1");
  assert.equal(i18n.currentLang(), "en");
  const switching = i18n.setLang("vi");
  // Synchronously after the call the chunk is still on its way: the preference, the language and every string are the old ones.
  assert.equal(getPref(LANG_KEY, "system"), "en", "the preference waits for the chunk");
  assert.equal(i18n.currentLang(), "en");
  assert.equal(i18n.translate(i18n.currentLang(), "settings.title"), "Settings", "the old language, not a key");
  assert.equal(await switching, true);
  assert.equal(getPref(LANG_KEY, "system"), "vi");
  assert.equal(i18n.currentLang(), "vi");
  assert.equal(i18n.translate(i18n.currentLang(), "settings.title"), "Cài đặt");

  const back = i18n.setLang("en");
  assert.equal(getPref(LANG_KEY, "system"), "en", "English is in the entry: the switch is synchronous, as before");
  assert.equal(i18n.currentLang(), "en");
  assert.equal(await back, true);
  const loaded = i18n.setLang("vi"); // the chunk is in memory now: synchronous too
  assert.equal(getPref(LANG_KEY, "system"), "vi");
  assert.equal(await loaded, true);
  const system = i18n.setLang("system");
  assert.equal(getPref(LANG_KEY, "system"), "system");
  assert.equal(await system, true);
});

test("a chunk that cannot be fetched changes nothing — English stays, no key, no throw — and a later call tries again", { skip: typeof registerHooks !== "function" && "needs node ≥ 22.15 (module.registerHooks)" }, async (t) => {
  withStorage(t, { ["herdview.pref." + LANG_KEY]: JSON.stringify("en") });
  let offline = false;
  // The fresh module's `import("./i18n.vi.ts")` is redirected to a URL that fails to load while `offline` is set.
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (offline && specifier === "./i18n.vi.ts" && context.parentURL?.includes("/src/lib/i18n.ts")) {
        return { url: `${new URL(specifier, context.parentURL).href}?offline=1`, format: "module", shortCircuit: true };
      }
      return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
      if (url.includes("i18n.vi.ts?offline=1")) throw new Error("simulated: the chunk cannot be fetched");
      return nextLoad(url, context);
    },
  });
  t.after(() => hooks.deregister());
  const i18n = await fresh("offline=1");
  assert.equal(i18n.currentLang(), "en");
  offline = true;
  assert.equal(await i18n.loadLang("vi"), false);
  assert.equal(await i18n.setLang("vi"), false, "the switch is refused, not half-done");
  assert.equal(getPref(LANG_KEY, "system"), "en", "the preference did not move");
  assert.equal(i18n.currentLang(), "en");
  assert.equal(i18n.translate("vi", "settings.title"), "Settings", "English, never the key");
  assert.deepEqual(i18n.messageKeys("vi"), []);
  offline = false;
  assert.equal(await i18n.loadLang("vi"), true, "the fetch is tried again once it can work");
  assert.equal(i18n.translate("vi", "settings.title"), "Cài đặt");
  assert.equal(i18n.currentLang(), "en", "the preference is still English: loading alone switches nothing");
  assert.equal(await i18n.setLang("vi"), true);
  assert.equal(i18n.currentLang(), "vi");
});

test("Vietnamese asked for and not in memory yet: the language in effect is English — no key, nothing fetched by asking", async (t) => {
  withStorage(t, { ["herdview.pref." + LANG_KEY]: JSON.stringify("vi") });
  const i18n = await fresh("wanted-vi=1");
  assert.equal(i18n.requestedLang(), "vi");
  assert.equal(i18n.currentLang(), "en", "the language in effect, until the chunk is in");
  assert.equal(i18n.translate(i18n.currentLang(), "settings.title"), "Settings", "English, never a key");
  assert.equal(i18n.messageKeys("vi").length, 0, "asking did not fetch");
  assert.equal(await i18n.loadLang("vi"), true);
  assert.equal(i18n.currentLang(), "vi");
  assert.equal(i18n.translate(i18n.currentLang(), "settings.title"), "Cài đặt");
});

test("the Settings toggle says so when the switch is refused — the message in the language in effect — and stays quiet when it goes through", async (t) => {
  withStorage(t, { ["herdview.pref." + LANG_KEY]: JSON.stringify("en") });
  assert.equal(await loadLang("vi"), true);
  const said: string[] = [];
  const en = (key: MessageKey) => translate("en", key);
  assert.equal(await switchLang("vi", en, (m) => said.push(m), async () => false), false);
  assert.deepEqual(said, [translate("en", "lang.loadFailed")], "one toast, in English: the language in effect");
  assert.match(said[0]!, /Vietnamese/);
  assert.match(translate("vi", "lang.loadFailed"), /tiếng Việt/, "the Vietnamese half carries the message too");
  assert.equal(await switchLang("vi", en, (m) => said.push(m), async () => true), true);
  assert.equal(said.length, 1, "a switch that goes through says nothing");
  // And the real path (the default `setLang`): the chunk is in memory, the preference moves, nothing is said.
  assert.equal(await switchLang("vi", en, (m) => said.push(m)), true);
  assert.equal(getPref(LANG_KEY, "system"), "vi");
  assert.equal(said.length, 1);
});
