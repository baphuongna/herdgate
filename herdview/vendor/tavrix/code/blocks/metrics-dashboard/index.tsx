/* Adapted from Affect UI (blocks/metrics-dashboard-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import "./index.css";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { StatCard } from "./stat-card";
import { TrendChart } from "./trend-chart";

/*
 * Metrics Dashboard – a sales overview in one card row and one chart. The KPI cards pick the
 * metric the chart draws, the range picker swaps the period and every number eases to its new
 * value instead of jumping.
 */

export type MetricsRangeKey = "7d" | "30d" | "90d";
export type MetricsMetricKey = "revenue" | "orders" | "aov" | "refunds";

export type MetricsDatum = {
  /** The day the numbers belong to */
  date: Date;
  /** Revenue of that day */
  revenue: number;
  /** Orders of that day */
  orders: number;
  /** Refunded orders of that day */
  refunded: number;
};

export type MetricsShare = {
  /** Name of the product or channel */
  name: string;
  /** Share of the revenue, 0–1 */
  share: number;
};

export type MetricsDashboardProps = {
  /** Title in the bar on top */
  title?: string;
  /** Site or workspace shown under the title */
  site?: string;
  /** Period to start on – shown as Week, Month and Quarter */
  defaultRange?: MetricsRangeKey;
  /** Metric to start on */
  defaultMetric?: MetricsMetricKey;
  /** Called when Export is pressed; the button confirms locally either way */
  onExport?: (range: MetricsRangeKey, metric: MetricsMetricKey) => void;
  /** One entry per day, oldest first; 180 days give every range a previous period */
  data?: MetricsDatum[];
  /** Rows of Top products with their share of revenue */
  products?: MetricsShare[];
  /** Rows of Channels */
  channels?: MetricsShare[];
  /** ISO currency code for revenue, average order and the axis */
  currency?: string;
  className?: string;
};

const RANGES: { key: MetricsRangeKey; label: string; days: number }[] = [
  { key: "7d", label: "Week", days: 7 },
  { key: "30d", label: "Month", days: 30 },
  { key: "90d", label: "Quarter", days: 90 },
];

const METRICS: { key: MetricsMetricKey; label: string; kind: "money" | "count" | "rate"; zoom: boolean; goodWhen: "up" | "down" }[] = [
  { key: "revenue", label: "Revenue", kind: "money", zoom: false, goodWhen: "up" },
  { key: "orders", label: "Orders", kind: "count", zoom: false, goodWhen: "up" },
  { key: "aov", label: "Avg. order", kind: "money", zoom: true, goodWhen: "up" },
  { key: "refunds", label: "Refund rate", kind: "rate", zoom: true, goodWhen: "down" },
];

const DEFAULT_PRODUCTS: MetricsShare[] = [
  { name: "Linen overshirt", share: 0.22 },
  { name: "Everyday tote", share: 0.16 },
  { name: "Merino crew", share: 0.13 },
  { name: "Canvas sneaker", share: 0.09 },
  { name: "Wool beanie", share: 0.06 },
];

const DEFAULT_CHANNELS: MetricsShare[] = [
  { name: "Online store", share: 0.46 },
  { name: "Instagram", share: 0.21 },
  { name: "Marketplace", share: 0.14 },
  { name: "Wholesale", share: 0.11 },
  { name: "Pop-up", share: 0.05 },
];

const number = (value: number) => (Number.isFinite(value) ? value : 0);

const dayLabel = (date: Date) => date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
const longDayLabel = (date: Date) => date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

/** 180 days of shop data – enough for every range to have a period before it. */
function sampleData(): MetricsDatum[] {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647), (seed - 1) / 2147483646);
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  return Array.from({ length: 180 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (179 - index));
    const base = 92 + index * 0.32;
    const weekday = [1.22, 0.82, 0.86, 0.9, 0.96, 1.1, 1.3][date.getDay()];
    const orders = Math.round(base * weekday * (0.88 + random() * 0.24));
    const price = 61 + index * 0.03 + (random() - 0.5) * 8;
    return {
      date,
      revenue: Math.round(orders * price),
      orders,
      refunded: Math.round(orders * (0.026 - index * 3e-5 + (random() - 0.5) * 0.012)),
    };
  });
}

