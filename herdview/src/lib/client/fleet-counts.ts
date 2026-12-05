/*
 * Số có mẫu số (D05): host, máy herdr-core và máy SSH của Herdr là ba đơn vị khác nhau — không cộng
 * chung, và thiếu mẫu số thì nói "chưa xác nhận", không ghi 0. Thuần, không React; test/fleet-counts.test.ts.
 *
 * Ví dụ: 2 host trên 3 đang nối → { online: 2, known: 3 } → "Host kết nối 2/3"; Gate chưa trả lời
 * danh sách host → known: null → "Host kết nối 2 · chưa xác nhận mẫu số".
 */

/** Host đang nối và host browser này biết có hay không; `known: null` khi danh sách host chưa xác nhận. */
export interface HostsConnected {
  online: number;
  known: number | null;
}

/**
 * `known` là mọi host browser này biết (đang mở trong fleet, đã lưu chưa mở, và host chỉ Gate báo).
 * null khi mẫu số chưa xác nhận: Gate đang tra, hoặc một Gate không trả lời — khi đó không có "n/0".
 */
export function hostsConnected(online: number, known: number | null): HostsConnected {
  return { online: Math.max(0, online), known: known === null || !Number.isFinite(known) ? null : Math.max(0, known) };
}

/** Một host online và tình trạng kho herdr-core của nó. */
export interface HcInventory {
  online: boolean;
  /** Giá trị `SessionState.inventory.hc` của host. */
  hc: string;
  /** Số máy herdr-core host đó báo (`SessionState.machines.length`). */
  machines: number;
}

/**
 * "Máy herdr-core n": tổng trên các host đang nối, chỉ khi mọi host online có kho hc hiện hành
 * (`current`) hoặc không có hc (`unavailable`). Một host online đang tra lại, đang chờ, hoặc không host
 * nào online → null: chưa xác nhận. Không cộng máy SSH của Herdr (đơn vị khác) vào đây.
 */
export function hcMachineCount(hosts: readonly HcInventory[]): number | null {
  const online = hosts.filter((host) => host.online);
  if (online.length === 0) return null;
  let total = 0;
  for (const host of online) {
    if (host.hc !== "current" && host.hc !== "unavailable") return null;
    total += Math.max(0, host.machines);
  }
  return total;
}

/**
 * "Máy SSH do Herdr lưu n": chỉ khi Herdr của host đang hiện đã trả lời danh sách (`answered`) và
 * không đang đọc lại. Chưa trả lời, đọc lỗi, hoặc backend tui offline → null: chưa xác nhận.
 */
export function herdrMachineCount(answered: boolean, loading: boolean, count: number): number | null {
  return answered && !loading ? Math.max(0, count) : null;
}

/** Một số có mẫu số, hoặc câu "chưa xác nhận" — chữ do nơi gọi dịch (file này không biết ngôn ngữ). */
export type Count = { kind: "n"; value: number } | { kind: "unconfirmed" };

export function confirmedCount(value: number | null): Count {
  return value === null ? { kind: "unconfirmed" } : { kind: "n", value };
}
