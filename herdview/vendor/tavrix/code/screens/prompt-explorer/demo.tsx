"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { PromptExplorerScreen } from "./index";

/*
 * Upstream's preview: the prompt explorer on the 1440 × 900 screen canvas with sample data; nothing plays by itself
 * (only the hero's gradient drifts). the upstream site's stage toolbar switches Data (Sample · Loading · Empty); the
 * local catalog has no such toolbar, so the same states open from the URL: ?state=loading or ?state=empty.
 * The query is read with useSearchParams inside Suspense, so router.push switches the state in place.
 */
export default function PromptExplorerScreenDemo() {
  return (
    <Suspense fallback={null}>
      <PromptExplorerPreview />
    </Suspense>
  );
}

function PromptExplorerPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  return (
    <ScreenStage>
      <PromptExplorerScreen loading={state === "loading"} empty={state === "empty"} onNavigate={navigate} />
    </ScreenStage>
  );
}
