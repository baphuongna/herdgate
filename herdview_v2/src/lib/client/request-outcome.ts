/*
 * Kết quả request của worker (D05 §2, bộ từ khác, không phải trạng thái pane): đang chạy · chờ nhận ·
 * đã giao tin · đã kiểm · phán quyết (chấp nhận / từ chối / cần bằng chứng / hoãn).
 *
 * Nguồn: bản ghi `agents.list` đã lọc (`Subagent.request`: phase, outcome, delivery, waiting, verdict)
 * và, ở panel chi tiết, `agents.report` (reply đã xác minh, verdict của cha). Chỉ hiện làn mà nguồn xác
 * nhận; thiếu → "chưa biết" — một request `settled` với outcome khác `reply` không bị gọi là "đã kiểm".
 *
 * "Đã giao tin" (delivery `accepted`) ≠ "đã duyệt": chỉ `verdict` của cha mới là phán quyết.
 *
 * Ví dụ: { phase: "settled", outcome: "reply", delivery: "accepted" } → "delivered";
 *       { phase: "settled", outcome: "reply", delivery: "pending", waiting: "parent_gone" } → "awaiting";
 *       { phase: "working" } → "running"; không có request → "unknown".
 */

import type { Subagent, SubagentReport } from "../protocol/subagents.ts";

export type RequestLane = "running" | "awaiting" | "delivered" | "verified" | "verdict" | "unknown";

/** Quyết định của cha — đúng bốn từ plugin nhận (`control.mjs` DECISIONS); chữ lạ giữ nguyên dạng thô. */
export type VerdictDecision = "accept" | "reject" | "need_evidence" | "defer" | "other";

export interface RequestVerdict {
  decision: VerdictDecision;
  /** Chuỗi plugin gửi (`accept`, `need evidence`…) — chỉ để hiển thị khi không nhận ra. */
  raw: string;
  note: string | null;
}

export interface RequestOutcome {
  lane: RequestLane;
  /** Chỉ có khi làn là `verdict`. */
  verdict: RequestVerdict | null;
  /** Vì sao kết quả đang chờ (`parent_gone` | `parent_session`) khi làn là `awaiting`. */
  waiting: "parent_gone" | "parent_session" | null;
}

const DECISIONS: Readonly<Record<string, VerdictDecision>> = {
  accept: "accept", reject: "reject", "need evidence": "need_evidence", defer: "defer",
};

const LIVE_PHASES: ReadonlySet<string> = new Set(["dispatching", "submitted", "working", "blocked"]);
/** Worker không còn pane để chạy tiếp: một request treo ở đó không còn "đang chạy". */
const GONE: ReadonlySet<string> = new Set(["closed", "gone", "exited"]);
const FINAL_PHASES: ReadonlySet<string> = new Set(["settled", "response_observed"]);

export function verdictOf(decision: string | null | undefined, note: string | null | undefined): RequestVerdict | null {
  if (decision == null || decision.trim() === "") return null;
  const raw = decision.trim();
  return { decision: DECISIONS[raw.toLowerCase()] ?? "other", raw, note: note ?? null };
}

const waitingOf = (value: string | null): RequestOutcome["waiting"] =>
  value === "parent_gone" || value === "parent_session" ? value : null;

/** Làn kết quả của request hiện tại; `report` là câu trả lời của `agents.report` khi panel đã đọc. */
export function outcomeOf(worker: Subagent, report: SubagentReport | null = null): RequestOutcome {
  const request = worker.request;
  // Phán quyết của cha đứng đầu: nó nói về request này bất kể tin đã giao hay chưa.
  const verdict = report?.verdict ? verdictOf(report.verdict.decision, report.verdict.note) : verdictOf(request?.verdict ?? null, null);
  if (verdict) return { lane: "verdict", verdict, waiting: null };
  if (!request) return { lane: "unknown", verdict: null, waiting: null };
  if (request.delivery === "accepted") return { lane: "delivered", verdict: null, waiting: null };
  // Đang chờ nhận: kết quả xếp hàng chờ hội thoại cha (`pending`), kèm lý do khi plugin nói.
  if (request.delivery === "pending") return { lane: "awaiting", verdict: null, waiting: waitingOf(request.waiting) };
  // Đã kiểm: câu trả lời đã xác minh (report), hoặc một request kết thúc với outcome `reply`.
  if (report?.reply != null || (FINAL_PHASES.has(request.phase) && request.outcome === "reply")) {
    return { lane: "verified", verdict: null, waiting: null };
  }
  // Một lần thử lại đã hẹn: request vẫn đang chạy, lần tới theo lịch.
  if (request.retry?.phase === "scheduled") return { lane: "running", verdict: null, waiting: null };
  if (!GONE.has(worker.status) && LIVE_PHASES.has(request.phase)) return { lane: "running", verdict: null, waiting: null };
  return { lane: "unknown", verdict: null, waiting: null };
}

/** Các làn là một kết quả đã có (khác với đang chạy / chưa biết) — dòng tóm tắt của cây đưa chúng lên trước. */
export function isResultSettled(lane: RequestLane): boolean {
  return lane === "awaiting" || lane === "delivered" || lane === "verified" || lane === "verdict";
}
