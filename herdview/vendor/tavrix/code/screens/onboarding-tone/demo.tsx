"use client";

import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { OnboardingToneScreen } from "./index";

export default function OnboardingToneScreenDemo() {
  const navigate = useScreenNavigate();
  return (
    <ScreenStage>
      {/* upstream focuses the field only in its full-page view; the stage preview doesn't */}
      <OnboardingToneScreen
        autoFocus={false}
        onBack={() => navigate("Onboarding: Brand")}
        onContinue={() => navigate("Onboarding: Ready")}
      />
    </ScreenStage>
  );
}
