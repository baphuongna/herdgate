/*
 * O8-3d — the language boot: a module of its own, listed in index.html ahead of the entry, importing nothing of the app (an import
 * here would drag the entry into this chunk). It answers the same question as `requestedLang()` in src/lib/i18n.ts — the stored
 * preference (`src/lib/client/prefs.ts`: JSON under one prefix), else the browser's tag — and when the answer is Vietnamese it asks
 * for the dictionary chunk *now*, in parallel with the entry, instead of after the entry has run (test/lang-boot.test.ts pins the
 * two rules together). It decides nothing else: `loadLang("vi")` in src/main.tsx still decides what the first render speaks — the
 * browser joins this in-flight fetch. It does not ask again after a failure: a module script that failed to load is remembered as
 * failed for the life of the page (Firefox 152: a second import of the same URL never reaches the server), so `loadLang` then
 * answers `false` and English is spoken, exactly as when its own import fails. English asks for nothing.
 */

/** `prefs.ts`: `herdview.pref.` + the key (`i18n.ts` LANG_KEY); `getPref` falls back when the value is absent, unreadable or not a string. */
const LANG_PREF = "herdview.pref.s8.lang";

/** The decision, pure — the rule of `resolveLang(getPref(LANG_KEY, "system"), navigator.language)`: a stored `en`/`vi` wins, else the tag. */
export function bootLang(rawPref: string | null, tag: string | null | undefined): "en" | "vi" {
  let pref: unknown = "system";
  try {
    pref = rawPref === null ? "system" : JSON.parse(rawPref);
  } catch {
    /* unreadable: the default */
  }
  if (pref === "en" || pref === "vi") return pref;
  const base = (tag ?? "").toLowerCase().split(/[-_]/)[0];
  return base === "vi" ? "vi" : "en";
}

const readPref = (): string | null => {
  try {
    return globalThis.localStorage?.getItem(LANG_PREF) ?? null;
  } catch {
    return null; // storage refused: the browser's tag decides, as prefs.ts would
  }
};

if (bootLang(readPref(), typeof navigator === "undefined" ? "en" : navigator.language) === "vi") {
  // Silent on purpose: a chunk that cannot be fetched is `loadLang`'s to answer for, in the app's own words (and a page remembers
  // the failure — see above).
  void import("./src/lib/i18n.vi.ts").catch(() => {});
}
