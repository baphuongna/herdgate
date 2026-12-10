/*
 * Tab công cụ của pane trong Workbench (đợt 6 Git, đợt 7 Files) — phần React: kho tab dùng chung
 * (logic thuần ở lib/client/pane-tabs.ts), mục menu ⋯ của pane, các tab trên hàng tab, và thân tab
 * (tải lười).
 *
 * Luồng: menu ⋯ của pane → "Git…" / "Files…" → tab tương ứng xuất hiện cuối hàng tab của workspace
 * và được chọn → thân pane hiện công cụ ở worktree chứa thư mục của pane. Bấm tab Herdr để về
 * terminal, bấm lại tab công cụ để quay lại, ✕ để đóng (Files còn chỗ sửa dở thì hỏi trước).
 *
 * Từ 03/12 endpoint operator mở `git.*` / `fs.*` (quyết định của chủ repo, blueprint §13 đợt 6–7),
 * nên bản operator cũng có hai công cụ này.
 */
import { Suspense, lazy, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { ArrowLeft, FileText, GitBranch, X } from "lucide-react";
import type { DropdownMenuItem } from "@tavrix/components/dropdown-menu/index";
import { ConfirmDialog, Loading } from "@/components/kit";
import "@/styles/pane-tools.css";
import { currentLang, translate, useT } from "@/lib/i18n";
import type { Terminal } from "@/lib/model";
import {
  NO_PANE_TABS, closePaneTab, hidePaneTab, openPaneTab, openPaneTools, paneTabShown, showPaneTab,
  type PaneTabs, type PaneTool, type PaneToolTarget,
} from "@/lib/client/pane-tabs";
import { filesMemory } from "@/components/files/filesMemory";
import { useHost } from "@/lib/client/hosts";
import { createHostPaneTabs } from "@/lib/client/host-pane-tabs";

const PaneGit = lazy(() => import("@/components/git/PaneGit").then((m) => ({ default: m.PaneGit })));
const PaneFiles = lazy(() => import("@/components/files/PaneFiles").then((m) => ({ default: m.PaneFiles })));

const ICONS: Record<PaneTool, (size: number) => ReactNode> = {
  git: (size) => <GitBranch size={size} aria-hidden="true" />,
  files: (size) => <FileText size={size} aria-hidden="true" />,
};

const tabs = createHostPaneTabs();
const listeners = new Set<() => void>();
const update = (host: string, next: PaneTabs): void => {
  if (next === tabs.get(host)) return;
  tabs.set(host, next);
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export const paneTools = {
  show: (host: string, workspaceId: string, tool: PaneTool, paneKey: string): void => update(host, showPaneTab(tabs.get(host), workspaceId, tool, paneKey)),
  hide: (host: string, workspaceId: string): void => update(host, hidePaneTab(tabs.get(host), workspaceId)),
  /** Đóng ngay, không hỏi (hỏi là việc của nút ✕, xem `useCloseTool`). */
  close: (host: string, workspaceId: string, tool: PaneTool): void => {
    if (tool === "files") filesMemory.forget(host, workspaceId);
    update(host, closePaneTab(tabs.get(host), workspaceId, tool));
  },
};

/** Trạng thái mọi tab công cụ, cho hàng tab. */
export function usePaneTabs(): PaneTabs {
  const host = useHost().id;
  return useSyncExternalStore(subscribe, () => tabs.get(host), () => NO_PANE_TABS);
}

/** Công cụ nào cần hiện trong thân pane này (null = hiện terminal như thường). */
export function usePaneToolShown(terminal: Terminal): { tool: PaneTool; target: PaneToolTarget } | null {
  return paneTabShown(usePaneTabs(), terminal.workspaceId, terminal.key);
}

/**
 * Mục "Git…" và "Files…" cho menu ⋯ của pane. Chỉ pane Herdr TUI có thư mục làm việc và workspace
 * mới có, vì cả hai chạy trên host TUI và chỉ trong worktree Herdr biết.
 */
export function paneToolItems(terminal: Terminal, title: string, host: string): DropdownMenuItem[] {
  const { cwd, workspaceId } = terminal;
  if (terminal.backend !== "tui" || !cwd || !workspaceId) return [];
  const lang = currentLang();
  const item = (tool: PaneTool, label: string): DropdownMenuItem => ({
    label,
    description: cwd,
    icon: ICONS[tool](14),
    onSelect: () => update(host, openPaneTab(tabs.get(host), workspaceId, tool, terminal.key, { cwd, title })),
  });
  return [item("git", translate(lang, "git.open")), item("files", translate(lang, "files.open"))];
}

/** ✕ của một tab: Files còn chỗ sửa dở thì hỏi trước. Trả hàm bấm và hộp xác nhận cần vẽ. */
function useCloseTool(workspaceId: string): { ask: (tool: PaneTool) => void; dialog: ReactNode } {
  const { t } = useT();
  const host = useHost().id;
  const [asking, setAsking] = useState(false);
  const ask = (tool: PaneTool): void => {
    if (tool === "files" && filesMemory.hasUnsaved(host, workspaceId)) setAsking(true);
    else paneTools.close(host, workspaceId, tool);
  };
  const dialog = (
    <ConfirmDialog
      open={asking}
      onOpenChange={setAsking}
      title={t("files.discardTitle")}
      description={t("files.closeUnsaved")}
      confirmLabel={t("files.discard")}
      danger
      onConfirm={() => { setAsking(false); paneTools.close(host, workspaceId, "files"); }}
      testId="files-close-unsaved"
    />
  );
  return { ask, dialog };
}

/** Các tab công cụ cuối hàng tab của workspace (TabStrip vẽ). */
export function PaneToolTabs({ workspaceId, paneKey }: { workspaceId: string; paneKey: string }) {
  const { t } = useT();
  const state = usePaneTabs();
  const host = useHost().id;
  const { ask, dialog } = useCloseTool(workspaceId);
  const shown = paneTabShown(state, workspaceId, paneKey);
  const open = openPaneTools(state, workspaceId);
  if (open.length === 0) return null;
  // screens/app-shell (:128–132, :171) draws a work-area tab as a wrapper holding the tab button and its ✕ as
  // siblings — a button inside a `role="tab"` is a nested interactive control, which a screen reader reads as
  // two widgets in one. The panel it controls is named too, so the tablist and the panel it swaps are one pair.
  const onKey = (index: number) => (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    const step = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = open[(index + step + open.length) % open.length];
    if (!next) return;
    paneTools.show(host, workspaceId, next.tool, paneKey);
    // Focus follows selection inside the tool group; the Herdr tabs before it keep their own roving.
    const group = event.currentTarget.closest(".hv-pane-tool-group");
    group?.querySelectorAll<HTMLElement>('[role="tab"]')[(index + step + open.length) % open.length]?.focus({ preventScroll: true });
  };
  return (
    <>
      <span className="hv-pane-tool-group" role="presentation">
        {open.map(({ tool, target }, index) => {
          const selected = shown?.tool === tool;
          const name = t(`${tool}.title`);
          return (
            <span key={tool} className="hv-pane-tool-tab" data-selected={selected || undefined}>
              <button
                type="button"
                role="tab"
                tabIndex={selected ? 0 : -1}
                aria-selected={selected}
                // Only the shown tool has a panel on screen; pointing the other tab at an id that does not
                // exist yet would name a region the page cannot resolve.
                aria-controls={selected ? (tool === "git" ? "hv-pane-git-body" : "hv-pane-files-body") : undefined}
                aria-label={t(`${tool}.tabLabel`, { cwd: target.cwd })}
                title={target.cwd}
                data-testid={`${tool}-tab`}
                onClick={() => paneTools.show(host, workspaceId, tool, paneKey)}
                onKeyDown={onKey(index)}
              >
                {ICONS[tool](12)}
                <span className="hv-s5-tabstrip-name truncate">{name}</span>
              </button>
              <button
                type="button"
                className="hv-pane-tool-close"
                aria-label={t(`${tool}.closeTab`)}
                title={t(`${tool}.closeTab`)}
                onClick={() => ask(tool)}
                data-testid={`${tool}-tab-close`}
              >
                <X size={12} aria-hidden="true" />
              </button>
            </span>
          );
        })}
      </span>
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
  const host = useHost().id;
  const { ask, dialog } = useCloseTool(workspaceId);
  return (
    <div className="hv-pane-tool" data-testid={`${tool}-tab-body`} id={tool === "git" ? "hv-pane-git-body" : "hv-pane-files-body"} role="tabpanel" aria-label={t(`${tool}.title`)}>
      <div className="hv-pane-tool__phonebar">
        <button type="button" className="hv-git-btn" onClick={() => paneTools.hide(host, workspaceId)} data-testid={`${tool}-tab-back`}>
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
          : <PaneFiles key={JSON.stringify([host, target.cwd])} cwd={target.cwd} workspaceId={workspaceId} />}
      </Suspense>
      {dialog}
    </div>
  );
}
