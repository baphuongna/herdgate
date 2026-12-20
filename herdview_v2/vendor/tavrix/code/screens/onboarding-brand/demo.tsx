"use client";

import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { OnboardingBrandScreen } from "./index";

export default function OnboardingBrandScreenDemo() {
  const navigate = useScreenNavigate();
  return (
    <ScreenStage>
      {/* upstream focuses the field only in its full-page view; the stage preview doesn't */}
      <OnboardingBrandScreen
        autoFocus={false}
        autoType="Northwind Co."
        onBack={() => navigate("Onboarding: Website")}
        onContinue={() => navigate("Onboarding: Tone")}
      />
    </ScreenStage>
  );
}
