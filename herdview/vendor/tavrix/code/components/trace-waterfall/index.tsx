/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

// The chevron, warning and close icons are Hugeicons Free (MIT, © Hugeicons, hugeicons.com).
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from "react";
import "./index.css";

/* Join delays and the imperative row API live in refs and are written while rendering, exactly as in
 * the source: a row's stagger delay is fixed the first frame it appears, so the map is read while
 * rendering and pruned in a layout effect. */
/* eslint-disable react-hooks/refs -- join delays and the imperative row API are written while rendering, as in the source */

/*
 * Trace Waterfall – where the time and money of a run go: every LLM call, tool call and sub-agent as a
 * bar on one timeline, with cost per step and the slowest call marked.
 */

export type TraceSpan = {
  id: string;
  name: string;
  kind: "agent" | "subagent" | "llm" | "tool";
  status: "running" | "done" | "failed";
  /** ms from the start of the run */
  start: number;
  /** leave out while the span is running */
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
  /** The whole run as a tree, rebuilt as it goes on */
  root: TraceSpan;
  /** The clock in ms from the start of the run – e.g. a faster one for a demo or a replay */
  now?: number;
  /** When the run started (epoch ms) – without `now`, the component ticks its own clock while a span runs */
  startedAt?: number;
  /** Ids of folded spans, controlled */
  collapsed?: string[];
  /** Ids of folded spans, uncontrolled */
  defaultCollapsed?: string[];
  onCollapsedChange?: (collapsed: string[]) => void;
  /** The span whose details are open, controlled */
  openId?: string | null;
  defaultOpenId?: string | null;
  onOpenChange?: (id: string | null, span?: TraceSpan) => void;
  /** Marks the slowest finished LLM or tool call with a small "Slowest" tag */
  markSlowest?: boolean;
  /** The shortest time the axis shows, in ms */
  minRange?: number;
  formatCost?: (amount: number) => string;
  /** Heading of the bar; next to it the root's input (or name) */
  title?: string;
  className?: string;
};

const KIND_LABEL: Record<TraceSpan["kind"], string> = {
  agent: "Agent run",
  subagent: "Sub-agent",
  llm: "LLM call",
  tool: "Tool call",
};
const STATUS_LABEL: Record<TraceSpan["status"], string> = {
  running: "Running",
  done: "Done",
  failed: "Failed",
};

const SEC = 1000;
const MAJOR_STEPS = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 300, 450, 600, 900, 1200, 1800, 2700, 3600, 5400, 7200].map((s) => s * SEC);
const MINOR_STEPS = [1, 2, 3, 5, 10, 15, 20, 30, 60, 120, 300, 600, 900, 1800, 3600].map((s) => s * SEC);
const RANGE_MS = 720; // the range glides to its new value
const STAGGER_MS = 36; // between two rows joining; a leaving row closes up in 280ms (index.css)

function formatCostDollars(n: number): string {
  if (n === 0) return "$0";
  if (n < 0.001) return "<$0.001";
  if (n < 0.01) return `$${n.toFixed(3)}`;
  if (n < 10) return `$${n.toFixed(2)}`;
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

function formatDuration(ms: number): string {
  if (ms < SEC) return `${Math.max(0, Math.round(ms))}ms`;
  if (ms < 10 * SEC) return `${(ms / SEC).toFixed(1)}s`;
  const s = Math.round(ms / SEC);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, "0")}s`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h ${String(m % 60).padStart(2, "0")}m` : `${Math.floor(h / 24)}d ${h % 24}h`;
}

