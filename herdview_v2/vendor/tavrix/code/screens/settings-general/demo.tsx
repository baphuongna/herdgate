"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { SettingsGeneralScreen } from "./index";

/*
 * Upstream's preview: the screen on the 1440 × 900 canvas with its sample workspace (Acme); nothing plays by itself.
 * the upstream site's stage toolbar switches between sample data and the loading state; the local catalog has no such
 * toolbar, so the loading state opens with ?state=loading. Sidebar items open the catalog page of the screen they
 * stand for ("Settings" back row → Assistant Home).
 * The query is read with useSearchParams (inside Suspense, which the statically rendered catalog page needs), so
 * router.push and history.pushState/replaceState switch the state in place without a remount.
 */
export default function SettingsGeneralScreenDemo() {
  return (
    <Suspense fallback={null}>
      <SettingsGeneralPreview />
    </Suspense>
  );
}

function SettingsGeneralPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  return (
    <ScreenStage>
      <SettingsGeneralScreen loading={state === "loading"} onNavigate={navigate} />
    </ScreenStage>
  );
}
