"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import "./index.css";
import { AgentMark, ChevronIcon, CloseIcon, GithubIcon, GeminiMark, ClaudeMark, LinearIcon, NotionIcon, OpenAIMark, RetryIcon, RunIcon, SearchIcon, ShellIcon } from "./icons";

export type FlameKind = "agent" | "llm" | "tool";
export type FlameStatus = "running" | "failed" | "done";
export type FlameMetric = "time" | "tokens" | "cost";

export type FlameNode = {
  id: string;
  name: string;
  kind: FlameKind;
  start: number;
  end?: number;
  status?: FlameStatus;
  tokens?: number;
  cost?: number;
  model?: string;
  tool?: string;
  detail?: string;
  error?: string;
  icon?: ReactNode;
  color?: string;
  children?: FlameNode[];
};

export type AgentFlameGraphProps = {
  root: FlameNode;
  now?: number;
  startedAt?: number;
  metric?: FlameMetric;
  defaultMetric?: FlameMetric;
  onMetricChange?: (metric: FlameMetric) => void;
  zoomId?: string | null;
  defaultZoomId?: string | null;
  onZoomChange?: (id: string | null) => void;
  query?: string;
  defaultQuery?: string;
  onQueryChange?: (query: string) => void;
  onRetry?: (block: FlameNode) => void;
  title?: string;
  rootLabel?: string;
  formatCost?: (amount: number) => string;
  className?: string;
};

type Flat = {
  node: FlameNode;
  depth: number;
  parentId: string | null;
  chain: string[];
  selfDur: number;
  totalDur: number;
  selfTokens: number;
  totalTokens: number;
  selfCost: number;
  totalCost: number;
  offset: number;
  value: number;
  row: number;
  x: number;
  w: number;
  visible?: boolean;
  ancestor?: boolean;
  off?: boolean;
};

const pad = (n: number) => String(n).padStart(2, "0");
const finite = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

