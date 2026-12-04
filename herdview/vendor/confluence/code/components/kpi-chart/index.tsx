/* Adapted from Affect UI (components/kpi-chart-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import "./index.css";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";

/*
 * KPI Chart – a headline number with a few lines underneath and a tooltip that follows the pointer.
 * Lines draw in on mount, the guide and the dots glide between points, and the chart is one focusable
 * stop that can be read with the arrow keys.
 */

export type KpiSeries = {
  /** Name of the line */
  label: string;
  /** One value per label */
  values: number[];
  /** Line color; a palette color is used when left out */
  color?: string;
};

export type KpiChartProps = {
  /** Label above the number */
  title?: string;
  /** Headline value, already formatted */
  value?: string;
  /** Change against the previous period – green when positive, red when negative */
  delta?: number;
  /** Formats axis, tooltip and delta values */
  format?: (n: number) => string;
  /** One label per point; first, middle and last are shown on the axis */
  labels?: string[];
  /** Longer labels for the tooltip header, falls back to labels */
  tooltipLabels?: string[];
  /** Lines with a label, a color and one value per label */
  series?: KpiSeries[];
  /** Line under the chart */
  footer?: string;
  /** Point that stays highlighted while nobody hovers */
  defaultIndex?: number;
  /** Quiet text in the plot when there are no values, or only zeros */
  emptyText?: string;
  className?: string;
};

const PALETTE = ["#4fb0fe", "#ee3e9e", "#a651f0", "#13b3a0", "#a3a3a3", "#e8b000"];

