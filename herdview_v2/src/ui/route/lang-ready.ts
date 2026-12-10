/*
 * O8-3c in v2: English is in the entry; Vietnamese is one chunk. A Vietnamese device waits for that chunk once, before
 * any view draws a word, so the first paint reads Vietnamese — never English first, never a key. (v1 did this in
 * `main.tsx` before `createRoot`; Next owns the entry, so the wait lives here and `ViewMount` gates on it.)
 *
 * `lang-boot.js` (D19) has already asked for the chunk by preload when the device wants Vietnamese: `loadLang`'s own
 * `import()` then joins that response instead of fetching again.
 */
import { applyLang, currentLang, loadLang, requestedLang } from "../../lib/i18n.ts";

let started = false;
let settled = false;
const listeners = new Set<() => void>();

/** Begins loading the requested language, once. A chunk that fails to load leaves English in effect: still settled. */
export function startLangReady(): void {
  if (started) return;
  started = true;
  void loadLang(requestedLang()).then(() => {
    applyLang(currentLang());
    settled = true;
    for (const listener of listeners) listener();
  });
}

/** `useSyncExternalStore` source: true once the requested language's strings are in memory (or could not be fetched). */
export function subscribeLangReady(listener: () => void): () => void {
  listeners.add(listener);
  startLangReady();
  return () => {
    listeners.delete(listener);
  };
}

export const langSettled = (): boolean => settled;
/** The server and the hydrating client render the skeleton: nothing is settled before the browser runs. */
export const langSettledOnServer = (): boolean => false;
