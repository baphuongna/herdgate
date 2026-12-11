/*
 * Vòng 4 (§13.3): mô hình của Explorer Machine → Space → Tab → Pane. Hàm thuần — không socket,
 * không React — nên `node --test` chạy thẳng (test/explorer-model.test.ts).
 *
 * Bốn nguồn gộp thành một `MachineNode[]`:
 *   1. host Herdr đang kết nối (session: hello + snapshot) — spaces → tabs (chỉ khi > 1) → panes,
 *      kèm terminal herdr-core chạy ngay trên host đó (không có `machineId`);
 *   2. máy trong fleet hc (`MachineSummary` + terminal có `machineId`), nhóm theo machineId;
 *   3. host đã lưu nhưng chưa kết nối (`SavedHost` + cache `s6.cachedHosts`): thu gọn, tóm tắt
 *      last-known kèm thời điểm đọc.
 * Quy tắc tin cậy giữ nguyên như machines.ts: cache không bao giờ được vẽ là "online".
 */

import type { Hello } from "../protocol/hv.ts";
import type { TransportStatus } from "./transport.ts";
import type { MachineSummary, SpaceActivity, TabSummary, Terminal, TerminalMeta, WorkspaceSummary } from "../model.ts";
import type { SavedHost } from "./cloudHosts.ts";
import { paneLabel } from "./pane-label.ts";
import { activeHostKey, hostKey, type ActiveHost, type HostCacheEntry } from "./machines.ts";

const SPACE_PREFIX = "ws:";
const isSpace = ({ id }: { id: string }): boolean => id.startsWith(SPACE_PREFIX);

interface SpaceOrder {
  pinned: readonly string[];
  activity: ReadonlyMap<string, SpaceActivity>;
  savedOrder: readonly string[];
  number: ReadonlyMap<string, number>;
}

/** D02 pins lead; activity and C11 order rank Spaces inside each block, never across hosts. */
export function orderSpaces<T extends { id: string }>(nodes: readonly T[], { pinned, activity, savedOrder, number }: SpaceOrder): T[] {
  const pins = new Set(pinned);
  const saved = new Map<string, number>();
  for (const [i, id] of savedOrder.entries()) if (!saved.has(id)) saved.set(id, i);
  const spaces = nodes.filter(isSpace).map((node) => {
    const id = node.id.slice(SPACE_PREFIX.length);
    const row = activity.get(id);
    return {
      node, pinned: Number(pins.has(node.id)), active: Number(row?.active === true), key: row?.key ?? 0,
      saved: saved.get(node.id) ?? Infinity, number: number.get(id) ?? Infinity,
    };
  });
  spaces.sort((a, b) => b.pinned - a.pinned || b.active - a.active || b.key - a.key || a.saved - b.saved || a.number - b.number);
  let slot = 0;
  return nodes.map((node) => isSpace(node) ? spaces[slot++]!.node : node);
}

const SPACE_LIMIT = 10;

/** Choose the Space rows before C16 and D16 build any groups. Other rows do not take a slot. */
export function limitSpaces<T extends { id: string }>(nodes: T[], expanded: boolean): { rows: T[]; more: number } {
  const more = Math.max(0, nodes.filter(isSpace).length - SPACE_LIMIT);
  if (expanded || more === 0) return { rows: nodes, more };
  let count = 0;
  return { rows: nodes.filter((node) => !isSpace(node) || count++ < SPACE_LIMIT), more };
}

/** online · connecting · offline (mất kết nối, còn last-known) · saved (đã lưu, chưa mở). */
export type MachineNodeState = "online" | "connecting" | "offline" | "saved";
/** herdr: host đang là subject của session; fleet: máy hc; saved: host đã ghép đôi khác. */
export type MachineNodeKind = "herdr" | "fleet" | "saved";

