/* Adapted from Affect UI (components/tool-access-map-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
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
export type AgentTool = { id: string; calls?: ToolCall[] };
export type MapAgent = {
  id: string;
  name: string;
  model?: string;
  avatar?: ReactNode;
  status: "queued" | "running" | "waiting" | "done" | "failed";
  task?: string;
  tools: AgentTool[];
};
export type AccessTool = { id: string; name: string; icon?: ReactNode; description?: string };
export type ToolAccessMapProps = {
  agents?: MapAgent[];
  tools?: AccessTool[];
  agent?: string;
  defaultAgent?: string;
  onAgentChange?: (id: string) => void;
  onReplay?: (call: ToolCall, input: unknown, tool: AccessTool, agent: MapAgent) => void;
  formatTime?: (ms: number) => string;
  title?: string;
  className?: string;
};

const DEFAULT_TOOLS: AccessTool[] = [
  { id: "github", name: "GitHub", icon: "◉" }, { id: "terminal", name: "Terminal", icon: "⌘" },
  { id: "stripe", name: "Stripe", icon: "S" }, { id: "figma", name: "Figma", icon: "✿" },
  { id: "database", name: "Database", icon: "▤" }, { id: "web", name: "Web search", icon: "⌕" },
  { id: "notion", name: "Notion", icon: "▥" }, { id: "slack", name: "Slack", icon: "#" },
  { id: "hubspot", name: "HubSpot", icon: "H" },
];

const DEFAULT_AGENTS: MapAgent[] = [
  {
    id: "researcher", name: "Researcher", model: "Sonnet 5.5", status: "done", task: "Read the docs",
    tools: [
      { id: "github", calls: [{ id: "r1", status: "done", input: { repo: "acme/web" }, duration: 310 }] },
      { id: "web", calls: [{ id: "r2", status: "done", input: { q: "rate limits" }, duration: 890 }] },
      { id: "notion" },
    ],
  },
  {
    id: "coder", name: "Coder", model: "GPT-6 Sol", status: "running", task: "Build the pricing page and wire up checkout",
    tools: [
      { id: "github", calls: [{ id: "c1", status: "done", input: { branch: "pricing-page" }, output: { ref: "refs/heads/pricing-page" }, duration: 520 }, { id: "c2", status: "done", input: { path: "app/pricing/page.tsx" }, duration: 280 }] },
      { id: "terminal", calls: [{ id: "c3", status: "running", input: { cmd: "npm test" }, duration: 1200 }] },
      { id: "stripe", calls: [{ id: "c4", status: "done", input: { id: "price_1" }, duration: 730 }] },
      { id: "figma", calls: [{ id: "c5", status: "done", input: { file: "pricing" }, duration: 1200 }] },
      { id: "database", calls: [{ id: "c6", status: "done", input: { table: "plans" }, duration: 280 }] },
    ],
  },
  {
    id: "writer", name: "Writer", model: "Sonnet 5.5", status: "waiting", task: "Draft the changelog",
    tools: [{ id: "notion", calls: [{ id: "w1", status: "waiting", input: { page: "changelog" } }] }, { id: "slack" }],
  },
  {
    id: "analyst", name: "Analyst", model: "Grok 5", status: "done", task: "Compare usage",
    tools: [{ id: "database", calls: [{ id: "a1", status: "done", input: { sql: "select 1" }, duration: 640 }] }, { id: "hubspot" }],
  },
];

const fmtMs = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`);
const statusText: Record<ToolCall["status"], string> = { queued: "Queued", running: "Running", waiting: "Needs you", done: "Done", failed: "Failed" };
const agentStatusText: Record<MapAgent["status"], string> = { queued: "Queued", running: "Running", waiting: "Needs you", done: "Done", failed: "Failed" };

export function ToolAccessMap({
  agents = DEFAULT_AGENTS,
  tools = DEFAULT_TOOLS,
  agent,
  defaultAgent,
  onAgentChange,
  onReplay,
  formatTime = fmtMs,
  title = "Tool access",
  className,
}: ToolAccessMapProps) {
  const [ownAgent, setOwnAgent] = useState(defaultAgent ?? agents[1]?.id ?? agents[0]?.id ?? "");
  const activeId = agent ?? ownAgent;
  const active = agents.find((a) => a.id === activeId) ?? agents[0];
  const [open, setOpen] = useState<string | null>(null);
  const [replayInput, setReplayInput] = useState("");

  const chooseAgent = (id: string) => {
    if (agent === undefined) setOwnAgent(id);
    onAgentChange?.(id);
    setOpen(null);
  };
  const access = (id: string) => active?.tools.find((t) => t.id === id);
  const reachable = tools.filter((t) => access(t.id)).length;
  const calls = tools.reduce((n, t) => n + (access(t.id)?.calls?.length ?? 0), 0);
  const running = tools.some((t) => access(t.id)?.calls?.some((c) => c.status === "running"));
  const selectedTool = tools.find((t) => t.id === open);
  const selectedCalls = selectedTool ? access(selectedTool.id)?.calls ?? [] : [];

  const onMapKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") { setOpen(null); return; }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const i = agents.findIndex((a) => a.id === active?.id);
      chooseAgent(agents[(i + (event.key === "ArrowRight" ? 1 : agents.length - 1)) % agents.length].id);
    }
  };

  return (
    <section className={["ui-tamc", className].filter(Boolean).join(" ")} aria-label={title}>
      <header className="ui-tamc__head">
        <div className="ui-tamc__heading">
          <span className="ui-tamc__mark" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3M3.4 3.4l2.1 2.1M10.5 10.5l2.1 2.1M12.6 3.4l-2.1 2.1M5.5 10.5l-2.1 2.1" /><circle cx="8" cy="8" r="2" /></svg></span>
          <h3 className="ui-tamc__title">{title}</h3>
        </div>
        <div className="ui-tamc__stats">
          {running && <span className="ui-tamc__live"><i />1 running</span>}
          <span>{reachable}/{tools.length} tools</span><span>· {calls} calls</span>
        </div>
      </header>

      <div className="ui-tamc__tabs" role="tablist" aria-label="Agents">
        {agents.map((a) => (
          <button key={a.id} type="button" role="tab" aria-selected={a.id === active?.id} className="ui-tamc__tab" data-on={a.id === active?.id || undefined} onClick={() => chooseAgent(a.id)} onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); const i = agents.findIndex((x) => x.id === a.id); chooseAgent(agents[(i + (e.key === "ArrowRight" ? 1 : agents.length - 1)) % agents.length].id); }
          }}>{a.avatar ?? a.name}</button>
        ))}
      </div>

      <div className="ui-tamc__map" role="tabpanel" aria-label={`${active?.name} tools`} onKeyDown={onMapKey}>
        <svg className="ui-tamc__lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {tools.map((tool, i) => {
            const has = !!access(tool.id);
            const busy = access(tool.id)?.calls?.some((c) => c.status === "running");
            const left = i < tools.length / 2;
            const y = ((i % Math.ceil(tools.length / 2)) + 0.5) / Math.ceil(tools.length / 2) * 100;
            const d = left ? `M 50 50 C 35 50, 25 ${y}, 4 ${y}` : `M 50 50 C 65 50, 75 ${y}, 96 ${y}`;
            return <path key={tool.id} d={d} fill="none" stroke={has ? "var(--ui-tamc-used)" : "var(--ui-tamc-off)"} strokeWidth="1" strokeDasharray={has ? undefined : "3 3"} opacity={has ? 0.85 : 0.45} className={busy ? "ui-tamc__glint" : undefined} vectorEffect="non-scaling-stroke" />;
          })}
        </svg>

        <div className="ui-tamc__agent-card" style={{ "--ui-tamc-color": "var(--ui-tamc-used)" } as CSSProperties}>
          <div className="ui-tamc__agent-top">
            <span className="ui-tamc__mark" aria-hidden="true">✦</span>
            <span className="ui-tamc__agent-name"><b>{active?.name}</b><i>{active?.model}</i></span>
            <span className="ui-tamc__agent-status" data-status={active?.status}>{active ? agentStatusText[active.status] : ""}</span>
          </div>
          {active?.task && <p>{active.task}</p>}
        </div>

        {tools.map((tool, i) => {
          const agentTool = access(tool.id);
          const count = agentTool?.calls?.length ?? 0;
          const busy = agentTool?.calls?.some((c) => c.status === "running");
          const failed = agentTool?.calls?.some((c) => c.status === "failed");
          const left = i < tools.length / 2;
          const y = ((i % Math.ceil(tools.length / 2)) + 0.5) / Math.ceil(tools.length / 2) * 100;
          return (
            <button
              key={tool.id}
              type="button"
              className="ui-tamc__tool"
              data-side={left ? "left" : "right"}
              data-off={!agentTool || undefined}
              data-on={open === tool.id || undefined}
              style={{ top: `${y}%` }}
              aria-pressed={open === tool.id}
              aria-label={`${tool.name}. ${!agentTool ? "No access" : count ? `${count} calls` : "Not used yet"}${busy ? ", running" : failed ? ", failed" : ""}`}
              onClick={() => { setOpen((o) => (o === tool.id ? null : tool.id)); setReplayInput(agentTool?.calls?.[0] ? JSON.stringify(agentTool.calls[0].input, null, 2) : ""); }}
            >
              <span className="ui-tamc__tool-top"><i aria-hidden="true">{tool.icon ?? tool.name.slice(0, 1)}</i><b>{tool.name}</b>{count > 0 && <span className="ui-tamc__count">{count}×</span>}</span>
              <em>{!agentTool ? "No access" : count ? (busy ? "Running" : `Last call ${formatTime(agentTool.calls![count - 1].duration ?? 0)}`) : "Not used yet"}</em>
            </button>
          );
        })}

        {selectedTool && (
          <div className="ui-tamc__calls" role="dialog" aria-label={`${selectedTool.name} calls`}>
            <div className="ui-tamc__calls-head"><b>{selectedTool.name}</b><button type="button" aria-label="Close calls" onClick={() => setOpen(null)}>×</button></div>
            {selectedCalls.length === 0 && <p>No calls yet.</p>}
            {selectedCalls.map((call) => (
              <div key={call.id} className="ui-tamc__call" data-status={call.status}>
                <span><b>{statusText[call.status]}</b><em>{call.duration ? formatTime(call.duration) : call.at ? formatTime(call.at) : ""}</em>{call.replay && <i>replayed</i>}</span>
                <pre>{typeof call.input === "string" ? call.input : JSON.stringify(call.input, null, 2)}</pre>
                {call.output != null && <pre className="ui-tamc__out">{JSON.stringify(call.output)}</pre>}
                {call.error && <p className="ui-tamc__err">{call.error}</p>}
              </div>
            ))}
            {selectedCalls.length > 0 && onReplay && (
              <div className="ui-tamc__replay">
                <textarea value={replayInput} aria-label="Replay input" onChange={(e) => setReplayInput(e.target.value)} rows={3} />
                <button type="button" onClick={() => {
                  let parsed: unknown = replayInput;
                  try { parsed = JSON.parse(replayInput); } catch { /* keep the raw text */ }
                  onReplay(selectedCalls[0], parsed, selectedTool, active);
                }}><span aria-hidden="true">↻</span> Replay call</button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
