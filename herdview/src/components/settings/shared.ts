/*
 * Small hooks shared by the Settings round-4 sections: a pref bound to React state through the one
 * store (`prefs.ts`), the chrome repaint, and a media-query hook for the narrow layout.
 */
import { useCallback, useEffect, useState } from "react";
import { getPref, setPref, subscribePrefs, type PrefValue } from "@/lib/client/prefs";
import { applyChrome, readChrome } from "@/lib/client/back-layers";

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
