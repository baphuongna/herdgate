"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { SettingsPrivacyScreen } from "./index";

/*
 * Upstream's preview: the screen on the 1440 × 900 canvas with its sample settings (product analytics on, three
 * sessions, three shared chats); nothing plays by itself. the upstream site's stage toolbar switches between sample data,
 * the loading state and the empty state; the local catalog has no such toolbar, so they open with ?state=loading /
 * ?state=empty. Sidebar items (and "Open chats" in the empty state) open the catalog page of the screen they stand for.
 * The query is read with useSearchParams (inside Suspense, which the statically rendered catalog page needs), so
 * router.push and history.pushState/replaceState switch the state in place without a remount.
 */
export default function SettingsPrivacyScreenDemo() {
  return (
    <Suspense fallback={null}>
      <SettingsPrivacyPreview />
    </Suspense>
  );
}

function SettingsPrivacyPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  return (
    <ScreenStage>
      <SettingsPrivacyScreen loading={state === "loading"} empty={state === "empty"} onNavigate={navigate} />
    </ScreenStage>
  );
}
