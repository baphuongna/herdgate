"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { AgentsScreen, sampleAgents, sampleSteps, type Agent } from "./index";

/*
 * Upstream's preview: the team on the 1440 × 900 canvas. Every 2.6 s the next working agent (Builder, Reviewer,
 * Writer in turn) moves to its next step; finishing its last step counts one more run. The demo owns the list, so
 * Pause/Resume and New agent survive those ticks. The site's stage toolbar switches Sample data · Loading · Empty;
 * the catalog opens those with ?state=loading / ?state=empty. Upstream's navigation stays put on "Agents" and sends
 * "Inbox" as "Agent Inbox".
 */
export default function AgentsScreenDemo() {
  return (
    <Suspense fallback={null}>
      <AgentsPreview />
    </Suspense>
  );
}

function AgentsPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  const [agents, setAgents] = useState<Agent[]>(() => sampleAgents());

  useEffect(() => {
    const order = Object.keys(sampleSteps);
    let tick = 0;
    const timer = window.setInterval(() => {
      const id = order[tick % order.length];
      tick++;
      setAgents((all) =>
        all.map((agent) => {
          if (agent.id !== id || agent.status !== "working") return agent;
          const steps = sampleSteps[id];
          const at = steps.indexOf(agent.doing ?? "");
          return { ...agent, doing: steps[(at + 1) % steps.length], runs: at === steps.length - 1 ? agent.runs + 1 : agent.runs };
        }),
      );
    }, 2600);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <ScreenStage>
      <AgentsScreen
        loading={state === "loading"}
        empty={state === "empty"}
        agents={agents}
        onNavigate={(label) => label !== "Agents" && navigate(label === "Inbox" ? "Agent Inbox" : label)}
        onPause={(agent, paused) =>
          setAgents((all) =>
            all.map((a) =>
              a.id === agent.id
                ? { ...a, status: paused ? "paused" : "idle", doing: undefined, lastRun: a.lastRun ?? Date.now() }
                : a,
            ),
          )
        }
        onCreate={(agent) => setAgents((all) => [...all, agent])}
      />
    </ScreenStage>
  );
}
