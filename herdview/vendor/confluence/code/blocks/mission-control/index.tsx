/* Affect UI block styling, MIT. Import after Tailwind CSS v4. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";
import AgentFleet, { type FleetAgent, type FleetResolve, type FleetStatus } from "../../components/agent-fleet";
import AgentInbox, { type AgentTask, type AgentTaskStatus } from "../../components/agent-inbox";
import AgentRecap from "../../components/agent-recap";
import "./index.css";

export type MissionFilter = "all" | "running" | "waiting" | "failed";

export type MissionEvent = {
  id: string;
  agent: string;
  at: number | string | Date;
  kind: "done" | "needs" | "failed";
  title: string;
  detail?: string;
  logo?: ReactNode;
  count?: number;
};

export type MissionControlProps = {
  agents: FleetAgent[];
  events: MissionEvent[];
  since: number | string | Date;
  now?: number | string | Date;
  filter?: MissionFilter;
  onFilterChange?: (filter: MissionFilter) => void;
  onResolve?: (agent: FleetAgent, action: FleetResolve) => void;
  className?: string;
};

const filters: { value: MissionFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "running", label: "Running" },
  { value: "waiting", label: "Needs you" },
  { value: "failed", label: "Failed" },
];

const flatten = (agents: FleetAgent[]): FleetAgent[] => agents.flatMap((agent) => [agent, ...flatten(agent.children ?? [])]);
const timestamp = (value: number | string | Date) => value instanceof Date ? value.getTime() : typeof value === "number" ? value : Date.parse(value);
const noop = () => {};

function matchesFilter(status: FleetStatus, filter: MissionFilter) {
  if (filter === "all") return true;
  if (filter === "running") return status === "running";
  if (filter === "waiting") return status === "waiting" || status === "failed";
  return status === "failed";
}

function filterAgents(agents: FleetAgent[], filter: MissionFilter): FleetAgent[] {
  if (filter === "all") return agents;
  return agents.flatMap((agent) => {
    const children = filterAgents(agent.children ?? [], filter);
    return matchesFilter(agent.status, filter) || children.length ? [{ ...agent, children }] : [];
  });
}

function taskStatus(status: FleetStatus): AgentTaskStatus {
  return status === "queued" || status === "stopped" ? "pending" : status;
}

export default function MissionControl({
  agents,
  events,
  since,
  now,
  filter,
  onFilterChange,
  onResolve,
  className,
}: MissionControlProps) {
  const [localFilter, setLocalFilter] = useState<MissionFilter>("all");
  const [statusOverrides, setStatusOverrides] = useState<Record<string, FleetStatus>>({});
  const activeFilter = filter ?? localFilter;
  const currentAgents = agents.map(function applyStatus(agent): FleetAgent {
    return {
      ...agent,
      status: statusOverrides[agent.id] ?? agent.status,
      children: agent.children?.map(applyStatus),
    };
  });
  const allAgents = flatten(currentAgents);
  const visibleAgents = filterAgents(currentAgents, activeFilter);
  const statusById = new Map(allAgents.map((agent) => [agent.id, agent.status]));
  const counts = {
    all: allAgents.length,
    running: allAgents.filter((agent) => agent.status === "running").length,
    waiting: allAgents.filter((agent) => agent.status === "waiting" || agent.status === "failed").length,
    failed: allAgents.filter((agent) => agent.status === "failed").length,
  };
  const visibleEvents = events.filter((event) => {
    const status = statusById.get(event.agent);
    return status ? matchesFilter(status, activeFilter) : activeFilter === "all" || (activeFilter === "waiting" && event.kind !== "done") || (activeFilter === "failed" && event.kind === "failed");
  });
  const tasks: AgentTask[] = flatten(visibleAgents).map((agent) => ({
    id: agent.id,
    title: agent.task,
    description: agent.ask ?? agent.error,
    agent: agent.name,
    status: taskStatus(agent.status),
    startedAt: agent.started,
    elapsed: agent.ended !== undefined && agent.started !== undefined ? agent.ended - agent.started : undefined,
  }));
  const currentTime = timestamp(now ?? Date.now());

  function changeFilter(next: MissionFilter) {
    setLocalFilter(next);
    onFilterChange?.(next);
  }

  function changeAgentStatus(id: string | undefined, status: FleetStatus) {
    if (id) setStatusOverrides((current) => ({ ...current, [id]: status }));
  }

  function resolveAgent(agent: FleetAgent, action: FleetResolve) {
    changeAgentStatus(agent.id, action === "approve" || action === "retry" ? "running" : action === "reject" ? "failed" : "stopped");
    onResolve?.(agent, action);
  }

  function onFilterKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    const target = event.key === "Home" ? 0 : event.key === "End" ? filters.length - 1 : (index + step + filters.length) % filters.length;
    if (!step && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    changeFilter(filters[target].value);
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[target]?.focus();
  }

  return (
    <section className={["ui-mcc", className].filter(Boolean).join(" ")} aria-label="Mission control">
      <header className="ui-mcc__bar">
        <h2 className="ui-mcc__title">Mission control</h2>
        <div className="ui-mcc__filter" role="radiogroup" aria-label="Show agents">
          {filters.map(({ value, label }, index) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={activeFilter === value}
              tabIndex={activeFilter === value ? 0 : -1}
              className="ui-mcc__chip"
              onClick={() => changeFilter(value)}
              onKeyDown={(event) => onFilterKeyDown(event, index)}
            >
              {label} <span className="ui-mcc__n">{counts[value]}</span>
            </button>
          ))}
        </div>
      </header>

      <AgentRecap events={visibleEvents} since={since} until={currentTime} title="Since you looked" onAction={noop} onUndo={noop} onRedo={noop} board={false} locale={undefined} onHover={noop} className="ui-mcc__recap" />

      <div className="ui-mcc__grid">
        <div className="ui-mcc__main ui-mcc__panel">
          <AgentFleet agents={visibleAgents} now={currentTime} onResolve={resolveAgent} />
        </div>
        <div className="ui-mcc__side ui-mcc__panel">
          <AgentInbox
            tasks={tasks}
            lanes={activeFilter === "all" ? undefined : activeFilter === "running" ? ["running"] : ["needs"]}
            onApprove={(task) => changeAgentStatus(task.id, "running")}
            onReject={(task) => changeAgentStatus(task.id, "failed")}
            onRetry={(task) => changeAgentStatus(task.id, "running")}
          />
        </div>
      </div>
    </section>
  );
}
