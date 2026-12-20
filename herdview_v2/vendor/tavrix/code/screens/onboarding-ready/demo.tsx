"use client";

import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { OnboardingReadyScreen, type OnboardingStep } from "./index";

const STEP_SCREENS: Record<OnboardingStep, string> = {
  1: "Onboarding: Website",
  2: "Onboarding: Brand",
  3: "Onboarding: Tone",
};

export default function OnboardingReadyScreenDemo() {
  const navigate = useScreenNavigate();
  return (
    <ScreenStage>
      {/* upstream focuses "Open dashboard" only in its full-page view; the stage preview doesn't */}
      <OnboardingReadyScreen
        autoFocus={false}
        onBack={() => navigate("Onboarding: Tone")}
        onEdit={(step) => navigate(STEP_SCREENS[step])}
      />
    </ScreenStage>
  );
}
