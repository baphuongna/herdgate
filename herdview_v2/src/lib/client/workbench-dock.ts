/*
 * VS Code-style Workbench dock & center-tab store (pure external store, no React imports required
 * by pure callers; React hooks live at the bottom via `useSyncExternalStore`).
 *
 * Right sidebar: hosts Agent | Files | Git panels in `AppShell`'s resizable right slot.
 * Center tabs:   hosts open File (editor/viewer) and Diff (file diff / commit diff) tabs beside
 *                Herdr's terminal tabs in `WorkbenchTabs`, scoped per (hostKey, workspaceId).
 */
import { useSyncExternalStore } from "react";

export type RightSidebarTab = "agent" | "files" | "git" | "usage";

export type DiffTarget =
  | { readonly kind: "file"; readonly file: string; readonly side?: "staged" | "work" }
  | { readonly kind: "commit"; readonly hash: string; readonly subject?: string };

export type CenterTab =
  | {
      readonly kind: "file";
      readonly id: string;
      readonly root: string;
      readonly file: string;
      readonly jumpLine?: number;
      /** learn-orca-paseo-3 ticket 01: a column the writer named (`path:12:5`); the cursor lands there, else at the line's start. */
      readonly jumpColumn?: number;
      readonly jumpSeq?: number;
      readonly mode?: "auto" | "edit" | "preview";
    }
  | {
      readonly kind: "diff";
      readonly id: string;
      readonly root: string;
      readonly target: DiffTarget;
    };

export interface WorkspaceDock {
  readonly tabs: readonly CenterTab[];
  readonly activeId: string | null;
}

export interface DockSnapshot {
  readonly rightTab: RightSidebarTab;
  readonly rightOpen: boolean;
  readonly workspaces: Readonly<Record<string, WorkspaceDock>>;
}

export const MAX_CENTER_TABS = 16;

export const EMPTY_WORKSPACE_DOCK: WorkspaceDock = { tabs: [], activeId: null };

export const workspaceDockKey = (hostKey: string, workspaceId: string): string => JSON.stringify([hostKey, workspaceId]);
export const fileTabId = (root: string, file: string): string => `file:${root}\0${file}`;
export const diffFileTabId = (root: string, file: string): string => `diff:${root}\0file\0${file}`;
export const diffCommitTabId = (root: string, hash: string): string => `diff:${root}\0commit\0${hash}`;
export const isCenterTabId = (id: string): boolean => id.startsWith("file:") || id.startsWith("diff:");

export const baseNameOf = (rel: string): string => {
  const cut = rel.lastIndexOf("/");
  return cut < 0 ? rel : rel.slice(cut + 1);
};

export function centerTabLabel(tab: CenterTab, dirty = false): string {
  if (tab.kind === "file") {
    const name = baseNameOf(tab.file);
    return dirty ? `● ${name}` : name;
  }
  if (tab.target.kind === "file") return `Δ ${baseNameOf(tab.target.file)}`;
  return `Δ ${tab.target.hash.slice(0, 7)}`;
}

/** Pure state transitions for unit tests and the singleton store. */
export function openFileInDock(
  ws: WorkspaceDock,
  root: string,
  file: string,
  opts?: { jumpLine?: number; jumpColumn?: number; mode?: "auto" | "edit" | "preview" },
): WorkspaceDock {
  const id = fileTabId(root, file);
  const existing = ws.tabs.find((t) => t.id === id);
  if (existing && existing.kind === "file") {
    const nextTab: CenterTab = {
      ...existing,
      ...(opts?.jumpLine !== undefined ? { jumpLine: opts.jumpLine, jumpColumn: opts.jumpColumn, jumpSeq: (existing.jumpSeq ?? 0) + 1 } : {}),
      ...(opts?.mode !== undefined ? { mode: opts.mode } : {}),
    };
    const changed = nextTab !== existing;
    return {
      tabs: changed ? ws.tabs.map((t) => (t.id === id ? nextTab : t)) : ws.tabs,
      activeId: id,
    };
  }
  const fresh: CenterTab = {
    kind: "file",
    id,
    root,
    file,
    ...(opts?.jumpLine !== undefined ? { jumpLine: opts.jumpLine, jumpColumn: opts.jumpColumn, jumpSeq: 1 } : {}),
    ...(opts?.mode !== undefined ? { mode: opts.mode } : {}),
  };
  const trimmed = ws.tabs.length >= MAX_CENTER_TABS ? ws.tabs.slice(-(MAX_CENTER_TABS - 1)) : ws.tabs;
  return { tabs: [...trimmed, fresh], activeId: id };
}

