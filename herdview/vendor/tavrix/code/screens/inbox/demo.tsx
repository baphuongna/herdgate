"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { InboxScreen } from "./index";

/*
 * Upstream's preview: the inbox on the 1440 × 900 screen canvas with sample data; nothing plays by itself.
 * the upstream site's stage toolbar switches Data (Sample · Loading · Empty); the local catalog has no such toolbar, so
 * the same states open from the URL: ?state=loading or ?state=empty. ?item=<id> opens that item, like upstream's
 * ?item= (the screen remounts when it changes).
 * The query is read with useSearchParams inside Suspense, so router.push switches the state in place.
 */
export default function InboxScreenDemo() {
  return (
    <Suspense fallback={null}>
      <InboxPreview />
    </Suspense>
  );
}

function InboxPreview() {
  const navigate = useScreenNavigate();
  const params = useSearchParams();
  const state = params.get("state");
  const item = params.get("item") ?? undefined;
  return (
    <ScreenStage>
      <InboxScreen
        key={item}
        loading={state === "loading"}
        empty={state === "empty"}
        defaultSelected={item}
        onNavigate={navigate}
      />
    </ScreenStage>
  );
}
