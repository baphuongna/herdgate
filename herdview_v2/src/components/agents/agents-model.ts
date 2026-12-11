/*
 * Phần thuần của màn Agents (ticket 08): không DOM, không RPC, không i18n.
 *   - planReply: ba kiểu trả lời từ một hàng (shell / text / key) -> kế hoạch gửi.
 *   - dismissalKey: dấu "đã xử lý" gắn với ĐÚNG lần chờ này (đổi câu hỏi = lần chờ khác).
 *   - decisionOf: thẻ quyết định (base `decision-card`) dựng từ câu hỏi của pane đang chờ.
 *   - heldWhileRechecking: hàng của snapshot xác nhận gần nhất vẫn hiện (đang kiểm tra lại) khi nguồn đang đọc lại.
 *
 * Ví dụ: planReply("key", "Enter y") -> { via: "keys", keys: ["Enter", "y"] }.
 */
import { keyForLabel } from "../../lib/client/keys.ts";
import type { InventoryStatus } from "../../lib/client/session.ts";
import type { TransportStatus } from "../../lib/client/transport.ts";

export const REPLY_KINDS = ["shell", "text", "key"] as const;
export type ReplyKind = (typeof REPLY_KINDS)[number];

/** Kế hoạch gửi: `line` = một dòng + Enter, `paste` = dán nguyên văn, `keys` = phím có tên. */
export type ReplyPlan =
  | { via: "line"; text: string }
  | { via: "paste"; text: string }
  | { via: "keys"; keys: string[] };

export function planReply(kind: ReplyKind, draft: string): ReplyPlan | null {
  if (kind === "key") {
    const labels = draft.trim().split(/\s+/).filter((label) => label !== "");
    const keys = labels.flatMap((label) => keyForLabel(label) ?? [label]);
    return keys.length === 0 ? null : { via: "keys", keys };
  }
  const text = draft.replace(/\n+$/, "");
  if (text.trim() === "") return null;
  return kind === "shell" ? { via: "line", text } : { via: "paste", text };
}

/** Một dấu "đã xử lý" chỉ che đúng lần chờ nó được đặt cho. */
export function dismissalKey(terminal: { key: string; status: { state?: string | null; msg?: string | null } | null }): string {
  return `${terminal.key}|${terminal.status?.state ?? "none"}|${terminal.status?.msg ?? ""}`;
}

/** Hình thẻ quyết định của base: câu hỏi của pane, cùng tối đa năm trả lời nhanh. */
export interface DecisionCardItem {
  id: string;
  kind: "decision";
  task: string;
  question: string;
  options: { id: string; title: string }[];
}

const MAX_OPTIONS = 5;

export function decisionOf(row: { key: string; title: string; msg?: string }, replies: readonly string[], fallbackQuestion: string): DecisionCardItem {
  const question = row.msg?.trim() ? row.msg.trim() : fallbackQuestion;
  return {
    id: row.key,
    kind: "decision",
    task: row.title,
    question,
    options: replies.slice(0, MAX_OPTIONS).map((reply) => ({ id: reply, title: reply })),
  };
}

/**
 * Một hàng mà snapshot xác nhận gần nhất đã liệt kê, nay nguồn của nó đang được đọc lại, vẫn hiện như "đang kiểm tra
 * lại" (không mở được, không đếm là đang chờ) thay vì biến mất. `revalidating`: một sự kiện cấu trúc vừa đến;
 * `stale` khi kết nối vẫn online: hc báo `events_lost` (đọc lại ngay) hoặc lần đọc lại hỏng. Mất kết nối hay máy
 * Offline thì không giữ: đó là chuyện của trạng thái offline, không phải của một lần đọc lại.
 *
 * Ví dụ: hc `events_lost` -> inventory.hc = "stale", status "online" -> true; hàng vẫn ở đúng làn cũ (knownState).
 */
export function heldWhileRechecking(inventory: InventoryStatus, status: TransportStatus, reachability: string | undefined): boolean {
  if (status !== "online" || reachability === undefined || reachability === "Offline") return false;
  return inventory === "revalidating" || inventory === "stale";
}