export interface PaneLeaf {
  key: string;
  /** Tên đọc được (pane-label.ts), không phải tiêu đề thô của terminal. */
  label: string;
  /** Dòng phụ mờ: thư mục đang đứng, rút gọn; null khi không có. */
  detail: string | null;
  /** Không có tên (chỉ số / id): UI viết "Shell N". */
  untitled: boolean;
  backend: Terminal["backend"];
  /** Trạng thái agent như backend báo; null khi là shell trơn. */
  state: string | null;
  waiting: boolean;
}

export interface TabNode {
  id: string;
  label: string;
  panes: PaneLeaf[];
  waiting: number;
}

export interface SpaceNode {
  id: string;
  label: string;
  /** Chỉ có khi Space có > 1 tab (ngữ pháp Herdr: tab đơn lẻ là tầng người đọc không cần). */
  tabs: TabNode[];
  /** Mọi pane của Space, phẳng — dùng khi `tabs` rỗng và để đếm. */
  panes: PaneLeaf[];
  waiting: number;
}

export interface MachineSummaryCounts {
  spaces: number;
  panes: number;
  waiting: number;
}

export interface MachineNode {
  /** Ổn định qua kết nối/ngắt: `host:<key>` cho host, `fleet:<machineId>` cho máy hc. */
  id: string;
  kind: MachineNodeKind;
  /** Tên thô (UI tự dịch nhãn mặc định khi `name` rỗng). */
  name: string;
  /** local | cloud cho host; null cho máy fleet. */
  transport: "local" | "cloud" | null;
  /** Địa chỉ hiển thị được, không bao giờ chứa token. */
  address: string | null;
  state: MachineNodeState;
  /** Dữ liệu là bản last-known (offline hoặc cache), UI vẽ mờ. */
  lastKnown: boolean;
  /** Khi đọc bản last-known (ms); null khi dữ liệu là trực tiếp hoặc chưa từng đọc. */
  lastSeenAt: number | null;
  waiting: number;
  spaces: SpaceNode[];
  /** Terminal herdr-core (fleet, hoặc hc cục bộ trên host Herdr). */
  terminals: PaneLeaf[];
  summary: MachineSummaryCounts;
  /** Phiên bản backend như nó tự báo (hello.backends[].detail, hc version). */
  versions: Array<{ backend: string; online: boolean; detail: string | null }>;
  /** Host đã lưu tương ứng (để Connect/Forget); null nếu không có. */
  saved: SavedHost | null;
  /** Tên hc gọi máy này (`machine.connect{machine}`); chỉ có ở fleet. */
  fleetName: string | null;
  /**
   * Đợt 5: the fleet host this node belongs to (`Hosts.id`: "local" or a paired device), for a Herdr
   * host and its herdr-core machines; `null` for a saved host that is not connected.
   */
  hostId: string | null;
}

export interface ExplorerInput {
  status: TransportStatus;
  hello: Hello | null;
  terminals: readonly Terminal[];
  workspaces: readonly WorkspaceSummary[];
  tabs: readonly TabSummary[];
  machines: readonly MachineSummary[];
  metaByKey: Readonly<Record<string, TerminalMeta>>;
  waitingKeys: ReadonlySet<string>;
  active: ActiveHost;
  saved: readonly SavedHost[];
  cached: readonly HostCacheEntry[];
  /** Đợt 5: which fleet host this inventory is. Omitted or "local" keeps the unscoped node ids. */
  hostId?: string;
}

const HC_CONNECTED = new Set(["connected"]);
const HC_CONNECTING = new Set(["connecting"]);

/** Id URL-safe cho một host (khớp `HostRow.key` của machines.ts), dùng cho `#/machines/<id>`. */
export function hostNodeId(rowKey: string): string {
  return `host:${encodeURIComponent(rowKey)}`;
}

export function fleetNodeId(machineId: string, hostId?: string | null): string {
  // The local host keeps the unscoped ids this device already hides and orders; a paired host's
  // machines are scoped by it, so "local" on two machines never shares a row.
  return `fleet:${hostId && hostId !== "local" ? `${encodeURIComponent(hostId)}:` : ""}${encodeURIComponent(machineId)}`;
}

