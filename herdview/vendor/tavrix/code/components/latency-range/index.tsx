/* Adapted from Affect UI (components/latency-range-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import "./index.css";

import { useId, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";

export type LatencyPoint = {
  /** Unique label, e.g. "14" for 14:00 */
  label: string;
  /** Typical time in ms */
  p50: number;
  /** Slow tail in ms */
  p95: number;
  /** Runs behind the hour, optional */
  runs?: number;
};

export type LatencyRangeProps = {
  /** Oldest first – the last one is now */
  points: LatencyPoint[];
  /** The p95 to stay under, in ms */
  target?: number;
  /** Heading on the frame */
  title?: string;
  /** A small mark before the title – defaults to a pulse */
  icon?: ReactNode;
  /** Button label */
  actionLabel?: string;
  /** Shows the button when given */
  onAction?: () => void;
  /** Formats every time */
  formatMs?: (ms: number) => string;
  className?: string;
};

const valid = (value: number) => Number.isFinite(value) && value >= 0;

const defaultFormat = (ms: number) =>
  valid(ms)
    ? ms < 1000
      ? `${Math.round(ms)}ms`
      : ms < 60000
        ? `${(ms / 1000).toFixed(+(ms < 10000))}s`
        : `${Math.round(ms / 60000)}m`
    : "–";

const formatCount = (value: number) => value.toLocaleString("en-US");

function PulseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M1.5 8.5h2.6l1.6-4 2.6 8 1.8-5.5 1 1.5h3.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M20 12L4 12M20 12L15 17M20 12L15 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function LatencyRange({
  points,
  target,
  title = "Latency Range",
  icon,
  actionLabel = "Open",
  onAction,
  formatMs = defaultFormat,
  className,
}: LatencyRangeProps) {
  const tipId = `${useId()}-tip`;
  const [hovered, setHovered] = useState<number | null>(null);
  const [picked, setPicked] = useState<number | null>(null);

  const clean = points
    .filter((point) => valid(point.p50) || valid(point.p95))
    .map((point) => {
      const a = valid(point.p50) ? point.p50 : point.p95;
      const b = valid(point.p95) ? point.p95 : point.p50;
      return { ...point, p50: Math.min(a, b), p95: Math.max(a, b) };
    });
  const count = clean.length;
  const latest = clean[count - 1];
  const goal = target !== undefined && valid(target) && target > 0 ? target : undefined;
  const sorted = clean.map((point) => point.p95).sort((a, b) => a - b);
  const p90 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))] : 0;
  const max = Math.max((goal ?? 0) * 1.12, p90 * 1.25, 1);
  const longestLabel = points.reduce((longest, point) => Math.max(longest, point.label.length), 0);
  const tickEvery = Math.max(2, Math.ceil((count * (longestLabel * 6 + 12)) / 100));
  const pct = (value: number) => (Math.min(value, max) / max) * 100;
  const above = latest && goal !== undefined && latest.p95 > goal;
  const active = hovered ?? picked;
  const shown = active !== null && active < count ? clean[active] : undefined;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!count) return;
    const from = picked ?? count - 1;
    const next: number | undefined = ({
      ArrowLeft: from - 1,
      ArrowRight: from + 1,
      Home: 0,
      End: count - 1,
    } as Record<string, number>)[event.key];
    if (next === undefined) {
      if (event.key === "Escape") setPicked(null);
      return;
    }
    event.preventDefault();
    setPicked(Math.max(0, Math.min(count - 1, picked === null ? count - 1 : next)));
  };

  const formatPair = (low: number, high: number) =>
    formatMs === defaultFormat && high >= 1000 && high < 60000
      ? `${(low / 1000).toFixed(1)} – ${(high / 1000).toFixed(1)}s`
      : `${formatMs(low)} – ${formatMs(high)}`;

  return (
    <div className={["ui-ltrc", className].filter(Boolean).join(" ")}>
      <header className="ui-ltrc__head">
        <span className="ui-ltrc__icon">{icon ?? <PulseIcon />}</span>
        <span className="ui-ltrc__title" title={title}>{title}</span>
        {onAction && (
          <button type="button" className="ui-ltrc__btn" onClick={onAction}>
            {actionLabel}
            <ArrowIcon />
          </button>
        )}
      </header>

      <div className="ui-ltrc__panel">
        <div className="ui-ltrc__now">
          <span className="ui-ltrc__pill">
            Now<span className="ui-ltrc__sep">·</span><b>{latest ? formatMs(latest.p95) : "–"}</b>
          </span>
          <span className="ui-ltrc__value">{latest ? formatPair(latest.p50, latest.p95) : "No runs yet"}</span>
          <span className="ui-ltrc__state" data-above={above ? "" : undefined}>
            {latest
              ? goal === undefined
                ? "p50 – p95"
                : above
                  ? `Above the ${formatMs(goal)} target`
                  : "Stable range"
              : "Waiting for the first hour"}
          </span>
        </div>

        <div
          className="ui-ltrc__chart"
          style={{ "--n": Math.max(1, count) } as CSSProperties}
          role="group"
          tabIndex={count ? 0 : -1}
          aria-label={`Latency by hour, ${count} ${count === 1 ? "hour" : "hours"} – arrow keys show each one`}
          aria-describedby={shown ? tipId : undefined}
          data-picking={shown ? "" : undefined}
          onKeyDown={onKeyDown}
          onBlur={() => setPicked(null)}
          onMouseLeave={() => setHovered(null)}
        >
          <div className="ui-ltrc__plot">
            <div className="ui-ltrc__bars">
              {goal !== undefined && <span className="ui-ltrc__goal" style={{ bottom: `${pct(goal)}%` }} aria-hidden="true" />}
              {clean.map((point, i) => {
                const low = pct(point.p50);
                const high = Math.max(pct(point.p95), low + 3);
                const cut = goal === undefined ? 100 : Math.max(0, Math.min(100, ((pct(goal) - low) / (high - low)) * 100));
                return (
                  <span
                    key={point.label}
                    className="ui-ltrc__bar"
                    data-now={i === count - 1 ? "" : undefined}
                    data-clip={point.p95 > max ? "" : undefined}
                    data-on={active === i ? "" : undefined}
                    style={{
                      "--x": `${((i + 0.5) / count) * 100}%`,
                      "--lo": `${low}%`,
                      "--h": `${high - low}%`,
                      "--cut": `${cut}%`,
                      "--d": `${Math.max(0, i - count + 16) * 30}ms`,
                    } as CSSProperties}
                    onMouseEnter={() => setHovered(i)}
                  />
                );
              })}
            </div>
            {shown && (
              <span
                id={tipId}
                role="tooltip"
                className="ui-ltrc__tip"
                data-side={active !== null && active > count / 2 ? "left" : "right"}
                style={{
                  "--x": `${(((active ?? 0) + 0.5) / count) * 100}%`,
                  "--y": `${Math.min(100, pct(shown.p95))}%`,
                } as CSSProperties}
              >
                <span className="ui-ltrc__tip-head">
                  {/^\d{1,2}$/.test(shown.label) ? `${shown.label}:00` : shown.label}
                  {shown.runs !== undefined && valid(shown.runs) && (
                    <span className="ui-ltrc__tip-muted"> · {formatCount(shown.runs)} runs</span>
                  )}
                </span>
                <span className="ui-ltrc__tip-row" data-above={goal !== undefined && shown.p95 > goal ? "" : undefined}>
                  <span>p95</span><b>{formatMs(shown.p95)}</b>
                </span>
                <span className="ui-ltrc__tip-row">
                  <span>p50</span><b>{formatMs(shown.p50)}</b>
                </span>
              </span>
            )}
          </div>
          <div className="ui-ltrc__labels" aria-hidden="true">
            {clean.map((point, i) => (
              <span
                key={point.label}
                data-on={active === i ? "" : undefined}
                data-show={(count - 1 - i) % tickEvery === 0 ? "" : undefined}
                style={{ "--x": `${((i + 0.5) / count) * 100}%` } as CSSProperties}
              >
                {point.label}
              </span>
            ))}
          </div>
          {!count && <span className="ui-ltrc__empty">No hours yet</span>}
        </div>
      </div>
    </div>
  );
}
