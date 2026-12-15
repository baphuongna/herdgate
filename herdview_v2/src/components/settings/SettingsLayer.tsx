"use client";

/*
 * The Settings layer (ticket 09 + kit-first ticket 05):
 *   - Mounted once by the app shell; opens on `#settings`, `#settings/<section>` and (learn-09) on a row.
 *   - Shares `SettingsContent` (Sketch-A left menu + grouped row cards) with the full `/settings` page (`SettingsScreen`).
 *   - Runs `watchChrome` to keep `<html data-theme>` synced to the Theme preference and OS appearance.
 */
import { Dialog } from "@tavrix/components/dialog";
import { useEffect, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { parseDeepLink, machineSettingsLink, SECTION_META, settingsLink, type SettingsSection, watchChrome } from "@/lib/client/back-layers";
import { useT, type MessageKey } from "@/lib/i18n";
import { revealSetting, useSettingReveal, type SettingRevealRequest } from "@/ui/settings/reveal";
import { SettingsContent } from "./SettingsContent.tsx";

/** Opens the layer on a section (or the first one) by writing the link the layer listens to. */
export function openSettings(section?: SettingsSection): void {
  location.hash = settingsLink(section ?? null);
}

/** What the command palette lists for Settings: a label key and what to do, one per section. */
export interface SettingsPaletteAction {
  id: string;
  label: MessageKey;
  run: () => void;
}

export const settingsPaletteActions: readonly SettingsPaletteAction[] = SECTION_META.map((section) => ({
  id: `settings.${section.id}`,
  label: section.label,
  run: () => openSettings(section.id),
}));

const clearHash = (): void => history.replaceState(null, "", location.pathname + location.search);

/** Hash là nguồn sự thật cho "layer đang mở không, ở mục nào và ở hàng nào"; tìm kiếm và mục chọn sống ở đây. */
function useSettingsLayer() {
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState<SettingsSection>("appearance");
  const [query, setQuery] = useState("");
  const [target, setTarget] = useState<SettingRevealRequest | null>(null);
  const [machine, setMachine] = useState<string | null>(null);

  useEffect(() => watchChrome(), []);
  useEffect(() => {
    const follow = (): void => {
      const link = parseDeepLink(location.hash);
      if (link?.kind !== "settings") { setOpen(false); setTarget(null); return; }
      if (link.section) setSection(link.section);
      setQuery("");
      setTarget(link.setting ? revealSetting(link.setting) : null);
      setMachine(link.machine ?? null);
      setOpen(true);
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);

  const choose = (next: SettingsSection): void => { setSection(next); setTarget(null); setMachine(null); history.replaceState(null, "", settingsLink(next)); };
  // learn-10: a machine's page is its own URL, so Back and a shared link both land on it.
  const openMachine = (id: string | null): void => { setMachine(id); history.replaceState(null, "", id ? machineSettingsLink(id) : settingsLink("machines")); };
  const close = (): void => { setOpen(false); clearHash(); };
  return { open, section, query, setQuery, target, setTarget, machine, openMachine, choose, close };
}

export function SettingsLayer() {
  const { t } = useT();
  const { open, section, query, setQuery, target, setTarget, machine, openMachine, choose, close } = useSettingsLayer();
  useSettingReveal(target, `[data-testid="${TESTID.settings.layer}"]`);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => { if (!next) close(); }}
      title={t("settings.title")}
      description={t("settings.subtitle")}
      size="lg"
      data-testid={TESTID.settings.layer}
      data-section={section}
    >
      <SettingsContent section={section} query={query} onQuery={setQuery} onChoose={choose} onTarget={setTarget} machine={machine} onMachine={openMachine} />
    </Dialog>
  );
}
