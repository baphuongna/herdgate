"use client";

/*
 * Files sidebar panel (VS Code Explorer in the right sidebar): resolves either the Git worktree
 * holding `cwd` or the pane's own `cwd` directly (non-Git folders allowed by `adapter/fs.ts`),
 * renders `FilesTree`, and opens chosen files / search hits as center tabs in `workbenchDock`.
 */
import { useMemo } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { filesRootForCwd } from "@/lib/client/files";
import { useHost, useSession } from "@/lib/client/hosts";
import { baseNameOf, useWorkbenchDock, workbenchDock } from "@/lib/client/workbench-dock";
import { useT } from "@/lib/i18n";
import { fileBuffers, treeMemory, useFileBuffersVersion } from "@/ui/files/filesMemory";
import { useListings } from "@/ui/files/useFiles";
import { useGitRepos } from "@/ui/git/useGit";
import { FilesTree } from "./FilesTree";

interface FilesSidebarBodyProps {
  readonly workspaceId: string;
  readonly root: string;
  readonly rootLabel: string;
  readonly isRepo: boolean;
  readonly onOpened?: () => void;
}

function FilesSidebarBody({ workspaceId, root, rootLabel, isRepo, onOpened }: FilesSidebarBodyProps) {
  const session = useHost();
  const hostId = String(session.id);
  const dock = useWorkbenchDock();
  useFileBuffersVersion();

  const wsDock = workbenchDock.workspaceOf(hostId, workspaceId);
  const activeTab = wsDock.activeId ? wsDock.tabs.find((tab) => tab.id === wsDock.activeId) ?? null : null;
  const selectedFile = activeTab?.kind === "file" && activeTab.root === root ? activeTab.file : null;
  // Subscribe to dock snapshot so selection highlights update immediately.
  void dock;

  const treeState = treeMemory.get(hostId, workspaceId, root);
  const listings = useListings(root, treeState.expanded, treeState.version);

  const toggle = (dir: string): void => {
    const prev = treeMemory.get(hostId, workspaceId, root);
    const expanded = prev.expanded.includes(dir) ? prev.expanded.filter((item) => item !== dir) : [...prev.expanded, dir];
    treeMemory.set(hostId, workspaceId, root, { ...prev, expanded, folder: dir });
  };

  const openFile = (rel: string, line?: number): void => {
    workbenchDock.openFileTab(hostId, workspaceId, root, rel, line ? { jumpLine: line } : undefined);
    onOpened?.();
  };

  const refresh = (): void => treeMemory.bump(hostId, workspaceId, root);

  const created = async (rel: string): Promise<void> => {
    refresh();
    openFile(rel);
  };

  const onMutated = (event: { kind: "rename"; from: string; to: string } | { kind: "delete"; target: string }): void => {
    if (event.kind === "delete") {
      fileBuffers.dropPrefix(hostId, workspaceId, root, event.target);
      workbenchDock.dropFileTabs(hostId, workspaceId, root, event.target);
      return;
    }
    fileBuffers.remap(hostId, workspaceId, root, event.from, event.to);
    workbenchDock.remapFileTabs(hostId, workspaceId, root, event.from, event.to);
  };

  return (
    <div data-testid={TESTID.files.tool} className="flex h-full min-h-0 flex-col bg-(--aui-side) text-(--aui-text)">
      <FilesTree
        root={root}
        rootLabel={rootLabel}
        isRepo={isRepo}
        listings={listings}
        expanded={treeState.expanded}
        folder={treeState.folder}
        selectedFile={selectedFile}
        canWrite={session.canAct}
        onToggle={toggle}
        onOpenFile={openFile}
        onRefresh={refresh}
        onCreated={created}
        onMutated={onMutated}
      />
    </div>
  );
}

export function FilesTool({ workspaceId, cwd, onOpened }: { readonly workspaceId: string; readonly cwd: string; readonly onOpened?: () => void }) {
  const { t } = useT();
  const online = useSession().status === "online";
  const repos = useGitRepos(online, 0);

  const resolved = useMemo(() => {
    const list = repos.phase === "ready" ? repos.data : [];
    return filesRootForCwd(list, cwd);
  }, [repos, cwd]);

  if (!online) return <p role="status" className="p-3 text-sm text-(--aui-muted)">{t("files.offline")}</p>;
  if (repos.phase === "loading" && !cwd) return <p role="status" className="p-3 text-sm text-(--aui-muted)">{t("files.loading")}</p>;
  if (!resolved) {
    return (
      <div role="status" className="p-3 text-sm">
        <p className="font-medium text-(--aui-ink)">{t("files.noCwd")}</p>
        <p className="text-(--aui-muted)">{t("files.noCwdHint")}</p>
      </div>
    );
  }
  const repoMeta = repos.phase === "ready" ? repos.data.find((r) => r.path === resolved.root) : undefined;
  const label = repoMeta?.repoName ?? baseNameOf(resolved.root.replace(/[\\/]+$/, "")) ?? resolved.root;
  return (
    <FilesSidebarBody
      key={`${workspaceId}:${resolved.root}`}
      workspaceId={workspaceId}
      root={resolved.root}
      rootLabel={label}
      isRepo={resolved.isRepo}
      onOpened={onOpened}
    />
  );
}
