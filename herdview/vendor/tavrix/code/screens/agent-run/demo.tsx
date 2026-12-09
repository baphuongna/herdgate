"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { AgentRunScreen } from "./index";

/*
 * Upstream's preview: the sample run playing itself on the 1440 × 900 canvas. the upstream site's stage toolbar has a
 * "Data" menu (Sample · Loading · Empty); the local catalog has no toolbar, so ?state=loading|empty picks those.
 * The query is read with useSearchParams inside Suspense, which the statically rendered catalog page needs.
 * Sidebar items and "View in Chat" / "New run" open the screen they stand for.
 */
export default function AgentRunScreenDemo() {
  return (
    <Suspense fallback={null}>
      <AgentRunPreview />
    </Suspense>
  );
}

function AgentRunPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  return (
    <ScreenStage>
      <AgentRunScreen
        key={state ?? "sample"}
        loading={state === "loading"}
        empty={state === "empty"}
        onNavigate={(label: string) => navigate(label)}
      />
    </ScreenStage>
  );
}