export function openDiffInDock(ws: WorkspaceDock, root: string, target: DiffTarget): WorkspaceDock {
  const id = target.kind === "file" ? diffFileTabId(root, target.file) : diffCommitTabId(root, target.hash);
  const existing = ws.tabs.find((t) => t.id === id);
  if (existing && existing.kind === "diff") {
    const nextTab: CenterTab = { kind: "diff", id, root, target };
    return { tabs: ws.tabs.map((t) => (t.id === id ? nextTab : t)), activeId: id };
  }
  const fresh: CenterTab = { kind: "diff", id, root, target };
  const trimmed = ws.tabs.length >= MAX_CENTER_TABS ? ws.tabs.slice(-(MAX_CENTER_TABS - 1)) : ws.tabs;
  return { tabs: [...trimmed, fresh], activeId: id };
}

export function closeTabInDock(ws: WorkspaceDock, tabId: string): WorkspaceDock {
  const idx = ws.tabs.findIndex((t) => t.id === tabId);
  if (idx < 0) return ws;
  const nextTabs = ws.tabs.filter((t) => t.id !== tabId);
  let nextActive = ws.activeId;
  if (ws.activeId === tabId) {
    nextActive = nextTabs[idx - 1]?.id ?? nextTabs[idx]?.id ?? null;
  }
  return { tabs: nextTabs, activeId: nextActive };
}

export function remapPathInDock(ws: WorkspaceDock, root: string, from: string, to: string): WorkspaceDock {
  const remap = (p: string): string => (p === from ? to : p.startsWith(`${from}/`) ? `${to}${p.slice(from.length)}` : p);
  let changed = false;
  let activeId = ws.activeId;
  const tabs = ws.tabs.map((tab) => {
    if (tab.root !== root) return tab;
    if (tab.kind === "file") {
      const nextFile = remap(tab.file);
      if (nextFile === tab.file) return tab;
      changed = true;
      const nextId = fileTabId(root, nextFile);
      if (activeId === tab.id) activeId = nextId;
      return { ...tab, id: nextId, file: nextFile };
    }
    if (tab.target.kind === "file") {
      const nextFile = remap(tab.target.file);
      if (nextFile === tab.target.file) return tab;
      changed = true;
      const nextId = diffFileTabId(root, nextFile);
      if (activeId === tab.id) activeId = nextId;
      return { ...tab, id: nextId, target: { ...tab.target, file: nextFile } };
    }
    return tab;
  });
  return changed ? { tabs, activeId } : ws;
}

export function dropPathInDock(ws: WorkspaceDock, root: string, target: string): WorkspaceDock {
  const hits = (p: string): boolean => p === target || p.startsWith(`${target}/`);
  let out = ws;
  for (const tab of ws.tabs) {
    if (tab.root !== root) continue;
    const match = (tab.kind === "file" && hits(tab.file)) || (tab.kind === "diff" && tab.target.kind === "file" && hits(tab.target.file));
    if (match) out = closeTabInDock(out, tab.id);
  }
  return out;
}