/** Money-style compact numbers: $600, $6k, $7.9k. */
const compact = (n: number) =>
  Math.abs(n) < 1000
    ? `$${Number.isInteger(n) ? n : Number(n.toFixed(1))}`
    : `$${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;

const DEFAULT_LABELS = ["Mar 3", "Mar 4", "Mar 5", "Mar 6", "Mar 7", "Mar 8", "Mar 9"];
const DEFAULT_TOOLTIP_LABELS = [
  "Mon, Mar 3",
  "Tue, Mar 4",
  "Wed, Mar 5",
  "Thu, Mar 6",
  "Fri, Mar 7",
  "Sat, Mar 8",
  "Sun, Mar 9",
];
const DEFAULT_SERIES: KpiSeries[] = [
  { label: "Organic", color: "#4fb0fe", values: [4200, 4700, 3900, 4600, 5400, 5100, 5900] },
  { label: "Paid ads", color: "#ee3e9e", values: [3600, 3300, 4400, 4800, 4000, 4500, 4200] },
  { label: "Referral", color: "#a651f0", values: [1800, 2300, 2000, 1500, 2400, 2200, 2700] },
  { label: "Email", color: "#13b3a0", values: [1200, 1100, 1700, 2100, 1600, 1300, 1500] },
  { label: "Direct", color: "#a3a3a3", values: [600, 900, 700, 800, 1000, 1400, 1100] },
];

export function KpiChart({
  title = "Revenue",
  value = "$96.4k",
  delta = 7900,
  format = compact,
  labels = DEFAULT_LABELS,
  tooltipLabels,
  series = DEFAULT_SERIES,
  footer = "Top 5 channels",
  defaultIndex = 0,
  emptyText = "No data yet",
  className,
}: KpiChartProps) {
  const [hover, setHover] = useState<number | null>(null);
  const [focus, setFocus] = useState<number | null>(null);
  const [closed, setClosed] = useState(false);
  const [plotWidth, setPlotWidth] = useState(0);
  const plot = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = plot.current;
    if (!element) return;
    const measure = () => setPlotWidth(element.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const lines = useMemo(
    () => (Array.isArray(series) ? series.filter((s) => s && Array.isArray(s.values)) : []),
    [series],
  );
  const count = Math.max(0, ...lines.map((s) => s.values.length));
  const hasData = count > 1 && lines.some((s) => s.values.some((v) => Number.isFinite(v) && v !== 0));
  const max = hasData ? Math.max(...lines.flatMap((s) => s.values.filter((v) => Number.isFinite(v)))) : 0;
  const top = niceTop(max);
  const heads = Array.isArray(tooltipLabels) && tooltipLabels.length === count ? tooltipLabels : DEFAULT_TOOLTIP_LABELS.length === count ? DEFAULT_TOOLTIP_LABELS : labels;

  const x = (i: number) => (count <= 1 ? 50 : (i / (count - 1)) * 100);
  const y = (v: number) => {
    const value = Number.isFinite(v) ? Math.min(Math.max(v, 0), top) : 0;
    return ((top - value) / top) * 100;
  };

  const resting = typeof defaultIndex === "number" && count > 0 ? Math.min(Math.max(defaultIndex, 0), count - 1) : null;
  const active = closed ? null : focus ?? hover ?? resting;
  const xPct = active !== null ? x(active) : 0;
  const side = xPct > 50 ? "left" : "right";
  const width = plotWidth || 400;
  const px = (xPct / 100) * width;
  const nudge = side === "right" ? Math.min(0, width - px - 14 - 160) : Math.max(0, 14 + 160 - px);

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!hasData) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = (event.clientX - rect.left) / rect.width;
    const index = Math.round(Math.min(Math.max(ratio, 0), 1) * (count - 1));
    setClosed(false);
    setHover(Math.min(Math.max(index, 0), count - 1));
  };

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!hasData) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const step = event.key === "ArrowRight" ? 1 : -1;
      setClosed(false);
      setFocus((i) => Math.min(Math.max((i ?? active ?? (step > 0 ? -1 : count)) + step, 0), count - 1));
    } else if (event.key === "Home") {
      event.preventDefault();
      setClosed(false);
      setFocus(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setClosed(false);
      setFocus(count - 1);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setClosed(true);
      setFocus(null);
      setHover(null);
    }
  };

  const axisIndexes = [...new Set([0, Math.floor((count - 1) / 2), count - 1])].filter((i) => i >= 0);

  return (
    <section className={["ui-kpic", className].filter(Boolean).join(" ")}>
      <div className="ui-kpic__body">
        <h3 className="ui-kpic__title" title={title} dir="auto">
          {title}
        </h3>
        <p className="ui-kpic__value">
          <span className="ui-kpic__amount">{value}</span>
          {typeof delta === "number" && Number.isFinite(delta) && (
            <span className="ui-kpic__delta" data-trend={delta >= 0 ? "up" : "down"}>
              {delta >= 0 ? "+" : "−"}
              {format(Math.abs(delta))}
            </span>
          )}
        </p>
        <div className="ui-kpic__chart">
          <div className="ui-kpic__yaxis" aria-hidden="true">
            <span>{format(top)}</span>
            <span>{format(top / 2)}</span>
            <span>{format(0)}</span>
          </div>
          <div
            className="ui-kpic__plot"
            ref={plot}
            role="group"
            tabIndex={0}
            aria-label={`${title} chart – use the arrow keys to read the values per day`}
            data-empty={hasData ? undefined : ""}
            onPointerMove={move}
            onPointerLeave={() => setHover(null)}
            onBlur={() => setFocus(null)}
            onKeyDown={onKey}
          >
            <span className="ui-kpic__grid" style={{ top: "0%" }} />
            <span className="ui-kpic__grid" style={{ top: "50%" }} />
            <span className="ui-kpic__grid" style={{ top: "100%" }} />
            {hasData && (
              <>
                <svg className="ui-kpic__lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  {lines.map((line, i) => {
                    const color = line.color ?? PALETTE[i % PALETTE.length];
                    const path = line.values
                      .map((v, j) => `${j === 0 ? "M" : "L"}${x(j)},${y(v)}`)
                      .join("");
                    return <path key={`${line.label}-${i}`} d={path} stroke={color} vectorEffect="non-scaling-stroke" />;
                  })}
                </svg>
                <div className="ui-kpic__marker" data-open={active !== null ? "" : undefined} aria-hidden="true">
                  <span className="ui-kpic__guide" style={{ left: `${xPct}%` }} />
                  {active !== null &&
                    lines.map((line, i) => (
                      <span
                        key={`${line.label}-${i}`}
                        className="ui-kpic__dot"
                        style={{ left: `${xPct}%`, top: `${y(line.values[active] ?? 0)}%`, background: line.color ?? PALETTE[i % PALETTE.length] }}
                      />
                    ))}
                </div>
                <div
                  className="ui-kpic__tooltip"
                  data-open={active !== null ? "" : undefined}
                  data-side={side}
                  role="status"
                  aria-live="polite"
                  style={{ left: `${xPct}%`, "--ui-kpic-nudge": `${nudge}px` } as CSSProperties}
                >
                  {active !== null && (
                    <>
                      <p className="ui-kpic__date">{heads[active] ?? labels[active] ?? ""}</p>
                      <ul>
                        {lines.map((line, i) => (
                          <li key={`${line.label}-${i}`}>
                            <span className="ui-kpic__swatch" style={{ background: line.color ?? PALETTE[i % PALETTE.length] }} />
                            <span className="ui-kpic__label" dir="auto">
                              {line.label}
                            </span>
                            <span className="ui-kpic__num">{format(line.values[active] ?? 0)}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              </>
            )}
            {!hasData && <p className="ui-kpic__empty">{emptyText}</p>}
          </div>
          <div className="ui-kpic__xaxis" aria-hidden="true">
            {axisIndexes.map((i, k) => (
              <span
                key={i}
                data-edge={k === 0 ? "start" : k === axisIndexes.length - 1 ? "end" : undefined}
                style={{ left: `${x(i)}%` }}
              >
                {labels[i] ?? heads[i] ?? ""}
              </span>
            ))}
          </div>
        </div>
      </div>
      {footer && (
        <p className="ui-kpic__footer" dir="auto">
          {footer}
        </p>
      )}
    </section>
  );
}

/** Round an axis maximum up to a friendly half-step so 5900 becomes 6000. */
function niceTop(n: number) {
  if (!Number.isFinite(n) || n <= 0) return 1;
  const magnitude = Math.pow(10, Math.floor(Math.log10(n)));
  const step = magnitude / 2;
  return Math.ceil(n / step) * step;
}
