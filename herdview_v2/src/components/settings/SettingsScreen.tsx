"use client";

/*
 * Dedicated Sketch-A Settings page (`/settings`, kit-first ticket 05, sketches/a-set.jpg; one long scroll since ticket 17):
 *   - Lives inside the same AppShell frame as Workbench, Needs you, Machines, and Activity.
 *   - Top nav: `Machines · Activity · Settings` (active).
 *   - Every section in turn (General / Terminal / Keys / Alerts / Machines & pairing / Quick replies / Data / About),
 *     each under its heading; an index on the left (desktop) or a chip row (phone) jumps to one.
 *   - learn-09: a search names rows; a pick scrolls this page to that row and lights it (the page owns the reveal).
 */
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { SecondaryTopNav } from "@/components/shell/SecondaryTopNav";
import type { SettingsSection } from "@/lib/client/back-layers";
import { useT } from "@/lib/i18n";
import { useSettingReveal, type SettingRevealRequest } from "@/ui/settings/reveal";
import { SettingsContent } from "./SettingsContent.tsx";

export function SettingsScreen() {
  const { t } = useT();
  const [section, setSection] = useState<SettingsSection>("appearance");
  const [query, setQuery] = useState("");
  const [target, setTarget] = useState<SettingRevealRequest | null>(null);
  const [machine, setMachine] = useState<string | null>(null);
  useSettingReveal(target, `[data-testid="${TESTID.settings.screen}"]`);

  return (
    <div
      data-testid={TESTID.settings.screen}
      data-section={section}
      className="flex min-h-0 w-full flex-1 flex-col overflow-hidden"
    >
      <SecondaryTopNav current="settings" onSettings={() => setSection("appearance")} />
      <main className="min-h-0 w-full flex-1 overflow-x-hidden overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[1080px] flex-col px-4 py-6 md:px-6">
          <h1 className="sr-only">{t("settings.title")}</h1>
          <SettingsContent mode="page" section={section} query={query} onQuery={setQuery} onChoose={setSection} onTarget={setTarget} machine={machine} onMachine={setMachine} />
        </div>
      </main>
    </div>
  );
}
