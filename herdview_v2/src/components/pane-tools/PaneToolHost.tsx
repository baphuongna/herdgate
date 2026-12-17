"use client";

/*
 * PaneToolHost (VS Code center tab stage): renders the active non-terminal center tab (File editor /
 * File preview or Git file/commit Diff) over the live terminal pane (`z-20`), keeping the terminal
 * mounted underneath so switching back to a Herdr tab never drops PTY output or scrollback.
 */
import { TESTID } from "../../../scripts/testids.ts";
import { useHost } from "@/lib/client/hosts";
import { workbenchDock, type CenterTab } from "@/lib/client/workbench-dock";
import { treeMemory } from "@/ui/files/filesMemory";
import { DiffTabView } from "./DiffTabView";
import { FilesEditor } from "./FilesEditor";

export function PaneToolHost({
  tab,
  workspaceId,
  onOpenFilesSidebar,
}: {
  readonly tab: CenterTab;
  readonly workspaceId: string;
  readonly onOpenFilesSidebar: () => void;
}) {
  const session = useHost();
  const hostId = String(session.id);

  return (
    <div
      data-testid={TESTID.workbench.toolSlot}
      data-tool={tab.kind}
      className="absolute inset-0 z-20 overflow-hidden bg-(--aui-page) text-(--aui-ink)"
    >
      {tab.kind === "file" ? (
        <FilesEditor
          key={tab.id}
          workspaceId={workspaceId}
          root={tab.root}
          file={tab.file}
          jumpLine={tab.jumpLine}
          jumpColumn={tab.jumpColumn}
          jumpSeq={tab.jumpSeq}
          onBack={onOpenFilesSidebar}
          onCrumb={(dir, open) => {
            treeMemory.expand(hostId, workspaceId, tab.root, dir, true);
            if (open || dir === "") onOpenFilesSidebar();
          }}
        />
      ) : (
        <DiffTabView
          key={tab.id}
          root={tab.root}
          target={tab.target}
          onOpenFile={(file) => workbenchDock.openFileTab(hostId, workspaceId, tab.root, file)}
        />
      )}
    </div>
  );
}
