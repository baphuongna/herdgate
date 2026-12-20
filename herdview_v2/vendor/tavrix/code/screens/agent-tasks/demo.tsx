"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { AgentTasksScreen } from "./index";

/*
 * Upstream's preview: the screen on the 1440 × 900 canvas with its sample tasks, nothing playing by itself. The
 * site's stage toolbar switches Sample data · Loading state · Empty state; the catalog has no toolbar, so the same
 * states open with ?state=loading / ?state=empty (read with useSearchParams inside Suspense). ?task=<id> opens that
 * task, like upstream's ?task= (the screen remounts when it changes). Upstream sends "Inbox" as "Agent Inbox", and
 * Decide / Needs you open the task's ask there (?item=<ask id>).
 */
export default function AgentTasksScreenDemo() {
  return (
    <Suspense fallback={null}>
      <AgentTasksPreview />
    </Suspense>
  );
}

function AgentTasksPreview() {
  const navigate = useScreenNavigate();
  const params = useSearchParams();
  const state = params.get("state");
  const task = params.get("task") ?? undefined;
  return (
    <ScreenStage>
      <AgentTasksScreen
        key={task}
        loading={state === "loading"}
        empty={state === "empty"}
        defaultSelected={task}
        onNavigate={(label) => navigate(label === "Inbox" ? "Agent Inbox" : label)}
        onOpenInbox={(_, ask) => navigate("Agent Inbox", ask ? { item: ask } : undefined)}
      />
    </ScreenStage>
  );
}
