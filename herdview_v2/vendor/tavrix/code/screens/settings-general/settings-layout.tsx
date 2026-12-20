/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./settings-layout.css";

import type { ReactNode } from "react";
import {
  AppShell,
  CreditCardIcon,
  Loading,
  SettingsIcon,
  Skeleton,
  UserIcon,
  UserMultiple02Icon,
  type AppShellProps,
  type ShellNavGroup,
} from "../app-shell";
import { CpuIcon, Notification01Icon, PreferenceHorizontalIcon, Shield01Icon, SquareLock02Icon } from "./settings-icons";

/*
 * What the nine settings screens share upstream (it lives in the Settings Profile chunk there):
 *   – the sidebar: "← Settings" back row plus Personal / Workspace groups in place of the app menu (SettingsShell)
 *   – the loading parts: the same cards and rows with gray shapes in place of the data, so nothing moves when it
 *     lands (SettingsSkeletonCard, SettingsSkeletonRow, SettingsSkeletonLine, SettingsSkeletonControl,
 *     SettingsSkeletonSwitch, SettingsSkeletonGhost, SettingsSkeletonArea) and their CSS (settings-layout.css).
 * Each screen keeps its own card/row/head CSS under its own prefix (ui-sg-*, ui-sp-*, …), like upstream.
 * Import from "../settings-general/settings-layout".
 */


/** The settings sidebar: Personal and Workspace sections (labels match the catalog's screen navigation) */
export const settingsGroups: ShellNavGroup[] = [
  {
    label: "Personal",
    items: [
      { label: "Profile", icon: UserIcon },
      { label: "Preferences", icon: PreferenceHorizontalIcon },
      { label: "Notifications", icon: Notification01Icon },
      { label: "Privacy", icon: Shield01Icon },
    ],
  },
  {
    label: "Workspace",
    items: [
      { label: "General", icon: SettingsIcon },
      { label: "Members", icon: UserMultiple02Icon },
      { label: "Models", icon: CpuIcon },
      { label: "Security", icon: SquareLock02Icon },
      { label: "Billing", icon: CreditCardIcon },
    ],
  },
];

/** Labels of the settings sidebar items */
export type SettingsPage =
  | "Profile"
  | "Preferences"
  | "Notifications"
  | "Privacy"
  | "General"
  | "Members"
  | "Models"
  | "Security"
  | "Billing";

export type SettingsShellProps = Omit<AppShellProps, "active"> & {
  /** The settings page that is open – highlighted in the sidebar */
  active: SettingsPage;
};

/**
 * The App Shell as every settings screen uses it upstream: `nav={[]}`, the settings groups and a "Settings" back row
 * (which also hides the side cards). Every AppShell prop can still be passed and wins over these defaults.
 */
export function SettingsShell({ active, children, ...props }: SettingsShellProps) {
  return (
    <AppShell active={active} nav={[]} groups={settingsGroups} back={{ title: "Settings" }} {...props}>
      {children}
    </AppShell>
  );
}

/* ── Loading parts ─────────────────────────────────────────────────────────────────────────────────────────────── */

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");

export type SettingsSkeletonCardProps = {
  /** Announced while loading (default "Loading") */
  label?: string;
  /** The screen's card class, e.g. "ui-sg-card" (default "ui-sp-card") */
  className?: string;
  children?: ReactNode;
};

/** A card of skeleton rows: the shell's Loading (role="status", aria-busy) with the screen's card class */
export function SettingsSkeletonCard({ label = "Loading", className = "ui-sp-card", children }: SettingsSkeletonCardProps) {
  return (
    <Loading label={label} className={className}>
      {children}
    </Loading>
  );
}

export type SettingsSkeletonRowProps = {
  /** The screen's row class, e.g. "ui-sg-row"; its label class is derived from it ("ui-sg-label") */
  row?: string;
  className?: string;
  /** Real label text – labels don't load, so they stay */
  title?: ReactNode;
  /** The small line under the title (text, or a SettingsSkeletonLine) */
  note?: ReactNode;
  /** What sits on the right: a SettingsSkeletonControl, a switch, buttons … */
  control?: ReactNode;
  /** Replaces the label column entirely */
  children?: ReactNode;
};

