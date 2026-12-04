/* Adapted from Affect UI (components/trace-waterfall-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

// The chevron, warning and close icons are Hugeicons Free (MIT, © Hugeicons, hugeicons.com).
import { useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import "./index.css";

/*
 * Trace Waterfall – where the time and money of a run go: every LLM call, tool call and sub-agent as a
 * bar on one timeline, with cost per step and the slowest call marked.
 */

export type TraceSpan = {
  id: string;
  name: string;
  kind: "agent" | "subagent" | "llm" | "tool";
  status: "running" | "done" | "failed";
  start: number;
  end?: number;
  detail?: string;
  icon?: ReactNode;
  model?: string;
  tokensIn?: number;
  tokensOut?: number;
  cost?: number;
  input?: string;
  output?: string;
  error?: string;
  children?: TraceSpan[];
};
export type TraceWaterfallProps = {
  root?: TraceSpan;
  now?: number;
  startedAt?: number;
  collapsed?: string[];
  defaultCollapsed?: string[];
  onCollapsedChange?: (ids: string[]) => void;
  openId?: string | null;
  defaultOpenId?: string | null;
  onOpenChange?: (id: string | null, span?: TraceSpan) => void;
  markSlowest?: boolean;
  minRange?: number;
  formatCost?: (n: number) => string;
  title?: string;
  className?: string;
};

const DEFAULT_ROOT: TraceSpan = {
  id: "run", name: "Orchestrator", kind: "agent", status: "running", start: 0,
  input: "Launch the new pricing page by Friday",
  children: [
    { id: "plan", name: "Plan the launch", kind: "llm", model: "Opus 5.5", detail: "Opus 5.5", status: "done", start: 900, end: 7800, tokensIn: 3240, tokensOut: 880, cost: 0.115 },
    {
      id: "research", name: "Researcher", kind: "subagent", model: "Sonnet 5.5", detail: "Sonnet 5.5", status: "done", start: 8100, end: 26100, cost: 0.01,
      children: [
        { id: "w1", name: "web_search", kind: "tool", detail: "Linear pricing", status: "done", start: 8400, end: 13800, cost: 0.005 },
        { id: "w2", name: "web_search", kind: "tool", detail: "Notion pricing", status: "done", start: 14100, end: 21300, cost: 0.005 },
        { id: "w3", name: "Query plan usage", kind: "tool", detail: "Postgres", status: "done", start: 21600, end: 25100, cost: 0.002 },
      ],
    },
    {
      id: "write", name: "Writer", kind: "subagent", model: "Sonnet 5.5", detail: "Sonnet 5.5", status: "running", start: 26300, cost: 0.05,
      children: [
        { id: "r1", name: "Read brand voice", kind: "tool", detail: "Notion", status: "done", start: 26500, end: 30100 },
        { id: "r2", name: "Read pricing frames", kind: "tool", detail: "Figma", status: "done", start: 30400, end: 35500 },
        { id: "r3", name: "Draft plan copy", kind: "llm", detail: "Sonnet 5.5", status: "running", start: 35800, cost: 0.05 },
      ],
    },
    {
      id: "code", name: "Coder", kind: "subagent", model: "GPT-6 Sol", detail: "GPT-6 Sol", status: "done", start: 12000, end: 22000, cost: 0.08,
      children: [
        { id: "c1", name: "Create branch", kind: "tool", detail: "GitHub", status: "done", start: 12200, end: 14300 },
        { id: "c2", name: "Write pricing page", kind: "llm", detail: "GPT-6 Sol", status: "done", start: 14600, end: 21700, cost: 0.08 },
      ],
    },
  ],
};

const money = (n: number) => `$${n.toFixed(3)}`;
const secs = (n: number) => `${(n / 1000).toFixed(1)}s`;

