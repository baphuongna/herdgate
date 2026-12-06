/*
 * Mô hình bằng chứng theo request (02-design-evidence.md §3.1, §3.3, §5; hợp đồng O7-evidence-core.md
 * §2–§3) — thuần, không React. Từ `agents.report` của ĐÚNG request đang xem và request đó trên worker,
 * tính trạng thái hồ sơ bằng chứng (`evidenceOf`) và của chỉ số (`metricsOf`).
 *
 * Luật: "đã xác minh" chỉ khi phía tin cậy (plugin, đã tính lại sha256 của report.json) nói `verified`
 * VÀ mọi trường bắt buộc còn đủ trên đường đi: thiếu reportHash / exit / head, khác HEAD, suite bắt buộc
 * bị bỏ qua, exit không rõ → không hiện đã xác minh. So hash và sha ĐẦY ĐỦ, không so tiền tố. Không có
 * fallback "mới nhất": report trả về không đúng ref là `mismatch`, không phải báo cáo của request khác.
 * `0` là đo được 0; `null` là không biết — không bao giờ cộng không biết thành 0.
 */
import type { RunCostBasis, Subagent, SubagentEvent, SubagentReport, SubagentRequest, SubagentRunUsage, SubagentVerificationFull, VerifyFinding, VerifySuite } from "@/lib/protocol/subagents";

export type EvidenceKind =
  | "loading"      // đang đọc report của request này
  | "progress"     // chỉ có tiến độ, chưa có kết quả để kiểm
  | "truncated"    // trả lời hiển thị bị cắt và chưa có lần kiểm nào
  | "unverified"   // chưa có lần kiểm nào gắn vào request
  | "mismatch"     // sai ref / hash / HEAD / worker, hoặc trường bắt buộc thiếu
  | "failed"       // lần kiểm không đạt
  | "dry_run"      // lần chạy thử
  | "partial"      // đạt nhưng có suite bắt buộc bị bỏ qua
  | "verified";    // đã xác minh — vẫn chưa phải phán quyết

export type HeadMatch = "match" | "differ" | "unknown";

export interface SuiteGroups {
  /** `pass` */
  ran: VerifySuite[];
  /** `skipped`, giữ `skipKind` + `reason` */
  skipped: VerifySuite[];
  /** `fail` | `timeout` | `refused` */
  failed: VerifySuite[];
}

export interface EvidenceState {
  kind: EvidenceKind;
  /** `mismatch`: trường không khớp hoặc thiếu (requestId, workerId, reportHash, head, exit, suites, summary); `unverified`/`truncated`: `verify`. */
  missing: string[];
  /** Trả lời hiển thị bị cắt — cờ riêng, không ảnh hưởng xác minh (hash là của report.json, không phải của reply). */
  truncated: boolean;
  /** Request không còn là request hiện tại của worker: bản cũ của worker này, bằng chứng vẫn là của chính nó. */
  historical: boolean;
  head: { sha: string | null; match: HeadMatch };
  suites: SuiteGroups;
  findings: VerifyFinding[];
  summary: SubagentVerificationFull["summary"];
  /** Phần `verification` của report (đầy đủ), null khi request chưa có lần kiểm nào. */
  verification: SubagentVerificationFull | null;
}

export interface EvidenceInput {
  report: SubagentReport | null;
  requestId: string;
  /** Request hiện tại của worker khi nó chính là request đang xem; null với request cũ. */
  request?: SubagentRequest | null;
  /** `current` của mốc `request` trên history: true / false, null khi không biết. */
  current?: boolean | null;
  workerId?: string | null;
}

const SHA256 = /^sha256:[0-9a-f]{64}$/;
const SHA1 = /^[0-9a-f]{40}$/;
const REQUIRED_SKIP = new Set<VerifySuite["skipKind"]>(["selected", "builds", "changed", null]);

export function groupSuites(suites: readonly VerifySuite[]): SuiteGroups {
  const groups: SuiteGroups = { ran: [], skipped: [], failed: [] };
  for (const suite of suites) {
    if (suite.status === "pass") groups.ran.push(suite);
    else if (suite.status === "skipped") groups.skipped.push(suite);
    else groups.failed.push(suite);
  }
  return groups;
}

// ---- Dữ kiện của chính request (hàng Model / Nhánh của panel) ----

export interface RequestFacts { model: string | null; thinking: string | null; branch: string | null }

