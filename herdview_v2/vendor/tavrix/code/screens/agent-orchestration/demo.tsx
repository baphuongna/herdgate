"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { AgentOrchestrationScreen } from "./index";

/*
 * Upstream's preview: the screen on the 1440 × 900 canvas with the sample run live – its clock runs on inside the
 * screen (running agents add time, tokens and cost). The site's stage toolbar switches between Sample data, Loading
 * state and Empty state; the catalog reads the same states from ?state=loading / ?state=empty (useSearchParams inside
 * Suspense).
 */

export default function AgentOrchestrationScreenDemo() {
  return (
    <Suspense fallback={null}>
      <AgentOrchestrationPreview />
    </Suspense>
  );
}

function AgentOrchestrationPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  return (
    <ScreenStage>
      <AgentOrchestrationScreen loading={state === "loading"} empty={state === "empty"} onNavigate={navigate} />
    </ScreenStage>
  );
}
