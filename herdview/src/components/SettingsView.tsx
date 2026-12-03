/*
 * Settings, round 4 (blueprint §13.5): one page, section list on the left and the open section on
 * the right; below 768 px the list is the first screen and a section opens full width with Back.
 * The shell (`BackLayers`) mounts this inside the kit Dialog/Sheet and owns the page's history entry
 * and the `#settings/<section>` hash; this file is only the frame and the navigation — each section
 * lives in `components/settings/<Name>Section.tsx` and reads/writes `prefs.ts` itself.
 */

import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { ArrowLeft, Bell, ChevronRight, Database, Info, Keyboard, MessageSquareReply, Monitor, Search, SlidersHorizontal, Type, X } from "lucide-react";
import { SECTION_META, SETTINGS_SECTIONS, matchSections, type SettingsSection } from "@/lib/client/back-layers";
import { useT } from "@/lib/i18n";
import { AboutSection } from "@/components/settings/AboutSection";
import { DataSection } from "@/components/settings/DataSection";
import { GeneralSection } from "@/components/settings/GeneralSection";
import { KeyboardSection } from "@/components/settings/KeyboardSection";
import { MachinesSection } from "@/components/settings/MachinesSection";
import { NotificationsSection } from "@/components/settings/NotificationsSection";
import { QuickRepliesSection } from "@/components/settings/QuickRepliesSection";
import { TerminalSection } from "@/components/settings/TerminalSection";
import { useMediaQuery } from "@/components/settings/shared";
import type { InstallOffer } from "@/components/settings/InstallRow";
import "@/styles/kit.css";
import "@/styles/settings4.css";

export { PREFS_EXPORT } from "@/lib/client/settings-data";
export { OPERATOR } from "@/components/settings/AboutSection";

/** Below this width the list and the section take turns (blueprint §13.3 "compact < 768"). */
const NARROW_QUERY = "(max-width: 767px)";
/** What a wide frame shows while no section is chosen. */
const FIRST_SECTION: SettingsSection = "appearance";

const SECTION_ICON: Record<SettingsSection, ReactNode> = {
  appearance: <SlidersHorizontal size={15} aria-hidden="true" />,
  terminal: <Type size={15} aria-hidden="true" />,
  alerts: <Bell size={15} aria-hidden="true" />,
  machines: <Monitor size={15} aria-hidden="true" />,
  shortcuts: <Keyboard size={15} aria-hidden="true" />,
  replies: <MessageSquareReply size={15} aria-hidden="true" />,
  data: <Database size={15} aria-hidden="true" />,
  about: <Info size={15} aria-hidden="true" />,
};

const SECTION_BODY: Record<Exclude<SettingsSection, "about">, ComponentType> = {
  appearance: GeneralSection,
  terminal: TerminalSection,
  alerts: NotificationsSection,
  machines: MachinesSection,
  shortcuts: KeyboardSection,
  replies: QuickRepliesSection,
  data: DataSection,
};

export interface SettingsViewProps {
  open: boolean;
  onClose: () => void;
  section: SettingsSection | null;
  onSection: (section: SettingsSection | null) => void;
  /** Opens the error page on purpose (About → Test the error page). */
  onThrow?: () => void;
  /** The shell's phone breakpoint (≤ 560 px); the page also goes single-column below 768 px. */
  compact?: boolean;
  /** Kept for compatibility with the shell; round 4 has no "open the workbench" stubs. */
  onOpenWorkbench?: () => void;
  /** I01: the captured `beforeinstallprompt` event, when the browser offered one. */
  install?: InstallOffer;
  /** True when mounted inside the kit Dialog/Sheet, whose header already carries the title and ×. */
  inDialog?: boolean;
  /** Opens the app's Diagnostics dialog. Optional: without it About mounts its own Diagnostics. */
  onOpenDiagnostics?: () => void;
}

