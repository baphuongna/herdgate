/* Adapted from Affect UI (components/trend-chart-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import "./trend-chart.css";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";

export type TrendSeries = {
  label: string;
  values: (number | null)[];
  color?: string;
  previous?: boolean;
};

export type TrendChartProps = {
  labels?: string[];
  tooltipLabels?: string[];
  series?: TrendSeries[];
  variant?: "line" | "area" | "bar" | "sparkline";
  format?: (n: number) => string;
  axisFormat?: (n: number) => string;
  height?: number;
  axis?: boolean | "x";
  tooltip?: boolean;
  zero?: boolean;
  index?: number | null;
  onIndexChange?: (index: number | null) => void;
  defaultIndex?: number;
  label?: string;
  emptyText?: string;
  fill?: { opacity?: number; fade?: number };
  className?: string;
};

const PALETTE = [
  "var(--aui-blue, #0190fe)",
  "var(--aui-purple, #a651f0)",
  "var(--aui-teal, #13b3a0)",
  "var(--aui-amber, #e8b000)",
  "var(--aui-pink, #ee3e9e)",
  "var(--aui-green, #5fc88a)",
];

const isNum = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const reduced = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const easeOut = (t: number) => 1 - (1 - t) ** 4;
const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi);

const compact = (n: number) => {
  const t = Math.abs(n);
  if (t >= 1e12) return `${+(n / 1e12).toFixed(t >= 1e13 ? 0 : 1)}T`;
  if (t >= 1e9) return `${+(n / 1e9).toFixed(t >= 1e10 ? 0 : 1)}B`;
  if (t >= 1e6) return `${+(n / 1e6).toFixed(t >= 1e7 ? 0 : 1)}M`;
  if (t >= 1e3) return `${+(n / 1e3).toFixed(t >= 1e4 ? 0 : 1)}k`;
  if (t > 0 && t < 1) return `${+n.toPrecision(2)}`;
  return `${Math.round(n)}`;
};

const formatValue = (format: (n: number) => string, n: number) => {
  try {
    const out = format(n);
    return out == null || out === "" ? compact(n) : String(out);
  } catch {
    return compact(n);
  }
};

function niceMax(n: number) {
  if (!isNum(n) || n <= 0) return 1;
  const half = n / 2;
  const power = 10 ** Math.floor(Math.log10(half));
  return ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((step) => step * power >= half) ?? 10) * power * 2;
}

function niceRange(low: number, high: number): [number, number] {
  let span = high - low || Math.abs(high) || 1;
  let from = low - span * 0.2;
  const to = high + span * 0.2;
  if (low >= 0 && from < 0) from = 0;
  const half = (to - from) / 2;
  const power = 10 ** Math.floor(Math.log10(half));
  for (const step of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 15, 20]) {
    const size = step * power;
    const start = Math.floor(from / size) * size;
    if (start + 2 * size >= to) return [start, start + 2 * size];
  }
  return [from, to];
}

type Frame = { ys: (number | null)[][]; zero: number };

function useAnimated(target: Frame, key: string, duration = 640): Frame {
  const previous = useRef<Frame | null>(null);
  const current = useRef<Frame | null>(null);
  const lastKey = useRef<string | null>(null);
  const [anim, setAnim] = useState<{ key: string; t: number }>({ key, t: 1 });

  if (lastKey.current !== key) {
    current.current = lastKey.current === null ? null : previous.current;
    lastKey.current = key;
  }

  useEffect(() => {
    if (!current.current || reduced()) {
      setAnim({ key, t: 1 });
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setAnim({ key, t: easeOut(t) });
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [key, duration]);

  const t = anim.key === key ? anim.t : +(current.current ? 0 : 1);
  const from = current.current;
  const frame: Frame =
    t >= 1 || !from
      ? target
      : {
          zero: from.zero + (target.zero - from.zero) * t,
          ys: target.ys.map((line, lineIndex) =>
            line.map((value, pointIndex) => {
              if (value === null) return null;
              const oldLine = from.ys[lineIndex];
              const oldIndex = oldLine && oldLine.length > 1 && line.length > 1
                ? Math.round((pointIndex / (line.length - 1)) * (oldLine.length - 1))
                : 0;
              const base = oldLine?.[oldIndex] ?? from.zero;
              return base + (value - base) * t;
            }),
          ),
        };
  previous.current = frame;
  return frame;
}

export function TrendChart({
  labels = [],
  tooltipLabels,
  series = [],
  variant = "line",
  format = compact,
  axisFormat,
  height,
  axis,
  tooltip = true,
  zero = true,
  index,
  onIndexChange,
  defaultIndex,
  label = "Chart",
  emptyText = "No data yet",
  fill,
  className,
}: TrendChartProps) {
  const uid = useId().replace(/:/g, "");
  const spark = variant === "sparkline";
  const bar = variant === "bar";
  const showY = axis === undefined ? !spark : axis === true;
  const showX = axis === undefined ? !spark : axis === true || axis === "x";
  const corner = spark || (!showY && !showX);
  const count = labels.length;
  const valueFormat = (n: number) => formatValue(format, n);
  const axisValue = (n: number) => formatValue(axisFormat ?? format, n);

  const grid = useMemo(
    () => series.map((line) => Array.from({ length: count }, (_, i) => (isNum(line.values?.[i]) ? line.values[i] : null))),
    [series, count],
  );
  const colors = useMemo(() => {
    let next = 0;
    return series.map((line) => line.color || (line.previous ? "var(--ui-trc-soft)" : PALETTE[next++ % PALETTE.length]));
  }, [series]);

  const all = grid.flat().filter(isNum);
  const empty = all.length === 0 || (!spark && all.every((n) => n === 0));
  const max = Math.max(0, ...all);
  const min = Math.min(0, ...all);
  const symmetric = max > 0 && min < 0 ? Math.max(niceMax(max), niceMax(-min)) : 0;
  const lowValue = all.length ? Math.min(...all) : 0;
  const highValue = all.length ? Math.max(...all) : 1;
  const range = !zero && !bar && !spark && all.length > 0 ? niceRange(lowValue, highValue) : null;
  const high = range ? range[1] : symmetric || (max > 0 || min === 0 ? niceMax(max) : 0);
  const low = range ? range[0] : symmetric ? -symmetric : min < 0 ? -niceMax(-min) : 0;

  const y = (n: number) => (spark ? (max === min ? 50 : 10 + ((max - n) / (max - min)) * 80) : ((high - n) / (high - low)) * 100);
  const x = (i: number) => (bar ? ((i + 0.5) / Math.max(1, count)) * 100 : count > 1 ? (i / (count - 1)) * 100 : 50);

  const frame = useAnimated(
    { ys: grid.map((line) => line.map((n) => (n === null ? null : y(n)))), zero: spark ? 100 : clamp(y(0), 0, 100) },
    JSON.stringify([variant, count, grid, high, low]),
  );

  const clampIndex = (n: number | null | undefined) =>
    n == null || !isNum(n) || count === 0 ? null : Math.min(count - 1, Math.max(0, Math.round(n)));

  const [own, setOwn] = useState<number | null>(null);
  const controlled = index !== undefined;
  const choose = (next: number | null) => {
    if (!controlled) setOwn(next);
    if (next !== (controlled ? clampIndex(index) : own)) onIndexChange?.(next);
  };
  const active = clampIndex(controlled ? index : own ?? clampIndex(defaultIndex));
  const [shown, setShown] = useState(active ?? 0);
  if (active !== null && active !== shown) setShown(active);
  const point = Math.min(shown, Math.max(0, count - 1));

  const fromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = clamp((event.clientX - rect.left) / (rect.width || 1), 0, 1);
    return clampIndex(bar ? Math.min(count - 1, Math.floor(ratio * count)) : ratio * (count - 1));
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (count === 0 || empty) return;
    choose(fromPointer(event));
  };
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (count === 0 || empty) return;
    const current = active ?? (event.key === "ArrowLeft" ? count : -1);
    if (event.key === "ArrowRight") choose(Math.min(count - 1, current + 1));
    else if (event.key === "ArrowLeft") choose(Math.max(0, current - 1));
    else if (event.key === "Home") choose(0);
    else if (event.key === "End") choose(count - 1);
    else if (event.key === "Escape") choose(null);
    else return;
    event.preventDefault();
  };

  const paths = frame.ys.map((line) => {
    const runs: [number, number][][] = [];
    line.forEach((value, i) => {
      if (value !== null && ((i === 0 || line[i - 1] === null) || runs.length === 0)) runs.push([]);
      if (value !== null) runs[runs.length - 1].push([x(i), value]);
    });
    const pathOf = (run: [number, number][]) => run.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(2)},${py.toFixed(2)}`).join("");
    return {
      line: runs.map(pathOf).join(""),
      area: runs
        .filter((run) => run.length > 1)
        .map((run) => `${pathOf(run)}L${run[run.length - 1][0].toFixed(2)},${frame.zero.toFixed(2)}L${run[0][0].toFixed(2)},${frame.zero.toFixed(2)}Z`)
        .join(""),
      lone: runs.filter((run) => run.length === 1).map((run) => run[0]),
    };
  });

  const slot = 100 / Math.max(1, count);
  const barGap = `min(${(slot * (count > 24 ? 0.72 : count > 12 ? 0.62 : 0.5)) / Math.max(1, series.length)}%, 28px)`;
  const legend = series
    .map((line, i) => ({ label: line.label, previous: !!line.previous, color: colors[i], key: i, value: grid[i][point] ?? null }))
    .sort((a, b) => Number(a.previous) - Number(b.previous) || (b.value ?? -Infinity) - (a.value ?? -Infinity));
  const leading = legend.find((item) => !item.previous && item.value !== null) ?? legend.find((item) => item.value !== null);
  const right = x(point) > 50;

  const root = useRef<HTMLDivElement>(null);
  const plot = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const [nudge, setNudge] = useState(0);

  useLayoutEffect(() => {
    if (!root.current || !plot.current || !tip.current) return;
    const outer = root.current.getBoundingClientRect();
    const inner = plot.current.getBoundingClientRect();
    const width = tip.current.offsetWidth;
    const center = inner.left + (x(point) / 100) * inner.width;
    const distance = corner ? 8 : 14;
    const wanted = right ? center - distance - width : center + distance;
    const left = outer.left + (corner ? 0 : 4);
    const limit = outer.right - (corner ? 0 : 4) - width;
    const shift = Math.round(wanted < left ? left - wanted : wanted > limit ? Math.max(left, limit) - wanted : 0);
    if (shift !== nudge) setNudge(shift);
  });

  const ticks = [0, Math.round(count / 2 - 0.5), count - 1].filter((i, index, list) => i >= 0 && list.indexOf(i) === index);
  const heading = (tooltipLabels ?? labels)[point] ?? labels[point] ?? "";
  const open = active !== null || undefined;
  const style: CSSProperties | undefined = height ? { "--ui-trc-h": `${Math.max(16, height)}px` } as CSSProperties : undefined;

  return (
    <div className={["ui-trc", className].filter(Boolean).join(" ")} data-variant={variant} data-axis={showY ? "both" : showX ? "x" : undefined} style={style} ref={root}>
      {showY && (
        <div className="ui-trc__yaxis" aria-hidden="true">
          {!empty && (
            <>
              <span>{axisValue(high)}</span>
              <span>{axisValue((high + low) / 2)}</span>
              <span>{axisValue(low)}</span>
            </>
          )}
        </div>
      )}
      <div
        className="ui-trc__plot"
        tabIndex={empty ? undefined : 0}
        role="group"
        aria-label={empty ? `${label} – ${emptyText}` : `${label} – use the arrow keys to read the values`}
        data-empty={empty || undefined}
        ref={plot}
        onPointerMove={move}
        onPointerDown={move}
        onPointerLeave={(event) => { if (event.pointerType === "mouse") choose(null); }}
        onBlur={() => choose(null)}
        onKeyDown={onKey}
      >
        {!spark && (showX || showY) && (
          <>
            <span className="ui-trc__grid" style={{ top: "0%" }} />
            <span className="ui-trc__grid" style={{ top: "50%" }} />
            <span className="ui-trc__grid" style={{ top: "100%" }} />
          </>
        )}
        {!spark && low < 0 && high > 0 && <span className="ui-trc__grid" data-zero="" style={{ top: `${frame.zero}%` }} />}
        {empty && <p className="ui-trc__empty" title={emptyText}>{emptyText}</p>}

        {bar ? (
          <div className="ui-trc__bars" aria-hidden="true">
            {frame.ys.map((line, lineIndex) =>
              line.map((value, pointIndex) =>
                value === null ? null : (
                  <span
                    key={`${lineIndex}-${pointIndex}`}
                    className="ui-trc__bar"
                    data-previous={series[lineIndex].previous || undefined}
                    data-neg={value > frame.zero || undefined}
                    data-dim={active !== null && active !== pointIndex || undefined}
                    style={{
                      left: `calc(${(pointIndex + 0.5) * slot}% + ${lineIndex - series.length / 2} * ${barGap} + 1px)`,
                      width: `calc(${barGap} - 2px)`,
                      top: `${Math.min(value, frame.zero)}%`,
                      height: `${Math.abs(frame.zero - value)}%`,
                      background: colors[lineIndex],
                      animationDelay: `${Math.min(pointIndex, 30) * 18}ms`,
                    }}
                  />
                ),
              ),
            )}
          </div>
        ) : (
          <svg className="ui-trc__lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {(variant === "area" || spark) && (
              <defs>
                {series.map((line, i) => (
                  <linearGradient key={i} id={`${uid}-f${i}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={colors[i]} stopOpacity={fill?.opacity ?? (spark ? 0.16 : 0.2)} />
                    <stop offset={clamp(fill?.fade ?? 1, 0.05, 1)} stopColor={colors[i]} stopOpacity="0" />
                  </linearGradient>
                ))}
              </defs>
            )}
            {(variant === "area" || spark) &&
              series.map((line, i) =>
                line.previous ? null : <path key={`a${i}`} className="ui-trc__fill" d={paths[i].area} fill={`url(#${uid}-f${i})`} />,
              )}
            {series.map((line, i) => (
              <path key={i} className="ui-trc__line" data-previous={line.previous || undefined} d={paths[i].line} stroke={colors[i]} vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
        )}

        {!bar && paths.flatMap((path, lineIndex) =>
          path.lone.map(([px, py]) => (
            <span key={`p${lineIndex}-${px}`} className="ui-trc__point" style={{ left: `${px}%`, top: `${py}%`, background: colors[lineIndex] }} aria-hidden="true" />
          )),
        )}

        {!bar && (
          <div className="ui-trc__marker" data-open={open} aria-hidden="true">
            {!spark && <span className="ui-trc__guide" style={{ left: `${x(point)}%` }} />}
            {series.map((line, i) =>
              frame.ys[i][point] == null ? null : (
                <span
                  key={i}
                  className="ui-trc__dot"
                  data-previous={line.previous || undefined}
                  style={{ left: `${x(point)}%`, top: `${frame.ys[i][point]}%`, background: colors[i] }}
                />
              ),
            )}
          </div>
        )}

        {tooltip ? (
          corner ? (
            <div
              className="ui-trc__tag"
              data-open={open}
              data-side={right ? "left" : "right"}
              ref={tip}
              style={{ left: `${x(point)}%`, top: `${leading && frame.ys[leading.key][point] != null ? frame.ys[leading.key][point] : 50}%`, "--ui-trc-nudge": `${nudge}px` } as CSSProperties}
              role="status"
              aria-live="polite"
            >
              {leading && leading.value !== null && <b>{valueFormat(leading.value)}</b>}
              <span dir="auto">{heading}</span>
            </div>
          ) : (
            <div
              className="ui-trc__tooltip"
              data-open={open}
              data-side={right ? "left" : "right"}
              ref={tip}
              style={{ left: `${x(point)}%`, "--ui-trc-nudge": `${nudge}px` } as CSSProperties}
              role="status"
              aria-live="polite"
            >
              <p className="ui-trc__date" dir="auto">{heading}</p>
              <ul>
                {legend.map((item) => (
                  <li key={item.key}>
                    <span className="ui-trc__swatch" data-previous={item.previous || undefined} style={{ "--ui-trc-c": item.color } as CSSProperties} />
                    <span className="ui-trc__label" dir="auto">{item.label}</span>
                    <span className="ui-trc__num">{item.value === null ? "—" : valueFormat(item.value)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )
        ) : null}
      </div>
      {showX && (
        <div className="ui-trc__xaxis" aria-hidden="true">
          {ticks.map((i) => (
            <span
              key={i}
              style={{ left: `${x(i)}%` }}
              data-edge={!bar && count > 1 ? (i === 0 ? "start" : i === count - 1 ? "end" : undefined) : undefined}
              data-mid={i !== 0 && i !== count - 1 || undefined}
            >
              {labels[i]}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
