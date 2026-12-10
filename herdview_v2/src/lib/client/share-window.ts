/*
 * `useShareWindow()` — có phải cửa sổ chia sẻ không (D13). Đọc từ kho của session-expiry (App poll mỗi
 * 60 s); chưa có kết quả thì tự đọc một lần khi màn mount. Chưa biết → coi là chia sẻ: không ghi gì.
 */
import { useEffect, useSyncExternalStore } from "react";
import { publishShareWindow, readShareWindow, subscribeShareWindow } from "./session-expiry.ts";
import { readShareExpiry } from "./session-expiry.ts";

export function useShareWindow() {
  const snapshot = useSyncExternalStore(subscribeShareWindow, readShareWindow, readShareWindow);
  useEffect(() => {
    if (snapshot.known) return;
    let alive = true;
    void readShareExpiry().then((result) => { if (alive) publishShareWindow(result); });
    return () => { alive = false; };
  }, [snapshot.known]);
  return snapshot;
}
