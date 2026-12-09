"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { SettingsPreferencesScreen } from "./index";

/*
 * Upstream's preview: the screen on the 1440 × 900 canvas with its sample preferences (Claude Sonnet, web search and
 * image generation on, three memories); nothing plays by itself. the upstream site's stage toolbar switches Data
 * (Sample · Loading · Empty); the local catalog has no such toolbar, so those states open with ?state=loading or
 * ?state=empty. Sidebar items and "Start a chat" open the catalog page of the screen they stand for.
 * The query is read with useSearchParams (inside Suspense, which the statically rendered catalog page needs), so
 * router.push and history.pushState/replaceState switch the state in place without a remount.
 */
export default function SettingsPreferencesScreenDemo() {
  return (
    <Suspense fallback={null}>
      <SettingsPreferencesPreview />
    </Suspense>
  );
}

function SettingsPreferencesPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  return (
    <ScreenStage>
      <SettingsPreferencesScreen loading={state === "loading"} empty={state === "empty"} onNavigate={navigate} />
    </ScreenStage>
  );
}
