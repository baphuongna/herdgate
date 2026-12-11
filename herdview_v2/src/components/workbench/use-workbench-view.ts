"use client";

/*
 * What the Workbench shows, derived from the session (split out of `WorkbenchScreen.tsx`): the selected pane, its workspace,
 * that workspace's tabs, the active tab and its split layout. Pure reads, no state of its own.
 */
import { useMemo } from "react";
import type { SessionState } from "@/lib/client/session";
import { layoutOfTab, workbenchTabs } from "./workbench-model.ts";

export function useWorkbenchView(state: SessionState) {
  const selected = state.terminals.find((terminal) => terminal.key === state.selected) ?? null;
  const workspaceId = selected?.workspaceId ?? state.workspaces.find((workspace) => workspace.focused)?.id ?? state.workspaces[0]?.id ?? null;
  const tabs = useMemo(() => workbenchTabs(state.tabs, state.terminals, workspaceId), [state.tabs, state.terminals, workspaceId]);
  const activeTabId = selected?.tabId ?? tabs.find((tab) => state.tabs.find((item) => item.id === tab.id)?.focused)?.id ?? tabs[0]?.id ?? null;
  const layout = layoutOfTab(state.layouts, activeTabId ?? undefined, workspaceId ?? undefined);
  const spaceLabel = state.workspaces.find((space) => space.id === workspaceId)?.label ?? "";
  return { selected, workspaceId, tabs, activeTabId, layout, spaceLabel };
}
