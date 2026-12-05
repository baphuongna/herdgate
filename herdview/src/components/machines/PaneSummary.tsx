/*
 * Cột "Panes" của bảng Machines: một dòng đếm (bao nhiêu pane, bao nhiêu đang chờ) và vài pane
 * đầu tiên với tên đọc được — pane đang chờ lên trước. Phần còn lại là một link sang trang máy,
 * thay vì đổ cả danh sách tiêu đề thô ("bom@host: ~/source/…") vào ô bảng.
 */
import { SquareTerminal } from "lucide-react";
import { Badge } from "@tavrix/components/badge/index";
import "@tavrix/components/badge/index.css";
import { useT } from "@/lib/i18n";
import { LANE_WORD_KEY } from "@/lib/client/pane-lane";
import { paneLabel } from "@/lib/client/pane-label";
import { paneName } from "@/components/explorer/labels";
import type { Terminal, TerminalMeta } from "@/lib/model";

/** Số pane hiện trong ô; nhiều hơn thì chuyển sang trang chi tiết máy. */
export const PANES_SHOWN = 5;

const isWaiting = (pane: Terminal): boolean => pane.status?.state === "blocked";

/** Pane đang chờ lên đầu, thứ tự còn lại giữ nguyên (sort ổn định). */
export function panesInOrder(panes: readonly Terminal[]): Terminal[] {
  return [...panes].sort((a, b) => Number(isWaiting(b)) - Number(isWaiting(a)));
}

export interface PaneSummaryProps {
  panes: readonly Terminal[];
  metaByKey: Readonly<Record<string, TerminalMeta | undefined>>;
  /** Pane mà inventory hiện tại xác nhận: chỉ những pane này mở được. */
  openable: ReadonlySet<string>;
  /** Pane đang chờ nhưng chưa được snapshot hiện tại xác nhận. */
  confirmed: (pane: Terminal) => boolean;
  onOpenPane: (key: string) => void;
  /** Mở trang chi tiết máy để xem đủ danh sách; không có thì chỉ ghi "+N". */
  onShowAll?: () => void;
}

export function PaneSummary({ panes, metaByKey, openable, confirmed, onOpenPane, onShowAll }: PaneSummaryProps) {
  const { t } = useT();
  const waiting = panes.filter(isWaiting).length;
  const shown = panesInOrder(panes).slice(0, PANES_SHOWN);
  const rest = panes.length - shown.length;

  return (
    <div className="hv-s6-panes-cell">
      <p className="hv-s6-panes-count">
        {t(panes.length === 1 ? "explorer.paneCountOne" : "explorer.paneCount", { n: panes.length })}
        {waiting > 0 && <span className="hv-s6-panes-wait">{t("machines.panesWaiting", { n: waiting })}</span>}
      </p>
      <ul className="hv-s6-panes">
        {shown.map((pane) => {
          const meta = metaByKey[pane.key];
          const label = paneLabel(pane, meta);
          const name = paneName(label, t);
          const where = [meta?.workspaceLabel ?? pane.workspaceId, label.secondary].filter(Boolean).join(" · ");
          const canOpen = openable.has(pane.key);
          return (
            <li key={pane.key}>
              <button type="button" className="hv-s6-pane" onClick={() => onOpenPane(pane.key)} disabled={!canOpen}
                title={canOpen ? displayTip(name, where) : t("machines.paneNotConfirmed")}>
                <SquareTerminal size={13} aria-hidden="true" />
                <span className="hv-s6-pane-label">{name}</span>
                {where !== "" && <span className="hv-s6-pane-meta">{where}</span>}
                {isWaiting(pane) && (confirmed(pane)
                  ? <Badge size="sm" tone="warning">{t(LANE_WORD_KEY.waiting)}</Badge>
                  : <Badge size="sm" tone="neutral">{t(LANE_WORD_KEY.waiting)}, {t("unverified").toLowerCase()}</Badge>)}
              </button>
            </li>
          );
        })}
      </ul>
      {rest > 0 && (onShowAll
        ? <button type="button" className="hv-s6-link hv-s6-panes-more" onClick={onShowAll}>{t("machines.panesMore", { n: rest })}</button>
        : <p className="hv-s6-row-empty">{t("machines.panesMore", { n: rest })}</p>)}
    </div>
  );
}

const displayTip = (name: string, where: string): string => (where === "" ? name : `${name}\n${where}`);
