/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import type { ComponentProps, KeyboardEvent, ReactElement, ReactNode } from "react";
import type { DropdownMenuProps } from "@tavrix/components/dropdown-menu";
import type { FilterGroup, FilterValue } from "@tavrix/components/filter-menu";
import type { HugeIcon } from "./hugeicons";
import * as impl from "./shell";

/*
 * App Shell – the frame every upstream screen sits in: a resizable sidebar (workspace menu, search ⌘K, menu,
 * projects or chat folders, what's new and Getting started cards, account menu), the page as a rounded panel
 * ("inset") or edge to edge ("flat"), and a work area on the right with tabs (artifacts: document, sheet, code,
 * image, folder) that resizes and folds away like the sidebar.
 *
 * The implementation in ./shell.tsx is a faithful port of upstream's minified chunk; this file gives it types.
 * Other screens import from here: `import { AppShell, EmptyState } from "../app-shell"`.
 */

export type { HugeIcon };

/** A menu item in the sidebar (or a rail app) */
export type ShellNavItem = { label: string; icon: HugeIcon; count?: number };

/** A chat in the sidebar; `folder` is the project it sits in */
export type ShellChat = { id: string; title: string; folder?: string; pinned?: boolean; unread?: boolean };

/** Sidebar sections with their own label, in place of nav + projects */
export type ShellNavGroup = { label: string; items: ShellNavItem[]; empty?: ReactNode };

/** Width in px of the sidebar or the work area: drag the edge between min and max, double-click for the default */
export type ShellWidth = { default?: number; min?: number; max?: number };

export type ShellUser = { name: string; avatar?: string; email?: string };

/** Getting started checklist in the sidebar card */
export type ShellSetupGroup = { id: string; title: string; tasks: { id: string; label: string; done?: boolean }[] };

/** What an artifact shows, by its kind */
export type ShellArtifact = {
  updated?: string;
  /** A page you write in like Word; bullets starting with "[ ] " / "[x] " make a checklist */
  doc?: { title: string; paragraphs?: string[]; bullets?: string[]; html?: string };
  /** Rows of strings, the first the header; a cell starting with = is a formula */
  table?: string[][];
  sheet?: {
    widths?: number[];
    styles?: Record<string, { bold?: boolean; format?: "general" | "number" | "percent" | "currency" }>;
  };
  code?: string;
  /** Gray blocks on a 120 × 80 grid, drawn by Wireframe */
  image?: WireBlock[];
  /** A folder you browse like Finder; a name without an extension is a subfolder */
  files?: (string | ShellFile)[];
  preview?: ReactNode;
};
/** size: bytes, or text shown as is · modified: ms or a date string · kind overrides the type column */
export type ShellFile = { name: string; size?: number | string; modified?: number | string; kind?: string; files?: (string | ShellFile)[] };
/** r: corner radius (default 2) */
export type WireBlock = { x: number; y: number; w: number; h: number; r?: number; tone?: string };

/** A tab of the work area: your own page ({ id, title, content }) or an artifact by file name */
export type WorkAreaTab =
  | { id: string; title: string; label?: ReactNode; icon?: HugeIcon; count?: number; content: ReactNode; artifact?: undefined }
  | { id?: string; artifact: string; from?: string };

export type WorkspaceTool = { id: string; label: string; icon: HugeIcon; shortcut?: string };
/** mark: the tile's content (default the title's first letter) */
export type WorkspaceSource = { id: string; title: string; source: string; mark?: ReactNode; artifact?: string };

export type WorkAreaOptions = {
  tabs?: WorkAreaTab[];
  /** Ids open at the start and whenever the work area opens again after its last tab closed – "new" adds a New tab */
  defaultTabs?: string[];
  /** When the start differs from defaultTabs */
  initialTabs?: string[];
  /** Content by file name */
  artifacts?: Record<string, ShellArtifact>;
  onOpenArtifact?: (name: string, from?: string) => void;
  onArtifactChange?: (name: string, artifact: ShellArtifact) => void;
  /** A New tab's start options, or false for no + and no New tabs */
  newTab?: { tools?: WorkspaceTool[]; sources?: WorkspaceSource[]; onOpen?: (id: string) => void } | false;
  loading?: boolean;
};

