"use client";

/*
 * Settings content, in two shapes (kit-first ticket 05 on sketches/a-set.jpg, re-cut by ticket 17; a search names a row
 * since learn-09):
 *
 *   - `page` (the `/settings` page): one long scroll, every section in turn under its own heading. A search finds rows,
 *     not sections: the results replace the sections, Enter opens the first, and a pick lands on the row with the focus
 *     in its control. A query that names no row keeps the sections it still names ("export" finds Data) — never a dead end.
 *   - `layer` (the `#settings/<section>` dialog): one section at a time, so every legacy deep link and the command
 *     palette still land on the one thing they named; a search narrows the menu, and a `?setting=` link lands on its row
 *     (the parent owns that reveal, because it owns the scroller the row sits in).
 *
 * Order: General, Terminal, Keys, Alerts, Machines & pairing, Quick replies, Data, About.
 */
import { Badge } from "@tavrix/components/badge";
import { TextField } from "@tavrix/components/text-field";
import { useEffect, useMemo, useState, type ComponentType } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { matchSections, SECTION_META, type SettingsSection } from "@/lib/client/back-layers";
import { useT, type MessageKey } from "@/lib/i18n";
import { useSettingSearch } from "@/ui/settings/search";
import type { SettingRevealRequest } from "@/ui/settings/reveal";
import { AppearanceSection } from "./AppearanceSection.tsx";
import { AboutSection, DataSection } from "./DataAboutSections.tsx";
import { MachinesSection, RepliesSection, ShortcutsSection } from "./MachinesKeysRepliesSections.tsx";
import { AlertsSection, TerminalSection } from "./TerminalAlertsSections.tsx";
import { SectionHeading } from "./settings-ui.tsx";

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

