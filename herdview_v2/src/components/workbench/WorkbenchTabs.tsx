"use client";

/*
 * Sketch-A Workbench tab strip (ticket 01, sketches/a.html): Herdr's tabs and any open tool tabs
 * on the 34px `--aui-side` bar with a Hugeicons `+` button (`TESTID.workbench.tabNew`). The pane
 * `⋯` menu lives in `WorkbenchHeader`.
 */
import type { KeyboardEvent, MouseEvent } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { TabStrip, type TabItem } from "@/components/kit";
import { useT } from "@/lib/i18n";
import { Icon, PlusSignIcon } from "@/screens/app-shell";

export interface WorkbenchTabsProps {
  tabItems: TabItem[];
  activeId: string | null;
  spaceLabel: string;
  canCreate: boolean;
  onSelect(id: string): void;
  onClose(id: string): void;
  onCreate(): void;
  onTabMenu?: (id: string) => void;
}

const tabIdOf = (target: EventTarget): string | null =>
  (target as HTMLElement).closest<HTMLElement>("[role=tab]")?.dataset["tab"] ?? null;

export function WorkbenchTabs({ tabItems, activeId, spaceLabel, canCreate, onSelect, onClose, onCreate, onTabMenu }: WorkbenchTabsProps) {
  const { t } = useT();
  const onKeyDownCapture = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (!onTabMenu || !(event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey))) return;
    const id = tabIdOf(event.target);
    if (!id) return;
    event.preventDefault();
    onTabMenu(id);
  };
  const onContextMenu = (event: MouseEvent<HTMLDivElement>): void => {
    if (!onTabMenu) return;
    const id = tabIdOf(event.target);
    if (!id) return;
    event.preventDefault();
    onTabMenu(id);
  };
  return (
    <div
      className="flex h-[34px] shrink-0 items-center gap-1 border-b border-(--aui-border) bg-(--aui-side) px-2.5"
      data-testid={TESTID.workbench.tabs}
    >
      <div
        className="min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]"
        onKeyDownCapture={onKeyDownCapture}
        onContextMenu={onContextMenu}
      >
        {tabItems.length > 0 && (
          <TabStrip
            tabs={tabItems}
            activeId={activeId}
            label={t("tab.list", { space: spaceLabel })}
            closeLabel={(tab) => `${t("tab.close")}: ${tab.label}`}
            onSelect={onSelect}
            onClose={onClose}
          />
        )}
      </div>
      <button
        type="button"
        data-testid={TESTID.workbench.tabNew}
        aria-label={t("session.new")}
        title={t("session.new")}
        disabled={!canCreate}
        onClick={onCreate}
        className="grid size-6 shrink-0 place-items-center rounded-(--aui-radius-sm) text-(--aui-muted) transition-colors hover:bg-(--aui-subtle) hover:text-(--aui-ink) disabled:opacity-40"
      >
        <Icon icon={PlusSignIcon} size={14} />
      </button>
    </div>
  );
}
