/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "../../components/button";
import { StatCard } from "../../components/stat-card";
import { TrendChart, type TrendSeries } from "../../components/trend-chart";
import {
  AnalyticsIcon,
  AppShell,
  EmptyState,
  Icon,
  Loading,
  MenuSelect,
  Skeleton,
  useToast,
  type AppShellProps,
  type ShellNavGroup,
  type ShellNavItem,
} from "../app-shell";
import { Calendar03Icon, Download04Icon, Link01Icon } from "../app-shell/icons";
import {
  Home01Icon,
  Invoice01Icon,
  RepeatIcon,
  ShoppingBag01Icon,
  Store01Icon,
  UserMultipleIcon,
  Wallet01Icon,
} from "./icons";

/*
 * Analytics / Revenue – a store's revenue dashboard in the App Shell: four key figures with a small bar chart each,
 * revenue by channel over time next to the revenue breakdown (with sparklines), then top products, sessions and
 * average order value. The period menu (7 / 30 / 90 days) rescales the sample numbers; Export and Save as report
 * confirm with a toast. `loading` shows skeletons in the same layout, `empty` a "No revenue yet" state.
 */

export type AnalyticsStat = {
  label: string;
  value: string;
  /** "+12.5%" – parsed into the card's change badge */
  delta?: string;
  /** A fall is good news (refund rate) */
  good?: "up" | "down";
  /** One bar per day */
  bars: number[];
};
export type AnalyticsBreakdownRow = { label: string; value: string; spark: number[]; tone?: "up" | "down" | "flat" };
export type AnalyticsProduct = { label: string; value: string; share: number };

export type AnalyticsScreenProps = Omit<AppShellProps, "children"> & {
  stats?: AnalyticsStat[];
  breakdown?: AnalyticsBreakdownRow[];
  products?: AnalyticsProduct[];
  channels?: TrendSeries[];
  /** Skeletons in place of numbers and charts */
  loading?: boolean;
  /** No orders yet: an empty state with a Connect store action */
  empty?: boolean;
  onConnect?: () => void;
};

const NAV: ShellNavItem[] = [
  { label: "Home", icon: Home01Icon },
  { label: "Revenue", icon: AnalyticsIcon },
  { label: "Invoices", icon: Invoice01Icon, count: 12 },
  { label: "Payouts", icon: Wallet01Icon },
  { label: "Customers", icon: UserMultipleIcon },
];
const GROUPS: ShellNavGroup[] = [
  {
    label: "Channels",
    items: [
      { label: "Online store", icon: Store01Icon },
      { label: "Marketplace", icon: ShoppingBag01Icon },
      { label: "Wholesale", icon: Wallet01Icon },
      { label: "Subscriptions", icon: RepeatIcon },
    ],
  },
];

const WEEK = ["Mar 3", "Mar 4", "Mar 5", "Mar 6", "Mar 7", "Mar 8", "Mar 9"];
const WEEK_LONG = ["Mon, Mar 3", "Tue, Mar 4", "Wed, Mar 5", "Thu, Mar 6", "Fri, Mar 7", "Sat, Mar 8", "Sun, Mar 9"];

export const sampleChannels: TrendSeries[] = [
  { label: "Organic", color: "#4fb0fe", values: [4200, 4700, 3900, 4600, 5400, 5100, 5900] },
  { label: "Paid ads", color: "#ee3e9e", values: [3600, 3300, 4400, 4800, 4000, 4500, 4200] },
  { label: "Referral", color: "#a651f0", values: [1800, 2300, 2000, 1500, 2400, 2200, 2700] },
  { label: "Email", color: "#13b3a0", values: [1200, 1100, 1700, 2100, 1600, 1300, 1500] },
];

/** $96.4k – rounded once, then moved up a unit, so 999,960 reads $1M rather than $1000k */
const money = (n: number) => {
  if (!Number.isFinite(n)) return "$0";
  const k = +(n / 1e3).toFixed(1);
  if (n >= 1e6 || k >= 1e3) return `$${(n / 1e6).toLocaleString("en-US", { maximumFractionDigits: 1 })}M`;
  if (n >= 1e3 || (n >= 10 && Math.round(n) >= 1e3)) return `$${k}k`;
  return `$${+n.toFixed(+(n < 10))}`;
};

const weekPair = (now: number[], before: number[]): TrendSeries[] => [
  { label: "This week", color: "#4fb0fe", values: now },
  { label: "Last week", color: "#a6d7fe", values: before },
];
const SESSIONS = weekPair([1820, 2140, 1960, 2480, 2710, 2390, 2950], [1650, 1720, 1880, 1790, 2010, 1940, 2100]);
const ORDER_VALUE = weekPair([118, 124, 121, 132, 129, 137, 141], [112, 115, 119, 117, 121, 120, 124]);

