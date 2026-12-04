/* Adapted from Affect UI (components/token-budget-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import "./index.css";

import { useId, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";

/*
 * Token Budget – every run is a bar in its model's color; the part above the limit turns pink.
 * The runs are one tab stop, walked with the arrow keys, and the over-budget count is in its label.
 */

export type BudgetRun = {
  /** Stable id – keeps the bar in place when new runs come in */
  id: string | number;
  /** Tokens for this run */
  tokens: number;
  /** Model id, when known */
  model?: string;
  /** Name for the tooltip, e.g. "Run #42" */
  label?: string;
};

export type BudgetModel = {
  id: string;
  name: string;
  /** Bar color; a palette color is used when left out */
  color?: string;
};

export type TokenBudgetProps = {
  /** Oldest first – the last one is the latest */
  runs?: BudgetRun[];
  /** Tokens per run to stay under – a pink line and the part above it */
  limit?: number;
  /** Bar colors and legend */
  models?: BudgetModel[];
  /** Heading on the frame */
  title?: string;
  /** A small mark before the title – defaults to a coin */
  icon?: ReactNode;
  /** Button label on the top right */
  actionLabel?: string;
  /** Shows the button when given */
  onAction?: () => void;
  /** Formats every count */
  formatTokens?: (n: number) => string;
  className?: string;
};

const COLORS = ["var(--ui-tbgc-c0)", "var(--ui-tbgc-c1)", "var(--ui-tbgc-c2)", "var(--ui-tbgc-c3)", "var(--ui-tbgc-c4)"];
const DEFAULT_MODELS: BudgetModel[] = [
  { id: "opus", name: "Opus 5.5" },
  { id: "gpt", name: "GPT-5" },
  { id: "gemini", name: "Gemini Pro" },
  { id: "haiku", name: "Haiku 5.5" },
];
const DEFAULT_RUNS: BudgetRun[] = [
  122, 221, 104, 137, 97, 125, 161, 132, 127, 163, 98, 167, 187, 183, 166, 180, 216, 168, 134, 148, 180, 80,
  203, 153, 185, 481,
].map((tokens, i) => ({
  id: i + 1,
  label: `Run #${4821 + i}`,
  model: DEFAULT_MODELS[[0, 1, 3, 3, 0, 0, 3, 3, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 3, 3, 0, 1, 0, 1, 0, 0][i]].id,
  tokens: tokens * 1000,
}));

const formatCount = (n: number) => {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1000) return `${Math.round(n / 1000)}k`;
  return String(Math.round(n));
};

