"use client";

/*
 * Settings content layout shared between the dedicated Sketch-A `/settings` page (ticket 05, sketches/a-set.jpg)
 * and the `#settings/<section>` overlay dialog (`SettingsLayer`, preserving every existing deep link & test).
 *
 * Left menu matches sketch A's order and labels:
 *   General (`appearance`), Terminal (`terminal`), Keys (`shortcuts`), Alerts (`alerts`),
 *   Machines & pairing (`machines`), Quick replies (`replies`), Data (`data`), About (`about`).
 * Search runs `matchSections` over all sections in both English and Vietnamese.
 */
import { TextField } from "@tavrix/components/text-field";
import type { ComponentType } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { matchSections, SECTION_META, type SettingsSection } from "@/lib/client/back-layers";
import { useT, type MessageKey } from "@/lib/i18n";
import { AppearanceSection } from "./AppearanceSection.tsx";
import { AboutSection, DataSection } from "./DataAboutSections.tsx";
import { MachinesSection, RepliesSection, ShortcutsSection } from "./MachinesKeysRepliesSections.tsx";
import { AlertsSection, TerminalSection } from "./TerminalAlertsSections.tsx";

export const SECTIONS: Readonly<Record<SettingsSection, ComponentType>> = {
  appearance: AppearanceSection,
  terminal: TerminalSection,
  shortcuts: ShortcutsSection,
  alerts: AlertsSection,
  machines: MachinesSection,
  replies: RepliesSection,
  data: DataSection,
  about: AboutSection,
};

/** Sketch-A left-menu order: General, Terminal, Keys, Alerts, Machines & pairing, Quick replies, Data, About. */
const SKETCH_ORDER: readonly SettingsSection[] = [
  "appearance",
  "terminal",
  "shortcuts",
  "alerts",
  "machines",
  "replies",
  "data",
  "about",
];

/** Override menu label keys for Sketch A while keeping SECTION_META unchanged for existing unit tests. */
const SKETCH_LABEL: Readonly<Partial<Record<SettingsSection, MessageKey>>> = {
  shortcuts: "settings.menu.keys",
  alerts: "settings.menu.alerts",
  machines: "settings.menu.machinesPairing",
};

interface SettingsContentProps {
  readonly section: SettingsSection;
  readonly query: string;
  readonly onQuery: (query: string) => void;
  readonly onChoose: (section: SettingsSection) => void;
}

export function SettingsContent({ section, query, onQuery, onChoose }: SettingsContentProps) {
  const { t } = useT();
  const matches = matchSections(query);
  const metaById = new Map(SECTION_META.map((m) => [m.id, m] as const));
  const ordered = SKETCH_ORDER
    .map((id) => metaById.get(id))
    .filter((m): m is NonNullable<typeof m> => m !== undefined && matches.includes(m.id));
  const Body = SECTIONS[section];

  return (
    <div className="grid gap-6 md:grid-cols-[12.5rem_minmax(0,1fr)]">
      <nav aria-label={t("settings.index")} data-testid={TESTID.settings.nav} className="flex flex-col gap-2">
        <TextField
          label={t("settings.search")}
          placeholder={t("settings.searchHint")}
          value={query}
          size="sm"
          data-testid={TESTID.settings.search}
          onChange={(event) => onQuery(event.currentTarget.value)}
        />
        {ordered.length === 0 ? (
          <p role="status" className="text-sm text-(--aui-text)">
            {t("settings.noMatch", { q: query })}
          </p>
        ) : null}
        <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
          {ordered.map((meta) => {
            const active = meta.id === section;
            const labelKey = SKETCH_LABEL[meta.id] ?? meta.label;
            return (
              <li key={meta.id}>
                <button
                  type="button"
                  aria-current={active ? "page" : undefined}
                  data-testid={TESTID.settings.section}
                  data-key={meta.id}
                  className={`w-full rounded-(--aui-radius-sm) px-2.5 py-2 text-left text-(length:--aui-text-13) transition-colors pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-(--aui-focus) ${
                    active
                      ? "bg-(--aui-subtle) font-medium text-(--aui-ink)"
                      : "text-(--aui-text) hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
                  }`}
                  onClick={() => onChoose(meta.id)}
                >
                  {t(labelKey)}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="min-w-0 max-w-[640px]" data-section-body={section}>
        <Body />
      </div>
    </div>
  );
}
