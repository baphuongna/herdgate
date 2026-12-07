/*
 * O9-2 (D11-C1, 02-design-review.md §3.1, §5): model thuần của hàng chờ duyệt — nhóm theo phán quyết,
 * lọc cục bộ, nhãn của ba dữ kiện độc lập (delivery của plugin · verify của runner · verdict của cha).
 * Luật D09: `delivery.accepted` KHÔNG phải phán quyết — nhãn "đã giao" tự nói đó không phải phán quyết;
 * chỉ `verdict` của cha là phán quyết, và chỉ từ nguồn đó. Lọc là cục bộ: không đổi verdict, không đổi
 * thứ tự nguồn; nhóm pending trước rồi verdicted, trong nhóm startedAt giảm dần (tie theo id của nguồn).
 * Thuần: không import i18n, không gọi gì; nhãn là `{key, params}` hoặc `{raw}` để phần hiển thị tự dịch.
 */
import type { MessageKey } from "@/lib/i18n";
import type { ReviewDelivery, ReviewProof, ReviewSummary, ReviewVerdict } from "@/lib/protocol/subagents";

/** Một nhãn: khoá i18n với tham số, hoặc chữ của chính bản ghi (mã lạ không bịa thành từ khác). */
export type ReviewLabel = { key: MessageKey; params?: Record<string, string> } | { raw: string };

/** 8 hex đầu của một id; id không có thì "—" (đúng kiểu chữ của các phần khác). */
export const shortId = (id: string | null | undefined): string => (id != null && id !== "" ? id.slice(0, 8) : "—");

const KNOWN_ROLES = new Set(["advisor", "rca", "critic", "handoff"]);
const KNOWN_DELIVERY = new Set(["pending", "uncertain", "accepted"]);

export interface ReviewGroup {
  kind: "pending" | "verdicted";
  rows: ReviewSummary[];
}

/** Nhóm hàng chờ: chưa có phán quyết trước (mới nhất trước), rồi đã có — đúng luật sắp của nguồn. */
export function reviewGroups(rows: readonly ReviewSummary[]): ReviewGroup[] {
  // Sắp lại cục bộ theo luật của chỉ mục (verdict → startedAt giảm dần → id tăng dần): nguồn đã sắp
  // đúng nhưng hàng chờ không tin điều đó — cùng dữ liệu, cùng thứ tự, bất kể thứ tự nhận được.
  const sorted = [...rows].sort((a, b) =>
    (a.verdict != null ? 1 : 0) - (b.verdict != null ? 1 : 0)
    || (b.startedAt ?? 0) - (a.startedAt ?? 0)
    || (a.requestRef.requestId ?? "").localeCompare(b.requestRef.requestId ?? ""));
  const pending = sorted.filter((row) => row.verdict == null);
  const verdicted = sorted.filter((row) => row.verdict != null);
  return [
    ...(pending.length ? [{ kind: "pending" as const, rows: pending }] : []),
    ...(verdicted.length ? [{ kind: "verdicted" as const, rows: verdicted }] : []),
  ];
}

/** Lọc cục bộ: khớp id (đủ hoặc 8 hex), role/mode, pha delivery, trạng thái kiểm, quyết định và ghi chú. */
export function reviewFilter(rows: readonly ReviewSummary[], query: string): ReviewSummary[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...rows];
  return rows.filter((row) => [
    row.requestRef.requestId, row.requestRef.workerId, row.role, row.mode,
    row.delivery?.phase, row.delivery?.outcome, row.proof?.status, row.verdict?.decision, row.verdict?.note,
  ].some((value) => typeof value === "string" && value.toLowerCase().includes(needle)));
}

/** Delivery của plugin: `accepted` mang lời cảnh báo "đây không phải phán quyết" (D09); mã lạ giữ nguyên. */
export function deliveryLabel(delivery: ReviewDelivery | null): ReviewLabel {
  if (delivery == null) return { key: "ux.review.delivery.none" };
  if (delivery.phase === "accepted") return { key: "ux.review.delivered" };
  if (KNOWN_DELIVERY.has(delivery.phase ?? "")) return { key: `ux.review.delivery.${delivery.phase}` as MessageKey };
  return { raw: delivery.phase ?? "—" };
}

/** Verify của runner: từ trạng thái bằng chứng có sẵn (`ux.evidence.state.*`); không có proof thì "chưa kiểm". */
export function verifyLabel(proof: ReviewProof | null): ReviewLabel {
  return proof == null ? { key: "ux.evidence.state.unverified" } : { key: `ux.evidence.state.${proof.status}` as MessageKey };
}

/** Verdict của cha: quyết định (hoặc ghi chú khi quyết định không đọc được), hoặc "chưa có" với 8 hex của request. */
export function verdictLabel(verdict: ReviewVerdict | null, requestId: string | null): ReviewLabel {
  if (verdict == null) return { key: "ux.review.pending", params: { id: shortId(requestId) } };
  return { key: "ux.review.parent", params: { decision: verdict.decision ?? verdict.note ?? "verdict" } };
}

/** Role: các role chuẩn của plugin dịch; role lạ giữ nguyên mã. */
export function roleLabel(role: string | null): ReviewLabel {
  return role != null && KNOWN_ROLES.has(role) ? { key: `agents5.role.${role}` as MessageKey } : { raw: role ?? "—" };
}
