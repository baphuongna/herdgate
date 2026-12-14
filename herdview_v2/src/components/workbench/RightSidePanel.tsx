"use client";

/*
 * VS Code-style Right Sidebar host rendered inside `AppShell`'s resizable right panel (280–460 px
 * on desktop, slide-over drawer on phone). Switches cleanly between:
 *   - Agent (`AgentSidePanel`, only when the selected pane is an agent pane)
 *   - Files (`FilesTool` tree + repo search; clicking a file opens a center File tab)
 *   - Git   (`GitTool` Changes/History/Branches/Stashes/Sync/Worktrees; clicking a file or commit
 *            opens a center Diff tab)
 */
import { TESTID } from "../../../scripts/testids.ts";
import { FilesTool } from "@/components/pane-tools/FilesTool";
import { GitTool } from "@/components/pane-tools/GitTool";
import { useHost } from "@/lib/client/hosts";
import { workbenchDock, type DiffTarget, type RightSidebarTab } from "@/lib/client/workbench-dock";
import { useT } from "@/lib/i18n";
import type { Terminal, TerminalMeta } from "@/lib/model";
import {
  Activity01Icon,
  FileCodeIcon,
  Folder01Icon,
  Icon,
  SidebarRightIcon,
} from "@/screens/app-shell";
import { AgentSidePanel } from "./AgentSidePanel";

interface RightSidePanelProps {
  readonly tab: RightSidebarTab;
  readonly agentAvailable: boolean;
  readonly toolsAvailable: boolean;
  readonly phone: boolean;
  readonly terminal: Terminal;
  readonly meta?: TerminalMeta;
  readonly sinceMs?: number;
  readonly onSelectTab: (tab: RightSidebarTab) => void;
  readonly onClose: () => void;
}

export function RightSidePanel({
  tab,
  agentAvailable,
  toolsAvailable,
  phone,
  terminal,
  meta,
  sinceMs,
  onSelectTab,
  onClose,
}: RightSidePanelProps) {
  const { t } = useT();
  const session = useHost();
  const hostId = String(session.id);
  const workspaceId = terminal.workspaceId ?? "";
  const cwd = terminal.cwd ?? "";

  const effectiveTab: RightSidebarTab = tab === "agent" && !agentAvailable ? "files" : tab;

  const closeOnPhone = () => {
    if (phone) onClose();
  };

  const openDiff = (root: string, target: DiffTarget) => {
    if (!workspaceId) return;
    workbenchDock.openDiffTab(hostId, workspaceId, root, target);
    closeOnPhone();
  };

  const tabBtn = (active: boolean): string =>
    `inline-flex h-7 items-center gap-1.5 rounded-(--aui-radius-sm) px-2 text-(length:--aui-text-12) font-medium transition-colors ${
      active
        ? "bg-(--aui-surface) text-(--aui-ink) shadow-(--aui-shadow-card)"
        : "text-(--aui-muted) hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
    }`;

  return (
    <div
      data-testid={TESTID.workbench.rightPanel}
      data-tab={effectiveTab}
      className="flex h-full min-h-0 flex-col bg-(--aui-side) text-(--aui-text)"
    >
      <header className="flex h-10 shrink-0 items-center justify-between gap-1 border-b border-(--aui-border) px-2">
        <div role="tablist" aria-label={t("workbench.rightPanel")} className="flex min-w-0 items-center gap-0.5">
          {agentAvailable ? (
            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === "agent"}
              data-testid={TESTID.workbench.rightTabAgent}
              onClick={() => onSelectTab("agent")}
              className={tabBtn(effectiveTab === "agent")}
            >
              <Icon icon={Activity01Icon} size={13} />
              <span>{t("workbench.rightTab.agent")}</span>
            </button>
          ) : null}
          {toolsAvailable ? (
            <>
              <button
                type="button"
                role="tab"
                aria-selected={effectiveTab === "files"}
                data-testid={TESTID.workbench.rightTabFiles}
                onClick={() => onSelectTab("files")}
                className={tabBtn(effectiveTab === "files")}
              >
                <Icon icon={Folder01Icon} size={13} />
                <span>{t("workbench.rightTab.files")}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={effectiveTab === "git"}
                data-testid={TESTID.workbench.rightTabGit}
                onClick={() => onSelectTab("git")}
                className={tabBtn(effectiveTab === "git")}
              >
                <Icon icon={FileCodeIcon} size={13} />
                <span>{t("workbench.rightTab.git")}</span>
              </button>
            </>
          ) : null}
        </div>
        <button
          type="button"
          aria-label={t("workbench.closeRightPanel")}
          onClick={onClose}
          className="grid size-7 shrink-0 place-items-center rounded-(--aui-radius-sm) text-(--aui-muted) transition-colors hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
        >
          <Icon icon={SidebarRightIcon} size={15} />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-hidden">
        {effectiveTab === "agent" && agentAvailable ? (
          <AgentSidePanel terminal={terminal} meta={meta} sinceMs={sinceMs} onClose={onClose} embedded />
        ) : null}
        {effectiveTab === "files" && toolsAvailable ? (
          <FilesTool workspaceId={workspaceId} cwd={cwd} onOpened={closeOnPhone} />
        ) : null}
        {effectiveTab === "git" && toolsAvailable ? (
          <GitTool cwd={cwd} onOpenDiff={openDiff} />
        ) : null}
      </div>
    </div>
  );
}
