"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { CrmScreen } from "./index";

/*
 * Upstream's preview: the CRM on the 1440 × 900 screen canvas with its sample companies; nothing plays by itself.
 * the upstream site's stage toolbar switches Data (Sample · Loading · Empty); the catalog has no such toolbar, so the same
 * states open with ?state=loading / ?state=empty.
 * Sidebar items open the catalog page of the screen they stand for.
 * The query is read with useSearchParams (inside Suspense, which the statically rendered catalog page needs), so
 * router.push and history.pushState/replaceState switch the state in place without a remount.
 */
export default function CrmScreenDemo() {
  return (
    <Suspense fallback={null}>
      <CrmPreview />
    </Suspense>
  );
}

function CrmPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  return (
    <ScreenStage>
      <CrmScreen loading={state === "loading"} empty={state === "empty"} onNavigate={navigate} />
    </ScreenStage>
  );
}
