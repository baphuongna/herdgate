"use client";

/* Insights > Trends: the day table (the source of truth: a measured 0 prints 0, a lower bound "≥ n", an uncovered day "–"). */
import type { ReactElement } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { type SeriesPage, summarize, toTrendTable, type TrendCell } from "@/lib/client/insights-trends";
import type { MetricName } from "@/lib/protocol/series.ts";
import { type MessageKey, useT } from "@/lib/i18n";

type Translate = ReturnType<typeof useT>["t"];
type Metrics = readonly MetricName[];

function formatMetric(t: Translate, value: number | null, lowerBound: boolean): string {
  if (value === null) return t("insights.trends.missing");
  return lowerBound ? t("insights.trends.atLeast", { n: value }) : String(value);
}

function formatCell(t: Translate, cell: TrendCell): string {
  return formatMetric(t, cell.missing ? null : cell.value, cell.lowerBound);
}

function TrendsHead({ page, metrics }: { page: SeriesPage; metrics: Metrics }): ReactElement {
  const { t } = useT();
  return (
    <thead>
      <tr className="border-b border-(--aui-border) text-left text-xs text-(--aui-muted)">
        <th scope="col" className="px-3 py-2 font-medium">{t("insights.trends.day")}</th>
        {metrics.map((metric) => <th key={metric} scope="col" className="px-3 py-2 text-right font-medium">{t(`insights.trends.metric.${metric}` as MessageKey)}</th>)}
      </tr>
      <tr className="border-b border-(--aui-border) text-xs">
        <th scope="row" className="px-3 py-1.5 text-left font-medium">{t("ins9.trends.period")}</th>
        {metrics.map((metric) => {
          const sum = summarize(page, metric);
          return <td key={metric} className="px-3 py-1.5 text-right font-semibold tabular-nums">{formatMetric(t, sum.value, sum.lowerBound)}</td>;
        })}
      </tr>
    </thead>
  );
}

function TrendsRows({ page, metrics }: { page: SeriesPage; metrics: Metrics }): ReactElement {
  const { t } = useT();
  const table = toTrendTable(page);
  return (
    <tbody>
      {table.rows.map((row) => (
        <tr key={row.day} data-key={row.day} className="border-b border-(--aui-border) last:border-0">
          <th scope="row" className="px-3 py-1.5 text-left font-normal tabular-nums text-(--aui-muted)">{row.day}</th>
          {metrics.map((metric) => <td key={metric} className="px-3 py-1.5 text-right tabular-nums">{formatCell(t, row.cells[metric])}</td>)}
        </tr>
      ))}
    </tbody>
  );
}

export function TrendsTable({ page, metrics }: { page: SeriesPage; metrics: Metrics }): ReactElement {
  return (
    <div className="overflow-x-auto rounded-lg border border-(--aui-border)">
      <table data-testid={TESTID.insights.trendsTable} className="w-full text-sm">
        <TrendsHead page={page} metrics={metrics} />
        <TrendsRows page={page} metrics={metrics} />
      </table>
    </div>
  );
}
