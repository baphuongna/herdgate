"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { SettingsMembersScreen } from "./index";

/*
 * Upstream's preview: the screen on the 1440 × 900 canvas with the Acme members (six people, one invited) on the
 * Members tab; nothing plays by itself. the upstream site's stage toolbar switches Data (Sample · Loading · Empty); the
 * local catalog has no such toolbar, so the same states open from the URL: ?state=loading or ?state=empty. Sidebar
 * items open the catalog page of the screen they stand for ("Settings" back row → Assistant Home). Reading the query
 * with useSearchParams needs a Suspense boundary on the statically rendered catalog page.
 */
export default function SettingsMembersScreenDemo() {
  return (
    <Suspense fallback={null}>
      <SettingsMembersPreview />
    </Suspense>
  );
}

function SettingsMembersPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  return (
    <ScreenStage>
      <SettingsMembersScreen loading={state === "loading"} empty={state === "empty"} onNavigate={navigate} />
    </ScreenStage>
  );
}
