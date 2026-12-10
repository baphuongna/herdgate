/*
 * Explorer (ticket 11, 05-screens §2): các phép sắp xếp thuần — ghim/ẩn Space, thứ tự do người dùng chọn, 10 Space
 * rồi "thêm", danh sách hoạt động gần đây, và đích của một lần chuyển pane. Không DOM, không React, không i18n:
 * `node --test` chạy thẳng (test/explorer-arrange.test.ts). Mô hình Machine → Space → Tab → Pane vẫn là của
 * `lib/client/explorer-model.ts`; file này chỉ đổi thứ tự và số hàng được vẽ.
 */
import type { MachineNode, SpaceNode } from "../../lib/client/explorer-model.ts";
import type { SpaceActivity, TabSummary, Terminal, WorkspaceSummary } from "../../lib/model.ts";

/** Một host mở ra tối đa chừng này Space, rồi tới hàng "thêm" (D16, giữ nguyên số của v1). */
export const SPACES_SHOWN = 10;
/** Hoạt động gần đây: số hàng tối đa. */
export const RECENT_SHOWN = 5;

/** Khóa ổn định của một Space qua nhiều host: `<machine node id>|<space id>`. */
export const spaceKey = (machineId: string, spaceId: string): string => `${machineId}|${spaceId}`;

export interface Arrangement {
  pinned: readonly string[];
  hidden: readonly string[];
  /** Thứ tự người dùng đặt (khóa Space), chỉ dùng khi hai Space bằng nhau về ghim và hoạt động. */
  order: readonly string[];
  /** Hoạt động của từng host (theo `MachineNode.hostId`). */
  activity: (hostId: string | null) => ReadonlyMap<string, SpaceActivity>;
  /** Host đã bấm "thêm". */
  expanded: ReadonlySet<string>;
  showHidden: boolean;
}

export interface Arranged {
  machines: MachineNode[];
  /** Số Space còn lại sau hàng thứ 10, theo machine id; chỉ có mục khi > 0. */
  more: ReadonlyMap<string, number>;
  /** Số Space đang bị ẩn (không tính khi `showHidden`). */
  hidden: number;
}

/** Ghim trước; rồi Space đang hoạt động, mới nhất trước; rồi thứ tự đã lưu; rồi thứ tự gốc. */
function ranked(machine: MachineNode, arr: Arrangement): SpaceNode[] {
  const pins = new Set(arr.pinned);
  const saved = new Map<string, number>();
  for (const [index, key] of arr.order.entries()) if (!saved.has(key)) saved.set(key, index);
  const activity = arr.activity(machine.hostId);
  return machine.spaces
    .map((space, index) => ({ space, index, key: spaceKey(machine.id, space.id) }))
    .map((item) => {
      const row = activity.get(item.space.id);
      return { ...item, pinned: pins.has(item.key), active: row?.active === true, recency: row?.key ?? 0, saved: saved.get(item.key) ?? Infinity };
    })
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || Number(b.active) - Number(a.active) || b.recency - a.recency || a.saved - b.saved || a.index - b.index)
    .map((item) => item.space);
}

export function arrange(machines: readonly MachineNode[], arr: Arrangement): Arranged {
  const hiddenKeys = new Set(arr.hidden);
  const more = new Map<string, number>();
  let hidden = 0;
  const shown = machines.map((machine) => {
    const visible = ranked(machine, arr).filter((space) => {
      const isHidden = hiddenKeys.has(spaceKey(machine.id, space.id));
      if (isHidden) hidden += 1;
      return arr.showHidden || !isHidden;
    });
    const rest = arr.expanded.has(machine.id) ? 0 : Math.max(0, visible.length - SPACES_SHOWN);
    if (rest > 0) more.set(machine.id, rest);
    return { ...machine, spaces: rest > 0 ? visible.slice(0, SPACES_SHOWN) : visible };
  });
  return { machines: shown, more, hidden: arr.showHidden ? 0 : hidden };
}

/** Thêm khóa vào danh sách nếu chưa có, bỏ nếu đã có. Trả bản sao mới. */
export function toggled(list: readonly string[], key: string): string[] {
  return list.includes(key) ? list.filter((item) => item !== key) : [...list, key];
}

/**
 * Dời `key` một bước lên/xuống trong thứ tự các Space đang hiện (`visible`, đã xếp). Thứ tự lưu được dựng lại từ
 * danh sách hiện tại để một Space chưa từng được xếp cũng có chỗ; khóa của Space không còn hiện được giữ ở cuối.
 */
export function movedInOrder(order: readonly string[], visible: readonly string[], key: string, step: -1 | 1): string[] {
  const at = visible.indexOf(key);
  const to = at + step;
  if (at < 0 || to < 0 || to >= visible.length) return [...order];
  const next = [...visible];
  [next[at], next[to]] = [next[to]!, next[at]!];
  const shown = new Set(next);
  return [...next, ...order.filter((item) => !shown.has(item))];
}

export interface RecentSpace {
  machineId: string;
  hostId: string | null;
  space: SpaceNode;
  key: string;
}

/** Các Space vừa có thay đổi, mới nhất trước, trên mọi host. Space chưa từng thay đổi (key 0) không vào danh sách. */
export function recentSpaces(machines: readonly MachineNode[], activity: Arrangement["activity"], limit = RECENT_SHOWN): RecentSpace[] {
  const rows: Array<RecentSpace & { recency: number }> = [];
  for (const machine of machines) {
    const seen = activity(machine.hostId);
    for (const space of machine.spaces) {
      const row = seen.get(space.id);
      if (row && row.key > 0) rows.push({ machineId: machine.id, hostId: machine.hostId, space, key: spaceKey(machine.id, space.id), recency: row.key });
    }
  }
  return rows.sort((a, b) => b.recency - a.recency).slice(0, limit).map(({ recency: _recency, ...row }) => row);
}

export type MoveTarget =
  | { kind: "tab"; tabId: string; spaceLabel: string; tabLabel: string }
  | { kind: "newTab"; workspaceId: string; spaceLabel: string };

export interface MoveSource {
  workspaces: readonly Pick<WorkspaceSummary, "id" | "label">[];
  tabs: readonly Pick<TabSummary, "id" | "workspaceId" | "label">[];
  terminals: readonly Pick<Terminal, "key" | "tabId" | "workspaceId">[];
}

/**
 * Nơi một pane có thể đi, đọc từ state của chính host chứa nó: mọi tab của host (kể cả tab của Space khác), trừ tab
 * pane đang ở, rồi "tab mới" cho từng Space. Chuyển giữa Space = chọn tab của Space khác; không cần chuột.
 */
export function moveTargets(source: MoveSource, paneKey: string): MoveTarget[] {
  const pane = source.terminals.find((item) => item.key === paneKey);
  if (!pane) return [];
  const labelOf = new Map(source.workspaces.map((space) => [space.id, space.label]));
  const tabs = source.tabs
    .filter((tab) => tab.id !== pane.tabId && labelOf.has(tab.workspaceId))
    .map<MoveTarget>((tab) => ({ kind: "tab", tabId: tab.id, spaceLabel: labelOf.get(tab.workspaceId)!, tabLabel: tab.label }));
  const fresh = source.workspaces.map<MoveTarget>((space) => ({ kind: "newTab", workspaceId: space.id, spaceLabel: space.label }));
  return [...tabs, ...fresh];
}
