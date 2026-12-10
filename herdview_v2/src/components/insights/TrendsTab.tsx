"use client";

/*
 * Insights > Trends (ticket 09, job 2). Layout borrowed from the base `trend-chart` + `data-table` screens (T3, read, not
 * imported): a period chooser, a segment chooser, then the day table, which is the source of truth (a measured 0 prints 0,
 * a lower bound prints "≥ n", a day the source never covered prints "–"). Dropped: the chart, which cannot say "–".
 * Built from T2: base segmented-control, button. `useMetricSeries` reads `metric.series` once on mount and once per period.
 */
import { Button } from "@tavrix/components/button";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { SEGMENT_METRICS, summarize, toTrendTable, TREND_SEGMENTS, type TrendCell, type TrendSegment } from "@/lib/client/insights-trends";
import { type MessageKey, useT } from "@/lib/i18n";
import { TREND_PERIODS, useMetricSeries } from "@/ui/insights/use-metric-series";
import { Block, Notice, SkeletonRows, stamp } from "./parts.tsx";

const DEFAULT_PERIOD = 7;

export function TrendsTab({ online, paneCount }: { online: boolean; paneCount: number }) {
  const { t } = useT();
  const series = useMetricSeries(DEFAULT_PERIOD, online);
  const [segment, setSegment] = useState<TrendSegment>("pane");
  const { load } = series;

  const cell = (value: TrendCell): string => {
    if (value.missing || value.value === null) return t("insights.trends.missing");
    return value.lowerBound ? t("insights.trends.atLeast", { n: value.value }) : String(value.value);
  };

  const body = (() => {
    if (segment === "pane") {
      return (
        <Block title={t("insights.trends.paneNow")}>
          <p className="text-3xl font-semibold tabular-nums" data-testid={TESTID.insights.trendsPane}>{paneCount}</p>
          <p className="text-xs text-(--aui-muted)">{t("insights.trends.paneCount")}</p>
        </Block>
      );
    }
    if (load.phase === "loading") {
      if (!online) return <Notice testId={TESTID.insights.trendsState} text={t("ins9.trends.offline")} />;
      return <div data-testid={TESTID.insights.trendsState} data-state="loading"><SkeletonRows rows={5} /></div>;
    }
    if (load.phase === "unavailable") {
      const zone = load.reason === "zone";
      return <Notice testId={TESTID.insights.trendsState} text={t(zone ? "insights.trends.noZone" : "insights.trends.invalidWindow")} why={t(zone ? "insights.trends.noZoneWhy" : "insights.trends.invalidWindowWhy")} />;
    }
    if (load.phase === "error") {
      const mismatch = load.message === "window_mismatch";
      return (
        <Notice testId={TESTID.insights.trendsState} text={t(mismatch ? "insights.trends.mismatch" : "insights.trends.bridgeError")} why={mismatch ? t("insights.trends.mismatchWhy") : load.message}
          action={{ label: t("insights.trends.reread"), onPress: series.reread, testId: TESTID.insights.trendsReread, disabled: series.busy }} />
      );
    }
    const table = toTrendTable(load.page);
    const metrics = SEGMENT_METRICS[segment];
    return (
      <div className="flex flex-col gap-3" data-state="ready">
        {!online && series.observedAt !== null ? <p className="text-xs text-(--aui-muted)">{t("insights.trends.stale", { time: stamp(series.observedAt) })}</p> : null}
        <div className="overflow-x-auto rounded-lg border border-(--aui-border)">
          <table data-testid={TESTID.insights.trendsTable} className="w-full text-sm">
            <thead>
              <tr className="border-b border-(--aui-border) text-left text-xs text-(--aui-muted)">
                <th scope="col" className="px-3 py-2 font-medium">{t("insights.trends.day")}</th>
                {metrics.map((metric) => <th key={metric} scope="col" className="px-3 py-2 text-right font-medium">{t(`insights.trends.metric.${metric}` as MessageKey)}</th>)}
              </tr>
              <tr className="border-b border-(--aui-border) text-xs">
                <th scope="row" className="px-3 py-1.5 text-left font-medium">{t("ins9.trends.period")}</th>
                {metrics.map((metric) => {
                  const sum = summarize(load.page, metric);
                  const text = sum.value === null ? t("insights.trends.missing") : sum.lowerBound ? t("insights.trends.atLeast", { n: sum.value }) : String(sum.value);
                  return <td key={metric} className="px-3 py-1.5 text-right font-semibold tabular-nums">{text}</td>;
                })}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row) => (
                <tr key={row.day} data-key={row.day} className="border-b border-(--aui-border) last:border-0">
                  <th scope="row" className="px-3 py-1.5 text-left font-normal tabular-nums text-(--aui-muted)">{row.day}</th>
                  {metrics.map((metric) => <td key={metric} className="px-3 py-1.5 text-right tabular-nums">{cell(row.cells[metric])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-(--aui-muted)">{t("insights.trends.legendMissing")}</p>
      </div>
    );
  })();

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <div data-testid={TESTID.insights.trendsSegment}>
          <SegmentedControl
            aria-label={t("insights.trends.segmentLabel")}
            options={TREND_SEGMENTS.map((value) => ({ value, label: t(`insights.trends.segment.${value}` as MessageKey) }))}
            value={segment}
            onChange={setSegment}
            size="sm"
          />
        </div>
        {segment !== "pane" ? (
          <div data-testid={TESTID.insights.trendsPeriod}>
            <SegmentedControl
              aria-label={t("ins9.trends.period")}
              options={TREND_PERIODS.map((value) => ({ value: String(value), label: t("insights.trends.periodDays", { n: value }) }))}
              value={String(series.period)}
              onChange={(value) => series.setPeriod(Number(value) as (typeof TREND_PERIODS)[number])}
              size="sm"
            />
          </div>
        ) : null}
        {segment !== "pane" ? (
          <Button size="sm" variant="secondary" disabled={series.busy || !online} onClick={series.reread} data-testid={TESTID.insights.trendsRereadTop}>{t("insights.trends.reread")}</Button>
        ) : null}
      </div>
      {body}
    </div>
  );
}
