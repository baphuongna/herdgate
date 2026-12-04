/* Adapted from Affect UI (components/tool-calls-network-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";
import "./index.css";

/*
 * Tool Calls Network – every LLM and tool call of a run as rows, like DevTools' Network tab: filters, a
 * waterfall per call, and a details pane with the request, response and retries as JSON.
 */

export type NetworkAttempt = { start: number; duration: number; code?: number; error?: string };
export type NetworkCall = {
  id: string;
  name: string;
  detail?: string;
  kind: "llm" | "tool";
  status: "queued" | "running" | "done" | "failed";
  agent: string;
  start: number;
  end?: number;
  phases?: { queued?: number; waiting?: number };
  tokensIn?: number;
  tokensOut?: number;
  bytes?: number;
  code?: number;
  icon?: ReactNode;
  request?: unknown;
  response?: unknown;
  error?: string;
  retries?: NetworkAttempt[];
};
export type NetworkAgent = { id: string; name: string; color?: string };
export type ToolCallsNetworkProps = {
  calls?: NetworkCall[];
  agents?: NetworkAgent[];
  now?: number;
  startedAt?: number;
  live?: boolean;
  openId?: string | null;
  defaultOpenId?: string | null;
  onOpenChange?: (id: string | null, call?: NetworkCall) => void;
  rows?: number;
  title?: string;
  className?: string;
};

