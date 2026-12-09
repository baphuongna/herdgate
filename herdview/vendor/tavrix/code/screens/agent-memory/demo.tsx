"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { AgentMemoryScreen, sampleMemories, type AgentMemory } from "./index";

/*
 * Upstream's preview: the screen on the 1440 × 900 canvas with the sample memories, kept in the demo's state. Every
 * 3.2 s the agent "uses" the next memory of a fixed round (count + 1, last used now, a new line in Where it was used),
 * so its row lights up; this never stops. The site's stage toolbar switches Sample data · Loading state · Empty state;
 * the catalog has no toolbar, so the same states open with ?state=loading / ?state=empty (useSearchParams inside
 * Suspense). Upstream sends "Inbox" as "Agent Inbox".
 */
const USES: { id: string; task: string; how: string }[] = [
  { id: "tests", task: "Billing webhooks", how: "Waited for the last test before deploying" },
  { id: "short", task: "Ingest pipeline", how: "Asked about the queue in two lines" },
  { id: "priya", task: "Onboarding emails", how: "Sent the third email to Priya first" },
  { id: "british", task: "Onboarding emails", how: "Wrote 'organise' in the third email" },
  { id: "friday", task: "Weekly update", how: "Kept it for Monday 9:00" },
  { id: "events", task: "Ingest pipeline", how: "Added the version to the replay format" },
];

export default function AgentMemoryScreenDemo() {
  return (
    <Suspense fallback={null}>
      <AgentMemoryPreview />
    </Suspense>
  );
}

function AgentMemoryPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  const [memories, setMemories] = useState<AgentMemory[]>(sampleMemories);

  useEffect(() => {
    let round = 0;
    const id = window.setInterval(() => {
      const use = USES[round++ % USES.length];
      const at = Date.now();
      setMemories((list) =>
        list.map((m) =>
          m.id === use.id ? { ...m, uses: (m.uses ?? 0) + 1, usedAt: at, usedIn: [{ task: use.task, how: use.how, at }, ...(m.usedIn ?? [])] } : m,
        ),
      );
    }, 3200);
    return () => window.clearInterval(id);
  }, []);

  return (
    <ScreenStage>
      <AgentMemoryScreen
        loading={state === "loading"}
        empty={state === "empty"}
        memories={memories}
        onNavigate={(label) => navigate(label === "Inbox" ? "Agent Inbox" : label)}
        onChange={(memory) => setMemories((list) => list.map((m) => (m.id === memory.id ? memory : m)))}
        onForget={(id) => setMemories((list) => list.filter((m) => m.id !== id))}
        onRestore={(memory, index) =>
          setMemories((list) => (list.some((m) => m.id === memory.id) ? list : [...list.slice(0, index), memory, ...list.slice(index)]))
        }
        onKeep={(id) => setMemories((list) => list.map((m) => (m.id === id ? { ...m, review: false } : m)))}
        onCreate={(memory) => setMemories((list) => [memory, ...list])}
      />
    </ScreenStage>
  );
}
