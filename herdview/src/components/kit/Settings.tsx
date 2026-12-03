/*
 * Kit recipe 13 — Settings: the one layout for every preference (blueprint §13.5). A section is a
 * titled group; a row is "label + hint on the left, the control on the right", stacking on phone.
 * No vendor base of its own: the controls inside come from the kit (Switch, ToggleGroup,
 * NumberField, Select, TagField), so every setting looks and behaves the same.
 */
import { useId, type ReactNode } from "react";

export type SettingsSectionProps = {
  title: string;
  description?: string;
  /** Right side of the section header, e.g. a "Reset" link */
  action?: ReactNode;
  children: ReactNode;
  testId?: string;
};

export function SettingsSection({ title, description, action, children, testId }: SettingsSectionProps) {
  const headingId = useId();
  return (
    <section className="hv-settings-section" aria-labelledby={headingId} data-testid={testId}>
      <header className="hv-settings-section__head">
        <div>
          <h3 id={headingId} className="hv-settings-section__title">{title}</h3>
          {description != null && <p className="hv-settings-section__text">{description}</p>}
        </div>
        {action}
      </header>
      <div className="hv-settings-section__rows">{children}</div>
    </section>
  );
}

export type SettingRowProps = {
  label: string;
  hint?: ReactNode;
  /** id of the control, so the label clicks through to it */
  htmlFor?: string;
  children: ReactNode;
  testId?: string;
};

export function SettingRow({ label, hint, htmlFor, children, testId }: SettingRowProps) {
  return (
    <div className="hv-setting-row" data-testid={testId}>
      <div className="hv-setting-row__text">
        {htmlFor != null
          ? <label htmlFor={htmlFor} className="hv-setting-row__label">{label}</label>
          : <span className="hv-setting-row__label">{label}</span>}
        {hint != null && <span className="hv-setting-row__hint">{hint}</span>}
      </div>
      <div className="hv-setting-row__control">{children}</div>
    </div>
  );
}
