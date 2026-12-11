import { getPref, setPref } from "@/lib/client/prefs";
import { folderChoices, PREF_KEYS, pushRecent, windowName } from "./s5";
import type { Terminal, TerminalMeta } from "@/lib/model";

/** C05's two pure helpers live with the other slice logic (`s5.ts`); the dialog imports them here. */
export { folderChoices, pushRecent };

/**
 * Slice S5's per-device view state, in the shared preference store (keys are `s5.*` as the brief
 * names them; the store itself prefixes `herdview.pref.`). Nothing here reaches a backend: an
 * order, a pin, a mute, a window's last pane and the recent folders are this device's own memory.
 * S4 reads `s5.muted` for its alert filter, so the key name is fixed.
 */

export const PREFS = PREF_KEYS;

export const readList = (key: string): string[] => getPref<string[]>(key, []);
export const writeList = (key: string, value: readonly string[]): void => setPref(key, [...value]);

export function toggleIn(key: string, id: string): string[] {
  const current = readList(key);
  const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
  writeList(key, next);
  return next;
}

/** The last pane this window showed, restored only when the inventory confirms it still exists (C22). */
export function rememberPane(window: string, key: string): void {
  setPref(PREFS.lastPane(window), key);
}

export function rememberedPane(window: string): string | null {
  const value = getPref(PREFS.lastPane(window), "");
  return typeof value === "string" && value ? value : null;
}

/** D13: branch lines are off until the operator asks for them, so a read scope is not polled. */
export function branchesOn(): boolean {
  return getPref<boolean>(PREFS.branches, false);
}

/** D15: "Follow its focus" is off until the operator turns it on (one boolean preference). */
export function followFocusOn(): boolean {
  return getPref<boolean>(PREFS.followFocus, false);
}

/**
 * The name that scopes "last pane" (C22): `?w=<name>` when the operator named the window, otherwise
 * one id generated per tab session so two tabs of the same browser do not fight over one key.
 */
export function windowNameOf(): string {
  const stored = (() => {
    try { return globalThis.sessionStorage?.getItem("herdview.window") ?? null; } catch { return null; }
  })();
  const name = windowName(globalThis.location?.search ?? "", stored);
  if (name === "default" && !stored) {
    const generated = `tab-${Math.random().toString(36).slice(2, 10)}`;
    try { globalThis.sessionStorage?.setItem("herdview.window", generated); } catch { /* private mode: one id per load */ }
    return name === "default" ? generated : name;
  }
  return name;
}
