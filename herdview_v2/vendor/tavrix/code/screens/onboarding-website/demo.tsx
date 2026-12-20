"use client";

import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { OnboardingWebsiteScreen } from "./index";

export default function OnboardingWebsiteScreenDemo() {
  const navigate = useScreenNavigate();
  return (
    <ScreenStage>
      {/* upstream focuses the field only in its full-page view; the stage preview doesn't */}
      <OnboardingWebsiteScreen autoFocus={false} autoType="northwind.com" onContinue={() => navigate("Onboarding: Brand")} />
    </ScreenStage>
  );
}