/** Whether a Herdr host node belongs to the fleet host `hostId` (a saved host's node belongs to none). */
export function nodeHostId(node: Pick<MachineNode, "hostId">): string | null {
  return node.hostId;
}

/** Key của host đang hoạt động, cùng quy ước với `hostRows` (machines.ts). */
export function activeRowKey(active: ActiveHost): string {
  return activeHostKey(active) ?? `active:${active.where}`;
}

/** Pane từ bản last-known: chỉ còn tiêu đề thô, nên đặt tên lại từ đó. */
function cachedLeaf(pane: { key: string; label: string; backend: Terminal["backend"]; status?: string | null }): PaneLeaf {
  const named = paneLabel({ key: pane.key, id: pane.key, backend: pane.backend, label: pane.label, status: null, attachable: false });
  return { key: pane.key, label: named.primary, detail: named.secondary, untitled: named.untitled === true, backend: pane.backend, state: pane.status ?? null, waiting: pane.status === "blocked" };
}

function leafOf(term: Terminal, meta: TerminalMeta | undefined, waitingKeys: ReadonlySet<string>): PaneLeaf {
  const named = paneLabel(term, meta);
  return {
    key: term.key,
    label: named.primary,
    detail: named.secondary,
    untitled: named.untitled === true,
    backend: term.backend,
    state: term.status?.state ?? null,
    waiting: waitingKeys.has(term.key),
  };
}

const countWaiting = (panes: readonly PaneLeaf[]): number => panes.filter((pane) => pane.waiting).length;

/** Spaces → tabs → panes của host Herdr; tab chỉ giữ lại khi Space có > 1 tab. */
export function buildSpaces(input: Pick<ExplorerInput, "terminals" | "workspaces" | "tabs" | "metaByKey" | "waitingKeys">): SpaceNode[] {
  const tuiPanes = input.terminals.filter((term) => term.backend === "tui");
  return input.workspaces.map((workspace) => {
    const panes = tuiPanes
      .filter((term) => term.workspaceId === workspace.id)
      .map((term) => leafOf(term, input.metaByKey[term.key], input.waitingKeys));
    const ownTabs = input.tabs.filter((tab) => tab.workspaceId === workspace.id);
    const tabs: TabNode[] = ownTabs.length > 1
      ? ownTabs.map((tab) => {
          const tabPanes = tuiPanes
            .filter((term) => term.tabId === tab.id)
            .map((term) => leafOf(term, input.metaByKey[term.key], input.waitingKeys));
          return { id: tab.id, label: tab.label, panes: tabPanes, waiting: countWaiting(tabPanes) };
        })
      : [];
    return { id: workspace.id, label: workspace.label, tabs, panes, waiting: countWaiting(panes) };
  });
}

function fleetState(machineState: string | undefined, sessionOnline: boolean): MachineNodeState {
  if (!sessionOnline) return "offline";
  if (machineState && HC_CONNECTED.has(machineState)) return "online";
  if (machineState && HC_CONNECTING.has(machineState)) return "connecting";
  return "offline";
}

function herdrState(status: TransportStatus): MachineNodeState {
  if (status === "online") return "online";
  if (status === "connecting" || status === "reconnecting") return "connecting";
  return "offline";
}

function summaryOf(spaces: readonly SpaceNode[], terminals: readonly PaneLeaf[]): MachineSummaryCounts {
  const spacePanes = spaces.reduce((sum, space) => sum + space.panes.length, 0);
  const waiting = spaces.reduce((sum, space) => sum + space.waiting, 0) + countWaiting(terminals);
  return { spaces: spaces.length, panes: spacePanes + terminals.length, waiting };
}