/** Sketch-A order: General, Terminal, Keys, Alerts, Machines & pairing, Quick replies, Data, About. */
export const SKETCH_ORDER: readonly SettingsSection[] = [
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

const metaOf = (id: SettingsSection) => SECTION_META.find((meta) => meta.id === id)!;

interface SettingsContentProps {
  readonly section: SettingsSection;
  readonly query: string;
  readonly onQuery: (query: string) => void;
  readonly onChoose: (section: SettingsSection) => void;
  /** A row the reader picked; the page owns where it lands (learn-09). */
  readonly onTarget: (target: SettingRevealRequest | null) => void;
  readonly mode?: "page" | "layer";
}

export function SettingsContent({ section, query, onQuery, onChoose, onTarget, mode = "layer" }: SettingsContentProps) {
  const { t } = useT();
  const matches = useMemo(() => matchSections(query), [query]);
  const ordered = SKETCH_ORDER.filter((id) => matches.includes(id));
  const labelOf = (id: SettingsSection) => t(SKETCH_LABEL[id] ?? metaOf(id).label);

  if (mode === "page") return <SettingsPage ordered={ordered} query={query} onQuery={onQuery} onTarget={onTarget} labelOf={labelOf} />;
  return <SettingsSheet section={section} ordered={ordered} query={query} onQuery={onQuery} onChoose={onChoose} labelOf={labelOf} />;
}

/* ---------- the one long page ---------- */

interface PageProps {
  readonly ordered: readonly SettingsSection[];
  readonly query: string;
  readonly onQuery: (query: string) => void;
  readonly onTarget: (target: SettingRevealRequest | null) => void;
  readonly labelOf: (id: SettingsSection) => string;
}

function SettingsPage({ ordered, query, onQuery, onTarget, labelOf }: PageProps) {
  const { t } = useT();
  const { rows, searching, summaryOf, pick, onFieldKey } = useSettingSearch({ query, onQuery, onTarget });
  // The section the reader is in, for the index and the chips; follows the scroll (see `followScroll`).
  const [current, setCurrent] = useState<SettingsSection | null>(null);
  // Which heading the reader asked for: the scroll goes there once, then the observer takes over again.
  const [wanted, setWanted] = useState<SettingsSection | null>(null);

  useEffect(() => {
    if (!wanted) return;
    document.querySelector<HTMLElement>(`[data-section-heading="${wanted}"]`)?.scrollIntoView({ block: "start", behavior: "smooth" });
    setCurrent(wanted);
    setWanted(null);
  }, [wanted]);

  useEffect(() => {
    const headings = [...document.querySelectorAll<HTMLElement>("[data-section-heading]")];
    if (headings.length === 0 || typeof IntersectionObserver === "undefined") return;
    const visible = new Map<string, number>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.sectionHeading!;
        if (entry.isIntersecting) visible.set(id, entry.boundingClientRect.top);
        else visible.delete(id);
      }
      // The section whose heading is nearest below the top of the scroller is the one being read.
      const nearest = [...visible.entries()].sort((a, b) => a[1] - b[1])[0];
      if (nearest) setCurrent(nearest[0] as SettingsSection);
    }, { rootMargin: "-8px 0px -60% 0px", threshold: 0 });
    for (const heading of headings) observer.observe(heading);
    return () => observer.disconnect();
  }, [ordered]);

  const jump = (id: SettingsSection): void => setWanted(id);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <header>
          <h2 className="text-lg font-semibold tracking-tight text-(--aui-ink)">{t("settings.title")}</h2>
          <p className="text-(length:--aui-text-13) text-(--aui-text)">{t("settings.subtitle")}</p>
        </header>
        <TextField
          label={t("settings.search")}
          placeholder={t("settings.searchHint")}
          value={query}
          size="sm"
          data-testid={TESTID.settings.search}
          className="w-full md:w-64 md:shrink-0"
          onChange={(event) => onQuery(event.currentTarget.value)}
          onKeyDown={onFieldKey}
        />
      </div>

      {searching ? (
        <p role="status" className="text-(length:--aui-text-12) text-(--aui-text)">{t("settings.search.row", { n: rows.length })}</p>
      ) : null}

      {searching && rows.length > 0 ? (
        <div className="flex flex-col divide-y divide-(--aui-border) overflow-hidden rounded-(--aui-radius-lg) border border-(--aui-border) bg-(--aui-surface)">
          {rows.map((meta) => {
            const summary = summaryOf(meta);
            return (
            <button
              key={meta.id}
              type="button"
              data-testid={TESTID.settings.result}
              data-setting-id={meta.id}
              onClick={() => pick(meta)}
              className="flex items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-(--aui-subtle) focus-visible:outline-2 focus-visible:outline-(--aui-focus)"
            >
              <span className="min-w-0 flex-1 truncate text-(length:--aui-text-13) text-(--aui-ink)">{t(meta.labelKey)}</span>
              <Badge>{labelOf(meta.section)}</Badge>
              {summary ? <span className="shrink-0 text-(length:--aui-text-12) text-(--aui-text)">{summary}</span> : null}
            </button>
            );
          })}
        </div>
      ) : null}

      {searching && rows.length === 0 && ordered.length === 0 ? (
        <p role="status" className="text-(length:--aui-text-13) text-(--aui-text)">{t("settings.noMatch", { q: query })}</p>
      ) : null}

      {/* A query that names no row still names sections, so those keep the page rather than leaving a dead end. */}
      {searching && rows.length > 0 ? null : (
      <div className="grid gap-6 lg:grid-cols-[12rem_minmax(0,1fr)]">
        {/* Desktop: an index that stays in view while the page scrolls. */}
        <nav aria-label={t("settings.index")} data-testid={TESTID.settings.nav} className="hidden lg:block">
          <ul className="sticky top-4 m-0 flex list-none flex-col gap-0.5 p-0">
            {ordered.map((id) => (
              <li key={id}>
                <button
                  type="button"
                  aria-current={id === current ? "location" : undefined}
                  data-testid={TESTID.settings.section}
                  data-key={id}
                  className={`w-full rounded-(--aui-radius-sm) px-2.5 py-1.5 text-left text-(length:--aui-text-13) transition-colors focus-visible:outline-2 focus-visible:outline-(--aui-focus) ${
                    id === current
                      ? "bg-(--aui-subtle) font-medium text-(--aui-ink)"
                      : "text-(--aui-text) hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
                  }`}
                  onClick={() => jump(id)}
                >
                  {labelOf(id)}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 max-w-[760px]">
          {/* Phone: one row of chips above the sections, in place of the index; it scrolls sideways and fades
              at the end so the cut-off last chip reads as "more" rather than as a bug. */}
          <nav aria-label={t("settings.index")} className="relative -mx-4 mb-2 lg:hidden">
            <div className="flex gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {ordered.map((id) => (
              <button
                key={id}
                type="button"
                aria-current={id === current ? "location" : undefined}
                data-testid={TESTID.settings.section}
                data-key={id}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-(length:--aui-text-13) whitespace-nowrap transition-colors pointer-coarse:min-h-9 focus-visible:outline-2 focus-visible:outline-(--aui-focus) ${
                  id === current
                    ? "border-(--aui-border-strong) bg-(--aui-subtle) font-medium text-(--aui-ink)"
                    : "border-(--aui-border) text-(--aui-text) hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
                }`}
                onClick={() => jump(id)}
              >
                {labelOf(id)}
              </button>
            ))}
            </div>
            <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-linear-to-l from-(--aui-page) to-transparent" />
          </nav>

          {ordered.map((id) => {
            const Body = SECTIONS[id];
            const meta = metaOf(id);
            return (
              <section key={id} data-section-body={id} className="flex flex-col gap-4 pb-8 [&+section]:border-t [&+section]:border-(--aui-border) [&+section]:pt-8">
                <SectionHeading id={id} title={labelOf(id)} info={t(meta.desc)} />
                <Body />
              </section>
            );
          })}
        </div>
      </div>
      )}
    </div>
  );
}

/* ---------- the dialog: one section at a time ---------- */

interface SheetProps {
  readonly section: SettingsSection;
  readonly ordered: readonly SettingsSection[];
  readonly query: string;
  readonly onQuery: (query: string) => void;
  readonly onChoose: (section: SettingsSection) => void;
  readonly labelOf: (id: SettingsSection) => string;
}

function SettingsSheet({ section, ordered, query, onQuery, onChoose, labelOf }: SheetProps) {
  const { t } = useT();
  const Body = SECTIONS[section];
  const meta = metaOf(section);
  return (
    <div className="grid gap-6 md:grid-cols-[11rem_minmax(0,1fr)]">
      <nav aria-label={t("settings.index")} data-testid={TESTID.settings.nav} className="flex min-w-0 flex-col gap-2 md:sticky md:top-0 md:self-start">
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
        <ul className="m-0 flex min-w-0 list-none flex-row gap-1 overflow-x-auto p-0 md:flex-col md:gap-0.5 md:overflow-visible">
          {ordered.map((id) => {
            const active = id === section;
            return (
              <li key={id} className="shrink-0">
                <button
                  type="button"
                  aria-current={active ? "page" : undefined}
                  data-testid={TESTID.settings.section}
                  data-key={id}
                  className={`rounded-(--aui-radius-sm) px-2.5 py-1.5 text-left text-(length:--aui-text-13) whitespace-nowrap transition-colors pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-(--aui-focus) ${
                    active
                      ? "bg-(--aui-subtle) font-medium text-(--aui-ink)"
                      : "text-(--aui-text) hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
                  }`}
                  onClick={() => onChoose(id)}
                >
                  {labelOf(id)}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="min-w-0" data-section-body={section}>
        <SectionHeading id={section} title={labelOf(section)} info={t(meta.desc)} />
        <div className="mt-4">
          <Body />
        </div>
      </div>
    </div>
  );
}