/** The metric of a set of days – revenue, orders, the average order or the refund rate. */
function total(rows: MetricsDatum[], metric: MetricsMetricKey): number {
  const revenue = rows.reduce((sum, row) => sum + number(row.revenue), 0);
  const orders = rows.reduce((sum, row) => sum + number(row.orders), 0);
  const refunded = rows.reduce((sum, row) => sum + number(row.refunded), 0);
  if (metric === "revenue") return revenue;
  if (metric === "orders") return orders;
  if (metric === "aov") return orders ? revenue / orders : 0;
  return orders ? (refunded / orders) * 100 : 0;
}

/** The days of the period as points – one point per day, one per week for a quarter. */
function points(rows: MetricsDatum[], days: number, metric: MetricsMetricKey) {
  const current = rows.slice(-days);
  const previous = rows.slice(-days * 2, -days);
  const step = days > 31 ? 7 : 1;
  const out: { label: string; tip: string; value: number; previous: number | null }[] = [];
  for (let index = 0; index < current.length; index += step) {
    const chunk = current.slice(index, index + step);
    const before = previous.slice(index, index + step);
    const date = chunk[0].date;
    out.push({
      label: dayLabel(date),
      tip: step > 1 ? `Week of ${dayLabel(date)}` : longDayLabel(date),
      value: total(chunk, metric),
      previous: before.length ? total(before, metric) : null,
    });
  }
  return out;
}

type Formatters = {
  money: Intl.NumberFormat;
  cents: Intl.NumberFormat;
  count: Intl.NumberFormat;
  tick: Intl.NumberFormat;
  moneyTick: Intl.NumberFormat;
  short: Intl.NumberFormat;
  moneyShort: Intl.NumberFormat;
};

const formatterCache = new Map<string, Formatters>();

function formatters(currency: string): Formatters {
  const cached = formatterCache.get(currency);
  if (cached) return cached;
  const money = (options: Intl.NumberFormatOptions) => {
    try {
      return new Intl.NumberFormat("en-US", { style: "currency", currency, ...options });
    } catch {
      return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", ...options });
    }
  };
  const value: Formatters = {
    money: money({ maximumFractionDigits: 0, minimumFractionDigits: 0 }),
    cents: money({ minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    count: new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }),
    tick: new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }),
    moneyTick: money({ notation: "compact", maximumFractionDigits: 1, minimumFractionDigits: 0 }),
    short: new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }),
    moneyShort: money({ notation: "compact", maximumFractionDigits: 2, minimumFractionDigits: 0 }),
  };
  formatterCache.set(currency, value);
  return value;
}

/** The full number of a metric – revenue in dollars, orders as a count, the refund rate in percent. */
function formatValue(metric: MetricsMetricKey, value: number, currency = "USD") {
  if (!Number.isFinite(value)) return "—";
  const f = formatters(currency);
  if (metric === "refunds") return `${value.toFixed(1)}%`;
  if (metric === "aov") return f.cents.format(value);
  if (metric === "revenue") return f.money.format(Math.round(value));
  return f.count.format(Math.round(value));
}

/** Big numbers get the short form on the card. */
const isCompact = (metric: MetricsMetricKey, value: number) => metric !== "refunds" && Math.abs(value) >= 1e6;

function formatCompact(metric: MetricsMetricKey, value: number, currency = "USD") {
  const f = formatters(currency);
  return metric === "orders" ? f.short.format(value) : f.moneyShort.format(value);
}

/** The shorter number for the axis. */
function formatAxis(metric: MetricsMetricKey, value: number, currency = "USD") {
  const f = formatters(currency);
  const rounded = Math.abs(value) < 10 ? Math.round(value * 10) / 10 : Math.round(value);
  if (metric === "refunds") return `${f.tick.format(rounded)}%`;
  if (metric === "revenue" || metric === "aov") return f.moneyTick.format(rounded);
  return f.tick.format(rounded);
}

const oneDigit = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Arrow keys move through a radio group, Home and End jump to the ends. */
function onRadioKeys<T extends string>(event: React.KeyboardEvent<HTMLElement>, keys: T[], current: T, pick: (key: T) => void) {
  const index = keys.indexOf(current);
  let next = -1;
  if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % keys.length;
  else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + keys.length) % keys.length;
  else if (event.key === "Home") next = 0;
  else if (event.key === "End") next = keys.length - 1;
  if (next < 0) return;
  event.preventDefault();
  pick(keys[next]);
  event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"], [role="tab"]')[next]?.focus();
}

