"use client";

/*
 * Shared chrome state between ShellFrame (which owns AppShell) and the active view (Workbench):
 * desktop sidebar collapse, phone drawer open, right agent panel availability & toggle, ⌘K palette
 * and New… dialog triggers. Keeps one AppShell instance across every route without prop drilling.
 */
import { createContext, useContext } from "react";

export interface ShellChromeValue {
  readonly phone: boolean;
  readonly sidebarCollapsed: boolean;
  readonly toggleSidebar: () => void;
  readonly openDrawer: () => void;
  readonly panelAvailable: boolean;
  readonly panelOpen: boolean;
  readonly togglePanel: () => void;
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
  togglePanel: NOOP,
  openPalette: NOOP,
  openNew: NOOP,
};

export const ShellChromeContext = createContext<ShellChromeValue>(DEFAULT_VALUE);

export function useShellChrome(): ShellChromeValue {
  return useContext(ShellChromeContext);
}
