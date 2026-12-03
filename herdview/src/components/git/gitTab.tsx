/*
 * Tab Git của Workbench (đợt 6) — phần React: kho tab Git dùng chung (logic thuần ở
 * lib/client/git-tabs.ts), mục "Git…" cho menu ⋯ của pane, và thân tab (tải lười).
 *
 * Luồng: menu ⋯ của pane → "Git…" → tab "Git" xuất hiện cuối hàng tab của workspace và được chọn
 * → thân pane hiện GitView ở worktree chứa thư mục của pane. Bấm tab Herdr để về terminal, bấm
 * tab Git để quay lại, ✕ để đóng.
 *
 * Bản operator không có Git (endpoint operator không mở `git.*`) nên không có mục menu nào.
 */
import { Suspense, lazy, useSyncExternalStore } from "react";
import { ArrowLeft, GitBranch, X } from "lucide-react";
import type { DropdownMenuItem } from "@confluence/components/dropdown-menu/index";
import { Loading } from "@/components/kit";
import "@/styles/git-tab.css";
import { currentLang, translate, useT } from "@/lib/i18n";
import type { Terminal } from "@/lib/model";
import {
  NO_GIT_TABS, closeGitTab, gitTabShown, hideGitTab, openGitTab, showGitTab,
  type GitTabTarget, type GitTabs,
} from "@/lib/client/git-tabs";

const PaneGit = lazy(() => import("./PaneGit").then((m) => ({ default: m.PaneGit })));
const GIT_ENABLED = import.meta.env.VITE_HERDVIEW_OPERATOR !== "1";

let tabs: GitTabs = NO_GIT_TABS;
const listeners = new Set<() => void>();
const update = (next: GitTabs): void => {
  if (next === tabs) return;
  tabs = next;
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export const gitTabs = {
  show: (workspaceId: string, paneKey: string): void => update(showGitTab(tabs, workspaceId, paneKey)),
  hide: (workspaceId: string): void => update(hideGitTab(tabs, workspaceId)),
  close: (workspaceId: string): void => update(closeGitTab(tabs, workspaceId)),
};

/** Trạng thái mọi tab Git, cho hàng tab. */
export function useGitTabs(): GitTabs {
  return useSyncExternalStore(subscribe, () => tabs, () => NO_GIT_TABS);
}

/** Git cần hiện trong thân pane này không (null = hiện terminal như thường). */
export function useGitShown(terminal: Terminal): GitTabTarget | null {
  return gitTabShown(useGitTabs(), terminal.workspaceId, terminal.key);
}

/**
 * Mục "Git…" cho menu ⋯ của pane. Chỉ pane Herdr TUI có thư mục làm việc và workspace mới có,
 * vì git chạy trên host TUI và chỉ trong worktree Herdr biết.
 */
export function gitPaneItems(terminal: Terminal, title: string): DropdownMenuItem[] {
  const { cwd, workspaceId } = terminal;
  if (!GIT_ENABLED || terminal.backend !== "tui" || !cwd || !workspaceId) return [];
  return [{
    label: translate(currentLang(), "git.open"),
    description: cwd,
    icon: <GitBranch className="size-3.5" aria-hidden="true" />,
    onSelect: () => update(openGitTab(tabs, workspaceId, terminal.key, { cwd, title })),
  }];
}

/**
 * Thân tab Git: phủ lên terminal trong pane. Trên điện thoại hàng tab bị ẩn (khung phone giữ
 * nguyên), nên thân có thanh riêng để về terminal hoặc đóng tab; màn rộng ẩn thanh này bằng CSS.
 */
export function GitTabBody({ target, workspaceId }: { target: GitTabTarget; workspaceId: string }) {
  const { t } = useT();
  return (
    <div className="hv-git-tab" data-testid="git-tab-body">
      <div className="hv-git-tab__phonebar">
        <button type="button" className="hv-git-btn" onClick={() => gitTabs.hide(workspaceId)} data-testid="git-tab-back">
          <ArrowLeft size={14} aria-hidden="true" />
          {t("git.backToTerminal")}
        </button>
        <span className="hv-git-tab__phonebar-title"><GitBranch size={14} aria-hidden="true" />Git</span>
        <button type="button" className="hv-git-tabstrip-close" aria-label={t("git.closeTab")} title={t("git.closeTab")} onClick={() => gitTabs.close(workspaceId)}>
          <X size={14} aria-hidden="true" />
        </button>
      </div>
      <Suspense fallback={<Loading rows={4} />}>
        <PaneGit key={target.cwd} cwd={target.cwd} />
      </Suspense>
    </div>
  );
}
