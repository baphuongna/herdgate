/*
 * RunMetrics (02-design-evidence.md §3.3, §5): chỉ số của ĐÚNG một request từ transcript Pi — bảng tên
 * cột + đơn vị, chữ trước, thanh ngữ cảnh chỉ bổ trợ. `0` là đo được 0, `null` là "không biết" (không cộng
 * như 0); thanh chỉ vẽ khi used và limit đều biết và limit > 0; chi phí kèm căn cứ (bảng giá của Pi hay
 * provider báo) và không kèm ký hiệu tiền (nguồn không mang currency). Không nút compact/remove/quota.
 */
import { useT, type MessageKey } from "@/lib/i18n";
import type { SubagentRunUsage } from "@/lib/protocol/subagents";
import { formatCost, metricsOf, type MetricKey } from "./evidence-model";

export interface RunMetricsProps {
  requestId: string;
  usage: SubagentRunUsage | null;
  loading: boolean;
}

const UNIT: Record<MetricKey, MessageKey> = {
  turns: "ux.evidence.unit.turns", inputTokens: "ux.evidence.unit.tokens", outputTokens: "ux.evidence.unit.tokens", cacheReadTokens: "ux.evidence.unit.tokens",
  cacheWriteTokens: "ux.evidence.unit.tokens", reasoningTokens: "ux.evidence.unit.tokens", totalTokens: "ux.evidence.unit.tokens",
  toolCalls: "ux.evidence.unit.calls", toolErrors: "ux.evidence.unit.calls", compactions: "ux.evidence.unit.times",
};
const ROWS: readonly MetricKey[] = ["turns", "inputTokens", "outputTokens", "cacheReadTokens", "cacheWriteTokens", "reasoningTokens", "totalTokens", "toolCalls", "toolErrors", "compactions"];
const clock = (iso: string | null): string => (iso == null ? "—" : new Date(iso).toLocaleString([], { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }));
const count = (value: number | null): string => (value == null ? "—" : value.toLocaleString([]));

export function RunMetrics({ requestId, usage, loading }: RunMetricsProps) {
  const { t } = useT();
  const metrics = metricsOf(usage);
  const headingId = `hv-ev-metrics-${requestId.slice(0, 8)}`;
  const cell = (value: number | null): string => (value == null ? t("ux.evidence.unknown") : count(value));
  return (
    <section className="hv-ev hv-ev--metrics" aria-labelledby={headingId} data-testid="run-metrics" data-kind={metrics.kind} aria-busy={loading}>
      <h3 className="hv-a4-label" id={headingId}>{t("ux.evidence.metrics")} <span className="hv-ev__id">{requestId.slice(0, 8)}</span></h3>
      {loading && <p className="hv-a4-muted">{t("ux.evidence.loading")}</p>}
      {!loading && metrics.kind === "none" && <p className="hv-a4-muted">{t("ux.evidence.noUsage")}</p>}
      {!loading && metrics.kind !== "none" && (
        <>
          {(metrics.kind === "partial" || metrics.kind === "unknown") && <p className="hv-ev__flag" data-testid="metrics-incomplete">{t("ux.evidence.incomplete")}</p>}
          {metrics.model && <p className="hv-ev__model">{t("ux.evidence.metric.model")}: <code>{metrics.model}</code>{metrics.thinking ? ` · ${metrics.thinking}` : ""}</p>}
          <table className="hv-ev__numbers" data-testid="metrics-rows">
            <caption className="hv-sr-only">{t("ux.evidence.metrics")}</caption>
            <thead><tr><th scope="col">{t("ux.evidence.metricColumn")}</th><th scope="col">{t("ux.evidence.valueColumn")}</th><th scope="col">{t("ux.evidence.unitColumn")}</th></tr></thead>
            <tbody>
              {ROWS.map((key) => (
                <tr key={key} data-metric={key} data-known={metrics.rows.find((row) => row.key === key)?.value != null}>
                  <th scope="row">{t(`ux.evidence.metric.${key}`)}</th>
                  <td className="hv-ev__num">{cell(metrics.rows.find((row) => row.key === key)?.value ?? null)}</td>
                  <td className="hv-a4-muted">{t(UNIT[key])}</td>
                </tr>
              ))}
              <tr><th scope="row">{t("ux.evidence.metric.startedAt")}</th><td colSpan={2}>{clock(metrics.startedAt)}</td></tr>
              <tr><th scope="row">{t("ux.evidence.metric.endedAt")}</th><td colSpan={2}>{clock(metrics.endedAt)}</td></tr>
              <tr><th scope="row">{t("ux.evidence.metric.observedAt")}</th><td colSpan={2}>{clock(metrics.observedAt)}</td></tr>
            </tbody>
          </table>
          <p className="hv-ev__line" data-testid="metrics-tokens">{t("ux.evidence.tokens", { input: cell(usage?.inputTokens ?? null), output: cell(usage?.outputTokens ?? null) })}</p>
          {metrics.context ? (
            <p className="hv-ev__line hv-ev__context" data-testid="metrics-context">
              {t("ux.evidence.context", { used: count(metrics.context.used), limit: count(metrics.context.limit) })}
              <span className="hv-ev-meter" aria-hidden="true" data-over={metrics.context.ratio >= 1 ? "" : undefined}><span style={{ width: `${Math.round(metrics.context.ratio * 100)}%` }} /></span>
            </p>
          ) : <p className="hv-ev__line hv-a4-muted">{t("ux.evidence.contextUnknown")}</p>}
          {metrics.cost && (
            <p className="hv-ev__line" data-testid="metrics-cost">
              {t("ux.evidence.cost", { amount: formatCost(metrics.cost.total) })}
              <span className="hv-a4-muted"> · {t(`ux.evidence.costBasis.${metrics.cost.basis}`)}</span>
            </p>
          )}
        </>
      )}
    </section>
  );
}
