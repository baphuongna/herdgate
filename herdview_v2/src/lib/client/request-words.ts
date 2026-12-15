/*
 * Chữ của bộ kết quả request (D05): một làn một từ qua i18n — dùng chung cho dòng tóm tắt của cây
 * (SubagentsView) và bảng chi tiết (SubagentDetail), để hai chỗ không mỗi nơi một từ. Thuần: nhận
 * `translate` vào, không gọi i18n; test/request-outcome.test.ts.
 */
import type { MessageKey, Translator } from "../i18n.ts";
import { outcomeOf, type RequestOutcome } from "./request-outcome.ts";
import { errorClassWord, resetLine } from "./reset-words.ts";
import type { Subagent, SubagentReport } from "../protocol/subagents.ts";

type Translate = Translator["t"];

/** Những phase plugin gửi mà herdview có từ; chữ lạ hiện nguyên trong `agents5.phase.other`. */
export const KNOWN_PHASES: ReadonlySet<string> = new Set(["dispatching", "submitted", "working", "blocked", "response_observed", "unverified", "scheduled"]);
/** Cờ cần chú ý của plugin (`attention`): đứng trước mọi từ khác vì nó là lời hỏi người vận hành. */
export const KNOWN_ATTENTION: ReadonlySet<string> = new Set(["parent_gone", "blocked_too_long", "request_too_long"]);

/** Từ của phase request (đang gửi · đã gửi · đang làm · chờ cấp quyền …), hoặc undefined khi không có. */
export function phaseWord(t: Translate, worker: Pick<Subagent, "request" | "status">): string | undefined {
  const phase = worker.request?.phase;
  if (!phase || worker.status === "closed") return undefined;
  return KNOWN_PHASES.has(phase) ? t(`agents5.phase.${phase}` as MessageKey) : t("agents5.phase.other", { phase });
}

/**
 * Từ của làn kết quả; lý do chờ nhận đi kèm khi nguồn nói, phán quyết kèm quyết định. Một request đang
 * chạy nói thêm phase của nó ("Đang chạy · Đang gửi") — phase là chi tiết, làn là từ.
 */
export function outcomeWord(t: Translate, outcome: RequestOutcome, worker?: Pick<Subagent, "request" | "status">): string {
  const lane = t(`agents5.outcome.${outcome.lane}` as MessageKey);
  if (outcome.lane === "awaiting" && outcome.waiting) {
    return `${lane} (${t(`agents5.outcome.awaiting.${outcome.waiting}` as MessageKey)})`;
  }
  if (outcome.lane === "verdict" && outcome.verdict) return verdictLine(t, outcome.verdict);
  const phase = outcome.lane === "running" && worker ? phaseWord(t, worker) : undefined;
  return phase ? `${lane} · ${phase}` : lane;
}

/** "Phán quyết: chấp nhận — ghi chú"; quyết định lạ giữ nguyên chuỗi plugin gửi. */
export function verdictLine(t: Translate, verdict: NonNullable<RequestOutcome["verdict"]>): string {
  const decision = verdict.decision === "other" ? verdict.raw : t(`agents5.verdict.${verdict.decision}` as MessageKey);
  return t("agents5.outcomeLine.verdict", { decision }) + (verdict.note ? ` — ${verdict.note}` : "");
}

/**
 * Một dòng "đang ở đâu" cho cây: cờ cần chú ý > lỗi model > lỗi worker > kết quả request đã có (chờ nhận /
 * đã giao tin / đã kiểm / phán quyết) > phase request > "chưa biết". "Đã giao tin" không bao giờ đọc thành
 * "đã duyệt": chỉ phán quyết của cha mới là phán quyết. Worker chưa có request nào thì không có dòng —
 * không có kết quả nào để nói "chưa biết" về nó.
 */
export function requestLine(t: Translate, worker: Subagent, report: SubagentReport | null = null, now: number | null = null, locale: string = "en"): string | undefined {
  if (worker.attention && KNOWN_ATTENTION.has(worker.attention)) return t(`agents5.attention.${worker.attention}` as MessageKey);
  if (worker.request?.errorClass) {
    const word = errorClassWord(t, worker.request.errorClass);
    const reset = now === null ? null : resetLine(t, worker.request.resetAt, now, locale);
    return reset === null ? word : `${word} · ${reset}`;
  }
  if (worker.error) return worker.error;
  if (!worker.request) return undefined;
  const outcome = outcomeOf(worker, report);
  if (outcome.lane !== "unknown" && outcome.lane !== "running") return outcomeWord(t, outcome, worker);
  return phaseWord(t, worker) ?? t("agents5.outcome.unknown");
}
