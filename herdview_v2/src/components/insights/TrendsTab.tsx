"use client";

/*
 * Insights > Trends (ticket 09, job 2). Layout borrowed from the base `trend-chart` + `data-table` screens (T3, read, not
 * imported): a period chooser, a segment chooser, then the day table, which is the source of truth (a measured 0 prints 0,
 * a lower bound prints "≥ n", a day the source never covered prints "–"). Dropped: the chart, which cannot say "–".
 * Built from T2: base segmented-control, button. `useMetricSeries` reads `metric.series` once on mount and once per period.
 */
import { Button } from "@tavrix/components/button";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { useState, type ReactElement } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { SEGMENT_METRICS, TREND_SEGMENTS, type TrendSegment } from "@/lib/client/insights-trends";
import { type MessageKey, useT } from "@/lib/i18n";
import { type MetricSeries, TREND_PERIODS, useMetricSeries } from "@/ui/insights/use-metric-series";
import { Block, Notice, SkeletonRows, stamp } from "./parts.tsx";
import { TrendsTable } from "./TrendsTable.tsx";

const DEFAULT_PERIOD = 7;
const LOADING_SKELETON_ROWS = 5;

function PaneNow({ paneCount }: { paneCount: number }): ReactElement {
  const { t } = useT();
  return (
    <Block title={t("insights.trends.paneNow")}>
      <p className="text-3xl font-semibold tabular-nums" data-testid={TESTID.insights.trendsPane}>{paneCount}</p>
      <p className="text-xs text-(--aui-muted)">{t("insights.trends.paneCount")}</p>
    </Block>
  );
}

/* Every phase except "ready": loading, offline, unavailable, error. */
function TrendsNotice({ series, online }: { series: MetricSeries; online: boolean }): ReactElement | null {
  const { t } = useT();
  const { load } = series;
  if (load.phase === "loading") {
    if (!online) return <Notice testId={TESTID.insights.trendsState} text={t("ins9.trends.offline")} />;
    return <div data-testid={TESTID.insights.trendsState} data-state="loading"><SkeletonRows rows={LOADING_SKELETON_ROWS} /></div>;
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
  return null;
}

function TrendsBody({ segment, series, online, paneCount }: { segment: TrendSegment; series: MetricSeries; online: boolean; paneCount: number }): ReactElement {
  const { t } = useT();
  const { load } = series;
  if (segment === "pane") return <PaneNow paneCount={paneCount} />;
  if (load.phase !== "ready") return <TrendsNotice series={series} online={online} />;
  return (
    <div className="flex flex-col gap-3" data-state="ready">
      {!online && series.observedAt !== null ? <p className="text-xs text-(--aui-muted)">{t("insights.trends.stale", { time: stamp(series.observedAt) })}</p> : null}
      <TrendsTable page={load.page} metrics={SEGMENT_METRICS[segment]} />
      <p className="text-xs text-(--aui-muted)">{t("insights.trends.legendMissing")}</p>
    </div>
  );
}

function PeriodControls({ series, online }: { series: MetricSeries; online: boolean }): ReactElement {
  const { t } = useT();
  return (
    <>
      <div data-testid={TESTID.insights.trendsPeriod}>
        <SegmentedControl
          aria-label={t("ins9.trends.period")}
          options={TREND_PERIODS.map((value) => ({ value: String(value), label: t("insights.trends.periodDays", { n: value }) }))}
          value={String(series.period)}
          onChange={(value) => series.setPeriod(Number(value) as (typeof TREND_PERIODS)[number])}
          size="sm"
        />
      </div>
      <Button size="sm" variant="secondary" disabled={series.busy || !online} onClick={series.reread} data-testid={TESTID.insights.trendsRereadTop}>{t("insights.trends.reread")}</Button>
    </>
  );
}

export function TrendsTab({ online, paneCount }: { online: boolean; paneCount: number }) {
  const { t } = useT();
  const series = useMetricSeries(DEFAULT_PERIOD, online);
  const [segment, setSegment] = useState<TrendSegment>("pane");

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
        {segment !== "pane" ? <PeriodControls series={series} online={online} /> : null}
      </div>
      <TrendsBody segment={segment} series={series} online={online} paneCount={paneCount} />
    </div>
  );
}
