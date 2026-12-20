"use client";

import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { AgentChatScreen } from "./index";

/* Upstream's preview: the screen with sample data on the 1440 × 900 canvas (the upstream site's Loading / Empty state
   switches are page chrome; the screen takes them as `loading` / `empty`). Sidebar items open the catalog page of
   the screen they stand for. Nothing plays by itself. */
export default function AgentChatScreenDemo() {
  const navigate = useScreenNavigate();
  return (
    <ScreenStage>
      <AgentChatScreen onNavigate={navigate} />
    </ScreenStage>
  );
}