export function TraceWaterfall({
  root = DEFAULT_ROOT,
  now = 38000,
  startedAt,
  collapsed,
  defaultCollapsed = [],
  onCollapsedChange,
  openId,
  defaultOpenId = null,
  onOpenChange,
  markSlowest = true,
  minRange = 10000,
  formatCost = money,
  title = "Trace",
  className,
}: TraceWaterfallProps) {
  const [ownCollapsed, setOwnCollapsed] = useState<string[]>(defaultCollapsed);
  const [ownOpen, setOwnOpen] = useState<string | null>(defaultOpenId);
  const [cursor, setCursor] = useState(0);
  const folded = collapsed ?? ownCollapsed;
  const active = openId !== undefined ? openId : ownOpen;

  const rows: { span: TraceSpan; depth: number }[] = [];
  const walk = (span: TraceSpan, depth: number) => {
    rows.push({ span, depth });
    if (!folded.includes(span.id)) (span.children ?? []).forEach((child) => walk(child, depth + 1));
  };
  walk(root, 0);

  const finished = rows.filter(({ span }) => span.kind === "llm" || span.kind === "tool").filter(({ span }) => span.status === "done");
  const slowest = finished.reduce<TraceSpan | null>((top, { span }) => (!top || (span.end ?? 0) - span.start > (top.end ?? 0) - top.start ? span : top), null);
  const totalCost = rows.reduce((n, { span }) => n + (span.cost ?? 0), 0);
  const totalTokens = rows.reduce((n, { span }) => n + (span.tokensIn ?? 0) + (span.tokensOut ?? 0), 0);
  const llmCount = rows.filter(({ span }) => span.kind === "llm").length;
  const toolCount = rows.filter(({ span }) => span.kind === "tool").length;
  const live = rows.some(({ span }) => span.status === "running");
  const range = Math.max(minRange, Math.ceil(now / minRange) * minRange * 1.5);
  const ticks = Array.from({ length: 5 }, (_, i) => (range / 4) * i);
  const spanEnd = (span: TraceSpan) => Math.max(span.start, span.end ?? now);

  const toggleFold = (id: string) => {
    const next = folded.includes(id) ? folded.filter((x) => x !== id) : [...folded, id];
    if (collapsed === undefined) setOwnCollapsed(next);
    onCollapsedChange?.(next);
  };
  const open = (id: string | null) => {
    if (openId === undefined) setOwnOpen(id);
    onOpenChange?.(id, rows.find((r) => r.span.id === id)?.span);
  };
  const onKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const row = rows[Math.min(cursor, rows.length - 1)]?.span;
    if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const next = event.key === "Home" ? 0 : event.key === "End" ? rows.length - 1
        : Math.min(Math.max(cursor + (event.key === "ArrowDown" ? 1 : -1), 0), rows.length - 1);
      setCursor(next);
      (event.currentTarget.querySelector(`[data-index="${next}"]`) as HTMLElement | undefined)?.focus();
    } else if (event.key === "ArrowRight" && row?.children?.length) toggleFold(row.id);
    else if (event.key === "ArrowLeft" && folded.includes(row?.id ?? "")) toggleFold(row!.id);
    else if (event.key === "Enter" || event.key === " ") { event.preventDefault(); open(active === row?.id ? null : row?.id ?? null); }
    else if (event.key === "Escape") open(null);
  };

  return (
    <section className={["ui-trwc", className].filter(Boolean).join(" ")} aria-label={`${title} waterfall`}>
      <header className="ui-trwc__bar-head">
        <div className="ui-trwc__heading"><span className="ui-trwc__mark" aria-hidden="true">⌁</span><h3>{title}</h3><span className="ui-trwc__task">{root.input ?? root.name}</span></div>
        <span className="ui-trwc__state" data-live={live || undefined}>{live ? "Live" : "Done"}</span>
      </header>
      <div className="ui-trwc__stats">
        {[["DURATION", secs(now)], ["COST", formatCost(totalCost)], ["TOKENS", `${(totalTokens / 1000).toFixed(1)}k`], ["LLM CALLS", String(llmCount)], ["TOOL CALLS", String(toolCount)], ["ERRORS", String(rows.filter(({ span }) => span.status === "failed").length)]].map(([label, value]) => (
          <div key={label}><span>{label}</span><b data-live={live || undefined}>{value}</b></div>
        ))}
      </div>

      <div className="ui-trwc__chart" role="tree" aria-label="Spans" onKeyDown={onKeys}>
        <div className="ui-trwc__axis"><span>SPAN</span><div>{ticks.map((t, i) => <i key={i} style={{ left: `${(t / range) * 100}%` }}>{secs(t)}</i>)}</div><span className="ui-trwc__now" style={{ left: `${(now / range) * 100}%` }} aria-hidden="true" /></div>
        <div className="ui-trwc__rows">
          {rows.map(({ span, depth }, i) => {
            const width = Math.max(((spanEnd(span) - span.start) / range) * 100, 0.6);
            const left = (span.start / range) * 100;
            return (
              <div key={span.id} className="ui-trwc__row" role="treeitem" aria-level={depth + 1} aria-expanded={span.children?.length ? !folded.includes(span.id) : undefined} aria-selected={cursor === i || undefined} data-index={i} data-active={cursor === i || undefined} data-status={span.status} tabIndex={i === cursor ? 0 : -1} style={{ "--ui-trwc-depth": depth } as CSSProperties} onClick={() => { setCursor(i); open(active === span.id ? null : span.id); }}>
                <span className="ui-trwc__label">
                  <i className="ui-trwc__chev" aria-hidden="true" onClick={(e) => { if (span.children?.length) { e.stopPropagation(); toggleFold(span.id); } }}>{span.children?.length ? (folded.includes(span.id) ? "›" : "⌄") : ""}</i>
                  <i className="ui-trwc__kind" data-kind={span.kind} aria-hidden="true">{span.icon ?? "•"}</i>
                  <b>{span.name}</b>{span.detail && <em>{span.detail}</em>}
                  {markSlowest && slowest?.id === span.id && <u>SLOWEST</u>}
                </span>
                <span className="ui-trwc__plot">
                  <i className="ui-trwc__bar" data-kind={span.kind} data-status={span.status} style={{ left: `${left}%`, width: `${width}%` }} />
                </span>
                <span className="ui-trwc__numbers"><b>{secs(spanEnd(span) - span.start)}</b>{span.cost != null && <em>{formatCost(span.cost)}</em>}</span>
              </div>
            );
          })}
        </div>
      </div>

      {rows.find((r) => r.span.id === active) && (() => {
        const span = rows.find((r) => r.span.id === active)!.span;
        return (
          <div className="ui-trwc__detail" role="dialog" aria-label={`${span.name} details`}>
            <header><b>{span.name}</b><span>{span.kind} · {span.status}</span><button type="button" aria-label="Close details" onClick={() => open(null)}>×</button></header>
            {span.input && <p><span>Input</span>{span.input}</p>}
            {span.output && <p><span>Output</span>{span.output}</p>}
            {span.error && <p className="ui-trwc__error"><span>Error</span>{span.error}</p>}
            <div className="ui-trwc__detail-stats">
              <span>{secs(spanEnd(span) - span.start)}</span>
              {span.tokensIn != null && <span>{span.tokensIn} in</span>}
              {span.tokensOut != null && <span>{span.tokensOut} out</span>}
              {span.cost != null && <span>{formatCost(span.cost)}</span>}
            </div>
          </div>
        );
      })()}
      {startedAt != null && <p className="ui-trwc__sr" role="status" aria-live="polite">{live ? "Live" : "Done"} · {secs(now)}</p>}
    </section>
  );
}
