"use client";

/*
 * VS Code-style Right Sidebar host rendered inside `AppShell`'s resizable right panel (280–460 px
 * on desktop, slide-over drawer on phone). Switches cleanly between:
 *   - Agent (`AgentSidePanel`, only when the selected pane is an agent pane)
 *   - Files (`FilesTool` tree + repo search; clicking a file opens a center File tab)
 *   - Git   (`GitTool` Changes/History/Branches/Stashes/Sync/Worktrees; clicking a file or commit
 *            opens a center Diff tab)
 *   - Usage (`UsageTab`: the machine's agent quota accounts; offered for any pane — usage-quota 04)
 */
import { TESTID } from "../../../scripts/testids.ts";
import { Badge } from "@tavrix/components/badge";
import { type ReactNode, useEffect, useRef } from "react";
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
import { useWaitingCount } from "@/ui/attention/useAttention";
import { useGitChangedCount } from "@/ui/git/useGit";
import { rightBarCounts } from "@/ui/rightbar/counts";
import { UsageTab } from "@/ui/usage/UsageTab";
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

  // usage-quota 04: a pane with neither an agent nor a workspace falls back to Usage, the one tab it has.
  const effectiveTab: RightSidebarTab = tab === "agent" && !agentAvailable ? (toolsAvailable ? "files" : "usage") : tab;
  const waiting = useWaitingCount();
  const gitChanged = useGitChangedCount(cwd, toolsAvailable);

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

  // learn-08: the counts on the tabs. `git.status` is read only while this bar is shown; the wait comes from the
  // attention store ticket 07 keeps. The box under a badge is reserved (`min-w-5`), so a count arriving late moves
  // nothing (L9).
  const counts = rightBarCounts({
    gitChanged: toolsAvailable ? gitChanged : null,
    waiting: agentAvailable ? waiting : null,
  });
  // usage-quota 04: with four tabs the strip can overflow a 320 px panel (measured 17 px at 900 with Agent, Files,
  // Git and Usage); it scrolls without a scrollbar, and the chosen tab is brought into view when it changes.
  const tablist = useRef<HTMLDivElement>(null);
  useEffect(() => {
    tablist.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [effectiveTab, agentAvailable, toolsAvailable]);

  // usage-quota 04 (Q2): the Usage tab needs no agent pane and no workspace, so it is offered with every pane.
  const usageGlyph = (
    <svg aria-hidden="true" width="13" height="13" viewBox="0 0 13 13" fill="none" className="shrink-0">
      <rect x="1" y="7" width="3" height="5" rx="0.75" fill="currentColor" />
      <rect x="5" y="4" width="3" height="8" rx="0.75" fill="currentColor" />
      <rect x="9" y="1" width="3" height="11" rx="0.75" fill="currentColor" />
    </svg>
  );

  const countBadge = (value: number | undefined): ReactNode => (
    <span className="inline-flex min-w-5 shrink-0 justify-center">
      {value ? (
        <Badge count={value} />
      ) : null}
    </span>
  );

  return (
    <div
      data-testid={TESTID.workbench.rightPanel}
      data-tab={effectiveTab}
      className="flex h-full min-h-0 flex-col bg-(--aui-side) text-(--aui-text)"
    >
      <header className="flex h-10 shrink-0 items-center justify-between gap-1 border-b border-(--aui-border) px-2">
        <div ref={tablist} role="tablist" aria-label={t("workbench.rightPanel")} className="flex gap-0.5 items-center min-w-0 overflow-x-auto [scrollbar-width:none]">
          {agentAvailable ? (
            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === "agent"}
              data-testid={TESTID.rightbar.tabAgent}
              data-count={counts.agent === undefined ? "" : String(counts.agent)}
              onClick={() => onSelectTab("agent")}
              className={tabBtn(effectiveTab === "agent")}
            >
              <Icon icon={Activity01Icon} size={13} />
              <span>{t("workbench.rightTab.agent")}</span>
              {countBadge(counts.agent)}
            </button>
          ) : null}
          {toolsAvailable ? (
            <>
              <button
                type="button"
                role="tab"
                aria-selected={effectiveTab === "files"}
                data-testid={TESTID.rightbar.tabFiles}
                data-count=""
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
                data-testid={TESTID.rightbar.tabGit}
                data-count={counts.git === undefined ? "" : String(counts.git)}
                onClick={() => onSelectTab("git")}
                className={tabBtn(effectiveTab === "git")}
              >
                <Icon icon={FileCodeIcon} size={13} />
                <span>{t("workbench.rightTab.git")}</span>
                {countBadge(counts.git)}
              </button>
            </>
          ) : null}
          {/* usage-quota 04 (Q2): offered for every pane — a terminal pane wants it too. */}
          <button
            type="button"
            role="tab"
            aria-selected={effectiveTab === "usage"}
            data-testid={TESTID.rightbar.tabUsage}
            data-count=""
            onClick={() => onSelectTab("usage")}
            className={tabBtn(effectiveTab === "usage")}
          >
            {usageGlyph}
            <span>{t("workbench.rightTab.usage")}</span>
          </button>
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
        {effectiveTab === "usage" ? <UsageTab /> : null}
      </div>
    </div>
  );
}
