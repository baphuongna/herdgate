"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { SettingsSubscriptionScreen } from "./index";

/*
 * Upstream's preview: the screen on the 1440 × 900 canvas with its sample billing (Pro, 6 seats, four invoices);
 * nothing plays by itself. the upstream site's stage toolbar switches between sample data, the loading state and the
 * empty state (a new subscription without invoices); the local catalog has no such toolbar, so those open with
 * ?state=loading and ?state=empty. Sidebar items open the catalog page of the screen they stand for ("Manage
 * members" and the seats' + → Members).
 * The query is read with useSearchParams (inside Suspense, which the statically rendered catalog page needs), so
 * router.push and history.pushState/replaceState switch the state in place without a remount.
 */
export default function SettingsSubscriptionScreenDemo() {
  return (
    <Suspense fallback={null}>
      <SettingsSubscriptionPreview />
    </Suspense>
  );
}

function SettingsSubscriptionPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  return (
    <ScreenStage>
      <SettingsSubscriptionScreen loading={state === "loading"} empty={state === "empty"} onNavigate={navigate} />
    </ScreenStage>
  );
}