export function SettingsView({ open, onClose, section, onSection, onThrow, compact = false, install, inDialog = false, onOpenDiagnostics }: SettingsViewProps) {
  const { t, lang } = useT();
  const [query, setQuery] = useState("");
  const narrow = useMediaQuery(NARROW_QUERY) || compact;
  const search = useRef<HTMLInputElement>(null);

  // Focus the search on open (also when the dialog opened before this lazy chunk was ready).
  useLayoutEffect(() => {
    const input = search.current;
    if (open && input?.closest("dialog[open]")) input.focus({ preventScroll: true });
  }, [open]);

  const matches = useMemo(() => matchSections(query), [query]);
  const go = useCallback((next: SettingsSection | null) => {
    setQuery("");
    onSection(next);
  }, [onSection]);

  // Wide: a section is always open (the first one by default). Narrow: no section = the list.
  const shown: SettingsSection | null = section ?? (narrow ? null : FIRST_SECTION);
  const meta = shown === null ? null : SECTION_META.find((item) => item.id === shown) ?? null;
  const showNav = !narrow || shown === null;

  return (
    <div className="hv-set4" data-testid="s8-settings" data-narrow={narrow || undefined} data-lang={lang}>
      {showNav && (
        <nav className="hv-set4-nav" aria-label={t("settings.title")} data-testid="s8-rail">
          {!inDialog && (
            <div className="hv-set4-nav__head">
              <h2 className="hv-set4-nav__title">{t("settings.title")}</h2>
              <button type="button" className="hv-set4-icon" onClick={onClose} aria-label={t("settings.close")} data-testid="s8-settings-close">
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          )}
          <label className="hv-set4-search">
            <Search size={14} aria-hidden="true" className="hv-set4-search__icon" />
            <input
              ref={search}
              data-autofocus
              type="search"
              value={query}
              placeholder={t("settings.searchHint")}
              aria-label={t("settings.search")}
              onChange={(event) => setQuery(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && matches[0]) go(matches[0]);
              }}
              data-testid="s8-settings-search"
            />
          </label>
          <ul className="hv-set4-nav__list">
            {SECTION_META.filter((item) => matches.includes(item.id)).map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="hv-set4-nav__item"
                  aria-current={shown === item.id ? "page" : undefined}
                  onClick={() => go(item.id)}
                  data-section={item.id}
                >
                  {SECTION_ICON[item.id]}
                  <span className="hv-set4-nav__text">
                    <span>{t(item.label)}</span>
                    {narrow && <span className="hv-set4-nav__desc">{t(item.desc)}</span>}
                  </span>
                  {narrow && <ChevronRight size={14} aria-hidden="true" className="hv-set4-nav__chev" />}
                </button>
              </li>
            ))}
          </ul>
          {matches.length === 0 && <p className="hv-set4-hint" data-testid="s8-settings-nomatch">{t("settings.noMatch", { q: query })}</p>}
        </nav>
      )}

      {meta !== null && (
        <main className="hv-set4-main" aria-labelledby="hv-set4-heading">
          <header className="hv-set4-main__head">
            {narrow && (
              <button type="button" className="hv-set4-icon" onClick={() => go(null)} aria-label={t("settings.back")} data-testid="s8-settings-back">
                <ArrowLeft size={15} aria-hidden="true" />
              </button>
            )}
            <div>
              <h2 id="hv-set4-heading" className="hv-set4-main__title" data-testid="s8-settings-heading">{t(meta.label)}</h2>
              <p className="hv-set4-hint">{t(meta.desc)}</p>
            </div>
          </header>
          <div className="hv-set4-main__body" data-section-body={meta.id}>
            <SectionBody id={meta.id} onThrow={onThrow} install={install} onOpenDiagnostics={onOpenDiagnostics} />
          </div>
        </main>
      )}
    </div>
  );
}

function SectionBody({ id, onThrow, install, onOpenDiagnostics }: { id: SettingsSection } & Pick<SettingsViewProps, "onThrow" | "install" | "onOpenDiagnostics">) {
  if (id === "about") return <AboutSection onThrow={onThrow} install={install} onOpenDiagnostics={onOpenDiagnostics} />;
  const Body = SECTION_BODY[id];
  return <Body />;
}

/** The section list, for tests and for a caller that wants to validate a route. */
export const SETTINGS_SECTION_IDS: readonly SettingsSection[] = SETTINGS_SECTIONS;
