"use client";

/*
 * Explorer (ticket 11): ba danh sách nhớ qua lần tải lại, mỗi danh sách là một pref chuỗi (prefs.ts). Ghim và ẩn Space
 * theo khóa `spaceKey` (machine|space), nên cùng id Space trên hai host không đụng nhau.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { getPref, setPref, subscribePrefs } from "@/lib/client/prefs";

export const PINNED_SPACES_KEY = "s11.pinnedSpaces";
export const HIDDEN_SPACES_KEY = "s11.hiddenSpaces";
export const SPACE_ORDER_KEY = "s11.spaceOrder";

export interface ExplorerPrefs {
  pinned: readonly string[];
  hidden: readonly string[];
  order: readonly string[];
  setPinned(next: readonly string[]): void;
  setHidden(next: readonly string[]): void;
  setOrder(next: readonly string[]): void;
}

const NONE: string[] = [];

export function useExplorerPrefs(): ExplorerPrefs {
  // Đọc lại khi tab này ghi pref hoặc tab khác đổi storage; chưa mount thì dùng rỗng để HTML tĩnh khớp lúc hydrate.
  const [version, bump] = useState(0);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    const reread = (): void => bump((n) => n + 1);
    const stop = subscribePrefs(reread);
    globalThis.addEventListener?.("storage", reread);
    return () => { stop(); globalThis.removeEventListener?.("storage", reread); };
  }, []);
  const read = useCallback((key: string): string[] => (mounted ? getPref<string[]>(key, NONE) : NONE), [mounted]);
  const pinned = useMemo(() => read(PINNED_SPACES_KEY), [read, version]);
  const hidden = useMemo(() => read(HIDDEN_SPACES_KEY), [read, version]);
  const order = useMemo(() => read(SPACE_ORDER_KEY), [read, version]);
  return {
    pinned, hidden, order,
    setPinned: (next) => setPref(PINNED_SPACES_KEY, [...next]),
    setHidden: (next) => setPref(HIDDEN_SPACES_KEY, [...next]),
    setOrder: (next) => setPref(SPACE_ORDER_KEY, [...next]),
  };
}
