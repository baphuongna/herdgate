/*
 * B21: how the pane takes typed input — an input line (the composer) or typing straight into the
 * terminal — with `auto` typing into the terminal on every device (03/12/2026: the pane is a
 * terminal; the prompt bar is opened on request). Also the small per-device input preferences this slice owns
 * (wheel speed A24, secret mode B15, OSC 52 policy B13, wake lock B19) and one reactive reader for
 * them, so a sheet can change a value while the pane stays mounted. `prefs.ts` is shared and is
 * used, never edited.
 */

import { useEffect, useState } from "react";
import { getPref, setPref, subscribePrefs } from "./prefs.ts";

export type InputMode = "auto" | "line" | "direct";
export const INPUT_MODES: readonly InputMode[] = ["auto", "line", "direct"];
export const INPUT_MODE_PREF = "s3.inputMode";

/** A stored value, or the fallback when it is not one of `allowed`. */
export function storedChoice<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  const value = getPref<string>(key, fallback);
  return (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

/** A stored 1–10 number (slider prefs), clamped to the range the UI offers. */
export function storedRange(key: string, fallback: number, min = 1, max = 10): number {
  const value = getPref<number>(key, fallback);
  return Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
}

/** True when this device points with a finger: `auto` then keeps typing on the input line. */
export function coarsePointer(): boolean {
  try {
    return globalThis.matchMedia?.("(pointer: coarse)").matches ?? false;
  } catch {
    return false;
  }
}

/** A stored value as an input mode; anything unknown reads as `auto`. */
export function asInputMode(value: string): InputMode {
  return (INPUT_MODES as readonly string[]).includes(value) ? (value as InputMode) : "auto";
}

/**
 * Whether the terminal itself takes the keyboard: `direct` and `auto` always, `line` never. A pane is
 * a terminal, so a phone types into it too (the key row adds what the soft keyboard lacks, and the
 * shell hands its own rows to the pane while the keyboard is up); `line` keeps the input line for
 * whoever prefers it. `coarse` stays a parameter so callers and tests can name the device.
 */
export function inputModeAllowsDirect(mode: InputMode = readInputMode(), _coarse: boolean = coarsePointer()): boolean {
  return mode !== "line";
}

export function readInputMode(): InputMode {
  return storedChoice<InputMode>(INPUT_MODE_PREF, INPUT_MODES, "auto");
}

export const setInputMode = (mode: InputMode): void => setPref(INPUT_MODE_PREF, mode);

/**
 * A preference as React state, re-read whenever any preference changes (a sheet, another tab's
 * storage event — `prefs.ts` owns the listeners) so the pane never shows a stale value.
 */
export function useStoredPref<T extends string | number | boolean | string[]>(key: string, fallback: T): [T, (value: T) => void] {
  const read = (): T => getPref<T>(key, fallback);
  const [value, setValue] = useState<T>(read);
  useEffect(() => {
    const sync = (): void => setValue(read());
    sync();
    return subscribePrefs(sync);
    // `read` and `fallback` come from this call site's `key`; only a different key changes what is read.
  }, [key]);
  return [value, (next: T) => { setPref(key, next); setValue(next); }];
}

/** B13: what the pane does when a program asks the browser to write the clipboard (OSC 52). */
export type Osc52Policy = "ask" | "allow" | "deny";
export const OSC52_POLICIES: readonly Osc52Policy[] = ["ask", "allow", "deny"];
export const OSC52_PREF = "s3.osc52";

/** B19: keep the screen awake while the user is working in a terminal. */
export const WAKE_LOCK_PREF = "s3.wakeLock";

/** A24: xterm's `scrollSensitivity`, 1×–10×. */
export const WHEEL_SPEED_PREF = "s3.wheelSpeed";

/** B14: directories or files pasted into the composer, most recent first. */
export const RECENT_PATHS_PREF = "s3.recentPaths";
export const MAX_RECENT_PATHS = 8;

/** Keep a path list short and duplicate-free, newest first. */
export function pushRecentPath(list: readonly string[], path: string): string[] {
  const clean = path.trim();
  if (!clean) return [...list];
  return [clean, ...list.filter((item) => item !== clean)].slice(0, MAX_RECENT_PATHS);
}

/** True on a touch device: the drag-release copy (B11) is a touch gesture, not a mouse one. */
export function matchMediaTouch(): boolean {
  try {
    return globalThis.matchMedia?.("(hover: none) and (pointer: coarse)").matches ?? false;
  } catch {
    return false;
  }
}

/**
 * B11: copy when a drag is released. Herdr may expose `[ui] copy_on_select`; the adapter does not
 * carry it yet, so the device decides — a touch screen copies on release, a mouse uses Ctrl+C or
 * the toolbar's copy button, which is what a desktop terminal does.
 */
export function copyOnSelect(coarse: boolean = coarsePointer()): boolean {
  return coarse;
}
