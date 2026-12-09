"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { AgentToolCallsScreen } from "./index";

/*
 * Upstream's preview: the Ops agent's tool calls on the 1440 × 900 canvas, live (the screen keeps calling tools on
 * its own timer). the upstream site's stage toolbar has a "Data" menu (Sample · Loading · Empty); the catalog opens those
 * with ?state=loading / ?state=empty, and ?layout=canvas|compact picks the board layout like upstream's preview does.
 * Both are read with useSearchParams inside Suspense. Sidebar items open the screen they stand for.
 */
export default function AgentToolCallsScreenDemo() {
  return (
    <Suspense fallback={null}>
      <AgentToolCallsPreview />
    </Suspense>
  );
}

function AgentToolCallsPreview() {
  const navigate = useScreenNavigate();
  const params = useSearchParams();
  const state = params.get("state");
  const layoutParam = params.get("layout");
  const layout =
    layoutParam === "canvas" || layoutParam === "compact" ? layoutParam : "org";
  return (
    <ScreenStage>
      <AgentToolCallsScreen
        loading={state === "loading"}
        empty={state === "empty"}
        layout={layout}
        onNavigate={(label) => navigate(label)}
      />
    </ScreenStage>
  );
}
