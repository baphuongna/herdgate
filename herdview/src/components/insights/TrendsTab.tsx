/*
 * Insights › Trends (02-design-learn.md §3.3, D13): ba đoạn Pane | Verify | Release, kỳ 7/30/90 ngày
 * theo MÚI CỦA TRÌNH DUYỆT. Verify và Release đọc `metric.series` một lần mỗi lần đọc (không poll,
 * không timer); Pane đọc snapshot của phiên, không RPC.
 *
 * Bảng số là NGUỒN THẬT: mỗi ngày một hàng, mới nhất trước, `0` là số đo (vẫn in), `null` là nguồn chưa
 * phủ ngày đó ("–", và bằng chữ đọc được: "chưa có dữ liệu xác nhận"), `complete: false` của từng nguồn
 * là cận dưới ("≥ n"). Không nội suy, không bỏ ngày, không cộng hai đơn vị khác nhau. Biểu đồ chỉ bổ trợ
 * nên nó không phải nguồn của con số nào ở đây.
 *
 * Đọc, không ghi: không nút nào ở đây gửi một lệnh ghi. Ngoại tuyến giữ bản đã đọc và nói đã quan sát lúc
 * nào (§4 offline); cửa sổ không hợp lệ thì KHÔNG vẽ thành rỗng — nói adapter từ chối cửa sổ.
 */
import { useEffect, useMemo, useState } from "react";
import { ErrorState, Loading, SectionHeader, Segmented, StatCard } from "@/components/kit";
import { usePrefState } from "@/components/settings/shared";
import { useT } from "@/lib/i18n";
import { LANE_WORD_KEY, PANE_LANES, type PaneLane } from "@/lib/client/pane-lane";
import { countFleet, type FleetCounts } from "@/lib/client/insights-map";
import { METRIC_UNITS, type MetricName, type MetricUnit } from "@/lib/protocol/series";
import {
  SEGMENT_METRICS, isTrendPeriod, paneSamples, summarize, toTrendTable, TREND_SEGMENTS,
  type PaneSample, type SeriesPage, type TrendCell, type TrendRow, type TrendSegment, type TrendSummary,
} from "@/lib/client/insights-trends";
import { useMetricSeries } from "./use-metric-series";
import type { InsightsData } from "./useInsights";

const SEGMENT_PREF = "insights.trendsSegment";
const SEGMENTS: readonly TrendSegment[] = TREND_SEGMENTS;

const METRIC_KEY = {
  "verify.verified": "insights.trends.metric.verify.verified",
  "verify.failed": "insights.trends.metric.verify.failed",
  "verify.partial": "insights.trends.metric.verify.partial",
  "verdict.accept": "insights.trends.metric.verdict.accept",
  "verdict.reject": "insights.trends.metric.verdict.reject",
  "verdict.open": "insights.trends.metric.verdict.open",
  "release.recorded": "insights.trends.metric.release.recorded",
  "release.probed": "insights.trends.metric.release.probed",
} as const satisfies Record<MetricName, string>;

const UNIT_KEY = {
  runs: "insights.trends.unit.runs",
  verdicts: "insights.trends.unit.verdicts",
  releases: "insights.trends.unit.releases",
  deploys: "insights.trends.unit.deploys",
} as const satisfies Record<MetricUnit, string>;