/** A number that eases to its new value, unless the person asked for reduced motion. */
function useAnimatedNumber(value: number, duration = 600) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now();
    const startValue = from.current;
    let frame = 0;
    const tick = (now: number) => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        from.current = value;
        setShown(value);
        return;
      }
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) ** 3;
      const next = startValue + (value - startValue) * eased;
      from.current = next;
      setShown(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);
  return shown;
}

function MetricList({ title, rows, total: sum, currency, empty }: { title: string; rows: MetricsShare[]; total: number; currency: string; empty: string }) {
  const largest = Math.max(0, ...rows.map((row) => number(row.share)));
  return (
    <div className="ui-mdc__list">
      <div className="ui-mdc__list-head">
        <span>{title}</span>
        <span>Revenue</span>
      </div>
      {rows.length === 0 ? (
        <p className="ui-mdc__empty">{empty}</p>
      ) : (
        <ul>
          {rows.map((row) => (
            <MetricRow key={row.name} name={row.name} value={sum * number(row.share)} width={largest > 0 ? Math.min(100, Math.max(0, (number(row.share) / largest) * 100)) : 0} currency={currency} />
          ))}
        </ul>
      )}
    </div>
  );
}

function MetricRow({ name, value, width, currency }: { name: string; value: number; width: number; currency: string }) {
  const shown = useAnimatedNumber(value);
  return (
    <li className="ui-mdc__row">
      <span className="ui-mdc__row-bar" style={{ width: `${width}%` }} aria-hidden="true" />
      <span className="ui-mdc__row-name" title={name}>
        {name}
      </span>
      <span className="ui-mdc__row-value">{formatValue("revenue", shown, currency)}</span>
    </li>
  );
}

