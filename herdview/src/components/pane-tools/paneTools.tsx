/*
 * Tab công cụ của pane trong Workbench (đợt 6 Git, đợt 7 Files) — phần React: kho tab dùng chung
 * (logic thuần ở lib/client/pane-tabs.ts), mục menu ⋯ của pane, các tab trên hàng tab, và thân tab
 * (tải lười).
 *
 * Luồng: menu ⋯ của pane → "Git…" / "Files…" → tab tương ứng xuất hiện cuối hàng tab của workspace
 * và được chọn → thân pane hiện công cụ ở worktree chứa thư mục của pane. Bấm tab Herdr để về
 * terminal, bấm lại tab công cụ để quay lại, ✕ để đóng (Files còn chỗ sửa dở thì hỏi trước).
 *
 * Bản operator không có hai công cụ này (endpoint operator không mở `git.*` / `fs.*`).
 */
import { Suspense, lazy, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { ArrowLeft, FileText, GitBranch, X } from "lucide-react";
import type { DropdownMenuItem } from "@confluence/components/dropdown-menu/index";
import { ConfirmDialog, Loading } from "@/components/kit";
import "@/styles/pane-tools.css";
import { currentLang, translate, useT } from "@/lib/i18n";
import type { Terminal } from "@/lib/model";
import {
  NO_PANE_TABS, closePaneTab, hidePaneTab, openPaneTab, openPaneTools, paneTabShown, showPaneTab,
  type PaneTabs, type PaneTool, type PaneToolTarget,
} from "@/lib/client/pane-tabs";
import { filesMemory } from "@/components/files/filesMemory";

const PaneGit = lazy(() => import("@/components/git/PaneGit").then((m) => ({ default: m.PaneGit })));
const PaneFiles = lazy(() => import("@/components/files/PaneFiles").then((m) => ({ default: m.PaneFiles })));
const TOOLS_ENABLED = import.meta.env.VITE_HERDVIEW_OPERATOR !== "1";

const ICONS: Record<PaneTool, (size: number) => ReactNode> = {
  git: (size) => <GitBranch size={size} aria-hidden="true" />,
  files: (size) => <FileText size={size} aria-hidden="true" />,
};

let tabs: PaneTabs = NO_PANE_TABS;
const listeners = new Set<() => void>();
const update = (next: PaneTabs): void => {
  if (next === tabs) return;
  tabs = next;
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export const paneTools = {
  show: (workspaceId: string, tool: PaneTool, paneKey: string): void => update(showPaneTab(tabs, workspaceId, tool, paneKey)),
  hide: (workspaceId: string): void => update(hidePaneTab(tabs, workspaceId)),
  /** Đóng ngay, không hỏi (hỏi là việc của nút ✕, xem `useCloseTool`). */
  close: (workspaceId: string, tool: PaneTool): void => {
    if (tool === "files") filesMemory.forget(workspaceId);
    update(closePaneTab(tabs, workspaceId, tool));
  },
};

/** Trạng thái mọi tab công cụ, cho hàng tab. */
export function usePaneTabs(): PaneTabs {
  return useSyncExternalStore(subscribe, () => tabs, () => NO_PANE_TABS);
}

/** Công cụ nào cần hiện trong thân pane này (null = hiện terminal như thường). */
export function usePaneToolShown(terminal: Terminal): { tool: PaneTool; target: PaneToolTarget } | null {
  return paneTabShown(usePaneTabs(), terminal.workspaceId, terminal.key);
}

/**
 * Mục "Git…" và "Files…" cho menu ⋯ của pane. Chỉ pane Herdr TUI có thư mục làm việc và workspace
 * mới có, vì cả hai chạy trên host TUI và chỉ trong worktree Herdr biết.
 */
export function paneToolItems(terminal: Terminal, title: string): DropdownMenuItem[] {
  const { cwd, workspaceId } = terminal;
  if (!TOOLS_ENABLED || terminal.backend !== "tui" || !cwd || !workspaceId) return [];
  const lang = currentLang();
  const item = (tool: PaneTool, label: string): DropdownMenuItem => ({
    label,
    description: cwd,
    icon: ICONS[tool](14),
    onSelect: () => update(openPaneTab(tabs, workspaceId, tool, terminal.key, { cwd, title })),
  });
  return [item("git", translate(lang, "git.open")), item("files", translate(lang, "files.open"))];
}

/** ✕ của một tab: Files còn chỗ sửa dở thì hỏi trước. Trả hàm bấm và hộp xác nhận cần vẽ. */
function useCloseTool(workspaceId: string): { ask: (tool: PaneTool) => void; dialog: ReactNode } {
  const { t } = useT();
  const [asking, setAsking] = useState(false);
  const ask = (tool: PaneTool): void => {
    if (tool === "files" && filesMemory.hasUnsaved(workspaceId)) setAsking(true);
    else paneTools.close(workspaceId, tool);
  };
  const dialog = (
    <ConfirmDialog
      open={asking}
      onOpenChange={setAsking}
      title={t("files.discardTitle")}
      description={t("files.closeUnsaved")}
      confirmLabel={t("files.discard")}
      danger
      onConfirm={() => { setAsking(false); paneTools.close(workspaceId, "files"); }}
      testId="files-close-unsaved"
    />
  );
  return { ask, dialog };
}

/** Các tab công cụ cuối hàng tab của workspace (TabStrip vẽ). */
export function PaneToolTabs({ workspaceId, paneKey }: { workspaceId: string; paneKey: string }) {
  const { t } = useT();
  const state = usePaneTabs();
  const { ask, dialog } = useCloseTool(workspaceId);
  const shown = paneTabShown(state, workspaceId, paneKey);
  const open = openPaneTools(state, workspaceId);
  if (open.length === 0) return null;
  const onKey = (tool: PaneTool) => (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    paneTools.show(workspaceId, tool, paneKey);
  };
  return (
    <>
      {open.map(({ tool, target }) => {
        const selected = shown?.tool === tool;
        const name = t(`${tool}.title`);
        return (
          <div
            key={tool}
            role="tab"
            tabIndex={selected ? 0 : -1}
            aria-selected={selected}
            aria-label={t(`${tool}.tabLabel`, { cwd: target.cwd })}
            className="hv-s5-tabstrip-tab hv-pane-tool-tab"
            title={target.cwd}
            data-testid={`${tool}-tab`}
            onClick={() => paneTools.show(workspaceId, tool, paneKey)}
            onKeyDown={onKey(tool)}
          >
            {ICONS[tool](12)}
            <span className="hv-s5-tabstrip-name truncate">{name}</span>
            <button
              type="button"
              className="hv-pane-tool-close"
              aria-label={t(`${tool}.closeTab`)}
              title={t(`${tool}.closeTab`)}
              onClick={(event) => { event.stopPropagation(); ask(tool); }}
              data-testid={`${tool}-tab-close`}
            >
              <X size={12} aria-hidden="true" />
            </button>
          </div>
        );
      })}
      {dialog}
    </>
  );
}

/**
 * Thân tab công cụ: phủ lên terminal trong pane. Trên điện thoại hàng tab bị ẩn (khung phone giữ
 * nguyên), nên thân có thanh riêng để về terminal hoặc đóng tab; màn rộng ẩn thanh này bằng CSS.
 */
export function PaneToolBody({ tool, target, workspaceId }: { tool: PaneTool; target: PaneToolTarget; workspaceId: string }) {
  const { t } = useT();
  const { ask, dialog } = useCloseTool(workspaceId);
  return (
    <div className="hv-pane-tool" data-testid={`${tool}-tab-body`}>
      <div className="hv-pane-tool__phonebar">
        <button type="button" className="hv-git-btn" onClick={() => paneTools.hide(workspaceId)} data-testid={`${tool}-tab-back`}>
          <ArrowLeft size={14} aria-hidden="true" />
          {t("git.backToTerminal")}
        </button>
        <span className="hv-pane-tool__phonebar-title">{ICONS[tool](14)}{t(`${tool}.title`)}</span>
        <button type="button" className="hv-pane-tool-close" aria-label={t(`${tool}.closeTab`)} title={t(`${tool}.closeTab`)} onClick={() => ask(tool)}>
          <X size={14} aria-hidden="true" />
        </button>
      </div>
      <Suspense fallback={<Loading rows={4} />}>
        {tool === "git"
          ? <PaneGit key={target.cwd} cwd={target.cwd} />
          : <PaneFiles key={target.cwd} cwd={target.cwd} workspaceId={workspaceId} />}
      </Suspense>
      {dialog}
    </div>
  );
}