const DEFAULT_AGENTS: NetworkAgent[] = [{ id: "planner", name: "Planner" }, { id: "researcher", name: "Researcher" }, { id: "writer", name: "Writer" }];
const DEFAULT_CALLS: NetworkCall[] = [
  { id: "c1", name: "claude-opus-5.5", detail: "plan the release", kind: "llm", status: "done", agent: "planner", start: 0, end: 7400, phases: { queued: 120, waiting: 1400 }, tokensIn: 4210, tokensOut: 1850, code: 200, request: { model: "claude-opus-5.5", messages: [{ role: "user", content: "Plan the release" }] }, response: { stop_reason: "end_turn", text: "1. Draft the notes…" } },
  { id: "c2", name: "notion.fetch_page", detail: "Release checklist", kind: "tool", status: "done", agent: "planner", start: 7600, end: 8700, bytes: 24800, code: 200, request: { page: "Release checklist" }, response: { steps: 12 } },
  { id: "c3", name: "claude-opus-5.5", detail: "split into tasks", kind: "llm", status: "done", agent: "planner", start: 8900, end: 14100, tokensIn: 7400, tokensOut: 2120, code: 200, request: { model: "claude-opus-5.5" }, response: { tasks: 6 } },
  { id: "c4", name: "gemini-3-pro", detail: "find the rounding bug", kind: "llm", status: "done", agent: "researcher", start: 14300, end: 18900, tokensIn: 4400, tokensOut: 1100, code: 200, request: { model: "gemini-3-pro" }, response: { found: "taxRate" } },
  { id: "c5", name: "github.search_code", detail: "round( in billing/", kind: "tool", status: "done", agent: "researcher", start: 19100, end: 20400, bytes: 18400, code: 200, request: { q: "round( path:billing/" }, response: { total_count: 14 } },
  { id: "c6", name: "github.search_code", detail: "toFixed( in billing/", kind: "tool", status: "done", agent: "researcher", start: 20600, end: 21700, bytes: 9600, code: 200, request: { q: "toFixed( path:billing/" }, response: { total_count: 7 } },
  { id: "c7", name: "notion.fetch_page", detail: "Billing rules", kind: "tool", status: "done", agent: "researcher", start: 21900, end: 23700, bytes: 142000, code: 200, request: { page: "Billing rules" }, response: {} },
  { id: "c8", name: "browser.open", detail: "stripe.com/docs/currencies", kind: "tool", status: "done", agent: "researcher", start: 23900, end: 27300, bytes: 486000, code: 200, request: { url: "stripe.com/docs/currencies" }, response: { title: "Currencies" } },
  { id: "c9", name: "gemini-3-pro", detail: "summarize the findings", kind: "llm", status: "done", agent: "researcher", start: 27500, end: 33600, tokensIn: 13900, tokensOut: 2400, code: 200, request: { model: "gemini-3-pro" }, response: { summary: "Round only at the end" } },
  { id: "c10", name: "github.create_pr", detail: "fix: rounding in billing", kind: "tool", status: "running", agent: "writer", start: 33800, request: { title: "fix: rounding in billing" } },
];
const PALETTE = ["#4fb0fe", "#b98af0", "#5fc88a", "#e6c24d"];
const fmtSize = (n?: number) => (n == null ? "—" : n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} B`);
const fmtTokens = (n?: number) => (n == null ? "—" : n >= 1000 ? `${(n / 1000).toFixed(1)}K tok` : `${n} tok`);
const fmtTime = (n: number) => (n >= 60000 ? `${Math.floor(n / 60000)}m ${Math.round(n % 60000 / 1000)}s` : `${(n / 1000).toFixed(1)}s`);
const pretty = (v: unknown) => typeof v === "string" ? v : JSON.stringify(v, null, 2);

export function ToolCallsNetwork({
  calls = DEFAULT_CALLS,
  agents = DEFAULT_AGENTS,
  now = 34500,
  live,
  openId,
  defaultOpenId = null,
  onOpenChange,
  rows = 12,
  title = "Tool calls",
  className,
}: ToolCallsNetworkProps) {
  const [filter, setFilter] = useState<"all" | "llm" | "tool" | "errors" | "retries">("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"start" | "duration" | "size">("start");
  const [cursor, setCursor] = useState(0);
  const [tab, setTab] = useState<"request" | "response">("request");
  const [ownOpen, setOwnOpen] = useState<string | null>(defaultOpenId);
  const active = openId !== undefined ? openId : ownOpen;
  const isLive = live ?? calls.some((c) => c.status === "running" || c.status === "queued");
  const duration = Math.max(now, ...calls.map((c) => c.end ?? now));

  const shown = calls
    .filter((c) => filter === "all" || (filter === "errors" ? c.status === "failed" : filter === "retries" ? !!c.retries?.length : c.kind === filter))
    .filter((c) => !query || `${c.name} ${c.detail ?? ""} ${c.agent} ${agents.find((a) => a.id === c.agent)?.name ?? ""}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => (sort === "start" ? a.start - b.start : sort === "duration" ? (b.end ?? now) - b.start - ((a.end ?? now) - a.start) : (b.bytes ?? (b.tokensIn ?? 0) + (b.tokensOut ?? 0)) - ((a.bytes ?? (a.tokensIn ?? 0) + (a.tokensOut ?? 0)))));
  const visible = shown;
  const selected = calls.find((c) => c.id === active);
  const counts = {
    all: calls.length,
    llm: calls.filter((c) => c.kind === "llm").length,
    tool: calls.filter((c) => c.kind === "tool").length,
    errors: calls.filter((c) => c.status === "failed").length,
    retries: calls.filter((c) => !!c.retries?.length).length,
  };

  const open = (id: string | null) => {
    if (openId === undefined) setOwnOpen(id);
    onOpenChange?.(id, calls.find((c) => c.id === id));
  };
  const onRowKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const next = event.key === "Home" ? 0 : event.key === "End" ? visible.length - 1
        : Math.min(Math.max(cursor + (event.key === "ArrowDown" ? 1 : -1), 0), Math.max(visible.length - 1, 0));
      setCursor(next);
      (event.currentTarget.querySelector(`[data-index="${next}"]`) as HTMLElement | undefined)?.focus();
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const call = visible[cursor];
      if (call) open(active === call.id ? null : call.id);
    } else if (event.key === "Escape") open(null);
  };

  return (
    <section className={["ui-tcnc", className].filter(Boolean).join(" ")} aria-label={title}>
      <header className="ui-tcnc__toolbar">
        <div className="ui-tcnc__filters" role="radiogroup" aria-label="Filter calls">
          {(["all", "llm", "tool", "errors", "retries"] as const).map((f) => (
            <button key={f} type="button" role="radio" aria-checked={filter === f} data-on={filter === f || undefined} onClick={() => setFilter(f)}>{f === "all" ? "All" : f === "tool" ? "Tools" : f === "llm" ? "LLM" : f === "errors" ? "Errors" : "Retries"}<span>{counts[f]}</span></button>
          ))}
        </div>
        <input className="ui-tcnc__search" value={query} placeholder="Filter calls" aria-label="Filter calls" onChange={(e) => setQuery(e.target.value)} />
      </header>

      <div className="ui-tcnc__overview" aria-hidden="true">
        <div className="ui-tcnc__overview-ticks">{[0, 0.25, 0.5, 0.75, 1].map((t) => <span key={t}>{fmtTime(duration * t)}</span>)}</div>
        <div className="ui-tcnc__overview-bars">{calls.map((c, i) => <i key={c.id} data-kind={c.kind} data-status={c.status} style={{ top: `${(i % 4) * 6}px`, left: `${(c.start / duration) * 100}%`, width: `${Math.max(((c.end ?? now) - c.start) / duration * 100, 0.5)}%` }} />)}</div>
      </div>

      <div className="ui-tcnc__table" role="treegrid" aria-label={title} onKeyDown={onRowKey}>
        <div className="ui-tcnc__head" role="row">
          <button type="button" role="columnheader" onClick={() => setSort("start")}>Name</button>
          <span role="columnheader">Agent</span>
          <button type="button" role="columnheader" onClick={() => setSort("size")}>Size</button>
          <button type="button" role="columnheader" onClick={() => setSort("duration")}>Time</button>
          <span role="columnheader">Waterfall <i aria-hidden="true">↓</i></span>
        </div>
        <div className="ui-tcnc__rows" style={{ maxHeight: `${Math.max(rows, 1) * 28}px` }}>
          {visible.map((call, i) => {
            const agent = agents.find((a) => a.id === call.agent);
            const agentIndex = agents.findIndex((a) => a.id === call.agent);
            return (
              <div
                key={call.id}
                role="row"
                data-index={i}
                aria-selected={active === call.id}
                tabIndex={i === cursor ? 0 : -1}
                className="ui-tcnc__row"
                onClick={() => { setCursor(i); open(active === call.id ? null : call.id); }}
              >
                <span role="cell" className="ui-tcnc__name"><i data-kind={call.kind} data-status={call.status} aria-hidden="true" />{call.icon && <b>{call.icon}</b>}<span><b>{call.name}</b><em>{call.detail}</em></span></span>
                <span role="cell" className="ui-tcnc__agent"><i style={{ color: agent?.color ?? PALETTE[(agentIndex < 0 ? 0 : agentIndex) % PALETTE.length] }} aria-hidden="true" />{agent?.name ?? call.agent}</span>
                <span role="cell">{call.kind === "llm" ? fmtTokens((call.tokensIn ?? 0) + (call.tokensOut ?? 0)) : fmtSize(call.bytes)}</span>
                <span role="cell">{fmtTime((call.end ?? now) - call.start)}</span>
                <span role="cell" className="ui-tcnc__waterfall"><i data-kind={call.kind} data-status={call.status} style={{ left: `${(call.start / duration) * 100}%`, width: `${Math.max(((call.end ?? now) - call.start) / duration * 100, 0.5)}%` }} /></span>
              </div>
            );
          })}
        </div>
      </div>

      {selected && (
        <div className="ui-tcnc__detail" role="dialog" aria-label={`${selected.name} details`}>
          <header><b>{selected.name}</b><span>{selected.detail}</span><button type="button" aria-label="Close details" onClick={() => open(null)}>×</button></header>
          <div className="ui-tcnc__meta"><span>{selected.kind === "llm" ? "LLM call" : "Tool call"}</span><span>{agents.find((a) => a.id === selected.agent)?.name}</span><span>{fmtTime((selected.end ?? now) - selected.start)}</span>{selected.code != null && <span>{selected.code}</span>}</div>
          {selected.error && <p className="ui-tcnc__error">{selected.error}</p>}
          {!!selected.retries?.length && <p className="ui-tcnc__retries">Retried {selected.retries.length}× before this call.</p>}
          <div className="ui-tcnc__tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "request"} onClick={() => setTab("request")}>Request</button>
            <button type="button" role="tab" aria-selected={tab === "response"} onClick={() => setTab("response")}>Response</button>
          </div>
          <pre tabIndex={0}>{pretty(tab === "request" ? selected.request ?? { id: selected.id, start: selected.start } : selected.response ?? { status: selected.status })}</pre>
        </div>
      )}
      {isLive && <p className="ui-tcnc__live"><i />Live · {fmtTime(now)}</p>}
    </section>
  );
}
