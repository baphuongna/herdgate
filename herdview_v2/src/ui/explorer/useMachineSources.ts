/*
 * Vòng 4: nguồn dữ liệu chung cho Explorer và trang chi tiết máy — host đã lưu (storage), cache
 * last-known (`s6.cachedHosts`) và các host đang hoạt động — cùng các lối kết nối/ngắt/quên có sẵn.
 * Explorer luôn mount nên việc ghi cache đặt ở đây; trước đây chỉ chạy khi Machines view mở.
 *
 * Đợt 5 (nhiều host cùng lúc): "đang hoạt động" là cả fleet (`hosts.ts`): mỗi host có session riêng,
 * trạng thái riêng, và cây Máy → Space → Tab → Pane của riêng nó. Danh sách máy gộp theo thứ tự
 * fleet — host, rồi các máy herdr-core của host đó — rồi host đã lưu chưa mở.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { hosts, useHosts, type HostSession } from "@/lib/client/hosts";
import { type CloudDevice } from "@/lib/client/cloudCredentials";
import { credentialStorage } from "@/lib/client/credential-sync";
import { savedDevice, savedHosts, type SavedHost } from "@/lib/client/cloudHosts";
import { cloudOpener } from "@/lib/client/cloudTransport";
import { forgetDevice } from "@/lib/client/fleet-boot";
import { getPref, setPref, subscribePrefs } from "@/lib/client/prefs";
import { rosterStore } from "@/lib/client/gateRoster";
import {
  HOST_CACHE_KEY, activeHealth, activeHostKey, cacheEntry, decodeCaches, encodeCaches, fleetRows, hostActive, hostKey, mergeCache,
  type ActiveHost, type HostCacheEntry, type HostRow,
} from "@/lib/client/machines";
import { buildMachineNodes, type MachineNode } from "@/lib/client/explorer-model";
import { buildRoster } from "@/lib/client/roster";
import type { SessionState } from "@/lib/client/session";

/** Khoảng gom nhiều snapshot liên tiếp thành một lần ghi cache. */
const CACHE_WRITE_DELAY_MS = 400;

/** Một host đang kết nối, với session của chính nó. */
export interface LiveSource {
  host: HostSession;
  state: SessionState;
  active: ActiveHost;
}

