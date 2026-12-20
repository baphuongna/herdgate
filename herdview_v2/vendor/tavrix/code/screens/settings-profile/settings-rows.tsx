/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./settings-rows.css";

import type { ReactNode, Ref } from "react";
import { Select } from "../../components/select";
import { Icon, UserIcon, type HugeIcon } from "../app-shell";

/*
 * The rows and sections the settings screens are built from, as upstream's Settings Profile chunk draws them:
 *
 *   <SettingsHead title="Time preferences">Used for reminders, schedules and reports.</SettingsHead>
 *   <SettingsCard label="Time preferences">
 *     <SettingsRow title="Timezone">
 *       <SettingsSelect label="Timezone" value={tz} options={zones} icon={() => Globe02Icon} onChange={setTz} />
 *     </SettingsRow>
 *     <SettingsRow as="label" title="First name" note="Shown to your team">
 *       <TextField className="ui-sp-field" … />
 *     </SettingsRow>
 *   </SettingsCard>
 *
 * Every part takes `prefix` (default "ui-sp"): upstream's other settings screens draw the same markup under their
 * own prefix (ui-sg-row, ui-sg-label …) with their own CSS, so `prefix="ui-sg"` reproduces their class names.
 * settings-rows.css styles the ui-sp-* classes. The settings shell and skeleton parts are re-exported from
 * ../settings-general/settings-layout so a screen can import everything from here.
 */

const DEFAULT_PREFIX = "ui-sp";
const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");

export type SettingsCardProps = {
  /** aria-label of the <section> */
  label: string;
  /** A card that follows a text area or a card directly, with more room above (ui-sp-card--alone) */
  alone?: boolean;
  /** Class prefix (default "ui-sp") */
  prefix?: string;
  className?: string;
  children?: ReactNode;
};

/** A white card holding rows: `<section class="ui-sp-card" aria-label>` */
export function SettingsCard({ label, alone, prefix = DEFAULT_PREFIX, className, children }: SettingsCardProps) {
  return (
    <section className={cx(`${prefix}-card`, alone && `${prefix}-card--alone`, className)} aria-label={label}>
      {children}
    </section>
  );
}

export type SettingsRowProps = {
  /** The bold label on the left */
  title: ReactNode;
  /** The small muted line under it; left out when null/undefined */
  note?: ReactNode;
  /** "label" when the row holds a single field (clicking the title focuses it), else "div" */
  as?: "div" | "label";
  prefix?: string;
  className?: string;
  /** The control(s) on the right – a field, a SettingsSelect, a Button or a SettingsControl group */
  children?: ReactNode;
};

/** A row: label (title + note) on the left, the control on the right; stacks below 600px of page width */
export function SettingsRow({ title, note, as: Tag = "div", prefix = DEFAULT_PREFIX, className, children }: SettingsRowProps) {
  return (
    <Tag className={cx(`${prefix}-row`, className)}>
      <SettingsLabel title={title} note={note} prefix={prefix} />
      {children}
    </Tag>
  );
}

/** The label column of a row: `<span class="ui-sp-label"><b>title</b><small>note</small></span>` */
export function SettingsLabel({ title, note, prefix = DEFAULT_PREFIX }: { title: ReactNode; note?: ReactNode; prefix?: string }) {
  return (
    <span className={`${prefix}-label`}>
      <b>{title}</b>
      {note != null && <small>{note}</small>}
    </span>
  );
}

/** Several controls side by side on the right of a row (8px apart) */
export function SettingsControl({
  prefix = DEFAULT_PREFIX,
  className,
  children,
}: {
  prefix?: string;
  className?: string;
  children?: ReactNode;
}) {
  return <span className={cx(`${prefix}-control`, className)}>{children}</span>;
}

export type SettingsHeadProps = {
  /** The section's h2 */
  title: ReactNode;
  /** The muted line under it */
  children?: ReactNode;
  prefix?: string;
};

/** A section heading between cards: `<header class="ui-sp-head"><h2/><p/></header>` */
export function SettingsHead({ title, children, prefix = DEFAULT_PREFIX }: SettingsHeadProps) {
  return (
    <header className={`${prefix}-head`}>
      <h2>{title}</h2>
      {children != null && <p>{children}</p>}
    </header>
  );
}

export type SettingsSelectProps<T extends string = string> = {
  /** aria-label of the trigger */
  label: string;
  value?: T | null;
  placeholder?: string;
  /** Option values, shown as they are */
  options: readonly T[];
  /** The 16px icon before each option (default the user icon) */
  icon?: (option: T) => HugeIcon | undefined;
  onChange?: (value: T) => void;
  /** Field class (default "ui-sp-field", 240px wide) */
  className?: string;
  ref?: Ref<HTMLButtonElement>;
};

/** A Select of plain strings with an icon per option, sized like the row's text fields */
export function SettingsSelect<T extends string = string>({
  label,
  value,
  placeholder,
  options,
  icon,
  onChange,
  className = `${DEFAULT_PREFIX}-field`,
  ref,
}: SettingsSelectProps<T>) {
  return (
    <Select
      ref={ref}
      className={className}
      aria-label={label}
      value={value ?? null}
      placeholder={placeholder}
      options={options.map((option) => ({
        value: option,
        label: option,
        icon: <Icon icon={icon?.(option) ?? (UserIcon)} size={16} />,
      }))}
      onChange={(next) => onChange?.(next as T)}
    />
  );
}

export {
  SettingsShell,
  settingsGroups,
  SettingsSkeletonArea,
  SettingsSkeletonCard,
  SettingsSkeletonControl,
  SettingsSkeletonGhost,
  SettingsSkeletonLine,
  SettingsSkeletonRow,
  SettingsSkeletonSwitch,
  type SettingsPage,
  type SettingsShellProps,
} from "../settings-general/settings-layout";
