"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { AgentThreadScreen, type AgentThreadSimulation } from "./index";

/*
 * Upstream's preview: the built-in sample thread in its "Live" scenario on the 1440 × 900 canvas. the upstream site's
 * stage toolbar picks the scenario (Live · Decision · Scrolled up · Offline · Uploading · Dictating · Away summary ·
 * Error · Loading) and remounts the thread; the local catalog has no toolbar, so ?state=<id> picks it
 * (decision, scrolled, offline, uploading, dictating, away, error, loading). Sidebar items open the screen they stand
 * for ("Inbox" → Agent Inbox), a task's "Show in Tasks" opens Agent Tasks with ?task=, inbox links open the inbox.
 * The query is read with useSearchParams inside Suspense, which the statically rendered catalog page needs.
 */
const SCENARIOS: AgentThreadSimulation[] = [
  "live",
  "decision",
  "scrolled",
  "offline",
  "uploading",
  "dictating",
  "away",
  "error",
];

export default function AgentThreadScreenDemo() {
  return (
    <Suspense fallback={null}>
      <AgentThreadPreview />
    </Suspense>
  );
}

function AgentThreadPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  const loading = state === "loading";
  const scenario = SCENARIOS.find((id) => id === state) ?? "live";

  return (
    <ScreenStage>
      <AgentThreadScreen
        key={state ?? "live"}
        simulate={scenario}
        loading={loading}
        onNavigate={(label: string) => navigate(label === "Inbox" ? "Agent Inbox" : label)}
        onShowTask={(task) => navigate("Tasks", { task })}
        onOpenInbox={(item) => navigate("Agent Inbox", item ? { item } : undefined)}
      />
    </ScreenStage>
  );
}
