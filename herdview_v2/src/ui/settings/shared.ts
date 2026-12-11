/*
 * Small hooks shared by the Settings round-4 sections: a pref bound to React state through the one
 * store (`prefs.ts`), the chrome repaint, and a media-query hook for the narrow layout.
 */
import { useCallback, useEffect, useState } from "react";
import { dismissToast, toast } from "@/components/kit";
import { getPref, setPref, subscribePrefs, type PrefValue } from "@/lib/client/prefs";
import { countCachedPrefs, PREF_PREFIX } from "@/lib/client/settings-data";
import { applyChrome, readChrome } from "@/lib/client/back-layers";
import { useT, type MessageKey } from "@/lib/i18n";

/** A preference as `[value, set]`; follows writes made anywhere else (another section, another view). */
export function usePrefState<T extends PrefValue>(key: string, fallback: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => getPref(key, fallback));
  useEffect(() => {
    setValue(getPref(key, fallback));
    return subscribePrefs(() => setValue(getPref(key, fallback)));
    // `fallback` is a literal per call site; re-subscribing on its identity would loop on arrays.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const write = useCallback((next: T) => setPref(key, next), [key]);
  return [value, write];
}

/** Re-renders on every pref write (for sections that read several keys through helpers). */
export function usePrefsVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => subscribePrefs(() => setVersion((n) => n + 1)), []);
  return version;
}

/** Count of populated cache prefs (lists and the D14 Insights fleet cache string). */
export function countCached(): number {
  return countCachedPrefs((key) => {
    try { return globalThis.localStorage?.getItem(PREF_PREFIX + key) ?? null; } catch { return null; }
  });
}

function systemPrefersDark(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/** Writes the chrome immediately so a control's effect is visible before the next paint. */
export function paintChrome(): void {
  applyChrome(readChrome(), systemPrefersDark());
}

/** True while `query` matches; false outside a browser. */
export function useMediaQuery(query: string): boolean {
  const read = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches;
  const [matches, setMatches] = useState(read);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return matches;
}

/** Message text of anything thrown, for a toast. */
export function errorText(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return typeof error === "string" && error ? error : "unknown error";
}

/**
 * "Saved: {what}" — one toast per save (§13.5; learned from `screens/settings-general/index.tsx:23–27`
 * at TavrixUI `main` 7a8b511: *every save shows a toast*, on blur there and on change here).
 *
 * Pressing a stepper twice writes twice; a second toast for the same setting inside `SAVED_WINDOW_MS`
 * replaces the first rather than stacking under it, so a held + does not bury the page. Two different
 * settings each get their own word, because those are two saves.
 */
const SAVED_WINDOW_MS = 1_600;
let lastSaved: { message: string; at: number; id: number } | null = null;

export function announceSaved(message: string): void {
  const now = Date.now();
  if (lastSaved && lastSaved.message === message && now - lastSaved.at < SAVED_WINDOW_MS) {
    dismissToast(lastSaved.id);
  }
  lastSaved = { message, at: now, id: toast({ tone: "ok", message }) };
}

/** The same, bound to a section's own words: `saved("theme.label")` says "Saved: Theme". */
export function useSaved(): (what: MessageKey) => void {
  const { t } = useT();
  return useCallback((what: MessageKey) => announceSaved(t("settings.saved", { what: t(what) })), [t]);
}
