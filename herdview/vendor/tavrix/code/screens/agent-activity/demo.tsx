"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { AgentActivityScreen } from "./index";

/*
 * Upstream's preview: the screen on the 1440 × 900 canvas with its sample steps, nothing playing by itself. The site's
 * stage toolbar switches it between Sample data, Loading state and Empty state; the catalog has no such toolbar, so
 * the same states open with ?state=loading / ?state=empty (read with useSearchParams inside Suspense, so a soft
 * navigation switches the state in place). Upstream's navigation sends "Inbox" as "Agent Inbox".
 */
export default function AgentActivityScreenDemo() {
  return (
    <Suspense fallback={null}>
      <AgentActivityPreview />
    </Suspense>
  );
}

function AgentActivityPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  return (
    <ScreenStage>
      <AgentActivityScreen
        loading={state === "loading"}
        empty={state === "empty"}
        onNavigate={(label) => navigate(label === "Inbox" ? "Agent Inbox" : label)}
      />
    </ScreenStage>
  );
}
