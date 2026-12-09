"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { AgentPermissionsScreen } from "./index";

/*
 * Upstream's preview: the screen on the 1440 × 900 canvas with its sample rules and Stripe open in the work area,
 * nothing playing by itself. The site's stage toolbar switches it between Sample data, Loading state and Empty state;
 * the catalog has no such toolbar, so the same states open with ?state=loading / ?state=empty (read with
 * useSearchParams inside Suspense). Upstream's navigation sends "Inbox" as "Agent Inbox".
 */
export default function AgentPermissionsScreenDemo() {
  return (
    <Suspense fallback={null}>
      <AgentPermissionsPreview />
    </Suspense>
  );
}

function AgentPermissionsPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  return (
    <ScreenStage>
      <AgentPermissionsScreen
        loading={state === "loading"}
        empty={state === "empty"}
        onNavigate={(label) => navigate(label === "Inbox" ? "Agent Inbox" : label)}
      />
    </ScreenStage>
  );
}
