/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import "./index.css";

/*
 * Tool Access Map – an agent in the middle with every tool it can reach around it: which ones it used,
 * which failed and which it is calling right now. Open a tool to read its calls and replay one.
 */

export type ToolCall = {
  id: string;
  status: "queued" | "running" | "waiting" | "done" | "failed";
  input: unknown;
  output?: unknown;
  error?: string;
  at?: number;
  duration?: number;
  replay?: boolean;
};
export type AgentTool = { id: string; name?: string; calls?: ToolCall[] };
export type MapAgent = {
  id: string;
  name: string;
  model?: string;
  avatar?: ReactNode;
  status: ToolCall["status"];
  task?: string;
  tools: AgentTool[];
};
export type AccessTool = { id: string; name: string; icon?: ReactNode; description?: string };
export type ToolAccessMapProps = {
  agents: MapAgent[];
  tools?: AccessTool[];
  agent?: string;
  defaultAgent?: string;
  onAgentChange?: (id: string) => void;
  onReplay?: (call: ToolCall, input: unknown, tool: AccessTool, agent: MapAgent) => void;
  formatTime?: (ms: number) => string;
  title?: string;
  className?: string;
};

const TOOL_W = 130, TOOL_H = 46, GAP = 12, CARD_W = 200, EDGE = 0;
const GLINTS: [number, number][] = [[0.28, 0.25], [0.16, 0.5], [0.07, 1]];
const CURVE = 8, NARROW_AT = 540, PANEL_MS = 340;
const EASE = "cubic-bezier(0.32, 0.72, 0.24, 1)";

const statusLabel: Record<ToolCall["status"], string> = { queued: "Queued", running: "Running", waiting: "Needs you", done: "Done", failed: "Failed" };