export function TokenBudget({
  runs = DEFAULT_RUNS,
  limit = 250_000,
  models = DEFAULT_MODELS,
  title = "Research agent tokens",
  icon,
  actionLabel = "Open",
  onAction,
  formatTokens = formatCount,
  className,
}: TokenBudgetProps) {
  const [active, setActive] = useState<number | null>(null);
  const tipId = useId();
  const clean = (Array.isArray(runs) ? runs : []).filter((r) => r && Number.isFinite(r.tokens) && r.tokens >= 0);
  const colors: Record<string, string> = {};
  models.forEach((m, i) => { colors[m.id] = m.color || COLORS[i % COLORS.length]; });
  const normLimit = Number.isFinite(limit) && limit > 0 ? limit : 1;

  // Room above the usual runs and the limit; one outlier is cut at the top with a small break.
  const sorted = clean.map((r) => r.tokens).sort((a, b) => a - b);
  const p90 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))] ?? normLimit;
  const max = Math.max(normLimit / 0.8, p90 * 1.16, 1);
  const cut = Math.min((normLimit / max) * 100, 100);
  const over = clean.filter((r) => r.tokens > normLimit).length;
  const avg = clean.length ? clean.reduce((sum, r) => sum + r.tokens, 0) / clean.length : 0;
  const shown = models.slice(0, 4);
  const rest = models.length - shown.length;

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!clean.length) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const step = event.key === "ArrowRight" ? 1 : -1;
      setActive((i) => Math.min(Math.max((i ?? (step > 0 ? -1 : 0)) + step, 0), clean.length - 1));
    } else if (event.key === "Home") { event.preventDefault(); setActive(0); }
    else if (event.key === "End") { event.preventDefault(); setActive(clean.length - 1); }
    else if (event.key === "Escape") setActive(null);
  };

  const current = active !== null ? clean[active] : null;
  const currentModel = current ? models.find((m) => m.id === current.model) : undefined;
  const currentHeight = current ? Math.min((current.tokens / max) * 100, 100) : 0;
  const currentX = active !== null ? ((active + 0.5) / clean.length) * 100 : 0;

  return (
    <section className={["ui-tbgc", className].filter(Boolean).join(" ")} aria-label={title}>
      <header className="ui-tbgc__head">
        <span className="ui-tbgc__icon" aria-hidden="true">
          {icon ?? (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <ellipse cx="8" cy="5" rx="5.25" ry="2.5" stroke="currentColor" strokeWidth="1.5" />
              <path d="M2.75 5v6c0 1.38 2.35 2.5 5.25 2.5s5.25-1.12 5.25-2.5V5M2.75 8c0 1.38 2.35 2.5 5.25 2.5s5.25-1.12 5.25-2.5" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          )}
        </span>
        <span className="ui-tbgc__title" title={title}>{title}</span>
        {onAction && (
          <button type="button" className="ui-tbgc__btn" onClick={onAction}>
            {actionLabel}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M20 12L4 12M20 12L15 17M20 12L15 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
      </header>

      <div className="ui-tbgc__panel">
        <div className="ui-tbgc__top">
          <span className="ui-tbgc__value">{formatTokens(avg)} <span className="ui-tbgc__unit">avg / run</span></span>
          <span className="ui-tbgc__way" aria-hidden="true">
            <span className="ui-tbgc__pill">Limit<span className="ui-tbgc__sep">·</span><b>{formatTokens(normLimit)}</b></span>
          </span>
          <span className="ui-tbgc__state" data-over={over > 0 || undefined}>
            {over ? `${over} over budget` : "All within budget"}
          </span>
        </div>

        <div
          className="ui-tbgc__chart"
          role="group"
          tabIndex={clean.length ? 0 : undefined}
          aria-label={`Tokens per run, ${over} of ${clean.length} runs over the ${formatTokens(normLimit)} limit – arrow keys show each one`}
          data-picking={active !== null || undefined}
          aria-describedby={current ? tipId : undefined}
          onMouseLeave={() => setActive(null)}
          style={{ "--n": clean.length } as CSSProperties}
          onKeyDown={onKey}
          onBlur={() => setActive(null)}
        >
          <span className="ui-tbgc__axis" style={{ bottom: `${cut}%` }} aria-hidden="true">{formatTokens(normLimit)}</span>
          <span className="ui-tbgc__axis" data-zero="" style={{ bottom: 0 }} aria-hidden="true">0</span>
          <div className="ui-tbgc__plot">
            {!clean.length && <span className="ui-tbgc__empty">No runs yet</span>}
            <div className="ui-tbgc__bars">
              <span className="ui-tbgc__limit" style={{ bottom: `${cut}%` }} aria-hidden="true" />
              {clean.map((run, i) => {
                const height = Math.min((run.tokens / max) * 100, 100);
                const isOver = run.tokens > normLimit;
                return (
                  <span
                    key={run.id}
                    className="ui-tbgc__bar"
                    data-over={isOver || undefined}
                    data-clip={run.tokens > max || undefined}
                    data-on={active === i || undefined}
                    onMouseEnter={() => setActive(i)}
                    style={{
                      "--x": `${((i + 0.5) / clean.length) * 100}%`,
                      "--h": `${height}%`,
                      "--cut": isOver ? `${(cut / height) * 100}%` : "100%",
                      "--c": colors[run.model ?? ""] ?? "var(--ui-tbgc-faint)",
                      "--d": `${Math.min(i * 22, 560)}ms`,
                    } as CSSProperties}
                  />
                );
              })}
            </div>
            {current && (
              <span
                id={tipId}
                className="ui-tbgc__tip"
                role="tooltip"
                data-side={currentX > 60 ? "left" : undefined}
                style={{ "--x": `${currentX}%`, "--y": `${currentHeight}%` } as CSSProperties}
              >
                <span className="ui-tbgc__tip-head">
                  <i aria-hidden="true" style={{ background: colors[current.model ?? ""] ?? "var(--ui-tbgc-faint)" }} />
                  <span dir="auto">{current.label ?? `Run ${active! + 1}`}</span>
                  <span className="ui-tbgc__tip-muted"> · {currentModel?.name ?? "Unknown model"}</span>
                </span>
                <span className="ui-tbgc__tip-row">
                  <span>Tokens</span>
                  <b>{formatTokens(current.tokens)}</b>
                </span>
                {current.tokens > normLimit && (
                  <span className="ui-tbgc__tip-row" data-over="">
                    <span>Over limit</span>
                    <b>{formatTokens(current.tokens - normLimit)}</b>
                  </span>
                )}
              </span>
            )}
          </div>
        </div>

        <div className="ui-tbgc__legend" aria-hidden="true">
          <span className="ui-tbgc__keys">
            {shown.map((model) => (
              <span key={model.id} title={model.name} style={{ "--c": colors[model.id] } as CSSProperties}>
                <i />{model.name}
              </span>
            ))}
          </span>
          {rest > 0 && <span className="ui-tbgc__more">+{rest} more</span>}
        </div>
      </div>
    </section>
  );
}
