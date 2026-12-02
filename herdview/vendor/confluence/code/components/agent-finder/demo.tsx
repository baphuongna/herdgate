"use client";

import { useEffect, useState } from "react";
import AgentFinder, { type FinderAgent } from "./index";
import { demoAgents, demoSubtitle, demoTitle } from "./demo-data";

const tick = (agents: FinderAgent[]): FinderAgent[] =>
  agents.map((agent) => {
    const children = agent.children ? tick(agent.children) : undefined;
    if (agent.status !== "running") return { ...agent, children };
    const tokens = (agent.tokens ?? 0) + 30 + Math.floor(Math.random() * 45);
    const cost = Number(((agent.cost ?? 0) + 0.001 + Math.random() * 0.003).toFixed(4));
    const progress = agent.progress == null ? undefined : Math.min(0.97, agent.progress + 0.0009);
    return { ...agent, children, tokens, cost, progress };
  });

export default function AgentFinderDemo() {
  const [agents, setAgents] = useState<FinderAgent[]>(demoAgents);

  useEffect(() => {
    const timer = window.setInterval(() => setAgents((current) => tick(current)), 1400);
    return () => window.clearInterval(timer);
  }, []);

  return <AgentFinder title={demoTitle} subtitle={demoSubtitle} agents={agents} />;
}