/** The work area's state – returned by useWorkArea(options) and, inside the page, useShellWorkArea() */
export type WorkArea = {
  /** Brings an artifact's tab to the front (opens the work area if folded); from is the line under its name */
  open: (name: string, from?: string) => void;
  /** Brings one of your own tabs to the front */
  show: (id: string) => void;
  openNew: () => void;
  artifact: (name: string) => ShellArtifact | undefined;
  /** Internal state the shell renders from */
  state: unknown;
};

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
  /** Chats in the sidebar – the projects become folders that hold them */
  chats?: ShellChat[];
  /** Skeleton rows in place of the chats */
  chatsLoading?: boolean;
  onOpenChat?: (chat: ShellChat) => void;
  /** Getting started checklist */
  setup?: ShellSetupGroup[];
  sidebarWidth?: ShellWidth;
  /** The work area on the right: options, or the result of useWorkArea(options) */
  workArea?: WorkAreaOptions | WorkArea;
  /** Plain content for the work area – it becomes its one tab, named by panelTitle */
  panel?: ReactNode;
  /** Name of the work area (default "Workspace") */
  panelTitle?: string;
  /** What a plain panel's tab shows instead of panelTitle */
  panelHeading?: ReactNode;
  /** Custom right-panel header, or false to render `panel` directly with its own header */
  panelHeader?: ReactNode | false;
  /** Controlled open state for the right panel */
  panelOpen?: boolean;
  onPanelOpenChange?: (open: boolean) => void;
  /** A "back to app" row at the top of the sidebar (settings-like screens); hides the side cards */
  back?: { title: ReactNode; label?: string };
  /** Start with the work area open (default true) */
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
  /** What's new and Getting started cards (default true) */
  sideCards?: boolean;
  className?: string;
  /** inset: the page as a rounded panel on the gray page · flat: edge to edge, split by a hairline */
  layout?: "inset" | "flat";
  /** An app rail left of the sidebar */
  rail?: { items: ShellNavItem[]; bottom?: ShellNavItem[]; active?: string };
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
export const useWorkArea = impl.useWorkArea as (options?: WorkAreaOptions) => WorkArea;
export const useShellWorkArea = impl.useShellWorkArea as () => WorkArea | null;

/** What a list or page shows when there's nothing in it; bare drops the frame */
export const EmptyState = impl.EmptyState as C<{ title: ReactNode; text?: ReactNode; action?: ReactNode; icon?: HugeIcon; bare?: boolean }>;
/** An arc on a faint ring (default 14px); with label it's announced as a status */
export const Spinner = impl.Spinner as C<{ size?: number; label?: string; className?: string }>;
/** A gray bar or shape a soft sheen sweeps across */
export const Skeleton = impl.Skeleton as C<{ width?: number | string; height?: number | string; radius?: number | string; className?: string }>;
/** Wraps one area's skeletons: role="status", aria-busy, fades in after 150ms */
export const Loading = impl.Loading as C<{ label?: string; className?: string; children?: ReactNode }>;

/** Artifacts as soft gray file chips with a glyph by type */
export const ArtifactChips = impl.ArtifactChips as C<{ names: string[]; onOpen: (name: string) => void }>;
/** A New tab's start page: address field, Tools and Suggested */
export const WorkspacePanel = impl.WorkspacePanel as C<{ tools?: WorkspaceTool[]; sources?: WorkspaceSource[]; onOpen?: (id: string) => void }>;

/** A Hugeicons icon at the shell's stroke (1.9) */
export const Icon = impl.Icon as C<{ icon: HugeIcon; size?: number; stroke?: number; color?: string }>;
export const Flag = impl.Flag as C<{ code: "gb" | "de" | "fr" | "es" }>;
export const SectionHead = impl.SectionHead as C<{ title: ReactNode; count?: ReactNode; left?: ReactNode; right?: ReactNode }>;
/** The bar's "current item ▾" button */
export const BarPick = impl.BarPick as C<{ children: ReactNode; onClick?: () => void }>;
export const SearchField = impl.SearchField as C<{ placeholder?: string; width?: number; value?: string; onChange?: (value: string) => void }>;
export const SortButton = impl.SortButton as C<{ value?: "asc" | "desc"; onChange?: (value: "asc" | "desc") => void }>;
export const ViewToggle = impl.ViewToggle as C<{ value?: "grid" | "list"; onChange?: (value: "grid" | "list") => void }>;
export const Tabs = impl.Tabs as C<{ items: string[]; value?: string; defaultValue?: string; onChange?: (value: string) => void; controls?: string }>;
export const FilterButton = impl.FilterButton as C<{ label: ReactNode; groups: FilterGroup[]; value: FilterValue; onChange: (value: FilterValue) => void; align?: "start" | "end" }>;
export const MenuSelect = impl.MenuSelect as C<{
  value: string;
  options: { value: string; label: string; icon?: HugeIcon }[];
  onChange: (value: string) => void;
  icon?: HugeIcon;
  align?: "start" | "end";
  className?: string;
}>;
/** Dropdown Menu in the shell's popover look; its trigger only gets the open state and a toggle */
export const ShellMenu = impl.ShellMenu as C<
  Pick<DropdownMenuProps, "items" | "align" | "side" | "title" | "header" | "className"> & {
    trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  }