const pad2 = (n: number) => String(n).padStart(2, "0");
const formatClock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return s >= 3600 ? `${Math.floor(s / 3600)}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}` : `${Math.floor(s / 60)}:${pad2(s % 60)}`;
};
const formatDuration = (ms: number) => {
  if (ms < 1000) return `${Math.max(0, Math.round(ms))}ms`;
  if (ms < 10000) return `${(ms / 1000).toFixed(1)}s`;
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${pad2(s % 60)}s`;
};
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const initials = (name: string) => name.split(/\s+/).map((word) => Array.from(word.replace(/^[^\p{L}\p{N}]+/u, ""))[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
const textify = (value: unknown) => {
  if (value === undefined) return "";
  if (typeof value === "string") return value;
  try { return JSON.stringify(value, null, 2) ?? String(value); } catch { return String(value); }
};
const summarize = (value: unknown) =>
  typeof value === "string" ? value
  : value && typeof value === "object" && !Array.isArray(value)
    ? Object.entries(value).map(([key, item]) => `${key}: ${typeof item === "string" ? JSON.stringify(item) : JSON.stringify(item) ?? String(item)}`).join(", ")
    : textify(value).replace(/\s+/g, " ");

type ToolState = "blocked" | "idle" | "used" | "running" | "failed";
const stateOf = (calls: ToolCall[]): ToolState =>
  calls.some((c) => c.status === "running") ? "running" : calls.length === 0 ? "idle" : calls[calls.length - 1].status === "failed" ? "failed" : "used";

const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type Insets = { top: string; right: string; bottom: string; left: string; borderRadius: string };
const insetsFor = (panel: HTMLElement, target: HTMLElement): Insets => {
  const parent = panel.offsetParent as HTMLElement | null;
  let left = 0, top = 0;
  for (let node: HTMLElement | null = target; node && node !== parent; node = node.offsetParent as HTMLElement | null) {
    left += node.offsetLeft;
    top += node.offsetTop;
  }
  const width = parent?.clientWidth ?? 0, height = parent?.clientHeight ?? 0;
  return { top: `${top}px`, right: `${width - left - target.offsetWidth}px`, bottom: `${height - top - target.offsetHeight}px`, left: `${left}px`, borderRadius: "9px" };
};
const PANEL_INSET: Insets = { top: "8px", right: "0px", bottom: "0px", left: "0px", borderRadius: "12px" };

const HubIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M5.6 8H2.8M10.4 8h2.8M8 5.6V3M8 10.4V13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.45" />
    <rect x="5.2" y="5.2" width="5.6" height="5.6" rx="1.6" fill="currentColor" />
    <circle cx="2.2" cy="8" r="1.4" fill="currentColor" />
    <circle cx="13.8" cy="8" r="1.4" fill="currentColor" />
  </svg>
);
const Spinner = () => (
  <svg className="ui-tamc__spin" width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
    <path d="M12 3.5A8.5 8.5 0 0 1 20.5 12" stroke="currentColor" strokeLinecap="round" strokeWidth="3" />
  </svg>
);
const CheckIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M5 14L8.5 17.5L19 6.5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" />
  </svg>
);
const WarningIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
    <path d="M12 9V13" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" />
    <path d="M12 16.8V17" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.6" />
  </svg>
);
const BackIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M15 6C15 6 9 10.4189 9 12C9 13.5812 15 18 15 18" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
  </svg>
);
const ReplayIcon = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
    <path d="M2.6 3.6A4 4 0 1 1 2 6.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    <path d="M2.2 1.6v2.4h2.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const CallIcon = ({ status }: { status: ToolCall["status"] }) => (
  <span className="ui-tamc__call-icon" data-status={status}>
    {status === "running" ? <Spinner /> : status === "failed" ? <WarningIcon /> : <CheckIcon />}
  </span>
);

type ToolEntry = { tool: AccessTool & { calls?: ToolCall[] }; calls: ToolCall[]; state: ToolState };
type LayoutItem = ToolEntry & { left: boolean; k: number; top: number; x: number; d: string };

export function ToolAccessMap({
  agents,
  tools,
  agent,
  defaultAgent,
  onAgentChange,
  onReplay,
  formatTime = formatClock,
  title = "Tool access",
  className,
}: ToolAccessMapProps) {
  const [ownAgent, setOwnAgent] = useState(defaultAgent ?? agents[0]?.id);
  const activeId = agent ?? ownAgent;
  const active = agents.find((a) => a.id === activeId) ?? agents[0];
  const [open, setOpen] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState<string | null>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const lastToolRef = useRef<string | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const closingRef = useRef(false);
  const [closing, setClosing] = useState(false);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    setWidth(stage.clientWidth);
    const observer = new ResizeObserver(() => setWidth(stage.clientWidth));
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const narrow = width > 0 && width < NARROW_AT;
  const agentsRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const checkMore = () => {
    const el = agentsRef.current;
    setMore(!!el && el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  };
  useLayoutEffect(checkMore, [agents.length, width]);

  const chooseAgent = (id: string) => {
    if (id !== active?.id) {
      setOwnAgent(id);
      onAgentChange?.(id);
      setOpen(null);
      setEditValue(null);
    }
  };

  const allTools: (AccessTool & { calls?: ToolCall[] })[] = tools ?? [];
  if (!tools) {
    const merged = new Map<string, AccessTool & { calls?: ToolCall[] }>();
    for (const agentItem of agents) {
      for (const tool of agentItem.tools) {
        const existing = merged.get(tool.id);
        merged.set(tool.id, { ...tool, ...existing, name: existing?.name ?? tool.name ?? tool.id });
      }
    }
    allTools.push(...merged.values());
  }
  const entries: ToolEntry[] = allTools.map((tool) => {
    const agentTool = active?.tools.find((t) => t.id === tool.id);
    const calls = (agentTool?.calls ?? []).map((call) => ({ ...call, at: num(call.at), duration: num(call.duration) }));
    return { tool: { ...tool, ...agentTool, name: agentTool?.name ?? tool.name, calls: agentTool?.calls }, calls, state: agentTool ? stateOf(calls) : "blocked" };
  });

  const openEntry = entries.find((e) => e.tool.id === open && e.state !== "blocked");
  const reachable = entries.filter((e) => e.state !== "blocked").length;
  const totalCalls = entries.reduce((n, e) => n + e.calls.length, 0);
  const runningCount = entries.filter((e) => e.state === "running").length;
  const lastRunning = useRef(1);
  useEffect(() => { if (runningCount > 0) lastRunning.current = runningCount; }, [runningCount]);
  // Reset an open tool that the current agent can no longer reach — the upstream source ships this exact
  // effect; the setState here clears stale panel state after prop changes, not during render.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (open && !openEntry) setOpen(null); }, [open, openEntry]);
  useEffect(() => {
    if (open) backRef.current?.focus();
    else if (lastToolRef.current) {
      stageRef.current?.querySelector<HTMLElement>(`[data-tool="${CSS.escape(lastToolRef.current)}"]`)?.focus();
      lastToolRef.current = null;
    }
  }, [open]);
  const toolEl = (id: string | null) => (id ? stageRef.current?.querySelector<HTMLElement>(`[data-tool="${CSS.escape(id)}"]`) : null);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    const tool = toolEl(open);
    if (open && panel && tool && !prefersReducedMotion()) {
      closingRef.current = false;
      panel.animate([insetsFor(panel, tool), PANEL_INSET], { duration: PANEL_MS, easing: EASE });
    }
  }, [open]);

  const closePanel = () => {
    if (closingRef.current) return;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      closingRef.current = false;
      setClosing(false);
      lastToolRef.current = open;
      setOpen(null);
      setEditValue(null);
    };
    const panel = panelRef.current;
    const tool = toolEl(open);
    if (!panel || !tool || prefersReducedMotion()) return finish();
    closingRef.current = true;
    setClosing(true);
    for (const child of panel.children) child.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: "forwards" });
    const animation = panel.animate([PANEL_INSET, insetsFor(panel, tool)], { duration: PANEL_MS * 0.85, easing: EASE, fill: "forwards" });
    const fallback = setTimeout(finish, 420);
    animation.onfinish = () => { clearTimeout(fallback); finish(); };
  };

  const leftCount = Math.ceil(entries.length / 2);
  const perSide = Math.max(leftCount, entries.length - leftCount);
  const mapHeight = Math.max(perSide * TOOL_H + Math.max(0, perSide - 1) * GAP + 28, 148);
  const mapWidth = width || 680;
  const midX = mapWidth / 2;
  const midY = mapHeight / 2;
  const layout: LayoutItem[] = entries.map((entry, i) => {
    const left = i < leftCount;
    const k = left ? i : i - leftCount;
    const sideCount = left ? leftCount : entries.length - leftCount;
    const top = (mapHeight - (sideCount * TOOL_H + (sideCount - 1) * GAP)) / 2 + k * (TOOL_H + GAP);
    const from = left ? TOOL_W : mapWidth - EDGE - TOOL_W;
    const to = left ? midX - CARD_W / 2 : midX + CARD_W / 2;
    const y = top + TOOL_H / 2;
    const mid = Math.round((from + to) / 2);
    const dir = Math.sign(to - from);
    const dy = midY - y;
    const side = Math.sign(dy);
    const bend = Math.min(CURVE, Math.abs(dy) / 2, Math.abs(mid - from));
    const d = Math.abs(dy) < 1
      ? `M${from} ${y}H${to}`
      : `M${from} ${y}H${mid - dir * bend}Q${mid} ${y} ${mid} ${y + side * bend}V${midY - side * bend}Q${mid} ${midY} ${mid + dir * bend} ${midY}H${to}`;
    return { ...entry, left, k, top, x: left ? EDGE : mapWidth - EDGE - TOOL_W, d };
  });

  const calls = openEntry?.calls ?? [];
  const selected = calls.find((c) => c.id === selectedId) ?? calls[calls.length - 1];
  const editValid = (() => {
    if (editValue === null || !selected || typeof selected.input === "string") return true;
    try { JSON.parse(editValue); return true; } catch { return false; }
  })();
  const runReplay = () => {
    if (!onReplay || !selected || !openEntry || !active || !editValid || selected.status === "running") return;
    const input = editValue === null ? selected.input : typeof selected.input === "string" ? editValue : JSON.parse(editValue);
    onReplay(selected, input, openEntry.tool, active);
    setEditValue(null);
    setSelectedId(null);
  };
  const stageHeight = narrow ? 460 : Math.max(mapHeight, 320);

  return (
    <div className={["ui-tamc", className].filter(Boolean).join(" ")} data-narrow={narrow ? "" : undefined}>
      <header className="ui-tamc__head">
        <span className="ui-tamc__mark"><HubIcon /></span>
        <span className="ui-tamc__title" dir="auto">{title}</span>
        <span className="ui-tamc__live" data-on={runningCount > 0 ? "" : undefined} aria-hidden={runningCount > 0 ? undefined : true}>
          {/* Upstream reads the last nonzero count here so the badge never drops to 0 while it fades out. */}
          {/* eslint-disable-next-line react-hooks/refs */}
          <Spinner />{Math.max(runningCount, lastRunning.current)}<span className="ui-tamc__live-word"> running</span>
        </span>
        <span className="ui-tamc__sum" aria-live="polite">
          <span className="ui-tamc__sum-tools">{reachable}/{plural(entries.length, "tool")}</span>
          <span className="ui-tamc__sum-calls"><span className="ui-tamc__sum-dot">· </span>{plural(totalCalls, "call")}</span>
        </span>
      </header>

      {agents.length > 1 && (
        <div className="ui-tamc__agents" role="tablist" aria-label="Agents" ref={agentsRef} data-more={more ? "" : undefined} onScroll={checkMore}>
          {agents.map((agent) => {
            const selected = agent.id === active?.id;
            return (
              <button
                key={agent.id}
                type="button"
                role="tab"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                className="ui-tamc__agent-tab"
                onClick={() => chooseAgent(agent.id)}
                onKeyDown={(event) => {
                  const i = agents.indexOf(agent);
                  const next = event.key === "ArrowRight" ? i + 1 : event.key === "ArrowLeft" ? i - 1 : event.key === "Home" ? 0 : event.key === "End" ? agents.length - 1 : -1;
                  if (next < 0 || next >= agents.length) return;
                  event.preventDefault();
                  chooseAgent(agents[next].id);
                  (event.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
                }}
              >
                <span className="ui-tamc__tab-avatar" data-logo={agent.avatar ? "" : undefined}>{agent.avatar ?? initials(agent.name)}</span>
                <span className="ui-tamc__tab-name" dir="auto" title={agent.name}>{agent.name}</span>
              </button>
            );
          })}
        </div>
      )}

      <div ref={stageRef} className="ui-tamc__stage" role="tabpanel" aria-label={active ? `Tools of ${active.name}` : undefined} style={{ "--ui-tamc-map-h": `${open ? stageHeight : mapHeight}px` } as CSSProperties}>
        {active ? (
          <div className="ui-tamc__map" inert={open ? true : undefined} aria-hidden={open && !closing ? true : undefined}>
            {!narrow && width > 0 && (
              <svg className="ui-tamc__lines" width={mapWidth} height={mapHeight} aria-hidden="true">
                <g>
                  {layout.map((item) => <path key={item.tool.id} className="ui-tamc__base" d={item.d} pathLength={1} />)}
                </g>
                <g key={`${active.id}:fill`}>
                  {layout.filter((item) => item.state !== "blocked").map((item) => (
                    <path key={item.tool.id} className="ui-tamc__line" d={item.d} pathLength={1} style={{ "--ui-tamc-k": item.k } as CSSProperties} />
                  ))}
                  {layout.filter((item) => item.state === "running").map((item) => (
                    <g key={item.tool.id} data-state={item.state} style={{ "--ui-tamc-k": item.k } as CSSProperties}>
                      <path className="ui-tamc__line ui-tamc__line--top" d={item.d} pathLength={1} />
                      {item.state === "running" && GLINTS.map(([length, opacity]) => (
                        <path key={length} className="ui-tamc__glint" d={item.d} pathLength={1} style={{ "--ui-tamc-l": length, opacity } as CSSProperties} />
                      ))}
                    </g>
                  ))}
                </g>
                {leftCount > 0 && <circle className="ui-tamc__joint" data-on={layout.some((item) => item.left && item.state !== "blocked") ? "" : undefined} cx={midX - CARD_W / 2} cy={midY} r={3} />}
                {entries.length > leftCount && <circle className="ui-tamc__joint" data-on={layout.some((item) => !item.left && item.state !== "blocked") ? "" : undefined} cx={midX + CARD_W / 2} cy={midY} r={3} />}
              </svg>
            )}

            <div className="ui-tamc__card" data-status={active.status} style={narrow ? undefined : { left: midX - CARD_W / 2, top: midY }}>
              <div className="ui-tamc__card-body" key={active.id}>
                <div className="ui-tamc__card-top">
                  <span className="ui-tamc__avatar" data-logo={active.avatar ? "" : undefined}>{active.avatar ?? initials(active.name)}</span>
                  <span className="ui-tamc__who">
                    <span className="ui-tamc__name" dir="auto" title={active.name}>{active.name}</span>
                    {active.model && <span className="ui-tamc__model" title={active.model}>{active.model}</span>}
                  </span>
                  <span className="ui-tamc__status" data-status={active.status}>
                    {active.status === "running" && <Spinner />}{statusLabel[active.status]}
                  </span>
                </div>
                {active.task && <p className="ui-tamc__task" dir="auto" title={active.task}>{active.task}</p>}
              </div>
            </div>

            {entries.length === 0 && <p className="ui-tamc__none">No tools</p>}

            <div className="ui-tamc__tools">
              {layout.map((item, i) => {
                const last = item.calls[item.calls.length - 1];
                const blocked = item.state === "blocked";
                return (
                  <button
                    key={item.tool.id}
                    type="button"
                    className="ui-tamc__tool"
                    data-tool={item.tool.id}
                    data-state={item.state}
                    style={{
                      "--ui-tamc-k": narrow ? i : item.k,
                      "--ui-tamc-from": item.left ? "-14px 0" : "14px 0",
                      ...(narrow ? null : { left: item.x, top: item.top }),
                    } as CSSProperties}
                    aria-disabled={blocked || undefined}
                    tabIndex={blocked ? -1 : undefined}
                    aria-label={blocked ? `${item.tool.name}, no access` : `${item.tool.name}, ${item.state === "idle" ? "not used yet" : item.state === "used" ? "used" : item.state}, ${plural(item.calls.length, "call")} – open its calls`}
                    onClick={() => { if (!blocked) { setOpen(item.tool.id); setSelectedId(null); setEditValue(null); } }}
                  >
                    <span className="ui-tamc__tool-top">
                      <span className="ui-tamc__tile">{item.tool.icon ?? initials(item.tool.name).slice(0, 1)}</span>
                      <span className="ui-tamc__tool-name" dir="auto" title={item.tool.name}>{item.tool.name}</span>
                      {item.calls.length > 0 && <span className="ui-tamc__count">{item.calls.length}×</span>}
                    </span>
                    <span className="ui-tamc__tool-meta">
                      {item.state === "running" ? <span className="ui-tamc__badge" data-kind="running">Running</span>
                        : item.state === "failed" ? <span className="ui-tamc__badge" data-kind="failed">Failed</span>
                        : item.state === "used" ? `Last call ${last?.duration === undefined ? "done" : formatDuration(last.duration)}`
                        : blocked ? "No access" : "Not used yet"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="ui-tamc__empty">No agents yet</p>
        )}

        {openEntry && active && (
          <section ref={panelRef} className="ui-tamc__panel" aria-label={`Calls to ${openEntry.tool.name}`} onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); closePanel(); } }}>
            <div className="ui-tamc__panel-head">
              <button ref={backRef} type="button" className="ui-tamc__back" onClick={closePanel} aria-label="Back to the map"><BackIcon /></button>
              <span className="ui-tamc__tile">{openEntry.tool.icon ?? initials(openEntry.tool.name).slice(0, 1)}</span>
              <span className="ui-tamc__panel-name" dir="auto">{openEntry.tool.name}</span>
              {openEntry.tool.description && <span className="ui-tamc__panel-desc" dir="auto" title={openEntry.tool.description}>{openEntry.tool.description}</span>}
              <span className="ui-tamc__panel-sum">{plural(calls.length, "call")}</span>
            </div>
            {calls.length === 0 ? (
              <p className="ui-tamc__empty">{active.name} hasn&apos;t called it yet</p>
            ) : (
              <div className="ui-tamc__panel-body">
                <ol
                  className="ui-tamc__calls"
                  aria-label="Calls"
                  onKeyDown={(event) => {
                    const ordered = calls.slice().reverse();
                    const current = ordered.findIndex((c) => c === selected);
                    const next = event.key === "ArrowDown" ? current + 1 : event.key === "ArrowUp" ? current - 1 : event.key === "Home" ? 0 : event.key === "End" ? ordered.length - 1 : -1;
                    if (next < 0 || next >= ordered.length) return;
                    event.preventDefault();
                    setSelectedId(ordered[next].id);
                    setEditValue(null);
                    (event.currentTarget.querySelectorAll(".ui-tamc__call")[next] as HTMLElement | undefined)?.focus();
                  }}
                >
                  {calls.slice().reverse().map((call) => (
                    <li key={call.id}>
                      <button
                        type="button"
                        className="ui-tamc__call"
                        aria-pressed={call === selected}
                        tabIndex={call === selected ? 0 : -1}
                        onClick={() => { setSelectedId(call.id); setEditValue(null); }}
                      >
                        <CallIcon status={call.status} />
                        <span className="ui-tamc__call-text" title={summarize(call.input)}>{summarize(call.input)}</span>
                        {call.replay && <span className="ui-tamc__chip">Replay</span>}
                        <span className="ui-tamc__call-time">{call.status === "running" ? "…" : call.duration === undefined ? (call.at === undefined ? "" : formatTime(call.at)) : formatDuration(call.duration)}</span>
                      </button>
                    </li>
                  ))}
                </ol>
                {selected && (
                  <div className="ui-tamc__detail" key={selected.id}>
                    <div className="ui-tamc__label">
                      Input{selected.at !== undefined && <span className="ui-tamc__label-meta">{formatTime(selected.at)}</span>}
                    </div>
                    {editValue === null ? (
                      <pre className="ui-tamc__code">{textify(selected.input)}</pre>
                    ) : (
                      <textarea
                        className="ui-tamc__code ui-tamc__edit"
                        value={editValue}
                        spellCheck={false}
                        aria-label="Input to replay with"
                        aria-invalid={!editValid}
                        onChange={(event) => setEditValue(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); runReplay(); }
                          if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setEditValue(null); }
                        }}
                        autoFocus
                      />
                    )}
                    <div className="ui-tamc__label">
                      {selected.status === "failed" ? "Error" : "Output"}
                      {selected.duration !== undefined && <span className="ui-tamc__label-meta">{formatDuration(selected.duration)}</span>}
                    </div>
                    {selected.status === "running" ? (
                      <p className="ui-tamc__code ui-tamc__waiting">Waiting for the result</p>
                    ) : (
                      <pre className="ui-tamc__code" data-error={selected.status === "failed" ? "" : undefined}>
                        {selected.status === "failed" ? selected.error ?? textify(selected.output) ?? "Failed" : textify(selected.output) || "No output"}
                      </pre>
                    )}
                    {onReplay && (
                      <div className="ui-tamc__actions">
                        {editValue !== null && !editValid && <span className="ui-tamc__invalid">Not valid JSON</span>}
                        {editValue === null ? (
                          <button type="button" className="ui-tamc__btn" onClick={() => setEditValue(textify(selected.input))} disabled={selected.status === "running"}>Edit input</button>
                        ) : (
                          <button type="button" className="ui-tamc__btn" onClick={() => setEditValue(null)}>Cancel</button>
                        )}
                        <button type="button" className="ui-tamc__btn ui-tamc__btn--primary" onClick={runReplay} disabled={!editValid || selected.status === "running"}>
                          <ReplayIcon />{editValue === null ? "Replay" : "Run"}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
