"use client";

import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { AssistantHomeScreen } from "./index";

/* Upstream's preview: the start page on the 1440 × 900 screen canvas with sample data. Sidebar items (and the
   sidebar's chats) open the catalog page of the screen they stand for. Nothing plays by itself. */
export default function AssistantHomeScreenDemo() {
  const navigate = useScreenNavigate();
  return (
    <ScreenStage>
      <AssistantHomeScreen onNavigate={navigate} />
    </ScreenStage>
  );
}
