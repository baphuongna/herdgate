"use client";

import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { OnboardingScreen } from "./index";

/*
 * Upstream's preview: the screen on the 1440 × 900 canvas, opened on step 2 (Connect your tools) with the workspace
 * step done; nothing plays by itself. Sidebar items and the success panel's next steps open the catalog page of the
 * screen they stand for.
 */
export default function OnboardingScreenDemo() {
  const navigate = useScreenNavigate();
  return (
    <ScreenStage>
      <OnboardingScreen onNavigate={navigate} />
    </ScreenStage>
  );
}
