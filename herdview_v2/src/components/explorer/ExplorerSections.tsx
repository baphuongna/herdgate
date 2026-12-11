"use client";

/* Explorer panel sections: header buttons, the "more / hidden" row, and the recent-activity list. */
import { Button } from "@tavrix/components/button";
import type { ReactElement } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { useT } from "@/lib/i18n";
import { visibleKeysOf } from "./explorer-actions";
import { type Arranged, movedInOrder, type RecentSpace } from "./explorer-arrange";
import type { ExplorerPrefs } from "./useExplorerPrefs";

const TOUCH_HEIGHT = "pointer-coarse:min-h-11";

interface PanelHeaderProps {
  readonly compact: boolean;
  readonly actionsDisabled: boolean;
  readonly onActions: () => void;
  readonly addDisabled: boolean;
  readonly onAdd: () => void;
}

export function PanelHeader({ compact, actionsDisabled, onActions, addDisabled, onAdd }: PanelHeaderProps): ReactElement {
  const { t } = useT();
  return (
    <div className="flex items-center justify-between gap-2 px-3 py-2">
      <h2 className={compact ? "sr-only" : "text-sm font-semibold"}>{t("shell5.explorerTitle")}</h2>
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="sm" className={TOUCH_HEIGHT} data-testid={TESTID.explorer.actionsOpen} disabled={actionsDisabled} onClick={onActions}>
          {t("shell.explorer.actions")}
        </Button>
        <Button variant="secondary" size="sm" className={TOUCH_HEIGHT} data-testid={TESTID.explorer.addMachine} disabled={addDisabled} onClick={onAdd}>
          {t("explorer4.addMachine")}
        </Button>
      </div>
    </div>
  );
}

interface MoreRowProps {
  readonly arranged: Arranged;
  readonly showHidden: boolean;
  readonly onReveal: (machineId: string) => void;
  readonly onToggleHidden: () => void;
}

export function MoreRow({ arranged, showHidden, onReveal, onToggleHidden }: MoreRowProps): ReactElement {
  const { t } = useT();
  return (
    <div className="flex flex-wrap gap-2 px-3 py-1">
      {[...arranged.more].map(([machineId, count]) => (
        <Button key={machineId} variant="ghost" size="sm" className={TOUCH_HEIGHT} data-testid={TESTID.explorer.more} aria-label={t("explorer.moreSpacesAria", { n: count })} onClick={() => onReveal(machineId)}>
          {t("explorer.moreSpaces", { n: count })}
        </Button>
      ))}
      {arranged.hidden > 0 || showHidden ? (
        <Button variant="ghost" size="sm" className={TOUCH_HEIGHT} data-testid={TESTID.explorer.hiddenToggle} aria-pressed={showHidden} onClick={onToggleHidden}>
          {showHidden ? t("shell.explorer.hideHidden") : t("shell.explorer.showHidden", { n: arranged.hidden })}
        </Button>
      ) : null}
    </div>
  );
}

interface RecentSectionProps {
  readonly recent: readonly RecentSpace[];
  readonly arranged: Arranged;
  readonly prefs: ExplorerPrefs;
}

export function RecentSection({ recent, arranged, prefs }: RecentSectionProps): ReactElement {
  const { t } = useT();
  const move = (row: RecentSpace, step: -1 | 1): void => prefs.setOrder(movedInOrder(prefs.order, visibleKeysOf(arranged, row.machineId), row.key, step));
  const arrowClass = `${TOUCH_HEIGHT} pointer-coarse:min-w-11!`;
  return (
    <section data-testid={TESTID.explorer.recent} aria-label={t("shell.explorer.recent")} className="border-t border-(--aui-border) px-3 py-2">
      <h3 className="text-xs font-medium uppercase tracking-wide text-(--aui-muted)">{t("shell.explorer.recent")}</h3>
      {recent.length === 0 ? <p className="mt-1 text-xs text-(--aui-muted)">{t("shell.explorer.recentNone")}</p> : null}
      <ul className="mt-1 flex flex-col gap-1">
        {recent.map((row) => (
          <li key={row.key} data-testid={TESTID.explorer.recentRow} className="flex min-h-8 items-center justify-between gap-2 text-sm pointer-coarse:min-h-11">
            <span className="min-w-0 truncate">{row.space.label}</span>
            <span className="flex shrink-0">
              <Button variant="ghost" size="sm" aria-label={t("explorer.moveWsUp")} data-testid={TESTID.explorer.recentUp} className={arrowClass} onClick={() => move(row, -1)}>↑</Button>
              <Button variant="ghost" size="sm" aria-label={t("explorer.moveWsDown")} data-testid={TESTID.explorer.recentDown} className={arrowClass} onClick={() => move(row, 1)}>↓</Button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
