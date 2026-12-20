"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { AgentAnalyticsScreen } from "./index";

/*
 * Upstream's preview: the screen on the 1440 × 900 canvas, still (nothing plays by itself). The site's stage toolbar
 * switches between Sample data, Loading state and Empty state; the catalog reads the same states from
 * ?state=loading / ?state=empty (useSearchParams inside Suspense).
 */

export default function AgentAnalyticsScreenDemo() {
  return (
    <Suspense fallback={null}>
      <AgentAnalyticsPreview />
    </Suspense>
  );
}

function AgentAnalyticsPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  return (
    <ScreenStage>
      <AgentAnalyticsScreen loading={state === "loading"} empty={state === "empty"} onNavigate={navigate} />
    </ScreenStage>
  );
}