/** A settings row while loading: the real label, a gray shape for the control */
export function SettingsSkeletonRow({ row = "ui-sp-row", className, title, note, control, children }: SettingsSkeletonRowProps) {
  return (
    <div className={className ? `${row} ${className}` : row} data-skel="">
      {children ?? (
        <span className={row.replace(/-row$/, "-label")}>
          {title != null && <b>{title}</b>}
          {note != null && <small>{note}</small>}
        </span>
      )}
      {control}
    </div>
  );
}

export type SettingsSkeletonLineProps = {
  /** Width of the bar */
  width?: number | string;
  /** Height of the bar (default 10) */
  bar?: number;
  /** Height of the line it stands in for (default "1lh") */
  line?: number | string;
  /** Sits inside running text */
  inline?: boolean;
  className?: string;
};

/** A gray bar in place of a line of text, as tall as that line */
export function SettingsSkeletonLine({ width, bar = 10, line = "1lh", inline, className }: SettingsSkeletonLineProps) {
  return (
    <span className={cx("ui-sp-skel-line", inline && "ui-sp-skel-line--inline", className)} style={{ height: line }}>
      <Skeleton width={width} height={bar} />
    </span>
  );
}

export type SettingsSkeletonControlProps = {
  /** The screen's field class (e.g. "ui-sg-field"), so it takes the field's width */
  className?: string;
  /** field: 32px high · button: 24px (taller on touch) */
  kind?: "field" | "button";
  width?: number | string;
  radius?: number | string;
};

/** A gray box in place of a text field, select or button */
export function SettingsSkeletonControl({ className, kind = "field", width, radius }: SettingsSkeletonControlProps) {
  return (
    <span
      className={cx("ui-sp-skel-control", kind === "button" && "ui-sp-skel-control--button", className)}
      style={width === undefined ? undefined : { width }}
    >
      <Skeleton
        width="100%"
        height="100%"
        radius={radius ?? (kind === "button" ? "var(--aui-radius, 6px)" : "var(--aui-radius, 7px)")}
      />
    </span>
  );
}

/** A gray pill in place of a switch */
export function SettingsSkeletonSwitch() {
  return (
    <span className="ui-sp-skel-switch">
      <Skeleton width="100%" height="100%" radius={999} />
    </span>
  );
}

export type SettingsSkeletonGhostProps = {
  radius?: number | string;
  /** Inside running text: stays inline so the line keeps its height */
  inline?: boolean;
  className?: string;
  /** The real control – hidden and inert, it only gives the shape its size */
  children?: ReactNode;
};

/** The real control, invisible, under a gray shape of exactly its size */
export function SettingsSkeletonGhost({ radius, inline, className, children }: SettingsSkeletonGhostProps) {
  return (
    <span className={cx("ui-sp-skel-ghost", inline && "ui-sp-skel-ghost--inline", className)} data-skel="" inert>
      {children}
      <Skeleton className="ui-sp-skel-ghost__fill" width="auto" height="auto" radius={radius ?? "var(--aui-radius, 7px)"} />
    </span>
  );
}

export type SettingsSkeletonAreaProps = {
  /** Announced while loading (default "Loading") */
  label?: string;
  /** Widths of the gray lines where the text would start */
  lines: (number | string)[];
  /** The text area has a label above it – the lines move down below it */
  labelled?: boolean;
  /** Already inside a SettingsSkeletonCard: no Loading wrapper of its own */
  inside?: boolean;
  /** The empty text area (inert), which keeps its size */
  children?: ReactNode;
};

/** A text area while loading: the empty field keeps its size, gray lines sit where its text starts */
export function SettingsSkeletonArea({ label = "Loading", lines, labelled, inside, children }: SettingsSkeletonAreaProps) {
  const area = (
    <div className="ui-sp-skel-area" data-skel="" data-labelled={labelled || undefined} inert>
      {children}
      <span className="ui-sp-skel-area__lines" aria-hidden="true">
        {lines.map((width, i) => (
          <SettingsSkeletonLine key={i} width={width} line={20} />
        ))}
      </span>
    </div>
  );
  return inside ? area : <Loading label={label}>{area}</Loading>;
}

export { CpuIcon, Notification01Icon, PreferenceHorizontalIcon, Shield01Icon, SquareLock02Icon };