export const sampleStats: AnalyticsStat[] = [
  { label: "Gross revenue", value: "$96,412", delta: "+12.5%", bars: [5, 7, 6, 8, 7, 9, 10] },
  { label: "Active customers", value: "2,847", delta: "+8.2%", bars: [6, 6, 7, 7, 8, 8, 9] },
  { label: "Conversion", value: "3.24%", delta: "+0.4%", bars: [7, 5, 6, 8, 6, 7, 8] },
  { label: "Refund rate", value: "1.8%", delta: "-0.3%", good: "down", bars: [9, 8, 8, 6, 7, 5, 4] },
];
export const sampleBreakdown: AnalyticsBreakdownRow[] = [
  { label: "Gross sales", value: "$104,210", spark: [3, 5, 4, 6, 5, 7, 8] },
  { label: "Discounts", value: "−$4,180", spark: [4, 3, 5, 4, 3, 4, 3], tone: "down" },
  { label: "Refunds", value: "−$1,734", spark: [5, 4, 4, 3, 3, 2, 2], tone: "down" },
  { label: "Shipping", value: "$2,940", spark: [2, 3, 3, 4, 3, 4, 5] },
  { label: "Taxes", value: "$8,316", spark: [4, 4, 4, 4, 4, 4, 4], tone: "flat" },
  { label: "Net revenue", value: "$96,412", spark: [3, 4, 4, 5, 6, 6, 8] },
];
export const sampleProducts: AnalyticsProduct[] = [
  { label: "Annual plan", value: "$38,400", share: 100 },
  { label: "Team seats", value: "$24,150", share: 63 },
  { label: "Monthly plan", value: "$18,920", share: 49 },
  { label: "Add-ons", value: "$9,640", share: 25 },
];

const dollars = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

/** The sample key figures, scaled to the period */
function scaledStat(label: string, factor: number) {
  if (label === "Gross revenue") return dollars(96412 * factor);
  if (label === "Active customers") return Math.round(2847 * Math.sqrt(factor)).toLocaleString("en-US");
  if (label === "Conversion") return `${(3.24 + (factor - 1) * 0.012).toFixed(2)}%`;
  if (label === "Refund rate") return `${(1.8 + (factor - 1) * 0.008).toFixed(1)}%`;
  return "";
}

/** A 40 × 14 sparkline for a breakdown row */
function Spark({ values, tone = "up" }: { values: number[]; tone?: "up" | "down" | "flat" }) {
  const finite = values.filter(Number.isFinite);
  const max = Math.max(...finite);
  const min = Math.min(...finite);
  const points =
    finite.length < 2
      ? finite.length
        ? "0,7 40,7"
        : ""
      : finite
          .map((v, i) => `${(i / (finite.length - 1)) * 40},${tone === "flat" ? 7 : 13 - ((v - min) / (max - min || 1)) * 12}`)
          .join(" ");
  return (
    <svg className="ui-as-rev__spark" data-tone={tone} viewBox="0 0 40 14" aria-hidden="true">
      <polyline points={points} />
    </svg>
  );
}

type Period = "7d" | "30d" | "90d";
const PERIODS: { value: Period; label: string }[] = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
];
const PERIOD: Record<Period, { labels: string[]; factor: number }> = {
  "7d": { labels: WEEK, factor: 1 },
  "30d": { labels: ["Feb 9", "Feb 14", "Feb 19", "Feb 24", "Mar 1", "Mar 5", "Mar 9"], factor: 4.3 },
  "90d": { labels: ["Dec 10", "Dec 25", "Jan 9", "Jan 24", "Feb 8", "Feb 23", "Mar 9"], factor: 12.9 },
};
const isPeriod = (value: string): value is Period => value in PERIOD;

/** Sample series scaled to the period, with a little wobble so longer periods don't look like copies */
const scaleSeries = (series: TrendSeries[], period: Period): TrendSeries[] =>
  series.map((s, si) => ({
    ...s,
    values: s.values.map((v, i) =>
      v === null ? null : Math.round(v * PERIOD[period].factor * (period === "7d" ? 1 : 1 + 0.09 * Math.sin(i * 1.7 + si))),
    ),
  }));

const SkelLine = ({ width, height = 10 }: { width: number; height?: number }) => (
  <span className="ui-as-rev__skel-line">
    <Skeleton width={width} height={height} />
  </span>
);
const STAT_SKELETONS = [104, 72, 80, 88];
const BREAKDOWN_SKELETONS = [88, 72, 64, 76, 56, 92];
const BREAKDOWN_VALUE_SKELETONS = [64, 52, 52, 48, 48, 64];

/** 16.4k – rounded once, then moved up a unit */
const compact = (n: number) => {
  const k = +(n / 1e3).toFixed(1);
  if (Math.abs(k) >= 1e3) return `${+(n / 1e6).toFixed(1)}M`;
  return Math.abs(Math.round(n)) >= 1e3 ? `${k}k` : `${Math.round(n)}`;
};

