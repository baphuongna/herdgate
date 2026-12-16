/*
 * The usage across a worker's requests, folded for the Usage fold (learn-usage 05; ticket 05 Target 2, 03-spec §10).
 * Pure: `usageAcross(t, list, locale)` takes the `agents.usage` answer (`SubagentUsageList`, src/lib/protocol/
 * subagents.ts:668-673) and returns what the fold draws — the rows by model (tokens / cost / requests, the kit's
 * `model-usage` types: `UsageMetric` / `UsageValues` at herdview/vendor/tavrix/code/components/model-usage/
 * index.tsx:26-27), the sum's own view in ticket 02's grammar (`usageView`, ../evidence/usage-view.ts:86 — the Cost
 * and Context figures are the block's own `CostFigure` / `ContextFigure`, ../evidence/UsageBlock.tsx:71, :89), and
 * the two notes that keep the reading honest (U2).
 *
 * The rows follow the plugin's own sum rule (plugin/agents/server/usage.mjs:58-82, `sumUsage`; the one-request rule
 * at plugin/agents/server/run-trace.mjs:153-158): one row per model, in the order the models first appear (oldest
 * request first); a column any request of the model lacks is null, never 0 — the tokens are summed only when every
 * request of the model wrote `totalTokens`; the cost needs a figure from every request and ONE basis across them,
 * else `mixed` (usage.mjs:63-65). A request whose usage is null could not be read at all (usage.mjs:124-127) and is
 * not a model row: `partial` names how many and why. A request written without a model (run-trace.mjs:160) groups
 * under the `ux.usage.partUnknown` word instead of being dropped from the breakdown.
 *
 * Duration is NOT summed across requests, so the fold mounts no `DurationFigure` for the sum: `endedAt − startedAt`
 * per request counts the waits between requests as work, and the sum's own `endedAt − startedAt` adds the idle
 * stretch between requests too (usage.mjs:79-80). The sum line is Cost · Context (the context is the last
 * request's, usage.mjs:76-78 — a context size is a size, not a total).
 *
 * The two notes: `partial` when the list says some requests could not be read (`partial: { requests, reason }`,
 * usage.mjs:125-127), and `incomplete` when `sum.complete === false` (usage.mjs:72) — the words are "a request is
 * still running" when a row carries the `incomplete` reason (usage.mjs:120: the live request, or a read that
 * stopped early), else the general sentence. No clock is read here (U5): `usageView` takes `now` but uses it
 * nowhere (usage-view.ts:19-20), so 0 is passed. Test: test/usage-across.test.ts.
 */
import type { RunCostBasis, SubagentRunUsage, SubagentUsageList } from "../../../lib/protocol/subagents.ts";
import { formatCost, formatTokens, type Translate } from "../../../lib/client/usage-format.ts";
import { usageView, type UsageView } from "../evidence/usage-view.ts";

/** Một model trong danh sách của worker: ba con số (tokens, chi phí, số request) đã gộp theo luật của plugin. */
export interface UsageModelRow {
  /** model như plugin viết ("zai/glm-5.4"); "" khi request không ghi model */
  id: string;
  /** tên vẽ ra: model, hay chữ "unknown" (`ux.usage.partUnknown`) khi `id` rỗng */
  name: string;
  /** số request của model này đã đọc được usage */
  requests: number;
  /** tổng `totalTokens` đã định dạng; null khi có request của model thiếu cột đó (U2: UI vẽ "unknown") */
  tokens: string | null;
  /** tổng chi phí và một cơ sở duy nhất (`mixed` khi các request khác cơ sở); null khi có request không có giá */
  cost: { value: string; basis: RunCostBasis } | null;
  /** chỉ những cột đã đo, cho `UsageValues` của kit — cột null thì vắng mặt, không bao giờ là 0 */
  values: { tokens?: number; cost?: number; requests: number };
}

export interface UsageAcross {
  /** `none` khi worker chưa có request nào trên bản ghi (`sum` null) — lời của trạng thái none là của UI */
  state: "none" | "measured";
  /** cái nhìn của tổng trong đúng ngữ pháp của khối (Cost · Context), từ `usageView` (ticket 02) */
  sum: UsageView;
  /** tổng như plugin gửi, cho các số aria thô của `ContextFigure` */
  sumUsage: SubagentRunUsage | null;
  /** các dòng theo model, theo thứ tự model xuất hiện đầu tiên */
  rows: UsageModelRow[];
  /** ghi chú partial: n trong total request không đọc được, và lý do */
  partial: string | null;
  /** ghi chú incomplete: `sum.complete === false` — một request còn chạy, hay một lần đọc dừng giữa đường */
  incomplete: string | null;
}

/** Gom các request có usage theo model, rồi cộng từng cột theo luật all-or-nothing (usage.mjs:61-65). */
function modelRows(list: SubagentUsageList, t: Translate, locale: string): UsageModelRow[] {
  const groups = new Map<string, SubagentRunUsage[]>();
  for (const row of list.requests) {
    if (row.usage === null) continue;
    const id = row.usage.model ?? "";
    const group = groups.get(id);
    if (group === undefined) groups.set(id, [row.usage]);
    else group.push(row.usage);
  }
  return [...groups].map(([id, usages]) => {
    const tokens = usages.reduce<number | null>((total, usage) => (total === null || usage.totalTokens === null ? null : total + usage.totalTokens), 0);
    const costs: { total: number; basis: RunCostBasis }[] = [];
    let costed = true;
    for (const usage of usages) {
      if (usage.cost === null) { costed = false; break; }
      costs.push(usage.cost);
    }
    const bases = new Set(costs.map((cost) => cost.basis));
    const basis: RunCostBasis | null = !costed ? null : bases.size === 1 ? costs[0]!.basis : "mixed";
    const total = costed ? costs.reduce((sum, cost) => sum + cost.total, 0) : null;
    return {
      id,
      name: id === "" ? t("ux.usage.partUnknown") : id,
      requests: usages.length,
      tokens: tokens === null ? null : formatTokens(tokens, locale),
      cost: total === null || basis === null ? null : { value: formatCost(total, locale), basis },
      values: {
        ...(tokens === null ? {} : { tokens }),
        ...(total === null ? {} : { cost: total }),
        requests: usages.length,
      },
    };
  });
}

export function usageAcross(t: Translate, list: SubagentUsageList, locale: string = "en"): UsageAcross {
  const sumUsage = list.sum;
  const rows = modelRows(list, t, locale);
  const running = list.requests.some((row) => row.reason === "incomplete");
  const partial = list.partial === null
    ? null
    : t("ux.usage.across.partial", {
        n: list.partial.requests,
        total: list.requests.length,
        reason: list.partial.reason ?? t("ux.usage.partUnknown"),
      });
  const incomplete = sumUsage !== null && !sumUsage.complete
    ? (running ? t("ux.usage.across.running") : t("ux.usage.across.incomplete"))
    : null;
  return {
    state: sumUsage === null || list.requests.length === 0 ? "none" : "measured",
    sum: usageView(t, sumUsage, 0, locale),
    sumUsage,
    rows,
    partial,
    incomplete,
  };
}
