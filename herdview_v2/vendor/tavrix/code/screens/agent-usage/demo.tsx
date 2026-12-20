"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import {
  AgentUsageScreen,
  sampleDays,
  sampleModels,
  sampleProjects,
  sampleStats,
  type UsageGroup,
  type UsageRun,
} from "./index";

/*
 * Upstream's preview: the screen on the 1440 × 900 canvas with a run finishing every 3.4 s – its cost lands on
 * today's spend, its project and its model, the run count and the tokens, and flashes next to the total. It never
 * stops. The site's stage toolbar switches between Sample data, Loading state and Empty state; the catalog reads the
 * same states from ?state=loading / ?state=empty (useSearchParams inside Suspense). "Inbox" navigates as "Agent Inbox".
 */

const runs = [
  { task: "Ingest pipeline", project: "northwind", model: "sonnet", cost: 0.42 },
  { task: "Support triage", project: "platform", model: "haiku", cost: 0.06 },
  { task: "Benchmark suite", project: "evalkit", model: "opus", cost: 1.84 },
  { task: "Client dashboard", project: "northwind", model: "sonnet", cost: 0.67 },
  { task: "Billing webhooks", project: "platform", model: "sonnet", cost: 0.35 },
];

const round = (v: number) => Math.round(v * 100) / 100;

/** Adds a run's cost to one group's total and to its last day */
const addTo = (groups: UsageGroup[], id: string, cost: number) =>
  groups.map((g) =>
    g.id === id
      ? { ...g, amount: round(g.amount + cost), days: g.days?.map((d, i, all) => (i === all.length - 1 ? round(d + cost) : d)) }
      : g,
  );

export default function AgentUsageScreenDemo() {
  return (
    <Suspense fallback={null}>
      <AgentUsagePreview />
    </Suspense>
  );
}

function AgentUsagePreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  const [days, setDays] = useState(sampleDays);
  const [projects, setProjects] = useState(sampleProjects);
  const [models, setModels] = useState(sampleModels);
  const [latest, setLatest] = useState<UsageRun | null>(null);
  const [stats, setStats] = useState(sampleStats);

  useEffect(() => {
    let n = 0;
    const id = window.setInterval(() => {
      const run = runs[n % runs.length];
      n++;
      setDays((all) => all.map((d, i) => (i === all.length - 1 ? round(d + run.cost) : d)));
      setProjects((all) => addTo(all, run.project, run.cost));
      setModels((all) => addTo(all, run.model, run.cost));
      setLatest({ id: `run-${n}`, task: run.task, cost: run.cost });
      setStats((s) => ({ ...s, runs: (s.runs ?? 0) + 1, tokens: (s.tokens ?? 0) + Math.round(run.cost * 18e4) }));
    }, 3400);
    return () => window.clearInterval(id);
  }, []);

  return (
    <ScreenStage>
      <AgentUsageScreen
        loading={state === "loading"}
        empty={state === "empty"}
        days={days}
        projects={projects}
        models={models}
        stats={stats}
        latest={latest}
        onNavigate={(label) => navigate(label === "Inbox" ? "Agent Inbox" : label)}
      />
    </ScreenStage>
  );
}
