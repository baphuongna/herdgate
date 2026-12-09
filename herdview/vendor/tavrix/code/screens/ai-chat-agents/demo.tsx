"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { AiChatAgentsScreen } from "./index";

/*
 * Upstream's preview: the agent-run chat on the 1440 × 900 screen canvas. The screen plays its sample run by itself
 * on mount (no demo choreography on top). the upstream site's stage toolbar switches Data (Sample · Loading · Empty); the
 * local catalog has no such toolbar, so the same states open from the URL: ?state=loading or ?state=empty (read with
 * useSearchParams inside Suspense).
 */
export default function AiChatAgentsScreenDemo() {
  return (
    <Suspense fallback={null}>
      <AiChatAgentsPreview />
    </Suspense>
  );
}

function AiChatAgentsPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  return (
    <ScreenStage>
      <AiChatAgentsScreen
        loading={state === "loading"}
        empty={state === "empty"}
        onNavigate={navigate}
      />
    </ScreenStage>
  );
}