/** `+07:00` từ số phút, `UTC` khi 0: người xem phải thấy múi giờ mà số được đếm theo. */
export function zoneWords(zone: number): string {
  if (zone === 0) return "UTC";
  const sign = zone > 0 ? "+" : "−";
  const minutes = Math.abs(zone);
  return `${sign}${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** `14:32` theo giờ trình duyệt — cùng múi với bảng số. */
const clockWords = (ms: number): string => new Date(ms).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

/** Một ô đã thành chữ: `text` để in, `spoken` cho trình đọc màn hình ("–" không đọc ra nghĩa). */
function cellWords(cell: TrendCell, tr: Translate): { text: string; spoken: string | null } {
  if (cell.missing || cell.value === null) return { text: tr("insights.trends.missing"), spoken: tr("insights.trends.missingSay") };
  if (cell.lowerBound) return { text: tr("insights.trends.atLeast", { n: cell.value }), spoken: tr("insights.trends.atLeastSay", { n: cell.value }) };
  return { text: String(cell.value), spoken: null };
}

type Translate = (key: string, vars?: Record<string, string | number>) => string;

function DayTable({ page, metrics, rows, tr }: { page: SeriesPage; metrics: readonly MetricName[]; rows: readonly TrendRow[]; tr: Translate }) {
  const { t } = useT();
  return (
    <div className="hv-ins-trends__scroll">
      <table className="hv-ins-trends__table" data-testid="ins-trends-table">
        <caption className="hv-sr-only">
          {`${t("ux.learn.period", { start: page.from, end: page.to, zone: zoneWords(page.zone) })} · ${t("ux.learn.observed", { time: clockWords(Date.parse(page.asOf)) })}`}
        </caption>
        <thead>
          <tr>
            <th scope="col">{t("insights.trends.day")}</th>
            {metrics.map((metric) => (
              <th key={metric} scope="col">
                {t(METRIC_KEY[metric] as never)}
                <span className="hv-ins-trends__unit"> · {t(UNIT_KEY[METRIC_UNITS[metric]] as never)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.day} data-testid="ins-trends-day" data-day={row.day}>
              <th scope="row">{row.day}</th>
              {metrics.map((metric) => {
                const cell = row.cells[metric];
                const words = cellWords(cell, tr);
                return (
                  <td key={metric} data-missing={cell.missing || undefined} data-lower={cell.lowerBound || undefined}>
                    <span aria-hidden={words.spoken === null ? undefined : true}>{words.text}</span>
                    {words.spoken !== null && <span className="hv-sr-only">{words.spoken}</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Chú giải: "≥" nêu `skipped` của TỪNG nguồn, ngày đầu nguồn và hôm nay; "–" nêu nguồn chưa phủ tới. */
function Legend({ page, tr }: { page: SeriesPage; tr: Translate }) {
  const day = (iso: string | null): string => (iso === null ? "—" : iso.slice(0, 10));
  return (
    <ul className="hv-ins-trends__legend" data-testid="ins-trends-legend">
      <li>{tr("insights.trends.legendLower", { agents: page.source.agents.skipped, release: page.source.release.skipped })}</li>
      <li>{tr("insights.trends.legendMissing")}</li>
      <li>{tr("insights.trends.legendCovered", { agents: day(page.source.agents.coveredFrom), release: day(page.source.release.coveredFrom) })}</li>
    </ul>
  );
}

/** Mỗi số liệu một hàng tóm tắt: tổng trong kỳ ("≥" khi có ngày chưa đủ, "–" khi mọi ngày null) + n/N ngày. */
function SummaryCards({ page, metrics, tr }: { page: SeriesPage; metrics: readonly MetricName[]; tr: Translate }) {
  const { t } = useT();
  return (
    <div className="hv-ins-trends__summaries">
      {metrics.map((metric) => {
        const summary: TrendSummary = summarize(page, metric);
        const value = summary.value === null
          ? tr("insights.trends.missing")
          : summary.lowerBound ? tr("insights.trends.atLeast", { n: summary.value }) : String(summary.value);
        // Always the sample count ("n days with a number"); a lower bound adds its reason, never replaces it.
        const detail = summary.value === null
          ? t("ux.learn.missingPeriod")
          : `${t("ux.learn.sampleCount", { n: summary.daysWith })}${summary.lowerBound ? ` · ${tr("insights.trends.lowerToo")}` : ""}`;
        return (
          <div key={metric} className="hv-ins-trends__summary">
            <StatCard testId={`ins-trends-sum-${metric.replace(".", "-")}`} value={value} label={`${t(METRIC_KEY[metric] as never)} · ${detail}`} />
            <Sparkline values={page.days.map((day) => day.values[metric])} order={page.days.map((day) => day.day)} />
          </div>
        );
      })}
    </div>
  );
}

function laneOf(counts: FleetCounts, lane: PaneLane): number {
  if (lane === "running") return counts.working;
  return counts[lane];
}

/**
 * Bars for one series, drawn by hand (no chart library, `trend-chart` is out): `values[i]` is the day
 * `order[i]`, null is a gap, 0 is the baseline rule — a measured zero must look measured, not empty.
 * Decoration only: the table is the source, so the SVG is hidden from assistive tech.
 */
function Sparkline({ values, order }: { values: readonly (number | null)[]; order: readonly string[] }) {
  const width = 120;
  const height = 24;
  const step = values.length === 0 ? width : width / values.length;
  const highest = Math.max(1, ...values.map((value) => value ?? 0));
  const barWidth = Math.max(1, step * 0.6);
  return (
    <svg className="hv-ins-trends__spark" viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true" focusable="false">
      <line x1={0} y1={height - 0.5} x2={width} y2={height - 0.5} className="hv-ins-trends__spark-base" />
      {values.map((value, index) => {
        if (value === null) return null;
        const tall = Math.max(value === 0 ? 1 : 2, Math.round((value / highest) * (height - 2)));
        return (
          <rect
            key={order[index] ?? index}
            x={Math.round(index * step)}
            y={height - tall}
            width={Math.round(barWidth)}
            height={tall}
            className="hv-ins-trends__spark-bar"
            data-empty={value === 0 || undefined}
          />
        );
      })}
    </svg>
  );
}

/** Chữ ký của phạm vi: các seat của `data.sources`, nối nhau — đổi tập host là đổi chữ ký. */
const scopeOf = (data: InsightsData): string => data.sources.map((source) => source.seat).join(",");

/** Pane: snapshot đã xác nhận của phiên, không RPC — năm làn của D05, toàn fleet và theo từng host. */
function PaneSection({ data, tr }: { data: InsightsData; tr: Translate }) {
  const { t } = useT();
  const { counts, sources, state } = data;
  const scope = scopeOf(data);
  const observedAt = state.snapshotAt;
  // Mẫu của phiên: mỗi lần `snapshotAt` đổi mà phạm vi không đổi là một mẫu. Không timer, không tăng
  // clock — một mẫu chỉ đến từ một snapshot thật của host.
  const [samples, setSamples] = useState<readonly PaneSample[]>([]);
  useEffect(() => {
    setSamples((current) => paneSamples(current, { observedAt, scope, counts }));
  }, [observedAt, scope, counts]);
  return (
    <section className="hv-ins-section" aria-label={t("insights.trends.segment.pane")}>
      <SectionHeader as="h3" label={t("insights.trends.paneNow")} />
      <div className="hv-ins-counters">
        <StatCard value={counts.panes} label={t("insights.trends.paneCount")} testId="ins-trends-panes" />
        {PANE_LANES.map((lane) => (
          <StatCard key={lane} value={laneOf(counts, lane)} label={t(LANE_WORD_KEY[lane])} testId={`ins-trends-lane-${lane}`} />
        ))}
      </div>
      <div className="hv-ins-trends__scroll">
        <table className="hv-ins-trends__table" data-testid="ins-trends-hosts">
          <caption className="hv-sr-only">{t("insights.trends.paneByHost")}</caption>
          <thead>
            <tr>
              <th scope="col">{t("insights.trends.hostColumn")}</th>
              {PANE_LANES.map((lane) => <th key={lane} scope="col">{t(LANE_WORD_KEY[lane])}</th>)}
            </tr>
          </thead>
          <tbody>
            {sources.map((source) => {
              const own = countFleet(source.state.terminals, source.state.machines);
              return (
                <tr key={source.host.id}>
                  <th scope="row">{source.name}</th>
                  {PANE_LANES.map((lane) => <td key={lane}>{laneOf(own, lane)}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {sources.length > 1 && <p className="hv-ins-note">{tr("insights.trends.paneFleet", { n: sources.length })}</p>}
      <SectionHeader as="h3" label={t("insights.trends.inSession")} />
      {samples.length < 2 ? (
        <p className="hv-ins-note" data-testid="ins-trends-baseline">{t("ux.learn.baseline")}</p>
      ) : (
        <>
          <div className="hv-ins-trends__sparks" aria-hidden="true" data-testid="ins-trends-sample-bars">
            {PANE_LANES.map((lane) => (
              <div key={lane} className="hv-ins-trends__spark-row">
                <span className="hv-ins-trends__spark-name">{t(LANE_WORD_KEY[lane])}</span>
                <Sparkline values={samples.map((sample) => laneOf(sample.counts, lane))} order={samples.map((sample) => String(sample.observedAt))} />
              </div>
            ))}
          </div>
          <div className="hv-ins-trends__scroll">
            <table className="hv-ins-trends__table" data-testid="ins-trends-samples">
              <caption className="hv-sr-only">{t("insights.trends.inSession")}</caption>
              <thead>
                <tr>
                  <th scope="col">{t("insights.trends.observedColumn")}</th>
                  {PANE_LANES.map((lane) => <th key={lane} scope="col">{t(LANE_WORD_KEY[lane])}</th>)}
                </tr>
              </thead>
              <tbody>
                {[...samples].reverse().map((sample) => (
                  <tr key={sample.observedAt}>
                    <th scope="row">{clockWords(sample.observedAt)}</th>
                    {PANE_LANES.map((lane) => <td key={lane}>{laneOf(sample.counts, lane)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hv-ins-note">{tr("insights.trends.sampleTotal", { n: samples.length })}</p>
        </>
      )}
    </section>
  );
}

export function TrendsTab({ data, online }: { data: InsightsData; online: boolean }) {
  const { t } = useT();
  const tr = t as unknown as Translate;
  const [storedSegment, setSegment] = usePrefState<string>(SEGMENT_PREF, "pane");
  const segment: TrendSegment = SEGMENTS.includes(storedSegment as TrendSegment) ? (storedSegment as TrendSegment) : "pane";
  const series = useMetricSeries(30, online && segment !== "pane");
  const load = series.load;
  const page = load.phase === "ready" ? load.page : null;
  const table = useMemo(() => (page === null ? null : toTrendTable(page)), [page]);
  const metrics = SEGMENT_METRICS[segment];
  const observed = series.observedAt;
  return (
    <div className="hv-ins-trends" data-testid="ins-trends">
      <header className="hv-ins-toolbar">
        <Segmented<TrendSegment>
          label={tr("insights.trends.segmentLabel")}
          kind="tabs"
          options={SEGMENTS.map((value) => ({ value, label: tr(`insights.trends.segment.${value}`) }))}
          value={segment}
          onChange={(next) => setSegment(next)}
          testId="ins-trends-segment"
        />
        {segment !== "pane" && (
          <Segmented<string>
            label={t("ux.learn.period")}
            options={[7, 30, 90].map((value) => ({ value: String(value), label: tr("insights.trends.periodDays", { n: value }) }))}
            value={String(isTrendPeriod(series.period) ? series.period : 30)}
            onChange={(next) => series.setPeriod(Number(next) as 7 | 30 | 90)}
            testId="ins-trends-period"
          />
        )}
      </header>

      {segment === "pane" ? <PaneSection data={data} tr={tr} /> : (
        <>
          {load.phase === "loading" && <Loading rows={2} testId="ins-trends-loading" />}
          {load.phase === "unavailable" && (
            <ErrorState
              what={load.reason === "zone" ? tr("insights.trends.noZone") : tr("insights.trends.invalidWindow")}
              why={load.reason === "zone" ? tr("insights.trends.noZoneWhy") : tr("insights.trends.invalidWindowWhy")}
              next={{ label: tr("insights.trends.reread"), onSelect: series.reread }}
              testId="ins-trends-unavailable"
            />
          )}
          {load.phase === "error" && (
            <ErrorState
              what={load.message === "window_mismatch" ? tr("insights.trends.mismatch") : tr("insights.trends.bridgeError")}
              why={load.message === "window_mismatch" ? tr("insights.trends.mismatchWhy") : load.message}
              next={{ label: tr("insights.trends.reread"), onSelect: series.reread }}
              testId="ins-trends-error"
            />
          )}
          {page !== null && table !== null && (
            <section className="hv-ins-section" aria-label={tr(`insights.trends.segment.${segment}`)}>
              <SectionHeader as="h3" label={t("ux.learn.trends")} />
              <p className="hv-ins-note" data-testid="ins-trends-window">
                {`${t("ux.learn.period", { start: page.from, end: page.to, zone: zoneWords(page.zone) })} · ${t("ux.learn.observed", { time: clockWords(Date.parse(page.asOf)) })} · ${tr("insights.trends.host", { host: page.hostId })}`}
                {!online && observed !== null && <span data-testid="ins-trends-stale"> {tr("insights.trends.stale", { time: clockWords(observed) })}</span>}
              </p>
              <SummaryCards page={page} metrics={metrics} tr={tr} />
              {table.rows.every((row) => metrics.every((metric) => row.cells[metric].missing)) && (
                <p className="hv-ins-note" data-testid="ins-trends-empty">{t("ux.learn.missingPeriod")}</p>
              )}
              <DayTable page={page} metrics={metrics} rows={table.rows} tr={tr} />
              <Legend page={page} tr={tr} />
            </section>
          )}
        </>
      )}
    </div>
  );
}
