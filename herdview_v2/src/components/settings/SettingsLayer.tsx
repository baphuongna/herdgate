"use client";

/*
 * The Settings layer (ticket 09). Layout borrowed from the base `settings-general` + `command-search` screens (T3, read, not
 * imported): a dialog with a search box and the section list on the left (a stacked list on a phone), one section on the right.
 * Built from T2: base dialog, text-field, button. Mounted once by the app shell; it opens on `#settings` and
 * `#settings/<section>` (a pre-round-4 name such as `#settings/language` opens the section it was folded into), keeps the hash
 * in step with the section on screen, and clears it on close. Search runs `matchSections` over the sections' words in both
 * languages. `watchChrome` is started here: it repaints <html data-theme> whenever the theme pref or the OS appearance changes.
 * The palette (ticket 11) lists `settingsPaletteActions`: one action per section plus Diagnostics.
 */
import { Dialog } from "@tavrix/components/dialog";
import { TextField } from "@tavrix/components/text-field";
import { useEffect, useState, type ComponentType } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { matchSections, parseDeepLink, SECTION_META, settingsLink, type SettingsSection, watchChrome } from "@/lib/client/back-layers";
import { useT, type MessageKey } from "@/lib/i18n";
import { AppearanceSection } from "./AppearanceSection.tsx";
import { AboutSection, DataSection } from "./DataAboutSections.tsx";
import { MachinesSection, RepliesSection, ShortcutsSection } from "./MachinesKeysRepliesSections.tsx";
import { AlertsSection, TerminalSection } from "./TerminalAlertsSections.tsx";

const SECTIONS: Readonly<Record<SettingsSection, ComponentType>> = {
  appearance: AppearanceSection,
  terminal: TerminalSection,
  alerts: AlertsSection,
  machines: MachinesSection,
  shortcuts: ShortcutsSection,
  replies: RepliesSection,
  data: DataSection,
  about: AboutSection,
};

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

/** Hash là nguồn sự thật cho "layer đang mở không, ở mục nào"; tìm kiếm và mục chọn sống ở đây. */
function useSettingsLayer() {
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState<SettingsSection>("appearance");
  const [query, setQuery] = useState("");

  useEffect(() => watchChrome(), []);
  useEffect(() => {
    const follow = (): void => {
      const link = parseDeepLink(location.hash);
      if (link?.kind !== "settings") { setOpen(false); return; }
      if (link.section) setSection(link.section);
      setQuery("");
      setOpen(true);
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);

  const choose = (next: SettingsSection): void => { setSection(next); history.replaceState(null, "", settingsLink(next)); };
  const close = (): void => { setOpen(false); clearHash(); };
  return { open, section, query, setQuery, choose, close };
}

interface SectionNavProps {
  readonly section: SettingsSection;
  readonly query: string;
  readonly onQuery: (query: string) => void;
  readonly onChoose: (section: SettingsSection) => void;
}

function SectionNav({ section, query, onQuery, onChoose }: SectionNavProps) {
  const { t } = useT();
  const matches = matchSections(query);
  return (
    <nav aria-label={t("settings.index")} data-testid={TESTID.settings.nav} className="flex flex-col gap-2">
      <TextField
        label={t("settings.search")}
        placeholder={t("settings.searchHint")}
        value={query}
        data-testid={TESTID.settings.search}
        onChange={(event) => onQuery(event.currentTarget.value)}
      />
      {matches.length === 0 ? <p role="status" className="text-sm text-(--aui-muted)">{t("settings.noMatch", { q: query })}</p> : null}
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {SECTION_META.filter((meta) => matches.includes(meta.id)).map((meta) => (
          <li key={meta.id}>
            <button
              type="button"
              aria-current={meta.id === section ? "page" : undefined}
              data-testid={TESTID.settings.section}
              data-key={meta.id}
              className={`w-full rounded-md px-3 py-2 text-left text-sm pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-(--aui-focus) ${meta.id === section ? "bg-(--aui-subtle) font-medium" : "hover:bg-(--aui-subtle)"}`}
              onClick={() => onChoose(meta.id)}
            >
              {t(meta.label)}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function SettingsLayer() {
  const { t } = useT();
  const { open, section, query, setQuery, choose, close } = useSettingsLayer();
  const Body = SECTIONS[section];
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
      <div className="grid gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
        <SectionNav section={section} query={query} onQuery={setQuery} onChoose={choose} />
        <div className="min-w-0" data-section-body={section}>
          <Body />
        </div>
      </div>
    </Dialog>
  );
}
