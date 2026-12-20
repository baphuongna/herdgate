"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { AssistantOverviewScreen } from "./index";

/*
 * Upstream's preview: the overview on the 1440 × 900 screen canvas with sample data; nothing plays by itself.
 * the upstream site's stage toolbar switches Data (Sample · Loading · Empty); the local catalog has no such toolbar, so
 * the same states open from the URL: ?state=loading or ?state=empty.
 * The query is read with useSearchParams (inside Suspense, which the statically rendered catalog page needs), so
 * router.push and history.pushState/replaceState switch the state in place without a remount.
 */
export default function AssistantOverviewScreenDemo() {
  return (
    <Suspense fallback={null}>
      <AssistantOverviewPreview />
    </Suspense>
  );
}

function AssistantOverviewPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  return (
    <ScreenStage>
      <AssistantOverviewScreen loading={state === "loading"} empty={state === "empty"} onNavigate={navigate} />
    </ScreenStage>
  );
}
