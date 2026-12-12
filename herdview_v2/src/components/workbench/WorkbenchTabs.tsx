"use client";

/*
 * Sketch-A Workbench tab strip (ticket 01, sketches/a.html): Herdr's tabs and any open tool tabs
 * on the 34px `--aui-side` bar with a Hugeicons `+` button (`TESTID.workbench.tabNew`). The pane
 * `⋯` menu lives in `WorkbenchHeader`.
 */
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
}

export function WorkbenchTabs({ tabItems, activeId, spaceLabel, canCreate, onSelect, onClose, onCreate }: WorkbenchTabsProps) {
  const { t } = useT();
  return (
    <div
      className="flex h-[34px] shrink-0 items-center gap-1 border-b border-(--aui-border) bg-(--aui-side) px-2.5"
      data-testid={TESTID.workbench.tabs}
    >
      <div className="min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]">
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
