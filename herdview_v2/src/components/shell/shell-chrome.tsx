"use client";

/*
 * Shared chrome state between ShellFrame (which owns AppShell) and the active view (Workbench):
 * desktop sidebar collapse, phone drawer open, right side-panel tabs (Agent | Files | Git),
 * ⌘K palette and New… dialog triggers. Keeps one AppShell instance across every route without prop drilling.
 */
import { createContext, useContext } from "react";
import type { RightSidebarTab } from "@/lib/client/workbench-dock";

export interface ShellChromeValue {
  readonly phone: boolean;
  readonly sidebarCollapsed: boolean;
  readonly toggleSidebar: () => void;
  readonly openDrawer: () => void;
  readonly panelAvailable: boolean;
  readonly panelOpen: boolean;
  readonly rightTab: RightSidebarTab;
  readonly togglePanel: () => void;
  /** usage-quota 04: true on a pane with neither an agent nor a workspace — the toggle then opens the Usage tab. */
  readonly usageOnly: boolean;
  readonly openRightTab: (tab: RightSidebarTab) => void;
  readonly toggleRightTab: (tab: RightSidebarTab) => void;
  readonly closeRightPanel: () => void;
  readonly openPalette: () => void;
  readonly openNew: () => void;
}

const NOOP = (): void => {};

const DEFAULT_VALUE: ShellChromeValue = {
  phone: false,
  sidebarCollapsed: false,
  toggleSidebar: NOOP,
  openDrawer: NOOP,
  panelAvailable: false,
  panelOpen: false,
  rightTab: "agent",
  togglePanel: NOOP,
  usageOnly: false,
  openRightTab: NOOP,
  toggleRightTab: NOOP,
  closeRightPanel: NOOP,
  openPalette: NOOP,
  openNew: NOOP,
};

export const ShellChromeContext = createContext<ShellChromeValue>(DEFAULT_VALUE);

export function useShellChrome(): ShellChromeValue {
  return useContext(ShellChromeContext);
}
