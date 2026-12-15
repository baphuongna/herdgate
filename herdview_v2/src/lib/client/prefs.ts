/*
 * Small per-device preferences (checklist A19, B02, C22, D02, E09, I06…): typed values in
 * localStorage under one prefix, readable without a store and subscribable from React. Keys are
 * plain strings namespaced by feature ("s2.fontSize", "s3.keybar") so slices never edit one union.
 */

const PREFIX = "herdview.pref.";
const listeners = new Set<() => void>();

export type PrefValue = string | number | boolean | string[];

function storage(): Storage | null {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

/** The stored value, or `fallback` when absent, unreadable or of another type than `fallback`. */
export function getPref<T extends PrefValue>(key: string, fallback: T): T {
  const box = storage();
  if (!box) return fallback;
  try {
    const raw = box.getItem(PREFIX + key);
    if (raw === null) return fallback;
    const value: unknown = JSON.parse(raw);
    if (Array.isArray(fallback)) return (Array.isArray(value) ? value.filter((item) => typeof item === "string") : fallback) as T;
    if (typeof value !== typeof fallback) return fallback;
    return value as T;
  } catch {
    return fallback;
  }
}

/**
 * The stored value of `key`, or null when nothing is stored (or it cannot be read). Settings search asks this rather
 * than `getPref`: a result states what is set, never a default the reader has not chosen.
 */
export function readPref(key: string): PrefValue | null {
  const box = storage();
  if (!box) return null;
  try {
    const raw = box.getItem(PREFIX + key);
    if (raw === null) return null;
    const value: unknown = JSON.parse(raw);
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;
    return Array.isArray(value) ? (value.filter((item) => typeof item === "string") as string[]) : null;
  } catch {
    return null;
  }
}

export function setPref<T extends PrefValue>(key: string, value: T): void {
  const box = storage();
  if (!box) return;
  try {
    box.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* quota or privacy mode: the preference simply does not persist */
  }
  for (const listener of listeners) listener();
}

export function clearPref(key: string): void {
  storage()?.removeItem(PREFIX + key);
  for (const listener of listeners) listener();
}

export function subscribePrefs(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Every preference key that is set, without the prefix (for diagnostics and Settings search). */
export function prefKeys(): string[] {
  const box = storage();
  if (!box) return [];
  const keys: string[] = [];
  for (let i = 0; i < box.length; i++) {
    const name = box.key(i);
    if (name?.startsWith(PREFIX)) keys.push(name.slice(PREFIX.length));
  }
  return keys.sort();
}
