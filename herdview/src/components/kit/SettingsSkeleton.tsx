/*
 * Kit recipe 26 — SettingsSkeleton: the Settings page while its chunk is still on the wire (learned
 * from `screens/settings-general/settings-layout.tsx` at TavrixUI `main` 7a8b511: `SettingsSkeletonRow`
 * keeps the real label — *"labels don't load, so they stay"* :108 — and `SettingsSkeletonGhost` :198
 * draws a grey shape of exactly the real control's size).
 *
 * What Herdview can keep is what it already has without the chunk: the section list and the open
 * section's own title and description, all out of `SECTION_META` in the entry. A row's label lives
 * inside the section component, which is in that same chunk, so it becomes a bar of a realistic
 * width instead — the one place this departs from upstream, and the reason is that Herdview's labels
 * and bodies ship together while upstream's screen ships its labels with the shell.
 *
 * The page area is as tall as a settled panel's cap (`min(80dvh, 100%)`, the same limit
 * `styles/s8.css` gives the dialog's panel): measured at 1440×900 the eight sections settle at
 * 418–720 px with a median of 720, so the pending shape is already the usual size instead of the
 * 64 px bar an empty body drew (see `test/ui/measure-settings-dialog.mjs`).
 */
import { useT, type MessageKey } from "@/lib/i18n";

/** The ghost controls, at the sizes the real ones measure (1440×900, 10/12/2026). */
const GHOST = ["segmented", "actions", "number", "segmented", "number", "switch", "actions"] as const;

export type SettingsSkeletonProps = {
  /** The section list, from `SECTION_META`: its real labels stay visible while loading. */
  sections: readonly { id: string; label: MessageKey }[];
  /** The open section's title and description, also already known. */
  title: MessageKey;
  description?: MessageKey;
  /** Announced while the page loads. */
  label: string;
  testId?: string;
};

export function SettingsSkeleton({ sections, title, description, label, testId = "s8-settings-skeleton" }: SettingsSkeletonProps) {
  const { t } = useT();
  return (
    <div className="hv-set4 hv-setsk" role="status" aria-busy="true" aria-label={label} data-testid={testId}>
      {/* The list of sections is static text in the entry chunk: it is drawn, not faked. */}
      <nav className="hv-set4-nav" aria-label={t("settings.title")}>
        <ul className="hv-set4-nav__list">
          {sections.map((section) => (
            <li key={section.id}>
              <span className="hv-set4-nav__item" data-section={section.id} aria-current={section.id === sections[0]?.id ? "page" : undefined}>
                <span className="hv-set4-nav__text"><span>{t(section.label)}</span></span>
              </span>
            </li>
          ))}
        </ul>
      </nav>
      <div className="hv-set4-main">
        <header className="hv-set4-main__head">
          <div>
            <h2 className="hv-set4-main__title">{t(title)}</h2>
            {description != null && <p className="hv-set4-hint">{t(description)}</p>}
          </div>
        </header>
        <div className="hv-set4-main__body">
          <section className="hv-settings-section">
            <span className="hv-setsk__head" aria-hidden="true" />
            <div className="hv-settings-section__rows">
              {GHOST.map((shape, index) => (
                <div key={`${shape}-${index}`} className="hv-setting-row" data-skel="" aria-hidden="true">
                  <span className="hv-setting-row__text">
                    <span className="hv-setsk__line" data-width={["60%", "44%", "52%", "38%", "56%", "34%", "48%"][index]} />
                  </span>
                  <span className="hv-setting-row__control">
                    <span className="hv-setsk__ghost" data-shape={shape} />
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
