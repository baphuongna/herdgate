"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { SettingsModelsScreen } from "./index";

/*
 * Upstream's preview: the screen on the 1440 × 900 canvas with its sample providers; only the Model Wheel next to
 * Auto turns by itself. the upstream site's stage toolbar switches Data (Sample · Loading · Empty); the local catalog has
 * no such toolbar, so those states open from the URL: ?state=loading or ?state=empty. Sidebar items open the catalog
 * page of the screen they stand for ("Settings" back row → Settings Profile). The query is read with
 * useSearchParams, which needs a Suspense boundary on the statically rendered catalog page.
 */
export default function SettingsModelsScreenDemo() {
  return (
    <Suspense fallback={null}>
      <SettingsModelsPreview />
    </Suspense>
  );
}

function SettingsModelsPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  return (
    <ScreenStage>
      <SettingsModelsScreen loading={state === "loading"} empty={state === "empty"} onNavigate={navigate} />
    </ScreenStage>
  );
}