>;
export const ShellPopover = impl.ShellPopover as C<{
  open: boolean;
  onClose: () => void;
  children?: ReactNode;
  align?: "start" | "end";
  side?: "bottom" | "top" | "right";
  className?: string;
}>;
export const TemplateCard = impl.TemplateCard as C<{ file: { name: string; type: string }; meta?: ReactNode; onOpen?: (file: { name: string; type: string }) => void }>;
/** Gray blocks on a 120 × 80 grid */
export const Wireframe = impl.Wireframe as C<{ blocks: WireBlock[] }>;

/** [toast element, show(text)] – a "✓ text" toast for 2.2s */
export const useToast = impl.useToast as () => [ReactNode, (text: string) => void];
/** Roving arrow/Home/End keys over a list of values (tabs, radios) */
export const rovingKey = impl.rovingKey as <T>(event: KeyboardEvent<HTMLElement>, values: T[], value: T, set: (value: T) => void) => void;
/** A file glyph by extension (sheet, image, code, document, folder) */
export const fileGlyph = impl.fileGlyph as (name: string) => ReactElement;
export const fileKinds = impl.fileKinds as Record<string, string>;
export const defaultProjects = impl.defaultProjects as string[];
/** Upstream's sample artifacts and New-tab suggestions (used by the demo) */
export const sampleArtifacts = impl.sampleArtifacts as Record<string, ShellArtifact>;
export const sampleSources = impl.sampleSources as WorkspaceSource[];

export type IconProps = ComponentProps<typeof Icon>;

/* Icons the upstream chunk shares with the screens (typed here: the untyped chunk infers loose arrays) */
export const AnalyticsIcon = impl.AnalyticsIcon as unknown as HugeIcon;
export const ChatsIcon = impl.ChatsIcon as unknown as HugeIcon;
export const CreditCardIcon = impl.CreditCardIcon as unknown as HugeIcon;
export const CurrencyIcon = impl.CurrencyIcon as unknown as HugeIcon;
export const SettingsIcon = impl.SettingsIcon as unknown as HugeIcon;
export const ArrowLeft01Icon = impl.ArrowLeft01Icon as unknown as HugeIcon;
export const ArrowUp01Icon = impl.ArrowUp01Icon as unknown as HugeIcon;
export const Book02Icon = impl.Book02Icon as unknown as HugeIcon;
export const CheckListIcon = impl.CheckListIcon as unknown as HugeIcon;
export const ComputerIcon = impl.ComputerIcon as unknown as HugeIcon;
export const CursorTextIcon = impl.CursorTextIcon as unknown as HugeIcon;
export const DashboardSquare02Icon = impl.DashboardSquare02Icon as unknown as HugeIcon;
export const FilterIcon = impl.FilterIcon as unknown as HugeIcon;
export const GridViewIcon = impl.GridViewIcon as unknown as HugeIcon;
export const Moon02Icon = impl.Moon02Icon as unknown as HugeIcon;
export const PaintBoardIcon = impl.PaintBoardIcon as unknown as HugeIcon;
export const Plug01Icon = impl.Plug01Icon as unknown as HugeIcon;
export const QuoteDownIcon = impl.QuoteDownIcon as unknown as HugeIcon;
export const Sun03Icon = impl.Sun03Icon as unknown as HugeIcon;
export const Table01Icon = impl.Table01Icon as unknown as HugeIcon;
export const TextFontIcon = impl.TextFontIcon as unknown as HugeIcon;
export const UserAdd01Icon = impl.UserAdd01Icon as unknown as HugeIcon;
export const UserIcon = impl.UserIcon as unknown as HugeIcon;
export const UserMultiple02Icon = impl.UserMultiple02Icon as unknown as HugeIcon;
export const CommandLineIcon = impl.CommandLineIcon as unknown as HugeIcon;
export const SidebarRightIcon = impl.SidebarRightIcon as unknown as HugeIcon;
export const TranslateIcon = impl.TranslateIcon as unknown as HugeIcon;
export {
  Activity01Icon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  Copy01Icon,
  Delete02Icon,
  File01Icon,
  FileCodeIcon,
  Folder01Icon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
  PinIcon,
  PlusSignIcon,
  Search01Icon,
  SidebarLeftIcon,
  Tick02Icon,
} from "./icons";
