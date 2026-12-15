/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import type { ComponentProps, ReactElement, ReactNode } from "react";
import type { DropdownMenuProps } from "@tavrix/components/dropdown-menu";
import type { HugeIcon } from "./hugeicons";
import * as impl from "./shell";

/*
 * App Shell – the forked frame around every Herdview v2 view (K10–K12): resizable sidebar (header,
 * search ⌘K, custom sidebarContent/footer, preferences user menu), flat/inset main area with error
 * state, and collapsible right panel.
 *
 * Unused upstream demo sub-views (chats list, work-area doc/sheet/folder/code artifact editors,
 * workspace panel, side cards, rail) were trimmed from ./shell.tsx, ./icons.ts and ./index.css to
 * keep the client bundle small while preserving clean diff boundaries for kit re-syncs.
 */

export type { HugeIcon };

/** A menu item in the sidebar */
export type ShellNavItem = { label: string; icon: HugeIcon; count?: number };

/** Sidebar sections with their own label, in place of nav + projects */
export type ShellNavGroup = { label: string; items: ShellNavItem[]; empty?: ReactNode };

/** Width in px of the sidebar or the right panel: drag the edge between min and max, double-click for the default */
export type ShellWidth = { default?: number; min?: number; max?: number };

export type ShellUser = { name: string; avatar?: string; email?: string };

export type ShellCommand = {
  id: string;
  label: string;
  hint?: string;
  keywords?: string;
  icon?: ReactNode;
  shortcut?: string[];
};

export type ShellCommandGroup = {
  id: string;
  label: string;
  commands: ShellCommand[];
};

export type ShellErrorState = {
  title: ReactNode;
  text?: ReactNode;
  detail?: string;
  detailLabel?: string;
  retryLabel?: string;
  onRetry?: () => void;
  reportLabel?: string;
  onCopyReport?: () => void;
};

export type AppShellProps = {
  /** The page shown next to the sidebar */
  children?: ReactNode;
  /** Label of the menu item or project that is open */
  active?: string;
  /** Called with the label of a menu item or project when it is clicked */
  onNavigate?: (label: string) => void;
  /** Workspace name; its first letter becomes the logo */
  workspace?: string;
  /** The line under the workspace name in its menu */
  workspaceMeta?: string;
  /** Account at the bottom; without an avatar it shows initials */
  user?: ShellUser;
  /** Menu items */
  nav?: ShellNavItem[];
  /** Project list under the menu */
  projects?: string[];
  /** Labelled sections in place of nav + projects */
  groups?: ShellNavGroup[];
  sidebarWidth?: ShellWidth;
  /** Content for the collapsible right panel */
  panel?: ReactNode;
  /** Name of the right panel (default "Workspace") */
  panelTitle?: string;
  /** Custom right-panel header, or false to render `panel` directly with its own header */
  panelHeader?: ReactNode | false;
  /** Controlled open state for the right panel */
  panelOpen?: boolean;
  onPanelOpenChange?: (open: boolean) => void;
  /** A "back to app" row at the top of the sidebar */
  back?: { title: ReactNode; label?: string };
  /** Start with the right panel open (default true) */
  defaultPanelOpen?: boolean;
  /** Start with the sidebar collapsed */
  defaultCollapsed?: boolean;
  /** Controlled collapsed state for the desktop sidebar */
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  /** Controlled drawer state for the compact (<= 900px) sidebar */
  drawerOpen?: boolean;
  onDrawerOpenChange?: (open: boolean) => void;
  panelWidth?: ShellWidth;
  /** A header across the whole app – the page's title and actions; false for none */
  header?: { title: ReactNode; actions?: ReactNode } | false;
  /** Kept for caller compatibility; demo side cards were trimmed from the fork. */
  sideCards?: boolean;
  className?: string;
  /** inset: the page as a rounded panel on the gray page · flat: edge to edge, split by a hairline */
  layout?: "inset" | "flat";
  /** Fork O2: herdview's own ⌘K command groups (replaces upstream demo commandGroups) */
  commands?: ShellCommandGroup[];
  onRunCommand?: (id: string, query?: string) => void;
  commandPlaceholder?: string;
  commandOpen?: boolean;
  onCommandOpenChange?: (open: boolean) => void;
  commandTestId?: string;
  searchPlaceholder?: string;
  searchTestId?: string;
  /** Custom workspace dropdown menu items, or false for static workspace header */
  workspaceMenu?: DropdownMenuProps["items"] | false;
  /** Action button at the right end of the sidebar header (e.g. + New) */
  workspaceAction?: ReactNode;
  /** Custom user menu items, or false to hide user menu */
  userMenu?: DropdownMenuProps["items"] | false;
  /** Wired Language and Theme controls in the default user menu (K7) */
  language?: "en" | "vi";
  onLanguageChange?: (lang: "en" | "vi") => void;
  theme?: "system" | "light" | "dark";
  onThemeChange?: (theme: "system" | "light" | "dark") => void;
  onSettings?: () => void;
  /** Custom sidebar body (e.g. Needs you + Machine → Space → Pane tree) */
  sidebarContent?: ReactNode;
  /** Custom footer row above the user menu */
  sidebarFooter?: ReactNode;
  /** Hide the fixed floating sidebar/panel open buttons when the view provides its own triggers */
  hideFloatingButtons?: boolean;
  /** Error state inside main, keeping sidebar and chrome live */
  error?: ShellErrorState | null;
};