/** Model, thinking và nhánh của CHÍNH request đang xem. Một request cũ chỉ có của nó — model/thinking của
 *  lượt cuối trong transcript (usage), model ở mốc `request` của history, nhánh trong cây của report — không
 *  bao giờ lấy model hay nhánh của request hiện tại. Request hiện tại giữ thứ tự của panel: model Pi ghi cho
 *  request, rồi model phiên, rồi model profile; nhánh của worktree, rồi của worker. */
export function requestFacts({ report, event, worker, current }: { report: SubagentReport | null; event: SubagentEvent | null; worker: Subagent; current: boolean }): RequestFacts {
  const own = { model: report?.usage?.model ?? event?.model ?? null, thinking: report?.usage?.thinking ?? null, branch: report?.tree?.branch ?? null };
  if (!current) return own;
  return {
    model: worker.request?.model ?? own.model ?? worker.model ?? worker.profileModel ?? null,
    thinking: own.thinking ?? worker.thinking,
    branch: worker.worktree?.branch ?? worker.branch ?? own.branch,
  };
}

/** Một suite bỏ qua làm lần kiểm không trọn vẹn khi skipKind là một loại bắt buộc, hoặc không rõ (report của runner cũ). */
export const requiredSkip = (suite: VerifySuite): boolean => REQUIRED_SKIP.has(suite.skipKind);

/** So `headSha` của lần chạy với HEAD của request lúc kết thúc (`tree.headAtEnd`), lấy lời nghiêm ngặt hơn trong hai phía. */
export function headOf(report: SubagentReport, verification: SubagentVerificationFull | null): EvidenceState["head"] {
  const sha = verification?.headSha ?? null;
  const end = report.tree?.headAtEnd ?? null;
  const mine: HeadMatch = sha === null || end === null ? "unknown" : sha === end ? "match" : "differ";
  const theirs = verification?.headMatch ?? null;
  const match: HeadMatch = mine === "differ" || theirs === false ? "differ" : mine === "match" || theirs === true ? "match" : "unknown";
  return { sha, match };
}

const base = (report: SubagentReport | null, verification: SubagentVerificationFull | null, current: boolean | null | undefined): Omit<EvidenceState, "kind" | "missing"> => ({
  truncated: report?.truncated === true,
  historical: current === false,
  head: report ? headOf(report, verification) : { sha: null, match: "unknown" },
  suites: groupSuites(verification?.suites ?? []),
  findings: verification?.findings ?? [],
  summary: verification?.summary ?? null,
  verification,
});

/**
 * Trạng thái hồ sơ bằng chứng của `requestId`. `report === null` → đang đọc; report của request khác →
 * `mismatch` `requestId` (R1 trả về muộn dưới tên R2 không bao giờ đọc là của R2).
 */
export function evidenceOf({ report, requestId, request = null, current = null, workerId = null }: EvidenceInput): EvidenceState {
  if (report === null) return { kind: "loading", missing: [], ...base(null, null, current) };
  const verification = report.verification ?? null;
  const rest = base(report, verification, current);
  if (report.requestId !== requestId) return { kind: "mismatch", missing: ["requestId"], ...rest };
  const proofRequest = verification?.request ?? null;
  if (proofRequest?.requestId != null && proofRequest.requestId !== requestId) return { kind: "mismatch", missing: ["requestId"], ...rest };
  if (proofRequest?.workerId != null && workerId != null && proofRequest.workerId !== workerId) return { kind: "mismatch", missing: ["workerId"], ...rest };

  if (verification === null) {
    if (report.truncated) return { kind: "truncated", missing: ["verify"], ...rest };
    if (report.reply == null && report.progress != null) return { kind: "progress", missing: ["verify"], ...rest };
    return { kind: "unverified", missing: ["verify"], ...rest };
  }
  // Hash của report.json: phần gọn trên request hiện tại (agents.list) và phần đầy đủ (agents.report) phải
  // là MỘT hash, so toàn bộ 71 ký tự — khác ở ký tự cuối cũng là khác.
  const compact = request?.verification?.reportHash ?? null;
  if (request != null && compact != null && verification.reportHash != null && compact !== verification.reportHash) {
    return { kind: "mismatch", missing: ["reportHash"], ...rest };
  }
  switch (verification.status) {
    case "unbound": {
      // Plugin không gắn được (report đổi sau khi chạy, hash thiếu/sai): nêu từng trường còn thiếu.
      const absent: string[] = [];
      if (verification.reportHash == null) absent.push("reportHash");
      if (verification.exit == null) absent.push("exit");
      if (verification.headSha == null) absent.push("head");
      return { kind: "mismatch", missing: absent.length > 0 ? absent : ["reportHash"], ...rest };
    }
    case "dry_run": return { kind: "dry_run", missing: [], ...rest };
    case "failed": return { kind: "failed", missing: [], ...rest };
    case "partial": return { kind: "partial", missing: [], ...rest };
    case "verified": {
      // Plugin đã đối chiếu digest; web kiểm lại những gì hợp đồng yêu cầu để nói "verified".
      const missing: string[] = [];
      if (verification.reportHash === null || !SHA256.test(verification.reportHash)) missing.push("reportHash");
      if (verification.exit === null) missing.push("exit");
      else if (verification.exit !== 0) missing.push("exit");
      if (verification.headSha === null || !SHA1.test(verification.headSha)) missing.push("head");
      if (verification.dryRun) missing.push("dryRun");
      if (verification.summary === null) missing.push("summary");
      if (rest.head.match === "differ") missing.push("head");
      if (rest.suites.failed.length > 0 || rest.suites.skipped.some(requiredSkip)) missing.push("suites");
      return missing.length > 0 ? { kind: "mismatch", missing, ...rest } : { kind: "verified", missing: [], ...rest };
    }
    // Không xảy ra (biên đã ép về unbound); để type khép kín.
    default: return { kind: "mismatch", missing: ["status"], ...rest };
  }
}