export function MetricsDashboard({
  title = "Sales",
  site = "Northwind Store",
  defaultRange = "30d",
  defaultMetric = "revenue",
  onExport,
  data,
  products = DEFAULT_PRODUCTS,
  channels = DEFAULT_CHANNELS,
  currency = "USD",
  className,
}: MetricsDashboardProps) {
  const uid = `ui-mdc${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const sample = useMemo(() => sampleData(), []);
  const rows = data ?? sample;
  const [range, setRange] = useState<MetricsRangeKey>(defaultRange);
  const [metric, setMetric] = useState<MetricsMetricKey>(defaultMetric);
  const [compare, setCompare] = useState(false);
  const [kind, setKind] = useState<"line" | "bars">("line");
  const [exported, setExported] = useState(false);

  const days = RANGES.find((entry) => entry.key === range)?.days ?? 30;
  const current = rows.slice(-days);
  const before = rows.slice(-days * 2, -days);
  const chartPoints = useMemo(() => points(rows, days, metric), [rows, days, metric]);
  const active = METRICS.find((entry) => entry.key === metric) ?? METRICS[0];
  const revenue = total(current, "revenue");
  const hasPrevious = before.length > 0 && before.length === current.length;
  const labels = useMemo(() => chartPoints.map((point) => point.label), [chartPoints]);
  const tips = useMemo(() => chartPoints.map((point) => point.tip), [chartPoints]);
  const series = useMemo(
    () => [
      ...(compare ? [{ label: "Previous period", values: chartPoints.map((point) => point.previous), previous: true }] : []),
      { label: active.label, values: chartPoints.map((point) => point.value), color: "var(--ui-mdc-accent)" },
    ],
    [chartPoints, compare, active.label],
  );
  const rangeIndex = RANGES.findIndex((entry) => entry.key === range);

  return (
    <div className={["ui-mdc", className].filter(Boolean).join(" ")}>
      <div className="ui-mdc__bar">
        <div className="ui-mdc__heading">
          <span className="ui-mdc__title" title={title}>
            {title}
          </span>
          <span className="ui-mdc__site" title={site ? `${site} · Last ${days} days` : undefined}>
            {site ? `${site} · ` : ""}Last {days} days
          </span>
        </div>
        <div className="ui-mdc__actions">
          <div className="ui-mdc__range" role="radiogroup" aria-label="Period" onKeyDown={(event) => onRadioKeys(event, RANGES.map((entry) => entry.key), range, setRange)}>
            <span className="ui-mdc__range-thumb" aria-hidden="true" style={{ transform: `translateX(${rangeIndex * 100}%)` }} />
            {RANGES.map((entry) => (
              <button
                key={entry.key}
                type="button"
                role="radio"
                aria-checked={range === entry.key}
                tabIndex={range === entry.key ? 0 : -1}
                onClick={() => setRange(entry.key)}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="ui-mdc__export"
            onClick={() => {
              onExport?.(range, metric);
              setExported(true);
              window.setTimeout(() => setExported(false), 1600);
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              {exported ? (
                <path d="M5 13.5 9.5 18 19 6.5" />
              ) : (
                <path d="M12 14.5V3.5m0 11c-.7 0-2.03-1.94-2.5-2.5M12 14.5c.7 0 2.03-1.94 2.5-2.5M20.5 16.5c0 2.48-.52 3-3 3h-11c-2.48 0-3-.52-3-3" />
              )}
            </svg>
            <span aria-live="polite">{exported ? "Exported" : "Export"}</span>
          </button>
        </div>
      </div>

      <div className="ui-mdc__kpis" role="tablist" aria-label="Metric" onKeyDown={(event) => onRadioKeys(event, METRICS.map((entry) => entry.key), metric, setMetric)}>
        {METRICS.map((entry) => {
          const value = total(current, entry.key);
          const previous = hasPrevious ? total(before, entry.key) : null;
          const isRate = entry.kind === "rate";
          const change = previous === null || (!isRate && previous === 0) ? undefined : isRate ? value - previous : ((value - previous) / previous) * 100;
          const compact = isCompact(entry.key, value);
          const picked = metric === entry.key;
          return (
            <StatCard
              key={entry.key}
              label={entry.label}
              value={value}
              format={(amount) => (compact ? formatCompact(entry.key, amount, currency) : formatValue(entry.key, amount, currency))}
              change={change}
              changeFormat={isRate ? (amount) => `${oneDigit.format(amount)} pts` : undefined}
              lowerIsBetter={entry.goodWhen === "down"}
              selected={picked}
              onClick={() => setMetric(entry.key)}
              hitProps={{
                role: "tab",
                id: `${uid}-tab-${entry.key}`,
                "aria-selected": picked,
                "aria-controls": `${uid}-chart`,
                tabIndex: picked ? 0 : -1,
              }}
            />
          );
        })}
      </div>

      <div className="ui-mdc__card">
        <div className="ui-mdc__chart" id={`${uid}-chart`} role="tabpanel" aria-labelledby={`${uid}-tab-${metric}`}>
          <div className="ui-mdc__chart-head">
            <span className="ui-mdc__legend">
              <i aria-hidden="true" />
              {active.label}
            </span>
            <div className="ui-mdc__chart-tools">
              <div className="ui-mdc__kind" role="radiogroup" aria-label="Chart type" onKeyDown={(event) => onRadioKeys(event, ["line", "bars"], kind, setKind)}>
                <span className="ui-mdc__kind-thumb" aria-hidden="true" style={{ transform: kind === "bars" ? "translateX(100%)" : undefined }} />
                <button type="button" role="radio" aria-checked={kind === "line"} tabIndex={kind === "line" ? 0 : -1} aria-label="Line chart" onClick={() => setKind("line")}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M3.5 16.5 9 11l4 3.5 7.5-8" />
                    <circle cx="9" cy="11" r="1.6" />
                    <circle cx="13" cy="14.5" r="1.6" />
                  </svg>
                </button>
                <button type="button" role="radio" aria-checked={kind === "bars"} tabIndex={kind === "bars" ? 0 : -1} aria-label="Bar chart" onClick={() => setKind("bars")}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5.5 19.5v-6M10 19.5V8M14.5 19.5v-9M19 19.5V5" />
                  </svg>
                </button>
              </div>
              <label className="ui-mdc__compare">
                <input type="checkbox" role="switch" checked={compare} onChange={(event) => setCompare(event.target.checked)} />
                <span className="ui-mdc__switch" aria-hidden="true" />
                Compare to previous period
              </label>
            </div>
          </div>
          <TrendChart
            className="ui-mdc__trend"
            variant={kind === "bars" ? "bar" : "area"}
            labels={labels}
            tooltipLabels={tips}
            series={series}
            format={(value) => formatValue(metric, value, currency)}
            axisFormat={(value) => formatAxis(metric, value, currency)}
            zero={!active.zoom}
            label={`${active.label} over the last ${days} days`}
            emptyText="No data for this period"
          />
        </div>
      </div>

      <div className="ui-mdc__lists">
        <MetricList title="Top products" rows={products} total={revenue} currency={currency} empty="No products yet" />
        <MetricList title="Channels" rows={channels} total={revenue} currency={currency} empty="No channels yet" />
      </div>
    </div>
  );
}

export default MetricsDashboard;
