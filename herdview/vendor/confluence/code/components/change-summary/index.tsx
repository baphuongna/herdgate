/* Adapted from Affect UI (components/change-summary-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import type { ReactNode } from "react";

/*
 * Change Summary (Clean) – what moved since last time, one metric per row, in a single self-contained file.
 * Clean style: no tray – one white card with hairline shadows. The heading is the first row of the card,
 * each metric sits under a 0.5px line with a small tinted trend mark and quiet gray text.
 */

export type MetricChange = {
  label: string;
  /** What happened, in words, e.g. "Up 6.1% to 18.2K" */
  change: string;
  /** good: green arrow · bad: red arrow · neutral: gray dash */
  tone?: "good" | "bad" | "neutral";
  /** Direction of the arrow – defaults to up for good, down for bad */
  direction?: "up" | "down";
};

export type ChangeSummaryProps = {
  title?: string;
  /** Small text on the right of the heading, e.g. "This week" */
  period?: string;
  icon?: ReactNode;
  changes: MetricChange[];
  className?: string;
};

export function ChangeSummary({ title = "What's changed", period, icon, changes, className }: ChangeSummaryProps) {
  return (
    <>
      <section className={["ui-csc", className].filter(Boolean).join(" ")} aria-label={title}>
        <header className="ui-csc__head">
          <span className="ui-csc__title">
            <span className="ui-csc__icon">{icon ?? <ChangesIcon />}</span>
            <span className="ui-csc__title-text" dir="auto" title={title}>
              {title}
            </span>
          </span>
          {period && (
            <span className="ui-csc__period" dir="auto" title={period}>
              {period}
            </span>
          )}
        </header>
        {changes.length > 0 && (
        <dl className="ui-csc__list">
          {changes.map((c, i) => {
            // Anything but good or bad reads as neutral, so the mark always has its tint
            const tone = c.tone === "good" || c.tone === "bad" ? c.tone : "neutral";
            const direction = c.direction ?? (tone === "bad" ? "down" : "up");
            return (
              // The stagger stops after twelve rows, so a long list is all there at once
              <div key={`${i}-${c.label}`} className="ui-csc__row" style={tailwindStyle({ animationDelay: `${120 + Math.min(i, 12) * 70}ms` })}>
                <dt className="ui-csc__label" dir="auto" title={c.label}>
                  {c.label}
                </dt>
                <dd className="ui-csc__change">
                  <span className="ui-csc__trend" data-tone={tone} aria-hidden="true">
                    {tone === "neutral" ? <DashIcon /> : <ArrowIcon down={direction === "down"} />}
                  </span>
                  <span className="ui-csc__text" dir="auto" title={c.change}>
                    {c.change}
                  </span>
                </dd>
              </div>
            );
          })}
        </dl>
        )}
      </section>
    </>
  );
}

/* ---------- Icons: thin lines, round caps ---------- */

const ChangesIcon = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" aria-hidden="true">
    <path d="M2.5 4h4M2.5 8h8M6.5 12h7M9.5 4h1" />
  </svg>
);

const ArrowIcon = ({ down }: { down?: boolean }) => (
  <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {down ? <path d="M6 2.5v7M3 6.5l3 3 3-3" /> : <path d="M6 9.5v-7M3 5.5l3-3 3 3" />}
  </svg>
);

const DashIcon = () => (
  <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" aria-hidden="true">
    <path d="M3 6h6" />
  </svg>
);

// Only runtime values are set inline; Tailwind owns the declarations.
function tailwindStyle(style: import("react").CSSProperties | undefined): import("react").CSSProperties | undefined {
  if (!style) return style;
  const bindings: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(style)) {
    if (value == null) continue;
    switch (key) {
      case "animationDelay": bindings["--aui-tw-animation-delay"] = value; break;
      default: bindings[key] = value;
    }
  }
  return bindings as import("react").CSSProperties;
}
