/*
 * Vòng 4: nguồn dữ liệu chung cho Explorer và trang chi tiết máy — host đã lưu (storage), cache
 * last-known (`s6.cachedHosts`) và host đang hoạt động — cùng các lối kết nối/quên có sẵn.
 * Explorer luôn mount nên việc ghi cache đặt ở đây; trước đây chỉ chạy khi Machines view mở.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { session, useSession, type SessionState } from "@/lib/client/session";
import { browserCredentialStorage, type CloudDevice } from "@/lib/client/cloudCredentials";
import { savedDevice, savedHosts, type SavedHost } from "@/lib/client/cloudHosts";
import { cloudOpener } from "@/lib/client/cloudTransport";
import { getPref, setPref, subscribePrefs } from "@/lib/client/prefs";
import {
  HOST_CACHE_KEY, activeHealth, cacheEntry, decodeCaches, encodeCaches, mergeCache, rememberOpenedHost, resolveActive,
  type ActiveHost, type HostCacheEntry,
} from "@/lib/client/machines";
import { buildMachineNodes, type MachineNode } from "@/lib/client/explorer-model";
import { defaultUrl } from "@/components/ConnectionDialog";

/** Khoảng gom nhiều snapshot liên tiếp thành một lần ghi cache. */
const CACHE_WRITE_DELAY_MS = 400;

export interface MachineSources {
  state: SessionState;
  active: ActiveHost;
  saved: SavedHost[];
  cached: HostCacheEntry[];
  nodes: MachineNode[];
}

/** Đọc lại prefs + storage mỗi khi tab này ghi pref, hoặc tab khác đổi storage. */
function usePrefsVersion(): number {
  const [version, bump] = useState(0);
  useEffect(() => subscribePrefs(() => bump((n) => n + 1)), []);
  useEffect(() => {
    const reread = () => bump((n) => n + 1);
    globalThis.addEventListener?.("storage", reread);
    return () => globalThis.removeEventListener?.("storage", reread);
  }, []);
  return version;
}

export function useMachineSources(waitingKeys: ReadonlySet<string>): MachineSources {
  const state = useSession();
  const version = usePrefsVersion();
  // `state.status` cũng là phụ thuộc: một lần ghép đôi ghi credential mà không phát sự kiện nào.
  const saved = useMemo(() => savedHosts(browserCredentialStorage()), [version, state.status]);
  const cached = useMemo(() => decodeCaches(getPref<string[]>(HOST_CACHE_KEY, [])), [version]);
  const active = useMemo(() => resolveActive(state, saved), [state, saved]);
  const nodes = useMemo(() => buildMachineNodes({
    status: state.status, hello: state.hello, terminals: state.terminals, workspaces: state.workspaces, tabs: state.tabs,
    machines: state.machines, metaByKey: state.metaByKey, waitingKeys, active, saved, cached,
  }), [state, waitingKeys, active, saved, cached]);
  return { state, active, saved, cached, nodes };
}

/** Ghi inventory đã xác nhận của host đang hoạt động vào cache last-known (E02). */
export function useHostCacheWriter(active: ActiveHost, state: SessionState): void {
  const written = useRef("");
  useEffect(() => {
    if (state.status !== "online" || !state.hello || active.kind !== "cloud") return;
    if (activeHealth(state) !== "online") return;
    const entry = cacheEntry({
      active, backends: state.hello.backends, machines: state.machines, terminals: state.terminals,
      workspaces: state.workspaces, meta: state.metaByKey,
    });
    if (!entry) return;
    const stamp = `${entry.key}:${entry.at}:${entry.panes.length}`;
    const timer = setTimeout(() => {
      if (written.current === stamp) return;
      written.current = stamp;
      const current = decodeCaches(getPref<string[]>(HOST_CACHE_KEY, []));
      setPref<string[]>(HOST_CACHE_KEY, encodeCaches(mergeCache(current, entry)));
    }, CACHE_WRITE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [state, active]);
}

export type ConnectResult = "ok" | "gone";

/** Mở một host đã lưu bằng đúng lối của Machines view: secret chỉ được đọc lúc bấm. */
export function connectSaved(host: Pick<SavedHost, "gate" | "deviceId">): ConnectResult {
  const device = savedDevice(host.gate, host.deviceId, browserCredentialStorage());
  if (!device) return "gone";
  rememberOpenedHost({ gate: device.gate, deviceId: device.id, roomId: device.roomId, deviceName: device.name });
  session.connect(device.gate, null, openerFor(device));
  return "ok";
}

/** Thử lại host hiện tại: host đã lưu đi lại lối đã lưu, bridge cục bộ mở lại URL của nó. */
export function retryConnection(active: ActiveHost, saved: SavedHost | null): ConnectResult {
  if (saved) return connectSaved(saved);
  if (active.kind === "local") {
    session.connect(session.state.url ?? defaultUrl(), null);
    return "ok";
  }
  // UI-only (core later): một kết nối cloud tạm (không lưu) không có credential để mở lại từ đây.
  return "gone";
}

/** Xoá host đã lưu khỏi trình duyệt này (credential + cache). Không đụng host từ xa. */
export function forgetSaved(host: Pick<SavedHost, "gate" | "deviceId">, cacheKey: string): void {
  const storage = browserCredentialStorage();
  savedDevice(host.gate, host.deviceId, storage)?.forget(storage);
  const current = decodeCaches(getPref<string[]>(HOST_CACHE_KEY, []));
  setPref<string[]>(HOST_CACHE_KEY, encodeCaches(current.filter((entry) => entry.key !== cacheKey)));
}

function openerFor(device: CloudDevice) {
  return cloudOpener(device, { onInvalidated: () => device.forget(browserCredentialStorage()) });
}