/** A Stat Card holding a line Trend Chart */
function ChartCard({
  title,
  value = 0,
  delta,
  format,
  labels = [],
  tooltipLabels,
  series = [],
  footer,
  tall,
  loading,
}: {
  title: string;
  value?: number;
  delta?: number;
  format?: (n: number) => string;
  labels?: string[];
  tooltipLabels?: string[];
  series?: TrendSeries[];
  footer?: ReactNode;
  tall?: boolean;
  loading?: boolean;
}) {
  return (
    <StatCard
      className={["ui-as-rev__chart", tall && "ui-as-rev__chart--tall"].filter(Boolean).join(" ")}
      label={title}
      value={value}
      format={format}
      change={loading ? 0 : delta === undefined || !Number.isFinite(delta) ? undefined : delta}
      changeFormat={format}
      footer={footer ?? (loading ? <SkelLine width={96} height={8} /> : undefined)}
      loading={loading}
      chart={
        loading ? (
          <span />
        ) : (
          <TrendChart variant="line" label={title} labels={labels} tooltipLabels={tooltipLabels} series={series} format={format} />
        )
      }
    />
  );
}

/** "+12.5%" → 12.5; text that holds no number shows no badge rather than NaN */
const parseDelta = (delta: string) => {
  const n = parseFloat(delta.replace(/[−–]/g, "-").replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : undefined;
};
const share = (n: number) => (Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0);

export function AnalyticsScreen({
  stats = sampleStats,
  breakdown = sampleBreakdown,
  products = sampleProducts,
  channels = sampleChannels,
  loading,
  empty,
  onConnect,
  ...shell
}: AnalyticsScreenProps) {
  const isEmpty = !!empty && !loading;
  const [period, setPeriod] = useState<Period>("7d");
  const [toast, showToast] = useToast();
  const factor = PERIOD[period].factor;
  const labels = PERIOD[period].labels;
  const tooltipLabels = period === "7d" ? WEEK_LONG : labels;
  const sampleData = channels === sampleChannels;
  const series = sampleData ? scaleSeries(channels, period) : channels;
  const total = series.reduce(
    (sum, s) => sum + s.values.reduce<number>((acc, v) => acc + (typeof v === "number" && Number.isFinite(v) ? v : 0), 0),
    0,
  );
  const scaled = (n: number) => dollars(n * factor);
  const compareFooter = period === "7d" ? "This week vs. last week" : "This period vs. the one before";

  return (
    <AppShell active="Revenue" nav={NAV} groups={GROUPS} {...shell}>
      <div className="ui-as-rev">
        <header className="ui-as-rev__head">
          <h1 className="ui-as-rev__path">
            <span>Analytics</span>
            <i>/</i>
            <b>Revenue</b>
          </h1>
          <div className="ui-as-rev__actions">
            <MenuSelect
              value={period}
              options={PERIODS}
              onChange={(value) => isPeriod(value) && setPeriod(value)}
              icon={Calendar03Icon}
              className="ui-as-rev__period"
            />
            <Button variant="secondary" size="sm" icon={<Icon icon={Download04Icon} size={14} />} onClick={() => showToast("Export started")}>
              Export
            </Button>
            <Button size="sm" onClick={() => showToast("Saved to Reports")}>
              Save as report
            </Button>
          </div>
        </header>
        <div key={period} className="ui-as-rev__content">
          {loading && (
            <div className="ui-as-rev__stats">
              {STAT_SKELETONS.map((_, i) => (
                <StatCard
                  key={i}
                  className="ui-as-rev__stat"
                  layout="inline"
                  label={stats[i]?.label ?? sampleStats[i].label}
                  value=""
                  change={0}
                  loading
                  chart={<span />}
                />
              ))}
            </div>
          )}
          {isEmpty && (
            <EmptyState
              icon={AnalyticsIcon}
              title="No revenue yet"
              text="Key figures, channels and top products show up here once your first orders come in."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Icon icon={Link01Icon} size={15} />}
                  onClick={() => (onConnect ? onConnect() : showToast("Store connected"))}
                >
                  Connect store
                </Button>
              }
            />
          )}
          {!loading && !isEmpty && stats.length > 0 && (
            <div className="ui-as-rev__stats">
              {stats.map((stat, i) => (
                <StatCard
                  key={stat.label}
                  className="ui-as-rev__stat ui-as-rise"
                  style={{ "--i": i } as CSSProperties}
                  layout="inline"
                  label={stat.label}
                  value={(stats === sampleStats && scaledStat(stat.label, factor)) || stat.value}
                  change={stat.delta ? parseDelta(stat.delta) : undefined}
                  lowerIsBetter={stat.good === "down"}
                  chart={
                    <TrendChart
                      variant="bar"
                      axis={false}
                      tooltip={false}
                      height={22}
                      label={`${stat.label} by day`}
                      labels={stat.bars.map((_, d) => WEEK[d] ?? `${d + 1}`)}
                      series={[{ label: stat.label, values: stat.bars, color: "var(--faint)" }]}
                    />
                  }
                />
              ))}
            </div>
          )}
          {!isEmpty && (
            <>
              <div className="ui-as-rev__row ui-as-rev__row--main">
                {loading ? (
                  <>
                    <ChartCard tall loading title="Revenue by channel" />
                    <div className="ui-as-rev__card ui-as-rev__breakdown">
                      <span className="ui-as-rev__cap">Revenue breakdown</span>
                      <Loading label="Loading revenue breakdown">
                        <ul>
                          {BREAKDOWN_SKELETONS.map((width, i) => (
                            <li key={i} data-skel="">
                              <Skeleton width={width} height={10} />
                              <Skeleton width={BREAKDOWN_VALUE_SKELETONS[i]} height={10} />
                              <Skeleton width={40} height={14} radius={4} />
                            </li>
                          ))}
                        </ul>
                      </Loading>
                    </div>
                  </>
                ) : (
                  <>
                    <ChartCard
                      tall
                      title="Revenue by channel"
                      value={sampleData ? 96400 * factor : total}
                      delta={sampleData ? Math.round(7900 * factor) : undefined}
                      format={money}
                      labels={labels}
                      tooltipLabels={tooltipLabels}
                      series={series}
                      footer={series.length ? `Top ${series.length} ${series.length === 1 ? "channel" : "channels"}` : undefined}
                    />
                    <div className="ui-as-rev__card ui-as-rev__breakdown">
                      <span className="ui-as-rev__cap">Revenue breakdown</span>
                      {breakdown.length === 0 && (
                        <EmptyState bare icon={Invoice01Icon} title="No revenue in this period" text="Sales, discounts and refunds add up here." />
                      )}
                      <ul>
                        {breakdown.map((row) => (
                          <li key={row.label}>
                            <span title={row.label}>{row.label}</span>
                            <b>
                              {breakdown === sampleBreakdown
                                ? (row.value.startsWith("−") ? "−" : "") + scaled(+row.value.replace(/[^\d]/g, ""))
                                : row.value}
                            </b>
                            <Spark values={row.spark} tone={row.tone} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  </>
                )}
              </div>
              <div className="ui-as-rev__row ui-as-rev__row--3">
                {loading ? (
                  <>
                    <div className="ui-as-rev__card ui-as-rev__products">
                      <span className="ui-as-rev__cap">Top products</span>
                      <Loading label="Loading top products" className="ui-as-rev__products">
                        {[100, 72, 54, 36].map((width, i) => (
                          <div key={i} className="ui-as-rev__product" data-skel="">
                            <span>
                              <SkelLine width={[92, 76, 100, 60][i]} />
                              <SkelLine width={56} />
                            </span>
                            <Skeleton width={`${width}%`} height={6} radius={3} />
                          </div>
                        ))}
                      </Loading>
                    </div>
                    <ChartCard loading title="Sessions over time" footer={compareFooter} />
                    <ChartCard loading title="Average order value" footer={compareFooter} />
                  </>
                ) : (
                  <>
                    <div className="ui-as-rev__card ui-as-rev__products">
                      <span className="ui-as-rev__cap">Top products</span>
                      {products.length === 0 && (
                        <EmptyState bare icon={ShoppingBag01Icon} title="No sales in this period" text="Your best-selling products show up here." />
                      )}
                      {products.map((product) => (
                        <div key={product.label} className="ui-as-rev__product">
                          <span>
                            <span className="ui-as-rev__product-name" title={product.label}>
                              {product.label}
                            </span>
                            <b>{products === sampleProducts ? scaled(+product.value.replace(/[^\d]/g, "")) : product.value}</b>
                          </span>
                          <i style={{ width: `${share(product.share)}%` }} />
                        </div>
                      ))}
                    </div>
                    <ChartCard
                      title="Sessions over time"
                      value={16400 * factor}
                      delta={Math.round(2340 * factor)}
                      format={compact}
                      labels={labels}
                      tooltipLabels={tooltipLabels}
                      series={scaleSeries(SESSIONS, period)}
                      footer={compareFooter}
                    />
                    <ChartCard
                      title="Average order value"
                      value={141}
                      delta={17}
                      format={(n) => `$${Math.round(n)}`}
                      labels={labels}
                      tooltipLabels={tooltipLabels}
                      series={ORDER_VALUE}
                      footer={compareFooter}
                    />
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
      {toast}
    </AppShell>
  );
}
