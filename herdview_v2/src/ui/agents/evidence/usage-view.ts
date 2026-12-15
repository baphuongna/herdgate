/*
 * Cái nhìn của một lượt dùng, thuần: `usageView(t, usage, now)` trả `UsageView` của 03-spec §3 — con số dẫn
 * (trạng thái và **lý do** của nó, chi phí kèm cơ sở, ngữ cảnh, thời lượng) rồi các phần giải thích (bốn loại
 * token với phần chia của tổng, suy luận như ghi chú, phần cache, sự kiện đọc thẳng, độ mới). Luật U2: không
 * bịa — null ở lại null hoặc thành chữ qua `t`; số 0 là đo được 0, không phải không biết.
 *
 * Học (đọc để hiểu, viết lại, không chép dòng nào):
 *  - orca/src/renderer/src/components/stats/usage-overview-model.ts:71-72 — phần cache chia trên prompt;
 *    :34 và usage-overview-sections.tsx:120-124 — suy luận là ghi chú chỉ hiện khi > 0, không phải một phần
 *    của tổng.
 *  - paseo/packages/app/src/usage/format.ts:176-204 — độ mới theo mốc; câu chữ của nó ở `usage-format.ts`.
 *  - herdview_v2/src/ui/agents/evidence/evidence-model.ts:193-215 (`metricsOf`) — thứ tự trạng thái
 *    none / partial / unknown / measured; đây là bản nói thêm lý do của `partial`.
 *
 * Trạng thái: null usage → `none`; chưa đọc trọn (`complete === false`) → `partial` why `running`; có lượt
 * không ghi usage → `partial` why `turns`; mọi cột token đều null → `unknown`; còn lại `measured`. Tỉ lệ ngữ
 * cảnh là số đo thật (`used / limit`, không kẹp: 1.25 khi vượt một phần tư), nên phần trăm cũng thật
 * ("125%") và tone theo `contextTone`: thanh của khối (ticket 02) mới là chỗ kẹp bề rộng — Paseo ghi số
 * phần trăm thật và chỉ kẹp vòng (`context-window-meter.tsx:76-84, 130-134`). `now` được nhận nhưng không
 * dùng: độ mới là mốc (`observedAt`); người gọi đổi nó thành chữ bằng `formatAgo` với chính `now` của mình,
 * nên module này không đọc đồng hồ (U5). `locale` (ticket 02: ngôn ngữ của app, `en` khi không truyền) đi
 * vào mọi lời gọi `formatTokens` / `formatCost` / `formatPercent`; chữ vẫn qua `t`.
 * Test: test/usage-view.test.ts.
 */
import type { RunCostBasis, SubagentRunUsage } from "../../../lib/protocol/subagents.ts";
import {
  cacheShare as shareOf,
  contextTone,
  formatCost,
  formatDuration,
  formatPercent,
  formatTokens,
  type ContextTone,
  type Translate,
} from "../../../lib/client/usage-format.ts";

export type UsageState =
  | { kind: "none" }                                              // chưa có báo cáo
  | { kind: "measured" }
  | { kind: "partial"; why: "turns"; missing: number; turns: number }
  | { kind: "partial"; why: "running" }                           // complete === false
  | { kind: "unknown" };                                          // mọi cột token null

export type UsagePartKey = "inputTokens" | "cacheReadTokens" | "cacheWriteTokens" | "outputTokens";
export interface UsagePart {
  key: UsagePartKey;
  value: string;
  /** Phần của `totalTokens`; null khi tổng null hoặc 0, hoặc khi chính phần này null. */
  share: string | null;
}
export interface UsageView {
  state: UsageState;
  cost: { value: string; basis: RunCostBasis; fromProvider: boolean } | null;
  context: { percent: string; used: string; limit: string; ratio: number; tone: ContextTone } | null;
  duration: { value: string } | { open: true } | null;
  parts: UsagePart[] | null;
  reasoning: string | null;
  cacheShare: string | null;
  facts: { turns: number | null; toolCalls: number | null; toolErrors: number | null; compactions: number | null };
  freshness: { observedAt: string } | null;
}

/** Thứ tự phần của tổng (U1): vào, cache đọc, cache ghi, ra. */
const PART_KEYS: readonly UsagePartKey[] = ["inputTokens", "cacheReadTokens", "cacheWriteTokens", "outputTokens"];
/** Cột `*Tokens` mà `metricsOf` đọc để nói `unknown` (`evidence-model.ts:199`). */
const TOKEN_COLUMNS = ["inputTokens", "outputTokens", "cacheReadTokens", "cacheWriteTokens", "reasoningTokens", "totalTokens"] as const;

/** Mốc ISO thành ms; null và NaN (chuỗi không phải thời điểm) tính là không có. */
function instant(iso: string | null): number | null {
  if (iso === null) return null;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : null;
}

function stateOf(usage: SubagentRunUsage): UsageState {
  if (!usage.complete) return { kind: "partial", why: "running" };
  const missing = usage.turnsWithoutUsage ?? 0;
  if (missing > 0) {
    // Plugin ghi hai số cùng lúc (`run-trace.mjs:157-158`); nếu tổng thiếu thì nó ít nhất bằng số thiếu.
    return { kind: "partial", why: "turns", missing, turns: Math.max(usage.turns ?? 0, missing) };
  }
  if (TOKEN_COLUMNS.every((key) => usage[key] === null)) return { kind: "unknown" };
  return { kind: "measured" };
}

export function usageView(t: Translate, usage: SubagentRunUsage | null, now: number, locale: string = "en"): UsageView {
  if (usage === null) {
    return {
      state: { kind: "none" },
      cost: null,
      context: null,
      duration: null,
      parts: null,
      reasoning: null,
      cacheShare: null,
      facts: { turns: null, toolCalls: null, toolErrors: null, compactions: null },
      freshness: null,
    };
  }

  const cost = usage.cost === null
    ? null
    : { value: formatCost(usage.cost.total, locale), basis: usage.cost.basis, fromProvider: usage.cost.fromProvider };

  const used = usage.contextUsed;
  const limit = usage.contextLimit;
  let context: UsageView["context"] = null;
  if (used !== null && limit !== null && limit > 0) {
    const ratio = used / limit;
    context = { percent: formatPercent(ratio, locale), used: formatTokens(used, locale), limit: formatTokens(limit, locale), ratio, tone: contextTone(ratio) };
  }

  const started = instant(usage.startedAt);
  const ended = instant(usage.endedAt);
  const duration: UsageView["duration"] = started === null ? null : ended === null ? { open: true } : { value: formatDuration(ended - started) };

  const total = usage.totalTokens;
  const parts: UsageView["parts"] = total === null
    ? null
    : PART_KEYS.map((key) => {
        const value = usage[key];
        return {
          key,
          value: value === null ? t("ux.usage.partUnknown") : formatTokens(value, locale),
          share: value === null || total === 0 ? null : formatPercent(value / total, locale),
        };
      });

  const reasoning = usage.reasoningTokens !== null && usage.reasoningTokens > 0 ? formatTokens(usage.reasoningTokens, locale) : null;
  const share = shareOf(usage.inputTokens, usage.cacheReadTokens);
  const observedAt = usage.observedAt;

  return {
    state: stateOf(usage),
    cost,
    context,
    duration,
    parts,
    reasoning,
    cacheShare: share === null ? null : formatPercent(share, locale),
    facts: { turns: usage.turns, toolCalls: usage.toolCalls, toolErrors: usage.toolErrors, compactions: usage.compactions },
    freshness: observedAt !== null && instant(observedAt) !== null ? { observedAt } : null,
  };
}
