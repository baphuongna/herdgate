/* Adapted from Affect UI (components/stat-card-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import "./stat-card.css";

import { useEffect, useRef, useState, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from "react";

export type StatCardProps = {
  label?: string;
  value?: number | string;
  format?: (n: number) => string;
  change?: number;
  changeFormat?: (n: number) => string;
  changeLabel?: string;
  lowerIsBetter?: boolean;
  icon?: ReactNode;
  chart?: ReactNode;
  layout?: "stacked" | "inline";
  footer?: ReactNode;
  loading?: boolean;
  href?: string;
  onClick?: () => void;
  hitProps?: AnchorHTMLAttributes<HTMLAnchorElement> & ButtonHTMLAttributes<HTMLButtonElement>;
  action?: ReactNode;
  selected?: boolean;
  className?: string;
  style?: CSSProperties;
};

const isNum = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const reduced = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const easeOut = (t: number) => 1 - (1 - t) ** 4;

const defaultFormat = (n: number) =>
  Math.abs(n) >= 1e6
    ? new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n)
    : new Intl.NumberFormat("en-US", { maximumFractionDigits: Math.abs(n) < 10 ? 2 : 0 }).format(n);

const defaultChangeFormat = (n: number) => `${new Intl.NumberFormat("en-US", { maximumFractionDigits: n >= 100 ? 0 : n < 1 ? 2 : 1 }).format(n)}%`;

const formatValue = (format: (n: number) => string, n: number, fallback: (n: number) => string) => {
  try {
    const out = format(n);
    return out == null || out === "" ? fallback(n) : String(out);
  } catch {
    return fallback(n);
  }
};

function useCount(target: number | null, duration = 720) {
  const [value, setValue] = useState<number | null>(() => (target === null || reduced() ? target : 0));
  const from = useRef(value ?? 0);
  const latest = useRef(value);
  latest.current = value;

  useEffect(() => {
    if (target === null || reduced()) {
      setValue(target);
      return;
    }
    from.current = latest.current ?? 0;
    if (from.current === target) return;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setValue(from.current + (target - from.current) * easeOut(t));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return value;
}

function Arrow({ up }: { up: boolean }) {
  return (
    <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true" style={up ? undefined : { transform: "scaleY(-1)" }}>
      <path d="M4 1.2 7.2 6.4H.8L4 1.2Z" fill="currentColor" />
    </svg>
  );
}

export function StatCard({
  label = "",
  value,
  format = defaultFormat,
  change,
  changeFormat = defaultChangeFormat,
  changeLabel,
  lowerIsBetter = false,
  icon,
  chart,
  layout = "stacked",
  footer,
  loading = false,
  href,
  onClick,
  hitProps,
  action,
  selected,
  className,
  style,
}: StatCardProps) {
  const numeric = isNum(value) ? value : null;
  const rolling = useCount(loading ? null : numeric);
  const shown = numeric === null ? (typeof value !== "string" || value === "" ? "—" : value) : formatValue(format, rolling ?? numeric, defaultFormat);
  const final = numeric === null ? shown : formatValue(format, numeric, defaultFormat);
  const hasChange = isNum(change);
  const direction = hasChange ? (change! > 0 ? "up" : change! < 0 ? "down" : "flat") : null;
  const good = direction === "flat" || direction === null ? null : (direction === "up") !== lowerIsBetter;
  const changeText = hasChange ? formatValue(changeFormat, Math.abs(change!), defaultChangeFormat) : "";
  const spoken = hasChange
    ? direction === "flat"
      ? `unchanged ${changeLabel ?? ""}`
      : `${direction === "up" ? "up" : "down"} ${changeText} ${changeLabel ?? ""}`
    : "";
  const hit = href ? "a" : onClick ? "button" : null;
  const Hit = hit as "a" | "button" | null;

  return (
    <section
      className={["ui-statc", className].filter(Boolean).join(" ")}
      data-layout={layout}
      data-link={hit ? "" : undefined}
      data-loading={loading || undefined}
      data-dim={selected === false || undefined}
      style={style}
      aria-busy={loading || undefined}
    >
      {Hit && (
        <Hit
          className="ui-statc__hit"
          {...hitProps}
          {...(href ? { href } : { type: "button", onClick })}
          aria-label={`${label}: ${loading ? "loading" : `${final}${spoken ? `, ${spoken}` : ""}`}`}
        />
      )}
      <div className="ui-statc__body">
        <div className="ui-statc__text">
          {action && <div className="ui-statc__action">{action}</div>}
          <p className="ui-statc__label" title={label || undefined} dir="auto">
            {icon && <span className="ui-statc__icon" aria-hidden="true">{icon}</span>}
            <span>{label}</span>
          </p>
          {loading ? (
            <>
              <p className="ui-statc__value"><span className="ui-statc__skel ui-statc__skel--value" /></p>
              {(change !== undefined || changeLabel) && (
                <p className="ui-statc__meta"><span className="ui-statc__skel ui-statc__skel--change" /></p>
              )}
            </>
          ) : (
            <>
              <p className="ui-statc__value">
                <span aria-hidden={numeric !== null || undefined}>{shown}</span>
                {numeric !== null && <span className="ui-statc__sr">{final}</span>}
              </p>
              {(hasChange || changeLabel) && (
                <p className="ui-statc__meta">
                  {hasChange && (
                    <span className="ui-statc__change" data-good={good === null ? undefined : good ? "" : "no"}>
                      {direction !== "flat" && <Arrow up={direction === "up"} />}
                      <span aria-hidden="true">{changeText}</span>
                      <span className="ui-statc__sr">{spoken}</span>
                    </span>
                  )}
                  {changeLabel && (
                    <span className="ui-statc__vs" title={changeLabel} dir="auto" aria-hidden={hasChange || undefined}>{changeLabel}</span>
                  )}
                </p>
              )}
            </>
          )}
        </div>
        {(chart || loading) && (
          <div className="ui-statc__chart">
            {loading ? <span className="ui-statc__skel ui-statc__skel--chart" /> : chart}
          </div>
        )}
      </div>
      {footer && <div className="ui-statc__footer" dir="auto">{footer}</div>}
    </section>
  );
}