function duration(ms: number): string {
  const t = Math.max(0, Math.round(ms));
  if (t < 1000) return `${t}ms`;
  if (t < 60000) return `${(t / 1000).toFixed(1)}s`;
  const m = Math.floor(t / 60000);
  if (m < 60) return `${m}m ${pad(Math.floor((t % 60000) / 1000))}s`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${pad(m % 60)}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

function compact(n: number): string {
  const v = Math.max(0, finite(n));
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (v >= 1000) return `${(v / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(Math.round(v));
}

function defaultCost(amount: number): string {
  const v = finite(amount);
  const abs = Math.abs(v);
  const out = abs > 0 && abs < 0.005 ? "<$0.01" : `$${abs < 10 ? abs.toFixed(2) : Math.round(abs).toLocaleString("en-US")}`;
  return v < 0 && out !== "$0.00" ? `-${out}` : out;
}

const kindLabel: Record<FlameKind, string> = { agent: "Agent", llm: "LLM call", tool: "Tool call" };
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function niceStep(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 1;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const steps = [1, 2, 3, 5, 10];
  const norm = raw / mag;
  const pick = steps.find((s) => s >= norm) ?? 100;
  return pick * mag;
}

function buildFlat(root: FlameNode, now: number): { list: Flat[]; byId: Map<string, Flat> } {
  const list: Flat[] = [];
  const byId = new Map<string, Flat>();
  const walk = (node: FlameNode, depth: number, parentId: string | null, chain: string[], parentOffset: number): number => {
    const end = node.end ?? (node.status === "running" ? now : node.start);
    const children = node.children ?? [];
    // An agent's own time is the sliver before its first child; the rest belongs to the tree.
    const selfDur = node.kind === "agent" && children.length
      ? Math.max(0, finite(children[0].start) - finite(node.start))
      : Math.max(0, finite(end) - finite(node.start));
    const selfTokens = Math.max(0, finite(node.tokens));
    const selfCost = Math.max(0, finite(node.cost));
    let totalDur = Math.max(selfDur, Math.max(0, finite(end) - finite(node.start)));
    let totalTokens = selfTokens;
    let totalCost = selfCost;
    // Children come after the node's own call in the metric axis.
    const ownOffset = parentOffset;
    const flat: Flat = {
      node, depth, parentId, chain, selfDur, totalDur, selfTokens, totalTokens, selfCost, totalCost,
      offset: ownOffset, value: selfDur, row: 0, x: 0, w: 0,
    };
    list.push(flat);
    byId.set(node.id, flat);
    let cursor = ownOffset + (node.kind === "agent" ? 0 : selfDur);
    for (const child of children) {
      const childDur = walk(child, depth + 1, node.id, [...chain, node.id], cursor);
      cursor += childDur;
      totalDur = Math.max(totalDur, finite(child.end ?? (child.status === "running" ? now : child.start)) - finite(node.start));
      totalTokens += byId.get(child.id)?.totalTokens ?? 0;
      totalCost += byId.get(child.id)?.totalCost ?? 0;
    }
    flat.totalDur = totalDur;
    flat.totalTokens = totalTokens;
    flat.totalCost = totalCost;
    return totalDur;
  };
  walk(root, 0, null, [], 0);
  return { list, byId };
}

function useControlled<T>(controlled: T | undefined, uncontrolled: T, onChange?: (value: T) => void) {
  const [internal, setInternal] = useState(uncontrolled);
  const value = controlled !== undefined ? controlled : internal;
  const set = useCallback((next: T) => {
    if (controlled === undefined) setInternal(next);
    onChange?.(next);
  }, [controlled, onChange]);
  return [value, set] as const;
}

export function AgentFlameGraph({
  root,
  now: nowProp,
  startedAt,
  metric: metricProp,
  defaultMetric = "time",
  onMetricChange,
  zoomId: zoomProp,
  defaultZoomId = null,
  onZoomChange,
  query: queryProp,
  defaultQuery = "",
  onQueryChange,
  onRetry,
  title = "Run",
  rootLabel = "Run",
  formatCost = defaultCost,
  className,
}: AgentFlameGraphProps) {
  const [metric, setMetric] = useControlled<FlameMetric>(metricProp, defaultMetric, onMetricChange);
  const [zoomId, setZoomId] = useControlled<string | null>(zoomProp, defaultZoomId, onZoomChange);
  const [query, setQuery] = useControlled<string>(queryProp, defaultQuery, onQueryChange);
  const [ready, setReady] = useState(false);
  const [moving, setMoving] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const [finding, setFinding] = useState(false);
  const [width, setWidth] = useState(700);
  const [tipKey, setTipKey] = useState<string | null>(null);
  const [tipPinned, setTipPinned] = useState(false);
  const [tipPos, setTipPos] = useState({ left: 0, top: 0, side: "below" as "above" | "below" });
  const [focusKey, setFocusKey] = useState<string | null>(null);

  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const blockRefs = useRef(new Map<string, HTMLDivElement>());
  const moveTimer = useRef<number | undefined>(undefined);
  const [tick, setTick] = useState(() => Date.now());

  useEffect(() => {
    if (nowProp !== undefined || startedAt === undefined) return;
    const id = window.setInterval(() => setTick(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [nowProp, startedAt]);

  const now = nowProp ?? (startedAt != null ? Math.max(0, tick - startedAt) : Math.max(0, finite(root.end ?? root.start)));

  useEffect(() => {
    const raf = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    const view = viewRef.current;
    if (!host || !view) return;
    const measure = () => {
      setWidth(Math.max(120, view.clientWidth));
      setNarrow(host.clientWidth < 560);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(host);
    ro.observe(view);
    return () => ro.disconnect();
  }, []);

  const flashMove = useCallback(() => {
    setMoving(true);
    window.clearTimeout(moveTimer.current);
    moveTimer.current = window.setTimeout(() => setMoving(false), 470);
  }, []);
  useEffect(() => () => window.clearTimeout(moveTimer.current), []);

  const { list, byId } = useMemo(() => buildFlat(root, now), [root, now]);
  const rootFlat = byId.get(root.id)!;
  const zoomFlat = (zoomId && byId.get(zoomId)) || rootFlat;

  // Ancestors of the zoomed block keep a quiet full-width context strip.
  const zoomChain = useMemo(() => new Set(zoomFlat.chain), [zoomFlat]);
  const inZoom = useCallback((f: Flat) => zoomFlat.node.id === root.id || f.node.id === zoomFlat.node.id || f.chain.includes(zoomFlat.node.id), [zoomFlat, root.id]);

  const valueOf = useCallback((f: Flat): number => {
    if (metric === "time") return f.node.kind === "agent" ? f.totalDur : f.selfDur;
    if (metric === "tokens") return f.node.kind === "agent" ? f.totalTokens : f.selfTokens;
    return f.node.kind === "agent" ? f.totalCost : f.selfCost;
  }, [metric]);

  // Absolute offset on the metric axis (time uses real starts so parallel work overlaps).
  const absOffset = useCallback((f: Flat): number => {
    if (metric === "time") return finite(f.node.start) - finite(root.start);
    return f.offset;
  }, [metric, root.start]);

  const zoomValue = valueOf(zoomFlat);
  const nowValue = metric === "time"
    ? Math.max(0, now - finite(zoomFlat.node.start))
    : metric === "tokens" ? zoomFlat.totalTokens : zoomFlat.totalCost;
  const span = Math.max(zoomValue, nowValue) * 1.2 || 1;
  const scale = width / span;

  const laidOut = useMemo(() => {
    return list.map((f) => {
      const ancestor = zoomFlat.node.id !== root.id && f.depth < zoomFlat.depth && zoomChain.has(f.node.id);
      const visible = inZoom(f) || ancestor;
      const offset = ancestor ? 0 : absOffset(f) - absOffset(zoomFlat);
      const row = zoomFlat.node.id === root.id
        ? f.depth
        : ancestor ? 0 : Math.max(1, f.depth - zoomFlat.depth + 1);
      const val = valueOf(f);
      return {
        ...f,
        row,
        x: offset * scale,
        w: (ancestor ? zoomValue : val) * scale,
        visible,
        ancestor,
        off: !visible,
      };
    });
  }, [list, zoomFlat, root.id, zoomChain, inZoom, absOffset, scale, valueOf, zoomValue]);

  const maxRow = laidOut.reduce((m, f) => (f.off ? m : Math.max(m, f.row + 1)), 1);
  const layerHeight = Math.max(maxRow * 22, 100);

  const norm = query.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!norm) return new Set<string>();
    const out = new Set<string>();
    for (const f of list) {
      const { node } = f;
      const hay = [node.name, node.kind === "agent" ? "" : node.model, node.kind === "agent" ? "" : node.tool, node.kind === "agent" ? "" : node.detail]
        .filter(Boolean).join(" ").toLowerCase();
      if (hay.includes(norm)) out.add(node.id);
    }
    return out;
  }, [list, norm]);

  const matchedValue = laidOut.filter((f) => matches.has(f.node.id)).reduce((sum, f) => sum + valueOf(f), 0);
  const allValue = valueOf(zoomFlat);
  const share = allValue > 0 ? Math.round((matchedValue / allValue) * 100) : 0;
  const countText = norm ? `${matches.size} ${matches.size === 1 ? "match" : "matches"} · ${share}% of ${metric}` : "";

  const ticks = useMemo(() => {
    const raw = span / 5;
    // Time ticks stay on round 10s marks as the run grows, like the original.
    const step = metric === "time" && raw >= 10_000 ? Math.max(10_000, Math.round(raw / 10_000) * 10_000) : niceStep(raw);
    const out: { value: number; x: number; label: string }[] = [];
    for (let i = 0; i * step <= span * 1.001 && i < 12; i++) {
      const v = i * step;
      let label: string;
      if (metric === "time") label = v === 0 ? "0" : duration(v).replace(/\.0s$/, "s").replace(/ 00s$/, "");
      else if (metric === "tokens") label = v === 0 ? "0" : compact(v);
      else label = v === 0 ? "0" : formatCost(v);
      out.push({ value: v, x: v * scale, label });
    }
    return out;
  }, [span, scale, metric, formatCost]);

  const nowX = metric === "time" ? clamp((now - finite(zoomFlat.node.start)) * scale, 0, width + 2) : width;

  const labelFor = (f: Flat) => (metric === "time" ? duration(valueOf(f)) : metric === "tokens" ? compact(valueOf(f)) : formatCost(valueOf(f)));
  const nameShown = (w: number) => w >= 40;

  const setZoom = useCallback((id: string | null) => {
    flashMove();
    setZoomId(id);
    setTipKey(null);
    setTipPinned(false);
  }, [flashMove, setZoomId]);

  const setMetricAndMove = useCallback((m: FlameMetric) => {
    flashMove();
    setMetric(m);
  }, [flashMove, setMetric]);

  // ---- detail card -------------------------------------------------------
  const tipFlat = tipKey ? laidOut.find((f) => f.node.id === tipKey && !f.off) ?? null : null;

  useLayoutEffect(() => {
    if (!tipFlat || !tipRef.current) return;
    const anchor = blockRefs.current.get(tipFlat.node.id);
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const h = tipRef.current.offsetHeight;
    const side: "above" | "below" = r.top - h - 10 > 8 ? "above" : "below";
    setTipPos({
      left: clamp(r.left, 8, Math.max(8, window.innerWidth - 288)),
      top: side === "above" ? r.top - h - 8 : Math.min(r.bottom + 8, window.innerHeight - h - 8),
      side,
    });
  }, [tipFlat, tipPos.left, tipKey]);

  const showTip = useCallback((id: string, pinned = false) => {
    setTipKey(id);
    setTipPinned(pinned);
  }, []);
  const hideTip = useCallback(() => {
    if (!tipPinned) setTipKey(null);
  }, [tipPinned]);

  const retryButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (tipFlat && tipPinned && tipFlat.node.status === "failed" && onRetry) retryButtonRef.current?.focus();
  }, [tipFlat, tipPinned, onRetry]);

  // ---- keyboard tree navigation ------------------------------------------
  const visibleRows = useMemo(() => laidOut.filter((f) => !f.off).sort((a, b) => a.row - b.row || a.x - b.x), [laidOut]);

  const moveFocus = (flat: Flat) => {
    setFocusKey(flat.node.id);
    blockRefs.current.get(flat.node.id)?.focus();
    showTip(flat.node.id, true);
  };

  const handleBlockKey = (event: KeyboardEvent<HTMLDivElement>, flat: Flat) => {
    const { key } = event;
    if (key === "Escape" || key === "Backspace") {
      event.preventDefault();
      const parent = flat.parentId ? byId.get(flat.parentId) : null;
      setZoom(parent && parent.node.id !== root.id ? parent.node.id : null);
      return;
    }
    if (key === "r" || key === "R") {
      if (flat.node.status === "failed" && onRetry) { event.preventDefault(); onRetry(flat.node); }
      return;
    }
    if (key === "Enter" || key === " ") {
      event.preventDefault();
      setZoom(flat.node.id === zoomFlat.node.id ? (flat.parentId && flat.parentId !== root.id ? flat.parentId : null) : flat.node.id);
      return;
    }
    if (key === "Tab" && tipFlat && tipFlat.node.id === flat.node.id && tipFlat.node.status === "failed" && onRetry) {
      event.preventDefault();
      retryButtonRef.current?.focus();
      return;
    }
    if (key === "Home") { event.preventDefault(); moveFocus(zoomFlat); return; }
    if (key === "ArrowLeft" || key === "ArrowRight") {
      event.preventDefault();
      const same = visibleRows.filter((f) => f.row === flat.row);
      const i = same.findIndex((f) => f.node.id === flat.node.id);
      const next = same[i + (key === "ArrowLeft" ? -1 : 1)];
      if (next) moveFocus(next);
      return;
    }
    if (key === "ArrowUp" || key === "ArrowDown") {
      event.preventDefault();
      const i = visibleRows.findIndex((f) => f.node.id === flat.node.id);
      if (key === "ArrowUp") {
        const parent = flat.parentId ? byId.get(flat.parentId) : null;
        const target = parent && !parent.off ? parent : [...visibleRows.slice(0, i)].reverse().find((f) => f.row < flat.row);
        if (target) moveFocus(target);
      } else {
        const target = visibleRows.slice(i + 1).find((f) => f.row === flat.row + 1 && f.chain.includes(flat.node.id))
          ?? visibleRows.slice(i + 1).find((f) => f.row > flat.row);
        if (target) moveFocus(target);
      }
    }
  };

  const metricIndex = metric === "time" ? 0 : metric === "tokens" ? 1 : 2;
  const metricOptions: FlameMetric[] = ["time", "tokens", "cost"];
  const handleSwitchKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? 2 : clamp(metricIndex + (event.key === "ArrowRight" ? 1 : -1), 0, 2);
    setMetricAndMove(metricOptions[next]);
    (event.currentTarget.parentElement?.querySelectorAll("button")[next] as HTMLButtonElement | undefined)?.focus();
  };

  const crumbs = useMemo(() => {
    const chain = zoomFlat.node.id === root.id
      ? [{ flat: rootFlat, label: rootLabel }]
      : [...zoomFlat.chain.map((id) => byId.get(id)!).filter(Boolean).map((f, i) => ({ flat: f, label: i === 0 ? rootLabel : f.node.name })), { flat: zoomFlat, label: zoomFlat.node.name }];
    return chain;
  }, [zoomFlat, rootFlat, root.id, rootLabel, byId]);

  const rootRunning = root.status === "running";
  const rootTokens = rootFlat.totalTokens;
  const rootCost = rootFlat.totalCost;
  const totalText = `${duration(now - finite(root.start))} · ${compact(rootTokens)} tokens · ${formatCost(rootCost)}`;
  const switchStyle = { "--ui-afgc-i": metricIndex } as CSSProperties;
  const chartStyle = { "--ui-afgc-rows": 10 } as CSSProperties;

  const crumbIcon = (f: Flat) => f.node.id === root.id
    ? <RunIcon />
    : f.node.kind === "agent" ? <AgentMark id={f.node.id} busy={f.node.status === "running"} />
    : <span className="ui-afgc__logo">{f.node.icon ?? (f.node.kind === "llm" ? <ClaudeMark /> : <span className="ui-afgc__swatch" />)}</span>;

  return (
    <div
      ref={hostRef}
      className={`ui-afgc${className ? ` ${className}` : ""}`}
      data-ready={ready ? "" : undefined}
      data-moving={moving ? "" : undefined}
      data-narrow={narrow ? "" : undefined}
      data-finding={finding ? "" : undefined}
    >
      <div className="ui-afgc__top">
        <div className="ui-afgc__heading">
          <span className="ui-afgc__title-line">
            <span className="ui-afgc__title" dir="auto">{title}</span>
            {rootRunning && <span className="ui-afgc__badge" data-status="running"><span className="ui-afgc__pulse" aria-hidden="true" />Live</span>}
          </span>
          <span className="ui-afgc__total" data-live={rootRunning ? "" : undefined}>{totalText}</span>
        </div>
        <div className="ui-afgc__switch" role="radiogroup" aria-label="Size blocks by" style={switchStyle}>
          <span className="ui-afgc__thumb" aria-hidden="true" />
          {(["Time", "Tokens", "Cost"] as const).map((label, i) => (
            <button
              key={label}
              type="button"
              role="radio"
              className="ui-afgc__opt"
              aria-checked={metricIndex === i}
              tabIndex={metricIndex === i ? 0 : -1}
              onClick={() => setMetricAndMove(metricOptions[i])}
              onKeyDown={handleSwitchKey}
            >{label}</button>
          ))}
        </div>
        <span className="ui-afgc__rule" aria-hidden="true" />
        <nav className="ui-afgc__crumbs" aria-label="Zoom path">
          {crumbs.map((crumb, i) => (
            <span className="ui-afgc__crumb-item" data-first={i === 0 ? "" : undefined} key={crumb.flat.node.id}>
              {i > 0 && <span className="ui-afgc__sep" aria-hidden="true"><ChevronIcon /></span>}
              <button
                type="button"
                className="ui-afgc__crumb"
                data-kind={crumb.flat.node.kind}
                aria-current={i === crumbs.length - 1 ? "location" : undefined}
                onClick={() => i < crumbs.length - 1 && setZoom(crumb.flat.node.id === root.id ? null : crumb.flat.node.id)}
              >
                <span className="ui-afgc__crumb-icon" aria-hidden="true">{crumbIcon(crumb.flat)}</span>
                <span className="ui-afgc__crumb-text" dir="auto">{crumb.label}</span>
              </button>
            </span>
          ))}
          <span className="ui-afgc__hint">Click a block to zoom in</span>
        </nav>
        <div className="ui-afgc__tools">
          <span className="ui-afgc__count" role="status">{countText}</span>
          {narrow && !finding && <button type="button" className="ui-afgc__find" aria-label="Search blocks" onClick={() => setFinding(true)}><SearchIcon /></button>}
          <label className="ui-afgc__search">
            <SearchIcon />
            <input
              placeholder="Search"
              aria-label="Search blocks"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onBlur={() => !query && setFinding(false)}
            />
            {query && <button type="button" className="ui-afgc__clear" aria-label="Clear search" onClick={() => setQuery("")}><CloseIcon /></button>}
          </label>
        </div>
      </div>

      <div className="ui-afgc__chart" style={chartStyle}>
        <div className="ui-afgc__grid" aria-hidden="true">
          {ticks.map((tick) => <span className="ui-afgc__tick" data-zero={tick.value === 0 ? "" : undefined} key={`${metric}:${tick.value}`} style={{ transform: `translateX(${tick.x}px)` }}><span>{tick.label}</span></span>)}
          <span className="ui-afgc__now" style={{ transform: `translateX(${nowX}px)` }} />
        </div>
        <div className="ui-afgc__view" ref={viewRef}>
          <div className="ui-afgc__layer" role="tree" aria-label={`${title} – ${zoomFlat.node.name}`} style={{ height: layerHeight }}>
            {laidOut.map((f) => {
              const { node } = f;
              const w = Math.max(0, f.w);
              const label = nameShown(w);
              const hasValue = w >= 150;
              const isMatch = matches.has(node.id);
              const icon = node.kind === "agent" ? <AgentMark id={node.id} busy={node.status === "running"} /> : <span className="ui-afgc__logo">{node.icon ?? (
                node.kind === "llm" ? <ClaudeMark />
                  : node.name.startsWith("linear") ? <LinearIcon />
                  : node.name.startsWith("notion") ? <NotionIcon />
                  : node.name.startsWith("github") ? <GithubIcon />
                  : node.name.includes("gpt") ? <OpenAIMark />
                  : node.name.includes("gemini") ? <GeminiMark />
                  : <ShellIcon />
              )}</span>;
              const style: CSSProperties = {
                transform: `translate(${f.x}px, ${f.row * 22}px)`,
                width: `${w}px`,
                animationDelay: `${f.row * 55}ms`,
              };
              return (
                <div
                  key={node.id}
                  ref={(el) => { if (el) blockRefs.current.set(node.id, el); else blockRefs.current.delete(node.id); }}
                  data-afgc-key={node.id}
                  className="ui-afgc__block"
                  role="treeitem"
                  aria-level={f.depth + 1}
                  aria-selected={focusKey === node.id}
                  aria-current={node.id === root.id ? "true" : undefined}
                  aria-label={`${node.name}, ${kindLabel[node.kind]}, ${node.status === "running" ? "running, " : node.status === "failed" ? "failed, " : ""}${duration(node.kind === "agent" ? f.totalDur : f.selfDur)}${f.totalTokens ? `, ${compact(f.totalTokens)} tokens` : ""}${f.totalCost ? `, ${formatCost(f.totalCost)}` : ""}`}
                  tabIndex={focusKey === node.id || (!focusKey && node.id === zoomFlat.node.id) ? 0 : -1}
                  data-kind={node.kind}
                  data-status={node.status ?? "done"}
                  data-label={label ? "" : undefined}
                  data-value={hasValue ? "" : undefined}
                  data-off={f.off ? "" : undefined}
                  data-ctx={f.ancestor ? "" : undefined}
                  data-dim={norm && !isMatch ? "" : undefined}
                  data-match={isMatch ? "" : undefined}
                  style={style}
                  onPointerEnter={() => !f.off && showTip(node.id)}
                  onPointerLeave={hideTip}
                  onFocus={(event) => {
                    setFocusKey(node.id);
                    if (event.currentTarget.matches(":focus-visible") && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) showTip(node.id, true);
                  }}
                  onClick={() => {
                    setFocusKey(node.id);
                    setZoom(node.id === zoomFlat.node.id ? (f.parentId && f.parentId !== root.id ? f.parentId : null) : node.id);
                    showTip(node.id, true);
                  }}
                  onKeyDown={(e) => handleBlockKey(e, f)}
                >
                  <span className="ui-afgc__in">
                    {icon}
                    <span className="ui-afgc__name" dir="auto">{node.name}</span>
                    <span className="ui-afgc__val">{labelFor(f)}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {tipFlat && (
        <div
          ref={tipRef}
          role={tipFlat.node.status === "failed" && onRetry ? "dialog" : "tooltip"}
          aria-label={tipFlat.node.status === "failed" && onRetry ? `${tipFlat.node.name} failed` : undefined}
          className="ui-afgc__tip"
          data-kind={tipFlat.node.kind}
          data-status={tipFlat.node.status ?? "done"}
          data-side={tipPos.side}
          data-actions={tipFlat.node.status === "failed" && onRetry ? "" : undefined}
          data-pinned={tipPinned ? "" : undefined}
          style={{ left: tipPos.left, top: tipPos.top }}
        >
          <div className="ui-afgc__tip-head">
            <span className="ui-afgc__tip-icon">
              {tipFlat.node.kind === "agent" ? <AgentMark id={tipFlat.node.id} busy={tipFlat.node.status === "running"} /> : <span className="ui-afgc__logo">{tipFlat.node.icon ?? (tipFlat.node.kind === "llm" ? <ClaudeMark /> : <ShellIcon />)}</span>}
            </span>
            <span className="ui-afgc__tip-who">
              <span className="ui-afgc__tip-name" dir="auto">{tipFlat.node.name}</span>
              <span className="ui-afgc__tip-kind" dir="auto">{[kindLabel[tipFlat.node.kind], tipFlat.node.model ?? tipFlat.node.tool ?? tipFlat.node.detail].filter(Boolean).join(" · ")}</span>
            </span>
            {tipFlat.node.status === "running" && <span className="ui-afgc__badge" data-status="running">Running</span>}
            {tipFlat.node.status === "failed" && <span className="ui-afgc__badge" data-status="failed">Failed</span>}
          </div>
          <dl className="ui-afgc__tip-stats">
            <div><dt>Total</dt><dd>{duration(tipFlat.node.kind === "agent" ? tipFlat.totalDur : tipFlat.selfDur)}</dd></div>
            <div><dt>Self</dt><dd>{duration(tipFlat.selfDur)}{tipFlat.totalDur > 0 && <span className="ui-afgc__tip-share"> · {Math.round((tipFlat.selfDur / tipFlat.totalDur) * 100)}%</span>}</dd></div>
            <div><dt>Tokens</dt><dd>{tipFlat.totalTokens ? compact(tipFlat.totalTokens) : "–"}</dd></div>
            <div><dt>Cost</dt><dd>{tipFlat.totalCost ? formatCost(tipFlat.totalCost) : "–"}</dd></div>
          </dl>
          {tipFlat.node.error && <p className="ui-afgc__tip-error" dir="auto">{tipFlat.node.error}</p>}
          {tipFlat.node.detail && <p className="ui-afgc__tip-detail" dir="auto">{tipFlat.node.detail}</p>}
          {tipFlat.node.status === "failed" && onRetry && (
            <div className="ui-afgc__tip-actions">
              <button ref={retryButtonRef} type="button" className="ui-afgc__retry" onClick={() => onRetry(tipFlat.node)}><RetryIcon />Retry</button>
              <span className="ui-afgc__tip-hint" aria-hidden="true">or press <kbd>R</kbd></span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default AgentFlameGraph;
