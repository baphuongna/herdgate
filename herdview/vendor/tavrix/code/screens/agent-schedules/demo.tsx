"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { AgentSchedulesScreen, sampleSchedules } from "./index";

/*
 * Upstream's preview: the Schedules screen on the 1440 × 900 canvas. Its sample is made when the preview mounts,
 * with the Competitor scan due six seconds later – so the line starts moving, the scan runs for nine seconds and the
 * line settles again. The site's stage toolbar switches Sample data · Loading · Empty; the catalog opens those with
 * ?state=loading / ?state=empty. Navigation sends "Inbox" as "Agent Inbox".
 */
export default function AgentSchedulesScreenDemo() {
  return (
    <Suspense fallback={null}>
      <SchedulesPreview />
    </Suspense>
  );
}

function SchedulesPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  const [schedules] = useState(sampleSchedules);
  return (
    <ScreenStage>
      <AgentSchedulesScreen
        loading={state === "loading"}
        empty={state === "empty"}
        schedules={schedules}
        onNavigate={(label) => navigate(label === "Inbox" ? "Agent Inbox" : label)}
      />
    </ScreenStage>
  );
}
