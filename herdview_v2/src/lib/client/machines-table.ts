/*
 * Đợt 4d (blueprint §13.9): màn Machines vẽ đúng danh sách máy của sidebar (`buildMachineNodes`), mỗi
 * máy một hàng cùng kiểu — host Herdr đang kết nối, từng máy herdr-core, host đã lưu — rồi thêm các
 * host herdgate báo mà trình duyệt này chưa ghép đôi. `hostRows` (machines.ts) chỉ còn là nguồn tên
 * và presence Gate cho các hàng host; nó không còn quyết định có bao nhiêu hàng.
 *
 * Ví dụ: sidebar = [Local host (herdr), home-tui (fleet), laptop-tui (fleet), home (saved)]
 *   → machineTableRows(...) = 4 hàng "node" cùng thứ tự, + 1 hàng "gate" nếu Gate còn báo host khác.
 */
import type { HostHealth, HostRow } from "./machines.ts";
import { hostNodeId, type MachineNode } from "./explorer-model.ts";

export type GateHostRow = Extract<HostRow, { kind: "gate" }>;

export type MachineTableRow =
  | { kind: "node"; key: string; node: MachineNode; host: HostRow | null }
  | { kind: "gate"; key: string; host: GateHostRow };

/**
 * Một hàng cho mỗi máy của sidebar, rồi các host chỉ Gate biết. Key của hàng host giữ đúng key cũ của
 * `hostRows` để thứ tự / ẩn đã lưu vẫn áp dụng; máy fleet dùng id node của nó.
 */
export function machineTableRows(nodes: readonly MachineNode[], hosts: readonly HostRow[]): MachineTableRow[] {
  const hostByNode = new Map<string, HostRow>();
  for (const host of hosts) if (host.kind !== "gate") hostByNode.set(hostNodeId(host.key), host);
  const rows: MachineTableRow[] = nodes.map((node) => {
    const host = hostByNode.get(node.id) ?? null;
    return { kind: "node", key: host?.key ?? node.id, node, host };
  });
  for (const host of hosts) if (host.kind === "gate") rows.push({ kind: "gate", key: host.key, host });
  return rows;
}

/** Host đang kết nối không bao giờ bị ẩn: ẩn nó trông như mất kết nối. */
export function isPinnedRow(row: MachineTableRow): boolean {
  return row.kind === "node" && row.node.kind === "herdr";
}

export function tableRowHidden(row: MachineTableRow, hidden: readonly string[]): boolean {
  return !isPinnedRow(row) && hidden.includes(row.key);
}

/** Các hàng được vẽ; nếu mọi hàng đều bị ẩn thì vẫn vẽ hàng đầu, để màn không trống vô cớ. */
export function visibleTableRows(rows: readonly MachineTableRow[], hidden: readonly string[]): MachineTableRow[] {
  const shown = rows.filter((row) => !tableRowHidden(row, hidden));
  return shown.length > 0 ? shown : rows.slice(0, 1);
}

/** Danh sách ẩn mới sau khi bật/tắt `key`; hàng ghim hoặc key lạ thì giữ nguyên. */
export function toggleTableHidden(rows: readonly MachineTableRow[], hidden: readonly string[], key: string): string[] {
  const row = rows.find((item) => item.key === key);
  if (!row || isPinnedRow(row)) return [...hidden];
  return hidden.includes(key) ? hidden.filter((item) => item !== key) : [...hidden, key];
}

/** Key mọi pane của riêng máy này: pane trong các Space + terminal herdr-core của nó. */
export function nodePaneKeys(node: MachineNode): string[] {
  return [...node.spaces.flatMap((space) => space.panes.map((pane) => pane.key)), ...node.terminals.map((leaf) => leaf.key)];
}

const NODE_HEALTH: Record<MachineNode["state"], HostHealth> = { online: "online", connecting: "checking", offline: "offline", saved: "unknown" };

/**
 * Tình trạng của hàng. Host đang kết nối theo inventory của session (như trước); host đã lưu theo
 * presence Gate nếu Gate có báo; máy herdr-core theo trạng thái hc tự báo.
 */
export function rowHealth(row: MachineTableRow): HostHealth {
  if (row.kind === "gate") return row.host.health;
  if (row.host && row.node.kind !== "fleet") return row.host.health;
  return NODE_HEALTH[row.node.state];
}

/** Ba cách sắp bảng Machines (learn-08): thứ tự nguồn (hôm nay), theo tên, và theo trạng thái (đang online trước). */
export const MACHINE_SORTS = ["source", "name", "state"] as const;
export type MachineSort = (typeof MACHINE_SORTS)[number];

/**
 * Sắp lại các hàng đã lọc. `source` trả lại đúng thứ tự nhận vào (host, rồi máy fleet, rồi SSH) — nên mặc định
 * không đổi bảng. `name` và `state` so theo chữ người dùng thấy; hai hàng bằng nhau thì giữ thứ tự nguồn
 * (`Array.prototype.sort` của Node là ổn định), để bảng không nhảy giữa hai lần vẽ.
 */
export function sortMachineRows<T>(items: readonly T[], sort: MachineSort, nameOf: (item: T) => string, onlineOf: (item: T) => boolean): T[] {
  if (sort === "source") return [...items];
  const byName = (a: T, b: T): number => nameOf(a).localeCompare(nameOf(b), undefined, { sensitivity: "base" });
  const order = [...items].sort(byName);
  if (sort === "name") return order;
  return [...order].sort((a, b) => Number(onlineOf(b)) - Number(onlineOf(a)));
}
