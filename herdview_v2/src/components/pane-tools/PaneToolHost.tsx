"use client";

/*
 * PaneToolHost (ticket 09): the body of the Workbench's `workbench-tool-slot`. It picks the Git or Files tool for the tab
 * the Workbench has open (`lib/client/pane-tabs.ts`) and resolves the Files root: the worktree that holds the pane's cwd.
 * Built from the screens beside it; no base component of its own.
 */
import { useMemo } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { repoForCwd } from "@/lib/client/git";
import { useSession } from "@/lib/client/hosts";
import type { PaneTool } from "@/lib/client/pane-tabs";
import { useT } from "@/lib/i18n";
import { useGitRepos } from "@/ui/git/useGit";
import { FilesTool } from "./FilesTool.tsx";
import { LoadGate } from "./git-common.tsx";
import { GitTool } from "./GitTool.tsx";

function FilesRoot({ workspaceId, cwd }: { workspaceId: string; cwd: string }) {
  const { t } = useT();
  const online = useSession().status === "online";
  const repos = useGitRepos(online, 0);
  const body = useMemo(() => repos, [repos]);
  if (!online) return <p role="status" className="p-3 text-sm text-(--aui-muted)">{t("files.offline")}</p>;
  return (
    <LoadGate load={body}>
      {(list) => {
        const root = repoForCwd(list, cwd);
        if (root === null) return <div role="status" className="p-3 text-sm"><p className="font-medium">{t("files.notRepo")}</p><p className="text-(--aui-muted)">{t("files.notRepoHint")}</p></div>;
        return <FilesTool key={root} workspaceId={workspaceId} root={root} />;
      }}
    </LoadGate>
  );
}

export function PaneToolHost({ tool, workspaceId, cwd }: { tool: PaneTool; workspaceId: string; cwd: string }) {
  return (
    <div data-testid={TESTID.workbench.toolSlot} data-tool={tool} className="absolute inset-0 z-20 overflow-hidden bg-(--aui-page) text-(--aui-ink)">
      {tool === "git" ? <GitTool cwd={cwd} /> : <FilesRoot workspaceId={workspaceId} cwd={cwd} />}
    </div>
  );
}
