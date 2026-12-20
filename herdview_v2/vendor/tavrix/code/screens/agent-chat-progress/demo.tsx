"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { AgentChatProgressScreen } from "./index";

/*
 * Upstream's preview: the screen on the 1440 × 900 canvas with its sample chat, nothing playing by itself. The site's
 * stage toolbar switches it between Sample data, Loading state and Empty state; the catalog has no such toolbar, so
 * the same states open with ?state=loading / ?state=empty. Like upstream's picker, a
 * state change keeps the shell mounted (it keeps the chats it mounted with).
 * The query is read with useSearchParams (inside Suspense, which the statically rendered catalog page needs), so
 * router.push and history.pushState/replaceState switch the state in place without a remount.
 */
export default function AgentChatProgressScreenDemo() {
  return (
    <Suspense fallback={null}>
      <AgentChatProgressPreview />
    </Suspense>
  );
}

function AgentChatProgressPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  return (
    <ScreenStage>
      <AgentChatProgressScreen loading={state === "loading"} empty={state === "empty"} onNavigate={navigate} />
    </ScreenStage>
  );
}