function herdrNode(input: ExplorerInput): MachineNode | null {
  const { active, status } = input;
  // Giống hostRows: `idle` nghĩa là chưa mở gì, hoặc đã chủ động đóng.
  if (active.kind === "none" || status === "idle") return null;
  const key = activeRowKey(active);
  const savedMatch = input.saved.find((host) => hostKey(host) === key) ?? null;
  const spaces = buildSpaces(input);
  const terminals = input.terminals
    .filter((term) => term.backend === "hc" && !term.machineId)
    .map((term) => leafOf(term, input.metaByKey[term.key], input.waitingKeys));
  const summary = summaryOf(spaces, terminals);
  const state = herdrState(status);
  return {
    id: hostNodeId(key),
    kind: "herdr",
    // Đợt 5: a host is called by its own name (the Gate room's); the device this browser is paired
    // as stands in only for a temporary connection.
    name: active.hostName ?? (active.kind === "cloud" && active.identity && active.device ? active.device : ""),
    transport: active.kind,
    address: active.where,
    state,
    lastKnown: state !== "online",
    lastSeenAt: null,
    waiting: summary.waiting,
    spaces,
    terminals,
    summary,
    versions: (input.hello?.backends ?? []).map((backend) => ({ backend: backend.backend, online: backend.online, detail: backend.detail ?? null })),
    saved: savedMatch,
    fleetName: null,
    hostId: input.hostId ?? "local",
  };
}

function fleetNodes(input: ExplorerInput): MachineNode[] {
  const sessionOnline = input.status === "online";
  const byId = new Map<string, Terminal[]>();
  for (const term of input.terminals) {
    if (term.backend !== "hc" || !term.machineId) continue;
    const list = byId.get(term.machineId) ?? [];
    list.push(term);
    byId.set(term.machineId, list);
  }
  const ids = [...input.machines.map((machine) => machine.id), ...byId.keys()];
  const seen = new Set<string>();
  const nodes: MachineNode[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const summaryRow = input.machines.find((machine) => machine.id === id);
    const own = byId.get(id) ?? [];
    const terminals = own.map((term) => leafOf(term, input.metaByKey[term.key], input.waitingKeys));
    const summary = summaryOf([], terminals);
    const state = fleetState(summaryRow?.state, sessionOnline);
    nodes.push({
      id: fleetNodeId(id, input.hostId),
      kind: "fleet",
      name: summaryRow?.name ?? own[0]?.machine ?? id,
      transport: null,
      address: summaryRow?.target ?? summaryRow?.host ?? null,
      state,
      lastKnown: !sessionOnline,
      lastSeenAt: null,
      waiting: summary.waiting,
      spaces: [],
      terminals,
      summary,
      versions: summaryRow?.version ? [{ backend: "hc", online: state === "online", detail: summaryRow.version }] : [],
      saved: null,
      fleetName: summaryRow?.name ?? own[0]?.machine ?? null,
      hostId: input.hostId ?? "local",
    });
  }
  return nodes;
}

/** Spaces last-known từ cache: chỉ tên + số pane, không tab (cache không lưu cấu trúc tab). */
/** A cache written before workspaces were kept (or by hand) has none: an empty tree, never a crash. */
function cachedWorkspaces(entry: HostCacheEntry): HostCacheEntry["workspaces"] {
  return Array.isArray(entry.workspaces) ? entry.workspaces : [];
}

function cachedSpaces(entry: HostCacheEntry): SpaceNode[] {
  return cachedWorkspaces(entry).map((workspace) => {
    const panes: PaneLeaf[] = entry.panes
      .filter((pane) => pane.backend === "tui" && (pane.workspace === workspace.label || pane.workspace === workspace.id))
      .map((pane) => cachedLeaf(pane));
    return { id: workspace.id, label: workspace.label, tabs: [], panes, waiting: countWaiting(panes) };
  });
}

