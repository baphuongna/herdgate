"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { AgentTree } from "../../components/agent-tree";
import "./index.css";

export type RunSpan = {
  id: string;
  name: string;
  kind: "agent" | "llm" | "tool";
  status: "queued" | "running" | "waiting" | "done" | "failed";
  start: number;
  end?: number;
  model?: string;
  icon?: ReactNode;
  task?: string;
  tool?: string;
  args?: string;
  result?: string;
  input?: string;
  output?: string;
  error?: string;
  tokensIn?: number;
  tokensOut?: number;
  cost?: number;
  children?: RunSpan[];
};
export type RunInspectorProps = {
  run: RunSpan;
  supervisor?: RunSpan;
  now?: number;
  startedAt?: number;
  selected?: string | null;
  onSelectedChange?: (id: string | null) => void;
  call?: string | null;
  onCallChange?: (id: string | null) => void;
  formatCost?: (amount: number) => string;
  className?: string;
};

const flatten = (span: RunSpan): RunSpan[] => [span, ...(span.children ?? []).flatMap(flatten)];
const duration = (milliseconds: number) => milliseconds >= 60_000 ? `${Math.floor(milliseconds / 60_000)}m ${Math.floor(milliseconds % 60_000 / 1000)}s` : `${(Math.max(0, milliseconds) / 1000).toFixed(milliseconds < 10_000 ? 1 : 0)}s`;
const dollars = (amount: number) => `$${amount.toFixed(amount > 0 && amount < 0.01 ? 3 : 2)}`;

function Calls({ agent, clock, active, onChange }: { agent: RunSpan; clock: number; active: string | null; onChange: (id: string | null) => void }) {
  const [all, setAll] = useState(false);
  const prefix = useId();
  const calls = (agent.children ?? []).filter((item) => item.kind !== "agent");
  if (!calls.length) return null;
  const end = Math.max(clock, agent.end ?? clock, ...calls.map((item) => item.end ?? clock));
  const length = Math.max(1, end - agent.start);
  return <div className="ui-rinc__trace" role="list" aria-label={`Calls of ${agent.name}`} onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>{calls.slice(0, all ? undefined : 4).map((item, index) => {
    const open = active === item.id;
    const took = duration((item.end ?? clock) - item.start);
    const detail = `${prefix}-${index}`;
    return <div role="listitem" className="ui-rinc__item" key={item.id}><button type="button" className="ui-rinc__row" data-kind={item.kind} data-status={item.status} aria-expanded={open} aria-controls={detail} aria-label={`${item.name}, ${took}${item.status === "failed" ? ", failed" : ""}`} onKeyDown={(event) => { if (event.key === "Escape" && open) onChange(null); }} onClick={() => onChange(open ? null : item.id)}><span className="ui-rinc__icon" aria-hidden="true">{item.kind === "llm" ? "✦" : "◇"}</span><span className="ui-rinc__name">{item.name}</span><span className="ui-rinc__track"><span className="ui-rinc__bar" style={{ left: `${Math.max(0, (item.start - agent.start) / length * 100)}%`, width: `${Math.max(1, ((item.end ?? clock) - item.start) / length * 100)}%` }} /></span><span className="ui-rinc__took">{took}</span></button><div id={detail} hidden={!open}>{open && <div className="ui-rinc__detail" data-status={item.status}><div className="ui-rinc__detail-what"><span>{item.tool ?? item.model ?? item.kind}</span><span data-state>{item.status === "failed" ? "Failed" : item.status === "running" ? "Running" : "Done"}</span></div>{item.error && <p className="ui-rinc__detail-error">{item.error}</p>}{(item.output ?? item.result) && <p className="ui-rinc__detail-out">{item.output ?? item.result}</p>}{(item.input ?? item.args) && <p className="ui-rinc__detail-in"><span>Called with </span>{item.input ?? item.args}</p>}</div>}</div></div>;
  })}{calls.length > 4 && <button type="button" className="ui-rinc__more" onClick={() => setAll(!all)}>{all ? "Show less" : `+${calls.length - 4} more`}</button>}</div>;
}

export function RunInspector({ run, supervisor, now, startedAt, selected, onSelectedChange, call, onCallChange, formatCost = dollars, className }: RunInspectorProps) {
  const [clock, setClock] = useState(run.start);
  const [ownSelected, setOwnSelected] = useState<string | null>(null);
  const [ownCall, setOwnCall] = useState<string | null>(null);
  const currentSelected = selected === undefined ? ownSelected : selected;
  const currentCall = call === undefined ? ownCall : call;
  const all = [...flatten(run), ...(supervisor ? flatten(supervisor) : [])];
  const live = all.some((span) => span.status === "running");
  useEffect(() => {
    if (now !== undefined || !live) return;
    const tick = () => setClock(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [now, live]);
  const currentTime = now ?? clock;
  const picked = all.find((span) => span.kind === "agent" && span.id === currentSelected);
  const scope = picked ? flatten(picked) : all;
  const calls = scope.filter((span) => span.kind !== "agent");
  const cost = calls.reduce((sum, span) => sum + (span.cost ?? 0), 0);
  const tokens = calls.reduce((sum, span) => sum + (span.tokensIn ?? 0) + (span.tokensOut ?? 0), 0);
  const start = picked?.start ?? startedAt ?? run.start;
  const end = picked?.end ?? run.end ?? currentTime;
  const changeCall = (id: string | null) => { setOwnCall(id); onCallChange?.(id); };
  const agent = (span: RunSpan): Record<string, unknown> => ({ id: span.id, name: span.name, status: span.status, model: span.model, avatar: span.icon, task: span.task, started: span.start, ended: span.end, cost: (span.children ?? []).filter((child) => child.kind !== "agent").reduce((sum, child) => sum + (child.cost ?? 0), 0), extra: <Calls agent={span} clock={currentTime} active={currentCall} onChange={changeCall} />, children: (span.children ?? []).filter((child) => child.kind === "agent").map(agent) });
  const facts = [["Duration", duration(end - start)], ["Cost", formatCost(cost)], ["Tokens", tokens >= 1000 ? `${Math.round(tokens / 1000)}k` : String(tokens)], ["Model calls", String(calls.filter((span) => span.kind === "llm").length)], ["Tool calls", String(calls.filter((span) => span.kind === "tool").length)], ["Errors", String(calls.filter((span) => span.status === "failed").length)]];
  return <div className={["ui-rinc", className].filter(Boolean).join(" ")}><AgentTree root={agent(run)} beside={supervisor ? agent(supervisor) : undefined} collapsed={undefined} onCollapsedChange={undefined} onResolve={undefined} className={undefined} title={run.task ?? run.name} now={currentTime} formatCost={formatCost} selected={currentSelected} onSelect={(node: { id: string }) => { const next = currentSelected === node.id ? null : node.id; setOwnSelected(next); onSelectedChange?.(next); }} top={<div className="ui-rinc__card"><div className="ui-rinc__card-head"><dl className="ui-rinc__facts" aria-label={picked ? `Summary of ${picked.name}` : "Run summary"}>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd data-bad={label === "Errors" && value !== "0" ? "" : undefined}>{value}</dd></div>)}</dl></div></div>} /></div>;
}
