"use client";

/*
 * Ticket 09's Git and Files tabs on the Workbench (split out of `WorkbenchScreen.tsx`, behaviour unchanged). The open tools
 * are kept per host, so a host switch never shows another host's tool; a tool tab's id is `tool:<name>` in the tab strip.
 */
import { useState } from "react";
import type { TabItem } from "@/components/kit";
import { closePaneTab, hidePaneTab, NO_PANE_TABS, openPaneTab, openPaneTools, paneTabShown, showPaneTab, type PaneTabs, type PaneTool } from "@/lib/client/pane-tabs";
import { useT } from "@/lib/i18n";
import type { Terminal } from "@/lib/model";

const TOOL_PREFIX = "tool:";
const toolOf = (id: string): PaneTool => id.slice(TOOL_PREFIX.length) as PaneTool;

export interface PaneToolTabsInput {
  hostKey: string;
  workspaceId: string | null;
  selected: Terminal | null;
  paneTitle(terminal: Terminal): string;
}

export function usePaneToolTabs({ hostKey, workspaceId, selected, paneTitle }: PaneToolTabsInput) {
  const { t } = useT();
  const [paneTabs, setPaneTabs] = useState<Record<string, PaneTabs>>({});
  const tabsOfHost = paneTabs[hostKey] ?? NO_PANE_TABS;
  const update = (next: (tabs: PaneTabs) => PaneTabs): void => setPaneTabs((all) => ({ ...all, [hostKey]: next(all[hostKey] ?? NO_PANE_TABS) }));

  const toolOpen = selected ? paneTabShown(tabsOfHost, workspaceId ?? undefined, selected.key) : null;
  const toolItems: TabItem[] = (workspaceId ? openPaneTools(tabsOfHost, workspaceId) : [])
    .map(({ tool }) => ({ id: `${TOOL_PREFIX}${tool}`, label: t(tool === "git" ? "git.title" : "files.title"), closable: true }));

  return {
    toolOpen,
    toolItems,
    activeToolId: toolOpen ? `${TOOL_PREFIX}${toolOpen.tool}` : null,
    isToolId: (id: string): boolean => id.startsWith(TOOL_PREFIX),
    openTool(terminal: Terminal, tool: PaneTool): void {
      const space = terminal.workspaceId;
      if (!space || !terminal.cwd) return;
      update((tabs) => openPaneTab(tabs, space, tool, terminal.key, { cwd: terminal.cwd ?? "", title: paneTitle(terminal) }));
    },
    showTool(id: string): void {
      if (workspaceId && selected) update((tabs) => showPaneTab(tabs, workspaceId, toolOf(id), selected.key));
    },
    closeTool(id: string): void {
      if (workspaceId) update((tabs) => closePaneTab(tabs, workspaceId, toolOf(id)));
    },
    hideTools(): void {
      if (workspaceId) update((tabs) => hidePaneTab(tabs, workspaceId));
    },
  };
}