function savedNodes(input: ExplorerInput, skipKey: string | null): MachineNode[] {
  const cacheByKey = new Map(input.cached.map((entry) => [entry.key, entry]));
  const nodes: MachineNode[] = [];
  for (const host of input.saved) {
    const key = hostKey(host);
    if (key === skipKey) continue;
    const cache = cacheByKey.get(key) ?? null;
    const spaces = cache ? cachedSpaces(cache) : [];
    const terminals: PaneLeaf[] = cache
      ? cache.panes.filter((pane) => pane.backend === "hc").map((pane) => cachedLeaf(pane))
      : [];
    const summary = cache
      ? { spaces: cachedWorkspaces(cache).length, panes: cache.panes.length, waiting: cache.panes.filter((pane) => pane.status === "blocked").length }
      : { spaces: 0, panes: 0, waiting: 0 };
    nodes.push({
      id: hostNodeId(key),
      kind: "saved",
      name: host.roomName || host.deviceName || host.roomId,
      transport: "cloud",
      address: host.gateHost,
      state: "saved",
      lastKnown: true,
      lastSeenAt: cache?.at ?? null,
      // Số đang chờ từ cache không phải sự thật hiện tại: không đưa lên huy hiệu "đang chờ".
      waiting: 0,
      spaces,
      terminals,
      summary,
      versions: (cache?.backendStates ?? []).map((backend) => ({ backend: backend.backend, online: false, detail: backend.detail ?? null })),
      saved: host,
      fleetName: null,
      hostId: null,
    });
  }
  return nodes;
}

/**
 * Gộp mọi nguồn thành danh sách máy cho Explorer. Thứ tự: host đang kết nối, fleet hc, host đã lưu.
 * Host đã lưu trùng với host đang kết nối không bị vẽ hai lần (giống `hostRows`).
 */
export function buildMachineNodes(input: ExplorerInput): MachineNode[] {
  const herdr = herdrNode(input);
  const skip = herdr ? activeRowKey(input.active) : null;
  return [...(herdr ? [herdr] : []), ...fleetNodes(input), ...savedNodes(input, skip)];
}

/** Tổng pane đang chờ trên mọi máy trực tiếp (bỏ qua cache). */
export function totalWaiting(nodes: readonly MachineNode[]): number {
  return nodes.reduce((sum, node) => sum + (node.lastKnown && node.kind === "saved" ? 0 : node.waiting), 0);
}

export function findMachineNode(nodes: readonly MachineNode[], id: string | null | undefined): MachineNode | null {
  if (!id) return null;
  return nodes.find((node) => node.id === id) ?? null;
}

// ---- E3: what the Explorer selects once a close lands ----

/** The least of a pane the picker needs: the ids that say where it stands and the key it is selected by. */
export interface ClosablePane {
  key: string;
  id: string;
  workspaceId?: string;
  tabId?: string;
}

export interface TabRef {
  id: string;
  workspaceId: string;
}

/** E3b: what a pane's close takes with it — Herdr's own three rungs (`workspace.rs` `close_pane`). */
export type CloseCascade = "pane" | "tab" | "space";

/**
 * E3b: the rung a pane close reaches, mirrored from Herdr:
 * `pane` while its tab holds another pane, then `tab`, then `space` when that tab is the space's only
 * one (`workspace.rs:1124-1145`: `pane_count <= 1` then `tab_count <= 1` closes the workspace).
 * The counts are the snapshot's, so an answer can only be as fresh as the question it was asked at;
 * the confirm re-checks the rows before writing.
 */
export function closeCascadeOf(
  closed: ClosablePane,
  panes: readonly ClosablePane[],
  tabs: readonly TabRef[],
): CloseCascade {
  if (!closed.tabId) return "pane";
  const inTab = panes.filter((pane) => pane.tabId === closed.tabId).length;
  if (inTab > 1) return "pane";
  const inSpace = tabs.filter((tab) => tab.workspaceId === closed.workspaceId).length;
  return inSpace > 1 ? "tab" : "space";
}

/**
 * E3b: Herdr refuses to close the last tab of a space (`app/api/tabs.rs:245-251`, `tab_close_failed`
 * "cannot close the last tab in a workspace"). The question is refused here instead of sending a write
 * that is known to fail.
 */