// ---- Chỉ số (§3.3) ----

export type MetricsKind = "none" | "unknown" | "partial" | "measured";
export type MetricKey = "turns" | "inputTokens" | "outputTokens" | "cacheReadTokens" | "cacheWriteTokens" | "reasoningTokens" | "totalTokens" | "toolCalls" | "toolErrors" | "compactions";
export interface MetricRow { key: MetricKey; value: number | null }
export interface MetricsState {
  kind: MetricsKind;
  model: string | null;
  thinking: string | null;
  turnsWithoutUsage: number | null;
  rows: MetricRow[];
  /** Chỉ khi `contextUsed` và `contextLimit` đều biết và limit > 0; `ratio` ∈ [0, 1]. */
  context: { used: number; limit: number; ratio: number } | null;
  cost: { total: number; basis: RunCostBasis; fromProvider: boolean } | null;
  startedAt: string | null;
  endedAt: string | null;
  observedAt: string | null;
}

const METRIC_KEYS: readonly MetricKey[] = ["turns", "inputTokens", "outputTokens", "cacheReadTokens", "cacheWriteTokens", "reasoningTokens", "totalTokens", "toolCalls", "toolErrors", "compactions"];

/** Usage của một request như biên đã lọc: chưa có nguồn → `none`; đọc một phần → `partial`; mọi tổng null → `unknown`; còn lại `đã đo`. */
export function metricsOf(usage: SubagentRunUsage | null): MetricsState {
  if (usage === null) {
    return { kind: "none", model: null, thinking: null, turnsWithoutUsage: null, rows: METRIC_KEYS.map((key) => ({ key, value: null })), context: null, cost: null, startedAt: null, endedAt: null, observedAt: null };
  }
  const rows = METRIC_KEYS.map((key) => ({ key, value: usage[key] }));
  const tokens = rows.filter((row) => row.key.endsWith("Tokens")).map((row) => row.value);
  const kind: MetricsKind = !usage.complete || (usage.turnsWithoutUsage ?? 0) > 0 ? "partial" : tokens.every((value) => value === null) ? "unknown" : "measured";
  const context = usage.contextUsed !== null && usage.contextLimit !== null && usage.contextLimit > 0
    ? { used: usage.contextUsed, limit: usage.contextLimit, ratio: Math.min(1, usage.contextUsed / usage.contextLimit) } : null;
  return {
    kind,
    model: usage.model,
    thinking: usage.thinking,
    turnsWithoutUsage: usage.turnsWithoutUsage,
    rows,
    context,
    cost: usage.cost ? { total: usage.cost.total, basis: usage.cost.basis, fromProvider: usage.cost.fromProvider } : null,
    startedAt: usage.startedAt,
    endedAt: usage.endedAt,
    observedAt: usage.observedAt,
  };
}

/** Số tiền của nguồn, tối đa 6 chữ số thập phân, không làm tròn thành 0 và không kèm ký hiệu tiền (type không mang currency). */
export function formatCost(total: number): string {
  if (!Number.isFinite(total)) return "";
  if (total !== 0 && Math.abs(total) < 1e-6) return total.toExponential(2);
  return String(parseFloat(total.toFixed(6)));
}
