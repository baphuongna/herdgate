/*
 * Vòng 4: chữ hiển thị cho Explorer và trang chi tiết máy — tên máy, chữ trạng thái, tuổi của bản
 * last-known. Mô hình (`explorer-model.ts`) không biết ngôn ngữ; mọi chữ đi qua i18n ở đây.
 */
import type { MessageKey, Translator } from "@/lib/i18n";
import type { RowState } from "@/components/kit";
import type { MachineNode, MachineNodeState, PaneLeaf } from "@/lib/client/explorer-model";
import { untitledNumber } from "@/lib/client/pane-label";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export const STATE_WORD: Record<MachineNodeState, MessageKey> = {
  online: "explorer4.state.online",
  connecting: "explorer4.state.connecting",
  offline: "explorer4.state.offline",
  saved: "explorer4.state.saved",
};

export const KIND_WORD: Record<MachineNode["kind"], MessageKey> = {
  herdr: "explorer4.detail.kind.herdr",
  fleet: "explorer4.detail.kind.fleet",
  saved: "explorer4.detail.kind.saved",
};

/** Tên máy; host không có tên riêng thì dùng nhãn "Host cục bộ"/"Host qua Cloud" kèm địa chỉ. */
export function machineLabel(node: MachineNode, t: Translator["t"]): string {
  if (node.name) return node.name;
  const base = node.transport === "local" ? t("explorer4.localHost") : t("explorer4.cloudHost");
  return node.address ? `${base} · ${node.address}` : base;
}

/** Tên ngắn cho hàng máy: không kèm địa chỉ (địa chỉ nằm ở hover và trang chi tiết). */
export function machineShortLabel(node: MachineNode, t: Translator["t"]): string {
  if (node.name) return node.name;
  return node.transport === "local" ? t("explorer4.localHost") : t("explorer4.cloudHost");
}

/** "vừa xong", "5 phút trước", "2 giờ trước", "3 ngày trước". */
export function relativeAge(at: number, t: Translator["t"], now = Date.now()): string {
  const age = Math.max(0, now - at);
  if (age < MINUTE_MS) return t("explorer4.age.now");
  if (age < HOUR_MS) return t("explorer4.age.min", { n: Math.floor(age / MINUTE_MS) });
  if (age < DAY_MS) return t("explorer4.age.hour", { n: Math.floor(age / HOUR_MS) });
  return t("explorer4.age.day", { n: Math.floor(age / DAY_MS) });
}

/** Dòng "thấy lần cuối …" của một host đã lưu. */
export function lastSeenLine(node: MachineNode, t: Translator["t"], now = Date.now()): string {
  return node.lastSeenAt === null ? t("explorer4.neverSeen") : t("explorer4.lastSeen", { when: relativeAge(node.lastSeenAt, t, now) });
}

/** Tên hiển thị của pane: "Shell 3" khi pane không có gì để gọi tên. */
export function paneName(label: { primary: string; untitled?: boolean }, t: Translator["t"]): string {
  if (!label.untitled) return label.primary;
  const n = untitledNumber(label.primary);
  return n === null ? t("pane.state.shell") : t("explorer.untitledPane", { n });
}

/** Glyph của kit Row cho một pane theo bảng làn (D05): đang chờ > đang chạy > xong việc > rảnh > chưa biết;
 *  shell trơn (backend không báo trạng thái) không có glyph. `done` và `idle` là hai glyph khác nhau. */
export function paneRowState(leaf: PaneLeaf): RowState | undefined {
  if (leaf.waiting || leaf.state === "blocked") return "waiting";
  if (leaf.state === "working") return "running";
  if (leaf.state === "done") return "done";
  if (leaf.state === "idle") return "idle";
  if (leaf.state === "unknown") return "unknown";
  return undefined;
}