export function isOnlyTabOfSpace(tabId: string, tabs: readonly TabRef[]): boolean {
  const tab = tabs.find((item) => item.id === tabId);
  if (!tab) return false;
  return tabs.filter((item) => item.workspaceId === tab.workspaceId).length <= 1;
}

/**
 * E3: which pane the Explorer should open once `closed` is gone. Preference, in order: the sibling
 * that now sits where it did (the nearest pane of its tab in the order the session reported), then the
 * first pane of the next tab of that space (wrapping to its first tab), then the first pane of the
 * next space that still holds one. `null` when the session holds no pane at all — the caller keeps
 * what it had rather than selecting a row that no longer exists.
 *
 * Only panes are ever returned: a `tab:` or `ws:` row is not a selection the store can keep
 * (`session.ts` normalises `selected` against live pane keys on every snapshot, so a row key would
 * be dropped one refresh later).
 */
export function paneToSelectAfterClose(
  closed: ClosablePane,
  panes: readonly ClosablePane[],
  tabs: readonly TabRef[],
): string | null {
  const alive = panes.filter((pane) => pane.key !== closed.key);
  const key = closed.key;
  const tabId = closed.tabId;
  const spaceId = closed.workspaceId;

  if (tabId) {
    // The nearest survivor of the same tab, by the distance to the closed pane's own place in the
    // reported order: the pane that takes the slot, not simply the first of the tab.
    const index = panes.findIndex((pane) => pane.key === key);
    const siblings = alive
      .map((pane, i) => ({ pane, i }))
      .filter(({ pane }) => pane.tabId === tabId);
    if (siblings.length > 0) {
      const before = index < 0 ? [] : siblings.filter(({ i }) => i < index);
      if (before.length > 0) return before[before.length - 1]!.pane.key;
      return siblings[0]!.pane.key;
    }
  }

  // The next tab of the same space, in the order the session reported tabs, wrapping once.
  if (spaceId) {
    const order = tabs.filter((tab) => tab.workspaceId === spaceId).map((tab) => tab.id);
    const start = tabId && order.includes(tabId) ? order.indexOf(tabId) : -1;
    for (let step = 1; step <= order.length; step++) {
      const tab = order[(start + step + order.length) % order.length];
      const first = alive.find((pane) => pane.tabId === tab);
      if (first) return first.key;
    }
  }

  // The next space that still holds a pane, in the order the session reported its tabs.
  const spaces: string[] = [];
  for (const tab of tabs) if (!spaces.includes(tab.workspaceId)) spaces.push(tab.workspaceId);
  const spaceIndex = spaceId ? spaces.indexOf(spaceId) : -1;
  for (let step = 1; step <= spaces.length; step++) {
    const space = spaces[(spaceIndex + step + spaces.length) % spaces.length];
    const first = alive.find((pane) => pane.workspaceId === space);
    if (first) return first.key;
  }

  // No usable parent at all (a session that reports no tabs): the first pane left, if any.
  return alive[0]?.key ?? null;
}

/** E3: the pane a close of `tabId` should leave selected — the first pane of the next tab or space. */
export function paneToSelectAfterClosingTab(
  tabId: string,
  panes: readonly ClosablePane[],
  tabs: readonly TabRef[],
): string | null {
  const tab = tabs.find((item) => item.id === tabId);
  const closed: ClosablePane = { key: `tab:${tabId}`, id: "", tabId, ...(tab ? { workspaceId: tab.workspaceId } : {}) };
  // A tab closes with every pane in it, so none of them survives to be picked.
  return paneToSelectAfterClose(closed, panes.filter((pane) => pane.tabId !== tabId), tabs);
}

/** E3: the pane a close of `workspaceId` should leave selected. */
export function paneToSelectAfterClosingSpace(
  workspaceId: string,
  panes: readonly ClosablePane[],
  tabs: readonly TabRef[],
): string | null {
  return paneToSelectAfterClose({ key: `ws:${workspaceId}`, id: "", workspaceId }, panes.filter((pane) => pane.workspaceId !== workspaceId), tabs);
}