function formatTick(ms: number): string {
  const s = Math.round(ms / SEC);
  if (s < 60) return `${s}s`;
  if (s >= 3600) return s % 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : `${s / 3600}h`;
  return s % 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s / 60}m`;
}

function formatTokens(n: number): string {
  if (n < 1e3) return String(Math.round(n));
  if (n < 1e5) return `${(n / 1e3).toFixed(1)}k`;
  if (n < 999500) return `${Math.round(n / 1e3)}k`;
  return `${(n / 1e6).toFixed(1)}M`;
}

function formatInt(n: number): string {
  return n.toLocaleString("en-US");
}

const flattenSpans = (span: TraceSpan): TraceSpan[] => [span, ...(span.children ?? []).flatMap(flattenSpans)];
const totalCost = (span: TraceSpan): number => (span.cost ?? 0) + (span.children ?? []).reduce((sum, s) => sum + totalCost(s), 0);
const totalTokens = (span: TraceSpan): [number, number] =>
  (span.children ?? []).reduce(
    ([i, o], s) => {
      const [ci, co] = totalTokens(s);
      return [i + ci, o + co];
    },
    [span.tokensIn ?? 0, span.tokensOut ?? 0],
  );

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function SparkIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z" fill="currentColor" />
      <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55" />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
    </svg>
  );
}

function WarningIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
      <path d="M12 9V13" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" />
      <path d="M12 16.8V17" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.6" />
    </svg>
  );
}

function SpinnerIcon() {
  return (
    <svg className="ui-trwc__spin" width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
      <path d="M12 3.5A8.5 8.5 0 0 1 20.5 12" stroke="currentColor" strokeLinecap="round" strokeWidth="2.5" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M19 5L5 19M5 5L19 19" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
    </svg>
  );
}

type RowApi = {
  click: (id: string) => void;
  fold: (id: string) => void;
  focus: (id: string) => void;
  key: (event: ReactKeyboardEvent<HTMLDivElement>, id: string) => void;
  el: (id: string, el: HTMLDivElement | null) => void;
};

type Vars = CSSProperties & { "--s"?: number | string; "--d"?: number | string; "--v"?: number | string };

/** A small mark for a call hiding under a folded span. */
const Mark = memo(function Mark({ kind, status, start, dur }: { kind: TraceSpan["kind"]; status: TraceSpan["status"]; start: number; dur: number }) {
  return (
    <span
      className="ui-trwc__mark"
      data-kind={kind}
      data-status={status}
      style={{ "--s": start, "--d": dur } as Vars}
      aria-hidden="true"
    />
  );
});

type RowState = { span: TraceSpan; depth: number; parentId?: string; hidden: boolean; leaving?: number };

const Row = memo(function Row({
  span,
  depth,
  hidden,
  leaving,
  folded,
  open,
  focusable,
  slowest,
  now,
  range,
  trackW,
  delay,
  formatCost,
  on,
}: {
  span: TraceSpan;
  depth: number;
  hidden: boolean;
  leaving?: number;
  folded: boolean;
  open: boolean;
  focusable: boolean;
  slowest: boolean;
  now?: number;
  range: number;
  trackW: number;
  delay: number;
  formatCost: (n: number) => string;
  on: RefObject<RowApi | null>;
}) {
  const children = span.children ?? [];
  const leaving_ = leaving !== undefined;
  const endOf = (s: TraceSpan) => s.end ?? (s.status === "running" ? Math.max(now ?? s.start, s.start) : s.start);
  const durOf = (s: TraceSpan) => Math.max(0, endOf(s) - s.start);
  const dur = durOf(span);
  const cost = children.length ? totalCost(span) : span.cost;
  const showCost = cost !== undefined && cost > 0 && (span.kind !== "tool" || span.cost !== undefined);
  const amount = `${formatDuration(dur)}${showCost ? ` · ${formatCost(cost)}` : ""}`;
  const px = (ms: number) => (ms / range) * trackW;
  const labelW = amount.length * 6.4 + (slowest ? 58 : 0) + 8;
  const side =
    !trackW || px(span.start + dur) + 6 + labelW <= trackW
      ? "after"
      : px(dur) >= labelW + 10
        ? "inside"
        : px(span.start) >= labelW + 6
          ? "before"
          : "inside";
  const hiddenCount = folded ? flattenSpans(span).length - 1 : 0;
  const marks =
    folded || children.length
      ? flattenSpans(span)
          .slice(1)
          .filter((s) => s.kind === "llm" || s.kind === "tool")
      : [];
  const vars = { "--s": span.start, "--d": dur } as Vars;
  return (
    <div
      ref={leaving_ ? undefined : (el) => on.current?.el(span.id, el)}
      className="ui-trwc__row"
      role="treeitem"
      aria-level={depth + 1}
      aria-expanded={children.length ? !folded : undefined}
      aria-selected={open}
      aria-hidden={hidden || leaving_ || undefined}
      aria-label={`${span.name}, ${KIND_LABEL[span.kind]}, ${STATUS_LABEL[span.status]}, ${amount}`}
      tabIndex={focusable ? 0 : -1}
      data-kind={span.kind}
      data-status={span.status}
      data-parent={children.length ? "" : undefined}
      data-hidden={hidden ? "" : undefined}
      data-folded={folded ? "" : undefined}
      data-leaving={leaving_ ? "" : undefined}
      data-open={open ? "" : undefined}
      style={{ animationDelay: `${leaving_ ? leaving : delay}ms` }}
      onClick={() => !leaving_ && on.current?.click(span.id)}
      onFocus={(e) => e.target === e.currentTarget && on.current?.focus(span.id)}
      onKeyDown={(e) => on.current?.key(e, span.id)}
    >
      <div className="ui-trwc__name">
        {depth > 0 && (
          <span
            className="ui-trwc__guides"
            style={{ width: `calc(min(${depth}, var(--ui-trwc-depth)) * var(--ui-trwc-indent))` }}
            aria-hidden="true"
          />
        )}
        <span
          className="ui-trwc__chev"
          data-leaf={children.length ? undefined : ""}
          aria-hidden="true"
          onClick={(e) => {
            if (children.length && !leaving_) {
              e.stopPropagation();
              on.current?.fold(span.id);
            }
          }}
        >
          {children.length > 0 && <ChevronDownIcon />}
        </span>
        <span className="ui-trwc__icon" data-logo={span.icon ? "" : undefined}>
          {span.icon ?? <span className="ui-trwc__swatch" />}
        </span>
        <span className="ui-trwc__label">
          <span className="ui-trwc__title" dir="auto">
            {span.name}
          </span>
          {span.detail && (
            <span className="ui-trwc__detail" dir="auto">
              {span.detail}
            </span>
          )}
        </span>
        {hiddenCount > 0 && (
          <span className="ui-trwc__more">
            +{formatInt(hiddenCount)}
          </span>
        )}
        {span.status === "running" && !children.length && (
          <span className="ui-trwc__state" data-status="running">
            <SpinnerIcon />
          </span>
        )}
        {span.status === "failed" && (
          <span className="ui-trwc__state" data-status="failed">
            <WarningIcon />
          </span>
        )}
        <span className="ui-trwc__meta">
          {slowest && (
            <span className="ui-trwc__slow" title="Slowest">
              Slowest
            </span>
          )}
          <span className="ui-trwc__amount" data-live={span.status === "running" ? "" : undefined}>
            {formatDuration(dur)}
            {showCost && (
              <span className="ui-trwc__meta-cost">
                {" · "}
                {formatCost(cost)}
              </span>
            )}
          </span>
        </span>
      </div>
      <div className="ui-trwc__track">
        <span
          className="ui-trwc__bar"
          data-bar=""
          data-kind={span.kind}
          data-status={span.status}
          style={{ ...vars, animationDelay: `${delay + 60}ms` }}
        />
        {marks.map((m) => (
          <Mark key={m.id} kind={m.kind} status={m.status} start={m.start} dur={durOf(m)} />
        ))}
        <span className="ui-trwc__tag" data-side={side} style={vars}>
          <span className="ui-trwc__amount" data-live={span.status === "running" ? "" : undefined}>
            {amount}
          </span>
          {slowest && <span className="ui-trwc__slow">Slowest</span>}
        </span>
      </div>
    </div>
  );
});

export function TraceWaterfall({
  root,
  now,
  startedAt,
  collapsed,
  defaultCollapsed = [],
  onCollapsedChange,
  openId,
  defaultOpenId = null,
  onOpenChange,
  markSlowest = true,
  minRange = 10 * SEC,
  formatCost = formatCostDollars,
  title = "Trace",
  className,
}: TraceWaterfallProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const rowsRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const rowEls = useRef(new Map<string, HTMLDivElement>());

  const [foldedState, setFoldedState] = useState<string[]>(defaultCollapsed);
  const folded = collapsed ?? foldedState;
  const toggleFold = (id: string) => {
    const next = folded.includes(id) ? folded.filter((f) => f !== id) : [...folded, id];
    setFoldedState(next);
    onCollapsedChange?.(next);
  };

  const [openState, setOpenState] = useState<string | null>(defaultOpenId);
  const allSpans = useMemo(() => flattenSpans(root), [root]);
  const openIdValue = openId === undefined ? openState : openId;
  const openSpan = openIdValue ? allSpans.find((s) => s.id === openIdValue) : undefined;
  const setOpen = useCallback(
    (id: string | null) => {
      setOpenState(id);
      onOpenChange?.(id, id ? allSpans.find((s) => s.id === id) : undefined);
    },
    [onOpenChange, allSpans],
  );

  const anyRunning = allSpans.some((s) => s.status === "running");
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    if (now !== undefined || startedAt === undefined || !anyRunning) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [anyRunning, now, startedAt]);

  const lastEnd = Math.max(0, ...allSpans.map((s) => s.end ?? s.start));
  const nowMs = now ?? (startedAt !== undefined && anyRunning ? nowTick - startedAt : lastEnd);
  const endOf = (s: TraceSpan) => s.end ?? (s.status === "running" ? Math.max(nowMs, s.start) : s.start);
  const durationOf = (s: TraceSpan) => Math.max(0, endOf(s) - s.start);

  const [trackW, setTrackW] = useState(0);
  const dataEnd = Math.max(anyRunning ? nowMs : 0, ...allSpans.map(endOf));
  const targetRange = Math.max(minRange, dataEnd * 1.2);
  const range = MAJOR_STEPS.find((s) => s >= targetRange) ?? Math.ceil(targetRange / (36 * 60 * 1000)) * 36 * 60 * 1000;
  const tickTarget = Math.min(8, Math.max(3, Math.round((trackW || 600) / 96)));
  const step = MINOR_STEPS.find((s) => range / s <= tickTarget) ?? range / tickTarget;
  const ticks: number[] = [];
  for (let t = 0; t < range - 1; t += step) ticks.push(t);

  // Ticks that disappear fade out where they were.
  const prevTicks = useRef<number[]>([]);
  const [leavingTicks, setLeavingTicks] = useState<number[]>([]);
  const ticksKey = ticks.join(",");
  useLayoutEffect(() => {
    const removed = prevTicks.current.filter((t) => !ticks.includes(t));
    prevTicks.current = ticks;
    if (!removed.length || prefersReducedMotion()) return;
    setLeavingTicks((prev) => [...prev.filter((t) => !ticks.includes(t) && !removed.includes(t)), ...removed]);
    window.setTimeout(() => setLeavingTicks((prev) => prev.filter((t) => !removed.includes(t) || prevTicks.current.includes(t))), 520);
  }, [ticksKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // The range glides to its new value instead of jumping.
  const prevRange = useRef(range);
  const raf = useRef(0);
  const firstRange = useRef(true);
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const setRange = (v: number) => {
      prevRange.current = v;
      el.style.setProperty("--ui-trwc-range", String(v));
    };
    cancelAnimationFrame(raf.current);
    if (firstRange.current || prefersReducedMotion()) {
      firstRange.current = false;
      setRange(range);
      return;
    }
    const from = prevRange.current;
    if (from === range) return;
    const start = performance.now();
    const tick = () => {
      const t = Math.min(1, (performance.now() - start) / RANGE_MS);
      setRange(from + (range - from) * easeInOutCubic(t));
      if (t < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [range]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  useLayoutEffect(() => {
    const el = layerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setTrackW(el.offsetWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Flatten the tree, tracking depth and what a folded parent hides.
  const rows: RowState[] = [];
  const walk = (span: TraceSpan, depth: number, parentId: string | undefined, hidden: boolean) => {
    rows.push({ span, depth, parentId, hidden });
    const hiddenChildren = hidden || folded.includes(span.id);
    for (const child of span.children ?? []) walk(child, depth + 1, span.id, hiddenChildren);
  };
  walk(root, 0, undefined, false);
  const ids = new Set(rows.map((r) => r.span.id));

  // Rows that leave close up a beat after each other, bottom first.
  const [leavingRows, setLeavingRows] = useState<{ row: RowState; index: number }[]>([]);
  const prevRows = useRef<RowState[]>([]);
  useLayoutEffect(() => {
    const prev = prevRows.current;
    prevRows.current = rows;
    if (prefersReducedMotion()) return;
    const removed = prev.filter((r) => !ids.has(r.span.id));
    if (!removed.length) return;
    const entries = removed.map((row, i) => ({
      row: { ...row, leaving: Math.min(240, (removed.length - 1 - i) * 22) },
      index: prev.indexOf(row),
    }));
    const removedIds = new Set(entries.map((e) => e.row.span.id));
    setLeavingRows((prev) => [...prev.filter((e) => !removedIds.has(e.row.span.id)), ...entries]);
    window.setTimeout(() => setLeavingRows((prev) => prev.filter((e) => !removedIds.has(e.row.span.id))), 580);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- no dep list on purpose: it diffs against the previous render's tree
  }); // runs every render – compares against the previous tree

  const allRows = [...rows];
  const leavingSorted = leavingRows
    .filter((e) => !ids.has(e.row.span.id))
    .sort((a, b) => a.index - b.index);
  const rootLeaving = leavingSorted.some((e) => e.row.depth === 0);
  for (const e of leavingSorted) {
    if (rootLeaving) allRows.push(e.row);
    else allRows.splice(Math.min(e.index, allRows.length), 0, e.row);
  }
  const visibleRows = allRows.filter((r) => !r.hidden && r.leaving === undefined);

  // New rows join with a small stagger.
  const delays = useRef(new Map<string, number>());
  const settled = useRef(false);
  let stagger = 0;
  for (const row of allRows) {
    if (row.leaving !== undefined || delays.current.has(row.span.id)) continue;
    delays.current.set(row.span.id, Math.min(400, (settled.current ? 0 : 60) + stagger++ * STAGGER_MS));
  }
  useLayoutEffect(() => {
    settled.current = true;
    const seen = new Set(allRows.filter((r) => r.leaving === undefined).map((r) => r.span.id));
    for (const id of [...delays.current.keys()]) if (!seen.has(id)) delays.current.delete(id);
  });

  // Roving focus: exactly one row is in the tab order.
  const [focusId, setFocusId] = useState(root.id);
  const findRow = (id: string) => allRows.find((r) => r.span.id === id);
  let focusableId = focusId;
  for (let row = findRow(focusableId); row && (row.hidden || row.leaving !== undefined); row = findRow(row.parentId!))
    focusableId = row.parentId ?? root.id;
  if (!visibleRows.some((r) => r.span.id === focusableId)) focusableId = visibleRows[0]?.span.id ?? root.id;

  const focusRow = (row?: RowState) => {
    if (!row) return;
    setFocusId(row.span.id);
    rowEls.current.get(row.span.id)?.focus();
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>, row: RowState) => {
    if (e.target !== e.currentTarget) return;
    const index = visibleRows.findIndex((r) => r.span.id === row.span.id);
    const hasChildren = (row.span.children ?? []).length > 0;
    const isFolded = folded.includes(row.span.id);
    const actions: Record<string, () => void> = {
      ArrowDown: () => focusRow(visibleRows[index + 1]),
      ArrowUp: () => focusRow(visibleRows[index - 1]),
      Home: () => focusRow(visibleRows[0]),
      End: () => focusRow(visibleRows[visibleRows.length - 1]),
      ArrowRight: () => (hasChildren && isFolded ? toggleFold(row.span.id) : hasChildren ? focusRow(visibleRows[index + 1]) : undefined),
      ArrowLeft: () => (hasChildren && !isFolded ? toggleFold(row.span.id) : focusRow(findRow(row.parentId!))),
      Enter: () => setOpen(openIdValue === row.span.id ? null : row.span.id),
      " ": () => setOpen(openIdValue === row.span.id ? null : row.span.id),
      Escape: () => openIdValue && setOpen(null),
    };
    const action = actions[e.key];
    if (action) {
      e.preventDefault();
      action();
    }
  };

  // The details window closes with a short fade before it unmounts.
  const [closingSpan, setClosingSpan] = useState<TraceSpan | undefined>(undefined);
  const prevOpen = useRef<TraceSpan | undefined>(undefined);
  useLayoutEffect(() => {
    const prev = prevOpen.current;
    prevOpen.current = openSpan;
    if (prev && !openSpan && !prefersReducedMotion()) {
      setClosingSpan(prev);
      const t = window.setTimeout(() => setClosingSpan(undefined), 170);
      return () => window.clearTimeout(t);
    }
    if (openSpan) setClosingSpan(undefined);
  }, [openSpan?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const popSpan = openSpan ?? closingSpan;

  useEffect(() => {
    if (!openSpan) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!popRef.current?.contains(target) && !rowsRef.current?.contains(target)) setOpen(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  });

  // The details window opens from the row's bar and stays inside the body.
  useLayoutEffect(() => {
    const pop = popRef.current;
    const body = bodyRef.current;
    const anchor = popSpan ? rowEls.current.get(popSpan.id) : undefined;
    if (!pop || !body || !anchor) return;
    const bodyRect = body.getBoundingClientRect();
    const scale = body.offsetWidth ? bodyRect.width / body.offsetWidth : 1;
    const rowRect = anchor.getBoundingClientRect();
    const barRect = anchor.querySelector("[data-bar]")?.getBoundingClientRect();
    const popW = pop.offsetWidth;
    const popH = pop.offsetHeight;
    const rowH = anchor.offsetHeight || 1;
    const top = (rowRect.top - bodyRect.top) / scale;
    const bottom = (rowRect.bottom - bodyRect.top) / scale + 6;
    const rowsTop = rowsRef.current ? (rowsRef.current.getBoundingClientRect().top - bodyRect.top) / scale + 4 : 0;
    const above = top - popH - 6;
    const snapped = rowsTop + Math.floor((above - rowsTop) / rowH) * rowH;
    const y = snapped >= rowsTop ? snapped : above;
    const finalY = bottom + popH > body.offsetHeight + 24 && y > 0 ? y : bottom;
    const barX = barRect ? (barRect.left - bodyRect.left) / scale : 8;
    pop.style.left = `${Math.max(8, Math.min(barX, body.offsetWidth - popW - 8))}px`;
    pop.style.top = `${finalY}px`;
    pop.dataset.side = finalY === snapped ? "above" : "below";
  });

  const api = useRef<RowApi>(null);
  api.current = {
    click: (id) => {
      setFocusId(id);
      setOpen(openIdValue === id ? null : id);
    },
    fold: (id) => {
      setFocusId(id);
      toggleFold(id);
    },
    focus: (id) => setFocusId(id),
    key: (e, id) => {
      const row = findRow(id);
      if (row && row.leaving === undefined) onKeyDown(e, row);
    },
    el: (id, el) => {
      if (el) rowEls.current.set(id, el);
      else rowEls.current.delete(id);
    },
  };

  const renderPop = (span: TraceSpan) => {
    const hasChildren = (span.children ?? []).length > 0;
    const [tIn, tOut] = totalTokens(span);
    const cost = hasChildren ? totalCost(span) : span.cost;
    const stats: [string, string][] = [
      ["Duration", formatDuration(durationOf(span))],
      ["Started", `+${formatDuration(span.start)}`],
      ...(cost !== undefined && cost > 0 ? ([["Cost", formatCost(cost)]] as [string, string][]) : []),
      ...(tIn > 0 ? ([["Tokens in", formatTokens(tIn)]] as [string, string][]) : []),
      ...(tOut > 0 ? ([["Tokens out", formatTokens(tOut)]] as [string, string][]) : []),
      ...(hasChildren ? ([["Spans", formatInt(flattenSpans(span).length - 1)]] as [string, string][]) : []),
    ];
    return (
      <div
        ref={popRef}
        className="ui-trwc__pop"
        role="dialog"
        aria-label={`${span.name} details`}
        data-closing={openSpan ? undefined : ""}
        data-kind={span.kind}
        data-status={span.status}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            setOpen(null);
            rowEls.current.get(span.id)?.focus();
          }
        }}
      >
        <div className="ui-trwc__pop-head">
          <span className="ui-trwc__icon" data-logo={span.icon ? "" : undefined}>
            {span.icon ?? <span className="ui-trwc__swatch" />}
          </span>
          <span className="ui-trwc__pop-who">
            <span className="ui-trwc__pop-name" dir="auto">
              {span.name}
            </span>
            <span className="ui-trwc__pop-kind">
              {KIND_LABEL[span.kind]}
              {span.model ? ` · ${span.model}` : span.detail ? ` · ${span.detail}` : ""}
            </span>
          </span>
          <span className="ui-trwc__pill" data-status={span.status}>
            {STATUS_LABEL[span.status]}
          </span>
          <button
            type="button"
            className="ui-trwc__close"
            aria-label="Close details"
            onClick={() => {
              setOpen(null);
              rowEls.current.get(span.id)?.focus();
            }}
          >
            <CloseIcon />
          </button>
        </div>
        <dl className="ui-trwc__pop-stats">
          {stats.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {span.error && (
          <p className="ui-trwc__pop-error">
            <WarningIcon />
            <span className="ui-trwc__pop-error-text" dir="auto">
              {span.error}
            </span>
          </p>
        )}
        {span.input && (
          <div className="ui-trwc__pop-io">
            <span>Input</span>
            <p dir="auto">{span.input}</p>
          </div>
        )}
        {span.output && (
          <div className="ui-trwc__pop-io">
            <span>Output</span>
            <p dir="auto">{span.output}</p>
          </div>
        )}
      </div>
    );
  };

  const calls = allSpans.filter((s) => s.kind === "llm" || s.kind === "tool");
  const [tokensIn, tokensOut] = totalTokens(root);
  const errorCount = allSpans.filter((s) => s.status === "failed").length;
  const finishedCalls = calls.filter((s) => s.status !== "running" && s.end !== undefined);
  const slowest = markSlowest && finishedCalls.length > 1 ? finishedCalls.reduce((a, b) => (durationOf(b) > durationOf(a) ? b : a)) : undefined;
  const rootStatus =
    root.status === "running" || anyRunning ? "running" : root.status === "failed" ? "failed" : "done";

  // Rows with work still going on, for the live clock in their bars.
  const activeIds = new Set<string>();
  const collectActive = (span: TraceSpan): boolean => {
    let active = span.status === "running";
    for (const child of span.children ?? []) if (collectActive(child)) active = true;
    if (active) activeIds.add(span.id);
    return active;
  };
  collectActive(root);

  const stats = [
    { label: "Duration", value: formatDuration(durationOf(root)), live: rootStatus === "running" },
    { label: "Cost", value: formatCost(totalCost(root)), live: rootStatus === "running" },
    { label: "Tokens", value: formatTokens(tokensIn + tokensOut), live: rootStatus === "running" },
    { label: "LLM calls", value: formatInt(allSpans.filter((s) => s.kind === "llm").length), live: false },
    { label: "Tool calls", value: formatInt(allSpans.filter((s) => s.kind === "tool").length), live: false },
    { label: "Errors", value: formatInt(errorCount), kind: errorCount ? "failed" : undefined, live: false },
  ];
  const ticksRender = [
    ...ticks.map((v) => ({ v, leaving: false })),
    ...leavingTicks.filter((t) => !ticks.includes(t)).map((v) => ({ v, leaving: true })),
  ];

  return (
    <div
      ref={rootRef}
      className={["ui-trwc", className].filter(Boolean).join(" ")}
      data-live={rootStatus === "running" ? "" : undefined}
      style={{ "--ui-trwc-at": nowMs } as Vars}
    >
      <header className="ui-trwc__bar-head">
        <span className="ui-trwc__spark">
          <SparkIcon />
        </span>
        <span className="ui-trwc__heading" title={title}>
          {title}
        </span>
        <span className="ui-trwc__task" dir="auto">
          {root.input ?? root.name}
        </span>
        <span className="ui-trwc__pill" data-status={rootStatus} aria-live="polite">
          {rootStatus === "running" && <span className="ui-trwc__pulse" aria-hidden="true" />}
          {rootStatus === "running" ? "Live" : STATUS_LABEL[rootStatus]}
        </span>
      </header>
      <div className="ui-trwc__card">
        <dl className="ui-trwc__stats">
          {stats.map((s) => (
            <div key={s.label} className="ui-trwc__stat" data-kind={s.kind}>
              <dt>{s.label}</dt>
              <dd>
                <span className="ui-trwc__amount" data-live={s.live ? "" : undefined}>
                  {s.value}
                </span>
              </dd>
            </div>
          ))}
        </dl>
        <div ref={bodyRef} className="ui-trwc__body">
          <div ref={layerRef} className="ui-trwc__layer" aria-hidden="true">
            {ticksRender.map(({ v, leaving }) => (
              <span
                key={v}
                className="ui-trwc__tick"
                data-zero={v === 0 ? "" : undefined}
                data-leaving={leaving ? "" : undefined}
                style={{ "--v": v } as Vars}
              >
                <span>{formatTick(v)}</span>
              </span>
            ))}
            {rootStatus === "running" && <span className="ui-trwc__now" />}
          </div>
          <div className="ui-trwc__axis" aria-hidden="true">
            <span>Span</span>
          </div>
          <div ref={rowsRef} className="ui-trwc__rows" role="tree" aria-label={title}>
            {allRows.map((row) => (
              <Row
                key={row.leaving === undefined ? row.span.id : `${row.span.id}~out`}
                span={row.span}
                depth={row.depth}
                hidden={row.hidden}
                leaving={row.leaving}
                folded={(row.span.children ?? []).length > 0 && folded.includes(row.span.id)}
                open={openIdValue === row.span.id}
                focusable={!row.hidden && row.leaving === undefined && focusableId === row.span.id}
                slowest={slowest?.id === row.span.id}
                now={activeIds.has(row.span.id) ? nowMs : undefined}
                range={range}
                trackW={trackW}
                delay={delays.current.get(row.span.id) ?? 0}
                formatCost={formatCost}
                on={api}
              />
            ))}
          </div>
          {popSpan && renderPop(popSpan)}
        </div>
      </div>
    </div>
  );
}
