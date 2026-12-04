/* Affect UI block styling, MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useState, type ReactNode } from "react";
import AgentLanes from "../../components/agent-lanes";
import AgentInbox, { type AgentTask } from "../../components/agent-inbox";
import AgentRecap from "../../components/agent-recap";
import { type FleetAgent, type FleetStatus } from "../../components/agent-fleet";
import { type MissionEvent } from "../mission-control";
import "./index.css";

type TimelineTask = {
  id: string;
  title: string;
  status: FleetStatus;
  start: number;
  end?: number;
  tools?: ReactNode[];
};

type TimelineAgent = FleetAgent & { tasks?: TimelineTask[]; children?: TimelineAgent[] };

type MissionTimelineProps = {
  agents: TimelineAgent[];
  events: MissionEvent[];
  since: number;
  now?: number;
  className?: string;
};

const flatten = (agents: TimelineAgent[]): TimelineAgent[] => agents.flatMap((agent) => [agent, ...flatten(agent.children ?? [])]);
const noop = () => {};

export default function MissionTimeline({ agents, events, since, now, className }: MissionTimelineProps) {
  const [initialNow] = useState(() => Date.now());
  const currentTime = now ?? initialNow;
  const [overrides, setOverrides] = useState<Record<string, FleetStatus>>({});
  const allAgents = flatten(agents).map((agent) => ({ ...agent, status: overrides[agent.id] ?? agent.status }));
  const tasks = allAgents.flatMap((agent) => (agent.tasks ?? []).map((task) => ({
    ...task,
    agentId: agent.id,
    ask: agent.ask,
    status: overrides[agent.id] ?? task.status,
  })));
  const inboxTasks: AgentTask[] = allAgents.map((agent) => ({
    id: agent.id,
    title: agent.task,
    description: agent.ask ?? agent.error,
    agent: agent.name,
    status: agent.status === "queued" || agent.status === "stopped" ? "pending" : agent.status,
    startedAt: agent.started,
    elapsed: agent.ended !== undefined && agent.started !== undefined ? agent.ended - agent.started : undefined,
  }));
  const update = (id: string | undefined, status: FleetStatus) => {
    if (id) setOverrides((previous) => ({ ...previous, [id]: status }));
  };

  return (
    <section className={["ui-mtc", className].filter(Boolean).join(" ")} aria-label="Mission timeline">
      <AgentRecap events={events} since={since} until={currentTime} title="Since you looked" onAction={noop} onUndo={noop} onRedo={noop} board={false} locale={undefined} onHover={noop} className="ui-mtc__recap" />
      <div className="ui-mtc__grid">
        <div className="ui-mtc__main ui-mtc__panel">
          <AgentLanes agents={allAgents} tasks={tasks} now={currentTime} span={30 * 60_000} onOpen={noop} highlight={undefined} className={undefined} onApprove={(task: { agentId: string }) => update(task.agentId, "running")} onReject={(task: { agentId: string }) => update(task.agentId, "failed")} />
        </div>
        <div className="ui-mtc__side ui-mtc__panel">
          <AgentInbox tasks={inboxTasks} lanes={["needs"]} onApprove={(task) => update(task.id, "running")} onReject={(task) => update(task.id, "failed")} onRetry={(task) => update(task.id, "running")} />
        </div>
      </div>
    </section>
  );
}
