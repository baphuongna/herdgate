/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { AppShell, BarPick, Icon, type AppShellProps } from "../app-shell";
import { MoreHorizontalIcon, Share08Icon } from "../app-shell/icons";

/*
 * App Shell Flat – the App Shell laid flat: gray sidebar, an edge-to-edge page and the work area beside it, split by
 * single hairlines. Upstream it is the same shell component with layout="flat" (the flat rules live in the shared
 * App Shell stylesheet) plus a default header: the open page's name, Share and More. Same props and page classes
 * (.ui-as-page, .ui-as-page-title) as App Shell Inset, so one can be swapped for the other.
 */

export type AppShellFlatProps = Omit<AppShellProps, "layout">;

/** The default header: the open page's name as the bar's "current item ▾" button, then Share and More */
const defaultHeader = (active?: string): NonNullable<AppShellProps["header"]> => ({
  title: <BarPick>{active ?? "Home"}</BarPick>,
  actions: (
    <>
      <button className="ui-as-icon-btn" type="button" aria-label="Share">
        <Icon icon={Share08Icon} size={16} />
      </button>
      <button className="ui-as-icon-btn" type="button" aria-label="More">
        <Icon icon={MoreHorizontalIcon} size={16} />
      </button>
    </>
  ),
});

export function AppShellFlat({ header, ...props }: AppShellFlatProps) {
  return <AppShell {...props} layout="flat" header={header ?? defaultHeader(props.active)} />;
}

export type {
  AppShellProps,
  ShellChat,
  ShellNavGroup,
  ShellNavItem,
  ShellUser,
  ShellWidth,
  WorkArea,
  WorkAreaOptions,
} from "../app-shell";