export interface MachineSources {
  /** Host đang hiện trên Workbench (mọi view theo host vẽ host này). */
  state: SessionState;
  active: ActiveHost;
  hosts: readonly LiveSource[];
  saved: SavedHost[];
  cached: HostCacheEntry[];
  /** Cây gộp: mỗi host → máy herdr-core của host đó, rồi host đã lưu chưa mở. */
  nodes: MachineNode[];
  /** Hàng của bảng Machines cho các host (đã gọi `fleetRows`, chưa lọc Máy ẩn). */
  rows: HostRow[];
  /** Pane đang chờ trên mọi host trực tiếp, để đếm "cần anh". */
  waitingKeys: ReadonlySet<string>;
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

const NO_WAITING: ReadonlySet<string> = new Set();

/**
 * Every connected host with its current state; re-renders when any host's state changes. The version
 * only moves on a state change, not on the fleet's other notices (a draft keystroke, a host switch).
 */
export function useFleetStates(): readonly LiveSource[] {
  const fleet = useHosts();
  const hostList = fleet.hosts;
  const [statesVersion, setStatesVersion] = useState(0);
  useEffect(() => {
    const stops = hostList.map((host) => host.listen(() => setStatesVersion((n) => n + 1)));
    return () => { for (const stop of stops) stop(); };
  }, [hostList]);
  return useMemo<LiveSource[]>(() => hostList.map((host) => ({ host, state: host.state, active: hostActive(host) })), [hostList, statesVersion]);
}

/** The panes waiting on the user across the whole fleet (the header's "Needs you" count). */
export function useFleetWaiting(): number {
  const live = useFleetStates();
  return useMemo(() => live.reduce((sum, item) => sum + buildRoster(item.state).waitingKeys.size, 0), [live]);
}

export function useMachineSources(): MachineSources {
  const fleet = useHosts();
  const version = usePrefsVersion();
  // Đợt 5: host names as the Gate's roster gives them (a device saved before the name was kept).
  const rosterProbes = useSyncExternalStore(rosterStore.subscribe, rosterStore.get, rosterStore.get);
  useEffect(() => hosts.adoptRoster(rosterProbes), [rosterProbes]);
  const hostList = fleet.hosts;
  // Một session đổi state: vẽ lại danh sách (các host kể cả host nền). Số phiên bản này chỉ đổi khi
  // state của một host đổi, không theo các lần phát khác của fleet (gõ nháp, đổi host đang xem).
  const [statesVersion, setStatesVersion] = useState(0);
  useEffect(() => {
    const stops = hostList.map((host) => host.listen(() => setStatesVersion((n) => n + 1)));
    return () => { for (const stop of stops) stop(); };
  }, [hostList]);
  const bumpVersion = fleet.active.state.status;
  const hostCount = fleet.hosts.length;
  // `state.status` cũng là phụ thuộc: một lần ghép đôi ghi credential mà không phát sự kiện nào.
  const saved = useMemo(() => savedHosts(credentialStorage()), [version, bumpVersion, hostCount]);
  const cached = useMemo(() => decodeCaches(getPref<string[]>(HOST_CACHE_KEY, [])), [version]);
  const live = useMemo<LiveSource[]>(() => hostList.map((host) => ({ host, state: host.state, active: hostActive(host) })), [hostList, statesVersion]);
  const active = live.find((item) => item.host === fleet.active) ?? live[0]!;
  const nodes = useMemo(() => {
    const connected: MachineNode[] = [];
    const waiting = new Set<string>();
    for (const item of live) {
      const roster = buildRoster(item.state);
      for (const key of roster.waitingKeys) waiting.add(key);
      connected.push(...buildMachineNodes({
        status: item.state.status, hello: item.state.hello, terminals: item.state.terminals, workspaces: item.state.workspaces,
        tabs: item.state.tabs, machines: item.state.machines, metaByKey: item.state.metaByKey, waitingKeys: roster.waitingKeys,
        active: item.active, saved: saved.filter((host) => hostKey(host) === activeHostKey(item.active)), cached: [], hostId: item.host.id,
      }));
    }
    // Host đã lưu chưa mở: hàng riêng. Host nào đã có trong fleet thì hàng của nó là hàng đang
    // kết nối ở trên — không vẽ thêm hàng "đã lưu" cho cùng một device.
    const openKeys = new Set(live.map((item) => activeHostKey(item.active)).filter((key): key is string => key !== null));
    const rest = buildMachineNodes({ status: "idle", hello: null, terminals: [], workspaces: [], tabs: [], machines: [], metaByKey: {},
      waitingKeys: NO_WAITING, active: { kind: "none", where: "", device: null, identity: null, auth: null, gate: null, roomId: null, scope: null },
      saved: saved.filter((host) => !openKeys.has(hostKey(host))), cached: cached.filter((entry) => !openKeys.has(entry.key)) });
    return { nodes: [...connected, ...rest], waiting };
  }, [live, saved, cached]);
  const rows = useMemo(() => fleetRows({ fleet: live.map((item) => ({ active: item.active, state: item.state })), saved, cached }), [live, saved, cached]);
  return { state: active.state, active: active.active, hosts: live, saved, cached, nodes: nodes.nodes, rows, waitingKeys: nodes.waiting };
}

/** Ghi inventory đã xác nhận của mọi host cloud vào cache last-known (E02), mỗi host một mục. */
export function useHostCacheWriter(sources: readonly LiveSource[]): void {
  const written = useRef(new Set<string>());
  useEffect(() => {
    const timers = sources.map(({ active, state }) => {
      if (state.status !== "online" || !state.hello || active.kind !== "cloud") return undefined;
      if (activeHealth(state) !== "online") return undefined;
      const entry = cacheEntry({
        active, backends: state.hello.backends, machines: state.machines, terminals: state.terminals,
        workspaces: state.workspaces, meta: state.metaByKey,
      });
      if (!entry) return undefined;
      const stamp = `${entry.key}:${entry.at}:${entry.panes.length}`;
      return setTimeout(() => {
        if (written.current.has(entry.key) && written.current.has(stamp)) return;
        written.current.add(stamp);
        const current = decodeCaches(getPref<string[]>(HOST_CACHE_KEY, []));
        setPref<string[]>(HOST_CACHE_KEY, encodeCaches(mergeCache(current, entry)));
      }, CACHE_WRITE_DELAY_MS);
    });
    return () => { for (const timer of timers) if (timer) clearTimeout(timer); };
  }, [sources]);
}

export type ConnectResult = "ok" | "gone";

/**
 * Mở một host đã lưu vào fleet (nối tiếp các host đang có, không thay host nào): secret chỉ được
 * đọc lúc bấm. Host vừa mở hiện lên Workbench.
 */
export function connectSaved(host: Pick<SavedHost, "gate" | "deviceId">, options: { activate?: boolean } = {}): ConnectResult {
  const device = savedDevice(host.gate, host.deviceId, credentialStorage());
  if (!device) return "gone";
  hosts.openCloud({ gate: device.gate, deviceId: device.id, deviceName: device.name, roomName: device.roomName, roomId: device.roomId, scope: device.scope }, {
    opener: cloudOpener(device, { onInvalidated: () => forgetDevice(device, credentialStorage()) }),
    fromSaved: true,
    ...(options.activate === false ? { activate: false } : {}),
  });
  return "ok";
}

/** Ngắt một host: host đã lưu rời fleet cho tới khi mở lại hoặc tải lại trang; bridge cục bộ chỉ ngắt. */
export function disconnectHost(host: HostSession): void {
  hosts.pause(host.id);
}

/** Thử lại một host: host đã lưu đi lại lối đã lưu, bridge cục bộ mở lại URL của nó. */
export function retryHost(host: HostSession): ConnectResult {
  return hosts.retry(host.id) ? "ok" : "gone";
}

/** Xoá host đã lưu khỏi trình duyệt này (credential + cache). Không đụng host từ xa. */
export function forgetSaved(host: Pick<SavedHost, "gate" | "deviceId">, cacheKey: string): void {
  const storage = credentialStorage();
  const device = savedDevice(host.gate, host.deviceId, storage);
  if (device) forgetDevice(device, storage);
  const current = decodeCaches(getPref<string[]>(HOST_CACHE_KEY, []));
  setPref<string[]>(HOST_CACHE_KEY, encodeCaches(current.filter((entry) => entry.key !== cacheKey)));
}

/** Cùng lối mở device với hộp thoại kết nối (để các nơi khác gọi nếu cần). */
export function openerFor(device: CloudDevice) {
  return cloudOpener(device, { onInvalidated: () => forgetDevice(device, credentialStorage()) });
}