/** Singleton reactive store bridging `ShellFrame` (right sidebar) and `WorkbenchScreen` (center tabs). */
export function createWorkbenchDock() {
  let state: DockSnapshot = { rightTab: "agent", rightOpen: true, workspaces: {} };
  const listeners = new Set<() => void>();
  const emit = () => { for (const fn of listeners) fn(); };

  const updateWorkspace = (hostKey: string, workspaceId: string, fn: (ws: WorkspaceDock) => WorkspaceDock) => {
    const key = workspaceDockKey(hostKey, workspaceId);
    const prev = state.workspaces[key] ?? EMPTY_WORKSPACE_DOCK;
    const next = fn(prev);
    if (next === prev) return;
    state = { ...state, workspaces: { ...state.workspaces, [key]: next } };
    emit();
  };

  return {
    getSnapshot: (): DockSnapshot => state,
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    workspaceOf: (hostKey: string, workspaceId: string | null): WorkspaceDock =>
      workspaceId ? (state.workspaces[workspaceDockKey(hostKey, workspaceId)] ?? EMPTY_WORKSPACE_DOCK) : EMPTY_WORKSPACE_DOCK,

    setRightOpen: (open: boolean): void => {
      if (state.rightOpen === open) return;
      state = { ...state, rightOpen: open };
      emit();
    },
    openRight: (tab: RightSidebarTab): void => {
      if (state.rightTab === tab && state.rightOpen) return;
      state = { ...state, rightTab: tab, rightOpen: true };
      emit();
    },
    setRightTab: (tab: RightSidebarTab): void => {
      if (state.rightTab === tab) return;
      state = { ...state, rightTab: tab };
      emit();
    },
    toggleRight: (tab: RightSidebarTab): void => {
      if (state.rightOpen && state.rightTab === tab) {
        state = { ...state, rightOpen: false };
      } else {
        state = { ...state, rightTab: tab, rightOpen: true };
      }
      emit();
    },

    openFileTab: (hostKey: string, workspaceId: string, root: string, file: string, opts?: { jumpLine?: number; jumpColumn?: number; mode?: "auto" | "edit" | "preview" }): void => {
      updateWorkspace(hostKey, workspaceId, (ws) => openFileInDock(ws, root, file, opts));
    },
    setFileTabMode: (hostKey: string, workspaceId: string, tabId: string, mode: "auto" | "edit" | "preview"): void => {
      updateWorkspace(hostKey, workspaceId, (ws) => ({
        ...ws,
        tabs: ws.tabs.map((tab) => (tab.id === tabId && tab.kind === "file" ? { ...tab, mode } : tab)),
      }));
    },
    openDiffTab: (hostKey: string, workspaceId: string, root: string, target: DiffTarget): void => {
      updateWorkspace(hostKey, workspaceId, (ws) => openDiffInDock(ws, root, target));
    },
    selectCenterTab: (hostKey: string, workspaceId: string, tabId: string): void => {
      updateWorkspace(hostKey, workspaceId, (ws) => (ws.tabs.some((t) => t.id === tabId) ? { ...ws, activeId: tabId } : ws));
    },
    showTerminal: (hostKey: string, workspaceId: string): void => {
      updateWorkspace(hostKey, workspaceId, (ws) => (ws.activeId === null ? ws : { ...ws, activeId: null }));
    },
    closeCenterTab: (hostKey: string, workspaceId: string, tabId: string): void => {
      updateWorkspace(hostKey, workspaceId, (ws) => closeTabInDock(ws, tabId));
    },
    remapFileTabs: (hostKey: string, workspaceId: string, root: string, from: string, to: string): void => {
      updateWorkspace(hostKey, workspaceId, (ws) => remapPathInDock(ws, root, from, to));
    },
    dropFileTabs: (hostKey: string, workspaceId: string, root: string, target: string): void => {
      updateWorkspace(hostKey, workspaceId, (ws) => dropPathInDock(ws, root, target));
    },
    /** Test/cleanup helper. */
    reset: (): void => {
      state = { rightTab: "agent", rightOpen: true, workspaces: {} };
      emit();
    },
  };
}

export const workbenchDock = createWorkbenchDock();

export function useWorkbenchDock(): DockSnapshot {
  return useSyncExternalStore(workbenchDock.subscribe, workbenchDock.getSnapshot, workbenchDock.getSnapshot);
}
