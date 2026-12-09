"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { AgentHandoffsScreen } from "./index";

/*
 * Upstream's preview: the screen on the 1440 × 900 canvas; the run plays itself step by step (inside the screen) until
 * the deploy gate waits for you. The site's stage toolbar switches between Sample data, Loading state and Empty state;
 * the catalog reads the same states from ?state=loading / ?state=empty (useSearchParams inside Suspense).
 */

export default function AgentHandoffsScreenDemo() {
  return (
    <Suspense fallback={null}>
      <AgentHandoffsPreview />
    </Suspense>
  );
}

function AgentHandoffsPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  return (
    <ScreenStage>
      <AgentHandoffsScreen loading={state === "loading"} empty={state === "empty"} onNavigate={navigate} />
    </ScreenStage>
  );
}
