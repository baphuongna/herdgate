"use client";

/*
 * Dedicated Sketch-A Settings page (`/settings`, kit-first ticket 05, sketches/a-set.jpg):
 *   - Lives inside the same AppShell frame as Workbench, Needs you, Machines, and Activity.
 *   - Top nav: `Machines · Activity · Settings` (active).
 *   - Left menu (`General / Terminal / Keys / Alerts / Machines & pairing / Quick replies / Data / About`)
 *     + grouped row cards on the right via `SettingsContent`.
 */
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { SecondaryTopNav } from "@/components/shell/SecondaryTopNav";
import type { SettingsSection } from "@/lib/client/back-layers";
import { useT } from "@/lib/i18n";
import { SettingsContent } from "./SettingsContent.tsx";

export function SettingsScreen() {
  const { t } = useT();
  const [section, setSection] = useState<SettingsSection>("appearance");
  const [query, setQuery] = useState("");

  return (
    <div
      data-testid={TESTID.settings.screen}
      data-section={section}
      className="flex min-h-0 w-full flex-1 flex-col overflow-hidden"
    >
      <SecondaryTopNav current="settings" onSettings={() => setSection("appearance")} />
      <main className="min-h-0 w-full flex-1 overflow-x-hidden overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[920px] flex-col gap-5 px-4 py-6 md:px-6">
          <h1 className="sr-only">{t("settings.title")}</h1>
          <SettingsContent section={section} query={query} onQuery={setQuery} onChoose={setSection} />
        </div>
      </main>
    </div>
  );
}
