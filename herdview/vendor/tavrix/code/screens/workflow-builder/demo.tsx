"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { WorkflowBuilderScreen } from "./index";

/*
 * Upstream's preview: the screen on the 1440 × 900 canvas with its sample workflow (New signup → AI Agent → HTTP
 * request → Branch → Notification / Send email); nothing plays by itself (Run steps through the nodes when
 * clicked). The site's stage toolbar switches Sample data / Loading / Empty; the catalog has no such toolbar, so
 * the same states open with ?state=loading / ?state=empty. The screen keeps itself mounted across a state change
 * like upstream (it resets its own nodes). The query is read with useSearchParams inside Suspense.
 */
export default function WorkflowBuilderScreenDemo() {
  return (
    <Suspense fallback={null}>
      <WorkflowBuilderPreview />
    </Suspense>
  );
}

function WorkflowBuilderPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  return (
    <ScreenStage>
      <WorkflowBuilderScreen loading={state === "loading"} empty={state === "empty"} onNavigate={navigate} />
    </ScreenStage>
  );
}