type C<P> = (props: P) => ReactElement | null;

export const AppShell = impl.AppShell as C<AppShellProps>;

/** What a list or page shows when there's nothing in it; bare drops the frame */
export const EmptyState = impl.EmptyState as C<{ title: ReactNode; text?: ReactNode; action?: ReactNode; icon?: HugeIcon; bare?: boolean }>;
/** A gray bar or shape a soft sheen sweeps across */
export const Skeleton = impl.Skeleton as C<{ width?: number | string; height?: number | string; radius?: number | string; className?: string }>;

/** A Hugeicons icon at the shell's stroke (1.9) */
export const Icon = impl.Icon as C<{ icon: HugeIcon; size?: number; stroke?: number; color?: string }>;
/** Dropdown Menu in the shell's popover look; its trigger only gets the open state and a toggle */
export const ShellMenu = impl.ShellMenu as C<
  Pick<DropdownMenuProps, "items" | "align" | "side" | "title" | "header" | "className"> & {
    trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  }
>;

export type IconProps = ComponentProps<typeof Icon>;

/* Icons shared by the forked shell with Herdview screens */
export const ArrowLeft01Icon = impl.ArrowLeft01Icon as unknown as HugeIcon;
export const ChatsIcon = impl.ChatsIcon as unknown as HugeIcon;
export const CommandLineIcon = impl.CommandLineIcon as unknown as HugeIcon;
export const ComputerIcon = impl.ComputerIcon as unknown as HugeIcon;
export const Moon02Icon = impl.Moon02Icon as unknown as HugeIcon;
export const PaintBoardIcon = impl.PaintBoardIcon as unknown as HugeIcon;
export const SettingsIcon = impl.SettingsIcon as unknown as HugeIcon;
export const SidebarRightIcon = impl.SidebarRightIcon as unknown as HugeIcon;
export const Sun03Icon = impl.Sun03Icon as unknown as HugeIcon;
export const TranslateIcon = impl.TranslateIcon as unknown as HugeIcon;
export const UserIcon = impl.UserIcon as unknown as HugeIcon;
export {
  Activity01Icon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  Copy01Icon,
  File01Icon,
  FileCodeIcon,
  Folder01Icon,
  Image01Icon,
  InformationCircleIcon,
  KeyboardIcon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
  PlusSignIcon,
  Search01Icon,
  SidebarLeftIcon,
  Tick02Icon,
} from "./icons";
