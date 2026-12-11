"use client";

/*
 * The Workbench's tab bar (split out of `WorkbenchScreen.tsx`, markup unchanged): Herdr's tabs and the open tool tabs in the
 * kit `TabStrip`, the "new session" button and the pane menu (base `dropdown-menu`). All decisions stay in the screen.
 */
import { Button } from "@tavrix/components/button";
import { DropdownMenu, type DropdownMenuItem } from "@tavrix/components/dropdown-menu";
import { TESTID } from "../../../scripts/testids.ts";
import { TabStrip, type TabItem } from "@/components/kit";
import { useT } from "@/lib/i18n";

export interface WorkbenchTabsProps {
  tabItems: TabItem[];
  activeId: string | null;
  spaceLabel: string;
  canCreate: boolean;
  /** The pane menu of the selected pane; no pane selected: no menu button. */
  menuItems: DropdownMenuItem[] | null;
  onSelect(id: string): void;
  onClose(id: string): void;
  onCreate(): void;
}

export function WorkbenchTabs({ tabItems, activeId, spaceLabel, canCreate, menuItems, onSelect, onClose, onCreate }: WorkbenchTabsProps) {
  const { t } = useT();
  return (
    <div className="flex items-center gap-1 border-b border-(--aui-border) px-2" data-testid={TESTID.workbench.tabs}>
      <div className="min-w-0 flex-1 overflow-x-auto">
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
      <Button type="button" size="sm" variant="secondary" className="pointer-coarse:min-h-11" data-testid={TESTID.workbench.tabNew} disabled={!canCreate} onClick={onCreate}>
        {t("session.new")}
      </Button>
      {menuItems && (
        <DropdownMenu
          align="end"
          aria-label={t("pane.menu")}
          items={menuItems}
          trigger={({ toggle, triggerProps }) => (
            <Button
              type="button" size="sm" variant="secondary" className="pointer-coarse:min-h-11 pointer-coarse:min-w-11!"
              data-testid={TESTID.workbench.paneMenu} aria-label={t("pane.menu")} {...triggerProps} onClick={() => toggle()}
            >
              ⋯
            </Button>
          )}
        />
      )}
    </div>
  );
}
